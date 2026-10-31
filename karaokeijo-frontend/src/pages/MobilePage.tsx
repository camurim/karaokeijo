import React, { useState, useEffect, useCallback } from 'react';
import { QrCode, ArrowRight, Sparkles, AlertCircle } from 'lucide-react';
import { useMobileAuth } from '../hooks/useMobileAuth';
import { useKaraokeWebSocket } from '../hooks/useKaraokeWebSocket';
import { MobileHeader } from '../components/mobile/MobileHeader';
import { MobileBottomNav, type MobileTab } from '../components/mobile/MobileBottomNav';
import { CatalogTab } from '../components/mobile/tabs/CatalogTab';
import { MyQueueTab } from '../components/mobile/tabs/MyQueueTab';
import { VotingTab } from '../components/mobile/tabs/VotingTab';
import { ScoreTab } from '../components/mobile/tabs/ScoreTab';
import { RankingTab } from '../components/mobile/tabs/RankingTab';
import { QuizModalOverlay } from '../components/mobile/QuizModalOverlay';
import { ScoringModalOverlay } from '../components/mobile/ScoringModalOverlay';
import { VotingModalOverlay } from '../components/mobile/VotingModalOverlay';
import { BrandLogo } from '../components/brand/BrandLogo';
import type { QueueItemPayload } from '../types';

