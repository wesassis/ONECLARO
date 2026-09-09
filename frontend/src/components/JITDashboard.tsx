import { useState, useEffect, useMemo } from 'react'
import { getSession, sendMessage, getHistory, resetDemoState, continuePresentationInPortal, activatePresentationPlan, isPresentationPlanActivated, type SessionStatus, type ChatHistoryEntry } from '../services/api'
import { useNavigate } from 'react-router-dom'
import SupportCard from './cards/SupportCard'
import BillingCard from './cards/BillingCard'
import HandoffCard from './cards/HandoffCard'
import GeneralCard from './cards/GeneralCard'

const PRE_FILLED_QUESTION_1 = 'Perfeito. A nova velocidade já está funcionando? Preciso subir aqueles vídeos hoje.'
const PRE_FILLED_QUESTION_2 = 'Nossa, excelente. Era só isso mesmo, muito obrigado!'

const waitForAiResponse = (duration = 2800 + Math.floor(Math.random() * 2201)) => {
  return new Promise((resolve) => setTimeout(resolve, duration))
}

interface Props {
  sessionId: string
  view?: 'cliente' | 'demo'
}

export default function JITDashboard({ sessionId, view = 'demo' }: Props) {
  const navigate = useNavigate()
  const isCliente = view === 'cliente'
  const [session, setSession] = useState<SessionStatus | null>(null)
  const [history, setHistory] = useState<ChatHistoryEntry[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [isThinking, setIsThinking] = useState(false)
  const [thinkingLabel, setThinkingLabel] = useState('Clara está pensando...')
  const [initialLoading, setInitialLoading] = useState(true)
  const [resetting, setResetting] = useState(false)
  const [planActivated, setPlanActivated] = useState(isPresentationPlanActivated())

  const handleReset = async () => {
    setResetting(true)
    try {
      await resetDemoState()
      window.location.href = '/chat'
    } catch {
      window.location.reload()
    }
  }

  const fetchSessionAndHistory = async () => {
    try {
      const data = await getSession(sessionId)
      setSession(data)
      
      const hist = await getHistory(sessionId)
      setHistory(hist.entries || [])
    } catch {
      setSession(null)
      setHistory([])
    } finally {
      setInitialLoading(false)
    }
  }

  useEffect(() => {
    fetchSessionAndHistory()
    const interval = setInterval(fetchSessionAndHistory, 2000)
    return () => clearInterval(interval)
  }, [sessionId])

  useEffect(() => {
    if (!isCliente || sessionId !== 'session-live') return
    const startPortalContinuation = async () => {
      if (localStorage.getItem('clara-presentation-open-portal') !== 'true') return
      const current = await getSession(sessionId)
      if (Number(current.context?.demo_stage || 0) === 4) {
        setIsThinking(true)
        setThinkingLabel('Clara está recuperando o contexto...')
        const phaseTimer = window.setTimeout(() => setThinkingLabel('Clara está validando a memória da conversa...'), 900)
        const responseTimer = window.setTimeout(() => setThinkingLabel('Clara está preparando a continuidade...'), 1900)
        try {
          await waitForAiResponse()
          const continued = continuePresentationInPortal(sessionId)
          await fetchSessionAndHistory()
          if (continued) setInput(PRE_FILLED_QUESTION_1)
        } finally {
          window.clearTimeout(phaseTimer)
          window.clearTimeout(responseTimer)
          setIsThinking(false)
          setThinkingLabel('Clara está pensando...')
        }
      }
    }
    const handlePortalRequest = () => startPortalContinuation().catch(() => {})
    window.addEventListener('clara:presentation-portal-requested', handlePortalRequest)
    if (localStorage.getItem('clara-presentation-open-portal') === 'true') {
      startPortalContinuation().catch(() => {})
    }
    return () => window.removeEventListener('clara:presentation-portal-requested', handlePortalRequest)
  }, [isCliente, sessionId])

  const handleSend = async () => {
    if (!input.trim()) return
    setLoading(true)
    setIsThinking(true)
    setThinkingLabel('Clara está analisando o contexto...')
    const phaseTimer = window.setTimeout(() => setThinkingLabel('Clara está consultando o contexto do cliente...'), 900)
    const responseTimer = window.setTimeout(() => setThinkingLabel('Clara está preparando a resposta...'), 1900)
    try {
      const isPreFilled = input.trim() === PRE_FILLED_QUESTION_1 || input.trim() === PRE_FILLED_QUESTION_2
      await waitForAiResponse(isPreFilled ? 2000 : undefined)
      await sendMessage(sessionId, 'web', input)
      if (input.trim() === PRE_FILLED_QUESTION_1) {
        setInput(PRE_FILLED_QUESTION_2)
      } else {
        setInput('')
      }
      await fetchSessionAndHistory()
    } finally {
      window.clearTimeout(phaseTimer)
      window.clearTimeout(responseTimer)
      setIsThinking(false)
      setThinkingLabel('Clara está pensando...')
      setLoading(false)
    }
  }

  const handlePlanAcceptance = () => {
    activatePresentationPlan()
    setPlanActivated(true)
    navigate('/perfil')
  }

  const intent = session?.current_intent
  const ctx = (session?.context || {}) as Record<string, any>
  const billingCtx = ctx['billing_context'] as { value?: number; due_date?: string; barcode?: string; status?: string } | undefined
  const historyChannels = Array.from(new Set(history.map((e) => e.channel).filter(Boolean)))
  const crossChannel = historyChannels.length > 1
  const sourceChannel = historyChannels.length > 0 ? historyChannels[0] : null
  const currentChannel = session?.channel
  const shouldShowContinuityBanner = crossChannel && sourceChannel && sourceChannel !== currentChannel
  const portalPresentation = isCliente && sessionId === 'session-live'
  const visibleHistory = portalPresentation
    ? history.filter((entry) => entry.channel === 'web')
    : history

  const handleBillingAction = async (action: 'copy' | 'review') => {
    if (action === 'copy' && billingCtx?.barcode) {
      try {
        await navigator.clipboard.writeText(billingCtx.barcode.replace(/\s+/g, ''))
        alert('Linha digitável copiada!')
      } catch {
        alert(billingCtx.barcode)
      }
      return
    }
    setInput('')
    setLoading(true)
    try {
      await sendMessage(sessionId, 'web', action === 'review' ? 'quero revisar o valor da fatura' : 'quero gerar a segunda via do boleto')
      await fetchSessionAndHistory()
    } finally {
      setLoading(false)
    }
  }

  const memoryFacts = [
    { label: 'Canal de origem', value: (historyChannels[0] || ctx['last_channel'] || session?.channel || '—') },
    { label: 'Plano', value: ctx['plan'] || '—' },
    { label: 'Cliente há', value: ctx['tenure'] || '—' },
    { label: 'Assunto', value: intent ? intent.replace('_', ' ') : '—' },
  ]

  const memoryGreeting = useMemo(() => {
    if (history.length === 0) return null
    const plan = ctx['plan'] || 'seu plano'
    const firstUser = history.find((e) => e.role === 'user')
    const firstUserIntent = firstUser?.intent || intent
    if (firstUserIntent === 'billing_dispute') {
      return `Carlos, continuando de onde paramos: vamos resolver a fatura do seu ${plan} agora. Não precisa repetir nada — eu já tenho a sua história aqui.`
    }
    if (firstUserIntent === 'support_technical') {
      return `Carlos, continuando nossa conversa sobre a instabilidade do sinal do seu ${plan}. Vou verificar o que já fizemos para não te fazer repetir nada.`
    }
    if (firstUserIntent === 'plan_change') {
      return `Carlos, continuando nossa conversa sobre a mudança de plano. Você está no ${plan} — vamos ver as melhores opções sem você repetir nada.`
    }
    if (firstUserIntent === 'out_of_scope') {
      return `Carlos, continuando nossa conversa. Volto a te lembrar: aqui eu cuido de planos, fatura e suporte técnico da Claro — sem você precisar repetir nada.`
    }
    if (crossChannel) {
      return `Carlos, notei que você começou por outro canal e continuou aqui. Sua memória foi preservada — seguimos sem você repetir nada.`
    }
    if (firstUser) {
      const topic = firstUser.content.length > 60 ? firstUser.content.slice(0, 60) + '…' : firstUser.content
      return `Carlos, voltamos! Vi que você queria saber sobre "${topic}". Continuamos de onde paramos — sem pedir nada que você já me disse.`
    }
    return `Carlos, voltamos! Continuo de onde paramos para te ajudar — sem pedir nada que você já me disse.`
  }, [history, intent, ctx, crossChannel])

  const journeyTimeline = useMemo(() => {
    if (history.length === 0) return []
    const seen = new Set<string>()
    const nodes: { label: string; sub: string; isChannel: boolean }[] = []
    for (const e of history) {
      const channel = e.channel || 'web'
      if (!seen.has(`c:${channel}`)) {
        seen.add(`c:${channel}`)
        nodes.push({ label: channel, sub: 'canal', isChannel: true })
      }
      if (e.role === 'user') {
        const intentLabel = e.intent || 'mensagem'
        if (!seen.has(`i:${intentLabel}`)) {
          seen.add(`i:${intentLabel}`)
          nodes.push({ label: intentLabel.replace('_', ' '), sub: 'assunto', isChannel: false })
        }
      }
    }
    return nodes
  }, [history])

  const renderCard = () => {
    if (initialLoading) {
      return (
        <div className="glass rounded-2xl p-8 text-center text-gray-400">
          <span className="flex justify-center gap-1 mb-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-bounce" style={{ animationDelay: '0ms' }}></span>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-bounce" style={{ animationDelay: '150ms' }}></span>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-bounce" style={{ animationDelay: '300ms' }}></span>
          </span>
          <span>Carregando contexto da sessão...</span>
        </div>

      )
    }
    if (!intent) {
      return (
        <div className="glass rounded-2xl p-8 text-center text-gray-500">
          Nenhuma sessão ativa. Envie uma mensagem para iniciar o atendimento.
        </div>
      )
    }
    switch (intent) {
      case 'support_technical':
        return <SupportCard sessionId={sessionId} />
      case 'billing_dispute':
        return <BillingCard session={session} />
      case 'cross_channel_handoff':
        return <HandoffCard session={session} />
      default:
        return <GeneralCard session={session} />
    }
  }

  return (
    <div className="space-y-6">
      {/* Memória da Jornada — só na vista demo */}
      {!isCliente && session && (
        <div id="memory-panel" className="glass rounded-2xl p-5 border border-emerald-100 shadow-sm" style={{ background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.06), rgba(16, 185, 129, 0.01))' }}>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-emerald-800 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              Memória da Jornada
            </h2>
            <div className="flex items-center gap-2">
              {crossChannel && (
                <span className="text-[10px] px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-bold uppercase tracking-wider">
                  Troca de canal · memória mantida
                </span>
              )}
              {ctx['identity'] && (
                <span className="text-[10px] px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold uppercase tracking-wider">
                  ✓ Identidade verificada
                </span>
              )}
              {ctx['nba'] && (
                <span className="text-[10px] px-2.5 py-1 rounded-full bg-violet-50 text-violet-700 border border-violet-200 font-bold uppercase tracking-wider">
                  {(ctx['nba'] as any)?.recommended_action?.split('_').join(' ') || 'NBA'}
                </span>
              )}
              <span className={`text-[10px] px-2.5 py-1 rounded-full border font-bold uppercase tracking-wider ${
                Number(ctx['repetition_count'] || 0) > 0
                  ? 'bg-red-50 text-red-700 border-red-200'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
              }`}>
                Índice de repetição: {Number(ctx['repetition_count'] || 0)}{Number(ctx['repetition_count'] || 0) === 0 ? ' · meta zero ✓' : ' · falha da promessa'}
              </span>
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {memoryFacts.map((f) => (
              <div key={f.label} className="bg-white border border-gray-200 rounded-xl px-3 py-2.5 shadow-sm">
                <p className="text-[9px] font-bold text-gray-400 uppercase tracking-wider mb-0.5">{f.label}</p>
                <p className="text-sm font-bold text-gray-800 capitalize">{f.value}</p>
              </div>
            ))}
          </div>
          {session.ai_summary && (
            <p className="text-xs text-gray-600 italic mt-3 bg-white/70 border border-gray-200 rounded-xl px-3 py-2">
              <strong className="text-emerald-700 not-italic">A Clara já sabe: </strong>{session.ai_summary}
            </p>
          )}

          {/* Mapa da Jornada */}
          {journeyTimeline.length > 0 && (
            <div className="mt-3 bg-white/70 border border-gray-200 rounded-xl p-3">
              <p className="text-[9px] font-bold text-gray-400 uppercase tracking-wider mb-2">
                Mapa da jornada · provando a continuidade
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {journeyTimeline.map((n, idx) => (
                  <span key={idx} className="flex items-center gap-1.5">
                    <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold capitalize shadow-sm ${
                      n.isChannel
                        ? 'bg-blue-50 text-blue-700 border border-blue-200'
                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    }`}>
                      {n.label}
                    </span>
                    {idx < journeyTimeline.length - 1 && (
                      <span className="text-[10px] text-gray-300">→</span>
                    )}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {!isCliente && shouldShowContinuityBanner && (
        <div id="continuity-banner" className="p-4 bg-blue-50 border border-blue-200 rounded-2xl flex items-center gap-3 text-blue-900 shadow-sm animate-pulse">
          <span className="flex h-2.5 w-2.5 relative">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-blue-600"></span>
          </span>
          <p className="text-sm">
            <strong>Troca de canal detectada.</strong> Continuando de onde paramos no{' '}
            {sourceChannel === 'whatsapp' ? 'WhatsApp' : sourceChannel === 'telefone' ? 'telefone' : 'site'}
            {billingCtx?.value != null
              ? ` — sua fatura de R$ ${billingCtx.value.toFixed(2).replace('.', ',')}${billingCtx.due_date ? `, vencimento ${billingCtx.due_date.slice(8, 10)}/${billingCtx.due_date.slice(5, 7)}` : ''}`
              : ''}. Contexto Restaurado.
          </p>
        </div>
      )}

      {/* Main Conversational Interface */}
      <div className="glass rounded-2xl flex flex-col h-[500px] overflow-hidden">
        {/* Chat Header */}
        <div className="bg-white border-b border-gray-200 p-4 flex items-center gap-3 shadow-sm">
          <div className="w-10 h-10 rounded-full bg-red-50 flex items-center justify-center text-[#E30613] font-bold text-sm border border-red-100 shadow-sm">
            C
          </div>
          <div className="flex-1">
            <h3 className="text-sm font-bold text-gray-800">
              Clara <span className="text-gray-400 font-light mx-1">·</span> Assistente Claro
            </h3>
            <span className="flex items-center gap-1.5 text-xs text-gray-500">
              <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-extrabold uppercase tracking-wide">✓ Verificada</span>
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              {history.length > 0 ? 'Continuando sua conversa' : 'Online agora'}{isCliente ? '' : ` · ${(session?.channel || 'web').toUpperCase()}`}
            </span>
          </div>
          {!isCliente && (
            <button
              onClick={handleReset}
              disabled={resetting}
              className="px-3 py-1.5 border border-red-200 text-[#E30613] hover:bg-red-50 disabled:bg-gray-100 rounded-lg text-xs font-bold transition-all shadow-sm shrink-0"
            >
              {resetting ? 'Resetando...' : 'Resetar Demo'}
            </button>
          )}
        </div>

        {/* Scrollable Conversation Logs */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-gray-50/50 scrollbar-thin">
          {visibleHistory.length === 0 && initialLoading ? (
            <div className="h-full flex flex-col items-center justify-center text-gray-400 text-sm animate-pulse">
              <span className="flex gap-1 items-center">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-bounce" style={{ animationDelay: '0ms' }}></span>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-bounce" style={{ animationDelay: '150ms' }}></span>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-bounce" style={{ animationDelay: '300ms' }}></span>
              </span>
              <span className="mt-2">Recuperando sua história...</span>
            </div>
          ) : visibleHistory.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-gray-400 text-sm">
              <span className="mt-2">Olá! Diga o que você precisa.</span>
              <span className="text-xs mt-1">E não se preocupe: o que você me disser, a Claro vai lembrar.</span>
            </div>
          ) : (
            <>
              {memoryGreeting && !isCliente && (
                <div className="flex flex-col items-start">
                  <span className="text-[10px] text-gray-400 mb-1 font-mono">
                    Clara · memória restaurada
                  </span>
                  <div className="p-3 rounded-2xl text-sm leading-relaxed bg-emerald-50 text-emerald-900 rounded-tl-none border border-emerald-200 shadow-sm max-w-[85%]">
                    {memoryGreeting}
                  </div>
                </div>
              )}
              {visibleHistory.map((e) => {
              const isUser = e.role === 'user'
              return (
                <div key={e.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                  <span className="text-[10px] text-gray-400 mb-1 font-mono">
                    {isUser ? 'Cliente' : 'Clara'}{isCliente ? '' : ` · ${e.channel}`}
                  </span>
                  <div
                    className={`p-3 rounded-2xl text-sm leading-relaxed ${
                      isUser
                        ? 'bg-gray-200 text-gray-800 rounded-tr-none border border-gray-200 shadow-sm max-w-[75%]'
                        : 'bg-white text-gray-800 rounded-tl-none border border-gray-200 shadow-sm max-w-[75%]'
                    }`}
                  >
                    {e.content}
                  </div>
                  
                  {!isCliente && !isUser && e.intent && (
                    <div className="mt-1.5 flex flex-col gap-0.5 items-start">
                      <span className="text-[9px] font-bold text-emerald-700 border border-emerald-200 bg-emerald-50 px-2 py-0.5 rounded-full uppercase tracking-wider">
                        ASSUNTO DETECTADO: {e.intent}
                      </span>
                      <span className="text-[8px] text-gray-400 mt-0.5">
                        memória preservada · canal {e.channel}
                      </span>
                    </div>
                  )}
                </div>
              )
              })}
              {/* AI thinking indicator */}
              {isThinking && (
                <div className="flex items-center gap-2 text-xs text-gray-400 animate-pulse">
                  <span className="flex gap-0.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-bounce" style={{ animationDelay: '0ms' }}></span>
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-bounce" style={{ animationDelay: '150ms' }}></span>
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-bounce" style={{ animationDelay: '300ms' }}></span>
                  </span>
                  <span>{thinkingLabel}</span>
                </div>
              )}
            </>
          )}
        </div>

        {isCliente && sessionId === 'session-live' && Number(ctx['demo_stage'] || 0) >= 5 && ctx['journeyStatus'] !== 'completed_plan_change' && !planActivated && (
          <div className="bg-white border-t border-gray-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex-1">
              <p className="text-xs font-bold text-gray-800">Oferta Claro Fibra 1GB</p>
              <p className="text-[11px] text-gray-500 mt-0.5">R$ 119,90 por 12 meses. Leia os termos antes de confirmar.</p>
            </div>
            <button
              onClick={handlePlanAcceptance}
              className="px-4 py-2 bg-[#E30613] hover:bg-[#c40510] text-white rounded-lg text-xs font-bold transition-colors"
            >
              Eu li e aceito os termos e ir para o novo plano
            </button>
          </div>
        )}

        {/* Client-side JIT: open boleto card (value returned by the billing API) */}
        {billingCtx && (billingCtx.value != null || billingCtx.barcode) && (
          <div className="bg-white border-t border-gray-200 p-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 mb-1">
                  Boleto em aberto
                </p>
                {billingCtx.value != null && (
                  <p className="text-sm font-bold text-gray-800">
                    {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(billingCtx.value)}
                    {billingCtx.due_date && (
                      <span className="font-medium text-gray-500">
                        {' '}· vencimento {billingCtx.due_date.slice(8, 10)}/{billingCtx.due_date.slice(5, 7)}
                      </span>
                    )}
                  </p>
                )}
                {billingCtx.barcode && (
                  <p className="text-[10px] font-mono text-gray-500 truncate mt-1">{billingCtx.barcode}</p>
                )}
              </div>
              <div className="flex gap-2 shrink-0">
                <button
                  onClick={() => handleBillingAction('copy')}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-semibold text-xs transition-colors shadow-sm"
                >
                  Copiar linha digitável
                </button>
                <button
                  onClick={() => handleBillingAction('review')}
                  className="px-3.5 py-2 bg-white border border-emerald-300 text-emerald-700 hover:bg-emerald-50 rounded-lg font-semibold text-xs transition-colors"
                >
                  Revisar valor
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Input Bar */}
        <div className="bg-white border-t border-gray-200 p-4 flex gap-3">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder="Digite uma mensagem..."
            className="flex-1 bg-gray-50 text-gray-800 px-4 py-2.5 rounded-xl border border-gray-300 focus:outline-none focus:border-[#E30613] focus:bg-white text-sm transition-all shadow-inner"
          />
          <button
            onClick={handleSend}
            disabled={loading || !input.trim()}
            className="px-6 py-2.5 bg-[#E30613] hover:bg-[#c40510] disabled:bg-gray-200 disabled:text-gray-400 text-white rounded-xl font-semibold text-sm transition-colors shadow-md shadow-red-900/10"
          >
            {loading ? '...' : 'Enviar'}
          </button>
        </div>
      </div>

      {/* Contextual cards — só na vista demo */}
      {!isCliente && (
        <div>
          <div className="flex items-center gap-3 mb-4">
            <h2 className="text-lg font-bold text-gray-800">JIT Context Cards</h2>
            {intent && (
              <span className="text-xs px-3 py-1 rounded-full bg-red-50 text-[#E30613] border border-red-200 font-semibold uppercase tracking-wider">
                {intent}
              </span>
            )}
          </div>
          {renderCard()}
        </div>
      )}
    </div>
  )
}