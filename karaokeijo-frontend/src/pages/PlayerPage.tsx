import React, { useState, useEffect, useCallback } from 'react';
import { Maximize2, Minimize2, SkipForward, QrCode } from 'lucide-react';
import { MediaPlayer } from '../components/player/MediaPlayer';
import { KaraokeLyrics } from '../components/player/KaraokeLyrics';
import { SideOverlay } from '../components/player/SideOverlay';
import { VotingModal } from '../components/player/VotingModal';
import { ScoreSummaryModal } from '../components/player/ScoreSummaryModal';
import { ParticipantsQRModal } from '../components/player/ParticipantsQRModal';
import { BrandLogo } from '../components/brand/BrandLogo';
import { useKaraokeWebSocket } from '../hooks/useKaraokeWebSocket';

export const PlayerPage: React.FC = () => {
  const {
    isConnected,
    currentTrack,
    settings,
    votingOptions,
    leaderboard,
    latestRoundScore,
    isVotingOpen,
    isScoreModalOpen,
    setIsScoreModalOpen,
    advanceNextTrack,
    finishCurrentTrack,
  } = useKaraokeWebSocket();

  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isQRModalOpen, setIsQRModalOpen] = useState(false);

  // Toggle Fullscreen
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

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-brand-bg-deep select-none">
      {/* Background Ambient Lighting Glows */}
      <div className="absolute top-0 left-1/4 w-[50vw] h-[45vh] bg-brand-purple/20 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-[50vw] h-[45vh] bg-brand-yellow/15 rounded-full blur-[140px] pointer-events-none" />

      {/* Top Floating Control Bar */}
      <div className="fixed top-6 right-6 z-40 flex items-center gap-3">
        {/* WebSocket Status Indicator */}
        <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-brand-surface/90 backdrop-blur-xl border border-brand-purple/40 text-xs shadow-lg">
          <span className={`w-2.5 h-2.5 rounded-full ${isConnected ? 'bg-emerald-400' : 'bg-red-500 animate-ping'}`} />
          <span className="text-brand-muted font-medium">
            {isConnected ? 'Sincronizado' : 'Conectando...'}
          </span>
        </div>

        {/* Next Track Button */}
        <button
          onClick={advanceNextTrack}
          className="p-3 rounded-2xl bg-brand-surface/90 hover:bg-brand-surface-light border border-brand-purple/40 text-white transition-transform active:scale-95 cursor-pointer shadow-lg hover:border-brand-yellow/50"
          title="Próxima Música (N)"
        >
          <SkipForward className="w-5 h-5" />
        </button>

        {/* Fullscreen Button */}
        <button
          onClick={toggleFullscreen}
          className="p-3 rounded-2xl bg-brand-surface/90 hover:bg-brand-surface-light border border-brand-purple/40 text-white transition-transform active:scale-95 cursor-pointer shadow-lg hover:border-brand-yellow/50"
          title={isFullscreen ? 'Sair da Tela Cheia (F)' : 'Tela Cheia (F)'}
        >
          {isFullscreen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
        </button>
      </div>

      {/* Side Overlay (Dono da Vez & Próximas Músicas) */}
      <SideOverlay
        currentTrack={currentTrack}
        settings={settings}
        votingActive={isVotingOpen}
        onOpenQRModal={() => setIsQRModalOpen(true)}
      />

      {/* MAIN MEDIA & LYRICS STAGE */}
      {currentTrack ? (
        <div className="relative w-full h-full flex items-center justify-center">
          {/* Central Media (Video/Audio/YouTube) */}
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
              className="absolute top-20 z-30 cursor-pointer animate-pulse pointer-events-auto"
              title="Clique para iniciar o áudio"
            >
              <div className="px-5 py-2.5 rounded-2xl bg-brand-bg-deep/90 border border-brand-yellow/60 text-brand-yellow font-extrabold text-xs shadow-2xl backdrop-blur-xl flex items-center gap-2.5 hover:scale-105 active:scale-95 transition-transform">
                <span className="w-2.5 h-2.5 rounded-full bg-brand-yellow animate-ping" />
                <span>Pressione [Espaço] ou clique aqui para iniciar o som!</span>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* IDLE STATE: Splash Screen when no track is currently playing */
        <div className="relative z-10 w-full h-full flex flex-col items-center justify-center text-center p-8">
          <div className="p-10 rounded-3xl bg-brand-surface/90 backdrop-blur-2xl max-w-xl flex flex-col items-center gap-6 border-2 border-brand-yellow/40 box-glow-yellow shadow-2xl">
            {/* Animated Brand Logo in Waiting / Idle State */}
            <BrandLogo
              variant="horizontal"
              className="w-80 sm:w-96 h-auto animate-float-gentle drop-shadow-[0_10px_35px_rgba(255,200,0,0.35)]"
            />

            <div>
              <p className="text-brand-light text-lg font-bold">
                O palco está pronto! Aguardando próxima música na fila.
              </p>
              <p className="text-brand-muted text-xs mt-1">
                Aponte o celular para o QR Code para adicionar suas faixas favoritas.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={advanceNextTrack}
                className="px-7 py-4 rounded-2xl bg-gradient-to-r from-brand-yellow to-brand-orange hover:from-yellow-400 hover:to-orange-500 text-brand-bg-deep font-black shadow-xl shadow-brand-yellow/30 transition-transform active:scale-95 cursor-pointer flex items-center gap-3 text-base"
              >
                <span>Chamar Próximo Cantor</span>
                <SkipForward className="w-5 h-5 fill-current" />
              </button>

              <button
                onClick={() => setIsQRModalOpen(true)}
                className="px-6 py-4 rounded-2xl bg-brand-surface-light/80 hover:bg-brand-purple/40 border border-brand-yellow/40 hover:border-brand-yellow text-brand-yellow font-extrabold shadow-lg transition-transform active:scale-95 cursor-pointer flex items-center gap-2.5 text-base"
                title="Visualizar QR Codes de todos os participantes (Q)"
              >
                <QrCode className="w-5 h-5" />
                <span>Ver QR Codes</span>
              </button>
            </div>

            <div className="text-xs text-brand-muted/80 uppercase tracking-widest font-bold">
              [Q] QR Codes • [N] Avançar • [Espaço] Play/Pause • [F] Tela Cheia
            </div>
          </div>
        </div>
      )}

      {/* POPULAR VOTING MODAL (when voting round is active) */}
      <VotingModal
        isOpen={isVotingOpen}
        options={votingOptions}
        onCloseAndPickWinner={advanceNextTrack}
      />

      {/* ROUND SCORE & LEADERBOARD SUMMARY MODAL */}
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

