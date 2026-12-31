import logging
import os
import threading
import time
from collections import defaultdict, deque
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from extractor import extract_brief
from schemas import AnalyzeRequest, AnalyzeResponse, ContradictionItem, RequirementItem
from verifier import verify_contradictions, verify_items

load_dotenv()

logger = logging.getLogger("briefready")
if not logger.handlers:
    logging.basicConfig(level=logging.INFO)

app = FastAPI(title="BriefReady API", version="2.1.0")

STATIC_DIR = Path(__file__).parent / "static"
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")

SAMPLE_MESSAGE = (
    "I need a modern website for my clothing business. Something simple, "
    "maybe 4-5 pages. Launch by Friday, actually next month is fine. "
    "I'll provide the logo, you handle everything else."
)

# Lightweight in-memory per-IP sliding-window rate limiter
RATE_LIMIT_MAX_REQUESTS = 10
RATE_LIMIT_WINDOW_SECONDS = 60.0
_rate_limit_lock = threading.Lock()
_request_timestamps: dict[str, deque[float]] = defaultdict(deque)

# Concurrency cap for live Gemini requests
_concurrency_semaphore = threading.BoundedSemaphore(4)


def _get_billing_tier() -> str:
    raw = os.getenv("GEMINI_BILLING_TIER", "unpaid").strip().lower()
    return "paid" if raw == "paid" else "unpaid"


def _get_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "").strip()
    if forwarded:
        first_ip = forwarded.split(",")[0].strip()
        if first_ip:
            return first_ip
    return request.client.host if request.client else "unknown"


def _check_rate_limit(client_ip: str) -> None:
    now = time.monotonic()
    cutoff = now - RATE_LIMIT_WINDOW_SECONDS
    with _rate_limit_lock:
        bucket = _request_timestamps[client_ip]
        while bucket and bucket[0] <= cutoff:
            bucket.popleft()
        if len(bucket) >= RATE_LIMIT_MAX_REQUESTS:
            raise HTTPException(
                status_code=429,
                detail="Too many requests from your IP. Please wait up to a minute and retry, or load the saved sample demo.",
            )
        bucket.append(now)

        # Prevent unbounded memory growth from stale IP entries
        if len(_request_timestamps) > 1000:
            stale_ips = [ip for ip, q in _request_timestamps.items() if not q or q[-1] <= cutoff]
            for ip in stale_ips:
                del _request_timestamps[ip]


@app.get("/")
def serve_index():
    return FileResponse(str(STATIC_DIR / "index.html"))


@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "gemini_configured": bool(os.getenv("GEMINI_API_KEY", "").strip()),
        "billing_tier": _get_billing_tier(),
    }


@app.post("/api/analyze", response_model=AnalyzeResponse)
def analyze_message(payload: AnalyzeRequest, request: Request):
    client_ip = _get_client_ip(request)
    _check_rate_limit(client_ip)

    raw_message = payload.message.strip()
    if len(raw_message) < 10:
        raise HTTPException(
            status_code=400,
            detail="Please paste a longer client message (at least 10 characters).",
        )

    acquired = _concurrency_semaphore.acquire(blocking=False)
    if not acquired:
        raise HTTPException(
            status_code=503,
            detail="Server is currently busy analyzing other requests. Your message is still intact — please retry in a moment.",
        )

    try:
        items, contradictions, model_used = extract_brief(raw_message)
        verified_items = verify_items(raw_message, items)
        verified_contradictions = verify_contradictions(raw_message, contradictions)
        return AnalyzeResponse(
            original_message=raw_message,
            items=verified_items,
            contradictions=verified_contradictions,
            is_sample_fallback=False,
            model_used=model_used,
        )
    except RuntimeError:
        logger.exception("Gemini configuration error during /api/analyze")
        raise HTTPException(
            status_code=503,
            detail="The analysis service is not configured on the server. You can still load the saved sample demo.",
        )
    except ValueError:
        logger.exception("Invalid structured JSON returned by model after retry")
        raise HTTPException(
            status_code=502,
            detail="The AI returned an invalid response after retrying. Your message is still intact — please retry or load the saved sample.",
        )
    except TimeoutError:
        logger.exception("Gemini API request timed out")
        raise HTTPException(
            status_code=504,
            detail="Gemini API request timed out. Your message is still intact — please retry or load the labeled sample demo.",
        )
    except Exception as exc:
        logger.exception("Unexpected error during /api/analyze")
        msg = str(exc)
        lower_msg = msg.lower()
        if "429" in msg or "RESOURCE_EXHAUSTED" in msg:
            raise HTTPException(
                status_code=429,
                detail="Gemini API rate limit reached. Please wait a moment and click Retry, or load the labeled sample demo.",
            )
        if "timeout" in lower_msg or "timed out" in lower_msg or "deadline_exceeded" in lower_msg:
            raise HTTPException(
                status_code=504,
                detail="Gemini API request timed out. Your message is still intact — please retry or load the labeled sample demo.",
            )
        raise HTTPException(
            status_code=502,
            detail="Analysis failed due to an upstream error. Your message is still intact — please retry or load the saved sample.",
        )
    finally:
        _concurrency_semaphore.release()


