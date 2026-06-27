# Plano de Ajustes — PCEU Claro (Stack Minimalista)

> **Para quem:** desenvolvedor(a) júnior.
> **Objetivo:** corrigir as pendências identificadas na auditoria do projeto e deixar a base 100% alinhada ao plano original, sem introduzir dependências novas (continua sendo Python `http.server` + SQLite + jQuery + mocks JSON).
> **Onde fica o projeto:** todos os arquivos ficam na pasta `pceu-completo/`. **Ignore** as pastas `src/`, `gateway/`, `alembic/`, `docker-compose.yml` etc. — elas são de outra stack e NÃO fazem parte deste trabalho.

---

## 0. Antes de começar (Setup do ambiente)

Leia esta seção inteira antes de tocar em qualquer arquivo.

### Checklist
- [ ] Ter Python 3.11+ instalado. Confirme com: `python --version`
- [ ] Abrir o terminal **na pasta `pceu-completo/`** (não na raiz).
- [ ] **Matar qualquer servidor antigo** que esteja rodando na porta 8080 antes de subir um novo. No Windows PowerShell:
  ```powershell
  Get-NetTCPConnection -LocalPort 8080 -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
  ```
- [ ] Subir o servidor: `python server.py` (deixe rodando em um terminal).
- [ ] Em **outro** terminal, rodar a suíte limpa: `python test_flow.py --reset`
- [ ] Confirmar que aparece `Results: 49/49 passed / 0 failed`.

### Critério de aceite
- ✅ O servidor sobe sem erro e mostra `PCEU Claro - Servidor rodando em http://localhost:8080`.
- ✅ `python test_flow.py --reset` retorna 49/49 passando **antes** de você começar a mexer (assim você sabe que qualquer falha futura foi causada pelas suas mudanças).

### Regras gerais para todas as tarefas
- **Não** adicione bibliotecas externas (nada de `pip install`). Use só a biblioteca padrão do Python e jQuery (que já vem via CDN).
- Sempre que terminar uma tarefa, rode `python test_flow.py --reset` de novo e confirme que **nada quebrou**.
- ⚠️ **EXECUÇÃO SEQUENCIAL (CRÍTICO):** Nunca execute tarefas em paralelo. Todas compartilham o mesmo servidor (porta 8080) e/ou os mesmos arquivos (`server.py`, `test_flow.py`, `index.html`). Subagentes paralelos brigam pela porta e pelos arquivos, causando travamentos. Siga a ordem de prioridade abaixo: uma tarefa por vez, do começo ao fim.
- Faça **um commit por tarefa** com mensagem clara (ex: `fix: corrige ordem de regras do NLU para upsell`).
- Trabalhe em uma branch nova: `git checkout -b ajustes-pceu`.

---

## TAREFA 1 — Corrigir a ordem das regras do NLU (bug de classificação de upsell)

### Contexto / Problema
No arquivo `pceu-completo/server.py`, a função `analyze_message` (por volta da **linha 138**) classifica a intenção do cliente por palavras-chave, testando as regras **de cima para baixo**. A primeira regra que casa "ganha".

Hoje a regra de **suporte técnico** (`support_technical`) contém a palavra `"internet"` e vem **antes** da regra de **compra de plano** (`general_inquiry`).

Resultado do bug: quando o cliente escreve **"quero contratar internet melhor"**, o sistema classifica como `support_technical` (suporte), quando deveria ser `general_inquiry` (intenção de compra/upsell). Isso foi confirmado no teste manual (`test_changes.py`, Test 5).

### Onde mexer
- Arquivo: `pceu-completo/server.py`
- Função: `analyze_message` (linhas ~138-167)
- Já existe uma variável `upsell_detected` calculada com a lista `upsell_kws` (linhas ~147-149). Ela é calculada mas **não influencia** a escolha da intenção. Vamos usá-la.

### O que fazer (passo a passo)
- [ ] Localizar a cadeia de `if/elif` que define `intent`.
- [ ] **Antes** da regra de `support_technical`, adicionar uma verificação: se `upsell_detected` for `True` (ou seja, o cliente usou termos de compra como "quero contratar", "comprar", "assinar", "mais velocidade", "internet melhor"), a intenção deve ser `general_inquiry`, **mesmo que** a frase contenha "internet".
- [ ] Garantir que frases puramente de problema técnico (ex: "minha internet caiu", "internet lenta") **continuem** sendo `support_technical`.

