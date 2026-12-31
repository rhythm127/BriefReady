import re
import string

from schemas import ContradictionItem, RequirementItem


def normalize_text(text: str) -> str:
    """Normalize only harmless formatting differences: curly quotes, dashes, NBSP, case, and whitespace."""
    if not text:
        return ""
    replacements = {
        "\u201c": '"',
        "\u201d": '"',
        "\u2018": "'",
        "\u2019": "'",
        "\u2013": "-",
        "\u2014": "-",
        "\u00a0": " ",
    }
    cleaned = text
    for old, new in replacements.items():
        cleaned = cleaned.replace(old, new)
    return " ".join(cleaned.lower().split())


def quote_in_message(raw_message: str, quote: str) -> bool:
    """
    Conservative exact quote matcher with word-boundary protection (no fuzzy matching).
    - Rejects empty quotes and quotes with fewer than 3 alphanumeric characters
      after stripping surrounding punctuation.
    - Uses (?<!\\w) / (?!\\w) only on edges that start/end with an alphanumeric character
      so phrases like "$10,000" or "4-5 pages" match while "pay" does not match "payment".
    """
    normalized_msg = normalize_text(raw_message)
    normalized_quote = normalize_text(quote)
    if not normalized_msg or not normalized_quote:
        return False

    stripped_core = normalized_quote.strip(string.punctuation + " ")
    alnum_count = sum(1 for ch in stripped_core if ch.isalnum())
    if alnum_count < 3:
        return False

    prefix = r"(?<!\w)" if normalized_quote[0].isalnum() else ""
    suffix = r"(?!\w)" if normalized_quote[-1].isalnum() else ""
    pattern = prefix + re.escape(normalized_quote) + suffix
    return re.search(pattern, normalized_msg) is not None


def verify_items(raw_message: str, items: list[RequirementItem]) -> list[RequirementItem]:
    """
    Conservative deterministic quote verifier.
    - Exact word-boundary match after safe normalization ONLY (no fuzzy matching).
    - Missing items do not require a quote and clear any spurious quote.
    - Any Confirmed/Unclear item whose quote fails verification is flagged
      as 'Check source' and excluded from the brief/checklist/questions.
    """
    for item in items:
        if item.status == "Missing":
            item.source_quote = ""
            item.evidence_check = "Not applicable"
            item.warning = ""
            continue

        if quote_in_message(raw_message, item.source_quote):
            item.evidence_check = "Verified"
            item.warning = ""
        else:
            item.evidence_check = "Check source"
            item.warning = (
                "Quoted phrase was not found verbatim in the client message. "
                "Review before confirming."
            )

    return items


def verify_contradictions(
    raw_message: str,
    contradictions: list[ContradictionItem],
) -> list[ContradictionItem]:
    """
    Verify both sides of each single-message contradiction verbatim.
    - Marked 'Verified' ONLY when BOTH evidence_a and evidence_b pass quote_in_message().
    - Otherwise marked 'Check source' with a clear warning.
    """
    for item in contradictions:
        a_ok = quote_in_message(raw_message, item.evidence_a)
        b_ok = quote_in_message(raw_message, item.evidence_b)

        if a_ok and b_ok:
            item.evidence_check = "Verified"
            item.warning = ""
        else:
            missing_parts = []
            if not a_ok:
                missing_parts.append("clause A")
            if not b_ok:
                missing_parts.append("clause B")
            item.evidence_check = "Check source"
            item.warning = (
                f"Contradiction {' and '.join(missing_parts)} could not be verified verbatim "
                "in the client message. Review before citing."
            )

    return contradictions
