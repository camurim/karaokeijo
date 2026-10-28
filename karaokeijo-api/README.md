# Karaokeijo API

Módulo backend da plataforma de karaokê **Karaokeijo**, desenvolvido em Python 3.11+, FastAPI, SQLAlchemy 2.0 e MinIO SDK.

---

## 🛠 Tecnologias
- **Python 3.11+**
- **FastAPI**: Framework web assíncrono de alta performance.
- **SQLAlchemy 2.0**: ORM moderno com tipagem `Mapped` e SQLite local (`karaokeijo.db`).
- **Pydantic V2**: Schemas tipados para validação e serialização de dados.
- **MinIO Python SDK**: Integração com storage de objetos S3 compatível e geração de URLs pré-assinadas para streaming de mídia e sincronização de letras LRC.

---

## 📁 Estrutura do Módulo

```
karaokeijo-api/
├── app/
│   ├── api/
│   │   ├── deps.py               # Injeção de dependências e autenticação de participantes por token
│   │   ├── websocket.py          # Endpoint WebSocket /ws com broadcast em tempo real
│   │   └── v1/
│   │       ├── admin.py          # /api/admin: cadastro com QR Code, CRUD de músicas, LRCLIB e settings
│   │       ├── mobile.py         # /api/mobile: fila pessoal, votação e envio de notas
│   │       └── player.py         # /api/player: next-track (random/voting), current-track e leaderboard
│   ├── core/
│   │   ├── config.py             # Configurações centralizadas via Pydantic BaseSettings
│   │   ├── database.py           # Engine SQLite, SessionLocal e utilitários de sessão
│   │   ├── minio_client.py       # Wrapper MinIO e gerador de presigned URLs para áudio/vídeo/lrc
│   │   └── websocket_manager.py  # ConnectionManager para broadcast em tempo real
│   ├── models/
│   │   └── models.py             # Modelos relacionais SQLAlchemy (Participant, Track, QueueItem, Score, etc.)
│   ├── schemas/
│   │   └── schemas.py            # Schemas Pydantic V2 (Create, Read, Update e respostas ricas)
│   ├── services/
│   │   ├── lrclib_service.py     # Integração com API LRCLIB (letras sincronizadas .lrc)
│   │   ├── player_service.py     # Algoritmos de seleção (random/voting) e leaderboard
│   │   ├── qrcode_service.py     # Geração de tokens seguros e QR Code Base64 para mobile
│   │   └── queue_service.py      # Gestão de filas pessoais, votos e notas
│   └── main.py                   # Registro de middlewares, lifespan e routers
├── tests/
│   ├── test_initial_setup.py     # Testes unitários iniciais dos modelos e MinIO
│   └── test_full_system.py       # Testes ponta a ponta: Admin, Mobile, Player e WebSocket
├── .env.example                  # Exemplo de variáveis de ambiente
├── requirements.txt              # Dependências do projeto
└── README.md
```

---

## 🌐 Endpoints da API

### 1. Administrador (`/api/admin`)
- `POST /api/admin/participants`: Cadastra participante, gera token único seguro e retorna payload com a URL e imagem do **QR Code em Base64**.
- `GET /api/admin/participants`: Lista todos os participantes cadastrados.
- `GET /api/admin/tracks`: Lista músicas cadastradas com busca por título/artista e filtro por tipo de mídia.
- `GET /api/admin/tracks/{id}`: Detalhes da música com URL de streaming gerada sob demanda.
- `POST /api/admin/tracks`: Cadastro manual de músicas locais (MinIO) ou YouTube.
- `PUT /api/admin/tracks/{id}`: Atualização de metadados da música.
- `DELETE /api/admin/tracks/{id}`: Remoção de música.
- `POST /api/admin/tracks/presigned-upload-url`: Gera Presigned PUT URL no MinIO para upload direto de arquivos.
- `GET /api/admin/lrclib/search`: Busca letras no LRCLIB por título e artista.
- `POST /api/admin/tracks/{id}/sync-lrclib`: Busca letra no LRCLIB e associa o `.lrc` sincronizado à faixa.
- `GET /api/admin/settings`: Consulta modo de seleção atual (`random` ou `voting`) e status da votação.
- `PATCH /api/admin/settings`: Alterna entre modos `random`/`voting` e abre/fecha votação com broadcast WebSocket.

### 2. Usuário / Mobile (`/api/mobile`)
*(Autenticação via header `X-Participant-Token` ou query param `?token=XYZ`)*
- `GET /api/mobile/me`: Retorna os dados do participante autenticado.
- `GET /api/mobile/tracks`: Lista o catálogo de músicas disponíveis para adicionar à fila.
- `GET /api/mobile/my-queue`: Retorna a fila pessoal de músicas do participante.
- `POST /api/mobile/queue`: Adiciona uma música à fila pessoal.
- `DELETE /api/mobile/queue/{id}`: Remove música pendente da fila.
- `GET /api/mobile/voting-options`: Retorna opções da rodada de votação aberta.
- `POST /api/mobile/vote`: Computa voto em uma música candidata durante o período de votação.
- `POST /api/mobile/score`: Envia nota (0 a 100) para a apresentação atual do cantor da vez.

### 3. Player e Telão (`/api/player`)
- `GET /api/player/current-track`: Música em execução atual (URL de streaming, participante e letra sincronizada).
- `POST /api/player/next-track`:
  - **Modo `random`**: Identifica a próxima música pendente de cada participante ativo e sorteia aleatoriamente uma delas.
  - **Modo `voting`**: Abre votação das próximas músicas dos participantes ou, se a votação já estiver aberta, apura o vencedor, inicia a música e encerra a votação.
- `POST /api/player/finish-track`: Finaliza a música atual.
- `GET /api/player/voting-options`: Consulta candidatos e votos em tempo real.
- `GET /api/player/leaderboard`: Retorna pontuação acumulada, nota média e ranking dos participantes.

### 4. WebSocket (`/ws`)
Canal de sincronização em tempo real entre Player, telas Mobile e painel Admin.
- **Eventos emitidos**: `TRACK_CHANGED`, `TRACK_FINISHED`, `VOTING_OPENED`, `VOTING_CLOSED`, `VOTE_REGISTERED`, `SCORE_SUBMITTED`, `LEADERBOARD_UPDATED`, `QUEUE_UPDATED`, `SETTINGS_CHANGED`.

---

## 🚀 Como Executar

### 1. Ativar o Ambiente Virtual e Instalar Dependências
```bash
cd karaokeijo-api
source .venv/bin/activate
pip install -r requirements.txt
```

### 2. Executar o Servidor FastAPI
```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```
- Swagger Docs: [http://localhost:8000/docs](http://localhost:8000/docs)
- WebSocket URL: `ws://localhost:8000/ws`

### 3. Executar Todos os Testes
```bash
python -m unittest discover tests
```
