import React, { useState, useEffect, useCallback } from 'react';
import {
  Maximize2,
  Minimize2,
  SkipForward,
  QrCode,
} from 'lucide-react';
import { MediaPlayer } from '../components/player/MediaPlayer';
import { KaraokeLyrics } from '../components/player/KaraokeLyrics';
import { SideOverlay } from '../components/player/SideOverlay';
import { VotingModal } from '../components/player/VotingModal';
import { ScoreSummaryModal } from '../components/player/ScoreSummaryModal';
import { ParticipantsQRModal } from '../components/player/ParticipantsQRModal';
import { ScoringStage } from '../components/player/ScoringStage';
import { QuizStage } from '../components/player/QuizStage';
import { PodiumGameOver } from '../components/player/PodiumGameOver';
import { BrandLogo, ParticipantAvatar } from '../components/brand/BrandLogo';
import { useKaraokeWebSocket } from '../hooks/useKaraokeWebSocket';

export const PlayerPage: React.FC = () => {
  const {
    isConnected,
    gameState,
    session,
    currentTrack,
    settings,
    votingOptions,
    leaderboard,
    latestRoundScore,
    openScoring,
    scoreVotesCount,
    scoreResult,
    quizQuestion,
    quizResult,
    gameOverData,
    isVotingOpen,
    isScoreModalOpen,
    setIsScoreModalOpen,
    advanceNextTrack,
    finishCurrentTrack,
    closeScoringAndAdvance,
    finishQuizAndAdvance,
    restartSession,
  } = useKaraokeWebSocket();

  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isQRModalOpen, setIsQRModalOpen] = useState(false);

  // Toggle Fullscreen mode
  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch((err) => {
        console.warn(`Error attempting to enable fullscreen: ${err.message}`);
      });
      setIsFullscreen(true);
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
        setIsFullscreen(false);
      }
    }
  }, []);

  // Keyboard Shortcuts for TV / Host convenience
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        advanceNextTrack();
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        setIsMuted((m) => !m);
      } else if (e.key.toLowerCase() === 'q') {
        e.preventDefault();
        setIsQRModalOpen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleFullscreen, advanceNextTrack]);

  // Reset and start playing whenever current track changes
  useEffect(() => {
    if (currentTrack) {
      setCurrentTime(0);
      setIsPlaying(true);
    }
  }, [currentTrack?.queue_item_id]);

  const handleTimeUpdate = (curr: number) => {
    setCurrentTime(curr);
  };

  const handleSongEnded = () => {
    setIsPlaying(false);
    finishCurrentTrack();
  };

  // Determine current active singer & song info
  const singerName = currentTrack?.participant?.name || 'Cantor da Vez';
  const songTitle = currentTrack?.track?.title || 'Faixa Selecionada';
  const artistName = currentTrack?.track?.artist || '';

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#351A5A] text-white select-none">
      {/* Background Ambient Glows */}
      <div className="absolute top-0 left-1/4 w-[55vw] h-[45vh] bg-[#B438DE]/15 rounded-full blur-[150px] pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-[55vw] h-[45vh] bg-brand-yellow/15 rounded-full blur-[150px] pointer-events-none" />

      {/* TOP FLOATING TV CONTROL BAR */}
      <div className="fixed top-6 right-6 z-40 flex items-center gap-3">
        {/* WebSocket Connection & Game State Badge */}
        <div className="flex items-center gap-2.5 px-4 py-2 rounded-full bg-[#452472]/95 backdrop-blur-xl border border-[#B438DE]/40 text-xs shadow-xl">
          <span className={`w-3 h-3 rounded-full ${isConnected ? 'bg-emerald-400' : 'bg-red-500 animate-ping'}`} />
          <span className="text-brand-muted font-bold tracking-wide">
            {isConnected ? 'Sincronizado' : 'Conectando...'}
          </span>
          {session?.game_mode === 'championship' && (
            <span className="px-2 py-0.5 rounded-full bg-brand-yellow text-[#351A5A] font-black text-[10px] uppercase">
              Camp: {session.songs_played_count}/{session.total_songs_limit}
            </span>
          )}
        </div>

        {/* QR Codes Modal Trigger */}
        <button
          onClick={() => setIsQRModalOpen(true)}
          className="p-3 rounded-2xl bg-[#452472]/90 hover:bg-[#532B87] border border-[#B438DE]/40 text-brand-yellow transition-transform active:scale-95 cursor-pointer shadow-lg hover:border-brand-yellow/50"
          title="Ver QR Codes dos participantes (Q)"
        >
          <QrCode className="w-5 h-5" />
        </button>

        {/* Next Track Button */}
        <button
          onClick={advanceNextTrack}
          className="p-3 rounded-2xl bg-[#452472]/90 hover:bg-[#532B87] border border-[#B438DE]/40 text-white transition-transform active:scale-95 cursor-pointer shadow-lg hover:border-brand-yellow/50"
          title="Próxima Música (N)"
        >
          <SkipForward className="w-5 h-5" />
        </button>

        {/* Fullscreen Button */}
        <button
          onClick={toggleFullscreen}
          className="p-3 rounded-2xl bg-[#452472]/90 hover:bg-[#532B87] border border-[#B438DE]/40 text-white transition-transform active:scale-95 cursor-pointer shadow-lg hover:border-brand-yellow/50"
          title={isFullscreen ? 'Sair da Tela Cheia (F)' : 'Tela Cheia (F)'}
        >
          {isFullscreen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
        </button>
      </div>

      {/* ========================================================================= */}
      {/* 1. ESTADO: GAME OVER (Encerramento do Campeonato)                         */}
      {/* ========================================================================= */}
      {gameState === 'game_over' ? (
        <PodiumGameOver
          gameOverData={gameOverData}
          leaderboard={leaderboard}
          onRestartGame={restartSession}
        />
      ) : gameState === 'quiz' ? (
        /* ========================================================================= */
        /* 2. ESTADO: QUIZ (Momento de Disputa de Velocidade no Celular)            */
        /* ========================================================================= */
        <QuizStage
          quizQuestion={quizQuestion}
          quizResult={quizResult}
          onFinishQuiz={finishQuizAndAdvance}
        />
      ) : gameState === 'scoring_song' ? (
        /* ========================================================================= */
        /* 3. ESTADO: SCORING (Momento de Avaliação de Notas 0 a 100)               */
        /* ========================================================================= */
        <ScoringStage
          scoringData={openScoring}
          votesCount={scoreVotesCount}
          scoreResult={scoreResult}
          onCloseScoring={closeScoringAndAdvance}
        />
      ) : currentTrack && (gameState === 'playing' || gameState === 'idle' || gameState === 'song_selection') ? (
        /* ========================================================================= */
        /* 4. ESTADO: PLAYING (Em Execução: Vídeo/Áudio + Letra LRC + Cantor)       */
        /* ========================================================================= */
        <div className="relative w-full h-full flex items-center justify-center">
          
          {/* Top Singer & Song Floating Banner for TV Audience */}
          <div className="fixed top-6 left-6 z-40 flex items-center gap-4 p-3 pr-6 rounded-3xl bg-[#452472]/95 backdrop-blur-2xl border-2 border-brand-yellow/50 shadow-2xl max-w-xl animate-in slide-in-from-top-4 duration-300 box-glow-yellow">
            <ParticipantAvatar name={singerName} size="lg" className="border-2 border-brand-yellow shrink-0" />
            <div className="truncate">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-brand-yellow to-brand-orange text-[#351A5A] font-black text-[10px] tracking-wider uppercase">
                  NO PALCO AGORA
                </span>
                {session?.game_mode === 'championship' && (
                  <span className="text-[11px] text-brand-muted font-bold">
                    Música {session.songs_played_count + 1} de {session.total_songs_limit}
                  </span>
                )}
              </div>
              <h3 className="text-xl md:text-2xl font-black text-white truncate tracking-tight">
                {singerName}
              </h3>
              <p className="text-xs md:text-sm text-brand-yellow font-extrabold truncate">
                {songTitle} {artistName ? `• ${artistName}` : ''}
              </p>
            </div>

            {/* Finish track button */}
            <button
              onClick={finishCurrentTrack}
              className="ml-auto px-4 py-2 rounded-xl bg-brand-surface-light hover:bg-[#B438DE]/40 border border-brand-yellow/40 hover:border-brand-yellow text-brand-yellow text-xs font-black shadow transition-transform active:scale-95 cursor-pointer shrink-0"
              title="Encerrar música e abrir votação"
            >
              Avaliar
            </button>
          </div>

          {/* Central Media Player (Audio/Video/YouTube) */}
          <div className="absolute inset-0 z-10">
            <MediaPlayer
              track={currentTrack.track}
              isPlaying={isPlaying}
              onPlayPauseToggle={() => setIsPlaying(!isPlaying)}
              onTimeUpdate={handleTimeUpdate}
              onEnded={handleSongEnded}
              isMuted={isMuted}
            />
          </div>

          {/* Sychronized Karaoke Lyrics Display */}
          <div className="absolute inset-0 z-20 pointer-events-none">
            <KaraokeLyrics
              lyricsLrc={currentTrack.track.lyrics_lrc}
              currentTime={currentTime}
            />
          </div>

          {/* Autoplay / Click prompt if track hasn't started yet */}
          {currentTime === 0 && (
            <div
              onClick={() => setIsPlaying(true)}
              className="absolute top-28 z-30 cursor-pointer animate-pulse pointer-events-auto"
              title="Clique para iniciar o som"
            >
              <div className="px-6 py-3 rounded-2xl bg-[#351A5A]/95 border-2 border-brand-yellow/70 text-brand-yellow font-black text-sm shadow-2xl backdrop-blur-xl flex items-center gap-3 hover:scale-105 active:scale-95 transition-transform">
                <span className="w-3 h-3 rounded-full bg-brand-yellow animate-ping" />
                <span>Pressione [Espaço] ou clique aqui para soltar o som! 🎤</span>
              </div>
            </div>
          )}

          {/* Side Overlay (Próximas faixas & Atalho QR) */}
          <SideOverlay
            currentTrack={currentTrack}
            settings={settings}
            votingActive={isVotingOpen}
            onOpenQRModal={() => setIsQRModalOpen(true)}
          />
        </div>
      ) : (
        /* ========================================================================= */
        /* 5. ESTADO: IDLE / AGUARDANDO (Splash Screen Inicial)                     */
        /* ========================================================================= */
        <div className="relative z-10 w-full h-full flex flex-col items-center justify-center text-center p-8">
          <div className="p-10 md:p-14 rounded-3xl bg-[#452472] backdrop-blur-2xl max-w-2xl flex flex-col items-center gap-6 border-3 border-brand-yellow/60 box-glow-yellow shadow-2xl animate-in zoom-in-95 duration-400">
            {/* Animated Brand Logo in Waiting / Idle State */}
            <BrandLogo
              variant="horizontal"
              className="w-80 sm:w-96 md:w-[420px] h-auto animate-float-gentle drop-shadow-[0_10px_35px_rgba(255,200,0,0.35)]"
            />

            <div className="space-y-1">
              <h2 className="text-2xl md:text-3xl font-black text-white">
                O palco do Karaokeijo está pronto! 🧀🎤
              </h2>
              <p className="text-brand-muted text-sm md:text-base font-medium">
                Conecte seu celular pelo QR Code para pedir músicas e votar nas apresentações.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-4">
              <button
                onClick={advanceNextTrack}
                className="px-8 py-4 rounded-2xl bg-gradient-to-r from-brand-yellow to-brand-orange hover:from-yellow-400 hover:to-orange-500 text-[#351A5A] font-black shadow-xl shadow-brand-yellow/30 transition-transform active:scale-95 cursor-pointer flex items-center gap-3 text-lg"
              >
                <span>Chamar Próximo Cantor</span>
                <SkipForward className="w-6 h-6 fill-current" />
              </button>

              <button
                onClick={() => setIsQRModalOpen(true)}
                className="px-6 py-4 rounded-2xl bg-brand-surface-light hover:bg-[#532B87] border-2 border-brand-yellow/40 hover:border-brand-yellow text-brand-yellow font-extrabold shadow-lg transition-transform active:scale-95 cursor-pointer flex items-center gap-2.5 text-base"
                title="Visualizar QR Codes de todos os participantes (Q)"
              >
                <QrCode className="w-5 h-5" />
                <span>Ver QR Codes (Q)</span>
              </button>
            </div>

            <div className="text-xs text-brand-muted uppercase tracking-widest font-bold pt-2 border-t border-brand-purple/30 w-full">
              [Q] QR Codes • [N] Chamar Próximo • [Espaço] Play/Pause • [F] Tela Cheia
            </div>
          </div>
        </div>
      )}

      {/* POPULAR VOTING MODAL (when voting round is active in voting selection mode) */}
      <VotingModal
        isOpen={isVotingOpen}
        options={votingOptions}
        onCloseAndPickWinner={advanceNextTrack}
      />

      {/* ROUND SCORE & LEADERBOARD SUMMARY MODAL (Legacy or Manual Trigger) */}
      <ScoreSummaryModal
        isOpen={isScoreModalOpen}
        onNextTrack={advanceNextTrack}
        onClose={() => setIsScoreModalOpen(false)}
        latestScore={latestRoundScore}
        currentTrack={currentTrack}
        leaderboard={leaderboard}
      />

      {/* PARTICIPANTS QR CODE MODAL */}
      <ParticipantsQRModal
        isOpen={isQRModalOpen}
        onClose={() => setIsQRModalOpen(false)}
      />
    </div>
  );
};
