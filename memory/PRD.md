# Needify - Product Requirements Document

## Overview
Needify is an Instagram-style social marketplace for short-term work and odd jobs. Users post needs (e.g. "need home cleaner for 3BHK, ₹1000/day, Andheri") and other users browse, message, and follow. Built as an Expo React Native app + FastAPI + MongoDB.

## Auth
- **Google Login** via Emergent-managed OAuth (`google-signin-button`).
- **Dev/quick login** via email-only POST `/api/auth/dev-login` for testing (`dev-signin-button`).
- (Phone OTP via Twilio was requested but deferred — requires user-provided Twilio Account SID, Auth Token, and Verify Service SID. Can be added on request.)

## Core Features
1. **Feed** — Instagram-style vertical feed of job posts with category chips. Pull-to-refresh.
2. **Create Post** — Multiline text + voice dictation (Whisper-1 via Emergent LLM key) + translate (GPT-4o-mini, 10 Indian languages) + up to 5 photos (base64) + price ₹ + location + category.
3. **Search** — Free-text search across text/location/category.
4. **Profile** — Self & other users; follow/unfollow; posts count, followers, following.
5. **Chat** — Per-post chat threads (same poster + different post = separate chat). Real-time via WebSockets with HTTP fallback. Sticky job-context card in chat header.
6. **Like/Comment** counters on each post.

## Tech Stack
- **Backend**: FastAPI, Motor (MongoDB), emergentintegrations (Whisper + GPT), httpx
- **Frontend**: Expo SDK 54, expo-router, expo-audio, expo-image-picker, expo-secure-store, @gorhom/bottom-sheet
- **Storage**: MongoDB collections — users, user_sessions, posts, follows, likes, chats, messages

## Design
- iOS-Native Clean aesthetic (monochrome + Apple-green ₹ price accent).
- White splash with black "Needify" logo (per user requirement).
- 5 bottom tabs (Home, Search, Post, Chats, Profile).

## Integrations
- **Emergent LLM Key** (`sk-emergent-...`) for Whisper-1 transcription + GPT-4o-mini translation.
- **Emergent Google Auth** for social sign-in.
- **WebSockets** for real-time chat.
