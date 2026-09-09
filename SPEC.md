# SPEC — CLARA (ONECLARO)

## Plataforma de Continuidade da Jornada

> **Promessa central:** CONTA UMA VEZ. A CLARO NÃO SE ESQUECE.
> **Slogan:** Uma conversa. Uma só Claro.

---

## 1. Visão Geral (Problem-Solution Fit)

### 1.1 O Problema

A Claro cresceu rápido e fragmentou a experiência do cliente. Hoje:

- O cliente atravessa site, app, WhatsApp e telefone — e em cada canal conta a mesma história do zero.
- Existem três WhatsApps "oficiais" (e-commerce, atendimento, suporte), cada um com sua própria inteligência, sem memória compartilhada.
- Squads diferentes constroem integrações idênticas de forma independente (retrabalho, lentidão, alto custo de manutenção).
- O cliente não confia: "será que eu estou na Claro mesmo? Será que não é golpe?"

**Frase que define a dor:** *"Para o cliente, é uma Claro só — não são 25 Claros."*

### 1.2 A Solução

**CLARA** é a camada de continuidade da jornada: a memória que costura os "ótimos diferentes" sem centralizar squads, sem derrubar o call center e sem forçar o cliente para um único canal.

A plataforma oferece duas visões:

- **Vista Cliente** — conversa limpa, sem tecnicismos, onde a Clara abre com saudação de memória ("Carlos, continuando de onde paramos...")
- **Vista Demo** — mostra a prova: painel "Memória da Jornada", índice de repetição, mapa da jornada, cards JIT, métricas na régua da dor

---

## 2. Arquitetura Técnica (The Stack)

| Camada | Tecnologia | Função |
|---|---|---|
| Frontend | React 18 + Vite + Tailwind + TypeScript | Interface do cliente e do operador (vista Cliente + Demo) |
| Gateway | Node + Express + JWT | Roteamento, autenticação, normalização |
| Backend | Python 3.12 + FastAPI + SQLAlchemy 2 Async | API de chat, sessão, jornada, ingestão |
| Banco | PostgreSQL 16 + TimescaleDB | Persistência de contexto, sessões, jornada |
| Cache | Redis Stack | Sessão quente, contexto temporário |
| Analytics | DuckDB (in-memory) + postgres_scanner | KPIs (CES, FCR, consistência) |
| IA | OpenRouter + LLM (gemma-3-27b-it) | Classificação de intenção, fallback por keywords |
| Infra | Docker & Docker Compose | Portabilidade, serviços orquestrados |

---

## 3. Funcionalidades Implementadas

### 3.1 Homepage (Central Fiori)

Rota `/` — painel central com tiles agrupados por categoria:

- **Atendimento:** Chat Cliente, Painel do Operador, Máquina do Tempo
- **Monitoramento:** Métricas, Canais
- **Ferramentas:** Simulador WhatsApp, Resetar Demo

Cada tile navega para a rota correspondente. O tile "Resetar Demo" chama o endpoint de reset diretamente.

### 3.2 Chat Cliente (Vista Cliente + Demo)

Rota `/chat` — interface conversacional com dois modos:

**Vista Cliente** (padrão):
- Saudação "Clara · memória restaurada" que abre com o primeiro assunto real da conversa
- Histórico de mensagens com labels "Cliente" / "Clara"
- Input para enviar mensagens
- **Zero tecnicismos** — sem badges de intent, sem canal por mensagem, sem métricas

**Vista Demo** (switch no topo):
- Tudo da vista Cliente +
- Painel "Memória da Jornada" (canal de origem, plano, tenure, assunto)
- Badge "Índice de repetição: 0 · meta zero ✓" (verde) / "falha da promessa" (vermelho)
- Badge "Troca de canal · memória mantida"
- "A Clara já sabe" (resumo da IA)
- **Mapa da Jornada** — linha cronológica de canais (azul) e assuntos (verde) com setas →
- Cards JIT Context (Support, Billing, Handoff, General)

### 3.3 Máquina do Tempo

Rota `/comparar` — split-screen lado a lado:

| Esquerda — Sem Clara | Direita — Com Clara |
|---|---|
| Experiência fragmentada | Continuidade preservada |
| Carlos liga, informa CPF/nome/conta | Clara já reconhece a jornada |
| Bot pergunta tudo de novo | Zero repetição |
| Atendente pede CPF, plano, conta | Operador recebe a história pronta |
| "Informação perdida ✗" em cada etapa | "Você já me contou isso antes" |
| ⚠ 3 repetições · frustração · abandono | ✓ promesa: conta uma vez |

- Botão "Ver o cliente repetir de novo →" revela a terceira repetição
- Auto-reseta o demo ao carregar
- Lado direito usa `session-handoff` (3 canais: telefone → whatsapp → web)

### 3.4 Painel do Operador

Rota `/admin` — redirecionado para a régua da dor:

- **"Painel do Operador · Clara"** (não mais "PCEU Admin")
- Fila separa **"continuidade"** (azul) de **"novo"** (cinza)
- Bloco **"Jornada contínua — prova de convergência"** mostra:
  - Número de canais percorridos
  - Fluxo de canais (telefone → whatsapp → web)
  - Badges dos assuntos detectados
  - "memória preservada em todos os canais"
