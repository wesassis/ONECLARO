import { useState } from 'react'

interface NodeDetail {
  id: string
  label: string
  role: string
  tech: string
  port: string
  description: string
  whyItExists: string
  envVars: Record<string, string>
  keyEndpoints: string[]
}

const SIMPLIFIED_REGISTRY: Record<string, NodeDetail> = {
  'client-channels': {
    id: 'client-channels',
    label: 'Canais de Entrada',
    role: 'Ponto de Contato do Assinante',
    tech: 'WhatsApp Business API + Portal Web Minha Claro (React)',
    port: '443 / 5173',
    description: 'Onde a conversa começa. O assinante pode enviar mensagem no WhatsApp ou acessar o portal web Minha Claro.',
    whyItExists: 'Permitir que o cliente fale por onde quiser, sem ser obrigado a usar apenas um canal.',
    envVars: {
      WEBHOOK_URL: '/webhook/whatsapp',
      WEB_PORTAL_URL: 'http://localhost:5173'
    },
    keyEndpoints: [
      'POST /webhook/whatsapp (Meta Webhook)',
      'GET / (Portal Minha Claro SPA)'
    ]
  },
  'api-gateway': {
    id: 'api-gateway',
    label: 'API Gateway',
    role: 'Porta de Entrada e Segurança',
    tech: 'Node.js Express + TypeScript',
    port: '5000',
    description: 'Porta única de entrada que protege os servidores internos, valida tokens de autenticação (JWT) e distribui as requisições.',
    whyItExists: 'Evitar que a internet acesse diretamente o banco de dados e o backend, garantindo segurança e controle de tráfego.',
    envVars: {
      PORT: '5000',
      JWT_SECRET: 'pceu-jwt-secret',
      FASTAPI_URL: 'http://oneclaro-backend:8000'
    },
    keyEndpoints: [
      'POST /api/v1/auth/login (Autenticação JWT)',
      'POST /api/v1/chat/message (Roteamento de mensagens)'
    ]
  },
  'oneclaro-backend': {
    id: 'oneclaro-backend',
    label: 'ONECLARO Backend (Cérebro da Solução)',
    role: 'Orquestrador de Continuidade & Memória',
    tech: 'Python 3.13 + FastAPI AsyncIO',
    port: '8000',
    description: 'O coração da aplicação. Identifica a intenção do cliente (lente de contato, fatura, suporte), evita repetição de perguntas e orquestra a IA, o banco e os sistemas legados.',
    whyItExists: 'Garantir que a Claro tenha uma memória unificada: "conta uma vez, a Claro não se esquece".',
    envVars: {
      DATABASE_URL: 'postgresql+asyncpg://oneclaro:***@db:5432/oneclaro',
      REDIS_URL: 'redis://redis:6379/0',
      LM_STUDIO_URL: 'http://host.docker.internal:1234/v1',
      OPENROUTER_URL: 'https://openrouter.ai/api/v1'
    },
    keyEndpoints: [
      'GET /health (Verificação de saúde)',
      'POST /chat/message (Mensagem do cliente -> Resposta contextual)',
      'POST /session/history (Recuperação de histórico de conversa)',
      'POST /session/reset (Reset da demonstração)'
    ]
  },
  'redis-cache': {
    id: 'redis-cache',
    label: 'Redis (Cache de Sessão em RAM)',
    role: 'Memória Imediata da Conversa (< 2ms)',
    tech: 'Redis Stack 7.2',
    port: '6379',
    description: 'Memória ultrarrápida em RAM que guarda o contexto da conversa que está acontecendo agora e o token de transição entre WhatsApp e Web.',
    whyItExists: 'Quando o cliente muda do WhatsApp para o site, o site recupera a conversa em 2 milissegundos sem precisar fazer queries pesadas no banco.',
    envVars: {
      REDIS_ARGS: '--maxmemory 512mb --maxmemory-policy allkeys-lru'
    },
    keyEndpoints: [
      'session:{id}:context (Contexto ativo da conversa)',
      'handoff:tok_{uuid} (Token de passagem de canal)'
    ]
  },
  'postgres-db': {
    id: 'postgres-db',
    label: 'PostgreSQL (Banco Principal)',
    role: 'Gravação Permanente em Disco',
    tech: 'PostgreSQL 16 + TimescaleDB',
    port: '5432',
    description: 'O único banco de dados permanente da solução. Armazena o cadastro dos assinantes, o histórico de todas as sessões e a trilha de auditoria regulatória.',
    whyItExists: 'Garantir que nenhum dado se perca mesmo se os servidores reiniciarem (persistência ACID e histórico oficial).',
    envVars: {
      POSTGRES_DB: 'oneclaro',
      POSTGRES_USER: 'oneclaro',
      ALEMBIC_VERSION: '0004_cross_channel_retention_trigger'
    },
    keyEndpoints: [
      'Tabela customer_profiles (Cadastro e contratos)',
      'Tabela session_ledger (Histórico imutável de interações)'
    ]
  },
  'claro-legacy': {
    id: 'claro-legacy',
    label: 'Sistemas Legados Claro (Amdocs CRM & Net)',
    role: 'Sistemas Corporativos Pré-existentes',
    tech: 'Amdocs CRM (Assinantes) + Net BSS (Faturas e Sinal de Fibra GPON)',
    port: '4010 e 4011',
    description: 'Os sistemas corporativos tradicionais da Claro que já existem há anos. Guardam as faturas reais, contratos de fidelidade e telemetria de rede.',
    whyItExists: 'O software novo não substitui os sistemas legados de milhões de reais; ele se conecta a eles via adaptadores modernos.',
    envVars: {
      TELEMETRY_API_PORT: '4010 (/specs/shadow-layer-openapi.yml)',
      CRM_IDENTITY_PORT: '4011 (/specs/identity-api-openapi.yml)'
    },
    keyEndpoints: [
      'GET /api/v1/network/gpon/diagnostico-ont (Sinal do modem do cliente)',
      'GET /api/v1/billing/faturas (Faturas e códigos de barra)',
      'GET /api/v2/crm/assinante (Contrato e fidelidade no Amdocs)'
    ]
  },
  'ai-engines': {
    id: 'ai-engines',
    label: 'Motores de Inteligência Artificial',
    role: 'Geração de Respostas Humanizadas',
    tech: 'Qwen 2.5 7B (Local no LM Studio) + OpenRouter (Cloud)',
    port: '1234 (Local) / 443 (Cloud)',
    description: 'Gera as respostas em linguagem natural para o cliente. Funciona com um roteador híbrido: usa primeiro o Qwen 2.5 local (privacidade total e custo zero de token) e tem o OpenRouter na nuvem como contingência.',
    whyItExists: 'Atendimento humanizado e rápido sem risco de vazamento de dados de assinantes.',
    envVars: {
      LOCAL_MODEL: 'qwen2.5-7b-instruct (:1234)',
      CLOUD_GATEWAY: 'https://openrouter.ai/api/v1 (Gemma-3-4B / Qwen Cloud)'
    },
    keyEndpoints: [
      'POST /v1/chat/completions (Chamada primária ao Qwen local)',
      'POST /api/v1/chat/completions (Chamada secundária OpenRouter cloud)'
    ]
  }
}

