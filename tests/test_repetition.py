import pytest
from src.oneclaro.repetition import RepetitionEngine, extract_facts


def test_extract_facts_fatura_value():
    facts = extract_facts("Minha fatura veio R$ 149,90")
    assert "valor_fatura:149.90" in facts


def test_extract_facts_topic_support():
    facts = extract_facts("minha internet caiu de novo")
    assert "topico:support_technical" in facts


def test_extract_facts_plan_change():
    facts = extract_facts("quero mudar de plano")
    assert "topico:plan_change" in facts


def test_no_repetition_on_first_message():
    repeated, reasons = RepetitionEngine.detect_repetition("quero mudar de plano", [])
    assert repeated is False
    assert reasons == []


def test_topic_repetition_detected_when_consecutive():
    previous = [
        {"role": "user", "content": "minha internet esta lenta", "intent": "support_technical"},
    ]
    repeated, reasons = RepetitionEngine.detect_repetition("minha internet caiu de novo", previous)
    assert repeated is True
    assert "topico:support_technical" in reasons


def test_topic_repetition_not_counted_for_different_topic():
    previous = [
        {"role": "user", "content": "minha internet esta lenta", "intent": "support_technical"},
    ]
    repeated, _ = RepetitionEngine.detect_repetition("quero mudar de plano", previous)
    assert repeated is False


def test_value_repetition_counted_even_after_other_messages():
    previous = [
        {"role": "user", "content": "minha fatura veio R$ 149,90", "intent": "billing_dispute"},
        {"role": "user", "content": "quero mudar de plano", "intent": "plan_change"},
    ]
    repeated, reasons = RepetitionEngine.detect_repetition("a fatura continua com valor R$ 149,90", previous)
    assert repeated is True
    assert "valor_fatura:149.90" in reasons