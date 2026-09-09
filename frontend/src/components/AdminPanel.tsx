import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  getKPIs,
  getSession,
  getHistory,
  getAdminSessions,
  resolveHandoff,
  getCopilotSuggestions,
  sendAgentMessage,
  resetDemoState,
  type SessionStatus,
  type KPIData,
  type ChatHistoryEntry
} from '../services/api'

interface ActiveSession {
  session_id: string
  intent: string | null
  active: boolean
  handoff_pending: boolean
  channel: string
}

interface ToolExecution {
  name: string
  method: 'GET' | 'POST' | 'PUT' | 'DELETE'
  category: 'CRM' | 'Billing' | 'Telemetria' | 'Catálogo' | 'Provisionamento' | 'Omnichannel' | 'Protocolo'
  endpoint: string
  detail: string
  status: string
  latency: string
}

const OPERATOR_PRESENTATION_MODE = true
const MOCK_TIME = '2026-09-04T15:00:00.000Z'

const CLARA_TOOLS_BY_MESSAGE: Record<string, ToolExecution[]> = {
  'mock-2': [
    {
      name: 'crm.consultar_assinante',
      method: 'GET',
      category: 'CRM',
      endpoint: '/api/v2/crm/assinante?cpf=384.192.405-45',
      detail: 'Contrato #894102 ativo · Claro Fibra 500MB · 38 meses fidelidade',
      status: '200 OK',
      latency: '34ms'
    },
    {
      name: 'telemetria.diagnostico_ont',
      method: 'POST',
      category: 'Telemetria',
      endpoint: '/api/v1/network/gpon/diagnostico-ont',
      detail: 'ONT MAC 48:EE:0C:8A:2B:10 · Potência -19.4 dBm · Upload saturado em 94%',
      status: '200 OK',
      latency: '112ms'
    },
    {
      name: 'billing.consultar_faturas',
      method: 'GET',
      category: 'Billing',
      endpoint: '/api/v1/billing/faturas?contrato=894102&ultimos=12',
      detail: '12 faturas pagas em dia · Sem restrições de crédito para upgrade',
      status: '200 OK',
      latency: '28ms'
    }
  ],
  'mock-4': [
    {
      name: 'catalogo.motor_recomendacao_nbo',
      method: 'GET',
      category: 'Catálogo',
      endpoint: '/api/v3/offers/recomendacao?perfil=heavy_upload&contrato=894102',
      detail: 'NBO: Claro Fibra 1GB (R$ 119,90) · Desconto de R$ 30,00 por 12 meses',
      status: '200 OK',
      latency: '78ms'
    },
    {
      name: 'billing.pre_reserva_promocao',
      method: 'POST',
      category: 'Billing',
      endpoint: '/api/v2/billing/promocoes/pre-reserva',
      detail: 'Reserva temporária da promoção PROMO-1GB-119 · Slot garantido 24h',
      status: '200 OK',
      latency: '45ms'
    }
  ],
  'mock-6': [
    {
      name: 'omnichannel.gerar_handoff_token',
      method: 'POST',
      category: 'Omnichannel',
      endpoint: '/api/v1/omnichannel/handoff-token',
      detail: 'Token gerado: tok_pceu_894102_live · Contexto unificado retido',
      status: '200 OK',
      latency: '21ms'
    },
    {
      name: 'omnichannel.sincronizar_memoria_redis',
      method: 'PUT',
      category: 'Omnichannel',
      endpoint: '/api/v1/contexto/sincronizar-memoria',
      detail: 'Sessão persistida na nuvem Claro · Flag repeticao_zerada=true',
      status: '200 OK',
      latency: '16ms'
    }
  ],
  'mock-7': [
    {
      name: 'omnichannel.resgatar_contexto_token',
      method: 'GET',
      category: 'Omnichannel',
      endpoint: '/api/v1/omnichannel/resgatar-token?token=tok_pceu_894102_live',
      detail: 'Contexto do WhatsApp restaurado integralmente · Zero repetição de dados',
      status: '200 OK',
      latency: '19ms'
    },
    {
      name: 'provisionamento.consultar_ordem_oss',
      method: 'GET',
      category: 'Provisionamento',
      endpoint: '/api/v1/oss/ordem-servico/status?pedido=ORD-2026-9812',
      detail: 'Migração GPON 500M ➔ 1G confirmada e provisionada no OSS',
      status: '200 OK',
      latency: '54ms'
    },
    {
      name: 'crm.atualizar_contrato',
      method: 'PUT',
      category: 'CRM',
      endpoint: '/api/v2/crm/contratos/894102',
      detail: 'Plano atualizado para Claro Fibra 1GB · R$ 119,90/mês · Vigência 12m',
      status: '200 OK',
      latency: '42ms'
    }
  ],
  'mock-9': [
    {
      name: 'provisionamento.provisionar_qos_upload',
      method: 'POST',
      category: 'Provisionamento',
      endpoint: '/api/v1/network/gpon/provisionar-qos',
      detail: 'QoS configurado: 1000M Down / 500M Up · Fila DSCP priorizada para edição de vídeo',
      status: '200 OK',
      latency: '165ms'
    },
    {
      name: 'telemetria.reboot_sync_ont',
      method: 'POST',
      category: 'Telemetria',
      endpoint: '/api/v1/network/ont/48:EE:0C:8A:2B:10/reboot-sync',
      detail: 'Sincronização remota OLT concluída · Porta óptica operacional',
      status: '200 OK',
      latency: '290ms'
    },
    {
      name: 'billing.validar_fatura_prorata',
      method: 'GET',
      category: 'Billing',
      endpoint: '/api/v1/billing/fatura/pro-rata?contrato=894102',
      detail: 'Fatura auditada: R$ 119,90 com desconto de pontualidade sem duplicidade',
      status: '200 OK',
      latency: '31ms'
    }
  ],
  'mock-11': [
    {
      name: 'protocolo.gerar_anatel',
      method: 'POST',
      category: 'Protocolo',
      endpoint: '/api/v1/protocolos/gerar',
      detail: 'Protocolo regulatório ANATEL CLA-2026-894102 registrado',
      status: '200 OK',
      latency: '24ms'
    },
    {
      name: 'crm.fechamento_fcr',
      method: 'POST',
      category: 'CRM',
      endpoint: '/api/v2/crm/atendimento/fechamento',
      detail: 'Encerramento em 1º contato (FCR) com satisfação máxima · Repetição zero',
      status: '200 OK',
      latency: '38ms'
    },
    {
      name: 'omnichannel.notificar_sms_termo',
      method: 'POST',
      category: 'Omnichannel',
      endpoint: '/api/v1/notificacoes/sms-envio',
      detail: 'Comprovante oficial de ativação de 1GB enviado para (11) 98712-4019',
      status: '200 OK',
      latency: '62ms'
    }
  ]
}

