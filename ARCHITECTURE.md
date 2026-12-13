# VARSHA AI — System Architecture

## 1. Project Overview & Stack Boundaries
- **Application Name:** VARSHA AI
- **Goal:** A polished, fully functional AI chatbot web application designed for a college / final-year project demonstration.
- **Backend Framework:** Django + Django REST Framework (DRF) is the sole backend framework. FastAPI, Flask, Express, Next.js, and Node.js backend frameworks are excluded.
- **Frontend Framework:** React, TypeScript, Vite, and Tailwind CSS (Node.js is used strictly for frontend build/dev tooling via npm and Vite).
- **Runtime Environment:** Isolated Python 3.12 virtual environment (`nova-ai/.venv`), leaving existing system Python installations untouched.
- **Database:** SQLite (`backend/db.sqlite3`) for zero-infrastructure persistence.
- **Access Model:** Browser-session scoped access (no mandatory login/registration barrier during demos), ensuring each browser session maintains its own isolated conversation history.

---

## 2. High-Level Architecture

```text
React + TypeScript + Vite + Tailwind CSS (VARSHA AI Frontend)
   │
   ├── REST API (JSON, Browser Session + CSRF) ──► Django + Django REST Framework
   │                                                 │
   └── SSE Stream (StreamingHttpResponse) ───────────┤
                                                     ├──► AI Provider Service Layer
                                                     │      └── Google Gemini API (Primary)
                                                     │          + Extensible Provider Registry
                                                     │
                                                     └──► SQLite (db.sqlite3)
                                                            └── Conversations & Messages
```

---

## 3. Directory Layout

```text
nova-ai/
├── ARCHITECTURE.md
├── ROADMAP.md
├── .venv/                        # Python 3.12 virtual environment
├── backend/
│   ├── manage.py
│   ├── requirements.txt
│   ├── .env                      # Local secrets (GEMINI_API_KEY, DJANGO_SECRET_KEY, NOVA_ENCRYPTION_KEY)
│   ├── .env.example
│   ├── db.sqlite3                # SQLite database
│   ├── config/                   # Django settings (base, dev, prod), URLs, session auth, health check
│   ├── accounts/                 # Reserved Django app
│   ├── providers/                # Gemini API integration, model registry & error handling
│   ├── chat/                     # Conversation & Message models, CRUD & SSE streaming APIs
│   └── documents/                # Reserved Django app
└── frontend/                     # React + TypeScript + Vite + Tailwind CSS SPA
```

---

## 4. Modular AI Provider Architecture (`providers`)
- **Primary Provider:** Google Gemini REST API (`[generativelanguage.googleapis.com/v1beta](https://generativelanguage.googleapis.com/v1beta)`), authenticated server-side via `GEMINI_API_KEY` in `backend/.env`.
- **Zero Extra Dependencies:** Uses Python's standard library (`urllib.request`, `json`, `ssl`) so no heavy SDK installations are required.
- **Common Provider Interface (`BaseAIProvider` & `ProviderRegistry`):**
  - Defines uniform methods (`is_configured()`, `list_models()`, `generate_chat()`, `stream_chat()`), allowing additional providers (OpenAI-compatible, Anthropic Claude, Ollama) to be plugged in cleanly without modifying chat orchestration.
- **Credential Security & Redaction:**
  - `GEMINI_API_KEY` and `NOVA_ENCRYPTION_KEY` remain strictly server-side in `backend/.env`.
  - Serializers never expose API keys to the frontend, and `_sanitize_error()` redacts keys from upstream error messages.

---

## 5. Genuine Streaming & Cancellation Architecture
- **Streaming Transport:** Django `StreamingHttpResponse` emitting Server-Sent Events (`text/event-stream`) with `Cache-Control: no-cache` and `X-Accel-Buffering: no`.
- **End-to-End Cancellation:**
  1. Each active generation registers a `stream_id` mapped to a cancellation signal (`threading.Event` / `asyncio.Event`) and active upstream HTTP stream handle.
  2. Clicking **Stop Generation** in React aborts the browser `AbortController` **and** calls `POST /api/chat/streams/<stream_id>/cancel/`.
  3. Django sets the backend cancellation event, immediately closes the upstream provider HTTP connection (terminating token generation at OpenAI, Gemini, Anthropic, or Ollama), halts chunk iteration, and persists the partial assistant `Message` with `status="stopped"`.

---

## 6. SQLite Database Schema, Indexes & Constraints (`chat`)
1. **`Conversation` (`chat.Conversation`):** `session_key` (indexed), `title` (default `"New Chat"`), `provider` (default `"gemini"`), `model_name` (default `"gemini-2.5-flash"`), `created_at`, `updated_at`.
   - **Indexes:** Composite `(session_key, -updated_at)` (`chat_conv_sess_updated_idx`) for fast sidebar history queries.
2. **`Message` (`chat.Message`):** `conversation` (FK with `CASCADE`), `role` (`user`, `assistant`, `system`), `content`, `status` (`streaming`, `completed`, `stopped`, `error`), `created_at`.
   - **Indexes & Constraints:** Composite `(conversation, created_at)` (`chat_msg_conv_created_idx`) and `CheckConstraint`s enforcing valid `role` and `status` choices.

---

## 7. Security & File Storage Controls
- **Authentication & CSRF:** Django session cookies (`HttpOnly`, `SameSite=Lax`, `Secure` in production) with explicit CSRF token enforcement on all mutating endpoints.
- **Strict Tenant Isolation:** Every queryset for `Conversation`, `Message`, `UploadedFile`, `DocumentChunk`, and `UsageRecord` filters by `user=request.user` at the manager/viewset layer; object-level permission classes return `404`/`403` on cross-user access attempts.
- **Secure File Uploads:**
  - Strict allowlist: `.pdf`, `.txt`, `.docx`.
  - Configurable max upload size (`MAX_UPLOAD_SIZE_MB`, default 20 MB) enforced before full buffering.
  - Magic-byte / MIME inspection verifying file header matches extension (preventing disguised executables or HTML/SVG uploads).
  - UUID-based non-public storage paths outside static/public web roots; downloads served only through authenticated ownership-checked Django views with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`.
- **Rate Limiting:** DRF scoped throttling on authentication, chat streaming, and document uploads.

---

## 8. Automated Verification Strategy
Automated test suites (`manage.py test`) cover:
1. **Foundation & Health:** Settings loading, database connectivity, and `/api/health/` contract.
2. **Authentication & Sessions:** Registration, login, logout, CSRF enforcement, and password validation.
3. **Cross-User Data Isolation:** Ensuring User A cannot list, read, stream into, attach documents to, or delete User B's conversations, messages, files, chunks, or usage records.
4. **AI Provider Failure Handling:** Timeouts, invalid API keys, HTTP 429/500 responses, malformed upstream chunks, and credential redaction in logs/responses.
5. **Streaming Cancellation:** Verifying backend cancellation events fire, upstream provider streams close cleanly, partial content is saved with `status="stopped"`, and subsequent chunks are discarded.