### Exemplo de lógica esperada (pseudo)
```
se upsell_detected:
    intent = "general_inquiry"
senão se (palavras de saudação):
    intent = "greeting"
senão se (palavras de despedida):
    intent = "farewell"
senão se (palavras de suporte técnico):
    intent = "support_technical"
senão se (palavras de fatura):
    intent = "billing_dispute"
senão se (palavras de plano):
    intent = "general_inquiry"
senão:
    intent = "unknown"
```

### Critérios de aceite
- [ ] Com o servidor de pé, rodar no terminal:
  ```powershell
  Invoke-RestMethod -Uri "http://localhost:8080/api/message" -Method POST -ContentType "application/json" -Body '{"session_id":"session-default","channel":"web","content":"quero contratar internet melhor"}'
  ```
  → o campo `intent_used` deve retornar **`general_inquiry`** (e NÃO `support_technical`).
- [ ] A frase **"minha internet caiu"** deve **continuar** retornando `intent_used = support_technical`.
- [ ] A frase **"minha internet está lenta"** deve continuar retornando `support_technical`.
- [ ] `python test_flow.py --reset` continua **49/49 passando**.

---

## TAREFA 2 — Fazer o `test_flow.py` testar a função real do servidor

### Contexto / Problema
O arquivo `pceu-completo/test_flow.py` tem uma **cópia local** da função `analyze_message` (linhas ~168-185). O teste de NLU (`test_nlu`) usa essa cópia em vez da função real do `server.py`.

Problema: a cópia já está **desatualizada** (lista de palavras diferente da do servidor). Então o teste passa, mas **não garante** que o servidor real funciona. É um "teste falso".

### Onde mexer
- Arquivo: `pceu-completo/test_flow.py`
- Função local `analyze_message` (linhas ~168-185) e a função `test_nlu` (linhas ~187-207).

### O que fazer (passo a passo)
- [ ] **Apagar** a cópia local da função `analyze_message` dentro de `test_flow.py`.
- [ ] No topo do `test_flow.py`, importar a função real do servidor:
  ```python
  from server import analyze_message
  ```
- [ ] **Atenção:** a função real do servidor retorna **3 valores** (`intent, sentiment, upsell_detected`), enquanto a cópia antiga retornava só 2 (`intent, sentiment`). Ajustar a função `test_nlu` para desempacotar os 3 valores corretamente. Exemplo:
  ```python
  intent, sentiment, _ = analyze_message(content)
  ```
- [ ] **Cuidado com efeito colateral:** `server.py` executa `init_db()` no momento do `import` (linha ~135). Isso é aceitável aqui, pois o teste já reseta o banco. Apenas confirme que o import não trava nem dá erro (o servidor não deve iniciar o `socketserver` no import porque isso só acontece dentro do `if __name__ == "__main__":`).
- [ ] Atualizar os casos de teste em `test_nlu` para incluir um caso de upsell:
  - `("quero contratar internet melhor", "general_inquiry", "Normal")`

### Critérios de aceite
- [ ] `test_flow.py` **não** contém mais nenhuma definição local de `analyze_message` (busque no arquivo: não pode haver `def analyze_message`).
- [ ] O teste importa `analyze_message` de `server`.
- [ ] `python test_flow.py --reset` roda sem erro de import e os testes de NLU passam usando a função **real**.
- [ ] O novo caso `"quero contratar internet melhor" → general_inquiry` passa (depende da Tarefa 1 estar feita).
- [ ] Resultado final continua **todos passando**.

---

## TAREFA 3 — Endpoint dinâmico de Restauração de Contexto (Banner Azul)

### Contexto / Problema
O plano original (Fase 3) pede um **Banner Azul de Restauração de Contexto** que apareça **dinamicamente** quando o sistema detecta que o cliente vinha de outro canal (ex: estava no WhatsApp e voltou para a Web).

Hoje, no `pceu-completo/index.html` (função `loadSessionDetails`, linhas ~468-474), o banner aparece de forma **hardcoded**: só mostra se `activeSession === "session-handoff"`. Isso é "de mentira" — não consulta o histórico real de troca de canais.

O backend **já tem** a tabela `cross_channel_ledger` e **já grava** os eventos de troca de canal (`server.py`, linhas ~451-460), mas **não existe** um endpoint para o frontend consultar isso. Precisamos criar esse endpoint e ligar o banner a ele.

