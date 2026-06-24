interface Props {
  sessionId: string
}

export default function SupportCard({ sessionId }: Props) {
  return (
    <div className="glass rounded-2xl p-6 card-gradient">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-blue-300">Technical Support</h3>
        <span className="text-xs px-2.5 py-1 rounded-full bg-blue-900/40 text-blue-300 border border-blue-700">
          support_technical
        </span>
      </div>
      <p className="text-sm text-gray-400 mb-5">
        Technical issue detected. Quick actions available below.
      </p>
      <div className="flex flex-wrap gap-3">
        <button className="px-5 py-2.5 bg-red-600 hover:bg-red-500 rounded-xl font-medium text-sm transition-colors shadow-lg shadow-red-900/30">
          Reset Signal
        </button>
        <button className="px-5 py-2.5 bg-gray-700 hover:bg-gray-600 rounded-xl font-medium text-sm transition-colors">
          Diagnose Connection
        </button>
        <button className="px-5 py-2.5 bg-gray-700 hover:bg-gray-600 rounded-xl font-medium text-sm transition-colors">
          View Troubleshooting Guide
        </button>
      </div>
    </div>
  )
}