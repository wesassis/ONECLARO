import { useState, useEffect } from 'react'
import JITDashboard from './JITDashboard'
import { resetDemoState, ensureToken } from '../services/api'

const BEFORE_CHAT = [
  { role: 'user', content: 'Liguei porque minha fatura veio R$ 30,00 mais cara do que o combinado.' },
  { role: 'bot', content: 'Entendi, senhor. Para prosseguir, qual o seu CPF, nome completo e número da conta?' },
  { role: 'user', content: '384.192.405-45, Carlos Mendes, conta 1234567' },
  { role: 'bot', content: 'Obrigado! Vou transferir para o atendimento humano.' },
  { role: 'divider', content: 'Transferido para atendente humano' },
  { role: 'attendant', content: 'Olá, aqui é o atendente. Qual o seu CPF, nome, plano e motivo do contato?' },
  { role: 'user', content: 'Acabei de informar tudo no atendimento automático... CPF 384.192.405-45, Carlos, fatura do Claro Fibra 500MB veio R$ 30,00 mais cara.' },
  { role: 'attendant', content: 'Certo, vou verificar. Qual o número da sua conta?' },
  { role: 'user', content: 'Informei agora... 1234567.' },
  { role: 'attendant', content: 'Vou abrir um chamado. O senhor pode aguardar? Retorno em até 48h.' },
]

export default function TimeMachine() {
  const [showAll, setShowAll] = useState(false)
  const [seeding, setSeeding] = useState(true)

  useEffect(() => {
    const init = async () => {
      await ensureToken()
      await resetDemoState().catch(() => {})
      setSeeding(false)
    }
    init()
  }, [])

  const messages = showAll ? BEFORE_CHAT : BEFORE_CHAT.slice(0, 4)

  if (seeding) {
    return (
      <div className="flex items-center justify-center h-64 text-gray-400 text-sm">
        <span className="animate-spin mr-2">⏳</span> Preparando a máquina do tempo...
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="bg-gradient-to-r from-red-50 via-white to-emerald-50 rounded-2xl p-5 border border-gray-200 shadow-sm">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-lg font-black text-gray-800 tracking-tight">
            Máquina do Tempo
          </h2>
          <span className="text-[10px] px-2.5 py-1 rounded-full bg-gray-100 text-gray-600 border border-gray-200 font-bold">
            mesmo cliente · mesmo problema
          </span>
        </div>
        <p className="text-xs text-gray-500 leading-relaxed">
          Carlos, 38 meses de Claro, fatura de R$ 149,90 veio R$ 30,00 mais cara.
          <strong className="text-gray-700"> Do lado esquerdo, a experiência sem continuidade. Do direito, com Clara.</strong>
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-red-200 rounded-2xl overflow-hidden shadow-sm flex flex-col">
          <div className="bg-red-50 border-b border-red-200 px-4 py-3 shrink-0">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-red-500"></span>
              <h3 className="text-sm font-bold text-red-800">Sem Clara — experiência fragmentada</h3>
            </div>
            <p className="text-[10px] text-red-600 mt-0.5">Carlos repete a história em cada canal</p>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-gray-50/50">
            {messages.map((msg, i) => {
              if (msg.role === 'divider') {
                return (
                  <div key={i} className="flex justify-center py-1">
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest bg-white border border-gray-200 px-3 py-1 rounded-full shadow-sm">
                      {msg.content}
                    </span>
                  </div>
                )
              }
              const isUser = msg.role === 'user'
              const isAttendant = msg.role === 'attendant' || msg.role === 'bot'
              return (
                <div key={i} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                  <span className="text-[10px] text-gray-400 mb-0.5 font-mono">
                    {isUser ? 'Carlos' : isAttendant ? 'Atendente' : ''} · {isUser ? 'telefone' : 'sistema'}
                  </span>
                  <div className={`p-3 rounded-2xl text-sm leading-relaxed max-w-[85%] ${
                    isUser
                      ? 'bg-gray-200 text-gray-800 rounded-tr-none border border-gray-200 shadow-sm'
                      : 'bg-red-50 text-red-900 rounded-tl-none border border-red-200 shadow-sm'
                  }`}>
                    {msg.content}
                  </div>
                  {!isUser && (
                    <span className="text-[9px] text-red-400 mt-1 font-bold uppercase tracking-wider">
                      informação perdida ✗
                    </span>
                  )}
                </div>
              )
            })}
            {!showAll && (
              <div className="flex justify-center pt-2">
                <button
                  onClick={() => setShowAll(true)}
                  className="text-xs px-4 py-2 bg-red-100 hover:bg-red-200 text-red-700 rounded-lg font-bold transition-colors border border-red-200"
                >
                  Ver o cliente repetir de novo →
                </button>
              </div>
            )}
            {showAll && (
              <div className="flex justify-center pt-2">
                <span className="text-[10px] font-bold text-red-500 bg-red-50 border border-red-200 px-3 py-1.5 rounded-full">
                  ⚠ 3 repetições · cliente frustrado · abandono
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="bg-white border border-emerald-200 rounded-2xl overflow-hidden shadow-sm flex flex-col">
          <div className="bg-emerald-50 border-b border-emerald-200 px-4 py-3 shrink-0">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              <h3 className="text-sm font-bold text-emerald-800">Com Clara — continuidade preservada</h3>
            </div>
            <p className="text-[10px] text-emerald-600 mt-0.5">Carlos conta uma vez. A Claro não esquece.</p>
          </div>
          <div className="flex-1 overflow-hidden">
            <JITDashboard sessionId="session-handoff" view="cliente" />
          </div>
        </div>
      </div>
    </div>
  )
}