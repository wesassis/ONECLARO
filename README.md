# CLARA — Memória do Relacionamento Claro

> **Uma conversa. Uma só Claro.**
> **O cliente conta uma vez. A Claro não se esquece.**

## A dor que esta plataforma resolve

O cliente da Claro atravessa várias frentes digitais — site, aplicativo,
WhatsApp, telefone — e em cada uma conta a mesma história do zero. Para o
cliente, é uma Claro só. Por trás, são muitos times, muitas inteligências,
nenhuma responsável pela jornada inteira.

Esta plataforma é a **camada de continuidade da jornada**: a memória que
costura os "ótimos diferentes" sem centralizar squads, sem derrubar call
center e sem forçar o cliente para um único canal.

## Promessa

- O cliente é reconhecido em qualquer canal — sabe-se quem ele é, o que
  já disse e onde parou.
- O cliente não repete informação (índice de repetição = zero).
- O atendente humano recebe a história pronta, não uma tela em branco.

## Como está organizado

- `frontend/` — Vite + React 18 + Tailwind (vista **Cliente** e vista **Demo**).
- `gateway/` — Node + Express + JWT (normalização e roteamento).
- `src/` — FastAPI (backend): intent engine, memória de sessão, jornada,
  analytics (DuckDB) e motor de zero repetição.
- `src/oneclaro/repetition.py` — detecta quando o cliente repete algo já
  informado e responde "você já me contou isso antes".

## Subir a plataforma

```bash
docker compose up -d --build   # backend + gateway + postgres + redis + mocks
cd frontend && pnpm dev        # interface (porta 3000)
```

## Vocabulário da equipe

- memória do relacionamento (não "camada de integração")
- jornada contínua (não "handoff")
- zero repetição (não "KPI de handoff")

## Regra de ouro

A tecnologia não muda. Mudam a linguagem, a demonstração e a métrica,
para falarem do cliente: **continuidade, memória, zero repetição**.