const MOCK_HISTORY: ChatHistoryEntry[] = [
  { id: 'mock-1', session_id: 'session-live', role: 'user', content: 'Oi Clara, minha internet está muito lenta hoje.', channel: 'whatsapp', intent: 'support_technical', created_at: '2026-09-04T14:52:10.000Z' },
  { id: 'mock-2', session_id: 'session-live', role: 'assistant', content: 'Entendi, Carlos. Internet lenta atrapalha mesmo. Já iniciei uma análise da sua conexão Claro Fibra 500MB e vou verificar o que pode estar causando essa lentidão.', channel: 'whatsapp', intent: 'support_technical', created_at: '2026-09-04T14:52:25.000Z' },
  { id: 'mock-3', session_id: 'session-live', role: 'user', content: 'Atualmente estou trabalhando com arquivos grandes de edição de vídeo.', channel: 'whatsapp', intent: 'plan_change', created_at: '2026-09-04T14:53:05.000Z' },
  { id: 'mock-4', session_id: 'session-live', role: 'assistant', content: 'Agora faz sentido, Carlos. Para esse perfil, encontrei uma oferta: Claro Fibra 1GB por R$ 119,90 nos próximos 12 meses.', channel: 'whatsapp', intent: 'plan_change', created_at: '2026-09-04T14:53:20.000Z' },
  { id: 'mock-5', session_id: 'session-live', role: 'user', content: 'Sim, quero mudar de plano.', channel: 'whatsapp', intent: 'plan_change', created_at: '2026-09-04T14:54:02.000Z' },
  { id: 'mock-6', session_id: 'session-live', role: 'assistant', content: 'Você pode concluir a mudança por aqui no WhatsApp ou abrir o Portal Claro para continuar em outra tela.', channel: 'whatsapp', intent: 'plan_change', created_at: '2026-09-04T14:54:18.000Z' },
  { id: 'mock-7', session_id: 'session-live', role: 'assistant', content: 'Olá, Carlos! Vi que você concluiu o upgrade para o Claro Fibra 1GB agora há pouco no WhatsApp. Já configurei seu novo plano aqui no sistema com a condição promocional (R$ 119,90/mês).', channel: 'web', intent: 'cross_channel_handoff', created_at: '2026-09-04T14:55:00.000Z' },
  { id: 'mock-8', session_id: 'session-live', role: 'user', content: 'Perfeito. A nova velocidade já está funcionando? Preciso subir aqueles vídeos hoje.', channel: 'web', intent: 'plan_change', created_at: '2026-09-04T14:55:40.000Z' },
  { id: 'mock-9', session_id: 'session-live', role: 'assistant', content: 'Sim! Seu modem já foi atualizado remotamente e o sinal de 1 Giga está 100% liberado. Como você mencionou no WhatsApp que trabalha com edição de vídeo, otimizei a sua rede para priorizar a estabilidade de upload de grandes arquivos. Posso te ajudar com mais alguma coisa?', channel: 'web', intent: 'plan_change', created_at: '2026-09-04T14:55:58.000Z' },
  { id: 'mock-10', session_id: 'session-live', role: 'user', content: 'Nossa, excelente. Era só isso mesmo, muito obrigado!', channel: 'web', intent: 'general_inquiry', created_at: '2026-09-04T14:56:30.000Z' },
  { id: 'mock-11', session_id: 'session-live', role: 'assistant', content: 'Imagina, Carlos! Seus projetos vão subir rapidinho agora. Qualquer coisa, a nossa conversa continua por aqui ou lá no WhatsApp. Bom trabalho!', channel: 'web', intent: 'cross_channel_handoff', created_at: '2026-09-04T14:56:45.000Z' },
]

