import { useState, useEffect } from 'react'
import { getSession, sendMessage, type SessionStatus } from '../services/api'
import SupportCard from './cards/SupportCard'
import BillingCard from './cards/BillingCard'
import HandoffCard from './cards/HandoffCard'
import GeneralCard from './cards/GeneralCard'

interface Props {
  sessionId: string
}

export default function JITDashboard({ sessionId }: Props) {
  const [session, setSession] = useState<SessionStatus | null>(null)
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [reply, setReply] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const fetchSession = async () => {
    try {
      setError(null)
      const data = await getSession(sessionId)
      setSession(data)
    } catch {
      setSession(null)
    }
  }

  useEffect(() => {
    fetchSession()
    const interval = setInterval(fetchSession, 5000)
    return () => clearInterval(interval)
  }, [sessionId])

  const handleSend = async () => {
    if (!input.trim()) return
    setLoading(true)
    setReply(null)
    setError(null)
    try {
      const res = await sendMessage(sessionId, 'web', input)
      setReply(res.reply)
      await fetchSession()
      setInput('')
    } catch (e) {
      setError('Failed to send message')
    } finally {
      setLoading(false)
    }
  }

  const intent = session?.current_intent

  const renderCard = () => {
    if (!intent) {
      return (
        <div className="glass rounded-2xl p-8 text-center text-gray-400">
          No active session. Send a message to get started.
        </div>
      )
    }
    switch (intent) {
      case 'support_technical':
        return <SupportCard sessionId={sessionId} />
      case 'billing_dispute':
        return <BillingCard sessionId={sessionId} />
      case 'cross_channel_handoff':
        return <HandoffCard session={session} />
      default:
        return <GeneralCard session={session} />
    }
  }

  return (
    <div className="space-y-6">
      <div className="glass rounded-2xl p-6">
        <h2 className="text-lg font-semibold mb-4">Chat Interface</h2>
        <div className="flex gap-3">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder="Type your message..."
            className="flex-1 bg-gray-800 text-gray-200 px-4 py-2.5 rounded-xl border border-gray-700 focus:outline-none focus:border-blue-500"
          />
          <button
            onClick={handleSend}
            disabled={loading || !input.trim()}
            className="px-6 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:bg-gray-700 disabled:text-gray-500 rounded-xl font-medium transition-colors"
          >
            {loading ? '...' : 'Send'}
          </button>
        </div>
        {reply && (
          <div className="mt-4 p-4 glass-strong rounded-xl">
            <p className="text-sm text-gray-300">{reply}</p>
          </div>
        )}
        {error && (
          <div className="mt-4 p-4 bg-red-900/30 border border-red-700 rounded-xl">
            <p className="text-sm text-red-300">{error}</p>
          </div>
        )}
      </div>

      <div>
        <div className="flex items-center gap-3 mb-4">
          <h2 className="text-lg font-semibold">JIT Context Cards</h2>
          {intent && (
            <span className="text-xs px-3 py-1 rounded-full bg-blue-900/40 text-blue-300 border border-blue-700">
              {intent}
            </span>
          )}
        </div>
        {renderCard()}
      </div>
    </div>
  )
}