export const MobilePage: React.FC = () => {
  const {
    token,
    participant,
    isLoading: authLoading,
    error: authError,
    loginWithToken,
    logout,
  } = useMobileAuth();

  // 100% reactive WebSocket connection bound to the mobile participant token
  const {
    isConnected,
    gameState,
    currentTrack,
    votingOptions,
    leaderboard,
    isVotingOpen,
    openScoring,
    quizQuestion,
    quizResult,
    refreshState,
  } = useKaraokeWebSocket(token, 'mobile');

  const [currentTab, setCurrentTab] = useState<MobileTab>('catalog');
  const [manualToken, setManualToken] = useState('');
  const [myQueue, setMyQueue] = useState<QueueItemPayload[]>([]);

  // Fetch participant's personal queue
  const fetchMyQueue = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch('/api/mobile/my-queue', {
        headers: { 'X-Participant-Token': token },
      });
      if (res.ok) {
        const data = await res.json();
        setMyQueue(data);
      }
    } catch (err) {
      console.error('Erro ao buscar fila pessoal:', err);
    }
  }, [token]);

  useEffect(() => {
    if (token) {
      fetchMyQueue();
    }
  }, [token, fetchMyQueue]);

  // Remove track from queue
  const handleRemoveQueueItem = async (queueItemId: number) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/mobile/queue/${queueItemId}`, {
        method: 'DELETE',
        headers: { 'X-Participant-Token': token },
      });
      if (res.ok) {
        fetchMyQueue();
      }
    } catch (err) {
      console.error('Erro ao remover música da fila:', err);
    }
  };

  // Handle Manual Token Submission
  const handleManualLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualToken.trim()) return;
    await loginWithToken(manualToken);
  };

  // 1. Loading state
  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#25103E] flex flex-col items-center justify-center p-6 text-center select-none">
        <Sparkles className="w-10 h-10 text-brand-yellow animate-spin mb-4" />
        <h2 className="text-xl font-bold text-white">Carregando Karaokê...</h2>
        <p className="text-xs text-brand-muted mt-1">Sincronizando com o telão</p>
      </div>
    );
  }

  // 2. Unauthenticated state: Login screen
  if (!participant || !token) {
    return (
      <div className="min-h-screen bg-[#25103E] flex flex-col items-center justify-center p-6 text-center select-none">
        <div className="w-full max-w-sm flex flex-col items-center gap-6">
          <BrandLogo
            variant="horizontal"
            className="w-72 h-auto animate-float-gentle drop-shadow-[0_10px_25px_rgba(255,200,0,0.3)] mb-1"
          />

          <p className="text-sm text-brand-muted font-medium">
            Controle o karaokê na palma da sua mão!
          </p>

          {authError && (
            <div className="w-full p-4 rounded-2xl bg-red-950/60 border border-red-500/40 text-red-300 text-xs flex items-center gap-2 text-left shadow-lg">
              <AlertCircle className="w-5 h-5 shrink-0 text-red-400" />
              <span>{authError}</span>
            </div>
          )}

          <div className="p-6 rounded-3xl bg-[#452472] border-2 border-brand-purple/40 w-full flex flex-col gap-4 shadow-2xl">
            <div className="p-3.5 rounded-2xl bg-[#351A5A] border border-brand-purple/30 flex items-center gap-3 text-left">
              <QrCode className="w-8 h-8 text-brand-yellow shrink-0" />
              <div>
                <h3 className="text-xs font-bold text-white">Escaneou o QR Code do telão?</h3>
                <p className="text-[11px] text-brand-muted">
                  O token deve ser preenchido automaticamente ao abrir a câmera.
                </p>
              </div>
            </div>

            <div className="text-xs text-brand-muted/70 font-bold uppercase tracking-wider">
              ou digite seu token abaixo
            </div>

            <form onSubmit={handleManualLogin} className="flex flex-col gap-3">
              <input
                type="text"
                placeholder="Cole ou digite seu token..."
                value={manualToken}
                onChange={(e) => setManualToken(e.target.value)}
                className="w-full px-4 py-3.5 rounded-2xl bg-[#351A5A] border border-brand-purple/40 text-white placeholder-brand-muted/50 text-sm focus:outline-none focus:border-brand-yellow"
              />

              <button
                type="submit"
                className="w-full py-4 rounded-2xl bg-gradient-to-r from-brand-yellow to-brand-orange hover:from-yellow-400 hover:to-orange-500 text-[#351A5A] font-black text-sm shadow-xl shadow-brand-yellow/30 transition-transform active:scale-95 cursor-pointer flex items-center justify-center gap-2"
              >
                <span>Entrar no Karaokê</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // 3. Authenticated Participant Mobile Dashboard
  const hasTrackToScore = !!currentTrack && currentTrack.participant.id !== participant.id;

  // Reactivity checks
  const isQuizActive = gameState === 'quiz' || !!quizQuestion;
  const isScoringActive = gameState === 'scoring_song' || !!openScoring;

  return (
    <div className="min-h-screen bg-[#25103E] text-brand-light flex flex-col antialiased select-none">
      
      {/* ========================================================================= */}
      {/* REATIVIDADE 1: QUIZ POP-UP BLOQUEANTE (Interrompe qualquer navegação)     */}
      {/* ========================================================================= */}
      {isQuizActive && (
        <QuizModalOverlay
          quizQuestion={quizQuestion}
          quizResult={quizResult}
          token={token}
          participant={participant}
        />
      )}

      {/* ========================================================================= */}
      {/* REATIVIDADE 2: AVALIAÇÃO POP-UP BLOQUEANTE (Slider de Notas 0 a 100)       */}
      {/* ========================================================================= */}
      {isScoringActive && (
        <ScoringModalOverlay
          openScoring={openScoring}
          token={token}
          participant={participant}
          onScoreSubmitted={refreshState}
        />
      )}

      {/* ========================================================================= */}
      {/* REATIVIDADE 3: VOTAÇÃO DE MÚSICA POP-UP IMEDIATO                         */}
      {/* ========================================================================= */}
      {isVotingOpen && votingOptions.length > 0 && !isQuizActive && !isScoringActive && (
        <VotingModalOverlay
          isVotingOpen={isVotingOpen}
          options={votingOptions}
          token={token}
          onVoteCast={refreshState}
        />
      )}

      {/* Mobile Top Header */}
      <MobileHeader
        participant={participant}
        isConnected={isConnected}
        onLogout={logout}
      />

      {/* Main Tab Navigation Content (Idle / Singing / Waiting states) */}
      <main className="flex-1 px-4 py-4 max-w-lg mx-auto w-full pb-28">
        {currentTab === 'catalog' && (
          <CatalogTab token={token} onTrackAdded={fetchMyQueue} />
        )}

        {currentTab === 'queue' && (
          <MyQueueTab
            queueItems={myQueue}
            onRemoveItem={handleRemoveQueueItem}
            onGoToCatalog={() => setCurrentTab('catalog')}
          />
        )}

        {currentTab === 'voting' && (
          <VotingTab
            token={token}
            isVotingOpen={isVotingOpen}
            options={votingOptions}
          />
        )}

        {currentTab === 'score' && (
          <ScoreTab
            token={token}
            participant={participant}
            currentTrack={currentTrack}
            onScoreSubmitted={refreshState}
          />
        )}

        {currentTab === 'ranking' && (
          <RankingTab
            leaderboard={leaderboard}
            currentParticipant={participant}
          />
        )}
      </main>

      {/* Bottom Sticky Tab Navigation */}
      <MobileBottomNav
        currentTab={currentTab}
        onTabChange={setCurrentTab}
        queueCount={myQueue.filter((q) => q.status === 'pending').length}
        isVotingOpen={isVotingOpen}
        hasTrackToScore={hasTrackToScore}
      />
    </div>
  );
};
