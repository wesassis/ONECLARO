# PITCH COMPLIANCE — PITCH_NARRATIVO.txt vs Platform

> Every pain stated in the pitch (PITCH_NARRATIVO.txt v2.0) mapped to its
> implementation in the ONECLARO/CLARA platform. English dev doc; UI copy stays
> PT-BR (product language).

## Pain → Implementation matrix

| # | Pain (they said) | Promise (we deliver) | Platform implementation | Status |
|---|---|---|---|---|
| 1 | "Pro cliente é uma Claro só — não são 25 Claros." | One relationship, one context, one memory | `session_registry` (context JSONB) + `customer_journey_shadow` + Redis hot-session cache (`src/oneclaro/cache.py`) | ✅ |
| 2 | "Repetição de informações entre os canais." | Client tells it once; Claro remembers | `src/oneclaro/repetition.py` — `detect_repetition` + acknowledgment "Você já me contou isso antes..." + `repetition_count` badge (green `0 · meta zero ✓` / red `falha da promessa`) | ✅ |
| 3 | "Três WhatsApps, cada um com a sua inteligência." | One voice, one history, any channel | Single Clara persona: chat client view + WhatsApp simulator (floating phone in Demo view) share one session memory (`session-handoff`) | ✅ |
| 4 | "Será que eu tô na Claro mesmo? Será que não é golpe?" | Consistent identity, trust back | **NEW — Verified identity badges**: "✓ Verificada" in chat header (`JITDashboard.tsx`) and WhatsApp simulator header (`App.tsx`) | ✅ NEW |
| 5 | "Se não resolve no digital, ele liga para o call center." | Wrong channel becomes passage, not dead end | Handoff flow: `handoff_pending` → admin queue → agent resolves → copilot suggestions; phone is a first-class channel in the journey (telefone → whatsapp → web) | ✅ |
| 6 | "Três squads iam fazer três integrações idênticas." | Integrate once; platform serves all | One API contract (`/v1/chat/*`, `/ingest`, `/context/{user_id}`) consumed by every channel (pitch §8 — connect once, reuse forever) | ✅ |
| 7 | "Não é qualidade, é integração. Ótimos diferentes." | Continuity without touching anyone's autonomy | Platform layers memory ON TOP: channel-specific replies still produced per channel; shared context is additive | ✅ |
| 8 | "Não é um desafio que só com IA se resolve." | Proof starts with the client | Intent engine works with keyword fallback (no LLM required): `src/oneclaro/intent_engine.py` | ✅ |
| 9 | "Se não teve vergonha de lançar, é porque demorou demais." | Pilot in 90 days, not a 2-year project | Single demo state re-seeded by `POST /v1/admin/reset-demo` (6 sessions, one click) | ✅ |

## Carlos story (pitch §4) — "DEPOIS" demo beats

| Pitch beat | Platform implementation | Status |
|---|---|---|
| 1. Carlos writes on WhatsApp "minha fatura veio errada" | WhatsApp simulator sends to `session-handoff` (channel whatsapp) | ✅ |
| 2. Platform answers knowing plan + R$ 30,00 delta, ZERO questions | **NEW** — `build_contextual_reply` in `src/main.py`: billing reply = "Entendi, Carlos. A fatura do seu Claro Fibra 500MB veio R$ 30,00 a mais do que o combinado. Vou encaminhar você para quem cuida de fatura — sem precisar repetir nada. Você está conosco há 38 meses." (delta detected from real history facts; support/plan/cross-channel replies equally context-aware; verified by `tests/test_pitch_continuity.py` — no CPF/name/account questions) | ✅ NEW |
| 3. Agent receives the conversation summary and opens with continuity | Admin panel shows "Clara reconhece a jornada — resumo" (`ai_summary`) + "História da jornada — transcrição"; **NEW** — `build_copilot_suggestions` opens with "Carlos, já vi sobre a fatura que você relatou no WhatsApp. Vou corrigir." (source channel derived from real journey history) | ✅ NEW |
| 4. Carlos repeats nothing; ticket is born with the story; retention offered in context | Handoff ticket (`active_ticket`) + retention suggestion (15% discount / corrected boleto R$ 119,90) in copilot list; `next-best-action` returns `BILLING_PROMO_FIBER` | ✅ |
| Demo: operator panel shows journey, summary, ticket, suggestions — no repeated question | `AdminPanel.tsx`: continuity block (channels count + flow + intent badges + "memória preservada em todos os canais"), AI summary, transcript, copilot, metric ruler | ✅ |

