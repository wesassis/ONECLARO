import type { SessionStatus } from '../../services/api'

interface Props {
  session: SessionStatus | null
}

const faqItems = [
  { q: 'How to check my internet plan?', a: 'Visit "My Plans" in your account or contact us.' },
  { q: 'How to pay my bill?', a: 'Use the boleto or credit card via our app or website.' },
  { q: 'Report an outage', a: 'Our technical team can help diagnose connection issues.' },
]

export default function GeneralCard({ session }: Props) {
  return (
    <div className="glass rounded-2xl p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-purple-300">General Inquiry</h3>
        <span className="text-xs px-2.5 py-1 rounded-full bg-purple-900/40 text-purple-300 border border-purple-700">
          general_inquiry
        </span>
      </div>
      <p className="text-sm text-gray-400 mb-5">
        How can I help you today? Here are some common topics:
      </p>
      <div className="space-y-3">
        {faqItems.map((item, i) => (
          <details key={i} className="glass-strong rounded-xl group">
            <summary className="px-4 py-3 cursor-pointer text-sm font-medium text-gray-300 hover:text-white transition-colors">
              {item.q}
            </summary>
            <div className="px-4 pb-3 text-sm text-gray-400">
              {item.a}
            </div>
          </details>
        ))}
      </div>
    </div>
  )
}