@app.get("/api/sample", response_model=AnalyzeResponse)
def get_sample():
    """Clearly labeled saved sample fallback for live demos during API outages."""
    items = [
        RequirementItem(
            category="deliverable",
            source_quote="website for my clothing business",
            interpreted_requirement="Deliverable: a website for a clothing business",
            status="Confirmed",
            priority="Not applicable",
        ),
        RequirementItem(
            category="responsibility",
            source_quote="I'll provide the logo",
            interpreted_requirement="Client supplies the logo",
            status="Confirmed",
            priority="Not applicable",
        ),
        RequirementItem(
            category="constraint",
            source_quote="I need a modern website for my clothing business.",
            interpreted_requirement="Visual style 'modern' is subjective and undefined",
            status="Unclear",
            uncertainty_reason="Subjective aesthetic adjective",
            priority="Before starting",
            suggested_question="Can you share 1-2 websites whose look matches what you mean by 'modern'?",
        ),
        RequirementItem(
            category="feature",
            source_quote="Something simple, maybe 4-5 pages.",
            interpreted_requirement="Page count and complexity are tentative",
            status="Unclear",
            uncertainty_reason="Conditional phrasing ('maybe') and vague adjective ('simple')",
            priority="Before quoting",
            suggested_question="Which exact pages do you need, and do you want online selling or only a showcase?",
        ),
        RequirementItem(
            category="date",
            source_quote="Launch by Friday, actually next month is fine.",
            interpreted_requirement="Two conflicting launch dates stated in the same message",
            status="Unclear",
            uncertainty_reason="Internal contradiction",
            priority="Before quoting",
            suggested_question="Should we plan for launch this Friday or next month?",
        ),
        RequirementItem(
            category="responsibility",
            source_quote="you handle everything else",
            interpreted_requirement="Ownership of text, photos, domain, and hosting is unsettled",
            status="Unclear",
            uncertainty_reason="Overly broad responsibility phrasing",
            priority="Before starting",
            suggested_question="Who will provide product photos and text, and who will pay for domain and hosting?",
        ),
        RequirementItem(
            category="budget",
            source_quote="",
            interpreted_requirement="Budget range is not mentioned",
            status="Missing",
            uncertainty_reason="Not stated in client message",
            priority="Before quoting",
            suggested_question="What budget range do you have in mind for this project?",
        ),
        RequirementItem(
            category="definition_of_done",
            source_quote="",
            interpreted_requirement="Revision rounds and final sign-off criteria are not mentioned",
            status="Missing",
            uncertainty_reason="Not stated in client message",
            priority="Before starting",
            suggested_question="How many revision rounds should be included, and who gives final approval?",
        ),
    ]
    contradictions = [
        ContradictionItem(
            topic="Launch date",
            evidence_a="Launch by Friday",
            evidence_b="actually next month is fine.",
            explanation="The client requests launch by Friday and immediately allows launching next month instead.",
        )
    ]
    verified_items = verify_items(SAMPLE_MESSAGE, items)
    verified_contradictions = verify_contradictions(SAMPLE_MESSAGE, contradictions)
    return AnalyzeResponse(
        original_message=SAMPLE_MESSAGE,
        items=verified_items,
        contradictions=verified_contradictions,
        is_sample_fallback=True,
        model_used="saved-sample",
    )
