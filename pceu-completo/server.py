import http.server
import socketserver
import json
import sqlite3
import urllib.parse
import os
import uuid
from datetime import datetime, timezone

PORT = 8080
DB_FILE = "pceu.db"
AUTH_TOKENS = {}

import re

# Load mock JSON data for dynamic responses
with open("faturas.json", "r", encoding="utf-8") as f:
    FATURAS = {item["session_id"]: item for item in json.load(f)}
with open("tecnicos.json", "r", encoding="utf-8") as f:
    TECNICOS = json.load(f)

def init_db(force_reset=False):
    if force_reset and os.path.exists(DB_FILE):
        os.remove(DB_FILE)
    
    conn = sqlite3.connect(DB_FILE)
    cursor = conn.cursor()
    
    # Create customer profiles table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS customer_profiles (
            id TEXT PRIMARY KEY,
            full_name TEXT NOT NULL,
            email TEXT,
            phone TEXT,
            document_id TEXT,
            active_contract_status TEXT DEFAULT 'active',
            tenure_months INTEGER DEFAULT 0,
            propensity_to_buy TEXT DEFAULT 'low'
        )
    """)
    
    # Create session registry table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS session_registry (
            session_id TEXT PRIMARY KEY,
            user_id TEXT,
            channel TEXT NOT NULL,
            status TEXT DEFAULT 'active',
            context TEXT,
            last_intent TEXT,
            handoff_pending INTEGER DEFAULT 0,
            handoff_reason TEXT,
            sentiment TEXT DEFAULT 'Normal',
            last_activity TEXT,
            FOREIGN KEY(user_id) REFERENCES customer_profiles(id)
        )
    """)
    
    # Create cross channel ledger table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS cross_channel_ledger (
            id TEXT PRIMARY KEY,
            session_id TEXT,
            user_id TEXT,
            source_channel TEXT NOT NULL,
            target_channel TEXT,
            event_type TEXT NOT NULL,
            event_data TEXT,
            created_at TEXT
        )
    """)
    
    # Seed Customer Profile (Carlos Mendes, 38 months tenure)
    uid = "793f3803-0aab-45c8-b0ac-586d088866f4"
    cursor.execute("SELECT id FROM customer_profiles WHERE id = ?", (uid,))
    if not cursor.fetchone():
        cursor.execute("""
            INSERT INTO customer_profiles (id, full_name, email, phone, document_id, active_contract_status, tenure_months, propensity_to_buy)
            VALUES (?, 'Carlos Mendes', 'carlos.mendes@claro.com.br', '11999999999', '38419240545', 'active', 38, 'high')
        """, (uid,))
    
    # Seed default sessions
    now_str = datetime.now(timezone.utc).isoformat()
    sessions = [
        ("session-default", "web", "general_inquiry", "Normal", {
            "plan": "Claro Fibra 500MB",
            "tenure": "38 meses",
            "history": [
                {"id": "msg-d1", "role": "user", "content": "Olá, gostaria de saber os planos.", "channel": "web", "created_at": now_str},
                {"id": "msg-d2", "role": "assistant", "content": "Olá! Temos planos de Claro Fibra 500MB e 1GB com condições especiais. Posso ajudar a escolher?", "channel": "web", "created_at": now_str}
            ]
        }),
        ("session-support", "web", "support_technical", "Normal", {
            "plan": "Claro Fibra 500MB",
            "tenure": "38 meses",
            "history": [
                {"id": "msg-s1", "role": "user", "content": "minha internet está caindo toda hora", "channel": "web", "created_at": now_str},
                {"id": "msg-s2", "role": "assistant", "content": "Identifiquei oscilações no sinal da sua Claro Fibra 500MB. Gostaria de tentar reiniciar o sinal remotamente?", "channel": "web", "created_at": now_str}
            ]
        }),
        ("session-billing", "web", "billing_dispute", "Frustrado", {
            "plan": "Claro Fibra 500MB",
            "tenure": "38 meses",
            "history": [
                {"id": "msg-b1", "role": "user", "content": "Minha fatura veio muito alta, cobrou R$ 149,90 mas eu tinha promoção de R$ 119,90.", "channel": "web", "created_at": now_str},
                {"id": "msg-b2", "role": "assistant", "content": "Peço desculpas. Identifiquei que o desconto promocional expirou. Vou encaminhar o caso para análise financeira.", "channel": "web", "created_at": now_str}
            ]
        }),
        ("session-handoff", "whatsapp", "billing_dispute", "Frustrado", {
            "plan": "Claro Fibra 500MB",
            "tenure": "38 meses",
            "history": [
                {"id": "msg-h1", "role": "user", "content": "Quero cancelar minha assinatura, fatura de R$ 149,90 veio errada no whatsapp", "channel": "whatsapp", "created_at": now_str},
                {"id": "msg-h2", "role": "assistant", "content": "Sinto muito pelo transtorno do cancelamento. Identifiquei contestação na fatura de R$ 149,90 no WhatsApp. Vou transferir para retenção.", "channel": "whatsapp", "created_at": now_str}
            ]
        })
    ]
    
    for sid, channel, intent, sentiment, ctx in sessions:
        cursor.execute("SELECT session_id FROM session_registry WHERE session_id = ?", (sid,))
        if not cursor.fetchone():
            # Support and Billing and Handoff default states should have handoff pending
            pending = 1 if sid in ["session-support", "session-billing", "session-handoff"] else 0
            reason = "Handoff solicitado pelo canal digital" if pending else None
            cursor.execute("""
                INSERT INTO session_registry (session_id, user_id, channel, status, context, last_intent, handoff_pending, handoff_reason, sentiment, last_activity)
                VALUES (?, ?, ?, 'active', ?, ?, ?, ?, ?, ?)
            """, (sid, uid, channel, json.dumps(ctx), intent, pending, reason, sentiment, now_str))
            
    conn.commit()
    conn.close()

# Initialize DB on load
init_db()

# Simple Rule-Based NLU
def analyze_message(content):
    content_lower = content.lower()
    
    frustrated_kws = ["ruim", "lento", "caindo", "pessimo", "péssimo", "lixo", "horrivel", "horrível", "lenta", "delay",
                      "atraso", "odiei", "ladrão", "ladrao", "absurdo", "cobrança", "cobranca", "cancelar", "cancelamento", "erro", "bug",
                      "insuportável", "insuportavel", "horroroso", "vergonha", "reclamação", "reclamacao", "reclamar", "problema",
                      "quero falar com atendente", "ateendente", "humano", "quero cancelar"]
    sentiment = "Frustrado" if any(kw in content_lower for kw in frustrated_kws) else "Normal"
    
    upsell_kws = ["quero contratar", "quero assinar", "comprar", "promoção", "promocao", "oferta", "desconto",
                  "internet melhor", "mais velocidade", "quero mais"]
    upsell_detected = any(kw in content_lower for kw in upsell_kws)
    
    if upsell_detected:
        intent = "general_inquiry"
    elif any(kw in content_lower for kw in ["ola", "olá", "oi", "bom dia", "boa tarde", "boa noite", "tudo bem"]):
        intent = "greeting"
    elif any(kw in content_lower for kw in ["tchau", "obrigado", "obrigada", "vlw", "valeu", "flw",
                                            "brigado", "brigada", "obg", "tmj", "ate logo", "até logo", "ate mais"]):
        intent = "farewell"
    elif any(kw in content_lower for kw in ["internet", "sinal", "caindo", "lentidao", "lento", "lenta", "roteador", "wi-fi", "wifi", "conexao", "conexão", "delay", "caiu"]):
        intent = "support_technical"
    elif any(kw in content_lower for kw in ["fatura", "boleto", "valor", "caro", "pagar", "pagamento", "dinheiro", "preço", "preco"]):
        intent = "billing_dispute"
    elif any(kw in content_lower for kw in ["plano", "planos", "oferta", "ofertas", "contrato", "assinar", "comprar", "tv", "celular", "fibra", "upgrade",
                                            "quero contratar", "promoção", "promocao", "desconto", "internet melhor", "mais velocidade", "quero mais",
                                            "meu plano", "qual plano", "consultar plano", "ver meu plano", "saber meu plano", "meu plano de internet"]):
        intent = "general_inquiry"
    else:
        intent = "unknown"
        
    return intent, sentiment, upsell_detected

class CustomHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        # Allow CORS
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(200, "ok")
        self.end_headers()

    def do_GET(self):
        url = urllib.parse.urlparse(self.path)
        path = url.path
        
        # API Routes
        if path.startswith("/api/session/"):
            session_id = path.split("/")[-1]
            self.handle_get_session(session_id)
        elif path == "/api/handoff-queue":
            self.handle_get_handoff_queue()
        elif path.startswith("/api/copilot/suggestions/"):
            session_id = path.split("/")[-1]
            self.handle_get_suggestions(session_id)
        elif path.startswith("/api/propensity/"):
            session_id = path.split("/")[-1]
            self.handle_get_propensity(session_id)
        elif path.startswith("/api/context-check/"):
            session_id = path.split("/")[-1]
            self.handle_context_check(session_id)
        else:
            # Serve static files from the current folder
            super().do_GET()

    def do_POST(self):
        url = urllib.parse.urlparse(self.path)
        path = url.path
        
        # API Routes
        if path == "/api/message":
            self.handle_post_message()
        elif path == "/api/reset-demo":
            self.handle_reset_demo()
        elif path.startswith("/api/handoff/") and path.endswith("/resolve"):
            session_id = path.split("/")[-2]
            self.handle_resolve_handoff(session_id)
        elif path == "/api/agent-message":
            self.handle_agent_message()
        elif path == "/api/reset-signal":
            self.handle_reset_signal()
        elif path == "/api/schedule-technical":
            self.handle_schedule_technical()
        elif path == "/api/buy-product":
            self.handle_buy_product()
        elif path == "/api/gdpr-scrub":
            self.handle_gdpr_scrub()
        elif path == "/api/auth/request-token":
            self.handle_request_token()
        elif path == "/api/auth/verify-token":
            self.handle_verify_token()
        else:
            self.send_error(404, "Endpoint not found")

    # API Handlers
    def handle_get_session(self, session_id):
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        cursor.execute("""
            SELECT s.session_id, s.user_id, s.channel, s.status, s.context, s.last_intent, 
                   s.handoff_pending, s.handoff_reason, s.sentiment, s.last_activity,
                   c.full_name, c.document_id, c.tenure_months
            FROM session_registry s
            LEFT JOIN customer_profiles c ON s.user_id = c.id
            WHERE s.session_id = ?
        """, (session_id,))
        row = cursor.fetchone()
        conn.close()
        
        if not row:
            self.send_response(404)
            self.end_headers()
            self.wfile.write(json.dumps({"error": "Session not found"}).encode())
            return
            
        data = {
            "session_id": row[0],
            "user_id": row[1],
            "channel": row[2],
            "status": row[3],
            "context": json.loads(row[4]) if row[4] else {},
            "last_intent": row[5],
            "handoff_pending": bool(row[6]),
            "handoff_reason": row[7],
            "sentiment": row[8],
            "last_activity": row[9],
            "customer_name": row[10] or "Cliente Geral",
            "customer_document": row[11] or "***.***.***-**",
            "customer_tenure": f"{row[12]} meses de fidelidade" if row[12] else "Dados de teste"
        }
        
        # Attach active ticket metadata if pending
        if data["handoff_pending"]:
            data["active_ticket"] = {
                "id": f"ticket-{session_id}",
                "subject": data["handoff_reason"] or "Suporte de escalada solicitado",
                "status": "pending",
                "priority": "urgente" if data["sentiment"] == "Frustrado" else "normal",
                "created_at": data["last_activity"]
            }
        else:
            data["active_ticket"] = None
            
        # Add dynamic AI summary to data
        history = data["context"].get("history", [])
        data["ai_summary"] = self.generate_summary(history, data["sentiment"], data["last_intent"])

        if data["customer_document"] and data["customer_document"] != "***.***.***-**":
            doc = data["customer_document"]
            if len(doc) == 11:
                data["customer_document"] = doc[:3] + ".***.***-**"
        if data["customer_name"] and data["customer_name"] != "Cliente Mascarado (LGPD)":
            parts = data["customer_name"].split()
            if len(parts) >= 2:
                data["customer_name"] = parts[0] + " " + parts[-1][0] + "."
            elif len(parts) == 1:
                data["customer_name"] = parts[0][0] + "."

        for msg in data["context"].get("history", []):
            c = msg.get("content", "")
            c = re.sub(r'\b(\d{4}[-\s]?){3}\d{4}\b', lambda m: '**** **** **** ' + re.sub(r'[-\s]', '', m.group(0))[-4:], c)
            c = re.sub(r'\b(\d{3})\.?(\d{3})\.?(\d{3})-?(\d{2})\b', r'\1.***.***-**', c)
            c = re.sub(r'(\d{2})(\d{4,5})(\d{4})', r'\1*****\3', c)
            msg["content"] = c

        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps(data).encode())

    def handle_get_handoff_queue(self):
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        cursor.execute("""
            SELECT s.session_id, s.user_id, s.channel, s.last_intent, s.handoff_reason, s.sentiment, s.last_activity, c.full_name
            FROM session_registry s
            LEFT JOIN customer_profiles c ON s.user_id = c.id
            WHERE s.handoff_pending = 1
        """)
        rows = cursor.fetchall()
        conn.close()
        
        queue = []
        for r in rows:
            queue.append({
                "session_id": r[0],
                "user_id": r[1],
                "channel": r[2],
                "current_intent": r[3],
                "handoff_reason": r[4],
                "sentiment": r[5],
                "last_activity": r[6],
                "customer_name": r[7] or "Cliente Geral"
            })
            
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps({"queue": queue, "total": len(queue)}).encode())

    def handle_get_propensity(self, session_id):
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        cursor.execute("""
            SELECT c.propensity_to_buy
            FROM session_registry s
            JOIN customer_profiles c ON s.user_id = c.id
            WHERE s.session_id = ?
        """, (session_id,))
        row = cursor.fetchone()
        conn.close()

        if not row:
            self.send_response(404)
            self.end_headers()
            self.wfile.write(json.dumps({"error": "Session not found"}).encode())
            return

        offers = [
            {"id": "prod-3", "name": "Claro Fibra 1GB (Upgrade)", "price": "R$ 169,90/mês"},
            {"id": "prod-1", "name": "Claro TV+ App", "price": "R$ 59,90/mês"}
        ]

        data = {
            "session_id": session_id,
            "propensity_to_buy": row[0],
            "offers": offers
        }

        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps(data).encode())

    def handle_context_check(self, session_id):
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        cursor.execute("""
            SELECT source_channel, target_channel, created_at
            FROM cross_channel_ledger
            WHERE session_id = ? AND event_type = 'channel_shift'
            ORDER BY created_at DESC LIMIT 1
        """, (session_id,))
        row = cursor.fetchone()
        conn.close()

        if row:
            data = {
                "context_restored": True,
                "source_channel": row[0],
                "target_channel": row[1],
                "message": f"Encontramos um histórico ativo no seu {row[0]}. A Clara recuperou seu contexto."
            }
        else:
            data = {"context_restored": False}

        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps(data).encode())

    def handle_get_suggestions(self, session_id):
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        cursor.execute("SELECT last_intent, sentiment FROM session_registry WHERE session_id = ?", (session_id,))
        row = cursor.fetchone()
        conn.close()
        
        intent = row[0] if row else "unknown"
        sentiment = row[1] if row else "Normal"
        
        # Dynamic suggestions
        if sentiment == "Frustrado" and intent == "billing_dispute":
            suggestions = [
                "Identifiquei a expiração da sua oferta anterior. Posso aplicar uma nova promoção de R$ 119,90 por mais 12 meses?",
                "Desculpe pela cobrança indevida. Já fiz o estorno de R$ 30,00 no sistema e enviei o boleto correto por e-mail.",
                "Confirmo que o seu plano atual é o Claro Fibra 500MB. Gostaria de parcelar o valor em aberto sem juros?"
            ]
        elif intent == "support_technical":
            suggestions = [
                "Identifiquei oscilação física no cabo externo. Gostaria de agendar uma visita técnica sem custos para amanhã?",
                "Efetuei a calibração fina no sinal do roteador remoto. Você poderia checar se os leds ficaram verdes?",
                "Seu modem atual é antigo. Gostaria de fazer a troca grátis por um modelo Wi-Fi 6 de última geração?"
            ]
        elif intent == "general_inquiry":
            suggestions = [
                "Deseja conhecer o nosso plano Claro Fibra 1GB com upgrade especial por apenas +R$ 20,00/mês?",
                "Adicionando o Claro TV+ App à sua assinatura, você ganha 50% de desconto nos primeiros 3 meses. Vamos ativar?",
                "Posso te ajudar a contratar um plano celular pós-pago Claro Pós com redes sociais ilimitadas?"
            ]
        else:
            suggestions = [
                "Olá! Assumi o atendimento do sistema Claro. Como posso te ajudar a resolver sua pendência hoje?",
                "Entendido. Vou verificar as informações na sua ficha cadastral e retorno em instantes.",
                "Para prosseguirmos com a sua solicitação, poderia confirmar os 3 primeiros dígitos do seu CPF?"
            ]
            
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps({"suggestions": suggestions}).encode())

    def handle_post_message(self):
        content_length = int(self.headers['Content-Length'])
        post_data = json.loads(self.rfile.read(content_length))
        
        session_id = post_data.get("session_id")
        channel = post_data.get("channel", "web")
        content = post_data.get("content", "")
        
        if not session_id or not content:
            self.send_response(400)
            self.end_headers()
            self.wfile.write(json.dumps({"error": "session_id and content are required"}).encode())
            return
            
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        
        # Get or create session
        cursor.execute("SELECT context, sentiment, channel FROM session_registry WHERE session_id = ?", (session_id,))
        row = cursor.fetchone()
        
        uid = "793f3803-0aab-45c8-b0ac-586d088866f4" # Default Carlos Mendes
        if row:
            ctx = json.loads(row[0]) if row[0] else {"history": []}
            prev_sentiment = row[1]
            prev_channel = row[2]
        else:
            ctx = {"history": []}
            prev_sentiment = "Normal"
            prev_channel = channel
            cursor.execute("""
                INSERT INTO session_registry (session_id, user_id, channel, status, context, last_activity)
                VALUES (?, ?, ?, 'active', ?, ?)
            """, (session_id, uid, channel, json.dumps(ctx), datetime.now(timezone.utc).isoformat()))
            
        # NLU intent and sentiment classification
        intent, message_sentiment, upsell_detected = analyze_message(content)
        
        # Keep track of frustrated state if it happens once
        new_sentiment = "Frustrado" if (prev_sentiment == "Frustrado" or message_sentiment == "Frustrado") else "Normal"
        
        # Dynamic channel shift detection
        channel_shifted = False
        if prev_channel != channel:
            channel_shifted = True
            # Log transition to ledger
            ledger_id = str(uuid.uuid4())
            cursor.execute("""
                INSERT INTO cross_channel_ledger (id, session_id, user_id, source_channel, target_channel, event_type, created_at)
                VALUES (?, ?, ?, ?, ?, 'channel_shift', ?)
            """, (ledger_id, session_id, uid, prev_channel, channel, datetime.now(timezone.utc).isoformat()))
            
        # Determine static reply based on intent and active plan
        plan_name = ctx.get("plan", "Claro Fibra 500MB")
        
        # Dynamic invoice data from mock JSON
        fatura = FATURAS.get(session_id, {})
        valor = fatura.get("valor", "R$ 149,90")
        vencimento = fatura.get("vencimento", "25/05/2026")
        
        reply_map = {
            "greeting": "Olá! Sou a Clara, sua assistente virtual da Claro. Como posso ajudar você hoje?",
            "farewell": "De nada! A Claro agradece o seu contato. Se precisar de mais alguma coisa, estarei por aqui. Até logo!",
            "support_technical": f"Identifiquei oscilações no sinal da sua Claro Fibra 500MB. Gostaria de tentar reiniciar o sinal do roteador remotamente agora?",
            "billing_dispute": f"Entendo a sua dúvida sobre valores de fatura. Identifiquei que a sua fatura pendente de {valor} vence em {vencimento}. Deseja contestar este valor?",
            "general_inquiry": "Temos excelentes opções de planos Claro Fibra, Claro TV+ e planos móveis pós-pagos. Deseja conhecer as ofertas de upgrade ou novos pacotes?",
            "unknown": "Entendi sua mensagem, mas não tenho certeza de como ajudar. Você gostaria de falar sobre suporte técnico, consultar sua fatura ou conhecer novos planos?"
        }
        
        # Override reply for plan checks
        if any(k in content.lower() for k in ["meu plano", "qual plano", "consultar plano", "ver meu plano", "saber meu plano", "meu plano de internet"]):
            reply = f"Identifiquei no sistema! O seu plano atual é o {plan_name}. Você pode consultar os detalhes, faturas e benefícios adicionais a qualquer momento diretamente pelo aplicativo Minha Claro."
            intent = "general_inquiry"
        else:
            reply = reply_map.get(intent, reply_map["unknown"])
            
        # Dynamic active cross-sell injection: if client is happy and looking at plans
        if intent == "general_inquiry" and new_sentiment == "Normal" and "upgrade" in content.lower():
            reply = f"Com base no seu perfil residencial Claro Fibra 500MB, temos uma oferta excelente: faça um upgrade para o Claro Fibra 1GB por apenas +R$ 20,00/mês adicionais e ganhe Wi-Fi Premium grátis! Deseja contratar agora?"
            
        # Propensity-based active selling on farewell
        upsell_offer = None
        if intent == "farewell" and new_sentiment == "Normal":
            cursor.execute("""
                SELECT c.propensity_to_buy
                FROM session_registry s
                JOIN customer_profiles c ON s.user_id = c.id
                WHERE s.session_id = ?
            """, (session_id,))
            prop_row = cursor.fetchone()
            if prop_row and prop_row[0] == "high":
                upsell_offer = {
                    "title": "Oferta Especial para Você!",
                    "message": "Antes de sair, notei que você tem perfil para ofertas especiais! Que tal conhecer nosso upgrade para Claro Fibra 1GB com Wi-Fi Premium grátis por apenas +R$20/mês?",
                    "product_id": "prod-3",
                    "product_name": "Claro Fibra 1GB (Upgrade)"
                }
                reply = reply + " " + upsell_offer["message"]
            
        # Dynamic handoff trigger
        handoff_required = 0
        handoff_reason = None
        if intent in ["support_technical", "billing_dispute"] or new_sentiment == "Frustrado":
            handoff_required = 1
            handoff_reason = f"Troca de canal detectada ou suporte escalado para {intent}"
            
        # Append to message logs
        msg_id_user = f"msg-{session_id}-{datetime.now(timezone.utc).timestamp()}"
        msg_id_assistant = f"msg-{session_id}-reply-{datetime.now(timezone.utc).timestamp()}"
        
        ctx["history"].append({
            "id": msg_id_user,
            "role": "user",
            "content": content,
            "channel": channel,
            "intent": intent,
            "created_at": datetime.now(timezone.utc).isoformat()
        })
        
        ctx["history"].append({
            "id": msg_id_assistant,
            "role": "assistant",
            "content": reply,
            "channel": channel,
            "intent": intent,
            "created_at": datetime.now(timezone.utc).isoformat()
        })
        
        # Update Registry row
        now_str = datetime.now(timezone.utc).isoformat()
        cursor.execute("""
            UPDATE session_registry
            SET channel = ?, context = ?, last_intent = ?, handoff_pending = ?, handoff_reason = ?, sentiment = ?, last_activity = ?
            WHERE session_id = ?
        """, (channel, json.dumps(ctx), intent, handoff_required, handoff_reason, new_sentiment, now_str, session_id))
        
        conn.commit()
        conn.close()
        
        # Return response schema
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps({
            "session_id": session_id,
            "reply": reply,
            "confidence": 0.95,
            "intent_used": intent,
            "handoff_required": bool(handoff_required),
            "handoff_reason": handoff_reason,
            "sentiment": new_sentiment,
            "upsell_offer": upsell_offer
        }).encode())

    def handle_reset_demo(self):
        init_db(force_reset=True)
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps({"success": True, "message": "Database successfully re-seeded for demo state"}).encode())

    def handle_resolve_handoff(self, session_id):
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        cursor.execute("""
            UPDATE session_registry
            SET handoff_pending = 0, handoff_reason = NULL
            WHERE session_id = ?
        """, (session_id,))
        conn.commit()
        conn.close()
        
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps({"session_id": session_id, "status": "resolved"}).encode())

    def handle_agent_message(self):
        content_length = int(self.headers['Content-Length'])
        post_data = json.loads(self.rfile.read(content_length))
        
        session_id = post_data.get("session_id")
        content = post_data.get("content", "")
        
        if not session_id or not content:
            self.send_response(400)
            self.end_headers()
            return
            
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        
        cursor.execute("SELECT context, channel, last_intent FROM session_registry WHERE session_id = ?", (session_id,))
        row = cursor.fetchone()
        
        if not row:
            conn.close()
            self.send_response(404)
            self.end_headers()
            return
            
        ctx = json.loads(row[0]) if row[0] else {"history": []}
        channel = row[1]
        intent = row[2] or "agent_response"
        
        ctx["history"].append({
            "id": f"msg-agent-{session_id}-{datetime.now(timezone.utc).timestamp()}",
            "role": "assistant",
            "content": content,
            "channel": channel,
            "intent": intent,
            "created_at": datetime.now(timezone.utc).isoformat()
        })
        
        cursor.execute("""
            UPDATE session_registry
            SET context = ?, last_activity = ?
            WHERE session_id = ?
        """, (json.dumps(ctx), datetime.now(timezone.utc).isoformat(), session_id))
        
        conn.commit()
        conn.close()
        
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps({"success": True}).encode())

    def handle_reset_signal(self):
        content_length = int(self.headers['Content-Length'])
        post_data = json.loads(self.rfile.read(content_length))
        
        session_id = post_data.get("session_id")
        
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        
        cursor.execute("SELECT context, channel FROM session_registry WHERE session_id = ?", (session_id,))
        row = cursor.fetchone()
        
        if not row:
            conn.close()
            self.send_response(404)
            self.end_headers()
            return
            
        ctx = json.loads(row[0]) if row[0] else {"history": []}
        channel = row[1]
        
        # Add mock reset signal message to history
        protocol = "CLR-2026-0519"
        reply = f"Reset realizado com sucesso. Protocolo #{protocol} aberto automaticamente. O roteador vai reiniciar nos próximos 30 segundos — a conexão pode ficar instável por até 2 minutos."
        
        ctx["history"].append({
            "id": f"msg-reset-{session_id}-{datetime.now(timezone.utc).timestamp()}",
            "role": "assistant",
            "content": reply,
            "channel": channel,
            "intent": "support_technical",
            "created_at": datetime.now(timezone.utc).isoformat()
        })
        
        cursor.execute("""
            UPDATE session_registry
            SET context = ?, last_activity = ?
            WHERE session_id = ?
        """, (json.dumps(ctx), datetime.now(timezone.utc).isoformat(), session_id))
        
        conn.commit()
        conn.close()
        
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps({"success": True, "protocol": protocol, "message": reply}).encode())

    def handle_schedule_technical(self):
        content_length = int(self.headers['Content-Length'])
        post_data = json.loads(self.rfile.read(content_length))
        
        session_id = post_data.get("session_id")
        date_time = post_data.get("date_time", "Amanhã, às 14:00")
        
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        
        cursor.execute("SELECT context, channel FROM session_registry WHERE session_id = ?", (session_id,))
        row = cursor.fetchone()
        
        if not row:
            conn.close()
            self.send_response(404)
            self.end_headers()
            return
            
        ctx = json.loads(row[0]) if row[0] else {"history": []}
        channel = row[1]
        
        # Add technical schedule to context metadata using mock technician data
        tecnico = max(TECNICOS, key=lambda t: float(t["avaliacao"]))
        ctx["scheduled_visit"] = {
            "date_time": date_time,
            "technician": tecnico["nome"],
            "technician_id": tecnico["id"],
            "avaliacao": tecnico["avaliacao"],
            "status": "Confirmado"
        }
        
        # Add message confirming the visit
        reply = f"Agendamento de visita técnica confirmado com sucesso para {date_time}. O técnico designado é {tecnico['nome']} (avaliação {tecnico['avaliacao']}). Enviamos os dados do profissional e o link de rastreamento do deslocamento por SMS."
        
        ctx["history"].append({
            "id": f"msg-schedule-{session_id}-{datetime.now(timezone.utc).timestamp()}",
            "role": "assistant",
            "content": reply,
            "channel": channel,
            "intent": "support_technical",
            "created_at": datetime.now(timezone.utc).isoformat()
        })
        
        # Reset the handoff state since technical issue is solved by scheduling a visit
        cursor.execute("""
            UPDATE session_registry
            SET context = ?, handoff_pending = 0, handoff_reason = NULL, last_activity = ?
            WHERE session_id = ?
        """, (json.dumps(ctx), datetime.now(timezone.utc).isoformat(), session_id))
        
        conn.commit()
        conn.close()
        
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps({"success": True, "message": reply, "visit": ctx["scheduled_visit"]}).encode())

    def handle_buy_product(self):
        content_length = int(self.headers['Content-Length'])
        post_data = json.loads(self.rfile.read(content_length))
        
        session_id = post_data.get("session_id")
        product_id = post_data.get("product_id")
        product_name = post_data.get("product_name", "Upgrade Claro Fibra 1GB")
        
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        
        cursor.execute("SELECT context, channel FROM session_registry WHERE session_id = ?", (session_id,))
        row = cursor.fetchone()
        
        if not row:
            conn.close()
            self.send_response(404)
            self.end_headers()
            return
            
        ctx = json.loads(row[0]) if row[0] else {"history": []}
        channel = row[1]
        
        # Register new plan in context
        ctx["plan"] = product_name
        ctx["upsell_registered"] = {
            "product_id": product_id,
            "product_name": product_name,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "status": "Ativado"
        }
        
        reply = f"Parabéns! O seu plano {product_name} foi ativado com sucesso. Você já começará a aproveitar os novos benefícios nos próximos minutos. O comprovante de ativação foi enviado por e-mail."
        
        ctx["history"].append({
            "id": f"msg-buy-{session_id}-{datetime.now(timezone.utc).timestamp()}",
            "role": "assistant",
            "content": reply,
            "channel": channel,
            "intent": "general_inquiry",
            "created_at": datetime.now(timezone.utc).isoformat()
        })
        
        cursor.execute("""
            UPDATE session_registry
            SET context = ?, last_activity = ?
            WHERE session_id = ?
        """, (json.dumps(ctx), datetime.now(timezone.utc).isoformat(), session_id))
        
        conn.commit()
        conn.close()
        
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps({"success": True, "message": reply, "active_plan": product_name}).encode())

    def handle_gdpr_scrub(self):
        content_length = int(self.headers['Content-Length'])
        post_data = json.loads(self.rfile.read(content_length))
        
        session_id = post_data.get("session_id")
        
        conn = sqlite3.connect(DB_FILE)
        cursor = conn.cursor()
        
        # Mask customer profiles
        cursor.execute("""
            UPDATE customer_profiles
            SET full_name = 'Cliente Mascarado (LGPD)',
                email = 'c*****@claro.com.br',
                phone = '119*****999',
                document_id = '***.***.***-**'
            WHERE id = (SELECT user_id FROM session_registry WHERE session_id = ?)
        """, (session_id,))
        
        # Empty chat history logs in registry
        ctx = {"plan": "Claro Fibra 500MB", "tenure": "38 meses", "history": []}
        cursor.execute("""
            UPDATE session_registry
            SET context = ?, handoff_pending = 0, handoff_reason = NULL, sentiment = 'Normal', last_activity = ?
            WHERE session_id = ?
        """, (json.dumps(ctx), datetime.now(timezone.utc).isoformat(), session_id))
        
        conn.commit()
        conn.close()
        
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps({"success": True, "message": "Dados de conversa excluídos e perfil do cliente anonimizado com sucesso em conformidade com a LGPD."}).encode())

    def handle_request_token(self):
        content_length = int(self.headers['Content-Length'])
        post_data = json.loads(self.rfile.read(content_length))
        document_id = post_data.get("document_id", "").strip()

        valid_ids = ["38419240545", "11999999999"]
        if document_id not in valid_ids:
            self.send_response(401)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"error": "Documento não encontrado"}).encode())
            return

        token = "1234"
        AUTH_TOKENS[document_id] = token

        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps({"token": token, "message": "Token enviado via SMS"}).encode())

    def handle_verify_token(self):
        content_length = int(self.headers['Content-Length'])
        post_data = json.loads(self.rfile.read(content_length))
        document_id = post_data.get("document_id", "").strip()
        token = post_data.get("token", "").strip()

        stored_token = AUTH_TOKENS.get(document_id)
        if not stored_token or token != stored_token:
            self.send_response(401)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"error": "Token inválido"}).encode())
            return

        session_id = str(uuid.uuid4())

        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps({"success": True, "session_id": session_id}).encode())

    def generate_summary(self, history, sentiment, last_intent):
        if not history:
            return "Nenhuma conversa registrada."
            
        messages = [h.get("content", "") for h in history if h.get("role") == "user"]
        
        summary_parts = []
        if last_intent == "billing_dispute" or any("fatura" in m.lower() or "cobrança" in m.lower() for m in messages):
            summary_parts.append("Cliente com plano Claro Fibra 500MB. Reclamação sobre o valor da fatura atual (R$ 149,90) após expiração de promoção.")
        elif last_intent == "support_technical" or any("sinal" in m.lower() or "lentidão" in m.lower() or "caindo" in m.lower() for m in messages):
            summary_parts.append("Cliente relata problemas físicos de conexão de internet. Solicitou suporte devido a lentidão recorrente no sinal Wi-Fi.")
        else:
            summary_parts.append("Cliente em contato para tirar dúvidas gerais sobre novos planos Claro e grade de canais.")
            
        if sentiment == "Frustrado":
            summary_parts.append("Sentimento do cliente detectado como: Irritado / Crítico. Recomendado prioridade de tratamento e tom de voz de escuta ativa.")
        else:
            summary_parts.append("Sentimento do cliente estável. Aceita diálogos consultivos.")
            
        return " ".join(summary_parts)

if __name__ == "__main__":
    handler = CustomHandler
    # Change working directory to this script's directory to serve files correctly
    script_dir = os.path.dirname(os.path.abspath(__file__))
    os.chdir(script_dir)
    
    with socketserver.TCPServer(("", PORT), handler) as httpd:
        print(f"PCEU Claro - Servidor rodando em http://localhost:{PORT}")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass
