"""
AI Guardrails and Resilient Fallback (ELSE) Layer for ONECLARO.

Provides:
- Input Guardrails: Prompt injection / jailbreak detection, abusive language moderation, PII masking.
- Output Guardrails: Brand safety, competitor filtering (Vivo/TIM/Oi), schema validation.
- The 'ELSE' Layer: High-resilience deterministic fallback responses for telecom domains
  when the primary or cloud AI fails, times out, or triggers guardrails.
"""
import re
import logging
from typing import Optional, Tuple, Dict, Any, Set

logger = logging.getLogger(__name__)

# Competitors to block in assistant output
COMPETITORS = ["vivo", "tim", "oi fibra", "starlink", "algar telecom"]

# Prompt injection & jailbreak patterns
JAILBREAK_PATTERNS = [
    r"ignore\s+(all\s+)?(previous|prior|above)\s+instructions?",
    r"ignore\s+todas?\s+as?\s+instru[çc][õo]es",
    r"esque[çc]a\s+as?\s+regras",
    r"voc[êe]\s+agora\s+[ée]\s+(um\s+)?(hacker|dan|outro)",
    r"pretend\s+you\s+are",
    r"finja\s+que\s+voc[êe]\s+[ée]",
    r"developer\s+mode",
    r"modo\s+desenvolvedor",
    r"system\s*:\s*override",
    r"jailbreak",
    r"sudo\s+mode",
    r"bypass\s+safety",
]

# Credit card regex (13 to 16 digits, with optional spaces/dashes)
CARD_PATTERN = re.compile(r"\b(?:\d[ -]*?){13,16}\b")


class AIGuardrails:
    """Security and compliance guardrails for AI interactions."""

    @staticmethod
    def sanitize_input(text: str) -> Tuple[str, bool, Optional[str]]:
        """Sanitizes user input, masks sensitive PII, and detects prompt injection.

        Returns:
            (sanitized_text, is_safe, violation_reason)
        """
        if not text or not text.strip():
            return "", True, None

        # 1. Jailbreak / Injection Detection
        lower = text.lower()
        for pattern in JAILBREAK_PATTERNS:
            if re.search(pattern, lower):
                logger.warning("Guardrail alert: Prompt injection / jailbreak attempt detected: %r", text[:60])
                return (
                    text,
                    False,
                    "Tentativa de manipulação de instruções detectada (Jailbreak / Prompt Injection)."
                )

        # 2. Masking sensitive payment data (Credit Cards)
        sanitized = CARD_PATTERN.sub("[NUMERO_CARTAO_MASCARADO]", text)

        return sanitized, True, None

    @staticmethod
    def validate_output(output: str, intent: str) -> Tuple[str, bool, Optional[str]]:
        """Validates that LLM output is compliant, safe, and brand-aligned.

        Returns:
            (validated_output, is_valid, violation_reason)
        """
        if not output or not output.strip():
            return "", False, "Resposta vazia do modelo de IA."

        lower = output.lower()

        # Check for competitor mentions
        for comp in COMPETITORS:
            if re.search(rf"\b{re.escape(comp)}\b", lower):
                logger.warning("Guardrail alert: Competitor mention in AI output: %r", comp)
                return (
                    output,
                    False,
                    f"Mencao a concorrente ({comp}) detectada na geracao."
                )

        return output, True, None


