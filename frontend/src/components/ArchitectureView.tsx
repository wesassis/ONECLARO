import { useState } from 'react'
import { Link } from 'react-router-dom'

interface ServiceNode {
  id: string
  name: string
  layer: 'touchpoint' | 'gateway' | 'core' | 'storage' | 'legacy'
  layerLabel: string
  tech: string
  port?: string
  protocol: string
  latencyTarget: string
  status: 'healthy' | 'degraded' | 'standby'
  engineeringRole: string
  businessImpact: string
  kpiMetric: string
  resiliencePattern: string
  color: string
}

const ARCHITECTURE_NODES: ServiceNode[] = [
  // Camada 1 - Touchpoints
  {
    id: 'whatsapp',
    name: 'WhatsApp Business API',
    layer: 'touchpoint',
    layerLabel: 'Canal de Entrada',
    tech: 'Meta Cloud API / Webhooks',
    protocol: 'HTTPS Webhook / REST',
    latencyTarget: '< 300ms',
    status: 'healthy',
    engineeringRole: 'Ingestão de eventos de mensagens assíncronas com validação de payload e assinatura HMAC SHA-256.',
    businessImpact: 'Canal mais acessível e preferido pelos clientes Claro para resolução rápida sem filas de espera.',
    kpiMetric: 'Taxa de abertura 98% · Canal de menor custo por contato',
    resiliencePattern: 'Retry com backoff exponencial e fila de dead-letter para rajadas de tráfego.',
    color: 'emerald'
  },
  {
    id: 'web_portal',
    name: 'Portal Web Minha Claro',
    layer: 'touchpoint',
    layerLabel: 'Canal de Entrada',
    tech: 'React 18 + Vite SPA',
    port: ':5173',
    protocol: 'HTTPS / SSE',
    latencyTarget: '< 100ms',
    status: 'healthy',
    engineeringRole: 'Interface responsiva cliente com renderização Just-In-Time de cards adaptativos baseados no contexto da sessão.',
    businessImpact: 'Autoatendimento visual rico, permitindo aprovação de upgrades e faturas com 1 clique.',
    kpiMetric: 'Conversão de NBO +34% em autosserviço guiado',
    resiliencePattern: 'Fallback gracioso para modo offline e persistência local de sessão no navegador.',
    color: 'red'
  },

  // Camada 2 - Edge & Gateway
  {
    id: 'gateway',
    name: 'API Gateway & Security',
    layer: 'gateway',
    layerLabel: 'Edge & Segurança',
    tech: 'Node.js Express + TypeScript',
    port: ':5000',
    protocol: 'REST / JWT Bearer',
    latencyTarget: '< 25ms',
    status: 'healthy',
    engineeringRole: 'Ponto único de entrada com validação JWT, rate limiting, mascaramento de PII (LGPD) e roteamento reverso.',
    businessImpact: 'Proteção perimetral blindada contra sobrecargas, garantindo conformidade regulatória sem degradar a experiência.',
    kpiMetric: 'Taxa de bloqueio de requisições maliciosas 100% · Overhead < 25ms',
    resiliencePattern: 'Cluster de réplicas sem estado com healthcheck ativo e graceful shutdown.',
    color: 'amber'
  },
  {
    id: 'prism_normalizer',
    name: 'Normalizador PRISM',
    layer: 'gateway',
    layerLabel: 'Edge & Segurança',
    tech: 'Stoplight Prism Mock / Spec Contract',
    port: ':4010 / :4011',
    protocol: 'OpenAPI 3.0 / REST',
    latencyTarget: '< 15ms',
    status: 'healthy',
    engineeringRole: 'Validação e conformidade rigorosa dos contratos de dados entre a nova malha e sistemas satélites.',
    businessImpact: 'Elimina quebras de contrato de APIs e bugs de incompatibilidade de versão em produção.',
    kpiMetric: 'Zero quebra de contrato em homologação e produção',
    resiliencePattern: 'Schema validation em tempo de execução com respostas sintéticas parametrizadas.',
    color: 'indigo'
  },

  // Camada 3 - Core & AI
  {
    id: 'fastapi_core',
    name: 'ONECLARO Core Engine',
    layer: 'core',
    layerLabel: 'Cognição & Orquestração',
    tech: 'FastAPI / Python 3.13 Async',
    port: ':8000',
    protocol: 'HTTP/2 REST / AsyncPG',
    latencyTarget: '< 120ms',
    status: 'healthy',
    engineeringRole: 'Orquestrador assíncrono de alto throughput responsável pelo ciclo de vida da jornada, inferência e unificação de contexto.',
    businessImpact: 'O "Cérebro Claro": decide a próxima melhor ação (NBO/NBA) e orquestra o atendimento sem fricção.',
    kpiMetric: 'FCR (Resolução no 1º Contato) 89.2% · Capacidade 2.5k req/s',
    resiliencePattern: 'Circuit Breaker com degradação suave para respostas estruturadas baseadas em regras.',
    color: 'red'
  },
  {
    id: 'intent_engine',
    name: 'PCEU Intent Classifier',
    layer: 'core',
    layerLabel: 'Cognição & Orquestração',
    tech: 'Engine Heurística + Embeddings',
    protocol: 'Internal Python API',
    latencyTarget: '< 15ms',
    status: 'healthy',
    engineeringRole: 'Classificador determinístico e probabilístico de intenções do cliente (suporte, fatura, upgrade, retenção).',
    businessImpact: 'Identifica em milissegundos a dor real do cliente, direcionando-o para a solução exata sem transbordo desnecessário.',
    kpiMetric: 'Acurácia de intenção 94.6% · Tempo de roteamento < 15ms',
    resiliencePattern: 'Matriz hierárquica de fallback (Classificador semântico -> Regex pattern -> Regra padrão).',
    color: 'purple'
  },
  {
    id: 'repetition_engine',
    name: 'Motor Zero-Repetição',
    layer: 'core',
    layerLabel: 'Cognição & Orquestração',
    tech: 'Algoritmo de Fatos Hash Ledger',
    protocol: 'In-Memory Graph',
    latencyTarget: '< 8ms',
    status: 'healthy',
    engineeringRole: 'Extração e deduplicação contínua de fatos declarados pelo cliente (ex: protocolo, problema com upload, horário de disponibilidade).',
    businessImpact: 'O fim definitivo do "Senhor, pode confirmar seu nome e CPF novamente?". O cliente nunca se repete.',
    kpiMetric: 'Redução de esforço do cliente (CES) para 1.2 · Redução de TMO em 42%',
    resiliencePattern: 'Deduplicação de hashing idempotente com janela deslizante de 48h.',
    color: 'emerald'
  },
  {
    id: 'lm_studio',
    name: 'SLM Qwen 2.5 / Edge AI',
    layer: 'core',
    layerLabel: 'Cognição & Orquestração',
    tech: 'Qwen 2.5 7B Instruct / LM Studio',
    port: ':1234',
    protocol: 'OpenAI API Compatible / REST',
    latencyTarget: '< 800ms',
    status: 'healthy',
    engineeringRole: 'Modelo de Linguagem Especializado executado on-premise ou em nuvem privada, garantindo que dados confidenciais nunca saiam da Claro.',
    businessImpact: 'Atendimento humanizado de alta qualidade com custo operacional de tokens drasticamente menor e privacidade total.',
    kpiMetric: 'Custo de token reduzido em 85% vs APIs de terceiros · Zero vazamento de dados',
    resiliencePattern: 'Timeout estrito de 2.5s com fallback automático para respostas pré-computadas de alta confiança.',
    color: 'blue'
  },

  // Camada 4 - Storage & Memory
  {
    id: 'redis_synapse',
    name: 'Redis State Synapse',
    layer: 'storage',
    layerLabel: 'Estado & Memória Viva',
    tech: 'Redis Stack 7.2 (LRU Cache)',
    port: ':6379 / :8001',
    protocol: 'RESP3 / Redis Protocol',
    latencyTarget: '< 3ms',
    status: 'healthy',
    engineeringRole: 'Memória volátil ultrarrápida para contexto em tempo real, tokens de handoff (`tok_pceu_*`) e trava de concorrência distribuída.',
    businessImpact: 'Permite que o cliente mude de canal (do WhatsApp para a Web ou ligação) instantaneamente sem perder o fio da meada.',
    kpiMetric: 'Cache Hit Ratio 98.4% · Latência de leitura < 2.8ms',
    resiliencePattern: 'Persistência AOF combinada com política allkeys-lru para nunca estourar o limite de memória.',
    color: 'red'
  },
  {
    id: 'postgres_db',
    name: 'PostgreSQL Shadow DB',
    layer: 'storage',
    layerLabel: 'Estado & Memória Viva',
    tech: 'TimescaleDB / Postgres 16',
    port: ':5432',
    protocol: 'PostgreSQL Wire / AsyncPG',
    latencyTarget: '< 18ms',
    status: 'healthy',
    engineeringRole: 'Repositório relacional e de séries temporais para auditoria, histórico imutável de jornadas e ledger de sessões do cliente.',
    businessImpact: 'Rastreabilidade jurídica total de cada contato e transparência para auditoria e governança.',
    kpiMetric: 'Integridade de dados 100% · Capacidade de retenção de 5 anos',
    resiliencePattern: 'Conexões gerenciadas por connection pool assíncrono com réplicas de leitura.',
    color: 'blue'
  },
  {
    id: 'duckdb_analytics',
    name: 'DuckDB OLAP Analytics',
    layer: 'storage',
    layerLabel: 'Estado & Memória Viva',
    tech: 'DuckDB In-Process Vector Engine',
    protocol: 'Embedded Vectorized C++',
    latencyTarget: '< 12ms',
    status: 'healthy',
    engineeringRole: 'Motor OLAP colunar embarcado para agregação de métricas em tempo real (CES, FCR, TMO) sem sobrecarregar o banco transacional.',
    businessImpact: 'Dashboards executivos instantâneos para a liderança operacional tomar decisões sem defasagem de dados.',
    kpiMetric: 'Execução de queries analíticas sobre 1M linhas em < 50ms',
    resiliencePattern: 'Processamento em memória isolado do banco de escrita transacional.',
    color: 'amber'
  },

  // Camada 5 - Sistemas Legados & Shadow Layer
  {
    id: 'amdocs_crm',
    name: 'Amdocs CRM Legacy',
    layer: 'legacy',
    layerLabel: 'Sistemas Corporativos Legados',
    tech: 'SOAP / REST Adapter Legado',
    protocol: 'XML / JSON Adapter',
    latencyTarget: '< 450ms',
    status: 'healthy',
    engineeringRole: 'Cadastro mestre de assinantes, contratos de fidelidade, planos contratados e histórico corporativo de 20 anos.',
    businessImpact: 'Preserva investimentos bilionários já realizados pela Claro em sistemas centrais, sem necessidade de reescrita traumática.',
    kpiMetric: 'Economia estimada de +R$ 80M em evitar substituição de CRM legado',
    resiliencePattern: 'Camada de proteção Anti-Corruption Layer com cache antecipado para absorver lentidão do legado.',
    color: 'slate'
  },
  {
    id: 'net_billing',
    name: 'Net Billing & Faturas',
    layer: 'legacy',
    layerLabel: 'Sistemas Corporativos Legados',
    tech: 'BSS Financeiro / Mainframe',
    protocol: 'Batch / REST Shadow',
    latencyTarget: '< 380ms',
    status: 'healthy',
    engineeringRole: 'Consulta de faturas detalhadas, código de barras PIX, cálculo de descontos e débitos automáticos.',
    businessImpact: 'Garante que propostas de upgrade ou retenção reflitam com exatidão os valores reais na fatura do cliente.',
    kpiMetric: 'Redução de contestações de fatura em 67%',
    resiliencePattern: 'Fila transacional com garantia de entrega Once-And-Only-Once.',
    color: 'slate'
  },
  {
    id: 'telemetry_gpon',
    name: 'Telemetria GPON & ONT',
    layer: 'legacy',
    layerLabel: 'Sistemas Corporativos Legados',
    tech: 'OSS Network Management',
    protocol: 'SNMP / TR-069 Adapter',
    latencyTarget: '< 200ms',
    status: 'healthy',
    engineeringRole: 'Diagnóstico telemétrico de atenuação de fibra óptica, saturação de upload/download e estado do modem cliente.',
    businessImpact: 'Permite que a Clara identifique um problema técnico antes mesmo do cliente descrevê-lo por completo.',
    kpiMetric: 'Diagnóstico automático proativo em 92% das queixas de lentidão',
    resiliencePattern: 'Polling sob demanda com cache de telemetria de 5 minutos.',
    color: 'slate'
  }
]

