from fastapi import FastAPI, APIRouter, HTTPException, UploadFile, File, Form, Header, WebSocket, WebSocketDisconnect, Query
from fastapi.responses import JSONResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import tempfile
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timezone, timedelta
import httpx
import json
from emergentintegrations.llm.chat import LlmChat, UserMessage
from emergentintegrations.llm.openai.speech_to_text import OpenAISpeechToText

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

EMERGENT_LLM_KEY = os.environ['EMERGENT_LLM_KEY']

app = FastAPI()
api_router = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)


# ============ MODELS ============
def now_utc():
    return datetime.now(timezone.utc)

def new_id(prefix=""):
    return f"{prefix}{uuid.uuid4().hex[:16]}"


class User(BaseModel):
    user_id: str
    email: str
    name: str
    picture: Optional[str] = None
    bio: Optional[str] = ""
    created_at: datetime


class Post(BaseModel):
    post_id: str
    user_id: str
    text: str
    images: List[str] = []  # base64 strings
    price: Optional[int] = None
    location: Optional[str] = ""
    category: Optional[str] = "Other"
    created_at: datetime
    like_count: int = 0
    comment_count: int = 0


class PostCreate(BaseModel):
    text: str
    images: List[str] = []
    price: Optional[int] = None
    location: Optional[str] = ""
    category: Optional[str] = "Other"


class TranslateRequest(BaseModel):
    text: str
    target_lang: str = "English"


