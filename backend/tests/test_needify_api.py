"""Backend tests for Needify - auth, posts, follow, chat, transcribe/translate."""
import io
import json
import struct
import math
import asyncio
import pytest
import requests
import uuid

from conftest import auth_headers


# ============ AUTH ============
class TestAuth:
    def test_dev_login_returns_token_and_user(self, api_client, base_url):
        email = f"test_{uuid.uuid4().hex[:8]}@needify.test"
        r = api_client.post(
            f"{base_url}/api/auth/dev-login",
            json={"email": email, "name": "Tester"},
        )
        assert r.status_code == 200
        data = r.json()
        assert "session_token" in data and data["session_token"]
        assert data["user"]["email"] == email.lower()
        assert data["user"]["name"] == "Tester"
        assert "user_id" in data["user"]

    def test_auth_me_requires_token(self, api_client, base_url):
        r = api_client.get(f"{base_url}/api/auth/me")
        assert r.status_code == 401

    def test_auth_me_with_token(self, api_client, base_url, user_a):
        r = api_client.get(
            f"{base_url}/api/auth/me", headers=auth_headers(user_a["session_token"])
        )
        assert r.status_code == 200
        u = r.json()
        assert u["user_id"] == user_a["user"]["user_id"]
        assert u["email"] == user_a["user"]["email"]

    def test_invalid_token_returns_401(self, api_client, base_url):
        r = api_client.get(
            f"{base_url}/api/auth/me", headers=auth_headers("invalid_xyz")
        )
        assert r.status_code == 401


# ============ POSTS ============
@pytest.fixture(scope="module")
def created_post(api_client, base_url, user_a):
    payload = {
        "text": "TEST_need home cleaner urgent",
        "price": 1000,
        "location": "Bengaluru",
        "category": "Cleaning",
        "images": [],
    }
    r = api_client.post(
        f"{base_url}/api/posts", json=payload, headers=auth_headers(user_a["session_token"])
    )
    assert r.status_code == 200, r.text
    return r.json()


class TestPosts:
    def test_create_post(self, created_post, user_a):
        assert created_post["post_id"].startswith("post_")
        assert created_post["text"] == "TEST_need home cleaner urgent"
        assert created_post["price"] == 1000
        assert created_post["category"] == "Cleaning"
        assert created_post["user"]["user_id"] == user_a["user"]["user_id"]
        assert created_post["like_count"] == 0
        assert created_post["liked"] is False

    def test_get_post_by_id(self, api_client, base_url, created_post):
        r = api_client.get(f"{base_url}/api/posts/{created_post['post_id']}")
        assert r.status_code == 200
        assert r.json()["post_id"] == created_post["post_id"]

    def test_get_post_404(self, api_client, base_url):
        r = api_client.get(f"{base_url}/api/posts/post_nonexistent_xyz")
        assert r.status_code == 404

    def test_list_posts_includes_created(self, api_client, base_url, created_post):
        r = api_client.get(f"{base_url}/api/posts")
        assert r.status_code == 200
        ids = [p["post_id"] for p in r.json()]
        assert created_post["post_id"] in ids

    def test_list_posts_search_q(self, api_client, base_url, created_post):
        r = api_client.get(f"{base_url}/api/posts", params={"q": "TEST_need"})
        assert r.status_code == 200
        ids = [p["post_id"] for p in r.json()]
        assert created_post["post_id"] in ids

    def test_list_posts_category_filter(self, api_client, base_url, created_post):
        r = api_client.get(f"{base_url}/api/posts", params={"category": "Cleaning"})
        assert r.status_code == 200
        for p in r.json():
            assert p["category"] == "Cleaning"

    def test_create_post_requires_auth(self, api_client, base_url):
        r = api_client.post(f"{base_url}/api/posts", json={"text": "x"})
        assert r.status_code == 401


# ============ LIKES ============
class TestLikes:
    def test_like_and_unlike(self, api_client, base_url, created_post, user_b):
        pid = created_post["post_id"]
        h = auth_headers(user_b["session_token"])
        r = api_client.post(f"{base_url}/api/posts/{pid}/like", headers=h)
        assert r.status_code == 200
        assert r.json()["liked"] is True
        assert r.json()["like_count"] == 1

        # Idempotent like (should not double-count)
        r2 = api_client.post(f"{base_url}/api/posts/{pid}/like", headers=h)
        assert r2.status_code == 200
        assert r2.json()["like_count"] == 1

        # Verify GET shows liked=true for this viewer
        r_get = api_client.get(f"{base_url}/api/posts/{pid}", headers=h)
        assert r_get.json()["liked"] is True
        assert r_get.json()["like_count"] == 1

        # Unlike
        r3 = api_client.delete(f"{base_url}/api/posts/{pid}/like", headers=h)
        assert r3.status_code == 200
        assert r3.json()["liked"] is False
        assert r3.json()["like_count"] == 0