### Parte A — Criar o endpoint no backend (`server.py`)
- [ ] Criar um novo endpoint **GET** `/api/context-check/{session_id}`.
- [ ] Registrar a rota no método `do_GET` (junto das outras rotas `if path.startswith(...)`, por volta da linha ~186).
- [ ] Criar o handler `handle_context_check(self, session_id)` que:
  - Consulta a tabela `cross_channel_ledger` buscando o **último** evento `channel_shift` para aquele `session_id` (ordenar por `created_at DESC`, pegar 1).
  - Se existir um evento de troca, retornar JSON:
    ```json
    {
      "context_restored": true,
      "source_channel": "whatsapp",
      "target_channel": "web",
      "message": "Encontramos um histórico ativo no seu WhatsApp. A Clara recuperou seu contexto."
    }
    ```
  - Se não existir, retornar:
    ```json
    { "context_restored": false }
    ```
- [ ] Usar o mesmo padrão dos outros handlers (abrir conexão SQLite, `cursor.execute`, fechar conexão, `self.send_response(200)`, `Content-Type: application/json`).

### Parte B — Ligar o banner no frontend (`index.html`)
- [ ] Na função `loadSessionDetails` (linhas ~468-474), **remover** a lógica hardcoded `if(data.channel === "whatsapp" && activeSession === "session-handoff")`.
- [ ] No lugar, fazer uma chamada AJAX `$.get(API_BASE + "/context-check/" + activeSession, ...)`.
- [ ] Se a resposta tiver `context_restored: true`, mostrar o banner (`#continuity-banner`) e preencher o `#banner-text` com a `message` retornada (mencionando o `source_channel`).
- [ ] Se `context_restored: false`, esconder o banner (`addClass("hidden")`).

### Como gerar um evento de troca para testar
A troca é registrada quando uma mesma sessão recebe mensagens em canais diferentes. Para testar:
```powershell
# 1ª mensagem no canal whatsapp
Invoke-RestMethod -Uri "http://localhost:8080/api/message" -Method POST -ContentType "application/json" -Body '{"session_id":"session-default","channel":"whatsapp","content":"oi"}'
# 2ª mensagem na mesma sessão mas no canal web (gera channel_shift)
Invoke-RestMethod -Uri "http://localhost:8080/api/message" -Method POST -ContentType "application/json" -Body '{"session_id":"session-default","channel":"web","content":"oi de novo"}'
# Agora consultar o context-check
Invoke-RestMethod -Uri "http://localhost:8080/api/context-check/session-default" -Method GET
```

### Critérios de aceite
- [ ] `GET /api/context-check/session-handoff` retorna `200` com JSON válido (`context_restored` presente).
- [ ] Após simular uma troca de canal (passos acima), o endpoint retorna `context_restored: true` com `source_channel` e `target_channel` corretos.
- [ ] Para uma sessão **sem** troca de canal, retorna `context_restored: false`.
- [ ] No navegador (`index.html`), o banner azul aparece **somente** quando há troca de canal real registrada — não mais apenas por estar em `session-handoff`.
- [ ] Adicionar um teste em `test_flow.py` (na função `test_cross_channel`) que chama `GET /api/context-check/session-handoff` e valida o status 200 e a presença da chave `context_restored`.
- [ ] `python test_flow.py --reset` continua todo passando.

---

## TAREFA 4 — Mascaramento de número de cartão no backend (LGPD)

### Contexto / Problema
O plano (Fase 6) pede mascaramento de **CPF e número de cartão** tanto no frontend quanto no backend.

- No frontend já existe a função `maskCard` (`index.html`, linhas ~261-266) e o `maskText` mascara CPF e telefone.
- No **backend** (`server.py`, `handle_get_session`, linhas ~294-298), o `re.sub` só mascara **CPF e telefone**. **Não** mascara número de cartão de crédito.

Risco: se um cliente digitar um número de cartão no chat, ele fica salvo e é devolvido em texto puro pela API (o frontend até mascara na tela, mas o dado trafega exposto).

### Onde mexer
- Arquivo: `pceu-completo/server.py`
- Método: `handle_get_session`, bloco que percorre `data["context"].get("history", [])` e aplica `re.sub` (linhas ~294-298).

### O que fazer
- [ ] Adicionar uma regra de `re.sub` que detecta sequências de **13 a 16 dígitos** (com ou sem espaços/hífens entre grupos de 4) e substitui pelos 4 últimos visíveis. Exemplo de máscara: `**** **** **** 1234`.
  - Padrão de regex sugerido (testar bem): algo como `\b(?:\d[ -]?){12,15}\d\b`.
  - **Cuidado:** não deixar essa regra mascarar CPF (11 dígitos) nem telefone (10-11 dígitos) por engano. A regra de cartão deve exigir **13+ dígitos**. Aplicar a regra de cartão **antes** ou de forma que não conflite com as de CPF/telefone — teste com os 3 tipos juntos.
