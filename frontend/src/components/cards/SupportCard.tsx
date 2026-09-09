import { useState } from 'react'
import { resetSignal } from '../../services/api'

interface Props {
  sessionId: string
}

export default function SupportCard({ sessionId }: Props) {
  const [loading, setLoading] = useState(false)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const handleReset = async () => {
    setLoading(true)
    setSuccessMsg(null)
    setErrorMsg(null)
    try {
      const res = await resetSignal(sessionId)
      if (res && res.success) {
        setSuccessMsg(`Reset realizado com sucesso. Protocolo ${res.protocol} aberto automaticamente.`)
      } else {
        setErrorMsg('Falha ao reiniciar o sinal. Tente novamente.')
      }
    } catch (err: any) {
      setErrorMsg(`Erro: ${err.message || 'Falha ao processar requisição'}`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="glass rounded-2xl p-6 card-gradient">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-bold text-gray-800">Technical Support</h3>
        <span className="text-xs px-2.5 py-1 rounded-full bg-red-50 text-[#E30613] border border-red-200 font-semibold uppercase tracking-wider">
          support_technical
        </span>
      </div>
      <p className="text-sm text-gray-500 mb-5">
        Falha técnica detectada na conexão. Ações rápidas disponíveis abaixo.
      </p>

      {successMsg && (
        <div className="mb-4 p-3 bg-emerald-50 text-emerald-800 border border-emerald-250 rounded-xl text-sm shadow-sm">
          {successMsg}
        </div>
      )}

      {errorMsg && (
        <div className="mb-4 p-3 bg-red-50 text-red-800 border border-red-200 rounded-xl text-sm shadow-sm">
          {errorMsg}
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <button
          onClick={handleReset}
          disabled={loading}
          className="px-5 py-2.5 bg-[#E30613] hover:bg-[#c40510] disabled:bg-gray-250 disabled:text-gray-400 text-white rounded-xl font-semibold text-sm transition-colors shadow-md shadow-red-950/10"
        >
          {loading ? 'Reiniciando...' : 'Reset Signal'}
        </button>
        <button className="px-5 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-semibold text-sm transition-colors border border-gray-200">
          Diagnose Connection
        </button>
        <button className="px-5 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-semibold text-sm transition-colors border border-gray-200">
          View Troubleshooting Guide
        </button>
      </div>
    </div>
  )
}