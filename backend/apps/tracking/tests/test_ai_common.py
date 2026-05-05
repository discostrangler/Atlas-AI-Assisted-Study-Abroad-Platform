"""Friendly mapping for upstream Gemini errors."""
from __future__ import annotations

import pytest

from apps.tracking.ai_common import friendly_ai_generation_error


FRIENDLY_503 = "The AI assistant is temporarily busy. Please try again in a moment."


@pytest.mark.parametrize(
    "raw",
    [
        "Gemini planning request failed: 503 UNAVAILABLE.",
        "Gemini call failed: RESOURCE_EXHAUSTED",
        "upstream returned status 429 too many requests",
        "Gemini returned 503 service unavailable",
        "model is currently experiencing high demand. Spikes in demand are usually temporary.",
        "the model is overloaded right now",
        "rate limit exceeded for project",
    ],
)
def test_busy_markers_map_to_503(raw):
    detail, status = friendly_ai_generation_error(Exception(raw))
    assert status == 503
    assert detail == FRIENDLY_503


def test_unrelated_error_keeps_502_with_raw_detail():
    raw = "Gemini returned invalid structured output: missing field 'reply'"
    detail, status = friendly_ai_generation_error(Exception(raw))
    assert status == 502
    assert raw in detail
    assert detail != FRIENDLY_503


def test_empty_message_is_treated_as_unknown():
    detail, status = friendly_ai_generation_error(Exception(""))
    assert status == 502
    assert detail == ""
