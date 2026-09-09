import { useState } from 'react'

interface NodeDetail {
  id: string
  label: string
  sublabel: string
  c4Type: string
  category: 'ingress' | 'edge' | 'runtime' | 'storage' | 'upstream'
  dockerService: string
  image: string
  ports: string[]
  network: string
  protocol: string
  envVars: Record<string, string>
  routesOrEndpoints: string[]
  dataContracts: string[]
  concurrencyModel: string
  memoryLimit: string
}

const NODES_REGISTRY: Record<string, NodeDetail> = {
  'client-ingress': {
    id: 'client-ingress',
    label: 'Client Ingress Gate',
    sublabel: 'Meta Webhooks & Minha Claro SPA',
    c4Type: '[External Touchpoints / TLS Termination]',
    category: 'ingress',
    dockerService: 'external-ingress',
    image: 'nginx:1.25-alpine',
    ports: ['80:80', '443:443'],
    network: 'public-wan',
    protocol: 'HTTPS / TLS 1.3 / HTTP/2',
    concurrencyModel: 'Event-driven epoll non-blocking',
    memoryLimit: '128 MB',
    envVars: {
      SSL_PROTOCOLS: 'TLSv1.2 TLSv1.3',
      WEBHOOK_SIGNATURE_HEADER: 'X-Hub-Signature-256',
      UPSTREAM_GATEWAY: 'http://api-gateway:5000'
    },
    routesOrEndpoints: [
      'POST /webhook/whatsapp',
      'GET /app/dashboard',
      'GET /app/portal-atendimento'
    ],
    dataContracts: [
      'Meta Cloud API Webhook Event Payload v21.0',
      'Minha Claro Web Session Token (UUIDv4)'
    ]
  },
  'api-gateway': {
    id: 'api-gateway',
    label: 'api-gateway',
    sublabel: 'Express Reverse Proxy & Normalizer',
    c4Type: '[Container: Node.js 20 / Express / TypeScript]',
    category: 'edge',
    dockerService: 'api-gateway',
    image: 'node:20-alpine (gateway/Dockerfile)',
    ports: ['5000:5000'],
    network: 'pceu-mesh',
    protocol: 'HTTP/1.1 REST, JWT HS256',
    concurrencyModel: 'Single-thread Libuv Event Loop',
    memoryLimit: '512 MB',
    envVars: {
      PORT: '5000',
      JWT_SECRET: '${JWT_SECRET:-pceu-jwt-secret-change-in-production}',
      JWT_EXPIRES_IN: '24h',
      FASTAPI_URL: 'http://oneclaro-backend:8000',
      DATABASE_URL: 'postgresql://oneclaro:***@db:5432/oneclaro',
      MOCK_SUPPORT_API_URL: 'http://mock-support-api:4010',
      MOCK_IDENTITY_API_URL: 'http://mock-identity-api:4011',
      NODE_ENV: 'production'
    },
    routesOrEndpoints: [
      'GET /health -> { status: "healthy", services: [...] }',
      'POST /api/v1/auth/login -> JWT issuance',
      'POST /api/v1/chat/message -> Proxy to FastAPI',
      'GET /api/v1/journey/session/:id -> Session state',
      'POST /api/v1/admin/handoff/resolve -> Handoff resolution',
      'GET /api/v1/analytics/kpis -> Analytics stream'
    ],
    dataContracts: [
      'Auth Envelope: Authorization: Bearer <jwt_token>',
      'Normalization Envelope: { session_id, payload, channel, timestamp }',
      'Identity PRISM Contract: /specs/identity-api-openapi.yml'
    ]
  },
  'oneclaro-backend': {
    id: 'oneclaro-backend',
    label: 'oneclaro-backend',
    sublabel: 'PCEU Core Orchestrator API',
    c4Type: '[Container: Python 3.13 / FastAPI / AsyncIO]',
    category: 'runtime',
    dockerService: 'oneclaro-backend',
    image: 'python:3.13-slim (Dockerfile)',
    ports: ['8000:8000'],
    network: 'pceu-mesh',
    protocol: 'ASGI HTTP/2, AsyncPG Wire, RESP3',
    concurrencyModel: 'Asyncio Event Loop + uvloop (Coroutines)',
    memoryLimit: '1024 MB',
    envVars: {
      DATABASE_URL: 'postgresql+asyncpg://oneclaro:***@db:5432/oneclaro',
      REDIS_URL: 'redis://redis:6379/0',
      LM_STUDIO_URL: '${LM_STUDIO_URL:-https://openrouter.ai/api}',
      LM_STUDIO_MODEL: '${LM_STUDIO_MODEL:-google/gemma-3-4b-it}',
      MOCK_SUPPORT_API_URL: 'http://mock-support-api:4010',
      MOCK_IDENTITY_API_URL: 'http://mock-identity-api:4011',
      DUCKDB_ENABLED: 'true'
    },
    routesOrEndpoints: [
      'GET /health -> { status, engine, cache, db }',
      'POST /chat/message -> UserMessage -> AIResponse',
      'POST /ingest -> IngestRequest -> IngestResponse',
      'POST /session/history -> ChatHistoryRequest -> ChatHistoryResponse',
      'POST /session/reset -> DemoResetResponse',
      'GET /analytics/kpis -> KPIMetricsResponse'
    ],
    dataContracts: [
      'schemas.UserMessage { session_id: str, channel: str, message: str }',
      'schemas.AIResponse { reply: str, confidence: float, intent_used: str, context_updated: dict }',
      'schemas.SessionDetailResponse { session_id, history, context, current_intent }'
    ]
  },
  'intent-engine': {
    id: 'intent-engine',
    label: 'Intent & Zero-Repetition Engine',
    sublabel: 'PCEU Intent Classifier + Fact Graph',
    c4Type: '[Component: In-Process Module (src.oneclaro)]',
    category: 'runtime',
    dockerService: 'in-process (oneclaro-backend)',
    image: 'embedded in oneclaro-backend',
    ports: ['In-Memory C-API'],
    network: 'local process space',
    protocol: 'Native Python Memory Call (Zero Overhead)',
    concurrencyModel: 'GIL thread-safe coroutine',
    memoryLimit: 'Shared with backend',
    envVars: {
      PCEU_INTENTS: 'plan_change, support_technical, billing_inquiry, retention_risk, general',
      CONFIDENCE_FLOOR: '0.65',
      FACT_HASH_ALGO: 'SHA-256 (entity, predicate, value)'
    },
    routesOrEndpoints: [
      'IntentEngine.classify(text: str) -> (intent: str, score: float)',
      'RepetitionEngine.extract_facts(history: list) -> Set[FactTuple]',
      'RepetitionEngine.filter_redundancy(prompt: str, known: Set) -> str'
    ],
    dataContracts: [
      'IntentClassTuple: ("support_technical", 0.942)',
      'FactTuple: (customer_cpf, "upload_saturated", "true", timestamp)'
    ]
  },
  'lm-studio': {
    id: 'lm-studio',
    label: 'LM Studio / Local Inference',
    sublabel: 'Qwen 2.5 7B / Gemma-3-4B Daemon',
    c4Type: '[External Host Service / vLLM Socket]',
    category: 'upstream',
    dockerService: 'host.docker.internal:1234',
    image: 'llama.cpp runtime / vLLM engine',
    ports: ['1234:1234'],
    network: 'host-gateway (host.docker.internal)',
    protocol: 'HTTP/1.1 OpenAI-compatible completions API',
    concurrencyModel: 'Continuous batching with PagedAttention',
    memoryLimit: '6144 MB VRAM',
    envVars: {
      MODEL_PATH: 'qwen2.5-7b-instruct-q4_k_m.gguf',
      N_GPU_LAYERS: '33',
      CONTEXT_LENGTH: '4096',
      TEMPERATURE: '0.2',
      TIMEOUT_MS: '2500'
    },
    routesOrEndpoints: [
      'POST /v1/chat/completions',
      'GET /v1/models',
      'GET /health'
    ],
    dataContracts: [
      'OpenAI ChatCompletionRequest { model, messages, temperature }',
      'OpenAI ChatCompletionResponse { id, choices: [{ message: { content } }] }'
    ]
  },
  'redis-stack': {
    id: 'redis-stack',
    label: 'oneclaro-redis',
    sublabel: 'Redis Stack 7.2 (Context Memory)',
    c4Type: '[Database / In-Memory Cache: RESP3 LRU]',
    category: 'storage',
    dockerService: 'oneclaro-redis',
    image: 'redis/redis-stack:latest',
    ports: ['6379:6379', '8001:8001 (Insight UI)'],
    network: 'pceu-mesh',
    protocol: 'RESP3 (Redis Serialization Protocol v3)',
    concurrencyModel: 'Single-threaded I/O Multiplexing (Reactor)',
    memoryLimit: '512 MB (allkeys-lru)',
    envVars: {
      REDIS_ARGS: '--maxmemory 512mb --maxmemory-policy allkeys-lru',
      DATA_VOLUME: '/data'
    },
    routesOrEndpoints: [
      'HGETALL session:<id>:context',
      'SETEX handoff:<token> 86400 <json>',
      'LPUSH session:<id>:events <blob>',
      'EXPIRE session:<id>:cache 3600'
    ],
    dataContracts: [
      'Key: session:{id}:context -> Hash { plan, tenure, facts, intent }',
      'Key: handoff:tok_{uuid} -> String JSON snapshot for cross-channel',
      'Key: lock:{session_id} -> Redlock distributed mutex'
    ]
  },
  'postgres-db': {
    id: 'postgres-db',
    label: 'oneclaro-postgres',
    sublabel: 'TimescaleDB / PostgreSQL 16',
    c4Type: '[Database / Relational Timeseries: SQL Wire 3.0]',
    category: 'storage',
    dockerService: 'oneclaro-postgres',
    image: 'timescale/timescaledb:latest-pg16',
    ports: ['5432:5432'],
    network: 'pceu-mesh',
    protocol: 'PostgreSQL Wire Protocol 3.0',
    concurrencyModel: 'Process-per-connection with AsyncPG Pool (min: 5, max: 20)',
    memoryLimit: '1024 MB',
    envVars: {
      POSTGRES_USER: '${POSTGRES_USER:-oneclaro}',
      POSTGRES_PASSWORD: '${POSTGRES_PASSWORD:-oneclaro_dev}',
      POSTGRES_DB: '${POSTGRES_DB:-oneclaro}',
      TZ: 'America/Sao_Paulo',
      ALEMBIC_HEAD: '0004_cross_channel_retention_trigger'
    },
    routesOrEndpoints: [
      'SELECT * FROM customer_profiles WHERE cpf = $1',
      'INSERT INTO session_ledger (session_id, channel, facts, event_type)',
      'UPDATE journey_state SET status = $1 WHERE id = $2',
      'SELECT version_num FROM alembic_version'
    ],
    dataContracts: [
      'Table: customer_profiles (id UUID, cpf VARCHAR(14), plan_code VARCHAR)',
      'Table: session_ledger (id BIGSERIAL, session_id VARCHAR, context_snapshot JSONB)',
      'Alembic Migrations: 0001_init, 0002_sprint2, 0003_profiles, 0004_retention'
    ]
  },
  'duckdb-analytics': {
    id: 'duckdb-analytics',
    label: 'DuckDB Engine',
    sublabel: 'In-Process OLAP Vector Engine',
    c4Type: '[Component / Columnar Analytics: Apache Arrow]',
    category: 'storage',
    dockerService: 'in-process (FastAPI app.state)',
    image: 'duckdb C++ lib binding via python duckdb>=1.0.0',
    ports: ['In-Memory RAM Pointer'],
    network: 'internal memory bus',
    protocol: 'Apache Arrow C-Data Interface',
    concurrencyModel: 'Multi-threaded vectorized chunk scanner',
    memoryLimit: '256 MB RAM',
    envVars: {
      DUCKDB_ENABLED: 'true',
      DUCKDB_MEMORY_LIMIT: '256MB',
      DUCKDB_THREADS: '4'
    },
    routesOrEndpoints: [
      'AnalyticsEngine.initialize() -> Attach Postgres connection',
      'AnalyticsEngine.compute_fcr(window_days=7) -> float',
      'AnalyticsEngine.compute_ces(sample_size=500) -> float',
      'AnalyticsEngine.get_kpi_matrix() -> KPIMetricsResponse'
    ],
    dataContracts: [
      'Arrow Table: session_aggregates (session_id, duration_sec, resolved_first)',
      'Struct: { fcr: float, ces: float, tmo_sec: float, timestamp: str }'
    ]
  },
  'mock-support-api': {
    id: 'mock-support-api',
    label: 'mock-support-api',
    sublabel: 'Stoplight Prism v5 (Shadow Layer)',
    c4Type: '[Mock Server / Contract Adapter: OpenAPI 3.1]',
    category: 'upstream',
    dockerService: 'pceu-mock-support',
    image: 'stoplight/prism:5',
    ports: ['4010:4010'],
    network: 'pceu-mesh',
    protocol: 'HTTP/1.1 REST (Contract Mock)',
    concurrencyModel: 'Node.js event loop',
    memoryLimit: '256 MB',
    envVars: {
      COMMAND: 'mock -p 4010 /specs/shadow-layer-openapi.yml --host 0.0.0.0 --errors',
      SPEC_FILE: '/specs/shadow-layer-openapi.yml',
      CONTAINER_NAME: 'pceu-mock-support'
    },
    routesOrEndpoints: [
      'GET /health -> { status: "online" }',
      'POST /ingest -> Cross-channel context ingestion',
      'POST /chat/message -> Contract validated message handler',
      'POST /session/history -> Historical conversation ledger',
      'GET /analytics/kpis -> Mocked operational KPI matrix'
    ],
    dataContracts: [
      'Spec: /specs/shadow-layer-openapi.yml (OpenAPI 3.1.0)',
      'Schemas: IngestRequest, UserMessage, AIResponse, KPIMetricsResponse'
    ]
  },
  'mock-identity-api': {
    id: 'mock-identity-api',
    label: 'mock-identity-api',
    sublabel: 'Stoplight Prism v5 (Identity & CRM)',
    c4Type: '[Mock Server / Contract Adapter: OpenAPI 3.1]',
    category: 'upstream',
    dockerService: 'pceu-mock-identity',
    image: 'stoplight/prism:5',
    ports: ['4011:4011'],
    network: 'pceu-mesh',
    protocol: 'HTTP/1.1 REST (Contract Mock)',
    concurrencyModel: 'Node.js event loop',
    memoryLimit: '256 MB',
    envVars: {
      COMMAND: 'mock -p 4011 /specs/identity-api-openapi.yml --host 0.0.0.0 --errors',
      SPEC_FILE: '/specs/identity-api-openapi.yml',
      CONTAINER_NAME: 'pceu-mock-identity'
    },
    routesOrEndpoints: [
      'GET /health -> { status: "online", service: "mock-identity-api" }',
      'POST /auth/token -> Issue stateless JWT for authenticated sessions',
      'POST /users/register -> Register mock subscriber identity',
      'GET /users/profile -> Query customer contract & profile by JWT',
      'POST /users/verify -> Multi-factor validation probe'
    ],
    dataContracts: [
      'Spec: /specs/identity-api-openapi.yml (OpenAPI 3.1.0)',
      'Schemas: TokenResponse { access_token, token_type: "bearer", expires_in }',
      'Schemas: UserProfile { id, username, email, active_contracts }'
    ]
  }
}

