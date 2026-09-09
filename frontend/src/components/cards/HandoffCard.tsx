import type { SessionStatus } from '../../services/api'

interface Props {
  session: SessionStatus | null
}

export default function HandoffCard({ session }: Props) {
  const context = session?.context || {}
  const lastChannel = (context as Record<string, string>)['last_channel'] || 'unknown'

  return (
    <div className="glass rounded-2xl p-6" style={{ background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.03), rgba(245, 158, 11, 0.01))' }}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-bold text-gray-800">Transbordo Multicanal</h3>
        <span className="text-xs px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-semibold uppercase tracking-wider">
          cross_channel_handoff
        </span>
      </div>
      <p className="text-sm text-gray-500 mb-4">
        O cliente foi transferido de outro canal de atendimento. O histórico e contexto da conversa foram preservados.
      </p>
      <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-2 shadow-sm">
        <div className="flex justify-between text-sm">
          <span className="text-gray-500">Canal Anterior</span>
          <span className="text-amber-700 font-semibold capitalize">{lastChannel}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-gray-500">Sessão Ativa</span>
          <span className={`font-semibold ${session?.active ? 'text-emerald-600' : 'text-red-600'}`}>
            {session?.active ? 'Sim' : 'Não'}
          </span>
        </div>
        {session?.handoff_pending && (
          <div className="flex justify-between text-sm">
            <span className="text-gray-500">Aguardando Operador</span>
            <span className="text-amber-600 font-semibold">Sim (Fila de Handoff)</span>
          </div>
        )}
      </div>
    </div>
  )
}