import { useState } from 'react'

interface NodeDetail {
  id: string
  label: string
  sublabel: string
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
    sublabel: 'Meta Webhook & Web SPA',
    category: 'ingress',
    dockerService: 'external-ingress',
    image: 'nginx:1.25-alpine (Edge Ingress)',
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
    label: 'Express API Gateway',
    sublabel: 'Reverse Proxy & PRISM Normalizer',
    category: 'edge',
    dockerService: 'api-gateway',
    image: 'node:20-alpine (custom build)',
    ports: ['5000:5000'],
    network: 'pceu-mesh',
    protocol: 'HTTP/1.1 REST, JWT HS256',
    concurrencyModel: 'Node.js Single Thread Libuv Event Loop',
    memoryLimit: '512 MB',
    envVars: {
      PORT: '5000',
      JWT_SECRET: '${JWT_SECRET:-pceu-jwt-secret-change-in-production}',
      JWT_EXPIRES_IN: '24h',
      FASTAPI_URL: 'http://oneclaro-backend:8000',
      DATABASE_URL: 'postgresql://oneclaro:***@db:5432/oneclaro',
      MOCK_SUPPORT_API_URL: 'http://mock-support-api:4010',
      MOCK_IDENTITY_API_URL: 'http://mock-identity-api:4011'
    },
    routesOrEndpoints: [
      'GET /health',
      'POST /api/v1/auth/login',
      'POST /api/v1/chat/message',
      'GET /api/v1/journey/session/:id',
      'POST /api/v1/admin/handoff/resolve',
      'GET /api/v1/analytics/kpis'
    ],
    dataContracts: [
      'Identity PRISM Schema (OpenAPI 3.0)',
      'Gateway Bearer Auth Header (Authorization: Bearer <jwt>)',
      'Context Normalization Envelope { session_id, payload, origin }'
    ]
  },
  'oneclaro-backend': {
    id: 'oneclaro-backend',
    label: 'ONECLARO Core API',
    sublabel: 'FastAPI Python 3.13 Engine',
    category: 'runtime',
    dockerService: 'oneclaro-backend',
    image: 'python:3.13-slim (uvicorn worker)',
    ports: ['8000:8000'],
    network: 'pceu-mesh',
    protocol: 'ASGI HTTP/2, AsyncPG Wire, RESP3',
    concurrencyModel: 'Asyncio Event Loop + uvloop (Coroutines)',
    memoryLimit: '1024 MB',
    envVars: {
      DATABASE_URL: 'postgresql+asyncpg://oneclaro:***@db:5432/oneclaro',
      REDIS_URL: 'redis://redis:6379/0',
      LM_STUDIO_URL: 'https://openrouter.ai/api or http://host.docker.internal:1234/v1',
      LM_STUDIO_MODEL: 'google/gemma-3-4b-it or qwen2.5-7b-instruct',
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
    label: 'Intent & Zero-Repetition Subsystem',
    sublabel: 'PCEU Intent Engine + Fact Hasher',
    category: 'runtime',
    dockerService: 'internal (oneclaro-backend)',
    image: 'in-process module (src.oneclaro.intent_engine)',
    ports: ['Internal IPC'],
    network: 'in-memory',
    protocol: 'Direct Python C-API Memory Call',
    concurrencyModel: 'Native synchronous / threadpool execution',
    memoryLimit: 'Embedded in Core',
    envVars: {
      INTENT_CONFIDENCE_THRESHOLD: '0.65',
      FACT_HASH_ALGORITHM: 'SHA-256 tripla (subject, predicate, object)',
      WINDOW_DEDUPLICATION_HOURS: '48'
    },
    routesOrEndpoints: [
      'IntentEngine.classify_intent(text: str) -> (intent: str, confidence: float)',
      'RepetitionEngine.extract_facts(history: list) -> Set[FactTuple]',
      'RepetitionEngine.filter_redundant_queries(prompt: str, known_facts: Set) -> str'
    ],
    dataContracts: [
      'PCEU_INTENTS: [plan_change, support_technical, billing_inquiry, retention_risk, general]',
      'FactTuple: (entity_id: str, field: str, value: str, verified_at: timestamp)'
    ]
  },
  'lm-studio': {
    id: 'lm-studio',
    label: 'Inference Engine (SLM / LLM)',
    sublabel: 'Qwen 2.5 7B / Gemma 3 Local Server',
    category: 'upstream',
    dockerService: 'lm-studio / host runner',
    image: 'llama.cpp runtime / vLLM server',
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
      'OpenAI ChatCompletionRequest { model, messages, temperature, max_tokens }',
      'OpenAI ChatCompletionResponse { id, choices: [{ message: { content, role } }] }'
    ]
  },
  'redis-stack': {
    id: 'redis-stack',
    label: 'Redis State Synapse',
    sublabel: 'In-Memory Context & Lock Manager',
    category: 'storage',
    dockerService: 'oneclaro-redis',
    image: 'redis/redis-stack:latest',
    ports: ['6379:6379', '8001:8001 (RedisInsight)'],
    network: 'pceu-mesh',
    protocol: 'RESP3 (Redis Serialization Protocol)',
    concurrencyModel: 'Single-threaded I/O Multiplexing (Reactor pattern)',
    memoryLimit: '512 MB (allkeys-lru eviction)',
    envVars: {
      REDIS_ARGS: '--maxmemory 512mb --maxmemory-policy allkeys-lru',
      DATA_VOLUME: '/data'
    },
    routesOrEndpoints: [
      'HGETALL session:<session_id>:context',
      'SETEX handoff:<token> 86400 <session_json>',
      'LPUSH session:<session_id>:events <event_blob>',
      'EXPIRE session:<session_id>:cache 3600'
    ],
    dataContracts: [
      'Key: session:{id}:context -> Hash { plan, tenure, facts, intent, stage }',
      'Key: handoff:tok_{hash} -> String JSON with full cross-channel snapshot',
      'Key: lock:{session_id} -> Redlock distributed mutex (TTL 5000ms)'
    ]
  },
  'postgres-db': {
    id: 'postgres-db',
    label: 'PostgreSQL 16 / TimescaleDB',
    sublabel: 'Persistent Ledger & Event Log',
    category: 'storage',
    dockerService: 'oneclaro-postgres',
    image: 'timescale/timescaledb:latest-pg16',
    ports: ['5432:5432'],
    network: 'pceu-mesh',
    protocol: 'PostgreSQL Wire Protocol 3.0',
    concurrencyModel: 'Process-per-connection with AsyncPG Pool (min: 5, max: 20)',
    memoryLimit: '1024 MB',
    envVars: {
      POSTGRES_USER: 'oneclaro',
      POSTGRES_PASSWORD: 'oneclaro_dev',
      POSTGRES_DB: 'oneclaro',
      TZ: 'America/Sao_Paulo',
      ALEMBIC_VERSION: '0004_cross_channel_retention_trigger'
    },
    routesOrEndpoints: [
      'SELECT * FROM customer_profiles WHERE cpf = $1',
      'INSERT INTO session_ledger (session_id, channel, payload, created_at) VALUES (...)',
      'UPDATE journey_state SET status = $1, updated_at = NOW() WHERE id = $2',
      'SELECT hypertable_summary FROM timescale_events'
    ],
    dataContracts: [
      'Table: customer_profiles (id UUID PK, cpf VARCHAR(14) UNIQUE, plan VARCHAR, created_at TIMESTAMPTZ)',
      'Table: session_ledger (id BIGSERIAL PK, session_id VARCHAR, event_type VARCHAR, data JSONB)',
      'Table: alembic_version (version_num VARCHAR(32) PRIMARY KEY)'
    ]
  },
  'duckdb-analytics': {
    id: 'duckdb-analytics',
    label: 'DuckDB OLAP Analytics',
    sublabel: 'Columnar Vectorized Engine',
    category: 'storage',
    dockerService: 'in-process (FastAPI state)',
    image: 'duckdb C++ lib binding via python duckdb>=1.0.0',
    ports: ['In-Process Memory Pointer'],
    network: 'host memory bus',
    protocol: 'Apache Arrow IPC / Direct C Data Interface',
    concurrencyModel: 'Multi-threaded vectorized chunk scanner',
    memoryLimit: '256 MB RAM',
    envVars: {
      DUCKDB_MEMORY_LIMIT: '256MB',
      DUCKDB_THREADS: '4'
    },
    routesOrEndpoints: [
      'AnalyticsEngine.initialize() -> Attach Postgres connection',
      'AnalyticsEngine.compute_fcr(window_days: int = 7) -> float',
      'AnalyticsEngine.compute_ces(sample_size: int = 500) -> float',
      'AnalyticsEngine.get_kpi_matrix() -> KPIMetricsResponse'
    ],
    dataContracts: [
      'Arrow Table: session_aggregates (session_id STRING, duration_sec INT, channel_hops INT, resolved_first BOOL)',
      'Output Struct: { fcr: float, ces: float, tmo_sec: float, timestamp: str }'
    ]
  },
  'prism-support': {
    id: 'prism-support',
    label: 'Stoplight Prism (Support & Telemetry)',
    sublabel: 'Shadow Layer Mock Server',
    category: 'upstream',
    dockerService: 'pceu-mock-support',
    image: 'stoplight/prism:5',
    ports: ['4010:4010'],
    network: 'pceu-mesh',
    protocol: 'HTTP/1.1 REST (Contract Mock)',
    concurrencyModel: 'Node.js event loop',
    memoryLimit: '256 MB',
    envVars: {
      PORT: '4010',
      SPEC_FILE: '/specs/shadow-layer-openapi.yml',
      OPTIONS: '--host 0.0.0.0 --errors --no-multiprocess'
    },
    routesOrEndpoints: [
      'GET /api/v1/network/gpon/diagnostico-ont?mac={mac}',
      'GET /api/v1/billing/faturas?contrato={id}',
      'GET /health'
    ],
    dataContracts: [
      'Spec: /specs/shadow-layer-openapi.yml',
      'DiagnosticONT { mac: string, attenuation_dbm: float, saturated_upload: bool }'
    ]
  },
  'prism-identity': {
    id: 'prism-identity',
    label: 'Stoplight Prism (Identity & CRM)',
    sublabel: 'Shadow Layer Mock Server',
    category: 'upstream',
    dockerService: 'pceu-mock-identity',
    image: 'stoplight/prism:5',
    ports: ['4011:4011'],
    network: 'pceu-mesh',
    protocol: 'HTTP/1.1 REST (Contract Mock)',
    concurrencyModel: 'Node.js event loop',
    memoryLimit: '256 MB',
    envVars: {
      PORT: '4011',
      SPEC_FILE: '/specs/identity-api-openapi.yml',
      OPTIONS: '--host 0.0.0.0 --errors --no-multiprocess'
    },
    routesOrEndpoints: [
      'GET /api/v2/crm/assinante?cpf={cpf}',
      'GET /api/v3/offers/recomendacao?contrato={id}',
      'GET /health'
    ],
    dataContracts: [
      'Spec: /specs/identity-api-openapi.yml',
      'SubscriberRecord { cpf: string, contrato_id: string, plano_ativo: string, fidelidade_meses: int }'
    ]
  }
}