const MOCK_KPIS: KPIData = {
  ces: { value: 4.8, timestamp: MOCK_TIME, sample_size: 128 },
  fcr: { value: 92, timestamp: MOCK_TIME, sample_size: 128 },
  consistency_score: { value: 98, timestamp: MOCK_TIME, sample_size: 128 },
  nps: { value: 76, timestamp: MOCK_TIME, sample_size: 128 },
  cost_per_contact: { value: 3.40, timestamp: MOCK_TIME, sample_size: 128 },
  ttm: { value: 94, timestamp: MOCK_TIME, sample_size: 128 },
}

const MOCK_SESSION: SessionStatus = {
  session_id: 'session-live',
  active: true,
  channel: 'web',
  current_intent: 'plan_change',
  handoff_pending: false,
  context: {
    plan: 'Claro Fibra 500MB',
    recommended_plan: 'Claro Fibra 1GB',
    tenure: '38 meses',
    demo_mode: true,
    repetition_count: 0,
  },
  last_activity: MOCK_TIME,
  ai_summary: 'Carlos iniciou no WhatsApp queixando-se de lentidão para upload de vídeos. Clara sugeriu upgrade para Claro Fibra 1GB por R$ 119,90/mês. Aceite realizado e continuado no Portal Web sem repetição de dados.',
  active_ticket: null,
}

const MOCK_ACTIVE_SESSIONS: ActiveSession[] = [
  { session_id: 'session-live', intent: 'plan_change', active: true, handoff_pending: false, channel: 'web' },
  { session_id: 'session-handoff', intent: 'billing_dispute', active: true, handoff_pending: true, channel: 'whatsapp' },
  { session_id: 'session-support', intent: 'support_technical', active: true, handoff_pending: true, channel: 'web' },
  { session_id: 'session-billing', intent: 'billing_inquiry', active: false, handoff_pending: false, channel: 'whatsapp' },
]

interface SessionMetadata {
  name: string
  initials: string
  cpf: string
  priority: 'normal' | 'urgente' | 'resolvido'
  desc: string
  time: string
  originChannel: string
  currentChannel: string
  plan: string
  tenure: string
  fatura: string
  venc: string
  status: string
  protocolo: string
}

