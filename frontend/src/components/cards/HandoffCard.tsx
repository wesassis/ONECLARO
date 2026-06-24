import type { SessionStatus } from '../../services/api'

interface Props {
  session: SessionStatus | null
}

export default function HandoffCard({ session }: Props) {
  const context = session?.context || {}
  const lastChannel = (context as Record<string, string>)['last_channel'] || 'unknown'

  return (
    <div className="glass rounded-2xl p-6" style={{ background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.08), rgba(239, 68, 68, 0.08))' }}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-amber-300">Cross-Channel Handoff</h3>
        <span className="text-xs px-2.5 py-1 rounded-full bg-amber-900/40 text-amber-300 border border-amber-700">
          cross_channel_handoff
        </span>
      </div>
      <p className="text-sm text-gray-400 mb-4">
        Customer was transferred from another channel. Context carried over.
      </p>
      <div className="glass-strong rounded-xl p-4 space-y-2">
        <div className="flex justify-between text-sm">
          <span className="text-gray-500">Previous Channel</span>
          <span className="text-amber-300 font-medium">{lastChannel}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-gray-500">Session Active</span>
          <span className={`font-medium ${session?.active ? 'text-emerald-400' : 'text-red-400'}`}>
            {session?.active ? 'Yes' : 'No'}
          </span>
        </div>
        {session?.handoff_pending && (
          <div className="flex justify-between text-sm">
            <span className="text-gray-500">Handoff Pending</span>
            <span className="text-amber-400 font-medium">Yes</span>
          </div>
        )}
      </div>
    </div>
  )
}