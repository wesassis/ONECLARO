"""Test reset flow: reset → check empty → msg → reset → check empty again"""
import asyncio
import httpx

BASE = "http://localhost:8000"


async def test():
    async with httpx.AsyncClient(timeout=10) as c:
        # 1. Reset
        r = await c.post(f"{BASE}/v1/admin/reset-demo")
        print("RESET:", r.json())

        # 2. Check session-live is clean
        r = await c.get(f"{BASE}/v1/session/session-live")
        s = r.json()
        ctx = s.get("context", {})
        hist = ctx.get("history", [])
        print(f"session-live: history={len(hist)} entries, plan={ctx.get('plan')}, tenure={ctx.get('tenure')}")

        # 3. Send message
        r = await c.post(f"{BASE}/v1/chat/message", json={
            "session_id": "session-live", "channel": "whatsapp",
            "content": "minha fatura veio mais cara"
        })
        b = r.json()
        print(f"MSG: intent={b['intent_used']} | reply starts: {b['reply'][:80]}...")

        # 4. Check history after msg
        r = await c.get(f"{BASE}/v1/session/session-live")
        hist2 = r.json().get("context", {}).get("history", [])
        print(f"after msg: history={len(hist2)} entries")

        # 5. Reset again and verify clean
        await c.post(f"{BASE}/v1/admin/reset-demo")
        r = await c.get(f"{BASE}/v1/session/session-live")
        hist3 = r.json().get("context", {}).get("history", [])
        print(f"after 2nd reset: history={len(hist3)} entries")
        print("PASS" if len(hist3) == 0 else "FAIL")


asyncio.run(test())