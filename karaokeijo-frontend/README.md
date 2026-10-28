# Karaokeijo Frontend - Telão (/player) & Mobile (/mobile)

Aplicação SPA em **React**, **Vite** e **Tailwind CSS** para a plataforma de karaokê **Karaokeijo**, dividida em duas experiências sincronizadas em tempo real via WebSocket:

1. **Telão da TV (`/player`)**: Projeção em tela cheia para TV ou projetor com vídeo, áudio, visualizadores, letras sincronizadas (.lrc), modais de votação e ranking.
2. **Interface Mobile (`/mobile`)**: Experiência responsiva para os convidados no smartphone, acessada via QR Code ou token, com catálogo, fila pessoal, votação ao vivo e avaliação de notas.

---

## 🚀 Tecnologias
- **React 18/19 + TypeScript**: Interfaces declarativas, modulares e fortemente tipadas.
- **Vite**: Bundler ultra-rápido com HMR e proxy reverso integrado para a API FastAPI.
- **Tailwind CSS v4**: Design system escuro (Dark Mode) com glassmorphism, gradientes e iluminação neon de palco.
- **React Player**: Reprodução de áudio/vídeo local via MinIO e streaming direto do YouTube.
- **Lucide Icons**: Conjunto completo de ícones táteis e visuais.

---

## 📱 Interface Mobile (`/mobile`)

Focada na experiência do convidado na palma da mão (Mobile-First):

1. **Autenticação por QR Code / Token**:
   - Captura automática do token via query string `?token=XYZ` escaneado do QR Code gerado pelo administrador.
   - Validação da sessão no endpoint `/api/mobile/me` com persistência em `localStorage`.
   - Tela de login com input manual caso o participante prefira digitar o token.
2. **Abas de Navegação Inferior**:
   - 🎵 **Catálogo**: Busca instantânea por título e artista, filtros por tipo de mídia (Áudio, Vídeo, YouTube) e botão tátil grande "+ Cantar" para adicionar à fila com feedback.
   - 📋 **Minha Fila**: Lista das músicas escolhidas pelo participante com badges de status (*Cantando Agora*, *Na Fila*, *Cantada*) e remoção de faixas pendentes.
   - 🗳️ **Votação**: Ativada dinamicamente quando a partida está no modo de votação popular (`is_voting_active=true`), com cards de candidatos, porcentagens e voto em 1 toque.
   - ⭐ **Avaliar**: Controle deslizante (slider) de 0 a 100 com botões de notas rápidas, feedback de emojis de performance (👑 Lendário, 🔥 Incrível, 🎤 Muito Bom, 👏 Legal) e proteção contra autoavaliação.
   - 🏆 **Ranking**: Placar geral ao vivo destacando o top 3 com coroas e medalhas, além de destacar a posição do próprio participante.

---

## 📺 Telão da TV (`/player`)

Projetado para telas grandes (Full HD / 4K):
- **Mídia Híbrida**: HTML5 `<video>`, `<audio>` com disco de vinil giratório e ondas sonoras, ou YouTube.
- **Letras Sincronizadas (.lrc)**: Parser de arquivos `.lrc` com destaque neon na linha ativa e centralização suave por auto-scroll.
- **Overlay Lateral**: Exibe o cantor da vez (*Dono da Vez*), modo da rodada e QR Code de entrada rápida.
- **Modais Automáticos**: Modal de Votação com contagem regressiva e Modal de Nota Média com pódio.

### Atalhos de Teclado no Telão:
- **`Espaço`**: Play / Pause
- **`N`**: Próxima música da fila / Concluir votação
- **`F`**: Alternar Tela Cheia (Fullscreen)
- **`M`**: Silenciar / Ativar áudio

---

## 🛠 Como Executar

```bash
cd karaokeijo-frontend
npm install
npm run dev
```

- **Telão (TV)**: [http://localhost:5173/player](http://localhost:5173/player) ou [http://localhost:5173/](http://localhost:5173/)
- **Mobile**: [http://localhost:5173/mobile](http://localhost:5173/mobile) ou [http://localhost:5173/mobile?token=SEU_TOKEN](http://localhost:5173/mobile?token=SEU_TOKEN)

### Compilar para Produção:
```bash
npm run build
```