- [ ] Garantir que a ordem das substituições não corrompa os outros mascaramentos.

### Critérios de aceite
- [ ] Enviar uma mensagem com um número de cartão e verificar que a API o devolve mascarado:
  ```powershell
  Invoke-RestMethod -Uri "http://localhost:8080/api/message" -Method POST -ContentType "application/json" -Body '{"session_id":"session-default","channel":"web","content":"meu cartao e 4111 1111 1111 1111"}'
  Invoke-RestMethod -Uri "http://localhost:8080/api/session/session-default" -Method GET | ConvertTo-Json -Depth 5
  ```
  → No histórico retornado, o número `4111 1111 1111 1111` deve aparecer mascarado (apenas os 4 últimos dígitos `1111` visíveis).
- [ ] Um CPF (`38419240545`) na mesma conversa continua mascarado como `384.***.***-**` (a regra de cartão **não** pode ter quebrado a de CPF).
- [ ] Um telefone (`11999999999`) continua mascarado corretamente.
- [ ] `python test_flow.py --reset` continua todo passando.

---

## TAREFA 5 — Usar de fato o segundo técnico (`tecnicos.json`)

### Contexto / Problema
O mock `pceu-completo/tecnicos.json` tem **2 técnicos**, mas o backend (`handle_schedule_technical`, `server.py` linha ~709) sempre usa `TECNICOS[0]` (o primeiro, "Marcos Oliveira"). O segundo técnico nunca é usado.

### Onde mexer
- Arquivo: `pceu-completo/server.py`, método `handle_schedule_technical` (linhas ~686-743).
- (Opcional) Frontend `index.html`, bloco de agendamento, se quiser deixar o cliente escolher.

### O que fazer (escolha a abordagem mais simples — opção A)
**Opção A (recomendada, backend escolhe):**
- [ ] Selecionar o técnico de forma simples e determinística — ex: alternar com base no `session_id` (hash) ou escolher pelo técnico de **maior avaliação**. Evite `random` para manter os testes determinísticos. Sugestão: escolher `max(TECNICOS, key=lambda t: float(t["avaliacao"]))`.
- [ ] **Atenção aos testes:** o `test_flow.py` (`test_schedule_technical`, linhas ~299-315) hoje espera **exatamente** `technician = "Marcos Oliveira"`, `technician_id = "tec-1"`, `avaliacao = "4.9"`. Se você mudar a lógica de seleção, **atualize o teste** para refletir o novo comportamento esperado (ou mantenha a lógica de forma que continue retornando o tec-1 quando for o de maior avaliação — Marcos tem 4.9, que já é o maior, então `max` por avaliação continua retornando ele e o teste segue válido).

### Critérios de aceite
- [ ] O método `handle_schedule_technical` referencia a lista `TECNICOS` de forma que **possa** usar qualquer técnico, não fixo no índice `[0]`.
- [ ] O agendamento retorna nome, id e avaliação coerentes com o técnico selecionado.
- [ ] `test_flow.py` está alinhado com a lógica nova (atualizado se necessário) e passa.
- [ ] `python test_flow.py --reset` continua todo passando.

---

## TAREFA 6 — Limpeza de arquivos de log e housekeeping

### Contexto / Problema
Na pasta `pceu-completo/` existem arquivos de log de execução que não fazem parte do código-fonte:
- `server_err.txt`
- `server_out.txt`
- pasta `__pycache__/`

Esses arquivos não devem ser versionados.

### O que fazer
- [ ] Criar (ou editar, se já existir) um arquivo `.gitignore` na raiz do projeto adicionando:
  ```
  pceu-completo/__pycache__/
  pceu-completo/server_err.txt
  pceu-completo/server_out.txt
  *.pyc
  ```
- [ ] Remover os arquivos do controle de versão se já estiverem rastreados:
  ```powershell
  git rm --cached pceu-completo/server_err.txt pceu-completo/server_out.txt -ErrorAction SilentlyContinue
  ```
- [ ] **NÃO** apagar o `pceu.db` do versionamento sem confirmar antes — ele contém os dados seed da demo e é recriado pelo `init_db`, mas confirme com o responsável se deve ou não ser versionado.

### Critérios de aceite
- [ ] `git status` não lista mais `server_err.txt`, `server_out.txt` nem `__pycache__/` como arquivos a commitar.
- [ ] O `.gitignore` está commitado.

---

## TAREFA 7 — Validação final completa (regressão)

