/* ───────────────────────────────────────────────────────────────────────
   script.js  —  FitDeck AI Frontend Logic
   ─────────────────────────────────────────────────────────────────────── */

const API_URL     = "http://localhost:8000";
const MAX_CHARS   = 500;
const WARN_AT     = 400;
const DANGER_AT   = 475;

// ── DOM references ──────────────────────────────────────────────────────
const form          = document.getElementById("query-form");
const input         = document.getElementById("query-input");
const charCount     = document.getElementById("char-count");
const submitBtn     = document.getElementById("submit-btn");
const validationMsg = document.getElementById("validation-msg");

const welcomeSection  = document.getElementById("welcome-section");
const loadingSection  = document.getElementById("loading-section");
const responseSection = document.getElementById("response-section");
const errorSection    = document.getElementById("error-section");

const statusDot   = document.getElementById("status-dot");
const statusLabel = document.getElementById("status-label");

// ── Boot ────────────────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
  checkHealth();
  bindChips();
  bindCharCounter();
  form.addEventListener("submit", handleSubmit);
});

// ── Health check ────────────────────────────────────────────────────────
async function checkHealth() {
  try {
    const res  = await fetch(`${API_URL}/health`);
    const data = await res.json();

    if (res.ok && data.status === "healthy") {
      statusDot.classList.add("ok");
      const modelShort = data.llm_model ?? "gemini-2.0-flash";
      statusLabel.textContent = data.llm_ready
        ? `Online · ${modelShort}`
        : `Online · no API key`;
    } else {
      throw new Error("unhealthy");
    }
  } catch {
    statusDot.classList.add("err");
    statusLabel.textContent = "API offline";
  }
}

// ── Suggestion chips ────────────────────────────────────────────────────
function bindChips() {
  document.querySelectorAll(".chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      input.value = chip.textContent.trim();
      updateCharCount();
      form.dispatchEvent(new Event("submit", { bubbles: true }));
    });
  });
}

// ── Character counter ────────────────────────────────────────────────────
function bindCharCounter() {
  input.addEventListener("input", updateCharCount);
}

function updateCharCount() {
  const len = input.value.length;
  charCount.textContent = `${len} / ${MAX_CHARS}`;
  charCount.classList.remove("warn", "danger");
  if (len >= DANGER_AT)    charCount.classList.add("danger");
  else if (len >= WARN_AT) charCount.classList.add("warn");
}

// ── Submit handler ───────────────────────────────────────────────────────
async function handleSubmit(e) {
  e.preventDefault();
  clearValidation();

  const query = input.value.trim();

  // Client-side validation
  if (!query) {
    showValidation("Please enter a question before submitting.");
    return;
  }
  if (query.length > MAX_CHARS) {
    showValidation(`Query must be ${MAX_CHARS} characters or fewer.`);
    return;
  }

  setUIState("loading", query);

  try {
    const res = await fetch(`${API_URL}/query`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ query }),
    });

    const data = await res.json();

    if (!res.ok) {
      // FastAPI sends { detail: "..." }
      const detail = Array.isArray(data.detail)
        ? data.detail.map((d) => d.msg).join(". ")
        : (data.detail ?? `Server error ${res.status}`);
      setUIState("error", query, detail);
      return;
    }

    setUIState("response", query, null, data);
  } catch (err) {
    setUIState("error", query, "Unable to reach the API. Is the server running?");
  }

  input.value = "";
  updateCharCount();
}

// ── UI state machine ─────────────────────────────────────────────────────
function setUIState(state, query = "", errorMsg = "", data = null) {
  // Hide all dynamic sections
  [welcomeSection, loadingSection, responseSection, errorSection].forEach(
    (el) => el.classList.add("hidden")
  );

  submitBtn.disabled = state === "loading";

  if (state === "loading") {
    loadingSection.classList.remove("hidden");
    return;
  }

  if (state === "response") {
    responseSection.innerHTML = buildResponseHTML(query, data);
    responseSection.classList.remove("hidden");
    bindContextToggle();
    return;
  }

  if (state === "error") {
    errorSection.innerHTML = buildErrorHTML(query, errorMsg);
    errorSection.classList.remove("hidden");
    return;
  }

  // "welcome"
  welcomeSection.classList.remove("hidden");
}

