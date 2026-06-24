interface Props {
  sessionId: string
}

export default function BillingCard({ sessionId }: Props) {
  return (
    <div className="glass rounded-2xl p-6" style={{ background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.08), rgba(59, 130, 246, 0.08))' }}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-emerald-300">Billing Dispute</h3>
        <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-900/40 text-emerald-300 border border-emerald-700">
          billing_dispute
        </span>
      </div>
      <p className="text-sm text-gray-400 mb-5">
        Billing inquiry detected. Review invoice details below.
      </p>
      <div className="glass-strong rounded-xl p-4 mb-5 inline-block">
        <p className="text-xs text-gray-500 mb-1">Pending Invoice</p>
        <p className="text-2xl font-mono font-bold text-emerald-300">34191.00123 45678.901234 56789.012345 1 12345678901234</p>
      </div>
      <div className="flex flex-wrap gap-3">
        <button className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 rounded-xl font-medium text-sm transition-colors shadow-lg shadow-emerald-900/30">
          Pay Now
        </button>
        <button className="px-5 py-2.5 bg-gray-700 hover:bg-gray-600 rounded-xl font-medium text-sm transition-colors">
          Request Review
        </button>
        <button className="px-5 py-2.5 bg-gray-700 hover:bg-gray-600 rounded-xl font-medium text-sm transition-colors">
          Billing Contact
        </button>
      </div>
    </div>
  )
}