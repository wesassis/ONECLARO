import { useState, useEffect, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { isPresentationPlanActivated, requestPresentationPortal } from '../services/api'

type IconName = 'chat' | 'headset' | 'history' | 'chart' | 'network' | 'smartphone' | 'user' | 'reset'

const ICON_PATHS: Record<IconName, ReactNode> = {
  chat: (
    <>
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
    </>
  ),
  headset: (
    <>
      <path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3" />
    </>
  ),
  history: (
    <>
      <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" />
      <path d="M12 7v5l4 2" />
    </>
  ),
  chart: (
    <>
      <path d="M3 3v18h18" />
      <path d="M18 17V9" />
      <path d="M13 17V5" />
      <path d="M8 17v-3" />
    </>
  ),
  network: (
    <>
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <path d="m8.59 13.51 6.83 3.98" />
      <path d="m15.41 6.51-6.82 3.98" />
    </>
  ),
  smartphone: (
    <>
      <rect x="5" y="2" width="14" height="20" rx="2" ry="2" />
      <path d="M12 18h.01" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M4.5 21a7.5 7.5 0 0 1 15 0" />
    </>
  ),
  reset: (
    <>
      <path d="M23 4v6h-6" />
      <path d="M1 20v-6h6" />
      <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
    </>
  ),
}

function TileIcon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {ICON_PATHS[name]}
    </svg>
  )
}

interface Tile {
  icon: IconName
  label: string
  desc: string
  route: string
  chip: string
  action?: 'reset'
}

const TILE_GROUPS: { group: string; tiles: Tile[] }[] = [
  {
    group: 'Começar',
    tiles: [
      {
        icon: 'chat',
        label: 'Falar com a Clara',
        desc: 'Continue seu atendimento pelo WhatsApp e Portal',
        route: '/chat',
        chip: 'bg-red-50 text-[#E30613] border-red-200',
      },
      {
        icon: 'user',
        label: 'Meu perfil',
        desc: 'Cadastro, plano e fatura',
        route: '/perfil',
        chip: 'bg-gray-100 text-gray-700 border-gray-200',
      },
    ],
  },
  {
    group: 'Seus canais',
    tiles: [
      {
        icon: 'smartphone',
        label: 'WhatsApp',
        desc: 'Converse com a Clara por este canal',
        route: '/chat',
        chip: 'bg-green-50 text-green-700 border-green-200',
      },
    ],
  },
]

const SUBSCRIBER_CARDS = [
  { icon: 'chart' as IconName, title: 'Consumo de internet', description: 'Acompanhe seu uso de upload e download.', value: '78%', chip: 'bg-red-50 text-[#E30613] border-red-200' },
  { icon: 'history' as IconName, title: 'Pagamentos', description: 'Consulte seu histórico e situação financeira.', value: 'Em dia', chip: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { icon: 'headset' as IconName, title: 'Benefícios', description: 'Veja as vantagens disponíveis para você.', value: '03 ativos', chip: 'bg-gray-100 text-gray-700 border-gray-200' },
  { icon: 'network' as IconName, title: 'Serviços contratados', description: 'Confira sua experiência Claro.', value: '03 serviços', chip: 'bg-gray-100 text-gray-700 border-gray-200' },
]

export default function HomePage() {
  const navigate = useNavigate()
  const [planActivated, setPlanActivated] = useState(isPresentationPlanActivated())

  const handleTileClick = (tile: Tile) => {
    navigate(tile.route)
  }

  useEffect(() => {
    setPlanActivated(isPresentationPlanActivated())
  }, [])

  return (
    <div className="min-h-screen bg-[#F4F4F7]">
      {/* Welcome */}
      <div className="pt-8 pb-6">
        <div className="max-w-6xl mx-auto px-6">
          {planActivated && (
            <div className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 flex items-center justify-between shadow-sm">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 border border-emerald-200 shadow-sm">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
                    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
                  </svg>
                </div>
                <div>
                  <p className="text-sm font-bold text-emerald-900">Plano atualizado com sucesso</p>
                  <p className="text-xs text-emerald-700 mt-0.5">
                    Sua mudança para o Claro Fibra 1GB realizada via WhatsApp já está ativa no sistema.
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  requestPresentationPortal()
                  navigate('/chat')
                }}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-semibold text-xs transition-colors shadow-sm shrink-0"
              >
                Falar com a Clara
              </button>
            </div>
          )}
          <h2 className="text-xl font-bold text-[#1D1D1F] tracking-tight">Olá, Carlos</h2>
          <p className="text-sm text-[#6B6B70] mt-1">
            A Clara acompanha você em todos os canais ·{' '}
            <span className="text-[#E30613] font-semibold">conta uma vez, a Claro não esquece</span>
          </p>
        </div>
      </div>

      {/* Tile groups */}
      <div className="max-w-6xl mx-auto px-6 pb-12 space-y-9">
        {TILE_GROUPS.map((group) => (
          <section key={group.group}>
            <h3 className="text-[11px] font-bold text-[#6B6B70] uppercase tracking-widest mb-4">
              {group.group}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {group.tiles.map((tile) => (
                <button
                  key={tile.label}
                  onClick={() => handleTileClick(tile)}
                  className="group relative flex flex-col items-start bg-white rounded-xl border border-[#E0E0E4] p-5 shadow-sm hover:shadow-md hover:border-[#E30613]/40 hover:-translate-y-px transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E30613]/60 text-left"
                >
                  <span
                    className={`flex h-10 w-10 items-center justify-center rounded-lg border ${tile.chip} shadow-sm`}
                  >
                    <TileIcon name={tile.icon} className="h-5 w-5" />
                  </span>
                  <h4 className="mt-3.5 text-sm font-semibold text-[#1D1D1F] group-hover:text-[#E30613] transition-colors">
                    {tile.label}
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-[#6B6B70]">{tile.desc}</p>
                </button>
              ))}
            </div>
          </section>
        ))}

        <section>
          <h3 className="text-[11px] font-bold text-[#6B6B70] uppercase tracking-widest mb-4">Sua conta</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {SUBSCRIBER_CARDS.map((card) => (
              <div key={card.title} className="bg-white rounded-xl border border-[#E0E0E4] p-4 shadow-sm">
                <span className={`flex h-9 w-9 items-center justify-center rounded-lg border ${card.chip}`}>
                  <TileIcon name={card.icon} className="h-4 w-4" />
                </span>
                <p className="mt-3 text-sm font-semibold text-[#1D1D1F]">{card.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-[#6B6B70]">{card.description}</p>
                <p className="mt-3 text-lg font-black text-[#1D1D1F]">{card.value}</p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Footer */}
      <div className="border-t border-[#E0E0E4] bg-white py-4">
        <div className="max-w-6xl mx-auto px-6 flex items-center justify-between text-[10px] text-[#6B6B70]">
          <span>CLARO | Clara — plataforma de continuidade da jornada</span>
          <span>v0.2.0 · promessa: zero repetição</span>
        </div>
      </div>
    </div>
  )
}