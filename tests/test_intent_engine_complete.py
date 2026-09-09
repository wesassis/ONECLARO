import re
from pathlib import Path

from src.oneclaro.intent_engine import IntentEngine, PCEU_INTENT_MAP
from src.oneclaro.schemas import LLMIntentOutput, UserMessage

ALL_SIX_INTENTS = [
    "support_technical",
    "billing_dispute",
    "plan_change",
    "cross_channel_handoff",
    "out_of_scope",
    "general_inquiry",
]


def test_llm_intent_output_accepts_all_six_intents():
    for intent in ALL_SIX_INTENTS:
        output = LLMIntentOutput(intent=intent, confidence=0.9)
        assert output.intent == intent


def test_keyword_classifier_plan_change():
    engine = IntentEngine()
    routed = engine.route(
        UserMessage(session_id="s-test", channel="web", content="quero mudar de plano")
    )
    assert routed.intent.intent == "plan_change"
    assert PCEU_INTENT_MAP.get(routed.intent.intent) == "plan_change"


def test_keyword_classifier_out_of_scope():
    engine = IntentEngine()
    routed = engine.route(
        UserMessage(session_id="s-test", channel="web", content="estou com dor de barriga")
    )
    assert routed.intent.intent == "out_of_scope"
    assert PCEU_INTENT_MAP.get(routed.intent.intent) == "out_of_scope"


def test_cross_channel_keyword_fallback():
    engine = IntentEngine()
    routed = engine.route(
        UserMessage(session_id="s-test", channel="web", content="falei no whatsapp antes")
    )
    mapped = PCEU_INTENT_MAP.get(routed.intent.intent, routed.intent.intent)
    assert mapped == "cross_channel_handoff"


MAIN_PY_PATH = Path(__file__).resolve().parents[1] / "src" / "main.py"

EXPECTED_SEEDED_SESSIONS = {
    "session-default",
    "session-support",
    "session-billing",
    "session-handoff",
    "session-general",
    "session-whatsapp",
}


def _extract_inserted_session_ids(source: str) -> set:
    pattern = re.compile(
        r"INSERT INTO session_registry.*?VALUES \('(session-[a-z]+)'",
        re.DOTALL,
    )
    return set(pattern.findall(source))


def test_reset_demo_seeds_all_sessions():
    source = MAIN_PY_PATH.read_text(encoding="utf-8")
    inserted = _extract_inserted_session_ids(source)
    missing = EXPECTED_SEEDED_SESSIONS - inserted
    assert not missing, f"reset_demo is missing INSERT seeds for: {sorted(missing)}"