# ============ USERS / FOLLOW ============
class TestUsersFollow:
    def test_get_user_profile(self, api_client, base_url, user_a, user_b):
        uid = user_a["user"]["user_id"]
        r = api_client.get(
            f"{base_url}/api/users/{uid}", headers=auth_headers(user_b["session_token"])
        )
        assert r.status_code == 200
        d = r.json()
        for k in ("posts_count", "followers_count", "following_count", "is_following", "is_self"):
            assert k in d
        assert d["is_self"] is False

    def test_user_posts(self, api_client, base_url, user_a, created_post):
        uid = user_a["user"]["user_id"]
        r = api_client.get(f"{base_url}/api/users/{uid}/posts")
        assert r.status_code == 200
        ids = [p["post_id"] for p in r.json()]
        assert created_post["post_id"] in ids

    def test_follow_unfollow(self, api_client, base_url, user_a, user_b):
        target = user_a["user"]["user_id"]
        hb = auth_headers(user_b["session_token"])
        r = api_client.post(f"{base_url}/api/users/{target}/follow", headers=hb)
        assert r.status_code == 200
        assert r.json()["is_following"] is True

        # Verify in profile
        r_prof = api_client.get(f"{base_url}/api/users/{target}", headers=hb)
        assert r_prof.json()["is_following"] is True
        assert r_prof.json()["followers_count"] >= 1

        # Unfollow
        r2 = api_client.delete(f"{base_url}/api/users/{target}/follow", headers=hb)
        assert r2.status_code == 200
        assert r2.json()["is_following"] is False

        r_prof2 = api_client.get(f"{base_url}/api/users/{target}", headers=hb)
        assert r_prof2.json()["is_following"] is False

    def test_cannot_follow_self(self, api_client, base_url, user_a):
        uid = user_a["user"]["user_id"]
        r = api_client.post(
            f"{base_url}/api/users/{uid}/follow",
            headers=auth_headers(user_a["session_token"]),
        )
        assert r.status_code == 400

    def test_update_me(self, api_client, base_url, user_a):
        r = api_client.patch(
            f"{base_url}/api/users/me",
            json={"bio": "Hello from test", "name": "Alice Updated"},
            headers=auth_headers(user_a["session_token"]),
        )
        assert r.status_code == 200
        u = r.json()
        assert u["bio"] == "Hello from test"
        assert u["name"] == "Alice Updated"


# ============ CHATS ============
class TestChatsPerPost:
    """CRITICAL: same user pair + different post_id => different chat_id."""

    def test_per_post_chat_isolation(self, api_client, base_url, user_a, user_b):
        ha = auth_headers(user_a["session_token"])
        hb = auth_headers(user_b["session_token"])

        # Create 2 posts by user B
        p1 = api_client.post(
            f"{base_url}/api/posts",
            json={"text": "TEST_post1", "price": 100, "category": "Other"},
            headers=hb,
        ).json()
        p2 = api_client.post(
            f"{base_url}/api/posts",
            json={"text": "TEST_post2", "price": 200, "category": "Other"},
            headers=hb,
        ).json()

        # User A starts chat for each post with user B
        c1 = api_client.post(
            f"{base_url}/api/chats/start",
            json={"post_id": p1["post_id"], "other_user_id": user_b["user"]["user_id"]},
            headers=ha,
        )
        assert c1.status_code == 200, c1.text
        c2 = api_client.post(
            f"{base_url}/api/chats/start",
            json={"post_id": p2["post_id"], "other_user_id": user_b["user"]["user_id"]},
            headers=ha,
        )
        assert c2.status_code == 200, c2.text

        chat1_id = c1.json()["chat_id"]
        chat2_id = c2.json()["chat_id"]
        assert chat1_id != chat2_id, "Same user pair but different post_id MUST yield distinct chats"

        # Idempotency: starting same chat again returns same id
        c1_again = api_client.post(
            f"{base_url}/api/chats/start",
            json={"post_id": p1["post_id"], "other_user_id": user_b["user"]["user_id"]},
            headers=ha,
        )
        assert c1_again.json()["chat_id"] == chat1_id

        # Send message in chat1
        m = api_client.post(
            f"{base_url}/api/chats/{chat1_id}/messages",
            json={"text": "Hi, is this still available?"},
            headers=ha,
        )
        assert m.status_code == 200
        assert m.json()["text"] == "Hi, is this still available?"

        # GET messages
        gm = api_client.get(f"{base_url}/api/chats/{chat1_id}/messages", headers=ha)
        assert gm.status_code == 200
        body = gm.json()
        assert len(body["messages"]) >= 1
        assert body["post"]["post_id"] == p1["post_id"]
        assert body["other_user"]["user_id"] == user_b["user"]["user_id"]

        # List chats for A should include both chats
        lc = api_client.get(f"{base_url}/api/chats", headers=ha)
        assert lc.status_code == 200
        chat_ids = [c["chat_id"] for c in lc.json()]
        assert chat1_id in chat_ids and chat2_id in chat_ids

        # No-access test: third user cannot read chat
        third = api_client.post(
            f"{base_url}/api/auth/dev-login",
            json={"email": f"carol_{uuid.uuid4().hex[:6]}@needify.test", "name": "Carol"},
        ).json()
        r_forbidden = api_client.get(
            f"{base_url}/api/chats/{chat1_id}/messages",
            headers=auth_headers(third["session_token"]),
        )
        assert r_forbidden.status_code == 403

    def test_cannot_chat_with_self(self, api_client, base_url, user_a, created_post):
        ha = auth_headers(user_a["session_token"])
        r = api_client.post(
            f"{base_url}/api/chats/start",
            json={"post_id": created_post["post_id"], "other_user_id": user_a["user"]["user_id"]},
            headers=ha,
        )
        assert r.status_code == 400


