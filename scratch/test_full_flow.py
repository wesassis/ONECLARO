"""
TESTE COMPLETO — Jornada do Carlos
Cada passo é testado individualmente. Só avança se o anterior passar.
"""
import asyncio, httpx, sys

BASE = "http://localhost:8000"
UID = "793f3803-0aab-45c8-b0ac-586d088866f4"
step = 0
passed = 0

async def check(description, condition, detail=""):
    global step, passed
    step += 1
    if condition:
        passed += 1
        print(f"  OK  [{step}] {description}")
    else:
        print(f"  FAIL  [{step}] {description}  >>>  {detail}")
        sys.exit(1)

async def main():
    global step
    async with httpx.AsyncClient(timeout=10) as c:
        # ── PASSO 1: Resetar demo ──
        print("\n[INICIO] Resetando demo...")
        r = await c.post(f"{BASE}/v1/admin/reset-demo")
        await check("Reset demo retornou success", r.json().get("success") is True, r.text)

        # ── PASSO 2: Verificar session-live vazia ──
        print("\n[VERIFICACAO] session-live deve estar zerada...")
        r = await c.get(f"{BASE}/v1/session/session-live")
        s = r.json()
        hist = s.get("context", {}).get("history", [])
        plan = s.get("context", {}).get("plan")
        await check("session-live existe e esta ativa", s.get("active") is True, str(s))
        await check("historico esta vazio (0 entradas)", len(hist) == 0, f"history={len(hist)}")
        await check("plano esta preenchido: Claro Fibra 500MB", plan == "Claro Fibra 500MB", f"plan={plan}")
        await check("canal padrao e web", s.get("channel") == "web", s.get("channel"))

        # ── PASSO 3: Carlos envia 1a mensagem no WhatsApp ──
        print("\n[CARLOS] Enviando: 'minha fatura veio R$ 30,00 mais cara' (WhatsApp)...")
        r = await c.post(f"{BASE}/v1/chat/message", json={
            "session_id": "session-live", "channel": "whatsapp",
            "content": "minha fatura veio R$ 30,00 mais cara"
        })
        b = r.json()
        reply = b["reply"]
        await check("intent detectado: billing_dispute", b["intent_used"] == "billing_dispute", b["intent_used"])
        await check("resposta menciona o plano do Carlos", "Claro Fibra 500MB" in reply, reply[:100])
        await check("resposta menciona o delta R$ 30,00", "30,00" in reply, reply[:100])
        await check("resposta NAO pergunta CPF", "cpf" not in reply.lower() and "CPF" not in reply, reply[:100])
        await check("resposta NAO pergunta nome", "nome" not in reply.lower(), reply[:100])
        await check("resposta oferece boleto (2a via)", "2" in reply and "via" in reply, reply[:150])
        await check("resposta tem frase de memoria", "sem precisar repetir nada" in reply, reply[:100])
        await check("handoff nao foi acionado (billing nao escala)", b["handoff_required"] is False, str(b["handoff_required"]))

        # ── PASSO 4: Verificar contexto da sessao (identity + nba + billing) ──
        print("\n[VERIFICACAO] Contexto da sessao apos 1a mensagem...")
        r = await c.get(f"{BASE}/v1/session/session-live")
        ctx = r.json().get("context", {})
        await check("contexto tem identity", "identity" in ctx, str(list(ctx.keys())))
        await check("identity.name = Carlos Mendes", ctx.get("identity", {}).get("name") == "Carlos Mendes", str(ctx.get("identity")))
        await check("contexto tem NBA", "nba" in ctx, str(list(ctx.keys())))
        await check("NBA acao = BILLING_RETENTION_DISCOUNT", ctx.get("nba", {}).get("recommended_action") == "BILLING_RETENTION_DISCOUNT", str(ctx.get("nba")))
        await check("contexto tem billing_context", "billing_context" in ctx, str(list(ctx.keys())))
        await check("billing_context.value = 149.90", ctx.get("billing_context", {}).get("value") == 149.90, str(ctx.get("billing_context")))

        # ── PASSO 5: Carlos cancela → oferta de retencao ──
        print("\n[CARLOS] Enviando: 'quero cancelar, a fatura veio errada' (WhatsApp)...")
        r = await c.post(f"{BASE}/v1/chat/message", json={
            "session_id": "session-live", "channel": "whatsapp",
            "content": "quero cancelar, a fatura veio errada"
        })
        b = r.json()
        reply = b["reply"]
        await check("resposta oferece desconto de 15%", "15%" in reply, reply[:200])
        await check("resposta menciona novo valor R$ 127,42", "127,42" in reply, reply[:200])
        await check("handoff continua desligado (oferta mantem conversa)", b["handoff_required"] is False, str(b["handoff_required"]))

        # ── PASSO 6: Verificar retention_offer no contexto ──
        print("\n[VERIFICACAO] Oferta de retencao registrada...")
        r = await c.get(f"{BASE}/v1/session/session-live")
        ret = r.json().get("context", {}).get("retention_offer", {})
        await check("retention_offer.status = offered", ret.get("status") == "offered", str(ret))
        await check("retention_offer.discount_pct = 15", ret.get("discount_pct") == 15, str(ret))
        await check("retention_offer.new_value = 127.42", ret.get("new_value") == 127.42, str(ret))

        # ── PASSO 7: Carlos aceita a oferta ──
        print("\n[CARLOS] Enviando: 'aceito a oferta' (WhatsApp)...")
        r = await c.post(f"{BASE}/v1/chat/message", json={
            "session_id": "session-live", "channel": "whatsapp",
            "content": "aceito a oferta"
        })
        b = r.json()
        reply = b["reply"]
        await check("resposta comeca com 'Pronto, Carlos'", reply.startswith("Pronto, Carlos"), reply[:50])
        await check("resposta contem protocolo #RET-", "#RET-" in reply, reply[:200])
        await check("resposta NAO tem 'Com certeza' (sem duplicacao)", "Com certeza" not in reply, reply[:200])
        await check("handoff continua desligado", b["handoff_required"] is False, str(b["handoff_required"]))

        # ── PASSO 8: Verificar retention_offer aceita ──
        r = await c.get(f"{BASE}/v1/session/session-live")
        ret = r.json().get("context", {}).get("retention_offer", {})
        await check("retention_offer.status = accepted", ret.get("status") == "accepted", str(ret))
        await check("retention_offer tem protocolo", "protocol" in ret and ret["protocol"].startswith("#RET-"), str(ret.get("protocol")))

        # ── PASSO 9: Carlos continua no portal (web) ──
        print("\n[CARLOS] Enviando: 'quero ver meu plano' (Web)...")
        r = await c.post(f"{BASE}/v1/chat/message", json={
            "session_id": "session-live", "channel": "web",
            "content": "quero ver meu plano"
        })
        b = r.json()
        reply = b["reply"]
        await check("resposta: Identifiquei no sistema", "Identifiquei no sistema" in reply, reply[:100])
        await check("resposta menciona Claro Fibra 500MB", "Claro Fibra 500MB" in reply, reply[:100])

        # ── PASSO 10: Verificar cross-channel (whatsapp + web) ──
        r = await c.get(f"{BASE}/v1/session/session-live")
        history = r.json().get("context", {}).get("history", [])
        channels = set(e.get("channel") for e in history if e.get("channel"))
        await check("jornada tem 2 canais (whatsapp + web)", len(channels) >= 2, str(channels))
        await check("whatsapp esta nos canais", "whatsapp" in channels, str(channels))
        await check("web esta nos canais", "web" in channels, str(channels))

        # ── PASSO 11: Admin - session-live na lista ──
        r = await c.get(f"{BASE}/api/v1/admin/sessions")
        sids = [s["session_id"] for s in r.json()["sessions"]]
        await check("session-live aparece no admin", "session-live" in sids, str(sids[:5]))

        # ── PASSO 12: Copilot com abertura de continuidade ──
        r = await c.get(f"{BASE}/v1/copilot/suggestions/session-live")
        s = r.json()["suggestions"]
        await check("copilot retorna 4 sugestoes", len(s) >= 4, str(len(s)))
        await check("primeira sugestao comeca com 'Carlos, ja vi'", s[0].startswith("Carlos, j"), s[0][:100] if s else "vazio")
        await check("alguma sugestao comeca com 'Ola!'", any(x.startswith("Ol") for x in s), str(s))

        # ── PASSO 13: KPIs - 6 metricas ──
        r = await c.get(f"{BASE}/api/analytics/kpis")
        kpis = r.json()
        for k in ("ces", "fcr", "consistency_score", "nps", "cost_per_contact", "ttm"):
            await check(f"KPI '{k}' presente e com valor", k in kpis and "value" in kpis[k], str(list(kpis.keys())))
            # Nao quebra o loop nos checks
            pass

        # ── PASSO 14: Resetar de novo e verificar que limpou ──
        print("\n[RESET] Resetando demo novamente...")
        await c.post(f"{BASE}/v1/admin/reset-demo")
        r = await c.get(f"{BASE}/v1/session/session-live")
        hist2 = r.json().get("context", {}).get("history", [])
        await check("apos 2o reset: historico vazio", len(hist2) == 0, f"history={len(hist2)}")
        await check("apos 2o reset: plano ainda preenchido", r.json().get("context", {}).get("plan") == "Claro Fibra 500MB", str(r.json().get("context", {}).get("plan")))

        # ── FIM ──
        print(f"\n{'='*50}")
        print(f"  RESULTADO: {passed}/{step} passos OK")
        if passed == step:
            print("  JORNADA DO CARLOS 100% FUNCIONAL")
        else:
            print(f"  FALHA: {step - passed} passos com erro")
            sys.exit(1)

asyncio.run(main())