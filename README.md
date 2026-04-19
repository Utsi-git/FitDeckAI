# KinetixAI — Fitness & Recovery Knowledge Assistant

**Domain:** Fitness & Recovery  
*Workout programming · Injury prevention · Recovery protocols*

A domain-specific, RAG-based AI assistant that answers fitness and injury-recovery questions using a curated knowledge base — never from unconstrained LLM knowledge alone.

---

## Architecture

```
Frontend (HTML/CSS/JS)
        │  HTTP  (fetch)
        ▼
  FastAPI Backend  ──► prompts.py  (templates)
        │
        ├─► rag.py  (FAISS retrieval + Gemini API call)
        │       │
        │       ├─ knowledge_base.json  (20 domain documents)
        │       └─ FAISS in-memory index (all-MiniLM-L6-v2 embeddings)
        │
        └─► /health · /query  (API endpoints)
```

---

## Quick Start

### 1 — Backend

```bash
cd backend
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
```

Copy `.env` and add your key:

```bash
# backend/.env
GEMINI_API_KEY=AQ.Ab8RN6KPGO3W_nuUfDxb0xF2J2MwsQ1M61mJDCvKNBA_m7FXuQ
```

Start the server:

```bash
uvicorn main:app --reload --port 8000
```

### 2 — Frontend

```bash
cd frontend
python3 -m http.server 3000
```

Open **http://localhost:3000** in your browser.

> **No API key?** The app still works — it returns a fallback response and displays the retrieved knowledge-base passages so you can inspect the retrieval pipeline.

---

## API Reference

### `GET /health`

```json
{
  "status": "healthy",
  "llm_model": "gemini-2.0-flash",
  "llm_ready": true,
  "llm_status": "Active"
}
```

### `POST /query`

**Request**
```json
{ "query": "My lower back hurts after deadlifts" }
```

**Response**
```json
{
  "issue": "Lower back pain during/after deadlifts",
  "recommendations": ["Engage lats before pulling", "Maintain neutral spine", "..."],
  "alternatives": ["Trap bar deadlift", "Romanian deadlift"],
  "warning": "If pain persists, consult a physiotherapist.",
  "clarification_needed": "",
  "retrieved_documents": [
    { "id": "doc1", "category": "injury", "title": "...", "content": "..." }
  ]
}
```

**Validation errors (400)**
- Empty query
- Query exceeds 500 characters

---

## Knowledge Base

`backend/knowledge_base.json` — 20 documents across 3 categories:

| Category  | Documents |
|-----------|-----------|
| `injury`  | Lower back pain, shoulder impingement, patellar tendinitis, tennis elbow, hamstring strain, hip flexor pain, shin splints |
| `workout` | Hypertrophy, strength training, cardio, progressive overload, mobility, core training, warm-up protocol |
| `recovery`| Protein intake, sleep & hormones, active recovery, cold exposure, hydration & electrolytes, foam rolling |

---

## Prompt Engineering

All templates live in **`backend/prompts.py`** (never inline in route handlers).

- **System prompt** — defines the KinetixAI persona and strict rules (context-only answers, out-of-scope refusal, vague query handling)
- **User prompt template** — injects retrieved passages + query, specifies exact JSON output schema

**LLM output schema:**
```json
{
  "issue": "...",
  "recommendations": [],
  "alternatives": [],
  "warning": "...",
  "clarification_needed": "..."
}
```

---

## Project Structure

```
Task_AI 1/
├── backend/
│   ├── main.py              # FastAPI app, input validation, endpoints
│   ├── rag.py               # RAG pipeline: FAISS retrieval + Gemini call
│   ├── prompts.py           # System prompt + user prompt template (dedicated file)
│   ├── knowledge_base.json  # 20 curated domain documents
│   ├── requirements.txt     # Python dependencies
│   └── .env                 # API key (NEVER committed)
└── frontend/
    ├── index.html           # Single-page UI
    ├── styles.css           # Full design system
    └── script.js            # App logic, state machine, API calls
```

---

## Design Decisions

| Decision | Rationale |
|---|---|
| FAISS + `all-MiniLM-L6-v2` | Fast, zero-cost semantic retrieval without a vector DB service |
| Top-3 retrieval | Enough context without overloading the prompt |
| `google-genai` SDK | Official replacement for deprecated `google-generativeai` |
| Pydantic `field_validator` | Rejects empty/whitespace queries and enforces the 500-char limit before the pipeline runs |
| Prompts in `prompts.py` | Required by spec; keeps generation logic and routing logic cleanly separated |
| JSON-only LLM output | Eliminates prose parsing; structured fields render directly in the UI |