## Three pains → three promises (pitch §5)

1. **Fragmentação** → customer recognized in any channel: `memoryGreeting` in chat ("Carlos, continuando de onde paramos...") + "Troca de canal · memória mantida" badge + continuity banner | ✅
2. **Três WhatsApps** → one conversational voice: single Clara persona everywhere | ✅
3. **Retrabalho interno** → integrate once: single shared API + reset-demo seeds every demo surface | ✅

## Victory criteria (pitch §6)

- Client does not repeat → repetition engine + `repetition_count` + badge | ✅
- Human service arrives with real context → `ai_summary` + transcript + journey block + copilot | ✅
- Wrong channel stops burning time → handoff as passage (queue → resolve → continuity opening) | ✅

## Metric ruler (pitch §7)

| Metric | Implementation |
|---|---|
| CES (effort) | `AnalyticsEngine._compute_ces` — avg user messages/session (DuckDB JSON flatten) |
| FCR | `_compute_fcr` — sessions without handoff / total, on active sessions |
| Consistency of memory | `_compute_consistency` — session context + journey shadow joined by `user_id` |
| Índice de repetição (promise metric, meta zero) | `repetition_count` from real session context, badge green/red |
| **NPS** (promoters vs detractors) | **NEW** — `NPS_QUERY`/`_compute_nps` — promoters (repetition 0 + no handoff) minus detractors (repetition>0 or handoff) over active sessions |
| **Custo por contato** | **NEW** — `COST_PER_CONTACT_QUERY` — avg contact cost: R$ 8,00 digital, R$ 23,00 with call-center transbordo (handoff) |
| **TTM / reuso entre canais** | **NEW** — `TTM_QUERY`/`_compute_ttm` — % of active sessions present in `cross_channel_ledger` (memory reused across channels = no rebuild) |

## Retention flow (pitch §4/§6/§8 — "oferta no contexto certo")

Implemented in `src/main.py` (`handle_retention_flow`) + AdminPanel block:
1. Client mentions cancellation (`quero cancelar`) while in `billing_dispute` → Clara offers **15% discount × 12 months** IN the conversation (R$ 149,90 → R$ 127,42), stored in `context.retention_offer`.
2. Client accepts (`aceito`) → journey **resolved**: handoff cleared, protocol `#RET-…` issued, offer marked `accepted` in context; AdminPanel shows the "Oferta de retenção · no contexto" block (status, discount, values, protocol).
3. Client refuses (`não quero`) → escalation to a retention specialist (`handoff_pending = true`, reason set); panel shows `recusada · escalada`.

Channel shifts during live chat now also write to `cross_channel_ledger` (feeds the TTM reuse index and confirms the journey map through a real ledger, not only the frontend history).

## Files changed in this pass

- `src/main.py` — retention flow, ledger channel-shift recording
- `src/oneclaro/schemas.py` — `KPIMetricsResponse` + `nps` / `cost_per_contact` / `ttm`
- `src/oneclaro/analytics.py` — ledger view + `NPS_QUERY` / `COST_PER_CONTACT_QUERY` / `TTM_QUERY` + `_compute_nps/_compute_cost/_compute_ttm`
- `frontend/src/components/AdminPanel.tsx` — 3 new ruler cards (NPS, custo, TTM) + retention offer block
- `frontend/src/services/api.ts` — KPI types + mapping
- `tests/test_retention_flow.py` (new), `tests/test_analytics_engine.py` (extended)

## Verification

- `python -m pytest tests/ -q` → 113 passed, 1 failed (pre-existing `test_identity_prism_contract.py`, Prism mock artifact — unrelated)
- `pnpm build` → success (tsc + vite, no type errors)
- Live demo: rebuild backend (`docker compose up -d --build oneclaro-backend`), Resetar Demo, then in the WhatsApp simulator: `quero cancelar, a fatura veio errada` → Clara offers the discount; `aceito a oferta` → offer accepted + R$ 127,42; AdminPanel shows the retention block and the NPS/custo/TTM ruler.