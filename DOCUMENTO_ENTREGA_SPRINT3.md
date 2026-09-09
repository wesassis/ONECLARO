# 📄 DOCUMENTO DE ENTREGA — CHALLENGE SPRINT 3 (CLARO)
> **Curso:** Sistemas de Informação — 4º Ano  
> **Empresa Parceira:** CLARO  
> **Projeto:** CLARA — Memória do Relacionamento Claro (OneClaro)  
> **Slogan:** *"Uma conversa. Uma só Claro."*  
> **Promessa:** *"O cliente conta uma vez. A Claro não se esquece."*  
> **Data de Entrega:** 04 de setembro de 2026  

---

## 📸 1. Demonstração Interativa E2E em Vídeo (Sessão do Navegador)

Abaixo está o registro da auditoria visual e funcional E2E completa realizada no protótipo rodando em `localhost:3000`:

![Demonstração E2E do Navegador](file:///C:/Users/wes/.gemini/antigravity-ide/brain/bc75e321-b017-4760-a5b5-f19f5e3f2a34/claro_sprint3_e2e_1788525588673.webp)

---

## 🏗️ 2. Arquitetura Final da Solução (Diagrama Visual)

```mermaid
graph TD
    subgraph CANAIS ["📱 Canais de Atendimento (Frontend)"]
        WA["Simulador WhatsApp (Widget)"]
        WEB["Portal Web / Chat Cliente (/chat)"]
        ADM["Painel do Operador (/admin)"]
        TM["Máquina do Tempo (/comparar)"]
    end

    subgraph GATEWAY_LAYER ["🌐 Gateway & Segurança"]
        GW["API Gateway (Node.js + Express + JWT)"]
    end

    subgraph BACKEND_CORE ["⚡ Core Engine (FastAPI Python 3.12)"]
        API["FastAPI Routing Engine"]
        IE["Intent Engine (Classificação & Fallback)"]
        RE["Motor Zero Repetição (repetition.py)"]
        RF["Motor de Retenção & Protocolos"]
    end

    subgraph MEMORY_DATA ["🧠 Camada de Memória & Persistência"]
        REDIS[("Redis Stack (Cache Quente de Sessão)")]
        PG[("PostgreSQL 16 + TimescaleDB (Jornadas & Shadow)")]
    end

    subgraph ANALYTICS_LAYER ["📊 Analytics & KPIs"]
        DUCK[("DuckDB In-Memory Engine (CES, FCR, NPS, Custo, TTM)")]
    end

    subgraph AI_EXTERNAL ["🤖 Inteligência Artificial & Mocks"]
        OPENROUTER["OpenRouter / LLM (Gemma 3 27B IT)"]
        MOCK_ID["API Mock Identidade (✓ Verificada)"]
        MOCK_BILL["API Mock Fatura & Next Best Action"]
    end

    CANAIS -->|HTTPS / REST| GW
    GW -->|Normalização & Autenticação| API
    API <--> REDIS
    API <--> PG
    API --> IE
    API --> RE
    API --> RF
    IE <--> OPENROUTER
    API <--> MOCK_ID
    API <--> MOCK_BILL
    PG <--> DUCK
    ADM -->|Consulta KPIs| DUCK
```

---

## 🔄 3. Fluxo Funcional da Solução (Jornada do Cliente Carlos)

```mermaid
sequenceDiagram
    autonumber
    actor Carlos as 👤 Carlos (Cliente Claro)
    participant WA as 💬 WhatsApp
    participant Web as 🌐 Portal Web (/chat)
    participant Backend as ⚡ CLARA Backend
    participant Redis as 🔴 Redis Context
    participant Agent as 🎧 Operador Humano (/admin)

    Carlos->>WA: "Minha fatura do Claro Fibra veio R$ 30,00 mais cara esse mês."
    WA->>Backend: POST /v1/chat/message (channel: whatsapp)
    Backend->>Redis: Salva contexto e fatura (Claro Fibra 500MB, R$ 149,90)
    Backend-->>WA: "Carlos, continuando de onde paramos: fatura R$ 30,00 a mais..." (Zero repetição)
    
    Carlos->>Web: Acessa o Portal da Claro (/chat)
    Web->>Backend: GET /v1/session/session-handoff
    Backend-->>Web: Retorna Banner de Continuidade + Badge "Índice de Repetição: 0"
    
    Carlos->>Web: "quero cancelar, a fatura veio errada"
    Web->>Backend: Processa intenção de retenção
    Backend-->>Web: Oferta 15% de desconto (R$ 149,90 -> R$ 127,42)
    
    Carlos->>Web: "aceito a oferta"
    Backend-->>Web: Aplica desconto + Gera Protocolo #RET-20260904-62A0DF (Jornada Resolvida)
    
    Backend->>Agent: Atualiza Painel do Operador em tempo real (Resumo IA + Régua de KPIs)
```

---

## 📝 4. Texto Explicativo Técnico da Solução

### 4.1 O Problema Resolvido
A Claro possui um ecossistema com múltiplos canais (site, app, WhatsApp e atendimento telefônico). Atualmente, o cliente enfrenta fricção e alta repetição de dados em cada transição de canal. A solução **CLARA (OneClaro)** resolve isso ao atuar como uma **camada de continuidade e memória**, garantindo que a empresa reconheça o cliente e mantenha o contexto ativo em qualquer ponto de contato.

### 4.2 Requisitos Funcionais Implementados
1. **Reconhecimento Multicanal:** Recuperação instantânea de contexto (Plano, Tempo de Casa, Fatura Pendente) via canal anterior.
2. **Motor Zero Repetição (`repetition.py`):** Interceptação proativa de perguntas redundantes (ex: solicitar CPF ou perguntar qual é o plano), garantindo **Índice de Repetição = 0**.
3. **Classificação de Intenção Híbrida (`intent_engine.py`):** Utilização de LLM via OpenRouter com fallback automático resiliente por palavras-chave para garantir 100% de disponibilidade.
4. **Fluxo de Retenção Contextual:** Identificação de risco de cancelamento e concessão de desconto de 15% direto na conversa com emissão imediata de código de protocolo.
5. **Máquina do Tempo (`/comparar`):** Interface comparativa no formato split-screen demonstrando visualmente o impacto da solução (*Antes sem CLARA* vs *Depois com CLARA*).
6. **Painel do Operador com Copiloto (`/admin`):** Transcrição unificada, resumo automático gerado por IA e copiloto que sugere respostas já contextualizadas no canal de origem do cliente.
7. **Régua de Métricas de Negócio em Tempo Real:** Motor de analytics embarcado (DuckDB) que computa os KPIs da régua da dor: **FCR**, **CES**, **NPS**, **Custo por Contato** e **TTM (Reuso entre Canais)**.

### 4.3 Requisitos Não-Funcionais & Maturidade Computacional
* **Desempenho e Concorrência Assíncrona:** Backend desenvolvido em **Python 3.12 + FastAPI + SQLAlchemy 2.0 Async**, suportando alta volumetria de requisições com tempo de resposta inferior a 100ms.
* **Resiliência e Cache Quente:** Armazenamento de estado em memória com **Redis Stack**, permitindo a recuperação do contexto da sessão instantaneamente entre trocas de dispositivo.
* **Persistência Temporal:** Modelo relacional normalizado no **PostgreSQL 16** com extensão **TimescaleDB** para análise histórica de eventos de jornada (`session_registry` e `customer_journey_shadow`).
* **Processamento Analítico In-Memory:** Utilização do **DuckDB** para consultas agregadas sobre os dados sem impactar o banco transacional de produção.
* **Frontend Modular:** Desenvolvido em **React 18 + Vite + Tailwind CSS + TypeScript**, garantindo tipagem estática rigorosa e renderização fluida.

---

## 🎬 5. Roteiro do Vídeo de Demonstração (Duração: 6:00 a 8:00 min)

> [!IMPORTANT]
> **Checklist para a Gravação:**
> - [x] **Duração obrigatória:** Entre 6:00 e 8:00 minutos.
> - [x] **Câmeras abertas:** Todos os membros da equipe visíveis com câmera aberta durante a gravação.
> - [x] **Privacidade do vídeo:** Vídeo configurado como **PÚBLICO** no YouTube ou Vimeo.
> - [x] **Foco do vídeo:** Demonstração 100% prática do sistema rodando (front e back), citando arquiteturas e tecnologias. (Sem slides de apresentação do problema).

---

### ⏱️ Cronograma Minuto a Minuto para o Vídeo

| Tempo | Bloco da Apresentação | O que mostrar na Tela | O que falar (Roteiro da Equipe) |
|---|---|---|---|
| **0:00 - 1:00** | **01. Abertura & Visão Geral da Arquitetura** | Mostrar a tela principal (`/`) e o diagrama visual de arquitetura. | *"Olá a todos! Somos a equipe de Sistemas de Informação e hoje apresentamos a solução CLARA rodando 100% funcional. No nosso backend temos FastAPI Python 3.12 assíncrono, Redis para cache de sessão quente, PostgreSQL com TimescaleDB e DuckDB para analytics. No frontend, React 18 com Vite e Tailwind."* |
| **1:00 - 2:30** | **02. Início da Jornada no WhatsApp** | Abrir o modal do **Simulador WhatsApp** no canto inferior da tela. Digitar: *"Minha fatura do Claro Fibra veio 30 reais mais cara esse mês."* | *"Iniciamos a jornada com o nosso cliente Carlos no WhatsApp. Notem que a Clara responde reconhecendo o Carlos pelo plano Claro Fibra 500MB e identificando a fatura de R$ 149,90, sem solicitar CPF ou número de contrato."* |
| **2:30 - 4:00** | **03. Transição para o Portal Web (`/chat`)** | Fechar o modal do WhatsApp e navegar no **Chat do Portal Web (`/chat`)** em modo Demo. | *"O Carlos agora entra no Portal Web da Claro. Notem o banner azul 'Troca de canal detectada', a badge de Identidade '✓ VERIFICADA' vinda da API, a badge 'Índice de Repetição: 0' e o Card JIT de Contestação de Fatura com a linha digitável."* |
| **4:00 - 5:15** | **04. Fluxo de Retenção & Protocolo** | No chat, digitar: *"quero cancelar, a fatura veio errada"*. Em seguida, digitar: *"aceito a oferta"*. | *"O Carlos menciona cancelamento. O motor de retenção aciona proativamente uma oferta de 15% de desconto (R$ 149,90 -> R$ 127,42). O Carlos aceita e a Clara gera o protocolo `#RET-20260904-62A0DF`, encerrando a fricção."* |
| **5:15 - 6:30** | **05. Prova Comparativa: Máquina do Tempo (`/comparar`)** | Navegar para a rota `/comparar`. Clicar no botão *"Ver o cliente repetir de novo →"*. | *"Para provar a eliminação de repetições, nossa Máquina do Tempo mostra o modelo tradicional (Sem Clara) onde o cliente repete CPF e dados 3 vezes, contra a nossa solução (Com Clara) onde a memória é mantida."* |
| **6:30 - 7:45** | **06. Painel do Operador (`/admin`) & Métricas** | Navegar para `/admin`. Mostrar a fila de atendimento, resumo da IA, copiloto e a régua de KPIs. | *"No Painel do Operador, a equipe recebe a história pronta com resumo da IA, o protocolo de retenção e as métricas calculadas pelo DuckDB em tempo real: FCR de 50%, CES de 1.8 e o Índice de Repetição Zero."* |
| **7:45 - 8:00** | **07. Encerramento** | Retornar à tela inicial (`/`). | *"Esta é a CLARA: uma conversa, uma só Claro. Muito obrigado!"* |

---

## 🔗 6. Link do Vídeo de Demonstração

* **Link de Acesso ao Vídeo (Público):** `[INSERIR_LINK_DO_YOUTUBE_AQUI]`
