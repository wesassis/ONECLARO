"""
OpenRouter Cloud AI Client with Guardrails & Resilient Telecom Fallbacks.

Connects directly to OpenRouter API (https://openrouter.ai/api/v1) for intent
classification, contextual analysis, and customer interaction.
"""
import json
import logging
from typing import Optional
import httpx

from src.oneclaro.config import settings
from src.oneclaro.prompts import SYSTEM_PROMPT
from src.oneclaro.schemas import LLMIntentOutput
from src.oneclaro.guardrails import AIGuardrails
from src.oneclaro.intent_engine import PCEU_INTENT_MAP, PCEU_INTENTS

logger = logging.getLogger(__name__)


class OpenRouterClient:
    """Enterprise client for OpenRouter Cloud AI with strict guardrails."""

    def __init__(
        self,
        base_url: Optional[str] = None,
        timeout: Optional[float] = None,
        api_key: Optional[str] = None,
        model: Optional[str] = None,
    ):
        raw_url = base_url or settings.OPENROUTER_BASE_URL or settings.LM_STUDIO_URL
        if not raw_url or not raw_url.strip() or not raw_url.startswith("http"):
            raw_url = "https://openrouter.ai/api/v1"
        self.base_url = raw_url.rstrip("/")

        self.timeout = timeout if timeout is not None else (settings.OPENROUTER_TIMEOUT or settings.LM_STUDIO_TIMEOUT or 8.0)
        self.api_key = api_key or settings.OPENROUTER_API_KEY or settings.LM_STUDIO_API_KEY
        self.model = model or settings.OPENROUTER_MODEL or settings.LM_STUDIO_MODEL or "qwen/qwen-2.5-7b-instruct"

    async def classify_intent(self, message: str) -> Optional[LLMIntentOutput]:
        """Classifies intent using OpenRouter AI with strict guardrails and fail-safe fallback."""
        if not message or not message.strip():
            return None

        # 1. INPUT GUARDRAILS: Prompt injection prevention & PII masking
        sanitized_msg, is_safe, reason = AIGuardrails.sanitize_input(message)
        if not is_safe:
            logger.warning("AI Input Guardrail triggered: %s", reason)
            return LLMIntentOutput(
                intent="out_of_scope",
                confidence=1.0,
                extracted_entities={"guardrail_violation": reason}
            )

        payload = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": sanitized_msg},
            ],
            "temperature": 0.1,
            "max_tokens": 256,
            "response_format": {"type": "json_object"},
        }

        headers = {
            "Content-Type": "application/json",
            "HTTP-Referer": "https://oneclaro.claro.com.br",
            "X-Title": "ONECLARO AI Copilot",
        }
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"

        effective_timeout = max(0.5, float(self.timeout or 8.0))
        endpoint = f"{self.base_url}/chat/completions" if not self.base_url.endswith("/chat/completions") else self.base_url

        try:
            async with httpx.AsyncClient(timeout=httpx.Timeout(effective_timeout, connect=min(3.0, effective_timeout))) as client:
                resp = await client.post(
                    endpoint,
                    json=payload,
                    headers=headers,
                )
                resp.raise_for_status()
                data = resp.json()
                raw = data["choices"][0]["message"]["content"]

                # 2. OUTPUT GUARDRAILS: Competitor filtering & safety validation
                validated_raw, is_valid, out_reason = AIGuardrails.validate_output(raw, "intent_classification")
                if not is_valid:
                    logger.warning("AI Output Guardrail violation: %s", out_reason)
                    return None

                parsed = json.loads(validated_raw)
                
                # Normalize intent using canonical PCEU map, defaulting to general_inquiry
                raw_intent = str(parsed.get("intent", "general_inquiry")).lower().strip()
                if "billing" in raw_intent or "fatura" in raw_intent or "pagamento" in raw_intent:
                    canonical_intent = "billing_dispute"
                elif "support" in raw_intent or "tecnic" in raw_intent or "técnic" in raw_intent:
                    canonical_intent = "support_technical"
                elif "plan" in raw_intent or "plano" in raw_intent:
                    canonical_intent = "plan_change"
                elif "handoff" in raw_intent or "canal" in raw_intent:
                    canonical_intent = "cross_channel_handoff"
                elif "scope" in raw_intent:
                    canonical_intent = "out_of_scope"
                else:
                    canonical_intent = PCEU_INTENT_MAP.get(raw_intent, "general_inquiry")
                if canonical_intent not in PCEU_INTENTS:
                    canonical_intent = "general_inquiry"
                parsed["intent"] = canonical_intent
                if "confidence" not in parsed or not isinstance(parsed["confidence"], (int, float)):
                    parsed["confidence"] = 0.95
                if "extracted_entities" not in parsed or not isinstance(parsed["extracted_entities"], dict):
                    parsed["extracted_entities"] = {}

                return LLMIntentOutput(**parsed)
        except (httpx.TimeoutException, httpx.ConnectError, httpx.HTTPStatusError, httpx.RequestError) as e:
            logger.info("OpenRouter AI service unavailable/timeout (%s). Engaging deterministic ELSE fallback.", type(e).__name__)
            return None
        except (json.JSONDecodeError, KeyError, TypeError, ValueError) as e:
            logger.warning("OpenRouter returned unparseable output (%s). Engaging deterministic ELSE fallback.", e)
            return None


    async def generate_reply(
        self,
        message: str,
        history: Optional[list] = None,
        context: Optional[dict] = None,
        intent: Optional[str] = None,
    ) -> Optional[str]:
        """Generates a dynamic conversational response from Clara using OpenRouter LLM."""
        if not message or not message.strip():
            return None

        # 1. Input Guardrails
        sanitized_msg, is_safe, reason = AIGuardrails.sanitize_input(message)
        if not is_safe:
            return None

        ctx = context or {}
        name = "Carlos"
        if isinstance(ctx.get("identity"), dict) and ctx["identity"].get("name"):
            name = ctx["identity"]["name"]
        plan = ctx.get("plan", "Claro Fibra 500MB")
        tenure = ctx.get("tenure", "38 meses")

        system_prompt = f"""Você é a Clara, a assistente virtual de inteligência artificial oficial da Claro.
Atenda o cliente de forma empática, natural, conversacional e altamente resolutiva.

Perfil do assinante autenticado:
- Nome: {name}
- Tempo de contrato: {tenure}
- Plano atual: {plan}
- Status: Ativo / Fidelizado

Diretrizes obrigatórias:
1. Compreenda com precisão a mensagem do cliente:
   - Se o cliente elogiar a conexão (ex: "internet muito boa", "tá ótima"), comemore e agradeça cordialmente. NUNCA diga que a internet está lenta se ele disse que está boa!
   - Se o cliente relatar lentidão ao subir ou trabalhar com grandes arquivos/vídeos, analise o perfil de alto consumo de upload e ofereça o upgrade para o Claro Fibra 1GB por R$ 119,90/mês (instalação grátis).
   - Se o cliente disser que leu e aceitou os termos ("Eu li e aceito os termos", "aceito os termos"), confirme a ativação do Claro Fibra 1GB por R$ 119,90/mês, informe que o modem ONT já foi provisionado para máxima estabilidade de upload e que a atualização já consta no perfil dele.
   - Se o cliente agradecer ("era só isso", "muito obrigado"), encerre calorosamente desejando um ótimo trabalho e reforçando que o histórico fica salvo sem precisar repetir nada.
2. Guardrails inegociáveis:
   - NUNCA mencione concorrentes (Vivo, TIM, Oi, etc.).
   - Seja concisa, natural e profissional (máximo 2 a 3 frases por resposta).
   - NUNCA peça dados que você já sabe (CPF, nome, plano).
"""

        messages = [{"role": "system", "content": system_prompt}]

        # Add recent conversation history for continuity
        if history and isinstance(history, list):
            for entry in history[-6:]:
                role = "assistant" if entry.get("role") in ["assistant", "system"] else "user"
                content = entry.get("content")
                if content and isinstance(content, str):
                    messages.append({"role": role, "content": content})

        messages.append({"role": "user", "content": sanitized_msg})

        payload = {
            "model": self.model,
            "messages": messages,
            "temperature": 0.6,
            "max_tokens": 200,
        }

        headers = {
            "Content-Type": "application/json",
            "HTTP-Referer": "https://oneclaro.claro.com.br",
            "X-Title": "ONECLARO AI Copilot",
        }
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"

        effective_timeout = max(0.5, float(self.timeout or 8.0))
        endpoint = f"{self.base_url}/chat/completions" if not self.base_url.endswith("/chat/completions") else self.base_url

        try:
            async with httpx.AsyncClient(timeout=httpx.Timeout(effective_timeout, connect=min(3.0, effective_timeout))) as client:
                resp = await client.post(
                    endpoint,
                    json=payload,
                    headers=headers,
                )
                resp.raise_for_status()
                data = resp.json()
                raw = data["choices"][0]["message"]["content"].strip()

                # Output Guardrails
                validated, is_valid, _ = AIGuardrails.validate_output(raw, intent or "general_inquiry")
                if not is_valid:
                    return None
                return validated
        except Exception as e:
            logger.info("OpenRouter generate_reply unavailable (%s). Engaging deterministic ELSE fallback.", e)
            return None


# Backward-compatible alias
LmStudioClient = OpenRouterClient
