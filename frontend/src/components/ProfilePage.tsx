import { Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { getPresentationStage, isPresentationPlanActivated, getSession } from '../services/api'

const baseProfile = {
  name: 'Carlos Mendes',
  email: 'carlos.mendes@example.com',
  phone: '(11) 9****-9999',
  document: '***.***.***-**',
  plan: 'Claro Fibra 500MB',
  status: 'Ativo',
  tenure: '38 meses',
  invoice: 'R$ 149,90',
  dueDate: '25/05',
}

export default function ProfilePage() {
  const [planActivated, setPlanActivated] = useState(isPresentationPlanActivated())
  const [presentationStage, setPresentationStage] = useState(getPresentationStage())
  const [showSuccess, setShowSuccess] = useState(isPresentationPlanActivated())
  const [sessionSubject, setSessionSubject] = useState('Consulta de conexão')

  useEffect(() => {
    const refresh = async () => {
      setPlanActivated(isPresentationPlanActivated())
      setPresentationStage(getPresentationStage())
      setShowSuccess(true)
      try {
        const s = await getSession('session-live')
        if (s?.current_intent === 'plan_change' || isPresentationPlanActivated()) {
          setSessionSubject('Upgrade Claro Fibra 1GB')
        } else if (s?.current_intent === 'support_technical') {
          setSessionSubject('Diagnóstico de conexão')
        } else if (s?.current_intent === 'billing_dispute') {
          setSessionSubject('Contestação de fatura')
        } else {
          setSessionSubject('Atendimento Clara')
        }
      } catch {
        // keep fallback
      }
    }
    refresh()
    window.addEventListener('clara:presentation-plan-activated', refresh)
    window.addEventListener('storage', refresh)
    const timer = window.setTimeout(() => setShowSuccess(false), 4200)
    return () => {
      window.removeEventListener('clara:presentation-plan-activated', refresh)
      window.removeEventListener('storage', refresh)
      window.clearTimeout(timer)
    }
  }, [])
  const profile = planActivated
    ? { ...baseProfile, plan: 'Claro Fibra 1GB', invoice: 'R$ 119,90', dueDate: '25/05' }
    : baseProfile
  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {showSuccess && planActivated && (
        <div className="fixed top-20 right-6 z-50 flex items-start gap-3 w-[min(360px,calc(100vw-3rem))] rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-900 shadow-lg animate-slide-in" role="status">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-black text-white">✓</span>
          <div>
            <p className="text-sm font-bold">Novo plano ativado com sucesso</p>
            <p className="mt-0.5 text-xs text-emerald-700">Claro Fibra 1GB · R$ 119,90 por 12 meses</p>
          </div>
        </div>
      )}
      <header className="flex items-center justify-between border-b border-gray-200 pb-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Minha Claro</p>
          <h2 className="text-2xl font-black tracking-tight text-gray-900">Meu perfil</h2>
          <p className="text-sm text-gray-500 mt-1">Informações básicas da sua conta.</p>
        </div>
        <Link to="/chat" className="text-sm font-semibold text-[#E30613] hover:underline">
          Voltar para o chat
        </Link>
      </header>

      <section className="grid grid-cols-1 md:grid-cols-[1.1fr_0.9fr] gap-4">
        <div className="bg-white border border-gray-200 rounded-lg p-5">
          <div className="flex items-center gap-3 pb-4 border-b border-gray-100">
            <div className="w-11 h-11 rounded-full bg-red-50 border border-red-100 text-[#E30613] flex items-center justify-center font-black">
              CM
            </div>
            <div>
              <h3 className="font-bold text-gray-900">{profile.name}</h3>
              <p className="text-xs text-gray-500">Cliente há {profile.tenure}</p>
            </div>
            <span className="ml-auto text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-2 py-1">
              {profile.status}
            </span>
          </div>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 pt-4">
            <div>
              <dt className="text-[10px] font-bold uppercase tracking-wider text-gray-400">E-mail</dt>
              <dd className="text-sm text-gray-800 mt-1">{profile.email}</dd>
            </div>
            <div>
              <dt className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Telefone</dt>
              <dd className="text-sm text-gray-800 mt-1">{profile.phone}</dd>
            </div>
            <div>
              <dt className="text-[10px] font-bold uppercase tracking-wider text-gray-400">CPF</dt>
              <dd className="text-sm text-gray-800 mt-1">{profile.document}</dd>
            </div>
            <div>
              <dt className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Cadastro</dt>
              <dd className="text-sm text-gray-800 mt-1">Ativo desde 2023</dd>
            </div>
          </dl>
        </div>

        <div className="bg-white border border-gray-200 rounded-lg p-5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Plano atual</p>
          <h3 className="text-lg font-bold text-gray-900 mt-2">{profile.plan}</h3>
          <p className="text-sm text-gray-500 mt-1">Internet residencial Claro Fibra</p>
          <div className="mt-5 pt-4 border-t border-gray-100 flex items-end justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Próxima fatura</p>
              <p className="text-xl font-black text-gray-900 mt-1">{profile.invoice}</p>
              <p className="text-xs text-gray-500">Vencimento em {profile.dueDate}</p>
            </div>
            <span className="text-xs font-semibold text-gray-500">{planActivated ? 'Promoção ativa · 12 meses' : 'Em aberto'}</span>
          </div>
        </div>
      </section>

      <section className="bg-white border border-gray-200 rounded-lg p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Resumo da jornada</p>
            <h3 className="font-bold text-gray-900 mt-1">
              {presentationStage >= 1 ? 'Contexto da conversa' : 'Pronto para atendimento'}
            </h3>
          </div>
          <span className="text-xs font-semibold text-gray-500">
            {presentationStage >= 4 ? 'WhatsApp → Portal' : presentationStage >= 1 ? 'WhatsApp' : 'Nenhum canal ativo'}
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="border border-gray-100 rounded-md p-3 bg-gray-50/70">
            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Assunto</p>
            <p className="text-sm font-semibold text-gray-800 mt-1">
              {presentationStage >= 1 ? sessionSubject : 'Nenhuma conversa iniciada'}
            </p>
          </div>
          <div className="border border-gray-100 rounded-md p-3 bg-gray-50/70">
            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Oferta disponível</p>
            <p className="text-sm font-semibold text-gray-800 mt-1">
              {presentationStage >= 3 || planActivated ? 'Claro Fibra 1GB' : 'Nenhuma oferta disponível'}
            </p>
          </div>
          <div className="border border-gray-100 rounded-md p-3 bg-gray-50/70">
            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Memória</p>
            <p className="text-sm font-semibold text-gray-800 mt-1">
              {presentationStage >= 1 ? 'Contexto em construção' : 'Aguardando atendimento'}
            </p>
          </div>
        </div>
      </section>

      <section>
        <div className="flex items-end justify-between mb-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Painel do assinante</p>
            <h3 className="font-bold text-gray-900 mt-1">Mais informações da sua conta</h3>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white border border-gray-200 rounded-lg p-4">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Consumo</p>
              <span className="text-[10px] font-semibold text-gray-500">este mês</span>
            </div>
            <p className="text-2xl font-black text-gray-900 mt-3">78%</p>
            <div className="h-1.5 bg-gray-100 rounded-full mt-2 overflow-hidden">
              <div className="h-full w-[78%] bg-[#E30613] rounded-full" />
            </div>
            <p className="text-xs text-gray-500 mt-2">Uso elevado de upload e download</p>
          </div>

          <div className="bg-white border border-gray-200 rounded-lg p-4">
            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Pagamentos</p>
            <p className="text-2xl font-black text-gray-900 mt-3">Em dia</p>
            <p className="text-xs text-gray-500 mt-2">Último pagamento em 25/04</p>
            <button className="text-xs font-semibold text-[#E30613] mt-3" type="button">Ver pagamentos</button>
          </div>

          <div className="bg-white border border-gray-200 rounded-lg p-4">
            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Benefícios</p>
            <p className="text-2xl font-black text-gray-900 mt-3">03 ativos</p>
            <p className="text-xs text-gray-500 mt-2">Wi-Fi protegido, instalação e suporte</p>
            <button className="text-xs font-semibold text-[#E30613] mt-3" type="button">Ver benefícios</button>
          </div>

          <div className="bg-white border border-gray-200 rounded-lg p-4">
            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Suporte</p>
            <p className="text-2xl font-black text-gray-900 mt-3">Sem chamados</p>
            <p className="text-xs text-gray-500 mt-2">Nenhuma visita técnica agendada</p>
            <button className="text-xs font-semibold text-[#E30613] mt-3" type="button">Consultar suporte</button>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-gray-200 rounded-lg p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Serviços contratados</p>
              <h3 className="font-bold text-gray-900 mt-1">Sua experiência Claro</h3>
            </div>
          </div>
          <div className="divide-y divide-gray-100 mt-4">
            {['Claro Fibra', 'Wi-Fi protegido', 'Atendimento Clara'].map((service) => (
              <div key={service} className="flex items-center justify-between py-3 text-sm">
                <span className="text-gray-700">{service}</span>
                <span className="text-xs font-semibold text-emerald-700">Ativo</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-gray-50 border border-gray-200 rounded-lg p-5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Atalhos</p>
          <h3 className="font-bold text-gray-900 mt-1">Ações rápidas</h3>
          <div className="grid grid-cols-2 gap-2 mt-4">
            {['Segunda via', 'Alterar vencimento', 'Indicar amigo', 'Falar com suporte'].map((action) => (
              <button key={action} type="button" className="text-left bg-white border border-gray-200 rounded-md px-3 py-2.5 text-xs font-semibold text-gray-700 hover:border-gray-300">
                {action}
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
