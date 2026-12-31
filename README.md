# BriefReady — Evidence-Backed Project Brief Review (Round 2 MVP)

**Team:** RHYTHM (Solo Participant: Rhythm Saini)  
**Event:** CodeOfDuty Hackathon — Round 2 (The Build)  
**Live Demo:** https://briefready-rhythm.onrender.com/ *(No login required)*

BriefReady turns one pasted, vague client project request (WhatsApp, email, or DM) into a structured, editable **Project Brief**, an interactive **Deliverables Checklist**, and prioritized **Client Follow-Up Questions** — strictly separating confirmed requirements from unclear wording and missing decisions without turning guesses into facts.

---

## Round 2 Completed Features

- **Strict 3-Status Extraction:** Classifies every extracted point strictly as `Confirmed`, `Unclear`, or `Missing`. Verbatim verification failure is handled as a separate `Check source` flag — never a fourth status.
- **Deterministic Verbatim Quote Verification:** Every `Confirmed` and `Unclear` item must cite an exact substring from the client's original message, verified server-side in Python (`verifier.py`) before reaching the UI.
- **Single-Message Contradiction Detection:** Detects conflicting statements inside the same message (e.g., conflicting dates, budgets, or scope) as structured objects (`topic`, `evidence_a`, `evidence_b`, `explanation`), with both sides verified verbatim and surfaced in both the workspace banner and the Project Brief.
- **3-over-2 Bento Workspace & Flip Flashcards:**
  - Read-only **Original Client Message** with desktop hover **Live Evidence Trace** (hovering a verified card highlights its exact quote in the original message).
  - Interactive flip flashcards with front & back **Edit** (in-app modal) and **Remove** actions, plus an explicit **In Brief / Excluded** toggle on verified `Confirmed` items (`Missing` and `Unclear` items can never be promoted to `Confirmed`).
  - Deterministic **Pricing Readiness Indicator** (`X Needed Before Pricing` / `Ready to Price`) computed live from unresolved high-priority blockers.
- **Structured, Editable Project Brief:** Groups confirmed items cleanly into *Deliverables & Features*, *Scope Boundaries*, *Confirmed Project Details*, *Responsibilities*, *Acceptance Criteria & Context*, *Unresolved Contradictions*, and *To be confirmed* — with an **Expand** full-view modal and **Sync** protection so manual edits are never silently overwritten.
- **Interactive Deliverables Checklist:** Populated strictly from verified, included `deliverable` and `feature` items (excluding constraints and responsibilities), with checkboxes, custom item creation, per-item deletion, and one-click copy.
- **Prioritized Client Follow-Up & Export:** Deduplicates normalized duplicate questions (retaining the highest priority: *Ask before pricing* → *Ask before starting* → *Ask later*), formats a ready-to-send WhatsApp/email message, and supports one-click **Copy** and full **`Export .md`** download.
- **Zero-`innerHTML` Safe Rendering:** Vanilla HTML/CSS/JS using `textContent`, `createTextNode`, and `createElement` exclusively to prevent XSS payloads inside pasted client messages.
- **Honest Offline Fallback:** If the live Gemini API encounters quota/network errors, the error banner offers a clearly labeled **Load Offline Demo (Sample Data)** button backed by `GET /api/sample`, paired with an `Offline Sample Data` badge so live and sample outputs are never confused.

---

## Architecture & 4-Layer Defense Against Hallucinations

**Stack:** Python 3, FastAPI, Pydantic v2, Google GenAI SDK (`google-genai`), Vanilla HTML/CSS/JavaScript (stateless — no login, no database, no RAG, no external messaging integrations).