// ── Response builder ─────────────────────────────────────────────────────
function buildResponseHTML(query, d) {
  const recs  = d.recommendations  ?? [];
  const alts  = d.alternatives     ?? [];
  const docs  = d.retrieved_documents ?? [];

  let html = `<div class="response-card glass">`;

  // Query echo
  html += `<div class="query-echo"><strong>Query:</strong> ${esc(query)}</div>`;

  // ── Issue ──────────────────────────────────────────────────────────
  if (d.issue) {
    html += `
      <div class="field-block">
        <h3><span class="icon">🔍</span> Identified Issue</h3>
        <p>${esc(d.issue)}</p>
      </div>`;
  }

  // ── Recommendations ────────────────────────────────────────────────
  if (recs.length) {
    const items = recs
      .map((r, i) => `
        <li>
          <span class="bullet">${i + 1}</span>
          <span>${esc(r)}</span>
        </li>`)
      .join("");
    html += `
      <div class="field-block">
        <h3><span class="icon">✅</span> Recommendations</h3>
        <ul class="step-list">${items}</ul>
      </div>`;
  }

  // ── Alternatives ───────────────────────────────────────────────────
  if (alts.length) {
    const tags = alts.map((a) => `<span class="tag">${esc(a)}</span>`).join("");
    html += `
      <div class="field-block">
        <h3><span class="icon">🔄</span> Alternatives</h3>
        <div class="tag-list">${tags}</div>
      </div>`;
  }

  // ── Warning ────────────────────────────────────────────────────────
  if (d.warning) {
    html += `
      <div class="warning-box">
        <div class="warn-title">⚠ Safety Warning</div>
        <p>${esc(d.warning)}</p>
      </div>`;
  }

  // ── Clarification ──────────────────────────────────────────────────
  if (d.clarification_needed) {
    html += `
      <div class="clarify-box">
        <span>💬</span>
        <span>${esc(d.clarification_needed)}</span>
      </div>`;
  }

  // ── Collapsible context drawer ─────────────────────────────────────
  if (docs.length) {
    const docCards = docs.map((doc) => `
      <div class="doc-card">
        <div class="doc-meta">
          <span class="doc-title">${esc(doc.title)}</span>
          <span class="doc-cat">${esc(doc.category)}</span>
        </div>
        <p class="doc-content">${esc(doc.content)}</p>
      </div>`).join("");

    html += `
      <div class="context-drawer">
        <button class="context-toggle" id="ctx-toggle" aria-expanded="false"
                aria-controls="ctx-body">
          <svg class="chevron" width="14" height="14" viewBox="0 0 24 24" fill="none"
               stroke="currentColor" stroke-width="2.5"
               stroke-linecap="round" stroke-linejoin="round">
            <polyline points="6 9 12 15 18 9"></polyline>
          </svg>
          <span id="ctx-toggle-label">Show ${docs.length} retrieved knowledge passage${docs.length > 1 ? "s" : ""}</span>
        </button>
        <div class="context-body" id="ctx-body" role="region" aria-label="Retrieved context">
          <div class="context-inner">${docCards}</div>
        </div>
      </div>`;
  }

  html += `</div>`;
  return html;
}

// ── Context drawer toggle ────────────────────────────────────────────────
function bindContextToggle() {
  const btn  = document.getElementById("ctx-toggle");
  const body = document.getElementById("ctx-body");
  const lbl  = document.getElementById("ctx-toggle-label");
  if (!btn || !body) return;

  const docsCount = body.querySelectorAll(".doc-card").length;

  btn.addEventListener("click", () => {
    const isOpen = body.classList.toggle("open");
    btn.classList.toggle("open", isOpen);
    btn.setAttribute("aria-expanded", String(isOpen));
    lbl.textContent = isOpen
      ? `Hide knowledge passages`
      : `Show ${docsCount} retrieved knowledge passage${docsCount > 1 ? "s" : ""}`;
  });
}

// ── Error builder ────────────────────────────────────────────────────────
function buildErrorHTML(query, msg) {
  return `
    <div class="error-card">
      <h3>⚠ Request Failed</h3>
      ${query ? `<p style="margin-bottom:.5rem;color:var(--text-dim);font-style:italic">"${esc(query)}"</p>` : ""}
      <p>${esc(msg)}</p>
    </div>`;
}

// ── Validation helpers ───────────────────────────────────────────────────
function showValidation(msg) {
  validationMsg.textContent = msg;
  validationMsg.classList.remove("hidden");
  input.focus();
}
function clearValidation() {
  validationMsg.textContent = "";
  validationMsg.classList.add("hidden");
}

// ── HTML escape ──────────────────────────────────────────────────────────
function esc(str) {
  if (typeof str !== "string") return "";
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
