interface BillingContext {
  value?: number | null
  due_date?: string | null
  barcode?: string | null
  status?: string | null
}

interface Props {
  session: {
    context?: Record<string, unknown>
  } | null
}

const FALLBACK: BillingContext = {
  value: 149.9,
  due_date: '2026-05-25',
  barcode: '34191.00123 45678.901234 56789.012345 1 12345678901234',
  status: 'open',
}

export default function BillingCard({ session }: Props) {
  const ctx = (session?.context || {}) as Record<string, unknown>
  const billing = (ctx['billing_context'] as BillingContext | undefined) || FALLBACK
  const value =
    billing.value != null
      ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(billing.value)
      : '—'
  const due = billing.due_date
    ? `venc. ${billing.due_date.slice(8, 10)}/${billing.due_date.slice(5, 7)}`
    : '—'

  return (
    <div className="glass rounded-2xl p-6" style={{ background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.03), rgba(16, 185, 129, 0.01))' }}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-bold text-gray-800">Contestação de Fatura</h3>
        <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold uppercase tracking-wider">
          billing_dispute
        </span>
      </div>
      <p className="text-sm text-gray-500 mb-5">
        Contestação de cobrança detectada. Verifique os dados do boleto pendente abaixo.
      </p>
      <div className="bg-white border border-gray-200 rounded-xl p-4 mb-3 inline-block w-full shadow-sm">
        <p className="text-xs text-gray-500 mb-1">Linha Digitável do Boleto Pendente</p>
        <p className="text-sm font-mono font-bold text-gray-800 break-all">{billing.barcode}</p>
      </div>
      <div className="flex flex-wrap gap-3 items-center mb-5">
        <span className="text-xs font-bold text-gray-700">{value} · {due}</span>
      </div>
      <div className="flex flex-wrap gap-3">
        <button className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-semibold text-sm transition-colors shadow-md shadow-emerald-950/10">
          Copiar Código de Barras
        </button>
        <button className="px-5 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-semibold text-sm transition-colors border border-gray-200">
          Solicitar Revisão
        </button>
        <button className="px-5 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-semibold text-sm transition-colors border border-gray-200">
          Falar com Financeiro
        </button>
      </div>
    </div>
  )
}