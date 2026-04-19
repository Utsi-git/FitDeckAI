"""
rag.py
------
RAG Pipeline: loads the knowledge base, builds the FAISS vector index,
retrieves relevant documents for a query, and calls the LLM.
"""

import json
import os
import re
import faiss
import numpy as np
from sentence_transformers import SentenceTransformer

from prompts import SYSTEM_PROMPT, build_prompt

# Active LLM model name — exposed via /health
ACTIVE_MODEL = "llama-3.1-8b-instant"


class RAGPipeline:
    def __init__(self, kb_path: str = "knowledge_base.json",
                 encoder_model: str = "all-MiniLM-L6-v2"):
        self.kb_path = kb_path
        self.encoder = SentenceTransformer(encoder_model)
        self.documents: list = []
        self.index = None
        self.llm_client = None

        # Initialise Groq client
        api_key = os.environ.get("GROQ_API_KEY")
        if api_key and api_key != "your_free_groq_api_key_here":
            try:
                from groq import Groq
                self.llm_client = Groq(api_key=api_key)
            except Exception as e:
                print(f"[RAG] Warning: Could not initialise LLM client: {e}")

        self._load_and_index()

    # ------------------------------------------------------------------
    # Knowledge-base loading & FAISS indexing
    # ------------------------------------------------------------------
    def _load_and_index(self) -> None:
        with open(self.kb_path, "r", encoding="utf-8") as f:
            self.documents = json.load(f)

        # Embed title + content together for richer matching
        texts = [f"{doc['title']}. {doc['content']}" for doc in self.documents]
        embeddings = self.encoder.encode(texts, show_progress_bar=False)

        dim = embeddings.shape[1]
        self.index = faiss.IndexFlatL2(dim)
        self.index.add(np.array(embeddings, dtype="float32"))
        print(f"[RAG] Indexed {len(self.documents)} documents (dim={dim}).")

    # ------------------------------------------------------------------
    # Retrieval
    # ------------------------------------------------------------------
    def retrieve(self, query: str, top_k: int = 3) -> list:
        q_vec = self.encoder.encode([query]).astype("float32")
        _, indices = self.index.search(q_vec, top_k)
        return [self.documents[i] for i in indices[0] if i < len(self.documents)]

    # ------------------------------------------------------------------
    # Generation
    # ------------------------------------------------------------------
    def generate_response(self, query: str) -> tuple[dict, list]:
        retrieved_docs = self.retrieve(query)

        # Build context string from retrieved passages
        context_lines = [
            f"[{i+1}] Title: {doc['title']}\n    Content: {doc['content']}"
            for i, doc in enumerate(retrieved_docs)
        ]
        context = "\n\n".join(context_lines)

        # Assemble the full prompt from prompts.py
        user_prompt = build_prompt(context=context, query=query)
        full_prompt = f"{SYSTEM_PROMPT}\n\n{user_prompt}"

        if self.llm_client:
            try:
                response = self.llm_client.chat.completions.create(
                    model=ACTIVE_MODEL,
                    messages=[
                        {"role": "user", "content": full_prompt}
                    ]
                )
                raw = response.choices[0].message.content.strip()
                # Strip markdown code fences if the model wraps them anyway
                raw = re.sub(r"^```(?:json)?\s*", "", raw)
                raw = re.sub(r"\s*```$", "", raw)
                parsed = json.loads(raw)
                return parsed, retrieved_docs
            except json.JSONDecodeError as e:
                print(f"[RAG] JSON parse error: {e}\nRaw output: {raw}")
                return _error_response("LLM returned invalid JSON. Please retry."), retrieved_docs
            except Exception as e:
                print(f"[RAG] LLM error: {e}")
                return _error_response(str(e)), retrieved_docs

        # ----------------------------------------------------------------
        # Fallback: no API key configured
        # ----------------------------------------------------------------
        return {
            "issue": (
                f"No LLM API key configured. Retrieved {len(retrieved_docs)} "
                "relevant passages from the knowledge base (shown below)."
            ),
            "recommendations": [
                "Get a free API key at console.groq.com",
                "Add your GROQ_API_KEY to backend/.env",
                "Restart the server after adding the key"
            ],
            "alternatives": [],
            "warning": "Responses are mocked — no LLM is active.",
            "clarification_needed": "",
        }, retrieved_docs


def _error_response(detail: str) -> dict:
    return {
        "issue": "An error occurred while generating the response.",
        "recommendations": [],
        "alternatives": [],
        "warning": detail,
        "clarification_needed": "",
    }
