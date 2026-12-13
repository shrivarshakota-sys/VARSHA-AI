# VARSHA AI — Project Roadmap

Streamlined implementation roadmap for the **VARSHA AI** college/final-year project demonstration.

---

## Phase 0: Architecture & Planning (Completed)
- Verified Windows environment and Python 3.12 toolchain.
- Defined streamlined Django + DRF + SQLite + React/Vite/Tailwind architecture (`ARCHITECTURE.md`).

---

## Phase 1: Django Backend Foundation (Completed)
- Created isolated Python 3.12 virtual environment (`nova-ai/.venv`).
- Installed core packages (`Django`, `djangorestframework`, `django-cors-headers`, `python-dotenv`).
- Configured Django project (`config`), SQLite database (`db.sqlite3`), `.env`, and `/api/health/`.

---

## Phase 2: SQLite Models, Google Gemini Integration & Chat APIs (Current Phase)
- Implement `Conversation` and `Message` SQLite models with indexes and constraints, and run Django migrations.
- Build Google Gemini provider integration (`providers/services.py`) using `GEMINI_API_KEY` from `backend/.env` with model selection and clean error handling.
- Implement DRF endpoints for provider/model listing, conversation CRUD (create, list/search, detail, rename, delete), and real AI message generation + SSE streaming (`StreamingHttpResponse`) scoped by browser session.
- Run `manage.py check` and comprehensive automated tests (`manage.py test`).

---

## Phase 3: Premium Dark React + Vite + Tailwind Frontend
- Scaffold `nova-ai/frontend` with React, TypeScript, Vite, and Tailwind CSS.
- Build the **VARSHA AI** dark interface: charcoal/black theme, purple/blue accent gradients, collapsible sidebar, conversation history, search, model selector, empty state with starter prompts, streaming chat bubbles, Markdown & syntax-highlighted code blocks with copy button, loading indicators, error handling, and mobile-responsive drawer.

---

## Phase 4: End-to-End Verification & Demo Documentation
- Verify full-stack flow between Vite frontend and Django backend with live Google Gemini responses.
- Update `README.md` with clear startup instructions and feature overview for the project demonstration.
