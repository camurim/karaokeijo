# Karaokeijo 🎤🧀

Plataforma completa de Karaokê interativo para eventos e festas, composta por:
- **`karaokeijo-api`**: Backend em **Python 3.11+**, **FastAPI**, **SQLite** (via SQLAlchemy 2.0), **MinIO SDK** e **WebSockets** em tempo real.
- **`karaokeijo-frontend`**: Frontend SPA em **React**, **Vite** e **Tailwind CSS** com 3 interfaces integradas:
  1. 📺 **Telão da TV (`/player`)**: Player de mídia híbrido (HTML5 e YouTube), letras sincronizadas (.lrc), modais de votação e leaderboard.
  2. 📱 **Mobile do Participante (`/mobile`)**: Acesso via QR Code, catálogo de músicas, fila pessoal, votação e envio de notas.
  3. 🛠️ **Painel do Administrador (`/admin`)**: Cadastro de participantes com geração de QR Code, CRUD de músicas com auto-busca de letras no LRCLIB e controle da partida.

---

## 🐳 Executando com Docker Compose

1. Configure o arquivo `.env` com o IP da sua máquina na rede local (para que os celulares consigam ler o QR Code):
```bash
cp .env.example .env
# Edite MOBILE_BASE_URL com o seu IP local (ex: http://192.168.0.45:3000/mobile)
```

2. Suba todo o ecossistema (MinIO com bucket automático, API FastAPI e Frontend Nginx) com um único comando na raiz do projeto:

```bash
docker compose up -d --build
```

### Serviços Disponíveis:
| Serviço | URL | Descrição |
| :--- | :--- | :--- |
| **Telão da TV (Player)** | [http://localhost:3000/player](http://localhost:3000/player) | Tela cheia para projetores e TVs |
| **Mobile dos Participantes** | [http://localhost:3000/mobile](http://localhost:3000/mobile) | Interface para celulares (ou via QR Code) |
| **Painel do Administrador** | [http://localhost:3000/admin](http://localhost:3000/admin) | Gestão de músicas, participantes e partida |
| **API REST & Swagger Docs** | [http://localhost:8000/docs](http://localhost:8000/docs) | Documentação interativa OpenAPI |
| **MinIO Web Console** | [http://localhost:9001](http://localhost:9001) | Painel S3 (`minioadmin` / `minioadmin`) |
| **MinIO S3 API** | [http://localhost:9000](http://localhost:9000) | Endpoint de objetos e streaming |

Para parar os serviços:
```bash
docker compose down
```

---

## 💻 Execução em Modo de Desenvolvimento Local

### 1. Iniciar o Backend (`karaokeijo-api`)
```bash
cd karaokeijo-api
source .venv/bin/activate
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```
- Testes unitários do backend:
```bash
python -m unittest discover tests
```

### 2. Iniciar o Frontend (`karaokeijo-frontend`)
```bash
cd karaokeijo-frontend
npm run dev
```
- Acesse: [http://localhost:5173/](http://localhost:5173/)

---

## ⌨️ Atalhos de Teclado no Telão (`/player`)

| Tecla | Ação |
| :---: | :--- |
| **`Espaço`** | Alterna Play / Pause |
| **`N`** | Avança para a próxima música / Encerra votação |
| **`F`** | Alterna modo de **Tela Cheia (Fullscreen)** |
| **`M`** | Mutar / Desmutar áudio |