type TabType = 'topology' | 'trace' | 'contracts' | 'network'

export default function ArchitectureView() {
  const [selectedNodeId, setSelectedNodeId] = useState<string>('oneclaro-backend')
  const [activeTab, setActiveTab] = useState<TabType>('topology')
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
      target: 'prism-support',
      protocol: 'REST GET /api/v1/network/gpon/diagnostico-ont',
      payload: '{"mac": "48:EE:0C:8A:2B:10", "power_dbm": -19.4, "upload_saturation_pct": 94}',
      action: 'Consulta assíncrona ao contrato de telemetria de rede GPON para extração de métricas de atenuação.'
    },
    {
      seq: 4,
      timestamp: '+39.500 ms',
      source: 'oneclaro-backend',
      target: 'intent-engine',
      protocol: 'In-Process IPC: classify_intent()',
      payload: 'PCEU_INTENTS.classify -> intent: "support_technical", confidence: 0.94, saturated: true',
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
    <div className="min-h-screen bg-[#090D16] text-[#E6EDF3] font-mono p-4 sm:p-6 lg:p-8 -mt-5 -mx-4 sm:-mx-6 selection:bg-[#E30613] selection:text-white">
      {/* Top Engineering Command Header */}
      <header className="border-b border-[#21262D] pb-5 mb-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-3">
              <span className="inline-block w-2.5 h-2.5 rounded-sm bg-[#E30613]"></span>
              <span className="text-[11px] font-bold text-[#8B949E] tracking-wider uppercase">
                SYSTEM TOPOLOGY & ARCHITECTURAL SCHEMATIC
              </span>
              <span className="text-[10px] bg-[#161B22] text-[#58A6FF] border border-[#30363D] px-2 py-0.5 rounded">
                DOCKER NETWORK: pceu-mesh
              </span>
              <span className="text-[10px] bg-[#161B22] text-[#3FB950] border border-[#30363D] px-2 py-0.5 rounded">
                STATUS: 9/9 DAEMONS OPERATIONAL
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#F0F6FC]">
              ONECLARO Engine Architecture Specification
            </h1>
            <p className="text-xs text-[#8B949E] max-w-4xl font-sans">
              Diagrama técnico de blocos, protocolos de barramento, topologia de rede isolada e especificações de runtime para os serviços do ecossistema PCEU.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex border border-[#30363D] rounded bg-[#161B22] p-0.5 text-xs">
              <button
                onClick={() => setActiveTab('topology')}
                className={`px-3 py-1.5 rounded transition-all ${
                  activeTab === 'topology'
                    ? 'bg-[#E30613] text-white font-bold'
                    : 'text-[#8B949E] hover:text-[#F0F6FC]'
                }`}
              >
                Topologia de Nós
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
                Schemas & Contratos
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

      {/* Main Technical View */}
      {activeTab === 'topology' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Schematic SVG Topology Canvas (7 Cols) */}
          <div className="xl:col-span-7 bg-[#0D1117] border border-[#30363D] rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#21262D] pb-3 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-[#8B949E]">DIAGRAM VIEW:</span>
                <span className="text-[#F0F6FC] font-bold">Inter-Container Wire Bus (Docker Compose Mesh)</span>
              </div>
              <span className="text-[#8B949E] text-[11px]">Clique em qualquer nó para inspecionar</span>
            </div>

            {/* SVG Engineering Diagram */}
            <div className="relative overflow-x-auto">
              <svg
                viewBox="0 0 740 520"
                className="w-full h-auto min-w-[700px] select-none"
                style={{ background: 'radial-gradient(#161B22 1px, transparent 1px)', backgroundSize: '16px 16px' }}
              >
                <defs>
                  <marker id="arrow" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1 L 8 5 L 0 9 z" fill="#58A6FF" />
                  </marker>
                  <marker id="arrow-red" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1 L 8 5 L 0 9 z" fill="#E30613" />
                  </marker>
                  <marker id="arrow-green" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1 L 8 5 L 0 9 z" fill="#3FB950" />
                  </marker>
                </defs>

                {/* Layer Boundary Labels */}
                <rect x="15" y="15" width="710" height="75" rx="4" fill="#161B22" fillOpacity="0.4" stroke="#30363D" strokeDasharray="3 3" />
                <text x="25" y="32" fill="#8B949E" fontSize="9" fontWeight="bold" letterSpacing="1">ZONE A: INGRESS & EDGE (REVERSE PROXY / NORMALIZER)</text>

                <rect x="15" y="115" width="710" height="155" rx="4" fill="#161B22" fillOpacity="0.4" stroke="#30363D" strokeDasharray="3 3" />
                <text x="25" y="132" fill="#8B949E" fontSize="9" fontWeight="bold" letterSpacing="1">ZONE B: ASYNCHRONOUS COGNITIVE RUNTIME (FASTAPI + SLM INFERENCE)</text>

                <rect x="15" y="295" width="710" height="210" rx="4" fill="#161B22" fillOpacity="0.4" stroke="#30363D" strokeDasharray="3 3" />
                <text x="25" y="312" fill="#8B949E" fontSize="9" fontWeight="bold" letterSpacing="1">ZONE C: PERSISTENCE, MEMORY SYNAPSE & SHADOW LAYER ADAPTERS</text>

                {/* Wires & Data Buses */}
                {/* Ingress -> Gateway */}
                <path d="M 180 60 L 320 60" stroke="#58A6FF" strokeWidth="2" fill="none" markerEnd="url(#arrow)" />
                <text x="215" y="52" fill="#58A6FF" fontSize="9">HTTP/2 TLS</text>

                {/* Gateway -> FastAPI Core */}
                <path d="M 420 60 L 520 60 L 520 150 L 370 150" stroke="#58A6FF" strokeWidth="2" fill="none" markerEnd="url(#arrow)" />
                <text x="440" y="80" fill="#58A6FF" fontSize="9">REST :8000</text>

                {/* Core -> Intent Engine */}
                <path d="M 230 180 L 150 180" stroke="#E30613" strokeWidth="2" fill="none" markerEnd="url(#arrow-red)" />
                <text x="160" y="172" fill="#E30613" fontSize="9">IPC Direct</text>

                {/* Core -> LM Studio */}
                <path d="M 370 190 L 550 190" stroke="#3FB950" strokeWidth="2" fill="none" markerEnd="url(#arrow-green)" />
                <text x="430" y="182" fill="#3FB950" fontSize="9">OpenAI API :1234</text>

                {/* Core -> Redis */}
                <path d="M 270 215 L 270 340 L 120 340 L 120 360" stroke="#E30613" strokeWidth="2" fill="none" markerEnd="url(#arrow-red)" />
                <text x="130" y="330" fill="#E30613" fontSize="9">RESP3 :6379</text>

                {/* Core -> Postgres */}
                <path d="M 300 215 L 300 360" stroke="#58A6FF" strokeWidth="2" fill="none" markerEnd="url(#arrow)" />
                <text x="308" y="330" fill="#58A6FF" fontSize="9">AsyncPG :5432</text>

                {/* Core -> DuckDB */}
                <path d="M 330 215 L 330 340 L 460 340 L 460 360" stroke="#F1E05A" strokeWidth="2" fill="none" markerEnd="url(#arrow)" />
                <text x="360" y="330" fill="#F1E05A" fontSize="9">Arrow C-API</text>

                {/* Core -> Shadow APIs (Prism) */}
                <path d="M 370 205 L 630 205 L 630 360" stroke="#8B949E" strokeWidth="1.5" strokeDasharray="4 3" fill="none" markerEnd="url(#arrow)" />
                <text x="560" y="270" fill="#8B949E" fontSize="9">OpenAPI Mocks :4010/:4011</text>

                {/* NODE 1: Client Ingress */}
                <g
                  onClick={() => setSelectedNodeId('client-ingress')}
                  className="cursor-pointer group"
                >
                  <rect
                    x="40"
                    y="40"
                    width="140"
                    height="42"
                    rx="3"
                    fill={selectedNodeId === 'client-ingress' ? '#1C2128' : '#161B22'}
                    stroke={selectedNodeId === 'client-ingress' ? '#58A6FF' : '#30363D'}
                    strokeWidth={selectedNodeId === 'client-ingress' ? '2' : '1'}
                  />
                  <text x="50" y="56" fill="#F0F6FC" fontSize="11" fontWeight="bold">Client Ingress</text>
                  <text x="50" y="72" fill="#8B949E" fontSize="9">WA / Web :443</text>
                </g>

                {/* NODE 2: Express API Gateway */}
                <g
                  onClick={() => setSelectedNodeId('api-gateway')}
                  className="cursor-pointer group"
                >
                  <rect
                    x="320"
                    y="40"
                    width="150"
                    height="42"
                    rx="3"
                    fill={selectedNodeId === 'api-gateway' ? '#1C2128' : '#161B22'}
                    stroke={selectedNodeId === 'api-gateway' ? '#58A6FF' : '#30363D'}
                    strokeWidth={selectedNodeId === 'api-gateway' ? '2' : '1'}
                  />
                  <text x="330" y="56" fill="#F0F6FC" fontSize="11" fontWeight="bold">api-gateway (Node)</text>
                  <text x="330" y="72" fill="#8B949E" fontSize="9">Port :5000 | JWT / PRISM</text>
                </g>

                {/* NODE 3: ONECLARO Backend Core */}
                <g
                  onClick={() => setSelectedNodeId('oneclaro-backend')}
                  className="cursor-pointer group"
                >
                  <rect
                    x="230"
                    y="145"
                    width="140"
                    height="70"
                    rx="3"
                    fill={selectedNodeId === 'oneclaro-backend' ? '#2A1215' : '#161B22'}
                    stroke={selectedNodeId === 'oneclaro-backend' ? '#E30613' : '#30363D'}
                    strokeWidth={selectedNodeId === 'oneclaro-backend' ? '2' : '1'}
                  />
                  <text x="242" y="166" fill="#F0F6FC" fontSize="12" fontWeight="bold">oneclaro-backend</text>
                  <text x="242" y="182" fill="#E30613" fontSize="10" fontWeight="bold">FastAPI Python 3.13</text>
                  <text x="242" y="198" fill="#8B949E" fontSize="9">Port :8000 (AsyncIO)</text>
                </g>

                {/* NODE 4: Intent Engine */}
                <g
                  onClick={() => setSelectedNodeId('intent-engine')}
                  className="cursor-pointer group"
                >
                  <rect
                    x="30"
                    y="155"
                    width="120"
                    height="50"
                    rx="3"
                    fill={selectedNodeId === 'intent-engine' ? '#1C2128' : '#161B22'}
                    stroke={selectedNodeId === 'intent-engine' ? '#E30613' : '#30363D'}
                    strokeWidth={selectedNodeId === 'intent-engine' ? '2' : '1'}
                  />
                  <text x="40" y="174" fill="#F0F6FC" fontSize="10" fontWeight="bold">Intent Engine</text>
                  <text x="40" y="190" fill="#8B949E" fontSize="9">PCEU Zero-Repeat</text>
                </g>

                {/* NODE 5: LM Studio Local Inference */}
                <g
                  onClick={() => setSelectedNodeId('lm-studio')}
                  className="cursor-pointer group"
                >
                  <rect
                    x="550"
                    y="160"
                    width="150"
                    height="55"
                    rx="3"
                    fill={selectedNodeId === 'lm-studio' ? '#13231B' : '#161B22'}
                    stroke={selectedNodeId === 'lm-studio' ? '#3FB950' : '#30363D'}
                    strokeWidth={selectedNodeId === 'lm-studio' ? '2' : '1'}
                  />
                  <text x="562" y="180" fill="#F0F6FC" fontSize="11" fontWeight="bold">LM Studio / Qwen 2.5</text>
                  <text x="562" y="196" fill="#3FB950" fontSize="9">Port :1234 (Local SLM)</text>
                </g>

                {/* NODE 6: Redis Stack */}
                <g
                  onClick={() => setSelectedNodeId('redis-stack')}
                  className="cursor-pointer group"
                >
                  <rect
                    x="40"
                    y="360"
                    width="150"
                    height="60"
                    rx="3"
                    fill={selectedNodeId === 'redis-stack' ? '#2A1215' : '#161B22'}
                    stroke={selectedNodeId === 'redis-stack' ? '#E30613' : '#30363D'}
                    strokeWidth={selectedNodeId === 'redis-stack' ? '2' : '1'}
                  />
                  <text x="50" y="382" fill="#F0F6FC" fontSize="11" fontWeight="bold">oneclaro-redis</text>
                  <text x="50" y="398" fill="#E30613" fontSize="9">Port :6379 (LRU Cache)</text>
                  <text x="50" y="412" fill="#8B949E" fontSize="8">Session Handoff Tokens</text>
                </g>

                {/* NODE 7: Postgres / TimescaleDB */}
                <g
                  onClick={() => setSelectedNodeId('postgres-db')}
                  className="cursor-pointer group"
                >
                  <rect
                    x="220"
                    y="360"
                    width="160"
                    height="60"
                    rx="3"
                    fill={selectedNodeId === 'postgres-db' ? '#1C2128' : '#161B22'}
                    stroke={selectedNodeId === 'postgres-db' ? '#58A6FF' : '#30363D'}
                    strokeWidth={selectedNodeId === 'postgres-db' ? '2' : '1'}
                  />
                  <text x="230" y="382" fill="#F0F6FC" fontSize="11" fontWeight="bold">oneclaro-postgres</text>
                  <text x="230" y="398" fill="#58A6FF" fontSize="9">Port :5432 (TimescaleDB)</text>
                  <text x="230" y="412" fill="#8B949E" fontSize="8">Alembic 0001-0004 Ledger</text>
                </g>

                {/* NODE 8: DuckDB Analytics */}
                <g
                  onClick={() => setSelectedNodeId('duckdb-analytics')}
                  className="cursor-pointer group"
                >
                  <rect
                    x="410"
                    y="360"
                    width="140"
                    height="60"
                    rx="3"
                    fill={selectedNodeId === 'duckdb-analytics' ? '#272314' : '#161B22'}
                    stroke={selectedNodeId === 'duckdb-analytics' ? '#F1E05A' : '#30363D'}
                    strokeWidth={selectedNodeId === 'duckdb-analytics' ? '2' : '1'}
                  />
                  <text x="420" y="382" fill="#F0F6FC" fontSize="11" fontWeight="bold">DuckDB Engine</text>
                  <text x="420" y="398" fill="#F1E05A" fontSize="9">Embedded Columnar</text>
                  <text x="420" y="412" fill="#8B949E" fontSize="8">Vectorized Analytics</text>
                </g>

                {/* NODE 9: Prism Shadow Layer */}
                <g
                  onClick={() => setSelectedNodeId('prism-support')}
                  className="cursor-pointer group"
                >
                  <rect
                    x="580"
                    y="360"
                    width="135"
                    height="60"
                    rx="3"
                    fill={selectedNodeId === 'prism-support' || selectedNodeId === 'prism-identity' ? '#1C2128' : '#161B22'}
                    stroke={selectedNodeId === 'prism-support' || selectedNodeId === 'prism-identity' ? '#A371F7' : '#30363D'}
                    strokeWidth="1"
                  />
                  <text x="590" y="380" fill="#F0F6FC" fontSize="10" fontWeight="bold">Shadow Layer Mocks</text>
                  <text x="590" y="396" fill="#A371F7" fontSize="9">Prism :4010 & :4011</text>
                  <text x="590" y="410" fill="#8B949E" fontSize="8">Amdocs CRM / Net BSS</text>
                </g>

                {/* Legend bar */}
                <g transform="translate(30, 485)">
                  <circle cx="0" cy="5" r="4" fill="#58A6FF" />
                  <text x="8" y="8" fill="#8B949E" fontSize="9">REST / HTTP/2</text>

                  <circle cx="100" cy="5" r="4" fill="#E30613" />
                  <text x="108" y="8" fill="#8B949E" fontSize="9">Fast-Path Core & Redis</text>

                  <circle cx="240" cy="5" r="4" fill="#3FB950" />
                  <text x="248" y="8" fill="#8B949E" fontSize="9">Inference Socket</text>

                  <circle cx="360" cy="5" r="4" fill="#F1E05A" />
                  <text x="368" y="8" fill="#8B949E" fontSize="9">Arrow Vector Bus</text>

                  <circle cx="490" cy="5" r="4" fill="#A371F7" />
                  <text x="498" y="8" fill="#8B949E" fontSize="9">OpenAPI Shadow Layer</text>
                </g>
              </svg>
            </div>
          </div>

          {/* Detailed Node Inspector (5 Cols) */}
          <div className="xl:col-span-5 bg-[#0D1117] border border-[#30363D] rounded-lg p-5 space-y-5">
            <div className="flex items-start justify-between border-b border-[#21262D] pb-3">
              <div>
                <span className="text-[10px] text-[#8B949E] uppercase tracking-wider block font-bold">NODE TELEMETRY & SPECIFICATION</span>
                <h3 className="text-base font-bold text-[#F0F6FC]">{activeNode.label}</h3>
                <span className="text-xs text-[#58A6FF]">{activeNode.sublabel}</span>
              </div>
              <span className="px-2 py-0.5 rounded text-[10px] bg-[#161B22] text-[#3FB950] border border-[#30363D] font-mono">
                UP (healthy)
              </span>
            </div>

            {/* Container Details */}
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between py-1 border-b border-[#21262D]">
                <span className="text-[#8B949E]">Service Name:</span>
                <span className="text-[#F0F6FC] font-mono">{activeNode.dockerService}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#21262D]">
                <span className="text-[#8B949E]">Base Image:</span>
                <span className="text-[#F0F6FC] font-mono">{activeNode.image}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#21262D]">
                <span className="text-[#8B949E]">Exposed Ports:</span>
                <span className="text-[#58A6FF] font-mono">{activeNode.ports.join(', ')}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#21262D]">
                <span className="text-[#8B949E]">Protocol & Wire:</span>
                <span className="text-[#F0F6FC] font-mono">{activeNode.protocol}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#21262D]">
                <span className="text-[#8B949E]">Concurrency Model:</span>
                <span className="text-[#F0F6FC]">{activeNode.concurrencyModel}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#21262D]">
                <span className="text-[#8B949E]">Memory Footprint Ceiling:</span>
                <span className="text-[#3FB950] font-mono">{activeNode.memoryLimit}</span>
              </div>
            </div>

            {/* Environment Variables */}
            <div className="space-y-2">
              <span className="text-[11px] font-bold text-[#8B949E] uppercase tracking-wider block">
                Environment & Config Variables
              </span>
              <div className="bg-[#161B22] border border-[#30363D] rounded p-2.5 space-y-1 text-[11px] font-mono overflow-x-auto max-h-36 scrollbar-thin">
                {Object.entries(activeNode.envVars).map(([k, v]) => (
                  <div key={k} className="text-[#C9D1D9]">
                    <span className="text-[#79C0FF]">{k}</span>=<span className="text-[#A5D6FF]">{v}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Routes / Endpoints Signature */}
            <div className="space-y-2">
              <span className="text-[11px] font-bold text-[#8B949E] uppercase tracking-wider block">
                API Handlers & Interface Methods
              </span>
              <div className="bg-[#161B22] border border-[#30363D] rounded p-2.5 space-y-1.5 text-[11px] font-mono max-h-36 overflow-y-auto scrollbar-thin">
                {activeNode.routesOrEndpoints.map((r, idx) => (
                  <div key={idx} className="text-[#7EE787]">
                    $ {r}
                  </div>
                ))}
              </div>
            </div>

            {/* Data Contracts */}
            <div className="space-y-2">
              <span className="text-[11px] font-bold text-[#8B949E] uppercase tracking-wider block">
                Data Contracts & Serialization Schemas
              </span>
              <div className="bg-[#161B22] border border-[#30363D] rounded p-2.5 space-y-1 text-[11px] font-mono text-[#D2A8FF]">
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
        <div className="bg-[#0D1117] border border-[#30363D] rounded-lg p-5 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#21262D] pb-4">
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
                        ? 'border-[#E30613] bg-[#161B22] ring-1 ring-[#E30613]'
                        : 'border-[#30363D] bg-[#0D1117] hover:border-[#8B949E]'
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
            <div className="lg:col-span-6 bg-[#161B22] border border-[#30363D] rounded-lg p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-[#30363D] pb-3 text-xs">
                <span className="text-[#8B949E] font-bold">PACKET PAYLOAD DISSECTOR</span>
                <span className="text-[#79C0FF] font-mono">Sequence Frame #{selectedTraceStep}</span>
              </div>

              <div className="space-y-1.5 text-xs font-mono">
                <div className="flex justify-between py-1 border-b border-[#21262D]">
                  <span className="text-[#8B949E]">Sender (Src):</span>
                  <span className="text-[#F0F6FC]">{traceSteps[selectedTraceStep].source}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#21262D]">
                  <span className="text-[#8B949E]">Receiver (Dst):</span>
                  <span className="text-[#F0F6FC]">{traceSteps[selectedTraceStep].target}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#21262D]">
                  <span className="text-[#8B949E]">Protocol & URI:</span>
                  <span className="text-[#7EE787]">{traceSteps[selectedTraceStep].protocol}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#21262D]">
                  <span className="text-[#8B949E]">Timestamp Offset:</span>
                  <span className="text-[#58A6FF]">{traceSteps[selectedTraceStep].timestamp}</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-[11px] font-bold text-[#8B949E] uppercase tracking-wider block">
                  Raw Body Dump (JSON / IPC buffer)
                </span>
                <pre className="bg-[#0D1117] border border-[#30363D] p-3 rounded text-[11px] font-mono text-[#F0F6FC] overflow-x-auto whitespace-pre-wrap leading-relaxed">
                  {traceSteps[selectedTraceStep].payload}
                </pre>
              </div>

              <div className="text-[11px] text-[#8B949E] font-sans border-t border-[#30363D] pt-3">
                <strong>Análise Técnica do Gateway:</strong> A cadeia acima demonstra o desacoplamento de canais via hash de idempotência no Redis e persistência com garantia ACID no PostgreSQL. O tempo total decorrido manteve-se 40% abaixo do limite P95 estipulado no SLO (600ms).
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Contracts Tab: Schemas & Database Structure */}
      {activeTab === 'contracts' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Schema 1: PostgreSQL DDL */}
          <div className="bg-[#0D1117] border border-[#30363D] rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[#21262D] pb-2 text-xs">
              <span className="font-bold text-[#58A6FF]">PostgreSQL Schema (DDL)</span>
              <span className="text-[10px] text-[#8B949E]">Alembic 0004</span>
            </div>
            <pre className="bg-[#161B22] p-3 rounded text-[11px] font-mono text-[#C9D1D9] overflow-x-auto max-h-96 scrollbar-thin">
{`CREATE TABLE customer_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cpf VARCHAR(14) UNIQUE NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  plan_code VARCHAR(50) NOT NULL,
  tenure_months INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE session_ledger (
  id BIGSERIAL PRIMARY KEY,
  session_id VARCHAR(128) NOT NULL,
  channel VARCHAR(32) NOT NULL,
  intent_used VARCHAR(64),
  context_snapshot JSONB NOT NULL,
  facts_extracted JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_session_id ON session_ledger (session_id);
CREATE INDEX idx_created_at ON session_ledger (created_at DESC);`}
            </pre>
          </div>

          {/* Schema 2: Redis Key Topology */}
          <div className="bg-[#0D1117] border border-[#30363D] rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[#21262D] pb-2 text-xs">
              <span className="font-bold text-[#E30613]">Redis Cache Keyspace</span>
              <span className="text-[10px] text-[#8B949E]">RESP3 LRU</span>
            </div>
            <pre className="bg-[#161B22] p-3 rounded text-[11px] font-mono text-[#C9D1D9] overflow-x-auto max-h-96 scrollbar-thin">
{`# 1. Active Session Context (Hash)
Key: session:{session_id}:context
Fields:
  - customer_id: UUID
  - current_channel: "web" | "whatsapp"
  - facts_hash: SHA256 string
  - last_intent: "support_technical"
  - demo_stage: 3
TTL: 86400s (24h)

# 2. Cross-Channel Handoff Token (String)
Key: handoff:tok_{token_uuid}
Value: JSON serialized state
TTL: 86400s (24h)

# 3. Distributed Lock (Mutex)
Key: lock:{session_id}
Value: worker_id
TTL: 5000ms (PEXPIRE)`}
            </pre>
          </div>

          {/* Schema 3: OpenAPI PRISM Envelope */}
          <div className="bg-[#0D1117] border border-[#30363D] rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[#21262D] pb-2 text-xs">
              <span className="font-bold text-[#3FB950]">Shadow Layer OpenAPI</span>
              <span className="text-[10px] text-[#8B949E]">specs/*.yml</span>
            </div>
            <pre className="bg-[#161B22] p-3 rounded text-[11px] font-mono text-[#C9D1D9] overflow-x-auto max-h-96 scrollbar-thin">
{`openapi: 3.0.3
info:
  title: Shadow Layer Legacy Adapter
  version: 0.2.0
paths:
  /api/v1/network/gpon/diagnostico-ont:
    get:
      parameters:
        - name: mac
          in: query
          required: true
          schema: { type: string }
      responses:
        '200':
          content:
            application/json:
              schema:
                type: object
                properties:
                  mac: { type: string }
                  attenuation_dbm: { type: number }
                  upload_saturation: { type: boolean }`}
            </pre>
          </div>
        </div>
      )}

      {/* Network Tab: Port Bindings & Docker Compose Mesh */}
      {activeTab === 'network' && (
        <div className="bg-[#0D1117] border border-[#30363D] rounded-lg p-5 space-y-5">
          <div className="border-b border-[#21262D] pb-3">
            <span className="text-[10px] text-[#8B949E] uppercase tracking-wider font-bold">PORT ASSIGNMENT & SOCKET MATRIX</span>
            <h2 className="text-base font-bold text-[#F0F6FC]">
              Docker Network: pceu-mesh (Bridge Driver, MTU 1500)
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono border-collapse">
              <thead>
                <tr className="border-b border-[#30363D] text-[#8B949E]">
                  <th className="py-2.5 px-3">Service</th>
                  <th className="py-2.5 px-3">Host Port</th>
                  <th className="py-2.5 px-3">Container Port</th>
                  <th className="py-2.5 px-3">Protocol</th>
                  <th className="py-2.5 px-3">Transport</th>
                  <th className="py-2.5 px-3">Upstream Target</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#21262D]">
                <tr className="hover:bg-[#161B22]">
                  <td className="py-2.5 px-3 font-bold text-[#F0F6FC]">api-gateway</td>
                  <td className="py-2.5 px-3 text-[#58A6FF]">5000</td>
                  <td className="py-2.5 px-3">5000</td>
                  <td className="py-2.5 px-3 text-[#7EE787]">HTTP/1.1</td>
                  <td className="py-2.5 px-3">TCP</td>
                  <td className="py-2.5 px-3 text-[#8B949E]">oneclaro-backend:8000</td>
                </tr>
                <tr className="hover:bg-[#161B22]">
                  <td className="py-2.5 px-3 font-bold text-[#E30613]">oneclaro-backend</td>
                  <td className="py-2.5 px-3 text-[#58A6FF]">8000</td>
                  <td className="py-2.5 px-3">8000</td>
                  <td className="py-2.5 px-3 text-[#7EE787]">ASGI / HTTP/2</td>
                  <td className="py-2.5 px-3">TCP</td>
                  <td className="py-2.5 px-3 text-[#8B949E]">db:5432, redis:6379, lm:1234</td>
                </tr>
                <tr className="hover:bg-[#161B22]">
                  <td className="py-2.5 px-3 font-bold text-[#F0F6FC]">oneclaro-postgres</td>
                  <td className="py-2.5 px-3 text-[#58A6FF]">5432</td>
                  <td className="py-2.5 px-3">5432</td>
                  <td className="py-2.5 px-3 text-[#7EE787]">PostgreSQL 3.0</td>
                  <td className="py-2.5 px-3">TCP (SSL Optional)</td>
                  <td className="py-2.5 px-3 text-[#8B949E]">Local storage volume</td>
                </tr>
                <tr className="hover:bg-[#161B22]">
                  <td className="py-2.5 px-3 font-bold text-[#F0F6FC]">oneclaro-redis</td>
                  <td className="py-2.5 px-3 text-[#58A6FF]">6379 / 8001</td>
                  <td className="py-2.5 px-3">6379 / 8001</td>
                  <td className="py-2.5 px-3 text-[#7EE787]">RESP3 / HTTP</td>
                  <td className="py-2.5 px-3">TCP</td>
                  <td className="py-2.5 px-3 text-[#8B949E]">RAM cache LRU</td>
                </tr>
                <tr className="hover:bg-[#161B22]">
                  <td className="py-2.5 px-3 font-bold text-[#F0F6FC]">mock-support-api</td>
                  <td className="py-2.5 px-3 text-[#58A6FF]">4010</td>
                  <td className="py-2.5 px-3">4010</td>
                  <td className="py-2.5 px-3 text-[#7EE787]">HTTP/1.1</td>
                  <td className="py-2.5 px-3">TCP</td>
                  <td className="py-2.5 px-3 text-[#8B949E]">Prism OpenAPI Mock</td>
                </tr>
                <tr className="hover:bg-[#161B22]">
                  <td className="py-2.5 px-3 font-bold text-[#F0F6FC]">mock-identity-api</td>
                  <td className="py-2.5 px-3 text-[#58A6FF]">4011</td>
                  <td className="py-2.5 px-3">4011</td>
                  <td className="py-2.5 px-3 text-[#7EE787]">HTTP/1.1</td>
                  <td className="py-2.5 px-3">TCP</td>
                  <td className="py-2.5 px-3 text-[#8B949E]">Prism OpenAPI Mock</td>
                </tr>
                <tr className="hover:bg-[#161B22]">
                  <td className="py-2.5 px-3 font-bold text-[#3FB950]">host.docker.internal</td>
                  <td className="py-2.5 px-3 text-[#58A6FF]">1234</td>
                  <td className="py-2.5 px-3">1234</td>
                  <td className="py-2.5 px-3 text-[#7EE787]">OpenAI REST</td>
                  <td className="py-2.5 px-3">TCP Socket</td>
                  <td className="py-2.5 px-3 text-[#8B949E]">LM Studio / Qwen 2.5 Runtime</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
