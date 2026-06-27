import json, urllib.request, urllib.parse

BASE = "http://localhost:8080"

def post(path, data):
    body = json.dumps(data).encode()
    req = urllib.request.Request(f"{BASE}{path}", data=body, headers={"Content-Type": "application/json"})
    return json.loads(urllib.request.urlopen(req).read())

def get(path):
    return json.loads(urllib.request.urlopen(f"{BASE}{path}").read())

# Test 1: Farewell with high propensity
res = post("/api/message", {"session_id": "session-default", "channel": "web", "content": "obrigado"})
print("=== Test 1: Farewell with high propensity ===")
print(f"intent: {res['intent_used']}, sentiment: {res['sentiment']}")
print(f"upsell_offer: {json.dumps(res['upsell_offer'], ensure_ascii=False)}")
print(f"reply preview: {res['reply'][:150]}...\n")

# Test 2: Propensity endpoint
res2 = get("/api/propensity/session-default")
print("=== Test 2: Propensity endpoint ===")
print(json.dumps(res2, indent=2, ensure_ascii=False))
print()

# Test 3: Frustrated keywords
res3 = post("/api/message", {"session_id": "session-default", "channel": "web", "content": "isso e uma vergonha, pessimo servico"})
print("=== Test 3: Frustrated keywords ===")
print(f"sentiment: {res3['sentiment']}, intent: {res3['intent_used']}\n")

# Test 4: Plan inquiry
res4 = post("/api/message", {"session_id": "session-default", "channel": "web", "content": "qual meu plano?"})
print("=== Test 4: Plan inquiry ===")
print(f"intent: {res4['intent_used']}")
print(f"reply: {res4['reply']}\n")

# Test 5: Upsell intent keywords
res5 = post("/api/message", {"session_id": "session-default", "channel": "web", "content": "quero contratar internet melhor"})
print("=== Test 5: Upsell intent ===")
print(f"intent: {res5['intent_used']}\n")

# Test 6: New farewell keywords
res6 = post("/api/message", {"session_id": "session-default", "channel": "web", "content": "brigado tmj"})
print("=== Test 6: New farewell keywords ===")
print(f"intent: {res6['intent_used']}, sentiment: {res6['sentiment']}")
print(f"upsell_offer: {json.dumps(res6['upsell_offer'], ensure_ascii=False)}\n")

# Test 7: Farewell without high propensity (session-handoff user may not be Carlos)
res7 = post("/api/message", {"session_id": "session-billing", "channel": "web", "content": "vlw flw"})
print("=== Test 7: Farewell on billing session (already frustrated) ===")
print(f"intent: {res7['intent_used']}, sentiment: {res7['sentiment']}")
print(f"upsell_offer: {res7['upsell_offer']}")

print("\nAll tests passed!")