- **"Clara reconhece a jornada — resumo"** (resumo da IA)
- **"História da jornada — transcrição"** (conversa completa)
- Métricas na régua: **FCR**, **CES**, **Jornadas aguardando continuidade**, **Índice de repetição** (lido do contexto real)

### 3.5 Motor de Zero Repetição

`src/oneclaro/repetition.py`:

- Detecta quando o cliente repete um tópico **consecutivo** (mesmo intent)
- Detecta valor de fatura, CPF, telefone repetidos (mesmo que não consecutivos)
- Resposta da Clara: *"Você já me contou isso antes — eu guardei a sua história aqui. Não precisa repetir nada."*
- Contador `repetition_count` no contexto da sessão
- Badge no painel: verde "0 · meta zero ✓" / vermelho "falha da promessa"

### 3.6 Classificação de Intenção (Intent Engine)

`src/oneclaro/intent_engine.py` + LLM (OpenRouter):

| Intent | Exemplo | Resposta |
|---|---|---|
| `support_technical` | "minha internet caiu" | Suporte técnico acionado |
| `billing_dispute` | "fatura veio errada" | Verificação financeira |
| `plan_change` | "quero mudar de plano" | Sugestão contextual com plano atual |
| `cross_channel_handoff` | "falei no WhatsApp" | Continuidade de canal |
| `out_of_scope` | "dor de barriga" | Redirecionamento educado |
| `general_inquiry` | resto | Busca informação |

### 3.7 Três Canais no Histórico

O `reset-demo` sementeia `session-handoff` com:

1. **Telefone** — "Liguei porque minha fatura veio R$ 30,00 mais cara"
2. **WhatsApp** — "Quero cancelar minha assinatura, fatura errada"
3. **Web** — "Acessei o site para ver se a fatura foi corrigida"

Isso permite que a Máquina do Tempo e o Admin Panel provem a convergência cross-canal.

---

## 4. Rotas da Aplicação

| Rota | Componente | Descrição |
|---|---|---|
| `/` | HomePage | Homepage central com tiles |
| `/chat` | JITDashboard | Chat Cliente + Demo |
| `/admin` | AdminPanel | Painel do Operador |
| `/comparar` | TimeMachine | Máquina do Tempo (antes/depois) |

---

## 5. Modelagem de Dados

### Tabela: `session_registry`

| Campo | Tipo | Descrição |
|---|---|---|
| `session_id` | VARCHAR PK | ID único da sessão |
| `user_id` | UUID FK | Identificador do cliente |
| `channel` | VARCHAR | Canal atual (web, whatsapp, telefone) |
| `status` | VARCHAR | active / inactive |
| `context` | JSONB | Plano, tenure, histórico de mensagens, `repetition_count`, `last_repetition` |
| `last_intent` | VARCHAR | Última intenção detectada |
| `handoff_pending` | BOOLEAN | Aguardando operador humano |
| `handoff_reason` | TEXT | Motivo do handoff |
| `started_at` | TIMESTAMP | Início da sessão |
| `last_activity` | TIMESTAMP | Última interação |
| `ended_at` | TIMESTAMP | Fim da sessão |

### Tabela: `customer_journey_shadow`

| Campo | Tipo | Descrição |
|---|---|---|
| `user_id` | UUID PK | Identificador do cliente |
| `last_channel` | VARCHAR | Último canal detectado |
| `current_intent` | VARCHAR | Intenção atual |
| `context_metadata` | JSONB | Payload com detalhes |
| `updated_at` | TIMESTAMP | Última atualização |

---

## 6. Plano de Demonstração (The Pitch Flow)

1. **Abertura:** Pergunta "quantas vezes você contou a mesma história?" → Carlos, fatura, 3 repetições
2. **A dor:** Frases literais do briefing (tabela "eles disseram → nós respondemos")
3. **A promessa:** "Conta uma vez. A Claro não se esquece."
4. **A prova:** Demo da Máquina do Tempo (split-screen antes/depois)
5. **O caminho:** 90 dias → 6-9 meses → 12+ meses (incremental)
6. **O pedido:** 1 fluxo, 2 canais, régua da promessa

---

## 7. Métricas de Sucesso (KPIs)

| Métrica | Descrição | Meta |
|---|---|---|
| **Índice de repetição** | Cliente nunca repete informação | **0** |
| **CES** | Esforço do cliente | Reduzir |
| **FCR** | Resolução no primeiro contato | Aumentar |
| **NPS** | Promotores vs detratores | Aumentar |
| **Custo por contato** | Transbordo para call center | Reduzir |

---

## 8. Vocabulário da Equipe

| Usar | Não usar |
|---|---|
| memória do relacionamento | camada de integração |
| jornada contínua | handoff |
| zero repetição | KPI de handoff |
| Clara | PCEU / Shadow Layer |
| vista Cliente / Demo | — |

---

## 9. Regra de Ouro

> A tecnologia não muda. Mudam a linguagem, a demonstração e a métrica, para falarem do cliente: **continuidade, memória, zero repetição**.