import { useState, useEffect } from 'react'
import { getKPIs, getSession, type SessionStatus, type KPIData } from '../services/api'

interface ActiveSession {
  session_id: string
  intent: string | null
  active: boolean
  handoff_pending: boolean
  channel: string
}

const DEMO_SESSIONS = ['session-default', 'session-support', 'session-billing', 'session-handoff', 'session-general']

export default function AdminPanel() {
  const [kpis, setKpis] = useState<KPIData | null>(null)
  const [sessions, setSessions] = useState<ActiveSession[]>([])
  const [kpiError, setKpiError] = useState<string | null>(null)

  useEffect(() => {
    const fetchKpis = async () => {
      try {
        setKpiError(null)
        const data = await getKPIs()
        setKpis(data)
      } catch {
        setKpiError('Analytics engine unavailable')
      }
    }

    const fetchSessions = async () => {
      const results = await Promise.allSettled(
        DEMO_SESSIONS.map((sid) => getSession(sid).catch(() => null)),
      )
      const active: ActiveSession[] = []
      results.forEach((r, i) => {
        if (r.status === 'fulfilled' && r.value) {
          const s = r.value as SessionStatus
          active.push({
            session_id: DEMO_SESSIONS[i],
            intent: s.current_intent,
            active: s.active,
            handoff_pending: s.handoff_pending,
            channel: s.channel,
          })
        }
      })
      setSessions(active)
    }

    fetchKpis()
    fetchSessions()
    const kpiInterval = setInterval(fetchKpis, 15000)
    const sessionInterval = setInterval(fetchSessions, 5000)
    return () => {
      clearInterval(kpiInterval)
      clearInterval(sessionInterval)
    }
  }, [])

  const intentColor = (intent: string | null) => {
    switch (intent) {
      case 'support_technical': return 'bg-red-900/40 text-red-300 border-red-700'
      case 'billing_dispute': return 'bg-emerald-900/40 text-emerald-300 border-emerald-700'
      case 'cross_channel_handoff': return 'bg-amber-900/40 text-amber-300 border-amber-700'
      default: return 'bg-purple-900/40 text-purple-300 border-purple-700'
    }
  }

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold">PCEU Admin Panel</h2>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="glass rounded-2xl p-6">
          <p className="text-xs text-gray-500 uppercase tracking-wider mb-1">CES (Avg Effort)</p>
          <p className="text-3xl font-bold text-blue-300">
            {kpis ? kpis.ces.value.toFixed(2) : kpiError ? '—' : '...'}
          </p>
          {kpis && <p className="text-xs text-gray-500 mt-1">n={kpis.ces.sample_size}</p>}
        </div>
        <div className="glass rounded-2xl p-6">
          <p className="text-xs text-gray-500 uppercase tracking-wider mb-1">FCR (%)</p>
          <p className="text-3xl font-bold text-emerald-300">
            {kpis ? `${kpis.fcr.value.toFixed(1)}%` : kpiError ? '—' : '...'}
          </p>
          {kpis && <p className="text-xs text-gray-500 mt-1">n={kpis.fcr.sample_size}</p>}
        </div>
        <div className="glass rounded-2xl p-6">
          <p className="text-xs text-gray-500 uppercase tracking-wider mb-1">Consistency (%)</p>
          <p className="text-3xl font-bold text-purple-300">
            {kpis ? `${kpis.consistency_score.value.toFixed(1)}%` : kpiError ? '—' : '...'}
          </p>
          {kpis && <p className="text-xs text-gray-500 mt-1">n={kpis.consistency_score.sample_size}</p>}
        </div>
      </div>

      <div className="glass rounded-2xl p-6">
        <h3 className="text-lg font-semibold mb-4">Active Sessions</h3>
        {sessions.length === 0 ? (
          <p className="text-gray-500 text-sm">No active sessions found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500 border-b border-gray-800">
                  <th className="pb-3 font-medium">Session</th>
                  <th className="pb-3 font-medium">Channel</th>
                  <th className="pb-3 font-medium">Intent</th>
                  <th className="pb-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.session_id} className="border-b border-gray-800/50">
                    <td className="py-3 font-mono text-xs">{s.session_id}</td>
                    <td className="py-3 capitalize">{s.channel}</td>
                    <td className="py-3">
                      {s.intent ? (
                        <span className={`text-xs px-2 py-0.5 rounded-full border ${intentColor(s.intent)}`}>
                          {s.intent}
                        </span>
                      ) : (
                        <span className="text-gray-600">—</span>
                      )}
                    </td>
                    <td className="py-3">
                      <div className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full ${s.active ? 'bg-emerald-500' : 'bg-red-500'}`} />
                        <span>{s.active ? 'Active' : 'Inactive'}</span>
                        {s.handoff_pending && (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-amber-900/40 text-amber-300 border border-amber-700">
                            Handoff
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="glass rounded-2xl p-6">
        <h3 className="text-lg font-semibold mb-4">Handoff Queue</h3>
        <div className="space-y-3">
          {sessions.filter((s) => s.handoff_pending).length === 0 ? (
            <p className="text-gray-500 text-sm">No pending handoffs.</p>
          ) : (
            sessions
              .filter((s) => s.handoff_pending)
              .map((s) => (
                <div key={s.session_id} className="glass-strong rounded-xl p-4 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium">{s.session_id}</p>
                    <p className="text-xs text-gray-500 mt-1">
                      Intent: {s.intent || 'unknown'} | Channel: {s.channel}
                    </p>
                  </div>
                  <span className="text-xs px-2.5 py-1 rounded-full bg-amber-900/40 text-amber-300 border border-amber-700">
                    Pending
                  </span>
                </div>
              ))
          )}
        </div>
      </div>
    </div>
  )
}