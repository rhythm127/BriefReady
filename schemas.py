from typing import Literal
from pydantic import BaseModel, Field

CategoryType = Literal[
    "deliverable",
    "feature",
    "constraint",
    "date",
    "responsibility",
    "budget",
    "definition_of_done",
]

StatusType = Literal["Confirmed", "Unclear", "Missing"]
MissingPriorityType = Literal[
    "Before quoting",
    "Before starting",
    "Clarify later",
    "Not applicable",
]


class ExtractedRequirementItem(BaseModel):
    """Quote-first ordering forces the LLM to copy verbatim text before interpreting it."""

    category: CategoryType
    source_quote: str = Field(
        default="",
        description="Full verbatim clause copied from the client message. Leave empty ONLY when status is 'Missing'.",
    )
    interpreted_requirement: str = Field(
        description="Short, plain-English reading of what this means without inventing extra pages, numbers, or features.",
    )
    status: StatusType = Field(
        description="Confirmed = explicitly stated in message; Unclear = vague, conditional ('maybe'), or contradictory; Missing = important decision not mentioned.",
    )
    uncertainty_reason: str = Field(
        default="",
        description="Why this item is Unclear or Missing (e.g., subjective word, tentative count, contradictory dates, unstated ownership).",
    )
    priority: MissingPriorityType = Field(
        default="Clarify later",
        description="When the freelancer needs this resolved.",
    )
    suggested_question: str = Field(
        default="",
        description="Short, polite, specific question for the client if status is Unclear or Missing.",
    )


class ExtractedContradiction(BaseModel):
    """Single-message contradiction backed by two verbatim conflicting clauses."""

    topic: str = Field(
        description="Short label for what conflicts (e.g., 'Launch date', 'Budget', 'Scope').",
    )
    evidence_a: str = Field(
        description="First full verbatim clause copied from the client message.",
    )
    evidence_b: str = Field(
        description="Second full verbatim clause from the client message that conflicts with evidence_a.",
    )
    explanation: str = Field(
        description="Brief plain-English explanation of why the two clauses conflict.",
    )


class ExtractionPayload(BaseModel):
    """Schema requested from the Gemini model (excludes server-owned verification fields)."""

    items: list[ExtractedRequirementItem]
    contradictions: list[ExtractedContradiction] = Field(
        default_factory=list,
        description="Single-message contradictions backed by two verbatim clauses.",
    )


class RequirementItem(BaseModel):
    """Quote-first ordering forces the LLM to copy verbatim text before interpreting it."""

    category: CategoryType
    source_quote: str = Field(
        default="",
        description="Full verbatim clause copied from the client message. Leave empty ONLY when status is 'Missing'.",
    )
    interpreted_requirement: str = Field(
        description="Short, plain-English reading of what this means without inventing extra pages, numbers, or features.",
    )
    status: StatusType = Field(
        description="Confirmed = explicitly stated in message; Unclear = vague, conditional ('maybe'), or contradictory; Missing = important decision not mentioned.",
    )
    uncertainty_reason: str = Field(
        default="",
        description="Why this item is Unclear or Missing (e.g., subjective word, tentative count, contradictory dates, unstated ownership).",
    )
    priority: MissingPriorityType = Field(
        default="Clarify later",
        description="When the freelancer needs this resolved.",
    )
    suggested_question: str = Field(
        default="",
        description="Short, polite, specific question for the client if status is Unclear or Missing.",
    )
    # Populated deterministically by verifier.py (never trusted from LLM)
    evidence_check: Literal["Verified", "Check source", "Not applicable"] = "Not applicable"
    warning: str = ""


class ContradictionItem(BaseModel):
    """Structured contradiction with server-owned verification status."""

    topic: str
    evidence_a: str
    evidence_b: str
    explanation: str
    # Populated deterministically by verifier.py (never trusted from LLM)
    evidence_check: Literal["Verified", "Check source"] = "Check source"
    warning: str = ""


class AnalyzeRequest(BaseModel):
    message: str = Field(..., min_length=10, max_length=6000)


class AnalyzeResponse(BaseModel):
    original_message: str
    items: list[RequirementItem]
    contradictions: list[ContradictionItem] = Field(
        default_factory=list,
        description="Single-message contradictions detected verbatim.",
    )
    is_sample_fallback: bool = False
    model_used: str = ""
