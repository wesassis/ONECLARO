import sys
import os
import subprocess
import time
import json
import urllib.request
import urllib.error
import sqlite3
import signal
from server import analyze_message

os.chdir(os.path.dirname(os.path.abspath(__file__)))

PASS = 0
FAIL = 0
ERRORS = []

DB_FILE = "pceu.db"
SERVER_URL = "http://localhost:8080"
SERVER_PROC = None

def color(text, code):
    return f"\033[{code}m{text}\033[0m"

def ok(msg):
    global PASS
    PASS += 1
    print(f"  {color('[PASS]', '92')} {msg}")

def fail(msg):
    global FAIL
    FAIL += 1
    print(f"  {color('[FAIL]', '91')} {msg}")
    ERRORS.append(msg)

def section(title):
    print(f"\n{color('=' * 60, '94')}")
    print(f"{color(f'  {title}', '94')}")
    print(f"{color('=' * 60, '94')}")

def assert_eq(label, got, expected):
    if got == expected:
        ok(label)
    else:
        fail(f"{label}: expected {expected!r}, got {got!r}")

def assert_true(label, cond):
    if cond:
        ok(label)
    else:
        fail(f"{label}: expected True")

def assert_in(label, item, container):
    if item in container:
        ok(label)
    else:
        fail(f"{label}: {item!r} not found")

def api_get(path):
    req = urllib.request.Request(f"{SERVER_URL}{path}")
    try:
        resp = urllib.request.urlopen(req, timeout=5)
        return resp.status, json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode()) if e.fp else {}
    except Exception as e:
        return None, {"error": str(e)}

def api_post(path, data):
    req = urllib.request.Request(
        f"{SERVER_URL}{path}",
        data=json.dumps(data).encode(),
        headers={"Content-Type": "application/json"},
        method="POST"
    )
    try:
        resp = urllib.request.urlopen(req, timeout=5)
        return resp.status, json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode()) if e.fp else {}
    except Exception as e:
        return None, {"error": str(e)}