1. **Quote-First Structured Schema (`schemas.py`):** Orders `source_quote` before `interpreted_requirement` and `status` so the model conditions its reading on verbatim client text. Server-owned fields (`evidence_check`, `warning`) are excluded from the LLM schema.
2. **Scoped Extraction & Anti-Injection (`extractor.py`):** Calls the Gemini Interactions API (`client.interactions.create`, default `gemini-3.5-flash-lite` with fallback chain via `GEMINI_FALLBACK_MODELS`, `store=False`, zero tools). Neutralizes literal `<client_message>` tags inside pasted input, enforces input bounds (`10`–`6,000` chars), applies a 25s per-call timeout with SDK retry backoff disabled, and retries malformed JSON at most once per model.
3. **Conservative Deterministic Verifier (`verifier.py`):** Normalizes only case, curly quotes/apostrophes, en/em dashes, non-breaking spaces, and collapsed whitespace. Requires at least 3 alphanumeric characters after stripping outer punctuation and checks exact match with word boundaries (`(?<!\w)` / `(?!\w)` on alphanumeric edges). Zero fuzzy matching. Items failing verification are flagged `Check source` and excluded from generated brief/checklist/question text.
4. **Human-in-the-Loop UI & API Guardrails (`main.py`, `static/app.js`):** Per-IP sliding-window rate limit (10 req / 60s), concurrency cap (`BoundedSemaphore(4)`), safe non-leaking error responses with server-side logging, pre-submission privacy disclosure inside the input card, and mandatory human review before copying or exporting.

---

## Changes Made Since the Round 1 Plan

- **Model & SDK Alignment:** Implemented using the `google-genai` Interactions API (`gemini-3.5-flash-lite` primary with `gemini-3.5-flash` fallback) and strict Pydantic validation rather than generic prompt parsing.
- **Checklist Noise Reduction:** Restricted automatic Deliverables Checklist population strictly to verified `deliverable` and `feature` items after testing showed negated constraints (e.g., *"no payment gateway"*) and responsibilities cluttered the build checklist.
- **Prompt-Injection & Non-Project Hardening:** Added explicit prompt rules and empty-state UI handling (`"No project request found"`) for casual non-project chat (e.g., meeting invitations) and adversarial instructions embedded in pasted messages.
- **Grouped Brief & Plain-Language Labels:** Upgraded the brief from a flat confirmed list to categorized scope sections with a dedicated `To be confirmed:` block, and mapped internal priority enums (`Before quoting`, `Before starting`, `Clarify later`) to plain everyday labels (*Ask before pricing*, *Ask before starting*, *Ask later*).
- **Preview Evidence Trace in Round 2:** Added desktop hover-based source quote highlighting as an early preview; full click/tap/keyboard **Click-to-Highlight** traceability remains a dedicated Round 3 deliverable.

---

## Local Setup & Deployment

```bash
python -m venv .venv
# Windows PowerShell:
.venv\Scripts\Activate.ps1
# macOS / Linux:
source .venv/bin/activate

pip install -r requirements.txt
copy .env.example .env   # Windows (use `cp .env.example .env` on macOS/Linux)
```

### Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | *(required for live analysis)* | Server-side Gemini API key (never exposed to the browser). |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Primary Gemini model passed to `client.interactions.create`. |
| `GEMINI_FALLBACK_MODELS` | `gemini-3.5-flash-lite,gemini-3.5-flash` | Comma-separated fallback chain for transient 503/429/timeout spikes. |
| `GEMINI_THINKING_LEVEL` | `medium` | Thinking level passed in `generation_config` (omitted on `gemini-2.5*`). |
| `GEMINI_BILLING_TIER` | `unpaid` | Exposed on `GET /api/health` for deployment/tier verification (`unpaid` by default). |

### Run Locally

```bash
uvicorn main:app --reload
```
Open `http://127.0.0.1:8000` in your browser.

### Render Deployment Command

```bash
uvicorn main:app --host 0.0.0.0 --port $PORT
```

---

## Testing & Verification

