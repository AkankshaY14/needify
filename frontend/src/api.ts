import { storage } from '@/src/utils/storage';

const BASE = process.env.EXPO_PUBLIC_BACKEND_URL!;
const API = `${BASE}/api`;
const TOKEN_KEY = 'needify_session_token';

export async function getToken(): Promise<string | null> {
  return (await storage.secureGet<string>(TOKEN_KEY, '')) || null;
}

export async function setToken(t: string | null) {
  if (t) await storage.secureSet(TOKEN_KEY, t);
  else await storage.secureRemove(TOKEN_KEY);
}

async function request(path: string, opts: RequestInit = {}) {
  const token = await getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(opts.headers as Record<string, string> | undefined),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${API}${path}`, { ...opts, headers });
  if (!res.ok) {
    const txt = await res.text();
    let detail = txt;
    try { detail = JSON.parse(txt).detail || txt; } catch { /* noop */ }
    throw new Error(detail || `HTTP ${res.status}`);
  }
  const ct = res.headers.get('content-type') || '';
  return ct.includes('application/json') ? res.json() : res.text();
}

export const api = {
  // auth
  authMe: () => request('/auth/me'),
  authSession: (session_token: string) => request('/auth/session', { method: 'POST', body: JSON.stringify({ session_token }) }),
  authLogout: () => request('/auth/logout', { method: 'POST' }),
  authDevLogin: (email: string, name?: string) => request('/auth/dev-login', { method: 'POST', body: JSON.stringify({ email, name }) }),
  // posts
  listPosts: (q?: string, category?: string) => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (category && category !== 'All') params.set('category', category);
    return request(`/posts?${params.toString()}`);
  },
  createPost: (data: any) => request('/posts', { method: 'POST', body: JSON.stringify(data) }),
  getPost: (id: string) => request(`/posts/${id}`),
  deletePost: (id: string) => request(`/posts/${id}`, { method: 'DELETE' }),
  likePost: (id: string) => request(`/posts/${id}/like`, { method: 'POST' }),
  unlikePost: (id: string) => request(`/posts/${id}/like`, { method: 'DELETE' }),
  // users
  getUser: (id: string) => request(`/users/${id}`),
  userPosts: (id: string) => request(`/users/${id}/posts`),
  follow: (id: string) => request(`/users/${id}/follow`, { method: 'POST' }),
  unfollow: (id: string) => request(`/users/${id}/follow`, { method: 'DELETE' }),
  updateMe: (data: any) => request('/users/me', { method: 'PATCH', body: JSON.stringify(data) }),
  // translate
  translate: (text: string, target_lang: string) =>
    request('/translate', { method: 'POST', body: JSON.stringify({ text, target_lang }) }),
  // chats
  listChats: () => request('/chats'),
  startChat: (post_id: string, other_user_id: string) =>
    request('/chats/start', { method: 'POST', body: JSON.stringify({ post_id, other_user_id }) }),
  getMessages: (chat_id: string) => request(`/chats/${chat_id}/messages`),
  sendMessage: (chat_id: string, text: string) =>
    request(`/chats/${chat_id}/messages`, { method: 'POST', body: JSON.stringify({ text }) }),
};

export async function transcribe(uri: string): Promise<string> {
  const token = await getToken();
  const form = new FormData();
  // @ts-ignore - RN FormData accepts uri objects
  form.append('file', { uri, name: 'audio.m4a', type: 'audio/m4a' });
  const res = await fetch(`${API}/transcribe`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(txt || `HTTP ${res.status}`);
  }
  const data = await res.json();
  return data.text || '';
}

export function wsUrl(chat_id: string, token: string) {
  const url = new URL(`${BASE}/api/ws/chat/${chat_id}`);
  url.protocol = url.protocol.replace('http', 'ws');
  url.searchParams.set('token', token);
  return url.toString();
}

export const BACKEND_URL = BASE;
