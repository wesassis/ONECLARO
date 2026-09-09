# Guia de Configuração para LLM Qwen 35B em RTX 4060 (6GB) e API OpenAI

## Introdução

Este guia detalha o processo de configuração e otimização para executar o modelo de linguagem **Qwen 3.6 35B-A3B** em um sistema com NVIDIA RTX 4060 (6GB VRAM), processador Intel i7 de 12ª geração e 32GB de RAM. O objetivo é alcançar um desempenho robusto e expor o modelo como uma API compatível com OpenAI para integração com ferramentas de desenvolvimento (como o OPENCODE).

As otimizações baseiam-se nas técnicas apresentadas no vídeo *"Running a 35B AI Model on 6GB VRAM, FAST (llama.cpp Guide)"*, adaptadas para o hardware do usuário.

---

## Fase 1: Preparação do Ambiente (Docker e llama.cpp)

### 1. Instalação do Docker e NVIDIA Container Toolkit

Para garantir um ambiente isolado e de alta performance, utilizaremos o Docker. Para que o Docker possa acessar a GPU NVIDIA no Linux/WSL, é necessário ter o NVIDIA Container Toolkit instalado.

#### 1.1. Instalar Docker Engine (Ubuntu/Debian)

Execute os comandos abaixo no terminal da sua distribuição Linux/WSL:

```bash
# Desinstalar versões antigas (se houver)
for pkg in docker.io docker-doc docker-compose docker-compose-v2 podman-docker containerd runc; do sudo apt remove $pkg; done

# Adicionar o repositório oficial do Docker
sudo apt update
sudo apt install -y ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc

# Adicionar o repositório ao Apt sources
echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt update

# Instalar Docker Engine, containerd e Docker Compose
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

# Verificar a instalação
sudo docker run --rm hello-world
```

#### 1.2. Instalar NVIDIA Container Toolkit

Este toolkit permite que os contêineres Docker utilizem a aceleração por hardware da GPU NVIDIA (CUDA).

```bash
# Adicionar o repositório do NVIDIA Container Toolkit
curl -fsSL https://nvidia.github.io/libnvidia-container/gpgkey | sudo gpg --dearmor -o /usr/share/keyrings/nvidia-container-toolkit-keyring.gpg \
  && curl -s -L https://nvidia.github.io/libnvidia-container/ubuntu18.04/libnvidia-container.list | \
    sed 's#deb https://#deb [signed-by=/usr/share/keyrings/nvidia-container-toolkit-keyring.gpg] https://#g' | \
    sudo tee /etc/apt/sources.list.d/nvidia-container-toolkit.list

sudo apt update
sudo apt install -y nvidia-container-toolkit

# Configurar o runtime do Docker para NVIDIA
sudo nvidia-ctk runtime configure --runtime=docker
sudo systemctl restart docker

# Verificar a instalação (deve mostrar informações da sua GPU)
sudo docker run --rm --gpus all nvidia/cuda:12.1.1-base-ubuntu22.04 nvidia-smi
```

---

### 2. Download do Modelo Qwen 3.6 35B-A3B-GGUF

Recomenda-se a versão quantizada **Q4_K_M** do Qwen 3.6 35B-A3B para obter um bom equilíbrio entre qualidade de resposta e uso de memória.

Crie um diretório para armazenar o modelo:

```bash
mkdir -p ~/llm_models/qwen35b
cd ~/llm_models/qwen35b
```

Utilize `wget` para baixar a versão quantizada do Hugging Face:

```bash
wget https://huggingface.co/bartowski/Qwen_Qwen3.6-35B-A3B-GGUF/resolve/main/qwen3.6-35b-a3b.Q4_K_M.gguf
```

---

### 3. Configuração do llama.cpp com TurboQuant (via Docker)

O TurboQuant é uma otimização voltada a acelerar a inferência de modelos grandes em GPUs com VRAM limitada. Utilizaremos o fork específico disponível no GitHub.

Crie um arquivo chamado `Dockerfile` no diretório `~/llm_models/qwen35b` com o seguinte conteúdo:

```dockerfile
FROM nvidia/cuda:12.1.1-devel-ubuntu22.04

WORKDIR /app

# Instalar dependências de compilação
RUN apt update && apt install -y \
    build-essential \
    cmake \
    git \
    python3 \
    python3-pip \
    && rm -rf /var/lib/apt/lists/*

# Clonar o fork do llama.cpp com TurboQuant e compilar com suporte a CUDA
RUN git clone https://github.com/TheTom/llama-cpp-turboquant.git llama.cpp
WORKDIR /app/llama.cpp

# Compilação otimizada com suporte a CUDA e TurboQuant
RUN LLAMA_CUDA=1 LLAMA_TURBOQUANT=1 make -j

# Instalar dependências Python para o servidor de API
WORKDIR /app/llama.cpp/examples/server
RUN pip install -r requirements.txt

# Expor a porta padrão da API
EXPOSE 8000

# Comando de inicialização padrão
CMD ["python3", "-m", "llama_cpp.server", "--host", "0.0.0.0", "--port", "8000"]
```