| Suite | Command | Scope & Latest Result |
| --- | --- | --- |
| **Offline Unit Tests** | `python -m unittest discover -s tests -v` | **13/13 passed** — deterministic quote normalization, word boundaries, contradiction verification, and XSS/tag neutralization (no API key required). |
| **Synthetic Eval Suite** | `python eval/run_eval.py` | **19/20 passed** across clear, vague, conditional, polite, negation, contradiction, Hinglish, messy chat, and prompt-injection cases (1 transient Google 503 spike; **74/74 quotes** and **4/4 contradictions** verified verbatim). |
| **Strict Judge Pack** | `python eval/run_judge_pack.py` | **29/29 passed** (`T01`–`T28`, `T30`; `T29` and `T31`–`T34` verified manually in browser). **91/91 quotes verified verbatim**, **5/5 contradictions verified**, **9.02s average latency**. Full per-case output saved in `eval/judge_pack_report.md`. |

*Note on evaluation honesty:* Automated assertions verify schema validity, verbatim quoting, and key semantic traps (negation, injection, contradiction, non-project chat), but do not replace human semantic review across every possible phrasing.

---

## Known Limitations

- **Verbatim match ≠ semantic approval:** Passing `verifier.py` proves a phrase exists in the client message; it does not guarantee the AI interpreted subtle intent, sarcasm, or audience context correctly (e.g., an audience sentence like *"The site is for our members"* can occasionally be tagged as a `feature`). Human review and editing are always required before sending anything to a client.
- **Prompt-injection hardening reduces risk, not to zero:** Delimiter neutralization, zero tools, and strict system instructions resist common injection attempts, but adversarial phrasing cannot be guaranteed 100% immune.
- **Fallback latency under provider spikes:** Average response time is ~9s, though rare upstream 500/503 spikes can trigger fallback retries (up to ~47s observed in stress testing).
- **Single-worker MVP rate limiting:** The in-memory per-IP rate limiter (`X-Forwarded-For` aware for reverse proxies like Render) and concurrency semaphore reset on restart and do not synchronize across multiple workers.
- **Privacy & 18+ eligibility:** BriefReady is stateless (no database). When deployed on Google's unpaid Gemini API tier (`GEMINI_BILLING_TIER=unpaid`), Google's unpaid-tier terms apply; users should be 18+ and avoid pasting confidential or sensitive personal client data.

---

## Round 3 Planned Improvements (Locked Roadmap)

1. **Reply Checker (Living Brief):** Paste subsequent client replies to reconcile against open `Unclear`/`Missing` items, distinguish intentional revisions from cross-message contradictions (citing quotes from both messages), require explicit **Approve / Reject** diff actions while preserving prior manual edits, and store project history locally (`localStorage` + JSON export).
2. **Click-to-Highlight Quotes (Evidence Traceability Mode):** Upgrade Round 2's desktop hover preview into full click, tap, and keyboard-accessible source navigation with normalized-offset matching (so curly quotes/whitespace never break highlighting) and cycling across repeated quote occurrences.
3. **User-Controlled Privacy Masking:** Browser-side pre-send scanner that previews automatic masking of emails, phone numbers, and URLs (`[EMAIL_1]`, `[PHONE_1]`, `[URL_1]`), provides manual redaction for names/company details (with explicit disclosure that automated detection is incomplete), sends only the user-approved masked text to Gemini, and preserves local traceability without transmitting raw values.

---

## Team Contribution & Disclosures

- **Solo Contributor — Rhythm Saini (Team RHYTHM):** End-to-end problem research, system architecture, FastAPI backend, Pydantic schemas, deterministic quote verifier, frontend UI/UX, automated evaluation suites, deployment, and documentation.
- **External APIs & Libraries:** Google Gemini API (`google-genai`), FastAPI, Uvicorn, Pydantic, python-dotenv.
- **Visual Direction & AI Assistance Disclosure:** Monochrome dark Bento UI inspired by clean Arclight/Linear design patterns (written from scratch in vanilla CSS). Round 1 background research assisted by NotebookLM; code generation, debugging, and critical review assisted by Gemini, ChatGPT, and Claude.