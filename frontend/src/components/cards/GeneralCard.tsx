import type { SessionStatus } from '../../services/api'

interface Props {
  session: SessionStatus | null
}

const faqItems = [
  { q: 'Como consultar meu plano de internet?', a: 'Você pode consultar os detalhes do seu plano acessando o menu "Meus Planos" em sua conta ou pelo aplicativo Minha Claro.' },
  { q: 'Como pagar minha fatura?', a: 'O pagamento pode ser feito via boleto bancário, cartão de crédito ou pix pelo app ou portal web.' },
  { q: 'Relatar problemas com conexão', a: 'Seu sinal está apresentando quedas ou lentidão? Use o card de Suporte Técnico para reiniciar o roteador ou agendar visitas.' },
]

export default function GeneralCard(_props: Props) {
  return (
    <div className="glass rounded-2xl p-6" style={{ background: 'linear-gradient(135deg, rgba(147, 51, 234, 0.03), rgba(147, 51, 234, 0.01))' }}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-bold text-gray-800">Dúvidas Gerais</h3>
        <span className="text-xs px-2.5 py-1 rounded-full bg-purple-50 text-purple-700 border border-purple-200 font-semibold uppercase tracking-wider">
          general_inquiry
        </span>
      </div>
      <p className="text-sm text-gray-500 mb-5">
        Como posso ajudar você hoje? Veja alguns tópicos comuns abaixo:
      </p>
      <div className="space-y-3">
        {faqItems.map((item, i) => (
          <details key={i} className="bg-white border border-gray-200 rounded-xl group transition-all shadow-sm">
            <summary className="px-4 py-3 cursor-pointer text-sm font-semibold text-gray-700 hover:text-[#E30613] transition-colors focus:outline-none">
              {item.q}
            </summary>
            <div className="px-4 pb-3 text-sm text-gray-500 leading-relaxed border-t border-gray-100 pt-2">
              {item.a}
            </div>
          </details>
        ))}
      </div>
    </div>
  )
}