Faça isto **só depois** de concluir as Tarefas 1 a 6.

### Checklist de validação manual (no navegador)
- [ ] Matar o servidor antigo e subir um novo (`python server.py`).
- [ ] Resetar a demo pela UI (botão "🔄 Resetar Demo") ou via `python test_flow.py --reset`.
- [ ] Abrir `http://localhost:8080/index.html` (ou abrir o arquivo direto).
- [ ] **Login:** entrar com CPF `38419240545` → token `1234` → deve entrar na tela principal.
- [ ] **Perfil:** mostra "Carlos M." com CPF mascarado `384.***.***-**` e "38 meses de fidelidade".
- [ ] **Chat — suporte:** digitar "minha internet caiu" → resposta de suporte técnico aparece.
- [ ] **Diagnóstico:** clicar "Rodar Diagnóstico" → após ~1,5s mostra falha e abre o box de agendamento.
- [ ] **Reiniciar Modem:** clica e mostra protocolo aberto.
- [ ] **Agendar visita:** escolher data → confirmar → alerta de sucesso e some o box.
- [ ] **Chat — upsell:** digitar "quero contratar internet melhor" → deve ser tratado como interesse de compra (não suporte).
- [ ] **Despedida com upsell:** digitar "obrigado" → resposta de despedida + oferta especial (cliente high propensity).
- [ ] **WhatsApp simulador:** abrir o botão flutuante, mandar mensagem, ver a resposta no chat do "celular".
- [ ] **Banner de contexto:** após trocar de canal (mensagem web + whatsapp na mesma sessão), o banner azul aparece (Tarefa 3).
- [ ] **Painel Atendente:** abrir `admin.html`, ver a fila, clicar num chamado, "Assumir Atendimento", clicar numa sugestão do Copiloto (preenche o input), enviar mensagem do operador.
- [ ] **LGPD:** clicar "Excluir Minhas Conversas" → confirma → recarrega com perfil mascarado e histórico vazio.
- [ ] **Mascaramento de cartão:** digitar um número de cartão no chat e confirmar que volta mascarado (Tarefa 4).

### Checklist de validação automatizada
- [ ] `python test_flow.py --reset` → **todos passando** (deve ser ≥ 49, pois você adicionou testes novos nas Tarefas 2 e 3).
- [ ] `python test_changes.py` → "All tests passed!" e o Test 5 agora mostra `intent: general_inquiry`.

### Critério de aceite final
- ✅ Todos os itens da validação manual funcionam.
- ✅ Ambos os scripts de teste passam sem falhas.
- ✅ Nenhuma dependência externa nova foi adicionada.
- ✅ Cada tarefa foi commitada separadamente na branch `ajustes-pceu`.

---

## Resumo das prioridades

| # | Tarefa | Prioridade | Risco | Esforço |
|---|--------|-----------|-------|---------|
| 1 | Ordem das regras do NLU (bug upsell) | 🔴 Alta | Baixo | Pequeno |
| 2 | `test_flow.py` testar função real | 🔴 Alta | Baixo | Pequeno |
| 3 | Endpoint dinâmico de contexto (banner) | 🟡 Média | Médio | Médio |
| 4 | Mascarar cartão no backend (LGPD) | 🟡 Média | Médio (regex) | Médio |
| 5 | Usar 2º técnico do mock | 🟢 Baixa | Baixo | Pequeno |
| 6 | Limpeza de logs / .gitignore | 🟢 Baixa | Nenhum | Pequeno |
| 7 | Validação final (regressão) | 🔴 Obrigatória | — | Médio |

**Ordem sugerida de execução:** 1 → 2 → 4 → 3 → 5 → 6 → 7.

---

## Dúvidas frequentes (FAQ para o júnior)

**P: O servidor não sobe, diz que a porta 8080 está em uso.**
R: Já tem um servidor antigo rodando. Use o comando de matar processo da seção 0.

**P: Os caracteres acentuados aparecem estranhos no terminal (`At� logo`).**
R: É só problema de encoding do terminal Windows, não é bug do código. A resposta JSON está correta em UTF-8. Não precisa "corrigir".

**P: Mexi em algo e os testes quebraram.**
R: Rode `python test_flow.py --reset` para reverter o estado do banco e revise a última mudança. O `--reset` recria o banco do zero.

**P: Posso instalar uma lib pra facilitar o regex/teste?**
R: Não. A regra do projeto é dependência zero. Use só a biblioteca padrão (`re`, `sqlite3`, `json`, `urllib`, etc.).
