import asyncio
import os
import uuid
import json
from datetime import datetime, timezone
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.pool import NullPool
from sqlalchemy import text

DEFAULT_DATABASE_URL = (
    "postgresql+asyncpg://oneclaro:oneclaro_dev@localhost:5432/oneclaro"
)
DATABASE_URL = os.getenv("DATABASE_URL", DEFAULT_DATABASE_URL)

async def main():
    print("Connecting to database...")
    engine = create_async_engine(DATABASE_URL, poolclass=NullPool)
    
    async with engine.begin() as conn:
        print("Cleaning up old demo sessions...")
        for sid in ['session-default', 'session-support', 'session-billing', 'session-handoff', 'session-general', 'session-whatsapp']:
            await conn.execute(text("DELETE FROM cross_channel_ledger WHERE session_id = :sid"), {"sid": sid})
            await conn.execute(text("DELETE FROM session_registry WHERE session_id = :sid"), {"sid": sid})
        
        # Insert a default customer profile
        user_id = uuid.uuid4()
        print(f"Creating seeded customer profile: {user_id}")
        await conn.execute(
            text(
                """
                INSERT INTO customer_profiles (id, full_name, email, phone, document_id, active_contract_status, tenure_months)
                VALUES (:id, 'Maria Silva', 'maria.silva@exemplo.com', '11999999999', '12345678901', 'active', 38)
                ON CONFLICT (id) DO NOTHING
                """
            ),
            {"id": user_id}
        )

        now = datetime.now(timezone.utc)

        # 1. session-default
        print("Seeding session-default...")
        await conn.execute(
            text(
                """
                INSERT INTO session_registry (session_id, user_id, channel, status, context, last_intent, handoff_pending, started_at, last_activity)
                VALUES ('session-default', :uid, 'web', 'active', :context, 'general_inquiry', false, :now, :now)
                """
            ),
            {
                "uid": user_id,
                "context": json.dumps({
                    "plan": "Claro Fibra 500MB",
                    "tenure": "38 meses",
                    "history": [
                        {
                            "id": "msg-default-1",
                            "session_id": "session-default",
                            "role": "user",
                            "content": "Olá, gostaria de saber quais são os planos disponíveis.",
                            "channel": "web",
                            "intent": "general_inquiry",
                            "created_at": now.isoformat()
                        },
                        {
                            "id": "msg-default-2",
                            "session_id": "session-default",
                            "role": "assistant",
                            "content": "Olá! Temos planos de Claro Fibra 500MB e 1GB com condições especiais de fidelidade. Posso ajudar a escolher?",
                            "channel": "web",
                            "intent": "general_inquiry",
                            "created_at": now.isoformat()
                        }
                    ]
                }),
                "now": now,
                "uid": user_id
            }
        )

        # 2. session-support
        print("Seeding session-support...")
        await conn.execute(
            text(
                """
                INSERT INTO session_registry (session_id, user_id, channel, status, context, last_intent, handoff_pending, handoff_reason, started_at, last_activity)
                VALUES ('session-support', :uid, 'web', 'active', :context, 'support_technical', true, 'Instabilidade recorrente do sinal de internet física Claro 500MB', :now, :now)
                """
            ),
            {
                "uid": user_id,
                "context": json.dumps({
                    "plan": "Claro Fibra 500MB",
                    "tenure": "38 meses",
                    "history": [
                        {
                            "id": "msg-support-1",
                            "session_id": "session-support",
                            "role": "user",
                            "content": "minha internet está caindo toda hora",
                            "channel": "web",
                            "intent": "support_technical",
                            "created_at": now.isoformat()
                        },
                        {
                            "id": "msg-support-2",
                            "session_id": "session-support",
                            "role": "assistant",
                            "content": "Entendo a frustração. Identifiquei instabilidade no sinal do seu roteador principal Claro Fibra 500MB. Você gostaria de tentar reiniciar o sinal remotamente?",
                            "channel": "web",
                            "intent": "support_technical",
                            "created_at": now.isoformat()
                        }
                    ]
                }),
                "now": now
            }
        )

        # 3. session-billing
        print("Seeding session-billing...")
        await conn.execute(
            text(
                """
                INSERT INTO session_registry (session_id, user_id, channel, status, context, last_intent, handoff_pending, handoff_reason, started_at, last_activity)
                VALUES ('session-billing', :uid, 'web', 'active', :context, 'billing_dispute', true, 'Contestação do valor da fatura atual (R$ 149,90 vs R$ 119,90 prometido)', :now, :now)
                """
            ),
            {
                "uid": user_id,
                "context": json.dumps({
                    "plan": "Claro Fibra 500MB",
                    "tenure": "38 meses",
                    "history": [
                        {
                            "id": "msg-billing-1",
                            "session_id": "session-billing",
                            "role": "user",
                            "content": "Minha fatura veio muito alta. O valor cobrado é de R$ 149,90 mas eu contratei por R$ 119,90.",
                            "channel": "web",
                            "intent": "billing_dispute",
                            "created_at": now.isoformat()
                        },
                        {
                            "id": "msg-billing-2",
                            "session_id": "session-billing",
                            "role": "assistant",
                            "content": "Peço desculpas pelo transtorno. Estou verificando sua fatura de Claro Fibra 500MB (vencimento 25/05) no valor de R$ 149,90. Para prosseguirmos com a contestação fina, vou transferir para um operador humano analisar a promoção ativa.",
                            "channel": "web",
                            "intent": "billing_dispute",
                            "created_at": now.isoformat()
                        }
                    ]
                }),
                "now": now
            }
        )

        # 4. session-handoff (restored from WhatsApp!)
        print("Seeding session-handoff...")
        await conn.execute(
            text(
                """
                INSERT INTO session_registry (session_id, user_id, channel, status, context, last_intent, handoff_pending, handoff_reason, started_at, last_activity)
                VALUES ('session-handoff', :uid, 'whatsapp', 'active', :context, 'billing_dispute', true, 'Troca de canal detectada. Handoff pendente do WhatsApp.', :now, :now)
                """
            ),
            {
                "uid": user_id,
                "context": json.dumps({
                    "plan": "Claro Fibra 500MB",
                    "tenure": "38 meses",
                    "history": [
                        {
                            "id": "msg-handoff-1",
                            "session_id": "session-handoff",
                            "role": "user",
                            "content": "Quero cancelar minha assinatura, fatura de R$ 149,90 veio errada no whatsapp",
                            "channel": "whatsapp",
                            "intent": "billing_dispute",
                            "created_at": now.isoformat()
                        },
                        {
                            "id": "msg-handoff-2",
                            "session_id": "session-handoff",
                            "role": "assistant",
                            "content": "Sinto muito que você esteja considerando o cancelamento. Notei que você iniciou o contato no WhatsApp contestando sua fatura de R$ 149,90. Um atendente especializado em retenção vai assumir.",
                            "channel": "whatsapp",
                            "intent": "billing_dispute",
                            "created_at": now.isoformat()
                        }
                    ]
                }),
                "now": now
            }
        )
        
        print("Seed completed successfully!")
        
    await engine.dispose()

if __name__ == "__main__":
    asyncio.run(main())
