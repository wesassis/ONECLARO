# Propósito (a dor vem antes da tecnologia)

O cliente da Claro conta a mesma história três vezes, em três canais, e
desconfia da própria marca. O problema não é qualidade — é integração:
"para o cliente, é uma Claro só — não são 25 Claros".

Este projeto é a **camada de continuidade da jornada**: a memória que
costura os "ótimos diferentes". A tecnologia abaixo é o *meio*. O fim é
o cliente que não repete (índice de repetição = zero).

> Promessa: **CONTA UMA VEZ. A CLARO NÃO SE ESQUECE.**

A seguir, o detalhamento técnico da stack (o "como").

---

# Stack técnica

1. Orquestração e Backend (The Core)
Para gerenciar a lógica dos "mini-apps" e o roteamento de mensagens de forma robusta.

Linguagem & Framework: Python 3.12+ com FastAPI.

Por que: O FastAPI é assíncrono por natureza (essencial para lidar com alta volumetria), possui documentação automática (Swagger) para as squads e é a linguagem padrão para interagir com os SDKs de IA do Google.

Orquestrador de Workflows: Temporal.io (Open Source).

Uso específico: Essencial para garantir que transações complexas (ex: mudança de plano que depende de 3 APIs diferentes) não fiquem em estado inconsistente se uma API falhar. Ele gerencia retentativas e estado de longa duração.

Integração de IA: LangChain (Framework OS) para conectar o FastAPI ao Google Vertex AI, gerenciando o histórico de chat e a seleção de ferramentas (tools).

2. Gateway e Comunicação (The Nervous System)
Centralização e segurança das 2.000+ APIs.

API Gateway: Kong Gateway (OSS).

Uso: Centraliza autenticação, rate limiting (para não derrubar o legado) e transformação de protocolos. É extremamente performático e extensível via plugins em Lua ou Go.

Mensageria & Eventos: Apache Kafka.

Uso: Para processar os 25 bilhões de hits de forma assíncrona. Se um bot de suporte gera um log ou um evento de rede, o Kafka distribui essa informação para os módulos de análise sem onerar o tempo de resposta do cliente.

Service Mesh: Istio.

Uso: Para telemetria e segurança mútua (mTLS) entre os microserviços das squads dentro do cluster Kubernetes.

3. Persistência e Memória (The Memory)
Garantindo que a IA saiba quem é o cliente em milissegundos.

Banco de Dados de Vetores (RAG): Qdrant ou Milvus (Versões Open Source).

Uso: Armazenar os embeddings de manuais da Claro e ofertas. Ambas são otimizadas para produção e suportam bilhões de vetores com busca por similaridade ultrarrápida.

Cache de Sessão e Contexto: Redis (Stack).

Uso: Armazenar o estado da conversa "quente". Se o usuário alternar entre o portal e o WhatsApp em menos de 30 minutos, o Redis fornece o contexto instantaneamente.

Banco de Dados Transacional: PostgreSQL com a extensão TimescaleDB (para análise de logs e métricas de uso em tempo real).

4. Frontend e Interface (The Skin)
Modularidade para que as squads contribuam de forma independente.

Micro-frontends: Module Federation (Webpack 5) com React.

Uso: Permite que o "Módulo de Fatura" seja desenvolvido e deployado pela Squad Financeira sem afetar o "Módulo de Suporte" no Portal do Assinante.

Mobile: Flutter (Open Source da Google).

Uso: UI única para Android e iOS, garantindo que a experiência conversacional seja fluida e performática como no app do Itaú.

5. Operação e Controle (The Control - Six Sigma)
Monitoramento rigoroso para encerrar gargalos.

Observabilidade: Prometheus (Métricas) e Grafana (Dashboards).

Tracing (Rastreamento): Jaeger (Open Source).

Uso: Crucial para telecom. Se uma resposta da IA demorar 5 segundos, o Jaeger mostra exatamente qual das 2.000 APIs ou qual nó da rede causou o atraso.

Containerização: Kubernetes (K8s) rodando em infraestrutura própria ou Anthos (para manter a filosofia de nuvem híbrida).