Construa a imagem Docker localmente:

```bash
docker build -t llama-cpp-qwen-api .
```

---

## Fase 2: Parâmetros de Otimização para RTX 4060 (6GB) e 32GB RAM

Com 6GB de VRAM, faremos um descarregamento parcial do modelo: as camadas iniciais rodam na GPU e o restante é processado na CPU/RAM do sistema, aproveitando os 32GB de RAM e o i7 de 12ª geração.

### 2.1. Entendendo os Parâmetros do llama.cpp

*   `--n-gpu-layers N` (ou `-ngl N`): Número de camadas carregadas na VRAM. Comece com **20 a 25** e ajuste conforme o espaço livre monitorado via `nvidia-smi`.
*   `--no-mmap`: Desativa o mapeamento de memória em disco, forçando o carregamento total do modelo na RAM para evitar lentidão de leitura de disco durante as conversas.
*   `--mlock`: Bloqueia o modelo na memória física, impedindo o SO de fazer swap (paging).
*   `--n-ctx N`: Tamanho da janela de contexto. Com o **TurboQuant** ativado, o cache KV é comprimido, possibilitando o uso de contextos longos de até **256.000 tokens** sem estourar a memória.
*   `--n-batch N`: Tamanho do lote. Definir em **512** oferece boa taxa de tokens por segundo na RTX 4060.

### 2.2. Comando de Execução Otimizado

Execute o contêiner utilizando o comando abaixo:

```bash
docker run --rm -it \
    --gpus all \
    --cap-add=IPC_LOCK \
    -v ~/llm_models/qwen35b:/models \
    -p 8000:8000 \
    llama-cpp-qwen-api \
    --model /models/qwen3.6-35b-a3b.Q4_K_M.gguf \
    --host 0.0.0.0 \
    --port 8000 \
    --n-gpu-layers 25 \
    --n-ctx 256000 \
    --n-batch 512 \
    --no-mmap \
    --mlock \
    --verbose
```

> [!TIP]
> Monitore o consumo de VRAM com o comando `nvidia-smi` em outro terminal. Se sobrar espaço (menos de 5.5GB em uso), aumente `--n-gpu-layers` (ex: 28, 30). Se houver estouro de memória, diminua (ex: 20).

---

## Fase 3: Configuração da API Compatível com OpenAI e Instruções para OPENCODE

O servidor expõe endpoints idênticos aos da OpenAI na porta local `8000`.

### 3.1. Acessando a API Local

*   **Documentação Swagger:** Acesse [http://localhost:8000/docs](http://localhost:8000/docs) no navegador para validar os endpoints disponíveis.
*   **Listar Modelos:** [http://localhost:8000/v1/models](http://localhost:8000/v1/models) retorna o nome do modelo carregado.

### 3.2. Exemplo de Requisição à API (cURL)

Você pode testar a inferência diretamente com a ferramenta `curl`:

```bash
curl http://localhost:8000/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{
    "messages": [
      { "role": "system", "content": "Você é um assistente útil e conciso." },
      { "role": "user", "content": "Qual é a capital da França?" }
    ],
    "max_tokens": 150,
    "temperature": 0.7
  }'
```

### 3.3. Configurando o OPENCODE para Usar a API Local

1.  **Acesse as Configurações de API:** No OPENCODE, acesse o painel de configurações e busque por "Provedor LLM", "Custom OpenAI Provider" ou "API Endpoints".
2.  **Defina a URL Base:** Configure o endpoint/base URL para:
    ```
    http://localhost:8000/v1
    ```
3.  **Chave de API (API Key):** O servidor do llama.cpp local não exige autenticação por padrão. Insira qualquer valor fictício, como `sk-local-key` ou `123456`, se a ferramenta exigir o campo preenchido.
4.  **Nome do Modelo:** Defina o modelo como `qwen3.6-35b-a3b.Q4_K_M.gguf` ou o nome exato retornado por `/v1/models`.

---

## Referências

1.  Codacus. (2026, May 4). *Running a 35B AI Model on 6GB VRAM, FAST (llama.cpp Guide)*. YouTube.
2.  TheTom. *llama-cpp-turboquant*. GitHub (https://github.com/TheTom/llama-cpp-turboquant).
