"""
ONECLARO repetition engine.
Detects when a customer repeats information already informed in the journey,
so the platform can acknowledge the memory and never re-ask.

ATRIUM — PCEU Sprint 2. Promise: "Conta uma vez. A Claro não se esquece."
"""
import re

TOPIC_KEYWORDS: dict[str, list[str]] = {
    "support_technical": [
        "lenta", "lento", "lentidão", "lentidao", "caindo", "caiu", "roteador",
        "quedas", "instável", "instavel", "sem sinal", "não funciona", "nao funciona",
    ],
    "billing_dispute": [
        "fatura", "boleto", "cobrança", "cobranca", "pagamento",
        "valor errado", "veio errado", "conta veio",
    ],
    "plan_change": [
        "mudar de plano", "trocar de plano", "recomenda um plano",
        "recomende um plano", "qual plano", "mais velocidade",
        "quero outro plano", "novo plano",
    ],
}


def extract_facts(text: str) -> set:
    facts: set = set()
    lower = text.lower()

    m = re.search(r"R\$\s?([0-9]+[.,][0-9]{2})", text, re.IGNORECASE)
    if m:
        facts.add("valor_fatura:" + m.group(1).replace(",", "."))

    m = re.search(r"\b[0-9]{3}\.[0-9]{3}\.[0-9]{3}-[0-9]{2}\b", text)
    if m:
        facts.add("cpf:" + m.group(0))

    m = re.search(r"\(?[0-9]{2}\)?\s?[0-9]{4,5}-[0-9]{4}", text)
    if m:
        facts.add("telefone:" + m.group(0))

    is_positive = any(p in lower for p in ["boa", "ótima", "otima", "excelente", "rápida", "rapida", "maravilha", "perfeita", "satisfeito"])
    for intent, keywords in TOPIC_KEYWORDS.items():
        if intent == "support_technical" and is_positive:
            continue
        if any(k in lower for k in keywords):
            facts.add("topico:" + intent)

    return facts


QUERY_KEYWORDS = [
    "ver se", "já foi", "ja foi", "corrigida", "corrigiu", "corrigiram",
    "status", "consultar", "como tá", "como ta", "como está", "como esta",
    "andamento", "resultado", "solução", "solucao", "ver o boleto",
    "segunda via", "2a via", "2ª via", "foi corrigida", "foi ajustada",
]


class RepetitionEngine:
    @staticmethod
    def detect_repetition(
        new_text: str,
        previous_user_entries: list[dict],
    ) -> tuple[bool, list[str]]:
        """Return (repeated, reasons) comparing the new message with prior user messages."""
        if not previous_user_entries:
            return False, []

        lower_new = new_text.lower()
        if any(k in lower_new for k in QUERY_KEYWORDS):
            return False, []

        new_facts = extract_facts(new_text)
        if not new_facts:
            return False, []

        reasons: set = set()
        last_facts = extract_facts(previous_user_entries[-1].get("content", ""))

        for entry in previous_user_entries:
            prev_facts = extract_facts(entry.get("content", ""))
            for fact in new_facts:
                if fact not in prev_facts:
                    continue
                if fact.startswith("topico:"):
                    # topic repetition only counts when the immediately previous
                    # user message carried the same topic
                    if fact not in last_facts:
                        continue
                reasons.add(fact)

        return len(reasons) > 0, sorted(reasons)