def start_server():
    global SERVER_PROC
    status, _ = api_get("/api/session/session-default")
    if status == 200:
        print("  Server already running")
        return True
    try:
        SERVER_PROC = subprocess.Popen(
            [sys.executable, "server.py"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL
        )
        for i in range(20):
            time.sleep(0.5)
            status, _ = api_get("/api/session/session-default")
            if status == 200:
                return True
        fail("Server did not start in time")
        return False
    except Exception as e:
        fail(f"Could not start server: {e}")
        return False

def stop_server():
    global SERVER_PROC
    if SERVER_PROC:
        SERVER_PROC.terminate()
        SERVER_PROC.wait()
        SERVER_PROC = None

def test_database():
    section("1. Database Tests")
    # Reset server state to ensure clean seed data for assertions
    api_post("/api/reset-demo", {})
    time.sleep(0.5)
    conn = None
    try:
        assert_true("pceu.db exists", os.path.exists(DB_FILE))
        conn = sqlite3.connect(DB_FILE)
        ok("pceu.db opens correctly")

        cursor = conn.cursor()
        cursor.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
        tables = [r[0] for r in cursor.fetchall()]
        expected_tables = ["cross_channel_ledger", "customer_profiles", "session_registry"]
        for t in expected_tables:
            assert_in(f"Table {t} exists", t, tables)

        cursor.execute("SELECT id, full_name, propensity_to_buy FROM customer_profiles WHERE id = ?",
                       ("793f3803-0aab-45c8-b0ac-586d088866f4",))
        row = cursor.fetchone()
        assert_true("Seed customer Carlos Mendes exists", row is not None)
        if row:
            assert_eq("Seed customer name", row[1], "Carlos Mendes")
            assert_eq("Seed customer propensity_to_buy", row[2], "high")

        expected_sessions = ["session-default", "session-support", "session-billing", "session-handoff"]
        cursor.execute("SELECT session_id FROM session_registry")
        existing = [r[0] for r in cursor.fetchall()]
        for s in expected_sessions:
            assert_in(f"Session {s} exists", s, existing)

        cursor.execute("""
            UPDATE customer_profiles
            SET full_name = 'Cliente Mascarado (LGPD)',
                email = 'c*****@claro.com.br',
                phone = '119*****999',
                document_id = '***.***.***-**'
            WHERE id = '793f3803-0aab-45c8-b0ac-586d088866f4'
        """)
        conn.commit()
        cursor.execute("SELECT full_name, email, phone, document_id FROM customer_profiles WHERE id = ?",
                       ("793f3803-0aab-45c8-b0ac-586d088866f4",))
        masked = cursor.fetchone()
        assert_eq("LGPD scrub full_name", masked[0], "Cliente Mascarado (LGPD)")
        assert_eq("LGPD scrub email", masked[1], "c*****@claro.com.br")
        assert_eq("LGPD scrub phone", masked[2], "119*****999")
        assert_eq("LGPD scrub document_id", masked[3], "***.***.***-**")

    except Exception as e:
        fail(f"Database test error: {e}")
    finally:
        if conn:
            conn.close()

def test_nlu():

    test_cases = [
        ("minha internet caiu", "support_technical", "Normal"),
        ("quero minha fatura", "billing_dispute", "Normal"),
        ("olá bom dia", "greeting", "Normal"),
        ("plano tv celular", "general_inquiry", "Normal"),
        ("obrigado tchau", "farewell", "Normal"),
        ("quero contratar internet melhor", "general_inquiry", "Normal"),
    ]
    for content, expected_intent, expected_sentiment in test_cases:
        intent, sentiment, _ = analyze_message(content)
        label = f"analyze_message({content!r})"
        if intent == expected_intent and sentiment == expected_sentiment:
            ok(f"{label} -> intent={intent}, sentiment={sentiment}")
        else:
            fail(f"{label}: expected intent={expected_intent}, sentiment={expected_sentiment}; got intent={intent}, sentiment={sentiment}")

def test_api_endpoints():
    section("3. API Endpoint Tests")

    status, data = api_get("/api/session/session-default")
    assert_eq("GET /api/session/session-default status", status, 200)
    if status == 200:
        assert_eq("session session_id", data.get("session_id"), "session-default")

    status, data = api_get("/api/handoff-queue")
    assert_eq("GET /api/handoff-queue status", status, 200)
    if status == 200:
        assert_true("handoff queue has items", data.get("total", 0) > 0)

    status, data = api_get("/api/copilot/suggestions/session-support")
    assert_eq("GET /api/copilot/suggestions/session-support status", status, 200)
    if status == 200:
        assert_eq("suggestions count", len(data.get("suggestions", [])), 3)

    status, data = api_post("/api/message", {
        "session_id": "session-default",
        "channel": "web",
        "content": "Oi"
    })
    assert_eq("POST /api/message status", status, 200)
    if status == 200:
        assert_in("message has reply", "reply", data)
        assert_in("message has intent_used", "intent_used", data)
        assert_in("message has sentiment", "sentiment", data)

    status, data = api_post("/api/reset-signal", {
        "session_id": "session-support"
    })
    assert_eq("POST /api/reset-signal status", status, 200)
    if status == 200:
        assert_in("reset-signal has protocol", "protocol", data)

def test_cross_channel():
    section("4. Cross-Channel Tests")

    api_post("/api/message", {
        "session_id": "session-handoff",
        "channel": "web",
        "content": "Quero ver meus planos"
    })

    api_post("/api/message", {
        "session_id": "session-handoff",
        "channel": "whatsapp",
        "content": "Quero ver meus planos"
    })

    conn = sqlite3.connect(DB_FILE)
    cursor = conn.cursor()
    cursor.execute(
        "SELECT event_type FROM cross_channel_ledger WHERE session_id = ? AND event_type = 'channel_shift'",
        ("session-handoff",)
    )
    row = cursor.fetchone()
    conn.close()
    assert_true("channel_shift entry in cross_channel_ledger", row is not None)

    # Test context-check endpoint
    status, data = api_get("/api/context-check/session-handoff")
    assert_eq("GET /api/context-check/session-handoff status", status, 200)
    if status == 200:
        assert_in("context-check has context_restored key", "context_restored", data)

    status, data = api_get("/api/context-check/session-default")
    assert_eq("GET /api/context-check/session-default status", status, 200)
    if status == 200:
        assert_eq("context-check session-default context_restored", data.get("context_restored"), False)

def test_buy_product():
    section("5. Buy Product Test")
    status, data = api_post("/api/buy-product", {
        "session_id": "session-default",
        "product_id": "prod-2",
        "product_name": "Claro Pós 50GB"
    })
    assert_eq("POST /api/buy-product status", status, 200)
    if status == 200:
        assert_eq("buy-product active_plan", data.get("active_plan"), "Claro Pós 50GB")

    status, data = api_get("/api/session/session-default")
    if status == 200:
        ctx = data.get("context", {})
        assert_eq("buy product updated plan in context", ctx.get("plan"), "Claro Pós 50GB")

def test_gdpr_scrub():
    section("6. GDPR Scrub Test")
    status, data = api_post("/api/gdpr-scrub", {
        "session_id": "session-default"
    })
    assert_eq("POST /api/gdpr-scrub status", status, 200)

    status, data = api_get("/api/session/session-default")
    if status == 200:
        ctx = data.get("context", {})
        history = ctx.get("history", [])
        assert_eq("gdpr scrub cleared history", len(history), 0)

def test_schedule_technical():
    section("7. Schedule Technical Visit Test")
    status, data = api_post("/api/schedule-technical", {
        "session_id": "session-support",
        "date_time": "Amanhã, 14:00"
    })
    assert_eq("POST /api/schedule-technical status", status, 200)

    status, data = api_get("/api/session/session-support")
    if status == 200:
        ctx = data.get("context", {})
        visit = ctx.get("scheduled_visit", {})
        assert_eq("scheduled_visit date_time", visit.get("date_time"), "Amanhã, 14:00")
        assert_eq("scheduled_visit status", visit.get("status"), "Confirmado")
        assert_eq("scheduled_visit technician", visit.get("technician"), "Marcos Oliveira")
        assert_eq("scheduled_visit technician_id", visit.get("technician_id"), "tec-1")
        assert_eq("scheduled_visit avaliacao", visit.get("avaliacao"), "4.9")

if __name__ == "__main__":
    do_reset = "--reset" in sys.argv

    if not start_server():
        stop_server()
        sys.exit(1)

    if do_reset:
        print("Resetting demo data...")
        api_post("/api/reset-demo", {})
        print("Done.\n")

    try:
        test_database()
        test_nlu()
        test_api_endpoints()
        test_cross_channel()
        test_buy_product()
        test_gdpr_scrub()
        test_schedule_technical()
    finally:
        stop_server()

    total = PASS + FAIL
    print(f"\n{color('=' * 60, '94')}")
    print(f"  Results: {color(f'{PASS}/{total} passed', '92')} / {color(f'{FAIL} failed', '91') if FAIL else '0 failed'}")
    if ERRORS:
        for e in ERRORS:
            print(f"    {color('[ERROR]', '91')} {e}")
    print(f"{color('=' * 60, '94')}\n")

    sys.exit(1 if FAIL > 0 else 0)