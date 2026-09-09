"""Full end-to-end smoke test — Carlos journey (6min script)"""
import asyncio
import httpx

BASE = "http://localhost:8000"
UID = "793f3803-0aab-45c8-b0ac-586d088866f4"


async def carlos_journey():
    passed, failed, results = 0, 0, []
    async with httpx.AsyncClient(timeout=15) as c:

        # 1. Health
        r = await c.get(f"{BASE}/health")
        assert r.json()["status"] == "online"
        passed += 1; results.append("Health OK")

        # 2. Reset demo
        r = await c.post(f"{BASE}/v1/admin/reset-demo")
        assert r.json()["success"]
        passed += 1; results.append("Reset demo OK")

        # 3. Carlos sends billing message (WhatsApp)
        r = await c.post(f"{BASE}/v1/chat/message", json={
            "session_id": "session-live", "channel": "whatsapp",
            "content": "minha fatura veio R$ 30,00 mais cara"
        })
        b = r.json()
        assert b["intent_used"] == "billing_dispute"
        reply = b["reply"]
        # Memory-aware: plan, delta, no re-ask, boleto
        assert "Claro Fibra 500MB" in reply, "no plan"
        assert "R$ 30" in reply or "30,00" in reply, "no delta"
        assert "sem precisar repetir nada" in reply, "no memory phrase"
        assert "2" in reply and "via" in reply, "no billing info"
        assert "CPF" not in reply.upper() and "cpf" not in reply.lower(), "asked CPF"
        assert "nome" not in reply.lower(), "asked name"
        passed += 1; results.append(f"[CARLOS] WhatsApp billing: intent={b['intent_used']} reply={len(reply)}c")

        # 4. Session context after first msg (identity + nba + billing)
        r = await c.get(f"{BASE}/v1/session/session-live")
        ctx = r.json().get("context", {})
        assert "identity" in ctx, "no identity"
        assert ctx["identity"]["name"] == "Carlos Mendes", "wrong name"
        assert "nba" in ctx, "no nba"
        assert ctx["nba"]["recommended_action"] == "BILLING_RETENTION_DISCOUNT", "wrong nba"
        assert "billing_context" in ctx, "no billing"
        assert ctx["billing_context"]["value"] == 149.90, "wrong billing value"
        passed += 1; results.append("[CARLOS] Context: identity + NBA + billing OK")

        # 5. Carlos cancels → retention offer
        r = await c.post(f"{BASE}/v1/chat/message", json={
            "session_id": "session-live", "channel": "whatsapp",
            "content": "quero cancelar, a fatura veio errada"
        })
        b = r.json()
        reply = b["reply"]
        assert "15%" in reply, f"no 15% offer: {reply[:200]}"
        assert "127,42" in reply, "no new value"
        assert b["handoff_required"] is False, "should not handoff on offer"
        passed += 1; results.append("[CARLOS] Retention offer: 15% / R$ 127,42")

        # 6. Carlos accepts
        r = await c.post(f"{BASE}/v1/chat/message", json={
            "session_id": "session-live", "channel": "whatsapp",
            "content": "aceito a oferta"
        })
        b = r.json()
        assert "#RET-" in b["reply"], f"no protocol: {b['reply'][:200]}"
        assert b["handoff_required"] is False, "should not handoff on accept"
        passed += 1; results.append("[CARLOS] Retention accepted: protocol generated")

        # 7. Verify retention_offer in context
        r = await c.get(f"{BASE}/v1/session/session-live")
        ctx = r.json().get("context", {})
        ret = ctx.get("retention_offer", {})
        assert ret["status"] == "accepted", f"status={ret.get('status')}"
        assert ret["discount_pct"] == 15
        assert ret["new_value"] == 127.42
        assert "protocol" in ret
        passed += 1; results.append(f"[CARLOS] Retention context: accepted, protocol={ret['protocol']}")

        # 8. Carlos continues on web (cross-channel)
        r = await c.post(f"{BASE}/v1/chat/message", json={
            "session_id": "session-live", "channel": "web",
            "content": "quero ver meu plano"
        })
        b = r.json()
        assert "Claro Fibra 500MB" in b["reply"], "no plan"
        passed += 1; results.append("[CARLOS] Web: plan query OK")

        # 9. Journey map (cross-channel ledger written)
        r = await c.get(f"{BASE}/v1/session/session-live")
        history = r.json().get("context", {}).get("history", [])
        channels = set(e.get("channel") for e in history if e.get("channel"))
        assert len(channels) >= 2, f"only {len(channels)} channels: {channels}"
        assert "whatsapp" in channels and "web" in channels
        passed += 1; results.append(f"[CARLOS] Cross-channel: {channels}")

        # 10. Admin session
        r = await c.get(f"{BASE}/api/v1/admin/sessions")
        sessions = r.json()["sessions"]
        sids = [s["session_id"] for s in sessions]
        assert "session-live" in sids, "session-live not in admin"
        passed += 1; results.append(f"[ADMIN] session-live in admin list")

        # 11. Copilot (continuity opening)
        r = await c.get(f"{BASE}/v1/copilot/suggestions/session-live")
        suggestions = r.json()["suggestions"]
        assert len(suggestions) >= 3
        assert any("Carlos" in s for s in suggestions), "no continuity opening"
        assert any("Olá" in s for s in suggestions), "no standard suggestion"
        passed += 1; results.append(f"[ADMIN] Copilot: {len(suggestions)} sugg, opens with continuity")

        # 12. KPIs (all 6)
        r = await c.get(f"{BASE}/api/analytics/kpis")
        kpis = r.json()
        for k in ("ces", "fcr", "consistency_score", "nps", "cost_per_contact", "ttm"):
            assert k in kpis, f"missing KPI: {k}"
            assert "value" in kpis[k] and "sample_size" in kpis[k]
        passed += 1; results.append(f"[ADMIN] All 6 KPIs: {', '.join(kpis.keys())}")

    # Mocks
    async with httpx.AsyncClient(timeout=5) as c:
        r = await c.get(f"http://localhost:4010/billing/statement/{UID}")
        assert r.json()["open_invoice"]["value"] == 149.9
        passed += 1; results.append("[MOCK] Billing: R$ 149.90")

        r = await c.get(f"http://localhost:4011/users/{UID}")
        assert r.json()["name"] == "Carlos Mendes"
        passed += 1; results.append("[MOCK] Identity: Carlos Mendes")

        r = await c.get(f"http://localhost:4010/next-best-action/{UID}")
        assert r.json()["recommended_action"] == "BILLING_RETENTION_DISCOUNT"
        passed += 1; results.append("[MOCK] NBA: BILLING_RETENTION_DISCOUNT")

    print(f"\n{'='*55}")
    for r in results:
        print(f"  PASS  {r}")
    print(f"\n  PASS: {passed}/{passed+failed}")
    print(f"{'='*55}")
    print("  CARLOS JOURNEY 100% READY FOR THE BOARD")


asyncio.run(carlos_journey())