"""
main.py
-------
FastAPI application entry point.
Endpoints:
  GET  /health  — service status + active LLM model
  POST /query   — accepts user query, returns structured LLM response + context passages
"""

import os
from typing import List

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator
from dotenv import load_dotenv

load_dotenv()  # Load .env before importing RAGPipeline

from rag import RAGPipeline, ACTIVE_MODEL

# ---------------------------------------------------------------------------
# App setup
# ---------------------------------------------------------------------------
app = FastAPI(
    title="KinetixAI — Fitness & Recovery Assistant",
    description=(
        "Domain-specific RAG-based knowledge assistant for fitness, "
        "injury recovery, and workout optimisation."
    ),
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],   # Lock down to frontend origin in production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialise the RAG pipeline once at startup
rag_pipeline = RAGPipeline(kb_path="knowledge_base.json")

# ---------------------------------------------------------------------------
# Pydantic schemas
# ---------------------------------------------------------------------------
MAX_QUERY_LENGTH = 500


class QueryRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=MAX_QUERY_LENGTH)

    @field_validator("query")
    @classmethod
    def strip_and_check(cls, v: str) -> str:
        stripped = v.strip()
        if not stripped:
            raise ValueError("Query must not be blank or whitespace.")
        return stripped


class DocumentResponse(BaseModel):
    id: str
    category: str
    title: str
    content: str


class QueryResponse(BaseModel):
    issue: str
    recommendations: List[str]
    alternatives: List[str]
    warning: str
    clarification_needed: str
    retrieved_documents: List[DocumentResponse]


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------
@app.get("/health", summary="Health check")
def health_check():
    """Returns service status and the active LLM model being used."""
    api_key_present = bool(os.environ.get("GROQ_API_KEY") and os.environ.get("GROQ_API_KEY") != "your_free_groq_api_key_here")
    return {
        "status": "healthy",
        "llm_model": ACTIVE_MODEL,
        "llm_ready": api_key_present,
        "llm_status": "Active" if api_key_present else "No API key — using fallback",
    }


@app.post("/query", response_model=QueryResponse, summary="Submit a fitness/recovery query")
def handle_query(req: QueryRequest):
    """
    Accepts a natural-language fitness or recovery query.
    Performs semantic retrieval from the knowledge base, constructs a
    grounded prompt, calls the LLM, and returns a structured JSON response.
    """
    try:
        llm_response, retrieved_docs = rag_pipeline.generate_response(req.query)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Pipeline error: {e}")

    return QueryResponse(
        issue=llm_response.get("issue", ""),
        recommendations=llm_response.get("recommendations", []),
        alternatives=llm_response.get("alternatives", []),
        warning=llm_response.get("warning", ""),
        clarification_needed=llm_response.get("clarification_needed", ""),
        retrieved_documents=retrieved_docs,
    )


# ---------------------------------------------------------------------------
# Dev entry point
# ---------------------------------------------------------------------------
if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