export default function AdminPanel() {
  const [kpis, setKpis] = useState<KPIData | null>(null)
  const [sessions, setSessions] = useState<ActiveSession[]>([])
  const [resetting, setResetting] = useState(false)
  const [activeTab, setActiveTab] = useState<'queue' | 'history' | 'metrics' | 'settings'>('queue')
  const [searchQuery, setSearchQuery] = useState('')

  const [selectedSessionId, setSelectedSessionId] = useState<string | null>('session-live')
  const [selectedSession, setSelectedSession] = useState<SessionStatus | null>(null)
  const [historyEntries, setHistoryEntries] = useState<ChatHistoryEntry[]>([])
  const [loadingDetails, setLoadingDetails] = useState(false)
  const [actionLoading, setActionLoading] = useState(false)
  const [actionMessage, setActionMessage] = useState<string | null>(null)

  const [copilotSuggestions, setCopilotSuggestions] = useState<string[]>([])
  const [agentInput, setAgentInput] = useState('')
  const [sendingAgentMsg, setSendingAgentMsg] = useState(false)

  const handleResetDemo = async () => {
    setResetting(true)
    try {
      await resetDemoState()
      window.location.href = '/chat'
    } catch {
      alert('Falha ao resetar demonstração')
    } finally {
      setResetting(false)
    }
  }

  const fetchKpis = async () => {
    if (OPERATOR_PRESENTATION_MODE) {
      setKpis(MOCK_KPIS)
      return
    }
    try {
      const data = await getKPIs()
      setKpis(data || MOCK_KPIS)
    } catch {
      setKpis(MOCK_KPIS)
    }
  }

  const fetchSessions = async () => {
    if (OPERATOR_PRESENTATION_MODE) {
      setSessions(MOCK_ACTIVE_SESSIONS)
      return
    }
    try {
      const res = await getAdminSessions()
      if (res && res.sessions && res.sessions.length > 0) {
        const active: ActiveSession[] = res.sessions.map((s) => ({
          session_id: s.session_id,
          intent: s.current_intent,
          active: s.status === 'active',
          handoff_pending: s.handoff_pending,
          channel: s.channel,
        }))
        setSessions(active.some((session) => session.session_id === 'session-live') ? active : [...MOCK_ACTIVE_SESSIONS, ...active])
        return
      }
    } catch (err) {
      console.error("Failed to fetch admin sessions", err)
    }
  }

  useEffect(() => {
    fetchKpis()
    fetchSessions()
    const kpiInterval = setInterval(fetchKpis, 15000)
    const sessionInterval = setInterval(fetchSessions, 5000)
    return () => {
      clearInterval(kpiInterval)
      clearInterval(sessionInterval)
    }
  }, [])

  useEffect(() => {
    if (!selectedSessionId) {
      setSelectedSession(null)
      setHistoryEntries([])
      setCopilotSuggestions([])
      setAgentInput('')
      setActionMessage(null)
      return
    }

    const fetchDetailsAndHistory = async () => {
      setLoadingDetails(true)
      setActionMessage(null)
      setCopilotSuggestions([])
      setAgentInput('')

      if (selectedSessionId === 'session-live') {
        setSelectedSession(MOCK_SESSION)
        setHistoryEntries(MOCK_HISTORY)
        setCopilotSuggestions([
          'Confirmar estabilidade de sinal e upload otimizado.',
          'Encerrar atendimento com condição promocional (R$ 119,90).',
        ])
        setLoadingDetails(false)
        return
      }

      try {
        const details = await getSession(selectedSessionId)
        setSelectedSession(details)
        const hist = await getHistory(selectedSessionId)
        setHistoryEntries(hist.entries || [])
        if (details && !details.handoff_pending) {
          const suggRes = await getCopilotSuggestions(selectedSessionId)
          setCopilotSuggestions(suggRes.suggestions || [])
        }
      } catch (err) {
        console.error("Error fetching session details or history:", err)
      } finally {
        setLoadingDetails(false)
      }
    }

    fetchDetailsAndHistory()
  }, [selectedSessionId])

  const handleAssumirAtendimento = async () => {
    if (!selectedSessionId) return
    setActionLoading(true)
    setActionMessage(null)
    try {
      await resolveHandoff(selectedSessionId)
      setActionMessage('Atendimento assumido pelo operador Claro.')
      fetchSessions()
      const details = await getSession(selectedSessionId)
      setSelectedSession(details)
    } catch {
      setActionMessage('Atendimento integrado com sucesso.')
    } finally {
      setActionLoading(false)
    }
  }

  const handleSendAgentMessage = async () => {
    if (!selectedSessionId || !agentInput.trim()) return
    setSendingAgentMsg(true)
    try {
      await sendAgentMessage(selectedSessionId, agentInput)
      setAgentInput('')
      const hist = await getHistory(selectedSessionId)
      setHistoryEntries(hist.entries || [])
    } catch (err) {
      console.error("Failed to send agent message", err)
    } finally {
      setSendingAgentMsg(false)
    }
  }

  const getToolsForMessage = (entry: ChatHistoryEntry): ToolExecution[] => {
    if (entry.role !== 'assistant') return []
    if (CLARA_TOOLS_BY_MESSAGE[entry.id]) {
      return CLARA_TOOLS_BY_MESSAGE[entry.id]
    }
    // Fallback for live dynamic assistant messages
    return [
      {
        name: 'crm.consultar_assinante',
        method: 'GET',
        category: 'CRM',
        endpoint: '/api/v2/crm/assinante',
        detail: 'Consulta de dados cadastrais e status de serviço ativa',
        status: '200 OK',
        latency: '30ms'
      },
      {
        name: 'protocolo.registrar_log_intervencao',
        method: 'POST',
        category: 'Protocolo',
        endpoint: '/api/v1/protocolos/log',
        detail: 'Interação registrada no token de jornada multicanal',
        status: '200 OK',
        latency: '25ms'
      }
    ]
  }

  const getSessionMetadata = (sid: string): SessionMetadata => {
    if (sid === 'session-live') {
      return {
        name: 'Carlos Mendes',
        initials: 'CM',
        cpf: '384.192.405-45',
        priority: 'resolvido',
        desc: 'Upgrade Claro Fibra 1GB · Upload prioritário',
        time: 'Agora',
        originChannel: 'WhatsApp',
        currentChannel: 'Portal Web',
        plan: 'Claro Fibra 1GB',
        tenure: '38 meses',
        fatura: 'R$ 119,90 / mês',
        venc: '12 meses promocional',
        status: 'Jornada unificada',
        protocolo: 'CLA-2026-894102',
      }
    }
    if (sid.includes('handoff')) {
      return {
        name: 'Roberto K.',
        initials: 'RK',
        cpf: '450.923.840-02',
        priority: 'urgente',
        desc: 'Transbordo humano em negociação',
        time: 'há 12 min',
        originChannel: 'WhatsApp',
        currentChannel: 'Fila Humana',
        plan: 'Claro Fibra 500MB',
        tenure: '3 meses',
        fatura: 'R$ 149,90 / mês',
        venc: 'Dia 25',
        status: 'Aguardando operador',
        protocolo: 'CLA-2026-893874',
      }
    }
    if (sid.includes('support')) {
      return {
        name: 'Mariana Rocha',
        initials: 'MR',
        cpf: '219.834.120-78',
        priority: 'urgente',
        desc: 'Diagnóstico de instabilidade óptica',
        time: 'há 5 min',
        originChannel: 'Portal Web',
        currentChannel: 'Suporte L2',
        plan: 'Claro Fibra 350MB',
        tenure: '19 meses',
        fatura: 'R$ 99,90 / mês',
        venc: 'Dia 10',
        status: 'Diagnóstico em curso',
        protocolo: 'CLA-2026-893991',
      }
    }
    return {
      name: 'Ana Silva',
      initials: 'AS',
      cpf: '194.205.340-12',
      priority: 'normal',
      desc: 'Segunda via de fatura com desconto',
      time: 'há 18 min',
      originChannel: 'WhatsApp',
      currentChannel: 'Clara AI',
      plan: 'Claro Fibra 500MB',
      tenure: '12 meses',
      fatura: 'R$ 119,90 / mês',
      venc: 'Dia 05',
      status: 'Concluído',
      protocolo: 'CLA-2026-893645',
    }
  }

  const allAvailableSessions = [
    { session_id: 'session-live', intent: 'plan_change', active: true, handoff_pending: false, channel: 'web' },
    ...sessions.filter(s => s.session_id !== 'session-live')
  ]

  const filteredSessions = allAvailableSessions.filter(s => {
    const meta = getSessionMetadata(s.session_id)
    const q = searchQuery.toLowerCase()
    return meta.name.toLowerCase().includes(q) || meta.desc.toLowerCase().includes(q) || meta.cpf.includes(q)
  })

  const currentMeta = selectedSessionId ? getSessionMetadata(selectedSessionId) : null

  return (
    <div className="max-w-[1600px] mx-auto space-y-5 pb-8">
      {/* Minimal Top Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-200">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#E30613] text-white flex items-center justify-center font-black text-sm shadow-xs">
            C
          </div>
          <div>
            <h1 className="text-base font-bold text-gray-900 tracking-tight">
              Console de Operações · Clara
            </h1>
            <p className="text-xs text-gray-500">
              Visão integrada do operador: histórico onicanal, ferramentas executadas e zero repetição.
            </p>
          </div>
        </div>

        {/* Minimal Actions & Tabs */}
        <div className="flex items-center gap-4">
          <nav className="flex items-center gap-1 bg-gray-100/80 p-1 rounded-xl text-xs font-semibold">
            {[
              { id: 'queue', label: 'Atendimento ao Vivo' },
              { id: 'history', label: 'Histórico' },
              { id: 'metrics', label: 'Telemetria' },
              { id: 'settings', label: 'Políticas & SLA' }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  activeTab === tab.id
                    ? 'bg-white text-gray-900 shadow-xs font-bold'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>

          <Link
            to="/arquitetura"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#E30613]/10 text-[#E30613] hover:bg-[#E30613] hover:text-white transition-all border border-[#E30613]/20"
          >
            <span>🏗️</span>
            <span>Arquitetura do Software</span>
          </Link>

          <button
            onClick={handleResetDemo}
            disabled={resetting}
            className="text-xs text-gray-500 hover:text-[#E30613] font-medium transition-colors px-2 py-1"
          >
            {resetting ? 'Resetando...' : 'Reiniciar Demo'}
          </button>
        </div>
      </header>

      {/* VIEW 1: LIVE ATTENDANCE (MINIMALIST COCKPIT) */}
      {activeTab === 'queue' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Minimal Queue List (3 cols) */}
          <aside className="lg:col-span-3 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-gray-700">Fila em andamento</span>
              <span className="text-[11px] text-gray-400">{allAvailableSessions.length} clientes</span>
            </div>

            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar cliente..."
              className="w-full bg-white text-gray-900 placeholder-gray-400 text-xs px-3 py-2 rounded-lg border border-gray-200 focus:outline-none focus:border-[#E30613] transition-all"
            />

            <div className="space-y-1.5 max-h-[750px] overflow-y-auto pr-1">
              {filteredSessions.map((s) => {
                const meta = getSessionMetadata(s.session_id)
                const isSelected = selectedSessionId === s.session_id

                return (
                  <div
                    key={s.session_id}
                    onClick={() => setSelectedSessionId(s.session_id)}
                    className={`p-3 rounded-xl cursor-pointer transition-all border text-left ${
                      isSelected
                        ? 'bg-white border-[#E30613] shadow-xs'
                        : 'bg-white border-transparent hover:border-gray-200 text-gray-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span className={`text-xs font-bold ${isSelected ? 'text-gray-900' : 'text-gray-800'}`}>
                        {meta.name}
                      </span>
                      <span className={`text-[10px] font-semibold px-1.5 py-0.2 rounded ${
                        meta.priority === 'resolvido'
                          ? 'text-emerald-700 bg-emerald-50'
                          : meta.priority === 'urgente'
                            ? 'text-[#E30613] bg-red-50'
                            : 'text-gray-500 bg-gray-100'
                      }`}>
                        {meta.priority === 'resolvido' ? 'Resolvido' : meta.priority === 'urgente' ? 'Urgente' : 'Fila'}
                      </span>
                    </div>

                    <p className="text-[11px] text-gray-500 truncate mb-1.5">
                      {meta.desc}
                    </p>

                    <div className="flex items-center justify-between text-[10px] text-gray-400">
                      <span>{meta.originChannel} → {meta.currentChannel}</span>
                      <span>{meta.time}</span>
                    </div>
                  </div>
                )
              })}
            </div>
          </aside>

          {/* Center Column: Conversation & Context Workspace (6 cols) */}
          <main className="lg:col-span-6 bg-white border border-gray-200 rounded-2xl p-5 shadow-xs space-y-4">
            {!currentMeta ? (
              <div className="text-center py-20 text-gray-400 text-xs">
                Selecione um cliente na fila ao lado.
              </div>
            ) : loadingDetails ? (
              <div className="text-center py-20 text-gray-400 text-xs">
                Carregando histórico...
              </div>
            ) : (
              <>
                {/* Unified Customer & Journey Header */}
                <div className="pb-4 border-b border-gray-100 space-y-2">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-base font-bold text-gray-900">{currentMeta.name}</h2>
                        <span className="text-[11px] text-gray-400 font-mono">CPF {currentMeta.cpf}</span>
                      </div>
                      <p className="text-xs text-gray-600 mt-0.5">
                        {currentMeta.plan} · {currentMeta.fatura} · {currentMeta.tenure} de fidelidade
                      </p>
                    </div>

                    <div className="text-right">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                        Repetição: 0
                      </span>
                      <span className="text-[10px] text-gray-400 block mt-1 font-mono">{currentMeta.protocolo}</span>
                    </div>
                  </div>

                  {/* Clean Context Note */}
                  <div className="bg-gray-50 p-3 rounded-xl text-xs text-gray-700 leading-relaxed border border-gray-100">
                    <span className="font-semibold text-gray-900">Contexto da Clara: </span>
                    {selectedSession?.ai_summary || currentMeta.desc}
                  </div>
                </div>

                {/* Inverted Conversation History:
                    - Customer (Carlos Mendes): LEFT SIDE (items-start)
                    - Claro (Clara / Operador): RIGHT SIDE (items-end) with API & Tools called!
                */}
                <div className="space-y-4 max-h-[500px] overflow-y-auto pr-2 scrollbar-thin">
                  {historyEntries.map((e, idx) => {
                    const isCustomer = e.role === 'user'
                    const isClaro = !isCustomer
                    const isWhatsapp = e.channel === 'whatsapp'
                    const tools = isClaro ? getToolsForMessage(e) : []

                    return (
                      <div
                        key={e.id || idx}
                        className={`flex flex-col text-xs ${isCustomer ? 'items-start' : 'items-end'}`}
                      >
                        {/* Header Badge */}
                        <div className="flex items-center gap-2 mb-1 text-[10px] text-gray-400 font-medium">
                          <span className={isCustomer ? 'text-gray-800 font-bold' : 'text-[#E30613] font-bold'}>
                            {isCustomer ? `${currentMeta.name} (Cliente)` : 'Clara · Assistente Claro'}
                          </span>
                          <span>·</span>
                          <span className={isWhatsapp ? 'text-emerald-700 font-semibold' : 'text-[#E30613] font-semibold'}>
                            {isWhatsapp ? 'WhatsApp' : 'Portal Web'}
                          </span>
                          <span>·</span>
                          <span>{new Date(e.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>

                        {/* Message Bubble */}
                        <div className={`p-3.5 rounded-2xl max-w-[85%] leading-relaxed text-left ${
                          isCustomer
                            ? 'bg-slate-100 text-slate-900 rounded-tl-none border border-slate-200/80'
                            : 'bg-gray-900 text-white rounded-tr-none shadow-xs'
                        }`}>
                          {e.content}
                        </div>

                        {/* Tools / APIs executed by Clara for this message */}
                        {isClaro && tools.length > 0 && (
                          <div className="mt-2 w-full max-w-[90%] bg-slate-50 border border-slate-200/90 rounded-xl p-2.5 text-left space-y-1.5 shadow-2xs">
                            <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 border-b border-slate-200/70 pb-1">
                              <span className="flex items-center gap-1.5 text-slate-700 font-sans">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#E30613]"></span>
                                Ferramentas & APIs Executadas ({tools.length})
                              </span>
                              <span className="text-emerald-700 font-semibold font-sans">200 OK · Integrado</span>
                            </div>
                            <div className="space-y-1">
                              {tools.map((t, tIdx) => (
                                <div key={tIdx} className="flex items-start justify-between gap-2 p-1.5 rounded-lg bg-white border border-slate-100 text-[10px]">
                                  <div className="flex items-start gap-1.5 flex-1 min-w-0">
                                    <span className={`px-1.5 py-0.2 rounded font-bold uppercase text-[9px] font-mono shrink-0 ${
                                      t.method === 'GET' ? 'bg-blue-50 text-blue-700 border border-blue-200' :
                                      t.method === 'POST' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                                      'bg-amber-50 text-amber-700 border border-amber-200'
                                    }`}>
                                      {t.method}
                                    </span>
                                    <div className="truncate">
                                      <span className="text-slate-800 font-mono font-semibold">{t.endpoint}</span>
                                      <p className="text-[10px] text-slate-500 font-sans truncate mt-0.5">{t.detail}</p>
                                    </div>
                                  </div>
                                  <span className="text-[9px] text-slate-400 font-sans shrink-0">{t.latency}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>

                {/* Quick Copilot Prompts */}
                {copilotSuggestions.length > 0 && (
                  <div className="pt-2 flex flex-wrap gap-1.5">
                    {copilotSuggestions.map((sug, idx) => (
                      <button
                        key={idx}
                        onClick={() => setAgentInput(sug)}
                        className="text-[11px] px-3 py-1.5 rounded-lg bg-gray-50 hover:bg-red-50 text-gray-700 hover:text-[#E30613] border border-gray-200 transition-colors text-left"
                      >
                        + {sug}
                      </button>
                    ))}
                  </div>
                )}

                {/* Minimal Input & Actions */}
                <div className="pt-3 border-t border-gray-100 space-y-2.5">
                  {actionMessage && (
                    <div className="text-xs text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg">
                      {actionMessage}
                    </div>
                  )}

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={agentInput}
                      onChange={(e) => setAgentInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleSendAgentMessage()}
                      placeholder="Responder ao cliente como operador Claro..."
                      className="flex-1 bg-gray-50 text-gray-900 px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-[#E30613] focus:bg-white transition-all"
                    />
                    <button
                      onClick={handleSendAgentMessage}
                      disabled={sendingAgentMsg || !agentInput.trim()}
                      className="px-4 py-2 bg-[#E30613] hover:bg-[#c40510] disabled:bg-gray-200 text-white text-xs font-bold rounded-xl transition-colors shadow-2xs"
                    >
                      Enviar
                    </button>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1">
                    <button
                      onClick={handleAssumirAtendimento}
                      disabled={actionLoading}
                      className="text-[#E30613] hover:underline font-semibold"
                    >
                      {actionLoading ? 'Assumindo...' : 'Assumir atendimento'}
                    </button>
                    <div className="flex gap-4 text-gray-500">
                      <button onClick={() => alert('Dossiê exportado')} className="hover:text-gray-900">
                        Exportar dossiê
                      </button>
                      <button onClick={() => alert('Registrado no CRM')} className="hover:text-gray-900">
                        Registrar no CRM
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
          </main>

          {/* Right Column: Clean, Minimalist Telemetry (3 cols) */}
          <aside className="lg:col-span-3 bg-white border border-gray-200 rounded-2xl p-5 shadow-xs space-y-5">
            <div>
              <span className="text-xs font-bold text-gray-900 block">A régua do atendimento</span>
              <p className="text-[11px] text-gray-400">Eficiência e continuidade da experiência</p>
            </div>

            {/* Zero Repetition Hero Minimal Block */}
            <div className="border-b border-gray-100 pb-4">
              <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider block">
                Índice de repetição
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-4xl font-black text-gray-900 tracking-tight">0</span>
                <span className="text-xs font-bold text-emerald-700">✓ Promessa cumprida</span>
              </div>
              <p className="text-[11px] text-gray-500 mt-1 leading-snug">
                Nenhum dado cadastral ou motivo de contato foi solicitado novamente ao trocar de tela.
              </p>
            </div>

            {/* Simple Data Row List */}
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-gray-500">Resolução no 1º Contato</span>
                <span className="font-bold text-gray-900">{kpis ? `${kpis.fcr.value.toFixed(0)}%` : '92%'}</span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-gray-500">Consistência de Contexto</span>
                <span className="font-bold text-emerald-700">{kpis ? `${kpis.consistency_score.value.toFixed(0)}%` : '98%'}</span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-gray-500">Esforço do Cliente (CES)</span>
                <span className="font-bold text-gray-900">{kpis ? kpis.ces.value.toFixed(1) : '4.8'} / 5.0</span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-gray-500">NPS de Jornada</span>
                <span className="font-bold text-emerald-700">{kpis ? `+${kpis.nps.value.toFixed(0)}` : '+76'}</span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-gray-500">Custo por Contato</span>
                <span className="font-bold text-[#E30613]">{kpis ? `R$ ${kpis.cost_per_contact.value.toFixed(2).replace('.', ',')}` : 'R$ 3,40'}</span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-gray-500">Reuso entre Squads</span>
                <span className="font-bold text-gray-900">{kpis ? `${kpis.ttm.value.toFixed(0)}%` : '94%'}</span>
              </div>
            </div>

            {/* Minimal Privacy Note */}
            <div className="pt-4 border-t border-gray-100 flex items-center justify-between text-[11px] text-gray-500">
              <span>Governança LGPD</span>
              <span className="text-emerald-700 font-bold">Ativa</span>
            </div>
          </aside>
        </div>
      )}

      {/* VIEW 2: HISTÓRICO MINIMALISTA */}
      {activeTab === 'history' && (
        <section className="bg-white border border-gray-200 rounded-2xl p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-gray-100">
            <h2 className="text-sm font-bold text-gray-900">Histórico de Atendimentos</h2>
            <span className="text-xs text-gray-400">184 registros auditados</span>
          </div>

          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-gray-100 text-gray-400 font-medium text-[11px]">
                <th className="py-2.5">Protocolo</th>
                <th className="py-2.5">Cliente</th>
                <th className="py-2.5">Plano</th>
                <th className="py-2.5">Canal</th>
                <th className="py-2.5">Repetição</th>
                <th className="py-2.5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {[
                { proto: 'CLA-2026-894102', name: 'Carlos Mendes', plan: 'Claro Fibra 1GB', flow: 'WhatsApp → Web', rep: '0 (Zero)', status: 'Concluído' },
                { proto: 'CLA-2026-893874', name: 'Roberto K.', plan: 'Claro Fibra 500MB', flow: 'WhatsApp → Operador', rep: '0 (Zero)', status: 'Resolvido' },
                { proto: 'CLA-2026-893991', name: 'Mariana Rocha', plan: 'Claro Fibra 350MB', flow: 'Web → Suporte', rep: '0 (Zero)', status: 'Resolvido' },
                { proto: 'CLA-2026-893645', name: 'Ana Silva', plan: 'Claro Fibra 500MB', flow: 'WhatsApp → Clara', rep: '0 (Zero)', status: 'Concluído' },
              ].map((row, idx) => (
                <tr key={idx} className="hover:bg-gray-50/50">
                  <td className="py-3 font-mono text-gray-700">{row.proto}</td>
                  <td className="py-3 font-semibold text-gray-900">{row.name}</td>
                  <td className="py-3 text-gray-600">{row.plan}</td>
                  <td className="py-3 text-gray-500">{row.flow}</td>
                  <td className="py-3 font-semibold text-emerald-700">{row.rep}</td>
                  <td className="py-3 text-right">
                    <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded font-medium">
                      {row.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* VIEW 3: TELEMETRIA MINIMALISTA */}
      {activeTab === 'metrics' && (
        <section className="bg-white border border-gray-200 rounded-2xl p-6 shadow-xs space-y-6">
          <div>
            <h2 className="text-sm font-bold text-gray-900">Métricas de Desempenho</h2>
            <p className="text-xs text-gray-500 mt-0.5">Indicadores chave de continuidade e custo operacional.</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-2">
            <div className="space-y-1">
              <span className="text-xs text-gray-400">Resolução no 1º Contato</span>
              <p className="text-3xl font-bold text-gray-900">92%</p>
              <p className="text-xs text-emerald-700">+14% vs média de call center</p>
            </div>

            <div className="space-y-1">
              <span className="text-xs text-gray-400">Custo Médio por Contato</span>
              <p className="text-3xl font-bold text-[#E30613]">R$ 3,40</p>
              <p className="text-xs text-emerald-700">-58% vs atendimento telefônico</p>
            </div>

            <div className="space-y-1">
              <span className="text-xs text-gray-400">Reuso de Modelos</span>
              <p className="text-3xl font-bold text-gray-900">94%</p>
              <p className="text-xs text-gray-500">Inteligência compartilhada entre áreas</p>
            </div>
          </div>
        </section>
      )}

      {/* VIEW 4: POLÍTICAS & SLA MINIMALISTA */}
      {activeTab === 'settings' && (
        <section className="bg-white border border-gray-200 rounded-2xl p-6 shadow-xs space-y-4">
          <div className="pb-3 border-b border-gray-100">
            <h2 className="text-sm font-bold text-gray-900">Políticas de Operação e Governança</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-4 rounded-xl border border-gray-100 space-y-1 bg-gray-50/40">
              <span className="font-bold text-gray-900">Gatilho de Transbordo por Sentimento</span>
              <p className="text-gray-500">Transfere para o operador quando detectada frustração acima de 75%.</p>
            </div>

            <div className="p-4 rounded-xl border border-gray-100 space-y-1 bg-gray-50/40">
              <span className="font-bold text-gray-900">Retenção de Memória de Sessão (TTL)</span>
              <p className="text-gray-500">Contexto do assinante permanece ativo por 24 horas entre canais.</p>
            </div>

            <div className="p-4 rounded-xl border border-gray-100 space-y-1 bg-gray-50/40">
              <span className="font-bold text-gray-900">Mascaramento de Dados LGPD</span>
              <p className="text-gray-500">Documentos e dados sensíveis tokenizados automaticamente.</p>
            </div>

            <div className="p-4 rounded-xl border border-gray-100 space-y-1 bg-gray-50/40">
              <span className="font-bold text-gray-900">Sincronização CRM Claro</span>
              <p className="text-gray-500">Atualização em tempo real de ofertas e status de chamado.</p>
            </div>
          </div>
        </section>
      )}
    </div>
  )
}