export default function ArchitectureView() {
  const [selectedNodeId, setSelectedNodeId] = useState<string>('oneclaro-backend')
  const [activeTab, setActiveTab] = useState<'diagram' | 'flow' | 'table'>('diagram')

  const activeNode = SIMPLIFIED_REGISTRY[selectedNodeId] || SIMPLIFIED_REGISTRY['oneclaro-backend']

  return (
    <div className="min-h-screen bg-[#070A10] text-[#E6EDF3] font-mono p-4 sm:p-6 lg:p-8 -mt-5 -mx-4 sm:-mx-6 selection:bg-[#E30613] selection:text-white">
      {/* Header Direto e Limpo */}
      <header className="border-b border-[#1E2530] pb-5 mb-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-3">
              <span className="inline-block w-2.5 h-2.5 rounded-xs bg-[#E30613]"></span>
              <span className="text-[11px] font-bold text-[#8B949E] tracking-wider uppercase">
                ARQUITETURA ESSENCIAL · VISÃO SIMPLIFICADA DE ENGENHARIA
              </span>
              <span className="text-[10px] bg-[#111620] text-[#3FB950] border border-[#2A3444] px-2 py-0.5 rounded">
                SEM REDUNDÂNCIAS
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#F0F6FC]">
              ONECLARO · Arquitetura do Software em 4 Blocos
            </h1>
            <p className="text-xs text-[#8B949E] max-w-3xl font-sans">
              Visão limpa e descomplicada: Canais de Entrada ➔ Gateway ➔ Backend (Cérebro) ➔ Conexão direta com Cache, Banco, Legados e IA.
            </p>
          </div>

          <div className="flex border border-[#2A3444] rounded bg-[#0F141D] p-0.5 text-xs self-start lg:self-center">
            <button
              onClick={() => setActiveTab('diagram')}
              className={`px-3.5 py-1.5 rounded transition-all ${
                activeTab === 'diagram'
                  ? 'bg-[#E30613] text-white font-bold'
                  : 'text-[#8B949E] hover:text-[#F0F6FC]'
              }`}
            >
              Diagrama Simplificado
            </button>
            <button
              onClick={() => setActiveTab('flow')}
              className={`px-3.5 py-1.5 rounded transition-all ${
                activeTab === 'flow'
                  ? 'bg-[#E30613] text-white font-bold'
                  : 'text-[#8B949E] hover:text-[#F0F6FC]'
              }`}
            >
              Passo a Passo da Mensagem
            </button>
            <button
              onClick={() => setActiveTab('table')}
              className={`px-3.5 py-1.5 rounded transition-all ${
                activeTab === 'table'
                  ? 'bg-[#E30613] text-white font-bold'
                  : 'text-[#8B949E] hover:text-[#F0F6FC]'
              }`}
              >
              Matriz de Componentes
            </button>
          </div>
        </div>
      </header>

      {/* ABA 1: DIAGRAMA SIMPLIFICADO */}
      {activeTab === 'diagram' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Canvas SVG Claro e Elegante (7 Colunas) */}
          <div className="xl:col-span-7 bg-[#0C1017] border border-[#212A38] rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#1E2530] pb-3 text-xs">
              <span className="text-[#8B949E]">DIAGRAMA PRINCIPAL DE ARQUITETURA</span>
              <span className="text-[#58A6FF] text-[11px]">Clique em qualquer caixa para ver os detalhes</span>
            </div>

            <div className="relative overflow-x-auto">
              <svg
                viewBox="0 0 820 480"
                className="w-full h-auto min-w-[760px] select-none"
                style={{ background: 'radial-gradient(#1A2230 1px, transparent 1px)', backgroundSize: '20px 20px' }}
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
                  <marker id="arrow-purple" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1 L 8 5 L 0 9 z" fill="#A371F7" />
                  </marker>
                </defs>

                {/* NIVEL 1: ENTRADA E GATEWAY */}
                {/* Linha: Canais -> Gateway */}
                <path d="M 230 65 L 430 65" stroke="#58A6FF" strokeWidth="2.5" fill="none" markerEnd="url(#arrow)" />
                <rect x="260" y="53" width="135" height="18" rx="3" fill="#0C1017" stroke="#2A3444" />
                <text x="268" y="66" fill="#79C0FF" fontSize="9" fontWeight="bold">HTTPS / Webhooks</text>

                {/* Box 1: Canais de Entrada */}
                <g onClick={() => setSelectedNodeId('client-channels')} className="cursor-pointer">
                  <rect
                    x="30"
                    y="35"
                    width="200"
                    height="60"
                    rx="6"
                    fill={selectedNodeId === 'client-channels' ? '#1A2333' : '#111622'}
                    stroke={selectedNodeId === 'client-channels' ? '#58A6FF' : '#2A3444'}
                    strokeWidth={selectedNodeId === 'client-channels' ? '2' : '1'}
                  />
                  <text x="45" y="55" fill="#8B949E" fontSize="9" fontWeight="bold">1. CANAIS DO CLIENTE</text>
                  <text x="45" y="72" fill="#F0F6FC" fontSize="12" fontWeight="bold">WhatsApp + Portal Web</text>
                  <text x="45" y="85" fill="#58A6FF" fontSize="9">Minha Claro (React SPA)</text>
                </g>

                {/* Box 2: API Gateway */}
                <g onClick={() => setSelectedNodeId('api-gateway')} className="cursor-pointer">
                  <rect
                    x="430"
                    y="35"
                    width="350"
                    height="60"
                    rx="6"
                    fill={selectedNodeId === 'api-gateway' ? '#1A2333' : '#111622'}
                    stroke={selectedNodeId === 'api-gateway' ? '#58A6FF' : '#2A3444'}
                    strokeWidth={selectedNodeId === 'api-gateway' ? '2' : '1'}
                  />
                  <text x="445" y="55" fill="#8B949E" fontSize="9" fontWeight="bold">2. SEGURANÇA & ROTEAMENTO</text>
                  <text x="445" y="72" fill="#F0F6FC" fontSize="13" fontWeight="bold">API Gateway (Node Express)</text>
                  <text x="445" y="85" fill="#58A6FF" fontSize="9">Porta :5000 · Validação de Tokens JWT e Proxy</text>
                </g>

                {/* NIVEL 2: DESCIDA PARA O BACKEND */}
                <path d="M 605 95 L 605 150 L 530 150" stroke="#58A6FF" strokeWidth="2.5" fill="none" markerEnd="url(#arrow)" />
                <rect x="545" y="115" width="120" height="18" rx="3" fill="#0C1017" stroke="#2A3444" />
                <text x="552" y="128" fill="#79C0FF" fontSize="9" fontWeight="bold">REST :8000 Interno</text>

                {/* Box 3: ONECLARO Backend (O CÉREBRO) */}
                <g onClick={() => setSelectedNodeId('oneclaro-backend')} className="cursor-pointer">
                  <rect
                    x="180"
                    y="135"
                    width="350"
                    height="80"
                    rx="6"
                    fill={selectedNodeId === 'oneclaro-backend' ? '#2A1216' : '#111622'}
                    stroke={selectedNodeId === 'oneclaro-backend' ? '#E30613' : '#471B20'}
                    strokeWidth="2.5"
                  />
                  <text x="195" y="157" fill="#E30613" fontSize="10" fontWeight="bold">3. CÉREBRO DA SOLUÇÃO (CORE)</text>
                  <text x="195" y="177" fill="#F0F6FC" fontSize="14" fontWeight="bold">ONECLARO Backend (FastAPI)</text>
                  <text x="195" y="193" fill="#79C0FF" fontSize="10">Python 3.13 AsyncIO · Porta :8000</text>
                  <text x="195" y="206" fill="#8B949E" fontSize="9">Motor de Continuidade & Zero-Repetição da Claro</text>
                </g>

                {/* NIVEL 3: AS 4 CONEXÕES DIRETAS SAINDO DO BACKEND */}

                {/* Seta 1: Backend -> Redis (Memória Rápida) */}
                <path d="M 230 215 L 230 280 L 115 280 L 115 330" stroke="#E30613" strokeWidth="2" fill="none" markerEnd="url(#arrow-red)" />
                <rect x="135" y="270" width="80" height="16" rx="3" fill="#0C1017" stroke="#2A3444" />
                <text x="141" y="282" fill="#E30613" fontSize="8" fontWeight="bold">Sessão (&lt;2ms)</text>

                {/* Seta 2: Backend -> PostgreSQL (Banco Principal) */}
                <path d="M 310 215 L 310 330" stroke="#58A6FF" strokeWidth="2" fill="none" markerEnd="url(#arrow)" />
                <rect x="270" y="255" width="80" height="16" rx="3" fill="#0C1017" stroke="#2A3444" />
                <text x="276" y="267" fill="#58A6FF" fontSize="8" fontWeight="bold">Gravação ACID</text>

                {/* Seta 3: Backend -> Legados Claro (Amdocs/Net) */}
                <path d="M 410 215 L 410 280 L 505 280 L 505 330" stroke="#A371F7" strokeWidth="2" fill="none" markerEnd="url(#arrow-purple)" />
                <rect x="420" y="270" width="80" height="16" rx="3" fill="#0C1017" stroke="#2A3444" />
                <text x="425" y="282" fill="#A371F7" fontSize="8" fontWeight="bold">Telemetria/CRM</text>

                {/* Seta 4: Backend -> IA (Qwen / OpenRouter) */}
                <path d="M 490 215 L 490 260 L 705 260 L 705 330" stroke="#3FB950" strokeWidth="2" fill="none" markerEnd="url(#arrow-green)" />
                <rect x="585" y="250" width="90" height="16" rx="3" fill="#0C1017" stroke="#2A3444" />
                <text x="592" y="262" fill="#3FB950" fontSize="8" fontWeight="bold">Inferência de IA</text>

                {/* Box 4: Redis (Cache em RAM) */}
                <g onClick={() => setSelectedNodeId('redis-cache')} className="cursor-pointer">
                  <rect
                    x="30"
                    y="330"
                    width="170"
                    height="90"
                    rx="6"
                    fill={selectedNodeId === 'redis-cache' ? '#2A1216' : '#111622'}
                    stroke={selectedNodeId === 'redis-cache' ? '#E30613' : '#2A3444'}
                    strokeWidth={selectedNodeId === 'redis-cache' ? '2' : '1'}
                  />
                  <text x="42" y="350" fill="#E30613" fontSize="9" fontWeight="bold">MEMÓRIA VOLÁTIL (RAM)</text>
                  <text x="42" y="368" fill="#F0F6FC" fontSize="12" fontWeight="bold">Redis Cache</text>
                  <text x="42" y="383" fill="#79C0FF" fontSize="9">Porta :6379</text>
                  <text x="42" y="398" fill="#8B949E" fontSize="8">Guarda o contexto da conversa</text>
                  <text x="42" y="410" fill="#8B949E" fontSize="8">e o token de passagem de canal</text>
                </g>

                {/* Box 5: PostgreSQL (Banco Principal) */}
                <g onClick={() => setSelectedNodeId('postgres-db')} className="cursor-pointer">
                  <rect
                    x="225"
                    y="330"
                    width="170"
                    height="90"
                    rx="6"
                    fill={selectedNodeId === 'postgres-db' ? '#1A2333' : '#111622'}
                    stroke={selectedNodeId === 'postgres-db' ? '#58A6FF' : '#2A3444'}
                    strokeWidth={selectedNodeId === 'postgres-db' ? '2' : '1'}
                  />
                  <text x="237" y="350" fill="#58A6FF" fontSize="9" fontWeight="bold">BANCO PRINCIPAL (DISCO)</text>
                  <text x="237" y="368" fill="#F0F6FC" fontSize="12" fontWeight="bold">PostgreSQL 16</text>
                  <text x="237" y="383" fill="#79C0FF" fontSize="9">Porta :5432 (TimescaleDB)</text>
                  <text x="237" y="398" fill="#8B949E" fontSize="8">Único banco permanente.</text>
                  <text x="237" y="410" fill="#8B949E" fontSize="8">Histórico, clientes e auditoria</text>
                </g>

                {/* Box 6: Legados Claro (Amdocs / Net) */}
                <g onClick={() => setSelectedNodeId('claro-legacy')} className="cursor-pointer">
                  <rect
                    x="420"
                    y="330"
                    width="170"
                    height="90"
                    rx="6"
                    fill={selectedNodeId === 'claro-legacy' ? '#21192C' : '#111622'}
                    stroke={selectedNodeId === 'claro-legacy' ? '#A371F7' : '#2A3444'}
                    strokeWidth={selectedNodeId === 'claro-legacy' ? '2' : '1'}
                  />
                  <text x="432" y="350" fill="#A371F7" fontSize="9" fontWeight="bold">SISTEMAS DA CLARO</text>
                  <text x="432" y="368" fill="#F0F6FC" fontSize="11" fontWeight="bold">Legados Amdocs & Net</text>
                  <text x="432" y="383" fill="#79C0FF" fontSize="9">Portas :4010 e :4011</text>
                  <text x="432" y="398" fill="#8B949E" fontSize="8">Consulta faturas, sinal de</text>
                  <text x="432" y="410" fill="#8B949E" fontSize="8">fibra GPON e contratos</text>
                </g>

                {/* Box 7: IA Híbrida (Qwen + OpenRouter) */}
                <g onClick={() => setSelectedNodeId('ai-engines')} className="cursor-pointer">
                  <rect
                    x="615"
                    y="330"
                    width="180"
                    height="90"
                    rx="6"
                    fill={selectedNodeId === 'ai-engines' ? '#112217' : '#111622'}
                    stroke={selectedNodeId === 'ai-engines' ? '#3FB950' : '#2A3444'}
                    strokeWidth={selectedNodeId === 'ai-engines' ? '2' : '1'}
                  />
                  <text x="627" y="350" fill="#3FB950" fontSize="9" fontWeight="bold">INTELIGÊNCIA ARTIFICIAL</text>
                  <text x="627" y="368" fill="#F0F6FC" fontSize="11" fontWeight="bold">Qwen 2.5 + OpenRouter</text>
                  <text x="627" y="383" fill="#79C0FF" fontSize="9">Porta :1234 / Cloud HTTPS</text>
                  <text x="627" y="398" fill="#8B949E" fontSize="8">Qwen 2.5 local (privacidade)</text>
                  <text x="627" y="410" fill="#8B949E" fontSize="8">+ OpenRouter cloud (contingência)</text>
                </g>

                {/* Rodapé explicativo do diagrama */}
                <text x="40" y="455" fill="#8B949E" fontSize="9">
                  ✓ Sem redundâncias: 1 Banco de verdade (Postgres) · 1 Cache de sessão (Redis) · 1 Backend integrador · IA com contingência
                </text>
              </svg>
            </div>
          </div>

          {/* Painel Lateral: Explicação Sem Jargões do Bloco Selecionado (5 Colunas) */}
          <div className="xl:col-span-5 bg-[#0C1017] border border-[#212A38] rounded-lg p-5 space-y-5">
            <div className="border-b border-[#1E2530] pb-3">
              <span className="text-[10px] text-[#58A6FF] font-bold uppercase tracking-wider block">
                {activeNode.role}
              </span>
              <h3 className="text-lg font-bold text-[#F0F6FC] mt-0.5">{activeNode.label}</h3>
              <span className="text-xs text-[#8B949E] font-mono">{activeNode.tech}</span>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 bg-[#111620] border border-[#212A38] rounded-md space-y-1">
                <span className="text-[10px] text-[#E30613] font-bold uppercase block">O que ele faz:</span>
                <p className="text-[#F0F6FC] font-sans leading-relaxed">{activeNode.description}</p>
              </div>

              <div className="p-3 bg-[#111620] border border-[#212A38] rounded-md space-y-1">
                <span className="text-[10px] text-[#3FB950] font-bold uppercase block">Por que ele existe (sem redundância):</span>
                <p className="text-[#C9D1D9] font-sans leading-relaxed">{activeNode.whyItExists}</p>
              </div>
            </div>

            {/* Endpoints e Variáveis */}
            <div className="space-y-2">
              <span className="text-[10px] font-bold text-[#8B949E] uppercase tracking-wider block">
                Endpoints & Rotas Principais:
              </span>
              <div className="bg-[#111620] border border-[#212A38] rounded p-2.5 space-y-1 text-[11px] font-mono text-[#7EE787]">
                {activeNode.keyEndpoints.map((ep, i) => (
                  <div key={i}>• {ep}</div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-[10px] font-bold text-[#8B949E] uppercase tracking-wider block">
                Variáveis de Configuração:
              </span>
              <div className="bg-[#111620] border border-[#212A38] rounded p-2.5 space-y-1 text-[11px] font-mono text-[#C9D1D9]">
                {Object.entries(activeNode.envVars).map(([k, v]) => (
                  <div key={k}>
                    <span className="text-[#79C0FF]">{k}</span>: <span className="text-[#A5D6FF]">{v}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ABA 2: PASSO A PASSO DA MENSAGEM */}
      {activeTab === 'flow' && (
        <div className="bg-[#0C1017] border border-[#212A38] rounded-lg p-6 space-y-6">
          <div className="border-b border-[#1E2530] pb-4">
            <span className="text-[10px] font-bold text-[#58A6FF] uppercase tracking-wider">FLUXO EM 5 ETAPAS</span>
            <h2 className="text-base font-bold text-[#F0F6FC] mt-1">
              Como uma mensagem viaja do WhatsApp do cliente até a resposta final
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            <div className="p-4 bg-[#111620] border border-[#212A38] rounded-lg space-y-2">
              <div className="w-6 h-6 rounded-full bg-[#58A6FF] text-black font-black text-xs flex items-center justify-center">1</div>
              <h4 className="text-xs font-bold text-[#F0F6FC]">Chegada no WhatsApp</h4>
              <p className="text-[11px] text-[#8B949E] font-sans">
                O cliente manda "minha internet está lenta". O webhook da Meta envia para o <strong>API Gateway (Porta 5000)</strong>.
              </p>
            </div>

            <div className="p-4 bg-[#111620] border border-[#212A38] rounded-lg space-y-2">
              <div className="w-6 h-6 rounded-full bg-[#58A6FF] text-black font-black text-xs flex items-center justify-center">2</div>
              <h4 className="text-xs font-bold text-[#F0F6FC]">Consulta ao Redis</h4>
              <p className="text-[11px] text-[#8B949E] font-sans">
                O backend bate no <strong>Redis em 1.8ms</strong> para resgatar quem é o cliente e o que ele já falou antes.
              </p>
            </div>

            <div className="p-4 bg-[#111620] border border-[#212A38] rounded-lg space-y-2">
              <div className="w-6 h-6 rounded-full bg-[#A371F7] text-black font-black text-xs flex items-center justify-center">3</div>
              <h4 className="text-xs font-bold text-[#F0F6FC]">Sistemas Claro</h4>
              <p className="text-[11px] text-[#8B949E] font-sans">
                O backend consulta o sinal do modem de fibra (GPON) e faturas nos <strong>sistemas legados da Claro</strong>.
              </p>
            </div>

            <div className="p-4 bg-[#111620] border border-[#212A38] rounded-lg space-y-2">
              <div className="w-6 h-6 rounded-full bg-[#3FB950] text-black font-black text-xs flex items-center justify-center">4</div>
              <h4 className="text-xs font-bold text-[#F0F6FC]">Geração pela IA</h4>
              <p className="text-[11px] text-[#8B949E] font-sans">
                O <strong>Qwen 2.5 (Local)</strong> monta a resposta humanizada. Se estiver offline, o <strong>OpenRouter</strong> assume.
              </p>
            </div>

            <div className="p-4 bg-[#111620] border border-[#212A38] rounded-lg space-y-2">
              <div className="w-6 h-6 rounded-full bg-[#E30613] text-white font-black text-xs flex items-center justify-center">5</div>
              <h4 className="text-xs font-bold text-[#F0F6FC]">Gravação no Postgres</h4>
              <p className="text-[11px] text-[#8B949E] font-sans">
                A resposta é enviada ao cliente e gravada no <strong>PostgreSQL</strong> para histórico definitivo e auditoria.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ABA 3: MATRIZ DE COMPONENTES */}
      {activeTab === 'table' && (
        <div className="bg-[#0C1017] border border-[#212A38] rounded-lg p-5 space-y-4">
          <div className="border-b border-[#1E2530] pb-3">
            <span className="text-[10px] text-[#8B949E] uppercase tracking-wider font-bold">MATRIZ DIRETA DE COMPONENTES</span>
            <h2 className="text-base font-bold text-[#F0F6FC]">Papel Exato de Cada Tecnologia no ONECLARO</h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono border-collapse">
              <thead>
                <tr className="border-b border-[#2A3444] text-[#8B949E]">
                  <th className="py-2.5 px-3">Componente</th>
                  <th className="py-2.5 px-3">Tecnologia</th>
                  <th className="py-2.5 px-3">Porta</th>
                  <th className="py-2.5 px-3">Função Exata</th>
                  <th className="py-2.5 px-3">É banco de dados?</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2530]">
                <tr className="hover:bg-[#111620]">
                  <td className="py-2.5 px-3 font-bold text-[#F0F6FC]">API Gateway</td>
                  <td className="py-2.5 px-3">Node Express</td>
                  <td className="py-2.5 px-3 text-[#58A6FF]">:5000</td>
                  <td className="py-2.5 px-3 text-[#C9D1D9]">Porta de entrada, segurança e autenticação JWT</td>
                  <td className="py-2.5 px-3 text-[#8B949E]">Não (Serviço)</td>
                </tr>
                <tr className="hover:bg-[#111620]">
                  <td className="py-2.5 px-3 font-bold text-[#E30613]">Backend Core</td>
                  <td className="py-2.5 px-3">FastAPI Python 3.13</td>
                  <td className="py-2.5 px-3 text-[#58A6FF]">:8000</td>
                  <td className="py-2.5 px-3 text-[#C9D1D9]">Cérebro: lógica de negócio, memória contínua e orquestração</td>
                  <td className="py-2.5 px-3 text-[#8B949E]">Não (Serviço)</td>
                </tr>
                <tr className="hover:bg-[#111620]">
                  <td className="py-2.5 px-3 font-bold text-[#58A6FF]">PostgreSQL</td>
                  <td className="py-2.5 px-3">Postgres 16 + Timescale</td>
                  <td className="py-2.5 px-3 text-[#58A6FF]">:5432</td>
                  <td className="py-2.5 px-3 text-[#C9D1D9]"><strong>Único banco permanente</strong>: clientes, faturas e auditoria</td>
                  <td className="py-2.5 px-3 text-[#3FB950] font-bold">Sim (Banco Principal)</td>
                </tr>
                <tr className="hover:bg-[#111620]">
                  <td className="py-2.5 px-3 font-bold text-[#E30613]">Redis</td>
                  <td className="py-2.5 px-3">Redis Stack 7.2</td>
                  <td className="py-2.5 px-3 text-[#58A6FF]">:6379</td>
                  <td className="py-2.5 px-3 text-[#C9D1D9]">Cache de RAM: troca rápida entre canais WhatsApp ➔ Web</td>
                  <td className="py-2.5 px-3 text-[#79C0FF]">Não (Cache volátil)</td>
                </tr>
                <tr className="hover:bg-[#111620]">
                  <td className="py-2.5 px-3 font-bold text-[#A371F7]">Sistemas Claro</td>
                  <td className="py-2.5 px-3">Amdocs CRM & Net BSS</td>
                  <td className="py-2.5 px-3 text-[#58A6FF]">:4010/:4011</td>
                  <td className="py-2.5 px-3 text-[#C9D1D9]">Sistemas corporativos já existentes na operadora</td>
                  <td className="py-2.5 px-3 text-[#8B949E]">Não (Sistemas Externos)</td>
                </tr>
                <tr className="hover:bg-[#111620]">
                  <td className="py-2.5 px-3 font-bold text-[#3FB950]">Motores de IA</td>
                  <td className="py-2.5 px-3">Qwen 2.5 + OpenRouter</td>
                  <td className="py-2.5 px-3 text-[#58A6FF]">:1234 / Cloud</td>
                  <td className="py-2.5 px-3 text-[#C9D1D9]">Geração de respostas inteligentes e humanizadas</td>
                  <td className="py-2.5 px-3 text-[#8B949E]">Não (Modelos de IA)</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
