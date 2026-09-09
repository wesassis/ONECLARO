import { useState, useEffect } from 'react'
import { Routes, Route, Link, useLocation } from 'react-router-dom'
import JITDashboard from './components/JITDashboard'
import AdminPanel from './components/AdminPanel'
import TimeMachine from './components/TimeMachine'
import HomePage from './components/HomePage'
import ProfilePage from './components/ProfilePage'
import ArchitectureView from './components/ArchitectureView'
import { resetDemoState, sendMessage, getHistory, ensureToken, requestPresentationPortal, type ChatHistoryEntry } from './services/api'

const waitForAiResponse = () => {
  const duration = 2800 + Math.floor(Math.random() * 2201)
  return new Promise((resolve) => setTimeout(resolve, duration))
}

export default function App() {
  const location = useLocation()
  const [sessionId, setSessionId] = useState('session-live')
  const [view, setView] = useState<'cliente' | 'demo'>('cliente')
  const isHome = location.pathname === '/'

  // Demo Control States
  const [resetting, setResetting] = useState(false)

  // WhatsApp Simulator States
  const [wsOpen, setWsOpen] = useState(false)
  const [wsInput, setWsInput] = useState('')
  const [wsHistory, setWsHistory] = useState<ChatHistoryEntry[]>([])
  const [wsLoading, setWsLoading] = useState(false)
  const [wsThinking, setWsThinking] = useState(false)
  const [wsThinkingLabel, setWsThinkingLabel] = useState('Clara está pensando...')

  useEffect(() => {
    const initAuth = async () => {
      try {
        await ensureToken()
      } catch (e) {
        console.error('Auto login failed', e)
      }
    }
    initAuth()
  }, [])

  // Poll WhatsApp simulator history when open (shared session = live journey)
  useEffect(() => {
    if (wsOpen) {
      const fetchWsHistory = async () => {
        try {
          const hist = await getHistory(sessionId)
          setWsHistory(hist.entries || [])
        } catch (err) {
          console.error("Failed to fetch WhatsApp history", err)
        }
      }
      fetchWsHistory()
      const interval = setInterval(fetchWsHistory, 4000)
      return () => clearInterval(interval)
    }
  }, [wsOpen, sessionId])

  const handleResetDemo = async () => {
    setResetting(true)
    try {
      await resetDemoState()
      window.location.href = '/chat'
    } catch (err) {
      alert('Falha ao resetar demonstração')
    } finally {
      setResetting(false)
    }
  }

  const handleSendWs = async () => {
    if (!wsInput.trim()) return
    setWsLoading(true)
    setWsThinking(true)
    setWsThinkingLabel('Clara está analisando o contexto...')
    const phaseTimer = window.setTimeout(() => setWsThinkingLabel('Clara está consultando os dados da conexão...'), 900)
    const responseTimer = window.setTimeout(() => setWsThinkingLabel('Clara está preparando a resposta...'), 1900)
    try {
      await waitForAiResponse()
      await sendMessage(sessionId, 'whatsapp', wsInput)
      setWsInput('')
      const hist = await getHistory(sessionId)
      setWsHistory(hist.entries || [])
    } catch (err) {
      console.error("Failed to send WhatsApp simulation message", err)
    } finally {
      window.clearTimeout(phaseTimer)
      window.clearTimeout(responseTimer)
      setWsThinking(false)
      setWsThinkingLabel('Clara está pensando...')
      setWsLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#F4F4F7] text-[#111111]">
      <nav className="bg-white border-b border-gray-200 sticky top-0 z-50 px-6 py-3 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-8">
          <Link to="/" className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#E30613] flex items-center justify-center font-bold text-sm text-white shadow-md">
              C
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-gray-800">
                CLARO <span className="text-gray-400 font-light">|</span> <span className="text-gray-600 font-semibold">{isHome ? 'Clara' : view === 'demo' ? 'Clara · Demo' : 'Clara'}</span>
              </h1>
              {!isHome && <p className="text-[10px] text-gray-400 -mt-0.5">uma conversa. uma só claro.</p>}
            </div>
          </Link>
          {!isHome && (
            <div className="flex gap-6 text-sm">
              <Link
                to="/chat"
                className={`transition-colors font-medium ${location.pathname === '/chat' ? 'text-[#E30613] border-b-2 border-[#E30613] pb-1' : 'text-gray-500 hover:text-[#E30613]'}`}
              >
                Dashboard
              </Link>
              {view === 'demo' && (
                <>
                  <Link
                    to="/admin"
                    className={`transition-colors font-medium ${location.pathname === '/admin' ? 'text-[#E30613] border-b-2 border-[#E30613] pb-1' : 'text-gray-500 hover:text-[#E30613]'}`}
                  >
                    Admin Panel
                  </Link>
                  <Link
                    to="/arquitetura"
                    className={`transition-colors font-medium ${location.pathname === '/arquitetura' ? 'text-[#E30613] border-b-2 border-[#E30613] pb-1' : 'text-gray-500 hover:text-[#E30613]'}`}
                  >
                    Arquitetura
                  </Link>
                  <Link
                    to="/comparar"
                    className={`transition-colors font-medium ${location.pathname === '/comparar' ? 'text-[#E30613] border-b-2 border-[#E30613] pb-1' : 'text-gray-500 hover:text-[#E30613]'}`}
                  >
                    Comparar
                  </Link>
                </>
              )}
            </div>
          )}
        </div>
        {!isHome && (
          <div className="flex items-center gap-3">
            <div className="flex rounded-lg border border-gray-300 bg-gray-50 p-0.5">
              <button
                onClick={() => setView('cliente')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  view === 'cliente' ? 'bg-[#E30613] text-white shadow-sm' : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                Cliente
              </button>
              <button
                onClick={() => setView('demo')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  view === 'demo' ? 'bg-[#E30613] text-white shadow-sm' : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                Demo
              </button>
            </div>
            {view === 'demo' && (
              <>
                <button
                  onClick={handleResetDemo}
                  disabled={resetting}
                  className="px-3.5 py-1.5 border border-red-200 text-[#E30613] hover:bg-red-50 disabled:bg-gray-100 rounded-lg text-xs font-bold transition-all shadow-sm"
                >
                  {resetting ? 'Resetando...' : 'Resetar Demo'}
                </button>
                <span className="text-xs text-gray-500 font-medium">Session Active:</span>
                <input
                  type="text"
                  value={sessionId}
                  onChange={(e) => setSessionId(e.target.value)}
                  placeholder="Session ID"
                  className="bg-gray-50 text-gray-800 text-xs px-3 py-1.5 rounded-lg border border-gray-300 focus:outline-none focus:border-[#E30613] focus:bg-white w-48 font-mono transition-all"
                />
              </>
            )}
          </div>
        )}
      </nav>

      <main className={isHome ? '' : location.pathname === '/admin' || location.pathname === '/arquitetura' ? 'max-w-[1700px] mx-auto px-4 sm:px-6 py-5' : 'max-w-7xl mx-auto px-4 py-6'}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/chat" element={<JITDashboard sessionId={sessionId} view={view} />} />
          <Route path="/perfil" element={<ProfilePage />} />
          <Route path="/admin" element={<AdminPanel />} />
          <Route path="/arquitetura" element={<ArchitectureView />} />
          <Route path="/comparar" element={<TimeMachine />} />
        </Routes>
      </main>

      {/* Floating WhatsApp Simulator — disponível para cliente e operação */}
      {location.pathname === '/chat' && (
        <>
          <button
            onClick={() => setWsOpen(!wsOpen)}
            className="fixed bottom-6 right-6 bg-[#25D366] hover:bg-[#20ba5a] text-white p-4 rounded-full shadow-2xl flex items-center gap-2 font-bold text-sm z-50 transition-all duration-300 hover:scale-105"
          >
            <span className="text-lg">💬</span>
            <span>Simulador WhatsApp</span>
          </button>

          {/* Floating Smartphone WhatsApp Simulator window */}
          {wsOpen && (
        <div className="fixed bottom-24 right-6 w-[340px] h-[550px] bg-white rounded-[32px] border-8 border-gray-800 shadow-2xl flex flex-col overflow-hidden z-50 animate-slide-in">
          {/* Smartphone Top Bar Notch */}
          <div className="bg-gray-800 h-5 w-full flex justify-center items-center relative">
            <div className="w-16 h-3 bg-black rounded-full absolute top-1"></div>
          </div>

          {/* WhatsApp App Header */}
          <div className="bg-[#075E54] text-white p-3 flex items-center justify-between shadow-md">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center font-bold text-xs">
                C
              </div>
              <div>
                <h4 className="text-xs font-bold leading-tight">Clara · Assistente Claro</h4>
                <span className="text-[9px] text-[#075E54] bg-[#E3F2FD] px-2 py-0.5 rounded-full font-extrabold uppercase tracking-wide">WhatsApp</span>
                <span className="text-[9px] text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full font-extrabold uppercase tracking-wide">✓ Verificada</span>
              </div>
            </div>
            <button onClick={() => setWsOpen(false)} className="text-white hover:text-gray-200 text-sm font-bold">
              ✕
            </button>
          </div>

          {/* Chat Messages Area (WhatsApp Styling) */}
          <div className="flex-1 overflow-y-auto p-3 space-y-3 bg-[#E5DDD5] scrollbar-thin flex flex-col">
            {wsHistory.length === 0 ? (
              <div className="my-auto text-center text-xs text-gray-500 italic p-4 bg-white/80 rounded-xl border border-gray-200 shadow-sm">
                Envie uma mensagem — a Clara já conhece sua história (ex: "minha fatura veio mais cara").
              </div>
            ) : (
              <>
                {wsHistory.map((e) => {
                  const isUser = e.role === 'user'
                  return (
                    <div
                      key={e.id}
                      className={`max-w-[80%] rounded-lg p-2.5 text-xs shadow-sm ${
                        isUser
                          ? 'ml-auto bg-[#DCF8C6] text-gray-850 rounded-tr-none'
                          : 'mr-auto bg-white text-gray-850 rounded-tl-none'
                      }`}
                    >
                      <p className="leading-relaxed">{e.content}</p>
                      <span className="text-[8px] text-gray-400 block text-right mt-1 font-mono">
                        {new Date(e.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  )
                })}
                {wsHistory.some((entry) => entry.role === 'assistant' && entry.content.includes('abrir o Portal Claro')) &&
                  !wsHistory.some((entry) => entry.channel === 'web') && (
                    <button
                      onClick={requestPresentationPortal}
                      className="mr-auto mt-1 px-3 py-2 bg-white border border-[#075E54] text-[#075E54] rounded-lg text-xs font-bold shadow-sm hover:bg-[#E8F5E9] transition-colors"
                    >
                      Abrir Portal Claro e continuar
                    </button>
                  )}
                {/* AI thinking indicator */}
                {wsThinking && (
                  <div className="mr-auto bg-white text-gray-500 rounded-lg p-2.5 text-xs shadow-sm rounded-tl-none flex items-center gap-2">
                    <span className="flex gap-0.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-bounce" style={{ animationDelay: '0ms' }}></span>
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-bounce" style={{ animationDelay: '150ms' }}></span>
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-bounce" style={{ animationDelay: '300ms' }}></span>
                    </span>
                    <span>{wsThinkingLabel}</span>
                  </div>
                )}
              </>
            )}
          </div>

          {/* WhatsApp Input Bar */}
          <div className="p-2 bg-[#F0F0F0] border-t border-gray-300 flex items-center gap-2">
            <input
              type="text"
              value={wsInput}
              onChange={(e) => setWsInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSendWs()}
              placeholder="Digite uma mensagem..."
              className="flex-1 bg-white text-gray-800 px-3.5 py-2 rounded-full border border-gray-300 focus:outline-none focus:border-[#075E54] text-xs shadow-inner"
            />
            <button
              onClick={handleSendWs}
              disabled={wsLoading || !wsInput.trim()}
              className="w-8 h-8 rounded-full bg-[#075E54] hover:bg-[#128C7E] disabled:bg-gray-300 text-white flex items-center justify-center shadow transition-colors font-bold text-sm"
            >
              {wsLoading ? '...' : '➔'}
            </button>
          </div>
          </div>
        )}
        </>
      )}
    </div>
  )
}