export default function ArchitectureView() {
  const [selectedNodeId, setSelectedNodeId] = useState<string>('oneclaro-backend')
  const [activeTab, setActiveTab] = useState<'topology' | 'trace' | 'contracts' | 'network'>('topology')
  const [selectedTraceStep, setSelectedTraceStep] = useState<number>(0)

  const activeNode = NODES_REGISTRY[selectedNodeId] || NODES_REGISTRY['oneclaro-backend']

  const traceSteps = [
    {
      seq: 0,
      timestamp: '00.000 ms',
      source: 'client-ingress',
      target: 'api-gateway',
      protocol: 'HTTPS POST /webhook/whatsapp',
      payload: '{"from": "5511999998888", "text": "minha internet esta lenta no upload"}',
      action: 'Ingresso do webhook da Meta Cloud API com assinatura HMAC-SHA256 validada no gateway edge.'
    },
    {
      seq: 1,
      timestamp: '+14.200 ms',
      source: 'api-gateway',
      target: 'oneclaro-backend',
      protocol: 'HTTP/1.1 POST /chat/message',
      payload: '{"session_id": "session-live", "channel": "whatsapp", "message": "minha internet esta lenta..."}',
      action: 'Gateway injeta JWT e cabeçalhos de rastreio X-Request-ID, normalizando a chamada para o runtime Python.'
    },
    {
      seq: 2,
      timestamp: '+21.450 ms',
      source: 'oneclaro-backend',
      target: 'redis-stack',
      protocol: 'RESP3 HGETALL session:session-live:context',
      payload: 'HGETALL session:session-live:context -> { plan: "Claro Fibra 500MB", tenure: "38 meses" }',
      action: 'Busca do estado de contexto em memória Redis com tempo de resposta de 1.8ms (Cache Hit).'
    },
    {
      seq: 3,
      timestamp: '+28.100 ms',
      source: 'oneclaro-backend',
      target: 'mock-support-api',
      protocol: 'REST POST /chat/message',
      payload: '{"mac": "48:EE:0C:8A:2B:10", "power_dbm": -19.4, "upload_saturation_pct": 94}',
      action: 'Consulta ao Prism (:4010) validando contrato shadow-layer-openapi.yml para telemetria de rede GPON.'
    },
    {
      seq: 4,
      timestamp: '+39.500 ms',
      source: 'oneclaro-backend',
      target: 'intent-engine',
      protocol: 'In-Process IPC: classify_intent()',
      payload: 'PCEU_INTENTS.classify -> intent: "support_technical", confidence: 0.942, saturated: true',
      action: 'Classificação de intenção e extração de fatos via grafo de deduplicação (Zero-Repetition).'
    },
    {
      seq: 5,
      timestamp: '+52.200 ms',
      source: 'oneclaro-backend',
      target: 'lm-studio',
      protocol: 'HTTP/1.1 POST /v1/chat/completions',
      payload: '{"model": "qwen2.5-7b-instruct", "temperature": 0.2, "timeout_ms": 2500, "messages": [...]}',
      action: 'Invocação do modelo local quantizado Qwen 2.5 via socket local sem expor PII a nuvens públicas.'
    },
    {
      seq: 6,
      timestamp: '+362.400 ms',
      source: 'oneclaro-backend',
      target: 'postgres-db',
      protocol: 'AsyncPG INSERT INTO session_ledger',
      payload: 'INSERT INTO session_ledger (session_id, channel, facts, event_type) VALUES (...) RETURNING id',
      action: 'Gravação imutável do evento de jornada no PostgreSQL com esquema relacional versão 0004.'
    },
    {
      seq: 7,
      timestamp: '+378.100 ms',
      source: 'api-gateway',
      target: 'client-ingress',
      protocol: 'HTTP/1.1 200 OK Response Envelope',
      payload: '{"reply": "Entendi, Carlos. Já analisei sua conexão...", "intent": "support_technical", "handoff_token": "tok_pceu_894102"}',
      action: 'Retorno serializado ao cliente em 378ms com token de handoff pronto para transição web sem repetição.'
    }
  ]

  return (
    <div className="min-h-screen bg-[#070A10] text-[#E6EDF3] font-mono p-4 sm:p-6 lg:p-8 -mt-5 -mx-4 sm:-mx-6 selection:bg-[#E30613] selection:text-white">
      {/* Top Engineering Command Header */}
      <header className="border-b border-[#1E2530] pb-5 mb-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-3">
              <span className="inline-block w-2.5 h-2.5 rounded-xs bg-[#E30613]"></span>
              <span className="text-[11px] font-bold text-[#8B949E] tracking-wider uppercase">
                C4 MODEL CONTAINER SCHEMATIC · DOCKER COMPOSE TOPOLOGY
              </span>
              <span className="text-[10px] bg-[#111620] text-[#58A6FF] border border-[#2A3444] px-2 py-0.5 rounded">
                NETWORK: pceu-mesh (bridge)
              </span>
              <span className="text-[10px] bg-[#111620] text-[#3FB950] border border-[#2A3444] px-2 py-0.5 rounded">
                PRISM MOCKS: :4010 & :4011
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#F0F6FC]">
              ONECLARO Systems Architecture & Runtime Specification
            </h1>
            <p className="text-xs text-[#8B949E] max-w-4xl font-sans">
              Topologia de contêineres desacoplados, barramento de dados inter-processo e especificação exata das portas, contratos OpenAPI e bancos da suíte.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex border border-[#2A3444] rounded bg-[#0F141D] p-0.5 text-xs">
              <button
                onClick={() => setActiveTab('topology')}
                className={`px-3 py-1.5 rounded transition-all ${
                  activeTab === 'topology'
                    ? 'bg-[#E30613] text-white font-bold'
                    : 'text-[#8B949E] hover:text-[#F0F6FC]'
                }`}
              >
                Topologia de Nós (C4)
              </button>
              <button
                onClick={() => setActiveTab('trace')}
                className={`px-3 py-1.5 rounded transition-all ${
                  activeTab === 'trace'
                    ? 'bg-[#E30613] text-white font-bold'
                    : 'text-[#8B949E] hover:text-[#F0F6FC]'
                }`}
              >
                E2E Packet Trace
              </button>
              <button
                onClick={() => setActiveTab('contracts')}
                className={`px-3 py-1.5 rounded transition-all ${
                  activeTab === 'contracts'
                    ? 'bg-[#E30613] text-white font-bold'
                    : 'text-[#8B949E] hover:text-[#F0F6FC]'
                }`}
              >
                Mocks & OpenAPI Specs
              </button>
              <button
                onClick={() => setActiveTab('network')}
                className={`px-3 py-1.5 rounded transition-all ${
                  activeTab === 'network'
                    ? 'bg-[#E30613] text-white font-bold'
                    : 'text-[#8B949E] hover:text-[#F0F6FC]'
                }`}
              >
                Port Bindings & Sockets
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Tab: Clean C4 Diagram */}
      {activeTab === 'topology' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Schematic SVG Topology Canvas (7 Cols) */}
          <div className="xl:col-span-7 bg-[#0C1017] border border-[#212A38] rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#1E2530] pb-3 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-[#8B949E]">ARQUITETURA DE REDE:</span>
                <span className="text-[#F0F6FC] font-bold">Fluxo Direcional Top-Down (Sem Sobreposição)</span>
              </div>
              <span className="text-[#8B949E] text-[11px]">Clique em qualquer nó para abrir telemetria</span>
            </div>

            {/* SVG Engineering Diagram: Refactored with 880x560 viewport and ZERO overlaps */}
            <div className="relative overflow-x-auto">
              <svg
                viewBox="0 0 860 550"
                className="w-full h-auto min-w-[780px] select-none"
                style={{ background: 'radial-gradient(#1A2230 1px, transparent 1px)', backgroundSize: '18px 18px' }}
              >
                <defs>
                  <marker id="arrow-blue" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1 L 8 5 L 0 9 z" fill="#58A6FF" />
                  </marker>
                  <marker id="arrow-red" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1 L 8 5 L 0 9 z" fill="#E30613" />
                  </marker>
                  <marker id="arrow-green" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1 L 8 5 L 0 9 z" fill="#3FB950" />
                  </marker>
                  <marker id="arrow-purple" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1 L 8 5 L 0 9 z" fill="#A371F7" />
                  </marker>
                  <marker id="arrow-yellow" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1 L 8 5 L 0 9 z" fill="#F1E05A" />
                  </marker>
                </defs>

                {/* ZONE A: Ingress & Edge */}
                <rect x="20" y="15" width="820" height="90" rx="6" fill="#111622" fillOpacity="0.5" stroke="#2A3444" strokeDasharray="4 3" />
                <text x="35" y="32" fill="#8B949E" fontSize="10" fontWeight="bold" letterSpacing="1">ZONE A · INGRESS & EDGE (REVERSE PROXY & AUTHENTICATION)</text>

                {/* ZONE B: Runtime Core */}
                <rect x="20" y="130" width="820" height="185" rx="6" fill="#111622" fillOpacity="0.5" stroke="#2A3444" strokeDasharray="4 3" />
                <text x="35" y="147" fill="#8B949E" fontSize="10" fontWeight="bold" letterSpacing="1">ZONE B · ASYNCHRONOUS COGNITIVE RUNTIME (FASTAPI ENGINE + SLM INFERENCE)</text>

                {/* ZONE C: Storage & Shadow Mocks */}
                <rect x="20" y="340" width="820" height="195" rx="6" fill="#111622" fillOpacity="0.5" stroke="#2A3444" strokeDasharray="4 3" />
                <text x="35" y="357" fill="#8B949E" fontSize="10" fontWeight="bold" letterSpacing="1">ZONE C · PERSISTENCE SYNAPSE, ANALYTICS & SHADOW LAYER MOCK SERVERS</text>

                {/* ================= DATA BUSES (WIRES) ================= */}

                {/* Wire 1: Client Ingress -> API Gateway (Horizontal) */}
                <path d="M 210 65 L 340 65" stroke="#58A6FF" strokeWidth="2" fill="none" markerEnd="url(#arrow-blue)" />
                <rect x="225" y="52" width="100" height="16" rx="3" fill="#0C1017" stroke="#2A3444" />
                <text x="232" y="64" fill="#58A6FF" fontSize="9" fontWeight="bold">HTTPS / TLS 1.3</text>

                {/* Wire 2: API Gateway -> Backend Core (Clean Top-Down Vertical) */}
                <path d="M 450 92 L 450 165" stroke="#58A6FF" strokeWidth="2.5" fill="none" markerEnd="url(#arrow-blue)" />
                <rect x="460" y="118" width="130" height="18" rx="3" fill="#0C1017" stroke="#2A3444" />
                <text x="466" y="131" fill="#79C0FF" fontSize="9" fontWeight="bold">REST :8000 [JWT Proxy]</text>

                {/* Wire 3: Backend Core -> Intent Engine (Horizontal Left) */}
                <path d="M 330 215 L 235 215" stroke="#E30613" strokeWidth="2" fill="none" markerEnd="url(#arrow-red)" />
                <rect x="245" y="204" width="80" height="16" rx="3" fill="#0C1017" stroke="#2A3444" />
                <text x="250" y="216" fill="#E30613" fontSize="9" fontWeight="bold">In-Process IPC</text>

                {/* Wire 4: Backend Core -> LM Studio (Horizontal Right) */}
                <path d="M 570 215 L 635 215" stroke="#3FB950" strokeWidth="2" fill="none" markerEnd="url(#arrow-green)" />
                <rect x="575" y="204" width="55" height="16" rx="3" fill="#0C1017" stroke="#2A3444" />
                <text x="580" y="216" fill="#3FB950" fontSize="9" fontWeight="bold">:1234 REST</text>

                {/* Wire 5: Backend -> Redis (Down to Left Store) */}
                <path d="M 370 260 L 370 320 L 130 320 L 130 405" stroke="#E30613" strokeWidth="2" fill="none" markerEnd="url(#arrow-red)" />
                <rect x="150" y="312" width="95" height="16" rx="3" fill="#0C1017" stroke="#2A3444" />
                <text x="156" y="324" fill="#E30613" fontSize="9" fontWeight="bold">RESP3 :6379 (LRU)</text>

                {/* Wire 6: Backend -> Postgres (Direct Down to Center Database) */}
                <path d="M 430 260 L 430 370 L 335 370 L 335 405" stroke="#58A6FF" strokeWidth="2" fill="none" markerEnd="url(#arrow-blue)" />
                <rect x="345" y="362" width="95" height="16" rx="3" fill="#0C1017" stroke="#2A3444" />
                <text x="352" y="374" fill="#58A6FF" fontSize="9" fontWeight="bold">AsyncPG :5432</text>

                {/* Wire 7: Backend -> DuckDB (Down to Vector Engine) */}
                <path d="M 480 260 L 480 370 L 535 370 L 535 405" stroke="#F1E05A" strokeWidth="2" fill="none" markerEnd="url(#arrow-yellow)" />
                <rect x="490" y="362" width="75" height="16" rx="3" fill="#0C1017" stroke="#2A3444" />
                <text x="496" y="374" fill="#F1E05A" fontSize="9" fontWeight="bold">Arrow C-API</text>

                {/* Wire 8: Backend -> Shadow Layer Mocks (Clean Right Pathway, NEVER crosses LM Studio!) */}
                <path d="M 530 260 L 530 320 L 735 320 L 735 405" stroke="#A371F7" strokeWidth="2" strokeDasharray="4 3" fill="none" markerEnd="url(#arrow-purple)" />
                <rect x="580" y="312" width="135" height="16" rx="3" fill="#0C1017" stroke="#2A3444" />
                <text x="586" y="324" fill="#A371F7" fontSize="9" fontWeight="bold">Prism Mocks :4010/:4011</text>

                {/* ================= NODES ================= */}

                {/* NODE 1: Client Ingress */}
                <g onClick={() => setSelectedNodeId('client-ingress')} className="cursor-pointer">
                  <rect
                    x="40"
                    y="42"
                    width="170"
                    height="50"
                    rx="4"
                    fill={selectedNodeId === 'client-ingress' ? '#1A2333' : '#111622'}
                    stroke={selectedNodeId === 'client-ingress' ? '#58A6FF' : '#2A3444'}
                    strokeWidth={selectedNodeId === 'client-ingress' ? '2' : '1'}
                  />
                  <text x="52" y="58" fill="#8B949E" fontSize="8" fontWeight="bold">[Edge Gateway]</text>
                  <text x="52" y="73" fill="#F0F6FC" fontSize="11" fontWeight="bold">Client Ingress Gate</text>
                  <text x="52" y="86" fill="#79C0FF" fontSize="9">Meta WA / Web :443</text>
                </g>

                {/* NODE 2: API Gateway */}
                <g onClick={() => setSelectedNodeId('api-gateway')} className="cursor-pointer">
                  <rect
                    x="340"
                    y="40"
                    width="220"
                    height="52"
                    rx="4"
                    fill={selectedNodeId === 'api-gateway' ? '#1A2333' : '#111622'}
                    stroke={selectedNodeId === 'api-gateway' ? '#58A6FF' : '#2A3444'}
                    strokeWidth={selectedNodeId === 'api-gateway' ? '2' : '1'}
                  />
                  <text x="352" y="56" fill="#8B949E" fontSize="8" fontWeight="bold">[Container: Node.js 20 / Express]</text>
                  <text x="352" y="72" fill="#F0F6FC" fontSize="12" fontWeight="bold">api-gateway</text>
                  <text x="352" y="85" fill="#58A6FF" fontSize="9">Port :5000 · JWT & Normalizer</text>
                </g>

                {/* NODE 3: ONECLARO Backend (FastAPI Core) */}
                <g onClick={() => setSelectedNodeId('oneclaro-backend')} className="cursor-pointer">
                  <rect
                    x="330"
                    y="165"
                    width="240"
                    height="95"
                    rx="4"
                    fill={selectedNodeId === 'oneclaro-backend' ? '#271216' : '#111622'}
                    stroke={selectedNodeId === 'oneclaro-backend' ? '#E30613' : '#3D1E22'}
                    strokeWidth="2"
                  />
                  <text x="345" y="186" fill="#E30613" fontSize="9" fontWeight="bold">[Container: Python 3.13 / FastAPI]</text>
                  <text x="345" y="206" fill="#F0F6FC" fontSize="14" fontWeight="bold">oneclaro-backend</text>
                  <text x="345" y="224" fill="#79C0FF" fontSize="10">PCEU Core Orchestrator API</text>
                  <text x="345" y="242" fill="#8B949E" fontSize="9">Port :8000 (AsyncIO / uvloop worker)</text>
                </g>

                {/* NODE 4: Intent Engine (In-process component) */}
                <g onClick={() => setSelectedNodeId('intent-engine')} className="cursor-pointer">
                  <rect
                    x="40"
                    y="180"
                    width="195"
                    height="70"
                    rx="4"
                    fill={selectedNodeId === 'intent-engine' ? '#1F1826' : '#111622'}
                    stroke={selectedNodeId === 'intent-engine' ? '#E30613' : '#2A3444'}
                    strokeDasharray="3 2"
                    strokeWidth={selectedNodeId === 'intent-engine' ? '2' : '1'}
                  />
                  <text x="52" y="198" fill="#8B949E" fontSize="8" fontWeight="bold">[Component: In-Process Module]</text>
                  <text x="52" y="215" fill="#F0F6FC" fontSize="11" fontWeight="bold">Intent Engine + Fact Graph</text>
                  <text x="52" y="230" fill="#E30613" fontSize="9">Zero-Repetition Hasher</text>
                  <text x="52" y="242" fill="#8B949E" fontSize="8">Shared Memory / C-API</text>
                </g>

                {/* NODE 5: LM Studio (Inference Daemon) */}
                <g onClick={() => setSelectedNodeId('lm-studio')} className="cursor-pointer">
                  <rect
                    x="635"
                    y="180"
                    width="195"
                    height="70"
                    rx="4"
                    fill={selectedNodeId === 'lm-studio' ? '#112217' : '#111622'}
                    stroke={selectedNodeId === 'lm-studio' ? '#3FB950' : '#2A3444'}
                    strokeWidth={selectedNodeId === 'lm-studio' ? '2' : '1'}
                  />
                  <text x="647" y="198" fill="#8B949E" fontSize="8" fontWeight="bold">[External: vLLM / llama.cpp]</text>
                  <text x="647" y="215" fill="#F0F6FC" fontSize="11" fontWeight="bold">LM Studio / Qwen 2.5</text>
                  <text x="647" y="230" fill="#3FB950" fontSize="9">Port :1234 (Local SLM)</text>
                  <text x="647" y="242" fill="#8B949E" fontSize="8">Socket: host.docker.internal</text>
                </g>

                {/* NODE 6: Redis Stack (Database cylinder style) */}
                <g onClick={() => setSelectedNodeId('redis-stack')} className="cursor-pointer">
                  <rect
                    x="40"
                    y="405"
                    width="180"
                    height="78"
                    rx="4"
                    fill={selectedNodeId === 'redis-stack' ? '#271216' : '#111622'}
                    stroke={selectedNodeId === 'redis-stack' ? '#E30613' : '#2A3444'}
                    strokeWidth={selectedNodeId === 'redis-stack' ? '2' : '1'}
                  />
                  <text x="52" y="423" fill="#8B949E" fontSize="8" fontWeight="bold">[In-Memory: Redis Stack 7.2]</text>
                  <text x="52" y="440" fill="#F0F6FC" fontSize="11" fontWeight="bold">oneclaro-redis</text>
                  <text x="52" y="455" fill="#E30613" fontSize="9">Port :6379 / :8001 UI</text>
                  <text x="52" y="469" fill="#8B949E" fontSize="8">Session Handoff Tokens (LRU)</text>
                </g>

                {/* NODE 7: Postgres TimescaleDB */}
                <g onClick={() => setSelectedNodeId('postgres-db')} className="cursor-pointer">
                  <rect
                    x="245"
                    y="405"
                    width="180"
                    height="78"
                    rx="4"
                    fill={selectedNodeId === 'postgres-db' ? '#1A2333' : '#111622'}
                    stroke={selectedNodeId === 'postgres-db' ? '#58A6FF' : '#2A3444'}
                    strokeWidth={selectedNodeId === 'postgres-db' ? '2' : '1'}
                  />
                  <text x="257" y="423" fill="#8B949E" fontSize="8" fontWeight="bold">[Database: TimescaleDB PG16]</text>
                  <text x="257" y="440" fill="#F0F6FC" fontSize="11" fontWeight="bold">oneclaro-postgres</text>
                  <text x="257" y="455" fill="#58A6FF" fontSize="9">Port :5432 (AsyncPG)</text>
                  <text x="257" y="469" fill="#8B949E" fontSize="8">Alembic 0001-0004 Ledger</text>
                </g>

                {/* NODE 8: DuckDB Analytics */}
                <g onClick={() => setSelectedNodeId('duckdb-analytics')} className="cursor-pointer">
                  <rect
                    x="450"
                    y="405"
                    width="170"
                    height="78"
                    rx="4"
                    fill={selectedNodeId === 'duckdb-analytics' ? '#252115' : '#111622'}
                    stroke={selectedNodeId === 'duckdb-analytics' ? '#F1E05A' : '#2A3444'}
                    strokeWidth={selectedNodeId === 'duckdb-analytics' ? '2' : '1'}
                  />
                  <text x="462" y="423" fill="#8B949E" fontSize="8" fontWeight="bold">[Component: Columnar OLAP]</text>
                  <text x="462" y="440" fill="#F0F6FC" fontSize="11" fontWeight="bold">DuckDB Engine</text>
                  <text x="462" y="455" fill="#F1E05A" fontSize="9">Arrow Vectorized C++</text>
                  <text x="462" y="469" fill="#8B949E" fontSize="8">In-Memory KPI Aggregator</text>
                </g>

                {/* NODE 9: Shadow Layer Mocks (Prism :4010 & :4011) */}
                <g onClick={() => setSelectedNodeId('mock-support-api')} className="cursor-pointer">
                  <rect
                    x="645"
                    y="405"
                    width="185"
                    height="78"
                    rx="4"
                    fill={selectedNodeId === 'mock-support-api' || selectedNodeId === 'mock-identity-api' ? '#1E1929' : '#111622'}
                    stroke={selectedNodeId === 'mock-support-api' || selectedNodeId === 'mock-identity-api' ? '#A371F7' : '#2A3444'}
                    strokeWidth="1.5"
                  />
                  <text x="657" y="423" fill="#8B949E" fontSize="8" fontWeight="bold">[Mock Servers: Stoplight Prism v5]</text>
                  <text x="657" y="440" fill="#F0F6FC" fontSize="11" fontWeight="bold">Shadow Layer Mocks</text>
                  <text x="657" y="455" fill="#A371F7" fontSize="9">:4010 (Support) · :4011 (Identity)</text>
                  <text x="657" y="469" fill="#8B949E" fontSize="8">OpenAPI 3.1 Contracts Spec</text>
                </g>

                {/* SVG Footer Bar */}
                <g transform="translate(30, 518)">
                  <circle cx="0" cy="5" r="4" fill="#58A6FF" />
                  <text x="10" y="9" fill="#8B949E" fontSize="9">REST / HTTP/2 Edge</text>

                  <circle cx="150" cy="5" r="4" fill="#E30613" />
                  <text x="160" y="9" fill="#8B949E" fontSize="9">Fast-Path Core & Redis</text>

                  <circle cx="310" cy="5" r="4" fill="#3FB950" />
                  <text x="320" y="9" fill="#8B949E" fontSize="9">Inference Local Socket</text>

                  <circle cx="470" cy="5" r="4" fill="#F1E05A" />
                  <text x="480" y="9" fill="#8B949E" fontSize="9">Vectorized Arrow Bus</text>

                  <circle cx="630" cy="5" r="4" fill="#A371F7" />
                  <text x="640" y="9" fill="#8B949E" fontSize="9">Prism OpenAPI Mocks (:4010/:4011)</text>
                </g>
              </svg>
            </div>
          </div>

          {/* Detailed Node Inspector (5 Cols) */}
          <div className="xl:col-span-5 bg-[#0C1017] border border-[#212A38] rounded-lg p-5 space-y-5">
            <div className="flex items-start justify-between border-b border-[#1E2530] pb-3">
              <div>
                <span className="text-[9px] font-bold text-[#8B949E] tracking-wider uppercase block">{activeNode.c4Type}</span>
                <h3 className="text-lg font-bold text-[#F0F6FC]">{activeNode.label}</h3>
                <span className="text-xs text-[#58A6FF]">{activeNode.sublabel}</span>
              </div>
              <span className="px-2 py-0.5 rounded text-[10px] bg-[#111620] text-[#3FB950] border border-[#2A3444] font-mono">
                HEALTHY
              </span>
            </div>

            {/* Docker Runtime Profile */}
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between py-1 border-b border-[#1E2530]">
                <span className="text-[#8B949E]">Compose Service:</span>
                <span className="text-[#F0F6FC] font-mono font-bold">{activeNode.dockerService}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#1E2530]">
                <span className="text-[#8B949E]">Base Image:</span>
                <span className="text-[#F0F6FC] font-mono">{activeNode.image}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#1E2530]">
                <span className="text-[#8B949E]">Exposed Ports:</span>
                <span className="text-[#58A6FF] font-mono font-bold">{activeNode.ports.join(', ')}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#1E2530]">
                <span className="text-[#8B949E]">Protocol & Wire:</span>
                <span className="text-[#F0F6FC] font-mono">{activeNode.protocol}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#1E2530]">
                <span className="text-[#8B949E]">Concurrency:</span>
                <span className="text-[#F0F6FC]">{activeNode.concurrencyModel}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#1E2530]">
                <span className="text-[#8B949E]">Memory Ceiling:</span>
                <span className="text-[#3FB950] font-mono">{activeNode.memoryLimit}</span>
              </div>
            </div>

            {/* Environment Variables */}
            <div className="space-y-1.5">
              <span className="text-[10px] font-bold text-[#8B949E] uppercase tracking-wider block">
                Docker Environment Bindings
              </span>
              <div className="bg-[#111620] border border-[#212A38] rounded p-2.5 space-y-1 text-[11px] font-mono overflow-x-auto max-h-36 scrollbar-thin">
                {Object.entries(activeNode.envVars).map(([k, v]) => (
                  <div key={k} className="text-[#C9D1D9]">
                    <span className="text-[#79C0FF]">{k}</span>=<span className="text-[#A5D6FF]">{v}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Endpoints & Methods */}
            <div className="space-y-1.5">
              <span className="text-[10px] font-bold text-[#8B949E] uppercase tracking-wider block">
                Exposed Endpoints / Internal Handlers
              </span>
              <div className="bg-[#111620] border border-[#212A38] rounded p-2.5 space-y-1 text-[11px] font-mono max-h-36 overflow-y-auto scrollbar-thin">
                {activeNode.routesOrEndpoints.map((r, idx) => (
                  <div key={idx} className="text-[#7EE787]">
                    $ {r}
                  </div>
                ))}
              </div>
            </div>

            {/* Contracts & Schemas */}
            <div className="space-y-1.5">
              <span className="text-[10px] font-bold text-[#8B949E] uppercase tracking-wider block">
                Data Contracts & Schemas
              </span>
              <div className="bg-[#111620] border border-[#212A38] rounded p-2.5 space-y-1 text-[11px] font-mono text-[#D2A8FF]">
                {activeNode.dataContracts.map((c, idx) => (
                  <div key={idx}>• {c}</div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Trace Tab: End-to-End Packet Trace */}
      {activeTab === 'trace' && (
        <div className="bg-[#0C1017] border border-[#212A38] rounded-lg p-5 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#1E2530] pb-4">
            <div>
              <span className="text-[10px] text-[#8B949E] uppercase tracking-wider font-bold">TRANSACTION SEQUENCE LOG</span>
              <h2 className="text-base font-bold text-[#F0F6FC]">
                Trace #TRC-894102-LIVE · Inbound Webhook to Omnichannel JIT Response
              </h2>
            </div>
            <div className="text-xs text-[#8B949E]">
              Total Transit Time: <span className="text-[#3FB950] font-bold">378.10 ms</span> · Status: <span className="text-[#3FB950] font-bold">200 OK</span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Steps Timeline (6 Cols) */}
            <div className="lg:col-span-6 space-y-2">
              {traceSteps.map((step) => {
                const isSelected = selectedTraceStep === step.seq
                return (
                  <div
                    key={step.seq}
                    onClick={() => setSelectedTraceStep(step.seq)}
                    className={`p-3 rounded border text-xs cursor-pointer transition-all ${
                      isSelected
                        ? 'border-[#E30613] bg-[#111622] ring-1 ring-[#E30613]'
                        : 'border-[#212A38] bg-[#0C1017] hover:border-[#8B949E]'
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono mb-1">
                      <span className="text-[#58A6FF] font-bold">Step {step.seq} · {step.timestamp}</span>
                      <span className="text-[10px] text-[#8B949E]">{step.source} ➔ {step.target}</span>
                    </div>
                    <div className="font-mono text-[#F0F6FC] font-semibold">{step.protocol}</div>
                    <p className="text-[#8B949E] text-[11px] font-sans mt-1">{step.action}</p>
                  </div>
                )
              })}
            </div>

            {/* Packet Inspector (6 Cols) */}
            <div className="lg:col-span-6 bg-[#111620] border border-[#212A38] rounded-lg p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-[#212A38] pb-3 text-xs">
                <span className="text-[#8B949E] font-bold">PACKET PAYLOAD DISSECTOR</span>
                <span className="text-[#79C0FF] font-mono">Frame #{selectedTraceStep}</span>
              </div>

              <div className="space-y-1.5 text-xs font-mono">
                <div className="flex justify-between py-1 border-b border-[#1E2530]">
                  <span className="text-[#8B949E]">Sender (Src):</span>
                  <span className="text-[#F0F6FC]">{traceSteps[selectedTraceStep].source}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#1E2530]">
                  <span className="text-[#8B949E]">Receiver (Dst):</span>
                  <span className="text-[#F0F6FC]">{traceSteps[selectedTraceStep].target}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#1E2530]">
                  <span className="text-[#8B949E]">Protocol & URI:</span>
                  <span className="text-[#7EE787]">{traceSteps[selectedTraceStep].protocol}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#1E2530]">
                  <span className="text-[#8B949E]">Timestamp Offset:</span>
                  <span className="text-[#58A6FF]">{traceSteps[selectedTraceStep].timestamp}</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-[10px] font-bold text-[#8B949E] uppercase tracking-wider block">
                  Raw Body Dump (JSON / IPC buffer)
                </span>
                <pre className="bg-[#0C1017] border border-[#212A38] p-3 rounded text-[11px] font-mono text-[#F0F6FC] overflow-x-auto whitespace-pre-wrap leading-relaxed">
                  {traceSteps[selectedTraceStep].payload}
                </pre>
              </div>

              <div className="text-[11px] text-[#8B949E] font-sans border-t border-[#212A38] pt-3">
                <strong>Análise Técnica do Gateway:</strong> A cadeia acima demonstra o desacoplamento de canais via hash de idempotência no Redis e persistência com garantia ACID no PostgreSQL. O tempo total decorrido manteve-se 40% abaixo do limite P95 estipulado no SLO (600ms).
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Contracts Tab: Mocks & OpenAPI Specs */}
      {activeTab === 'contracts' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Spec 1: Shadow Layer OpenAPI (Port 4010) */}
          <div className="bg-[#0C1017] border border-[#212A38] rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[#1E2530] pb-2 text-xs">
              <div>
                <span className="font-bold text-[#A371F7] block">mock-support-api</span>
                <span className="text-[10px] text-[#8B949E]">/specs/shadow-layer-openapi.yml (:4010)</span>
              </div>
              <span className="text-[9px] bg-[#111620] text-[#A371F7] border border-[#2A3444] px-1.5 py-0.5 rounded">Prism v5</span>
            </div>
            <pre className="bg-[#111620] p-3 rounded text-[11px] font-mono text-[#C9D1D9] overflow-x-auto max-h-96 scrollbar-thin">
{`openapi: "3.1.0"
info:
  title: "ONECLARO Shadow Layer"
  version: "0.1.0"
servers:
  - url: "http://localhost:4010"
paths:
  /health:
    get:
      summary: "Liveness probe"
      responses:
        '200':
          content:
            application/json:
              schema: { status: "online" }
  /ingest:
    post:
      summary: "Cross-channel context ingestion"
      requestBody:
        content:
          application/json:
            schema:
              properties:
                user_id: { type: string, format: uuid }
                channel: { enum: ["whatsapp", "app", "web"] }
                event: { type: string }
  /chat/message:
    post:
      summary: "Validated message endpoint"`}
            </pre>
          </div>

          {/* Spec 2: Identity API OpenAPI (Port 4011) */}
          <div className="bg-[#0C1017] border border-[#212A38] rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[#1E2530] pb-2 text-xs">
              <div>
                <span className="font-bold text-[#A371F7] block">mock-identity-api</span>
                <span className="text-[10px] text-[#8B949E]">/specs/identity-api-openapi.yml (:4011)</span>
              </div>
              <span className="text-[9px] bg-[#111620] text-[#A371F7] border border-[#2A3444] px-1.5 py-0.5 rounded">Prism v5</span>
            </div>
            <pre className="bg-[#111620] p-3 rounded text-[11px] font-mono text-[#C9D1D9] overflow-x-auto max-h-96 scrollbar-thin">
{`openapi: "3.1.0"
info:
  title: "PCEU Identity API (Mock)"
  version: "0.1.0"
servers:
  - url: "http://localhost:4011"
paths:
  /health:
    get:
      summary: "Liveness probe"
      responses:
        '200':
          content:
            application/json:
              schema:
                properties:
                  status: { enum: ["online"] }
                  service: { enum: ["mock-identity-api"] }
  /auth/token:
    post:
      summary: "Issue stateless JWT"
      requestBody:
        content:
          application/json:
            schema:
              properties:
                client_id: { type: string }
                client_secret: { type: string }
                grant_type: { enum: ["client_credentials", "password"] }`}
            </pre>
          </div>

          {/* Schema 3: PostgreSQL DDL & Redis Topologies */}
          <div className="bg-[#0C1017] border border-[#212A38] rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[#1E2530] pb-2 text-xs">
              <div>
                <span className="font-bold text-[#58A6FF] block">oneclaro-postgres & Redis</span>
                <span className="text-[10px] text-[#8B949E]">Alembic 0004 & RESP3 Key Schema</span>
              </div>
              <span className="text-[9px] bg-[#111620] text-[#58A6FF] border border-[#2A3444] px-1.5 py-0.5 rounded">TimescaleDB</span>
            </div>
            <pre className="bg-[#111620] p-3 rounded text-[11px] font-mono text-[#C9D1D9] overflow-x-auto max-h-96 scrollbar-thin">
{`-- Alembic 0004: Cross-Channel Retention
CREATE TABLE session_ledger (
  id BIGSERIAL PRIMARY KEY,
  session_id VARCHAR(128) NOT NULL,
  channel VARCHAR(32) NOT NULL,
  intent_used VARCHAR(64),
  context_snapshot JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Redis Handoff & State Keyspace:
# Handoff Token (24h TTL):
handoff:tok_{uuid} -> JSON blob

# Active Context (Hash):
session:{session_id}:context -> {
  plan: "Claro Fibra 1GB",
  tenure: "38 meses",
  facts_hash: "SHA256"
}`}
            </pre>
          </div>
        </div>
      )}

      {/* Network Tab: Port Bindings & Docker Compose Mesh */}
      {activeTab === 'network' && (
        <div className="bg-[#0C1017] border border-[#212A38] rounded-lg p-5 space-y-5">
          <div className="border-b border-[#1E2530] pb-3">
            <span className="text-[10px] text-[#8B949E] uppercase tracking-wider font-bold">PORT ASSIGNMENT & SOCKET MATRIX</span>
            <h2 className="text-base font-bold text-[#F0F6FC]">
              Docker Network: pceu-mesh (Bridge Driver, MTU 1500)
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono border-collapse">
              <thead>
                <tr className="border-b border-[#2A3444] text-[#8B949E]">
                  <th className="py-2.5 px-3">Service Name</th>
                  <th className="py-2.5 px-3">Host Port</th>
                  <th className="py-2.5 px-3">Container Port</th>
                  <th className="py-2.5 px-3">Protocol</th>
                  <th className="py-2.5 px-3">Transport</th>
                  <th className="py-2.5 px-3">Upstream Target / Spec</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2530]">
                <tr className="hover:bg-[#111620]">
                  <td className="py-2.5 px-3 font-bold text-[#F0F6FC]">api-gateway</td>
                  <td className="py-2.5 px-3 text-[#58A6FF]">5000</td>
                  <td className="py-2.5 px-3">5000</td>
                  <td className="py-2.5 px-3 text-[#7EE787]">HTTP/1.1</td>
                  <td className="py-2.5 px-3">TCP</td>
                  <td className="py-2.5 px-3 text-[#8B949E]">oneclaro-backend:8000</td>
                </tr>
                <tr className="hover:bg-[#111620]">
                  <td className="py-2.5 px-3 font-bold text-[#E30613]">oneclaro-backend</td>
                  <td className="py-2.5 px-3 text-[#58A6FF]">8000</td>
                  <td className="py-2.5 px-3">8000</td>
                  <td className="py-2.5 px-3 text-[#7EE787]">ASGI / HTTP/2</td>
                  <td className="py-2.5 px-3">TCP</td>
                  <td className="py-2.5 px-3 text-[#8B949E]">db:5432, redis:6379, lm:1234</td>
                </tr>
                <tr className="hover:bg-[#111620]">
                  <td className="py-2.5 px-3 font-bold text-[#F0F6FC]">oneclaro-postgres</td>
                  <td className="py-2.5 px-3 text-[#58A6FF]">5432</td>
                  <td className="py-2.5 px-3">5432</td>
                  <td className="py-2.5 px-3 text-[#7EE787]">PostgreSQL 3.0</td>
                  <td className="py-2.5 px-3">TCP</td>
                  <td className="py-2.5 px-3 text-[#8B949E]">Volume: postgres_data</td>
                </tr>
                <tr className="hover:bg-[#111620]">
                  <td className="py-2.5 px-3 font-bold text-[#F0F6FC]">oneclaro-redis</td>
                  <td className="py-2.5 px-3 text-[#58A6FF]">6379 / 8001</td>
                  <td className="py-2.5 px-3">6379 / 8001</td>
                  <td className="py-2.5 px-3 text-[#7EE787]">RESP3 / HTTP</td>
                  <td className="py-2.5 px-3">TCP</td>
                  <td className="py-2.5 px-3 text-[#8B949E]">Volume: redis_data (LRU)</td>
                </tr>
                <tr className="hover:bg-[#111620]">
                  <td className="py-2.5 px-3 font-bold text-[#A371F7]">mock-support-api</td>
                  <td className="py-2.5 px-3 text-[#58A6FF]">4010</td>
                  <td className="py-2.5 px-3">4010</td>
                  <td className="py-2.5 px-3 text-[#7EE787]">HTTP/1.1</td>
                  <td className="py-2.5 px-3">TCP</td>
                  <td className="py-2.5 px-3 text-[#8B949E]">/specs/shadow-layer-openapi.yml</td>
                </tr>
                <tr className="hover:bg-[#111620]">
                  <td className="py-2.5 px-3 font-bold text-[#A371F7]">mock-identity-api</td>
                  <td className="py-2.5 px-3 text-[#58A6FF]">4011</td>
                  <td className="py-2.5 px-3">4011</td>
                  <td className="py-2.5 px-3 text-[#7EE787]">HTTP/1.1</td>
                  <td className="py-2.5 px-3">TCP</td>
                  <td className="py-2.5 px-3 text-[#8B949E]">/specs/identity-api-openapi.yml</td>
                </tr>
                <tr className="hover:bg-[#111620]">
                  <td className="py-2.5 px-3 font-bold text-[#3FB950]">host.docker.internal</td>
                  <td className="py-2.5 px-3 text-[#58A6FF]">1234</td>
                  <td className="py-2.5 px-3">1234</td>
                  <td className="py-2.5 px-3 text-[#7EE787]">OpenAI REST</td>
                  <td className="py-2.5 px-3">TCP Socket</td>
                  <td className="py-2.5 px-3 text-[#8B949E]">LM Studio / Qwen 2.5 Daemon</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
