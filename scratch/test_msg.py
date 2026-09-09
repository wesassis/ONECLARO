import sys, os, asyncio, time
sys.path.insert(0, os.getcwd())

from src.main import process_message, UserMessage
from src.oneclaro.db import AsyncSessionLocal

async def main():
    sess_id = f"sess-test-{int(time.time())}"
    print(f"--- Running test with fresh session_id: {sess_id} ---", flush=True)

    print("Starting Step 1 (WA Intake)...", flush=True)
    t0 = time.time()
    async with AsyncSessionLocal() as db:
        res1 = await process_message(
            UserMessage(session_id=sess_id, content="Oi Clara, minha fatura do Claro Fibra veio 30 reais mais alta este mes", channel="whatsapp"),
            db
        )
        print(f"Step 1 done in {time.time()-t0:.2f}s:\n{res1.reply}\n", flush=True)

        print("Starting Step 2 (WEB Follow-up Query)...", flush=True)
        t0 = time.time()
        res2 = await process_message(
            UserMessage(session_id=sess_id, content="Quero ver se a fatura foi corrigida", channel="web"),
            db
        )
        print(f"Step 2 done in {time.time()-t0:.2f}s:\n{res2.reply}\n", flush=True)

        print("Starting Step 3 (Literal Repetition)...", flush=True)
        t0 = time.time()
        res3 = await process_message(
            UserMessage(session_id=sess_id, content="Oi Clara, minha fatura do Claro Fibra veio 30 reais mais alta este mes", channel="web"),
            db
        )
        print(f"Step 3 done in {time.time()-t0:.2f}s:\n{res3.reply}\n", flush=True)

if __name__ == "__main__":
    asyncio.run(main())