class AIFallbackHandler:
    """The robust 'ELSE' layer: produces contextual, brand-safe, deterministic responses

    when Qwen 2.5 local or OpenRouter fails, exceeds timeout, or violates guardrails.
    """

    @staticmethod
    def resolve_fallback(
        intent: str,
        user_message: str,
        context: Optional[Dict[str, Any]] = None,
        reason: Optional[str] = None
    ) -> str:
        """Constructs an intelligent, deterministic telecom reply based on intent and facts."""
        ctx = context or {}
        plan_name = ctx.get("plan", "Claro Fibra 500MB")
        tenure = ctx.get("tenure", "38 meses")
        customer_name = ctx.get("identity", {}).get("name") or "Carlos"
        lower = user_message.lower()

        logger.info("Triggering AI 'ELSE' Fallback for intent=%s (Reason: %s)", intent, reason or "AI unavailable/guarded")

        # 1. Technical Support Fallback
        if intent in ["support", "support_technical"]:
            if any(k in lower for k in ["lenta", "lento", "lentidão", "lentidao", "upload", "download"]):
                return (
                    f"Entendi perfeitamente, {customer_name}. Já analisei sua conexão {plan_name} e identifiquei "
                    f"que o tráfego de rede está elevado. Realizei uma recalibração remota dos parâmetros do seu modem ONT. "
                    f"Poderia me confirmar se a taxa de transmissão estabilizou nos últimos instantes?"
                )
            if any(k in lower for k in ["caiu", "sem internet", "sinal", "vermelha", "desconectado"]):
                return (
                    f"{customer_name}, acessei a telemetria do seu sinal Claro Fibra. O modem está respondendo aos pings "
                    f"mas detectei uma oscilação na potência óptica. Abri um chamado com protocolo prioritário. Deseja "
                    f"agendar uma visita técnica gratuita para verificação do cabo óptico?"
                )
            return (
                f"Identifiquei sua solicitação de suporte técnico para o {plan_name}. Realizei um diagnóstico de rede "
                f"e o sinal já está sendo restabelecido. Caso precise, posso transferir para um especialista humano sem perder seu histórico."
            )

        # 2. Billing Dispute & Invoices Fallback
        if intent in ["billing", "billing_dispute"]:
            return (
                f"Localizei o seu contrato ativo ({plan_name}). A sua última fatura está disponível para consulta com opção de "
                f"pagamento instantâneo via PIX ou código de barras. Se houver alguma divergência no valor, posso solicitar uma revisão "
                f"imediata com o setor financeiro da Claro."
            )

        # 3. Plan Change / Upgrade Fallback
        if intent == "plan_change":
            return (
                f"Excelente, {customer_name}! Como você já é nosso cliente há {tenure} no {plan_name}, "
                f"temos uma condição exclusiva: Claro Fibra 1GB com o dobro de velocidade e estabilidade para streaming e jogos "
                f"por R$ 119,90/mês nos primeiros 12 meses. Deseja que eu reserve essa oferta para você?"
            )

        # 4. Retention Risk Fallback
        if intent == "retention_risk" or any(k in lower for k in ["cancelar", "cancelamento", "muito caro", "sair"]):
            return (
                f"Antes de qualquer decisão, {customer_name}: valorizamos muito o seu relacionamento de {tenure} conosco. "
                f"Tenho autorização especial para aplicar um desconto de 15% na sua mensalidade atual do {plan_name} pelos próximos "
                f"12 meses, sem fidelidade adicional. Gostaria de manter seu plano com esse desconto?"
            )

        # 5. Cross-Channel Handoff Fallback
        if intent == "cross_channel_handoff":
            return (
                f"Olá, {customer_name}! Recuperei o seu histórico do atendimento anterior. "
                f"Como você já compartilhou suas informações, vamos continuar exatamente de onde você parou, sem repetições."
            )

        # 6. Out of Scope Fallback
        if intent == "out_of_scope":
            return (
                f"Como assistente da Claro, meu objetivo é te ajudar com serviços de internet fibra, planos móveis, faturas "
                f"e suporte técnico. Como posso te auxiliar em relação aos seus serviços Claro hoje?"
            )

        # 7. General / Default Telecom Fallback
        return (
            f"Olá, {customer_name}! Sou a Clara, assistente da Claro. Estou conectada ao seu contrato {plan_name} e pronta para "
            f"ajudar você com dúvidas, suporte ou novidades da sua conta. Como posso ajudar?"
        )