# ============ AUTH HELPERS ============
async def get_current_user(authorization: Optional[str] = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    token = authorization.split(" ", 1)[1]
    session = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    if not session:
        raise HTTPException(status_code=401, detail="Invalid session")
    expires_at = session["expires_at"]
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < now_utc():
        raise HTTPException(status_code=401, detail="Session expired")
    user = await db.users.find_one({"user_id": session["user_id"]}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


async def get_optional_user(authorization: Optional[str] = Header(None)):
    try:
        return await get_current_user(authorization)
    except HTTPException:
        return None


# ============ AUTH ROUTES ============
class SessionRequest(BaseModel):
    session_token: str  # from Emergent oauth


@api_router.post("/auth/session")
async def auth_session(req: SessionRequest):
    # Verify with Emergent
    async with httpx.AsyncClient(timeout=10) as hc:
        r = await hc.get(
            "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
            headers={"X-Session-ID": req.session_token},
        )
        if r.status_code != 200:
            raise HTTPException(status_code=401, detail="Invalid session token")
        data = r.json()

    email = data["email"]
    name = data.get("name", email.split("@")[0])
    picture = data.get("picture")
    session_token_persistent = data.get("session_token", req.session_token)

    # Upsert user
    existing = await db.users.find_one({"email": email}, {"_id": 0})
    if existing:
        user_id = existing["user_id"]
    else:
        user_id = new_id("user_")
        await db.users.insert_one({
            "user_id": user_id,
            "email": email,
            "name": name,
            "picture": picture,
            "bio": "",
            "created_at": now_utc(),
        })

    # Store session (idempotent)
    await db.user_sessions.update_one(
        {"session_token": session_token_persistent},
        {"$set": {
            "session_token": session_token_persistent,
            "user_id": user_id,
            "expires_at": now_utc() + timedelta(days=7),
            "created_at": now_utc(),
        }},
        upsert=True,
    )

    user = await db.users.find_one({"user_id": user_id}, {"_id": 0})
    return {"session_token": session_token_persistent, "user": _serialize_user(user)}


@api_router.get("/auth/me")
async def auth_me(authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    return _serialize_user(user)


@api_router.post("/auth/logout")
async def auth_logout(authorization: Optional[str] = Header(None)):
    if authorization and authorization.startswith("Bearer "):
        token = authorization.split(" ", 1)[1]
        await db.user_sessions.delete_one({"session_token": token})
    return {"ok": True}


# Dev login (for testing without Google)
class DevLoginRequest(BaseModel):
    email: str
    name: Optional[str] = None


@api_router.post("/auth/dev-login")
async def dev_login(req: DevLoginRequest):
    email = req.email.strip().lower()
    name = req.name or email.split("@")[0]
    existing = await db.users.find_one({"email": email}, {"_id": 0})
    if existing:
        user_id = existing["user_id"]
    else:
        user_id = new_id("user_")
        await db.users.insert_one({
            "user_id": user_id,
            "email": email,
            "name": name,
            "picture": None,
            "bio": "",
            "created_at": now_utc(),
        })
    token = new_id("tok_") + uuid.uuid4().hex
    await db.user_sessions.insert_one({
        "session_token": token,
        "user_id": user_id,
        "expires_at": now_utc() + timedelta(days=30),
        "created_at": now_utc(),
    })
    user = await db.users.find_one({"user_id": user_id}, {"_id": 0})
    return {"session_token": token, "user": _serialize_user(user)}


# ============ HELPERS ============
def _serialize_user(u):
    if not u:
        return None
    return {
        "user_id": u["user_id"],
        "email": u["email"],
        "name": u["name"],
        "picture": u.get("picture"),
        "bio": u.get("bio", ""),
    }


async def _serialize_post(p, viewer_id=None):
    user = await db.users.find_one({"user_id": p["user_id"]}, {"_id": 0})
    liked = False
    if viewer_id:
        liked = (await db.likes.find_one({"post_id": p["post_id"], "user_id": viewer_id})) is not None
    return {
        "post_id": p["post_id"],
        "user": _serialize_user(user),
        "text": p["text"],
        "images": p.get("images", []),
        "price": p.get("price"),
        "location": p.get("location", ""),
        "category": p.get("category", "Other"),
        "created_at": p["created_at"].isoformat() if isinstance(p["created_at"], datetime) else p["created_at"],
        "like_count": p.get("like_count", 0),
        "comment_count": p.get("comment_count", 0),
        "liked": liked,
    }


# ============ POSTS ============
@api_router.post("/posts")
async def create_post(payload: PostCreate, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    post_id = new_id("post_")
    doc = {
        "post_id": post_id,
        "user_id": user["user_id"],
        "text": payload.text,
        "images": payload.images[:5],  # cap 5
        "price": payload.price,
        "location": payload.location or "",
        "category": payload.category or "Other",
        "created_at": now_utc(),
        "like_count": 0,
        "comment_count": 0,
    }
    await db.posts.insert_one(doc.copy())
    return await _serialize_post(doc, viewer_id=user["user_id"])


@api_router.get("/posts")
async def list_posts(
    q: Optional[str] = None,
    category: Optional[str] = None,
    limit: int = 30,
    skip: int = 0,
    authorization: Optional[str] = Header(None),
):
    viewer = await get_optional_user(authorization)
    viewer_id = viewer["user_id"] if viewer else None
    query = {}
    if q:
        query["$or"] = [
            {"text": {"$regex": q, "$options": "i"}},
            {"location": {"$regex": q, "$options": "i"}},
            {"category": {"$regex": q, "$options": "i"}},
        ]
    if category and category != "All":
        query["category"] = category
    cursor = db.posts.find(query, {"_id": 0}).sort("created_at", -1).skip(skip).limit(min(limit, 50))
    posts = await cursor.to_list(length=limit)
    return [await _serialize_post(p, viewer_id=viewer_id) for p in posts]


@api_router.get("/posts/{post_id}")
async def get_post(post_id: str, authorization: Optional[str] = Header(None)):
    viewer = await get_optional_user(authorization)
    viewer_id = viewer["user_id"] if viewer else None
    p = await db.posts.find_one({"post_id": post_id}, {"_id": 0})
    if not p:
        raise HTTPException(status_code=404, detail="Post not found")
    return await _serialize_post(p, viewer_id=viewer_id)


@api_router.delete("/posts/{post_id}")
async def delete_post(post_id: str, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    p = await db.posts.find_one({"post_id": post_id}, {"_id": 0})
    if not p:
        raise HTTPException(status_code=404, detail="Post not found")
    if p["user_id"] != user["user_id"]:
        raise HTTPException(status_code=403, detail="Not allowed")
    await db.posts.delete_one({"post_id": post_id})
    return {"ok": True}


@api_router.post("/posts/{post_id}/like")
async def like_post(post_id: str, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    p = await db.posts.find_one({"post_id": post_id}, {"_id": 0})
    if not p:
        raise HTTPException(status_code=404, detail="Post not found")
    existing = await db.likes.find_one({"post_id": post_id, "user_id": user["user_id"]})
    if existing:
        return {"liked": True, "like_count": p.get("like_count", 0)}
    await db.likes.insert_one({"post_id": post_id, "user_id": user["user_id"], "created_at": now_utc()})
    await db.posts.update_one({"post_id": post_id}, {"$inc": {"like_count": 1}})
    new_count = p.get("like_count", 0) + 1
    return {"liked": True, "like_count": new_count}


@api_router.delete("/posts/{post_id}/like")
async def unlike_post(post_id: str, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    res = await db.likes.delete_one({"post_id": post_id, "user_id": user["user_id"]})
    if res.deleted_count > 0:
        await db.posts.update_one({"post_id": post_id}, {"$inc": {"like_count": -1}})
    p = await db.posts.find_one({"post_id": post_id}, {"_id": 0})
    return {"liked": False, "like_count": p.get("like_count", 0) if p else 0}


# ============ USERS / FOLLOW ============
@api_router.get("/users/{user_id}")
async def get_user_profile(user_id: str, authorization: Optional[str] = Header(None)):
    viewer = await get_optional_user(authorization)
    u = await db.users.find_one({"user_id": user_id}, {"_id": 0})
    if not u:
        raise HTTPException(status_code=404, detail="User not found")
    posts_count = await db.posts.count_documents({"user_id": user_id})
    followers = await db.follows.count_documents({"following_id": user_id})
    following = await db.follows.count_documents({"follower_id": user_id})
    is_following = False
    if viewer and viewer["user_id"] != user_id:
        is_following = (await db.follows.find_one({
            "follower_id": viewer["user_id"], "following_id": user_id
        })) is not None
    return {
        **_serialize_user(u),
        "posts_count": posts_count,
        "followers_count": followers,
        "following_count": following,
        "is_following": is_following,
        "is_self": viewer is not None and viewer["user_id"] == user_id,
    }


@api_router.get("/users/{user_id}/posts")
async def get_user_posts(user_id: str, authorization: Optional[str] = Header(None)):
    viewer = await get_optional_user(authorization)
    viewer_id = viewer["user_id"] if viewer else None
    cursor = db.posts.find({"user_id": user_id}, {"_id": 0}).sort("created_at", -1)
    posts = await cursor.to_list(length=100)
    return [await _serialize_post(p, viewer_id=viewer_id) for p in posts]


@api_router.post("/users/{user_id}/follow")
async def follow_user(user_id: str, authorization: Optional[str] = Header(None)):
    viewer = await get_current_user(authorization)
    if viewer["user_id"] == user_id:
        raise HTTPException(status_code=400, detail="Cannot follow self")
    target = await db.users.find_one({"user_id": user_id}, {"_id": 0})
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    await db.follows.update_one(
        {"follower_id": viewer["user_id"], "following_id": user_id},
        {"$set": {"follower_id": viewer["user_id"], "following_id": user_id, "created_at": now_utc()}},
        upsert=True,
    )
    return {"is_following": True}


@api_router.delete("/users/{user_id}/follow")
async def unfollow_user(user_id: str, authorization: Optional[str] = Header(None)):
    viewer = await get_current_user(authorization)
    await db.follows.delete_one({"follower_id": viewer["user_id"], "following_id": user_id})
    return {"is_following": False}


class UpdateProfile(BaseModel):
    name: Optional[str] = None
    bio: Optional[str] = None
    picture: Optional[str] = None  # base64


@api_router.patch("/users/me")
async def update_me(payload: UpdateProfile, authorization: Optional[str] = Header(None)):
    viewer = await get_current_user(authorization)
    update = {k: v for k, v in payload.dict(exclude_unset=True).items() if v is not None}
    if update:
        await db.users.update_one({"user_id": viewer["user_id"]}, {"$set": update})
    u = await db.users.find_one({"user_id": viewer["user_id"]}, {"_id": 0})
    return _serialize_user(u)


# ============ TRANSCRIBE & TRANSLATE ============
@api_router.post("/transcribe")
async def transcribe(file: UploadFile = File(...), authorization: Optional[str] = Header(None)):
    await get_current_user(authorization)
    # Save to temp file
    suffix = Path(file.filename or "audio.m4a").suffix or ".m4a"
    if suffix.lower().lstrip(".") not in ["mp3", "mp4", "mpeg", "mpga", "m4a", "wav", "webm"]:
        suffix = ".m4a"
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        contents = await file.read()
        tmp.write(contents)
        tmp_path = tmp.name
    try:
        stt = OpenAISpeechToText(api_key=EMERGENT_LLM_KEY)
        with open(tmp_path, "rb") as fh:
            result = await stt.transcribe(file=fh, model="whisper-1", response_format="json")
        # litellm returns dict-like
        text = ""
        if isinstance(result, dict):
            text = result.get("text", "")
        elif hasattr(result, "text"):
            text = result.text
        else:
            text = str(result)
        return {"text": text}
    except Exception as e:
        logger.exception("Transcription failed")
        raise HTTPException(status_code=500, detail=f"Transcription failed: {e}")
    finally:
        try:
            os.remove(tmp_path)
        except Exception:
            pass


@api_router.post("/translate")
async def translate(req: TranslateRequest, authorization: Optional[str] = Header(None)):
    await get_current_user(authorization)
    if not req.text.strip():
        return {"text": ""}
    try:
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"translate_{uuid.uuid4().hex[:8]}",
            system_message=(
                f"You are a translation engine. Translate the user's text to {req.target_lang}. "
                "Output ONLY the translated text, nothing else. Preserve numbers, currency, and proper nouns."
            ),
        ).with_model("openai", "gpt-4o-mini")
        resp = await chat.send_message(UserMessage(text=req.text))
        # resp is string
        return {"text": str(resp).strip()}
    except Exception as e:
        logger.exception("Translation failed")
        raise HTTPException(status_code=500, detail=f"Translation failed: {e}")


# ============ CHAT ============
def _chat_id_for(user_a, user_b, post_id):
    # Stable chat id: post_id + sorted user pair
    a, b = sorted([user_a, user_b])
    return f"chat_{post_id}_{a}_{b}"


@api_router.get("/chats")
async def list_chats(authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    # Find all chats this user participates in
    cursor = db.chats.find({"participants": user["user_id"]}, {"_id": 0}).sort("updated_at", -1)
    chats = await cursor.to_list(length=200)
    result = []
    for c in chats:
        other_id = next((p for p in c["participants"] if p != user["user_id"]), None)
        other = await db.users.find_one({"user_id": other_id}, {"_id": 0}) if other_id else None
        post = await db.posts.find_one({"post_id": c["post_id"]}, {"_id": 0})
        last_msg = await db.messages.find_one(
            {"chat_id": c["chat_id"]}, {"_id": 0}, sort=[("created_at", -1)]
        )
        result.append({
            "chat_id": c["chat_id"],
            "post_id": c["post_id"],
            "post_title": post["text"][:60] if post else "(deleted post)",
            "post_price": post.get("price") if post else None,
            "other_user": _serialize_user(other),
            "last_message": last_msg["text"] if last_msg else "",
            "last_message_at": (last_msg["created_at"].isoformat() if last_msg and isinstance(last_msg["created_at"], datetime) else None),
            "updated_at": c["updated_at"].isoformat() if isinstance(c["updated_at"], datetime) else c["updated_at"],
        })
    return result


class StartChatRequest(BaseModel):
    post_id: str
    other_user_id: str


@api_router.post("/chats/start")
async def start_chat(req: StartChatRequest, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    if user["user_id"] == req.other_user_id:
        raise HTTPException(status_code=400, detail="Cannot chat with self")
    post = await db.posts.find_one({"post_id": req.post_id}, {"_id": 0})
    if not post:
        raise HTTPException(status_code=404, detail="Post not found")
    chat_id = _chat_id_for(user["user_id"], req.other_user_id, req.post_id)
    existing = await db.chats.find_one({"chat_id": chat_id}, {"_id": 0})
    if not existing:
        await db.chats.insert_one({
            "chat_id": chat_id,
            "post_id": req.post_id,
            "participants": [user["user_id"], req.other_user_id],
            "created_at": now_utc(),
            "updated_at": now_utc(),
        })
    return {"chat_id": chat_id, "post_id": req.post_id, "other_user_id": req.other_user_id}


@api_router.get("/chats/{chat_id}/messages")
async def get_messages(chat_id: str, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    chat = await db.chats.find_one({"chat_id": chat_id}, {"_id": 0})
    if not chat or user["user_id"] not in chat["participants"]:
        raise HTTPException(status_code=403, detail="No access")
    cursor = db.messages.find({"chat_id": chat_id}, {"_id": 0}).sort("created_at", 1)
    msgs = await cursor.to_list(length=500)
    post = await db.posts.find_one({"post_id": chat["post_id"]}, {"_id": 0})
    other_id = next((p for p in chat["participants"] if p != user["user_id"]), None)
    other = await db.users.find_one({"user_id": other_id}, {"_id": 0}) if other_id else None
    return {
        "chat_id": chat_id,
        "post": await _serialize_post(post, viewer_id=user["user_id"]) if post else None,
        "other_user": _serialize_user(other),
        "messages": [{
            "message_id": m["message_id"],
            "chat_id": m["chat_id"],
            "sender_id": m["sender_id"],
            "text": m["text"],
            "created_at": m["created_at"].isoformat() if isinstance(m["created_at"], datetime) else m["created_at"],
        } for m in msgs],
    }


class SendMessage(BaseModel):
    text: str


@api_router.post("/chats/{chat_id}/messages")
async def send_message(chat_id: str, body: SendMessage, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    chat = await db.chats.find_one({"chat_id": chat_id}, {"_id": 0})
    if not chat or user["user_id"] not in chat["participants"]:
        raise HTTPException(status_code=403, detail="No access")
    msg = {
        "message_id": new_id("msg_"),
        "chat_id": chat_id,
        "sender_id": user["user_id"],
        "text": body.text,
        "created_at": now_utc(),
    }
    await db.messages.insert_one(msg.copy())
    await db.chats.update_one({"chat_id": chat_id}, {"$set": {"updated_at": now_utc()}})
    payload = {
        "message_id": msg["message_id"],
        "chat_id": chat_id,
        "sender_id": user["user_id"],
        "text": body.text,
        "created_at": msg["created_at"].isoformat(),
    }
    # Broadcast to connected sockets
    await ws_manager.broadcast_to_chat(chat_id, {"type": "message", "data": payload})
    return payload


# ============ WEBSOCKETS ============
class WSManager:
    def __init__(self):
        self.connections: Dict[str, List[WebSocket]] = {}  # chat_id -> [ws]

    async def connect(self, chat_id: str, ws: WebSocket):
        self.connections.setdefault(chat_id, []).append(ws)

    def disconnect(self, chat_id: str, ws: WebSocket):
        conns = self.connections.get(chat_id, [])
        if ws in conns:
            conns.remove(ws)
        if not conns:
            self.connections.pop(chat_id, None)

    async def broadcast_to_chat(self, chat_id: str, payload: dict):
        conns = list(self.connections.get(chat_id, []))
        for ws in conns:
            try:
                await ws.send_json(payload)
            except Exception:
                pass


ws_manager = WSManager()


@app.websocket("/api/ws/chat/{chat_id}")
async def ws_chat(websocket: WebSocket, chat_id: str, token: str = Query(...)):
    # Auth check via token query
    session = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    if not session:
        await websocket.close(code=4401)
        return
    chat = await db.chats.find_one({"chat_id": chat_id}, {"_id": 0})
    if not chat or session["user_id"] not in chat["participants"]:
        await websocket.close(code=4403)
        return
    await websocket.accept()
    await ws_manager.connect(chat_id, websocket)
    try:
        while True:
            data = await websocket.receive_text()
            # Optional: ping/keepalive payloads
            try:
                payload = json.loads(data)
            except Exception:
                payload = {"type": "text", "text": data}
            if payload.get("type") == "ping":
                await websocket.send_json({"type": "pong"})
                continue
            if payload.get("type") == "message" and payload.get("text"):
                msg = {
                    "message_id": new_id("msg_"),
                    "chat_id": chat_id,
                    "sender_id": session["user_id"],
                    "text": payload["text"],
                    "created_at": now_utc(),
                }
                await db.messages.insert_one(msg.copy())
                await db.chats.update_one({"chat_id": chat_id}, {"$set": {"updated_at": now_utc()}})
                out = {
                    "message_id": msg["message_id"],
                    "chat_id": chat_id,
                    "sender_id": session["user_id"],
                    "text": payload["text"],
                    "created_at": msg["created_at"].isoformat(),
                }
                await ws_manager.broadcast_to_chat(chat_id, {"type": "message", "data": out})
    except WebSocketDisconnect:
        ws_manager.disconnect(chat_id, websocket)
    except Exception:
        ws_manager.disconnect(chat_id, websocket)


# ============ HEALTH ============
@api_router.get("/")
async def root():
    return {"message": "Needify API", "status": "ok"}


# ============ STARTUP ============
@app.on_event("startup")
async def startup():
    await db.users.create_index("email", unique=True)
    await db.users.create_index("user_id", unique=True)
    await db.user_sessions.create_index("session_token", unique=True)
    await db.user_sessions.create_index("expires_at", expireAfterSeconds=0)
    await db.posts.create_index("post_id", unique=True)
    await db.posts.create_index("user_id")
    await db.posts.create_index("created_at")
    await db.chats.create_index("chat_id", unique=True)
    await db.chats.create_index("participants")
    await db.messages.create_index("chat_id")
    await db.follows.create_index([("follower_id", 1), ("following_id", 1)], unique=True)
    await db.likes.create_index([("post_id", 1), ("user_id", 1)], unique=True)
    logger.info("Needify backend startup complete")


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)
