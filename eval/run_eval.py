import argparse
import json
import sys
import time
from pathlib import Path

from dotenv import load_dotenv

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
load_dotenv()

from extractor import extract_brief
from verifier import verify_contradictions, verify_items

BETWEEN_CASES_DELAY_SECONDS = 2
RETRY_DELAY_SECONDS = 5


def is_retryable_api_error(exc: Exception) -> bool:
    if isinstance(exc, TimeoutError):
        return True
    msg = str(exc).lower()
    return (
        "429" in msg
        or "resource_exhausted" in msg
        or "timeout" in msg
        or "timed out" in msg
        or "deadline_exceeded" in msg
    )


def run_case_with_retry(message: str):
    for attempt in range(2):
        try:
            return extract_brief(message)
        except Exception as exc:
            if attempt == 0 and is_retryable_api_error(exc):
                print(
                    f"  Transient error ({type(exc).__name__}: {exc}). "
                    f"Retrying in {RETRY_DELAY_SECONDS}s..."
                )
                time.sleep(RETRY_DELAY_SECONDS)
                continue
            raise


def evaluate_case(case: dict, items: list, contradictions: list) -> list[str]:
    failures: list[str] = []

    # Build searchable haystack from verified or Missing items only
    searchable_parts = []
    for it in items:
        if it.status == "Missing" or it.evidence_check == "Verified":
            searchable_parts.append(it.category)
            searchable_parts.append(it.source_quote)
            searchable_parts.append(it.interpreted_requirement)
    haystack = " ".join(searchable_parts).lower()

    for term in case.get("expect_contains", []):
        if term.lower() not in haystack:
            failures.append(f"Missing expected term '{term}' in verified/missing items")

    missing_cats = {it.category for it in items if it.status == "Missing"}
    for cat in case.get("expect_missing_categories", []):
        if cat not in missing_cats:
            failures.append(f"Expected category '{cat}' to have a Missing item")

    if case.get("expect_contradiction"):
        verified_contradictions = [c for c in contradictions if c.evidence_check == "Verified"]
        if not verified_contradictions:
            failures.append("Expected at least one Verified contradiction, found none")

    for forbidden_cat in case.get("expect_forbid_confirmed_categories", []):
        bad = [
            it
            for it in items
            if it.category == forbidden_cat
            and it.status == "Confirmed"
            and it.evidence_check == "Verified"
        ]
        if bad:
            failures.append(
                f"Forbidden Confirmed category '{forbidden_cat}' appeared: {bad[0].source_quote!r}"
            )

    return failures


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Run BriefReady live evaluation suite.")
    parser.add_argument(
        "--limit",
        type=int,
        default=None,
        help="Optional maximum number of cases to run (default: all).",
    )
    args = parser.parse_args()
    if args.limit is not None and args.limit < 1:
        parser.error("--limit must be a positive integer.")
    return args


def main() -> None:
    args = parse_args()
    dataset_path = Path(__file__).parent / "eval_dataset.json"
    cases = json.loads(dataset_path.read_text(encoding="utf-8"))
    if args.limit is not None:
        cases = cases[: args.limit]

    passed_cases = 0
    failed_cases = 0
    passed_quotes = 0
    total_quotes_checked = 0
    flagged_quotes = 0
    verified_contradictions_total = 0
    flagged_contradictions_total = 0

    for idx, case in enumerate(cases):
        if idx > 0:
            time.sleep(BETWEEN_CASES_DELAY_SECONDS)

        print(f"\n--- {case['id']} ({idx + 1}/{len(cases)}) ---")
        try:
            items, contradictions, model = run_case_with_retry(case["message"])
        except Exception as exc:
            failed_cases += 1
            print(f"FAIL | API error after retry: {type(exc).__name__}: {exc}")
            continue

        verified_items = verify_items(case["message"], items)
        verified_contradictions = verify_contradictions(case["message"], contradictions)

        for it in verified_items:
            if it.status != "Missing":
                total_quotes_checked += 1
                if it.evidence_check == "Verified":
                    passed_quotes += 1
                else:
                    flagged_quotes += 1

        for c in verified_contradictions:
            if c.evidence_check == "Verified":
                verified_contradictions_total += 1
            else:
                flagged_contradictions_total += 1

        failures = evaluate_case(case, verified_items, verified_contradictions)
        if failures:
            failed_cases += 1
            print(
                f"FAIL | model={model} | items={len(verified_items)} | contradictions={len(verified_contradictions)}"
            )
            for reason in failures:
                print(f"  - {reason}")
        else:
            passed_cases += 1
            print(
                f"PASS | model={model} | items={len(verified_items)} | contradictions={len(verified_contradictions)}"
            )

    print("\n=== SUMMARY ===")
    print(f"Cases: {passed_cases} passed / {failed_cases} failed (total {len(cases)})")
    print(
        f"Item quotes: {passed_quotes}/{total_quotes_checked} verified verbatim | {flagged_quotes} flagged 'Check source'"
    )
    print(
        f"Contradictions: {verified_contradictions_total} verified verbatim | {flagged_contradictions_total} flagged 'Check source'"
    )

    if failed_cases > 0:
        sys.exit(1)


if __name__ == "__main__":
    main()
