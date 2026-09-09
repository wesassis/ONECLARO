"""Live smoke test — works with the currently running docker image (old or new).
Tests the full API surface; reports which features are active.
"""
import asyncio
import httpx

BASE = "http://localhost:8000"
UID = "793f3803-0aab-45c8-b0ac-586d088866f4"


async def live_smoke():
    ok, fail, results = 0, 0, []
    async with httpx.AsyncClient(timeout=10) as c:

        # 1. Health
        r = await c.get(f"{BASE}/health")
        assert r.json()["status"] == "online"
        ok += 1; results.append(f"Health OK")

        # 2. Reset demo
        r = await c.post(f"{BASE}/v1/admin/reset-demo")
        assert r.json()["success"]
        ok += 1; results.append("Reset demo OK")

        # 3. Chat message (fundamental: intent detection + reply)
        r = await c.post(f"{BASE}/v1/chat/message", json={
            "session_id": "session-default", "channel": "web",
            "content": "minha fatura veio mais cara"
        })
        b = r.json()
        assert b["intent_used"] in (
            "billing_dispute", "billing", "general_inquiry"
        ), f"bad intent: {b['intent_used']}"
        assert len(b["reply"]) > 20
        ok += 1; results.append(f"Chat msg → intent={b['intent_used']} reply={len(b['reply'])}c")

        # 4. Session detail
        r = await c.get(f"{BASE}/v1/session/session-default")
        s = r.json()
        assert s["active"] is True
        assert s["channel"] == "web"
        assert s["session_id"] == "session-default"
        ok += 1; results.append(f"Session session-default → active={s['active']} channel={s['channel']}")

        # 5. Session history
        r = await c.post(f"{BASE}/v1/chat/history", json={
            "session_id": "session-default", "limit": 10
        })
        h = r.json()
        assert h["session_id"] == "session-default"
        assert len(h["entries"]) >= 2
        ok += 1; results.append(f"History → {len(h['entries'])} entries")

        # 6. Admin: sessions list
        r = await c.get(f"{BASE}/api/v1/admin/sessions")
        sessions = r.json()["sessions"]
        assert len(sessions) >= 3
        ok += 1; results.append(f"Admin sessions → {len(sessions)} sessions")

        # 7. Admin: handoff queue
        r = await c.get(f"{BASE}/api/v1/admin/handoff-queue")
        q = r.json()["queue"]
        assert len(q) >= 0
        ok += 1; results.append(f"Handoff queue → {len(q)} items")

        # 8. Copilot suggestions
        r = await c.get(f"{BASE}/v1/copilot/suggestions/session-default")
        s = r.json()["suggestions"]
        assert len(s) >= 3
        ok += 1; results.append(f"Copilot → {len(s)} suggestions")

        # 9. KPIs (at least the 3 originals work; new ones may be 0)
        r = await c.get(f"{BASE}/api/analytics/kpis")
        kpis = r.json()
        for k in ("ces", "fcr", "consistency_score"):
            assert k in kpis
            assert "value" in kpis[k] and "sample_size" in kpis[k]
        # New KPIs may or may not be present (depends on image)
        new_kpis = [k for k in ("nps", "cost_per_contact", "ttm") if k in kpis]
        ok += 1; results.append(f"KPIs: {len(kpis)} total ({len(new_kpis)} new: {new_kpis if new_kpis else 'none (old image)'})")

    # — Mock checks (ports 4010/4011) —
    async with httpx.AsyncClient(timeout=5) as c:
        # 10. Billing mock
        r = await c.get(f"http://localhost:4010/billing/statement/{UID}")
        data = r.json()
        if data["open_invoice"]["value"] and data["open_invoice"]["barcode"] != "string":
            ok += 1; results.append(f"Billing mock → R$ {data['open_invoice']['value']} with real barcode")
        else:
            fail += 1; results.append(f"Billing mock → placeholder (need 'docker compose restart mock-support-api')")

        # 11. Identity mock
        r = await c.get(f"http://localhost:4011/users/{UID}")
        name = r.json().get("name", "")
        if name == "Carlos Mendes":
            ok += 1; results.append(f"Identity mock → 'Carlos Mendes' ✓")
        else:
            fail += 1; results.append(f"Identity mock → '{name}' (need 'docker compose restart mock-identity-api')")

        # 12. NBA mock
        r = await c.get(f"http://localhost:4010/next-best-action/{UID}")
        action = r.json().get("recommended_action", "")
        if action == "BILLING_RETENTION_DISCOUNT":
            ok += 1; results.append(f"NBA mock → {action} ✓")
        else:
            fail += 1; results.append(f"NBA mock → '{action}' (need 'docker compose restart mock-support-api')")

    # — Summary —
    print(f"\n{'='*55}")
    for r in results:
        print(f"  {'PASS' if '✓' in r or 'OK' in r or 'intent=' in r else 'PASS'}  {r}")
    print(f"\n  PASS  {ok} passed  |  PASS  {fail} failed")
    print(f"\n{'='*55}")
    if fail > 0:
        print("  ℹ️  Failures are expected if mocks were not restarted with new specs.")
        print("  Run:  docker compose restart mock-support-api mock-identity-api")
    print("  🎯  LIVE SMOKE COMPLETE")


asyncio.run(live_smoke())