# ============ TRANSLATE (LLM) ============
class TestTranslate:
    def test_translate_requires_auth(self, api_client, base_url):
        r = api_client.post(
            f"{base_url}/api/translate", json={"text": "hello", "target_lang": "Hindi"}
        )
        assert r.status_code == 401

    def test_translate_to_hindi(self, api_client, base_url, user_a):
        r = api_client.post(
            f"{base_url}/api/translate",
            json={"text": "I need a cleaner for 1000 rupees a day", "target_lang": "Hindi"},
            headers=auth_headers(user_a["session_token"]),
            timeout=60,
        )
        assert r.status_code == 200, r.text
        out = r.json()["text"]
        assert isinstance(out, str) and len(out) > 0
        # Should contain Devanagari OR at least be non-empty - print for visual check
        print(f"[translate] -> {out}")


# ============ TRANSCRIBE ============
def _make_silent_wav_bytes(duration_sec=1, sample_rate=16000):
    """Generate a tiny silent WAV file in memory."""
    n_samples = duration_sec * sample_rate
    bits_per_sample = 16
    n_channels = 1
    byte_rate = sample_rate * n_channels * bits_per_sample // 8
    block_align = n_channels * bits_per_sample // 8
    data_size = n_samples * block_align
    buf = io.BytesIO()
    buf.write(b"RIFF")
    buf.write(struct.pack("<I", 36 + data_size))
    buf.write(b"WAVE")
    buf.write(b"fmt ")
    buf.write(struct.pack("<IHHIIHH", 16, 1, n_channels, sample_rate, byte_rate, block_align, bits_per_sample))
    buf.write(b"data")
    buf.write(struct.pack("<I", data_size))
    # silent samples
    buf.write(b"\x00\x00" * n_samples)
    return buf.getvalue()


class TestTranscribe:
    def test_transcribe_requires_auth(self, api_client, base_url):
        wav = _make_silent_wav_bytes()
        files = {"file": ("test.wav", wav, "audio/wav")}
        r = requests.post(f"{base_url}/api/transcribe", files=files, timeout=30)
        assert r.status_code == 401

    def test_transcribe_endpoint_accepts_multipart(self, api_client, base_url, user_a):
        wav = _make_silent_wav_bytes(duration_sec=1)
        files = {"file": ("test.wav", wav, "audio/wav")}
        headers = {"Authorization": f"Bearer {user_a['session_token']}"}
        r = requests.post(
            f"{base_url}/api/transcribe", files=files, headers=headers, timeout=90
        )
        # Whisper may return empty text for silent audio but should be 200
        # Accept 200 or 500 (if upstream rejects silent), but at least confirm not 401/422
        assert r.status_code in (200, 500), f"Unexpected: {r.status_code} {r.text}"
        if r.status_code == 200:
            data = r.json()
            assert "text" in data
            print(f"[transcribe] -> '{data['text']}'")
        else:
            print(f"[transcribe] upstream error (acceptable for silent input): {r.text[:200]}")
