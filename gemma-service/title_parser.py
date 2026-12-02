"""Prompt construction and single-title normalization for Gemma 2 YT LoRA."""

import re

_TURN_BOUNDARY_RE = re.compile(
    r"<(?:start_of_turn|end_of_turn|eos|bos)>", re.IGNORECASE
)
_LEADING_LIST_RE = re.compile(r"^(?:\d+[\.\)\:]\s*|[-*•]\s+)")
_BOLD_WRAP_RE = re.compile(r"^\*\*(.+)\*\*$")


def build_title_prompt(topic: str, context: str = "") -> str:
    """Build the single-title user prompt matching AdamLucek/youtube-titles."""
    clean_topic = topic.strip()
    clean_context = context.strip()
    if clean_context:
        return f"Create a YouTube title about {clean_topic} ({clean_context})"
    return f"Create a YouTube title about {clean_topic}"


def clean_single_title(raw: str) -> str:
    """Extract and normalize one title from a LoRA completion."""
    if not isinstance(raw, str):
        return ""
    text = _TURN_BOUNDARY_RE.split(raw, maxsplit=1)[0].strip()
    # Keep the first non-empty line only; the adapter is trained on 1 title per turn.
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    if not lines:
        return ""
    line = _LEADING_LIST_RE.sub("", lines[0]).strip()
    bold_match = _BOLD_WRAP_RE.match(line)
    if bold_match:
        line = bold_match.group(1).strip()
    if len(line) >= 2 and (
        (line[0] == '"' and line[-1] == '"') or (line[0] == "'" and line[-1] == "'")
    ):
        line = line[1:-1].strip()
    return re.sub(r"\s+", " ", line)


def collect_unique_titles(candidates: list[str], count: int = 5) -> list[str]:
    """Deduplicate cleaned titles case-insensitively and require exactly `count` titles."""
    unique: list[str] = []
    seen: set[str] = set()
    for raw in candidates:
        title = clean_single_title(raw)
        if len(title) < 2:
            continue
        key = title.casefold()
        if key in seen:
            continue
        seen.add(key)
        unique.append(title)
        if len(unique) == count:
            return unique
    raise ValueError(f"Expected {count} distinct titles, got {len(unique)}.")