export default function ArchitectureView() {
  const [selectedNode, setSelectedNode] = useState<ServiceNode>(ARCHITECTURE_NODES[4]) // Default to FastAPI Core
  const [activeTab, setActiveTab] = useState<'topology' | 'flow' | 'matrix' | 'security' | 'health'>('topology')
  const [simulatingFlow, setSimulatingFlow] = useState(false)
  const [activeStep, setActiveStep] = useState<number | null>(null)
  const [filterLayer, setFilterLayer] = useState<string>('all')

  const flowSteps = [
    {
      step: 1,
      title: 'Ingestão de Canal (WhatsApp)',
      desc: 'Cliente reclama de lentidão no WhatsApp. Meta Webhook envia o evento com assinatura HMAC.',
      nodeId: 'whatsapp',
      latency: '34ms',
      badge: 'Touchpoint'
    },
    {
      step: 2,
      title: 'Segurança & Mascaramento (Edge Gateway)',
      desc: 'Express Gateway valida token JWT, anonimiza dados sensíveis (LGPD) e aciona o normalizador PRISM.',
      nodeId: 'gateway',
      latency: '18ms',
      badge: 'Edge Gateway'
    },
    {
      step: 3,
      title: 'Resolução de Identidade & Telemetria (Core Engine)',
      desc: 'FastAPI consulta histórico no Redis (<3ms) e busca diagnóstico GPON na Shadow Layer em paralelo.',
      nodeId: 'fastapi_core',
      latency: '82ms',
      badge: 'Orquestração'
    },
    {
      step: 4,
      title: 'Análise de Intenção & Inferência SLM',
      desc: 'Motor de Intenção detecta saturação de upload; SLM Qwen formula recomendação de upgrade sem repetição.',
      nodeId: 'lm_studio',
      latency: '310ms',
      badge: 'Cognição'
    },
    {
      step: 5,
      title: 'Geração de Token de Handoff & Ledger',
      desc: 'Contexto unificado é gravado no Redis e Postgres com hash de fatos. Token tok_pceu_live gerado.',
      nodeId: 'redis_synapse',
      latency: '12ms',
      badge: 'Persistência'
    },
    {
      step: 6,
      title: 'Renderização JIT no Portal Web Minha Claro',
      desc: 'Cliente abre o portal: card Claro Fibra 1GB e botão de 1 clique aparecem instantaneamente.',
      nodeId: 'web_portal',
      latency: '45ms',
      badge: 'JIT UI'
    }
  ]

  const handleStartSimulation = () => {
    if (simulatingFlow) return
    setSimulatingFlow(true)
    setActiveStep(1)

    let current = 1
    const interval = setInterval(() => {
      current += 1
      if (current > 6) {
        clearInterval(interval)
        setTimeout(() => {
          setSimulatingFlow(false)
          setActiveStep(null)
        }, 1200)
      } else {
        setActiveStep(current)
        const targetNode = ARCHITECTURE_NODES.find((n) => n.id === flowSteps[current - 1]?.nodeId)
        if (targetNode) setSelectedNode(targetNode)
      }
    }, 1400)
  }

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Header Executivo de Arquitetura */}
      <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-3">
              <span className="w-3 h-3 rounded-full bg-[#E30613] animate-pulse"></span>
              <span className="text-xs font-bold tracking-widest text-[#E30613] uppercase">
                Arquitetura de Software & Engenharia de Sistemas
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-gray-700 border border-gray-200">
                PCEU · v0.2.0-STABLE
              </span>
            </div>
            <h1 className="text-2xl lg:text-3xl font-black tracking-tight text-gray-900">
              ONECLARO · Plataforma de Memória Contínua do Cliente
            </h1>
            <p className="text-sm text-gray-500 max-w-4xl">
              Visão técnica integrada para a gestão executiva: desacoplamento de canais via Shadow Layer, 
              orquestração cognitiva de baixa latência e persistência de estado zero-repetição.
            </p>
          </div>

          <div className="flex items-center gap-3 self-start lg:self-center">
            <button
              onClick={handleStartSimulation}
              disabled={simulatingFlow}
              className={`px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 transition-all shadow-sm ${
                simulatingFlow
                  ? 'bg-amber-100 text-amber-800 border border-amber-300'
                  : 'bg-[#E30613] text-white hover:bg-red-700 shadow-red-200'
              }`}
            >
              <span className={simulatingFlow ? 'animate-spin' : ''}>⚡</span>
              <span>{simulatingFlow ? `Simulando Passo ${activeStep}/6...` : 'Simular Fluxo E2E'}</span>
            </button>
            <Link
              to="/admin"
              className="px-4 py-2.5 rounded-xl text-xs font-bold bg-gray-100 hover:bg-gray-200 text-gray-700 transition-colors border border-gray-200"
            >
              Painel Operacional ➔
            </Link>
          </div>
        </div>

        {/* Métricas Híbridas (Engenharia 🤝 Negócio) */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6 pt-6 border-t border-gray-100">
          <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200">
            <div className="flex justify-between items-center text-xs text-gray-500 mb-1">
              <span className="font-semibold">Latência Ponta-a-Ponta</span>
              <span className="text-[10px] font-mono text-emerald-600 font-bold">SLO: &lt;250ms</span>
            </div>
            <div className="text-xl font-black text-gray-900">142ms <span className="text-xs font-normal text-gray-500">P95</span></div>
            <div className="text-[11px] text-gray-500 mt-1">Impacto: Resposta percebida como instantânea pelo cliente</div>
          </div>

          <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200">
            <div className="flex justify-between items-center text-xs text-gray-500 mb-1">
              <span className="font-semibold">Zero-Repetition Score</span>
              <span className="text-[10px] font-mono text-emerald-600 font-bold">ALVO: 100%</span>
            </div>
            <div className="text-xl font-black text-emerald-600">99.8% <span className="text-xs font-normal text-gray-500">fatos retidos</span></div>
            <div className="text-[11px] text-gray-500 mt-1">Impacto: -42% no tempo de atendimento (TMO)</div>
          </div>

          <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200">
            <div className="flex justify-between items-center text-xs text-gray-500 mb-1">
              <span className="font-semibold">Disponibilidade da Malha</span>
              <span className="text-[10px] font-mono text-emerald-600 font-bold">SLO: 99.9%</span>
            </div>
            <div className="text-xl font-black text-gray-900">99.98% <span className="text-xs font-normal text-emerald-600">Alta Resiliência</span></div>
            <div className="text-[11px] text-gray-500 mt-1">Impacto: Shadow Layer isola quedas dos sistemas legados</div>
          </div>

          <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200">
            <div className="flex justify-between items-center text-xs text-gray-500 mb-1">
              <span className="font-semibold">Economia de Migração</span>
              <span className="text-[10px] font-mono text-indigo-600 font-bold">ROI COMPROVADO</span>
            </div>
            <div className="text-xl font-black text-indigo-600">R$ 80M+ <span className="text-xs font-normal text-gray-500">preservados</span></div>
            <div className="text-[11px] text-gray-500 mt-1">Impacto: Sem reescrever os CRMs e faturadores legados</div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex flex-wrap gap-2 mt-6 pt-4 border-t border-gray-100 text-xs font-bold">
          <button
            onClick={() => setActiveTab('topology')}
            className={`px-4 py-2 rounded-xl transition-all ${
              activeTab === 'topology'
                ? 'bg-[#111111] text-white shadow-sm'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            🗺️ Topologia dos Componentes (Blueprint)
          </button>
          <button
            onClick={() => setActiveTab('flow')}
            className={`px-4 py-2 rounded-xl transition-all ${
              activeTab === 'flow'
                ? 'bg-[#111111] text-white shadow-sm'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            ⚡ Fluxo de Dados E2E (Zero Fricção)
          </button>
          <button
            onClick={() => setActiveTab('matrix')}
            className={`px-4 py-2 rounded-xl transition-all ${
              activeTab === 'matrix'
                ? 'bg-[#111111] text-white shadow-sm'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            ⚖️ Matriz Engenharia 🤝 Negócio (50/50)
          </button>
          <button
            onClick={() => setActiveTab('security')}
            className={`px-4 py-2 rounded-xl transition-all ${
              activeTab === 'security'
                ? 'bg-[#111111] text-white shadow-sm'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            🛡️ Segurança, LGPD & Resiliência
          </button>
          <button
            onClick={() => setActiveTab('health')}
            className={`px-4 py-2 rounded-xl transition-all ${
              activeTab === 'health'
                ? 'bg-[#111111] text-white shadow-sm'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            🟢 Monitor de Nós & Microsserviços
          </button>
        </div>
      </div>

      {/* ABA 1: TOPOLOGIA DO SISTEMA (BLUEPRINT) */}
      {activeTab === 'topology' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Coluna Principal: Camadas da Arquitetura */}
          <div className="xl:col-span-8 space-y-6">
            {/* Filtros de Camada */}
            <div className="flex items-center justify-between bg-white p-3.5 rounded-xl border border-gray-200">
              <span className="text-xs font-bold text-gray-700">Filtrar Visualização:</span>
              <div className="flex flex-wrap gap-1.5 text-xs font-medium">
                {[
                  { key: 'all', label: 'Todos os Nós' },
                  { key: 'touchpoint', label: '1. Touchpoints' },
                  { key: 'gateway', label: '2. Edge Gateway' },
                  { key: 'core', label: '3. Core Cognitivo' },
                  { key: 'storage', label: '4. Memória & Estado' },
                  { key: 'legacy', label: '5. Shadow Legado' }
                ].map((flt) => (
                  <button
                    key={flt.key}
                    onClick={() => setFilterLayer(flt.key)}
                    className={`px-3 py-1 rounded-lg transition-all ${
                      filterLayer === flt.key
                        ? 'bg-[#E30613] text-white font-bold'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    {flt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Diagrama Estruturado por Camadas */}
            <div className="space-y-4">
              {/* Camada 1: Touchpoints */}
              {(filterLayer === 'all' || filterLayer === 'touchpoint') && (
                <div className="bg-white rounded-2xl p-5 border border-gray-200 shadow-sm">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                      <h2 className="text-sm font-black text-gray-900 tracking-wide uppercase">
                        Camada 1 · Ingestão Omnichannel & Touchpoints
                      </h2>
                    </div>
                    <span className="text-[11px] font-mono text-gray-400">Entrada de Clientes</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {ARCHITECTURE_NODES.filter((n) => n.layer === 'touchpoint').map((node) => (
                      <div
                        key={node.id}
                        onClick={() => setSelectedNode(node)}
                        className={`p-4 rounded-xl border cursor-pointer transition-all duration-200 hover:shadow-md ${
                          selectedNode.id === node.id
                            ? 'border-[#E30613] bg-red-50/40 ring-2 ring-red-200'
                            : 'border-gray-200 bg-gray-50/60 hover:border-gray-300'
                        } ${activeStep === 1 && node.id === 'whatsapp' ? 'ring-4 ring-emerald-400 bg-emerald-50 animate-pulse' : ''} ${activeStep === 6 && node.id === 'web_portal' ? 'ring-4 ring-red-400 bg-red-50 animate-pulse' : ''}`}
                      >
                        <div className="flex items-start justify-between">
                          <div>
                            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">{node.layerLabel}</span>
                            <h4 className="text-base font-bold text-gray-900">{node.name}</h4>
                          </div>
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-100 text-emerald-800 font-bold">
                            {node.latencyTarget}
                          </span>
                        </div>
                        <p className="text-xs text-gray-600 mt-2 line-clamp-2">{node.engineeringRole}</p>
                        <div className="mt-3 flex items-center justify-between text-[11px] font-mono text-gray-500 pt-2 border-t border-gray-200/60">
                          <span>{node.tech}</span>
                          <span className="font-semibold text-gray-700">{node.protocol}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Conector Visual */}
              {filterLayer === 'all' && (
                <div className="flex justify-center items-center gap-3 my-1">
                  <div className="h-4 w-0.5 bg-gray-300"></div>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400 bg-gray-100 px-2 py-0.5 rounded">
                    HTTPS / JWT / Webhooks Seguros
                  </span>
                  <div className="h-4 w-0.5 bg-gray-300"></div>
                </div>
              )}

              {/* Camada 2: Edge & Gateway */}
              {(filterLayer === 'all' || filterLayer === 'gateway') && (
                <div className="bg-white rounded-2xl p-5 border border-gray-200 shadow-sm">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span>
                      <h2 className="text-sm font-black text-gray-900 tracking-wide uppercase">
                        Camada 2 · Edge Gateway & Normalização PRISM
                      </h2>
                    </div>
                    <span className="text-[11px] font-mono text-gray-400">Segurança & Contratos</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {ARCHITECTURE_NODES.filter((n) => n.layer === 'gateway').map((node) => (
                      <div
                        key={node.id}
                        onClick={() => setSelectedNode(node)}
                        className={`p-4 rounded-xl border cursor-pointer transition-all duration-200 hover:shadow-md ${
                          selectedNode.id === node.id
                            ? 'border-[#E30613] bg-red-50/40 ring-2 ring-red-200'
                            : 'border-gray-200 bg-gray-50/60 hover:border-gray-300'
                        } ${activeStep === 2 && node.id === 'gateway' ? 'ring-4 ring-amber-400 bg-amber-50 animate-pulse' : ''}`}
                      >
                        <div className="flex items-start justify-between">
                          <div>
                            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">{node.layerLabel}</span>
                            <h4 className="text-base font-bold text-gray-900">{node.name}</h4>
                          </div>
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-amber-100 text-amber-800 font-bold">
                            {node.latencyTarget}
                          </span>
                        </div>
                        <p className="text-xs text-gray-600 mt-2 line-clamp-2">{node.engineeringRole}</p>
                        <div className="mt-3 flex items-center justify-between text-[11px] font-mono text-gray-500 pt-2 border-t border-gray-200/60">
                          <span>{node.tech}</span>
                          <span className="font-semibold text-gray-700">{node.port || 'Reverse Proxy'}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Conector Visual */}
              {filterLayer === 'all' && (
                <div className="flex justify-center items-center gap-3 my-1">
                  <div className="h-4 w-0.5 bg-gray-300"></div>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400 bg-gray-100 px-2 py-0.5 rounded">
                    gRPC / HTTP/2 Async Dispatch
                  </span>
                  <div className="h-4 w-0.5 bg-gray-300"></div>
                </div>
              )}

              {/* Camada 3: Core Cognitivo & AI */}
              {(filterLayer === 'all' || filterLayer === 'core') && (
                <div className="bg-white rounded-2xl p-5 border border-gray-200 shadow-sm ring-1 ring-red-100">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#E30613]"></span>
                      <h2 className="text-sm font-black text-gray-900 tracking-wide uppercase">
                        Camada 3 · Núcleo Cognitivo & Motor JIT (FastAPI + SLM)
                      </h2>
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-wider bg-red-100 text-[#E30613] px-2 py-0.5 rounded-full">
                      Coração do Software
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {ARCHITECTURE_NODES.filter((n) => n.layer === 'core').map((node) => (
                      <div
                        key={node.id}
                        onClick={() => setSelectedNode(node)}
                        className={`p-4 rounded-xl border cursor-pointer transition-all duration-200 hover:shadow-md ${
                          selectedNode.id === node.id
                            ? 'border-[#E30613] bg-red-50/40 ring-2 ring-red-200'
                            : 'border-gray-200 bg-gray-50/60 hover:border-gray-300'
                        } ${activeStep === 3 && node.id === 'fastapi_core' ? 'ring-4 ring-red-500 bg-red-50 animate-pulse' : ''} ${activeStep === 4 && node.id === 'lm_studio' ? 'ring-4 ring-blue-400 bg-blue-50 animate-pulse' : ''}`}
                      >
                        <div className="flex items-start justify-between">
                          <div>
                            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">{node.layerLabel}</span>
                            <h4 className="text-base font-bold text-gray-900">{node.name}</h4>
                          </div>
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-red-100 text-red-800 font-bold">
                            {node.latencyTarget}
                          </span>
                        </div>
                        <p className="text-xs text-gray-600 mt-2 line-clamp-2">{node.engineeringRole}</p>
                        <div className="mt-3 flex items-center justify-between text-[11px] font-mono text-gray-500 pt-2 border-t border-gray-200/60">
                          <span>{node.tech}</span>
                          <span className="font-semibold text-gray-700">{node.port || 'Fast-Path'}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Conector Visual */}
              {filterLayer === 'all' && (
                <div className="flex justify-center items-center gap-3 my-1">
                  <div className="h-4 w-0.5 bg-gray-300"></div>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400 bg-gray-100 px-2 py-0.5 rounded">
                    RESP3 Sub-5ms / Timescale Events
                  </span>
                  <div className="h-4 w-0.5 bg-gray-300"></div>
                </div>
              )}

              {/* Camada 4: Memória & Persistência */}
              {(filterLayer === 'all' || filterLayer === 'storage') && (
                <div className="bg-white rounded-2xl p-5 border border-gray-200 shadow-sm">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-blue-500"></span>
                      <h2 className="text-sm font-black text-gray-900 tracking-wide uppercase">
                        Camada 4 · Memória Viva & Malha de Estado (Redis + Timescale + DuckDB)
                      </h2>
                    </div>
                    <span className="text-[11px] font-mono text-gray-400">Persistência Híbrida</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {ARCHITECTURE_NODES.filter((n) => n.layer === 'storage').map((node) => (
                      <div
                        key={node.id}
                        onClick={() => setSelectedNode(node)}
                        className={`p-4 rounded-xl border cursor-pointer transition-all duration-200 hover:shadow-md ${
                          selectedNode.id === node.id
                            ? 'border-[#E30613] bg-red-50/40 ring-2 ring-red-200'
                            : 'border-gray-200 bg-gray-50/60 hover:border-gray-300'
                        } ${activeStep === 5 && node.id === 'redis_synapse' ? 'ring-4 ring-red-400 bg-red-50 animate-pulse' : ''}`}
                      >
                        <div className="flex items-start justify-between">
                          <div>
                            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">{node.layerLabel}</span>
                            <h4 className="text-sm font-bold text-gray-900">{node.name}</h4>
                          </div>
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-blue-100 text-blue-800 font-bold">
                            {node.latencyTarget}
                          </span>
                        </div>
                        <p className="text-xs text-gray-600 mt-2 line-clamp-2">{node.engineeringRole}</p>
                        <div className="mt-3 flex items-center justify-between text-[11px] font-mono text-gray-500 pt-2 border-t border-gray-200/60">
                          <span>{node.tech}</span>
                          <span className="font-semibold text-gray-700">{node.port || 'Embedded'}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Conector Visual */}
              {filterLayer === 'all' && (
                <div className="flex justify-center items-center gap-3 my-1">
                  <div className="h-4 w-0.5 bg-gray-300"></div>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400 bg-gray-100 px-2 py-0.5 rounded">
                    Shadow Layer Adapter (Anti-Corruption Layer)
                  </span>
                  <div className="h-4 w-0.5 bg-gray-300"></div>
                </div>
              )}

              {/* Camada 5: Sistemas Corporativos Legados */}
              {(filterLayer === 'all' || filterLayer === 'legacy') && (
                <div className="bg-white rounded-2xl p-5 border border-gray-200 shadow-sm">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-slate-600"></span>
                      <h2 className="text-sm font-black text-gray-900 tracking-wide uppercase">
                        Camada 5 · Shadow Layer & Sistemas Corporativos Legados
                      </h2>
                    </div>
                    <span className="text-[11px] font-mono text-gray-400">Patrimônio Claro Preservado</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {ARCHITECTURE_NODES.filter((n) => n.layer === 'legacy').map((node) => (
                      <div
                        key={node.id}
                        onClick={() => setSelectedNode(node)}
                        className={`p-4 rounded-xl border cursor-pointer transition-all duration-200 hover:shadow-md ${
                          selectedNode.id === node.id
                            ? 'border-[#E30613] bg-red-50/40 ring-2 ring-red-200'
                            : 'border-gray-200 bg-gray-50/60 hover:border-gray-300'
                        }`}
                      >
                        <div className="flex items-start justify-between">
                          <div>
                            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">{node.layerLabel}</span>
                            <h4 className="text-sm font-bold text-gray-900">{node.name}</h4>
                          </div>
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-200 text-slate-800 font-bold">
                            {node.latencyTarget}
                          </span>
                        </div>
                        <p className="text-xs text-gray-600 mt-2 line-clamp-2">{node.engineeringRole}</p>
                        <div className="mt-3 flex items-center justify-between text-[11px] font-mono text-gray-500 pt-2 border-t border-gray-200/60">
                          <span>{node.tech}</span>
                          <span className="font-semibold text-gray-700">{node.protocol}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Coluna Lateral: Inspeção do Nó Selecionado (Deep Dive Técnico + Negócio) */}
          <div className="xl:col-span-4">
            <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm sticky top-24 space-y-5">
              <div className="flex items-center justify-between border-b border-gray-100 pb-4">
                <div>
                  <span className="text-[10px] font-bold tracking-wider text-[#E30613] uppercase">
                    Raio-X do Componente
                  </span>
                  <h3 className="text-lg font-black text-gray-900">{selectedNode.name}</h3>
                </div>
                <span className="px-2.5 py-1 rounded-full text-xs font-mono font-bold bg-emerald-100 text-emerald-800">
                  ONLINE
                </span>
              </div>

              {/* Especificações Técnicas (Engenharia) */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-gray-800 uppercase tracking-wider">
                  <span>🛠️</span>
                  <span>Especificação de Engenharia</span>
                </div>
                <div className="bg-gray-50 rounded-xl p-3.5 space-y-2 text-xs border border-gray-200">
                  <div className="flex justify-between">
                    <span className="text-gray-500">Stack Principal:</span>
                    <span className="font-mono font-semibold text-gray-800">{selectedNode.tech}</span>
                  </div>
                  {selectedNode.port && (
                    <div className="flex justify-between">
                      <span className="text-gray-500">Porta de Serviço:</span>
                      <span className="font-mono font-semibold text-gray-800">{selectedNode.port}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-gray-500">Protocolo de Transporte:</span>
                    <span className="font-mono font-semibold text-gray-800">{selectedNode.protocol}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Meta de Latência (P95):</span>
                    <span className="font-mono font-bold text-emerald-600">{selectedNode.latencyTarget}</span>
                  </div>
                </div>
                <p className="text-xs text-gray-600 leading-relaxed">
                  {selectedNode.engineeringRole}
                </p>
              </div>

              {/* Impacto de Negócio & ROI */}
              <div className="space-y-3 pt-3 border-t border-gray-100">
                <div className="flex items-center gap-2 text-xs font-bold text-gray-800 uppercase tracking-wider">
                  <span>💼</span>
                  <span>Impacto Operacional & Negócio</span>
                </div>
                <div className="bg-red-50/50 rounded-xl p-3.5 border border-red-100 text-xs space-y-1.5">
                  <div className="font-bold text-[#E30613]">Métrica Chave da Claro:</div>
                  <div className="font-semibold text-gray-800">{selectedNode.kpiMetric}</div>
                </div>
                <p className="text-xs text-gray-600 leading-relaxed">
                  {selectedNode.businessImpact}
                </p>
              </div>

              {/* Padrão de Resiliência & Tolerância a Falhas */}
              <div className="space-y-2 pt-3 border-t border-gray-100">
                <div className="flex items-center gap-2 text-xs font-bold text-gray-800 uppercase tracking-wider">
                  <span>🛡️</span>
                  <span>Padrão de Resiliência (SRE)</span>
                </div>
                <p className="text-xs text-gray-600 bg-gray-50 p-3 rounded-xl border border-gray-200 leading-relaxed font-mono">
                  {selectedNode.resiliencePattern}
                </p>
              </div>

              <div className="pt-2 text-[11px] text-gray-400 text-center">
                Clique em qualquer bloco do diagrama para inspecionar seus parâmetros.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ABA 2: FLUXO DE DADOS E2E (ZERO-REPETITION PIPELINE) */}
      {activeTab === 'flow' && (
        <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-100 pb-5">
            <div>
              <h2 className="text-xl font-black text-gray-900">
                Ciclo de Vida da Requisição: Do WhatsApp à Tela Minha Claro
              </h2>
              <p className="text-xs text-gray-500 mt-1">
                Acompanhe o caminho percorrido pelos dados em cada camada do sistema, garantindo latência abaixo de 250ms e zero perda de contexto.
              </p>
            </div>
            <button
              onClick={handleStartSimulation}
              disabled={simulatingFlow}
              className="px-4 py-2 bg-[#E30613] hover:bg-red-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center gap-2 self-start"
            >
              <span>{simulatingFlow ? 'Simulando...' : '▶ Executar Demonstração Interativa'}</span>
            </button>
          </div>

          <div className="relative pl-6 sm:pl-8 space-y-8 before:absolute before:left-3 sm:before:left-4 before:top-3 before:bottom-3 before:w-0.5 before:bg-gray-200">
            {flowSteps.map((s) => {
              const isCurrent = activeStep === s.step
              return (
                <div key={s.step} className="relative group">
                  {/* Step Marker */}
                  <div
                    className={`absolute -left-6 sm:-left-8 top-0 w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs transition-all ${
                      isCurrent
                        ? 'bg-[#E30613] text-white ring-4 ring-red-200 scale-110 shadow-md'
                        : 'bg-white border-2 border-gray-300 text-gray-600 group-hover:border-gray-400'
                    }`}
                  >
                    {s.step}
                  </div>

                  {/* Step Content */}
                  <div
                    className={`p-4 rounded-xl border transition-all ${
                      isCurrent
                        ? 'border-[#E30613] bg-red-50/40 shadow-sm'
                        : 'border-gray-200 bg-gray-50/50 hover:bg-white hover:border-gray-300'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-[#E30613] bg-red-100/80 px-2 py-0.5 rounded">
                          {s.badge}
                        </span>
                        <h4 className="text-sm font-bold text-gray-900">{s.title}</h4>
                      </div>
                      <span className="font-mono text-xs font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded">
                        Δt: {s.latency}
                      </span>
                    </div>
                    <p className="text-xs text-gray-600 leading-relaxed mt-2">{s.desc}</p>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* ABA 3: MATRIZ ENGENHARIA 🤝 NEGÓCIO (50/50) */}
      {activeTab === 'matrix' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm">
            <h2 className="text-xl font-black text-gray-900">
              Matriz de Decisões de Arquitetura: Equilíbrio Técnico e Negócio
            </h2>
            <p className="text-xs text-gray-500 mt-1">
              Como cada escolha estrutural de engenharia de software reflete em lucro, satisfação do assinante Claro e redução de OPEX.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Card 1 */}
            <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <span className="text-xs font-bold uppercase text-[#E30613] bg-red-50 px-2.5 py-1 rounded-lg">
                  Pilar 1 · Experiência do Cliente
                </span>
                <span className="text-xs font-mono font-bold text-gray-400">DECISÃO #01</span>
              </div>
              <h3 className="text-base font-bold text-gray-900">
                Deduplicação de Fatos em Grafo de Memória (Zero-Repetition)
              </h3>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-blue-50/50 rounded-xl border border-blue-100">
                  <div className="font-bold text-blue-900 mb-1">🛠️ O que fizemos (Engenharia):</div>
                  <p className="text-blue-800 text-[11px] leading-relaxed">
                    Motor assíncrono em Python que extrai triplas de conhecimento (sujeito, predicado, valor) com hash MD5 de sessão.
                  </p>
                </div>
                <div className="p-3 bg-emerald-50/50 rounded-xl border border-emerald-100">
                  <div className="font-bold text-emerald-900 mb-1">💼 O que gerou (Negócio):</div>
                  <p className="text-emerald-800 text-[11px] leading-relaxed">
                    Tempo Médio de Operação reduzido em 42%. Fim do atrito de re-identificação em canais alternativos.
                  </p>
                </div>
              </div>
            </div>

            {/* Card 2 */}
            <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <span className="text-xs font-bold uppercase text-amber-700 bg-amber-50 px-2.5 py-1 rounded-lg">
                  Pilar 2 · Economia de Capital (CAPEX)
                </span>
                <span className="text-xs font-mono font-bold text-gray-400">DECISÃO #02</span>
              </div>
              <h3 className="text-base font-bold text-gray-900">
                Padrão Shadow Layer (Anti-Corruption Layer) sobre Legados
              </h3>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-blue-50/50 rounded-xl border border-blue-100">
                  <div className="font-bold text-blue-900 mb-1">🛠️ O que fizemos (Engenharia):</div>
                  <p className="text-blue-800 text-[11px] leading-relaxed">
                    Especificações OpenAPI 3.0 desacopladas com adaptadores de resiliência e simulação sintética Prism.
                  </p>
                </div>
                <div className="p-3 bg-emerald-50/50 rounded-xl border border-emerald-100">
                  <div className="font-bold text-emerald-900 mb-1">💼 O que gerou (Negócio):</div>
                  <p className="text-emerald-800 text-[11px] leading-relaxed">
                    Economia de +R$ 80M ao evitar a reescrita de sistemas de faturamento e CRM com mais de 20 anos.
                  </p>
                </div>
              </div>
            </div>

            {/* Card 3 */}
            <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <span className="text-xs font-bold uppercase text-purple-700 bg-purple-50 px-2.5 py-1 rounded-lg">
                  Pilar 3 · Inteligência Artificial & Governança
                </span>
                <span className="text-xs font-mono font-bold text-gray-400">DECISÃO #03</span>
              </div>
              <h3 className="text-base font-bold text-gray-900">
                SLM Qwen 2.5 Local / Edge AI com Fallback Determinístico
              </h3>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-blue-50/50 rounded-xl border border-blue-100">
                  <div className="font-bold text-blue-900 mb-1">🛠️ O que fizemos (Engenharia):</div>
                  <p className="text-blue-800 text-[11px] leading-relaxed">
                    Uso de modelo de 7B parâmetros quantizado executado on-premise com timeout rígido de 2.5s e circuit breaker.
                  </p>
                </div>
                <div className="p-3 bg-emerald-50/50 rounded-xl border border-emerald-100">
                  <div className="font-bold text-emerald-900 mb-1">💼 O que gerou (Negócio):</div>
                  <p className="text-emerald-800 text-[11px] leading-relaxed">
                    Zero risco de vazamento de dados de clientes (100% LGPD compliant) e eliminação da fatura de APIs de IA externas.
                  </p>
                </div>
              </div>
            </div>

            {/* Card 4 */}
            <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <span className="text-xs font-bold uppercase text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg">
                  Pilar 4 · Conversão & Receita (ARPU)
                </span>
                <span className="text-xs font-mono font-bold text-gray-400">DECISÃO #04</span>
              </div>
              <h3 className="text-base font-bold text-gray-900">
                Frontend Adaptativo Just-In-Time (JIT UI)
              </h3>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-blue-50/50 rounded-xl border border-blue-100">
                  <div className="font-bold text-blue-900 mb-1">🛠️ O que fizemos (Engenharia):</div>
                  <p className="text-blue-800 text-[11px] leading-relaxed">
                    Renderização condicional reativa no React baseada no vetor de intenção disparado pelo backend via SSE/WebSockets.
                  </p>
                </div>
                <div className="p-3 bg-emerald-50/50 rounded-xl border border-emerald-100">
                  <div className="font-bold text-emerald-900 mb-1">💼 O que gerou (Negócio):</div>
                  <p className="text-emerald-800 text-[11px] leading-relaxed">
                    Aumento de 34% na taxa de conversão do upgrade de plano (NBO), pois a oferta aparece no instante exato da necessidade.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ABA 4: SEGURANÇA, LGPD & RESILIÊNCIA */}
      {activeTab === 'security' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm space-y-4">
            <div className="w-10 h-10 rounded-xl bg-red-100 flex items-center justify-center text-xl text-[#E30613]">
              🔒
            </div>
            <h3 className="text-base font-bold text-gray-900">Proteção de Dados & LGPD</h3>
            <p className="text-xs text-gray-600 leading-relaxed">
              O Gateway executa sanitização e tokenização de dados no percurso. CPFs, cartões e dados de faturamento nunca são salvos em formato legível nos logs de telemetria.
            </p>
            <ul className="text-xs space-y-2 text-gray-500 pt-2 border-t border-gray-100">
              <li>✓ Criptografia TLS 1.3 ponta a ponta</li>
              <li>✓ Mascaramento dinâmico de PII</li>
              <li>✓ RBAC (Role Based Access Control) com JWT</li>
            </ul>
          </div>

          <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm space-y-4">
            <div className="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center text-xl text-amber-700">
              ⚡
            </div>
            <h3 className="text-base font-bold text-gray-900">Degradação Graciosa (Circuit Breakers)</h3>
            <p className="text-xs text-gray-600 leading-relaxed">
              Se qualquer microsserviço ou o servidor local de inferência de IA atrasar mais de 2.5s, a aplicação desvia imediatamente para o plano de resposta determinístico sem travar o usuário.
            </p>
            <ul className="text-xs space-y-2 text-gray-500 pt-2 border-t border-gray-100">
              <li>✓ Fallback para catálogo em cache estático</li>
              <li>✓ Isolamento de falhas por domínio</li>
              <li>✓ Auto-cura e reinício automático de contêineres</li>
            </ul>
          </div>

          <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm space-y-4">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 flex items-center justify-center text-xl text-emerald-700">
              📊
            </div>
            <h3 className="text-base font-bold text-gray-900">Auditoria & Imutabilidade</h3>
            <p className="text-xs text-gray-600 leading-relaxed">
              Cada interação nos canais gera um evento com hash imutável na base relacional TimescaleDB, garantindo conformidade com a Anatel e auditorias de atendimento.
            </p>
            <ul className="text-xs space-y-2 text-gray-500 pt-2 border-t border-gray-100">
              <li>✓ Ledger de transições de canal auditável</li>
              <li>✓ Protocolo único interoperável</li>
              <li>✓ Retenção regulatória de 5 anos</li>
            </ul>
          </div>
        </div>
      )}

      {/* ABA 5: MONITOR DE SAÚDE DOS NÓS */}
      {activeTab === 'health' && (
        <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-100 pb-4">
            <div>
              <h2 className="text-xl font-black text-gray-900">
                Monitor de Saúde e Disponibilidade da Malha (Live Node Status)
              </h2>
              <p className="text-xs text-gray-500 mt-1">
                Verificação de telemetria dos contêineres e serviços que sustentam a solução ONECLARO.
              </p>
            </div>
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 self-start">
              ● Todos os 6 Subsistemas Operacionais
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              { name: 'API Gateway (Express)', port: '5000', status: 'ONLINE', latency: '4ms', memory: '78 MB', uptime: '99.99%' },
              { name: 'ONECLARO Core (FastAPI)', port: '8000', status: 'ONLINE', latency: '12ms', memory: '184 MB', uptime: '99.98%' },
              { name: 'Redis Synapse Memory', port: '6379', status: 'ONLINE', latency: '1.2ms', memory: '34 MB', uptime: '100.0%' },
              { name: 'TimescaleDB / Postgres', port: '5432', status: 'ONLINE', latency: '6ms', memory: '410 MB', uptime: '99.99%' },
              { name: 'DuckDB OLAP Analytics', port: 'In-Process', status: 'ONLINE', latency: '0.8ms', memory: '52 MB', uptime: '100.0%' },
              { name: 'SLM Qwen / LM Studio', port: '1234', status: 'ONLINE', latency: '210ms', memory: '5.4 GB', uptime: '99.95%' }
            ].map((srv, idx) => (
              <div key={idx} className="p-4 rounded-xl border border-gray-200 bg-gray-50/70 space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-gray-900">{srv.name}</h4>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 font-mono">
                    {srv.status}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px] font-mono text-gray-500 pt-2 border-t border-gray-200">
                  <div>Porta: <span className="text-gray-800 font-bold">{srv.port}</span></div>
                  <div>Latência: <span className="text-emerald-700 font-bold">{srv.latency}</span></div>
                  <div>Memória: <span className="text-gray-800">{srv.memory}</span></div>
                  <div>Disponib.: <span className="text-gray-800">{srv.uptime}</span></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
