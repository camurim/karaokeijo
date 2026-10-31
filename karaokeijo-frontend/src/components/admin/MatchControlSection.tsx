import React, { useState, useEffect } from 'react';
import {
  SkipForward,
  Square,
  Vote,
  Shuffle,
  Trophy,
  Music,
  Crown,
  Play,
  RotateCcw,
  Sparkles,
  HelpCircle,
  Mic,
  Infinity as InfinityIcon,
  CheckCircle2,
  AlertCircle,
  Award,
} from 'lucide-react';
import type {
  SessionSettings,
  QueueItemPayload,
  LeaderboardItem,
  GameSession,
  GameState,
  GameMode,
  ChampionshipSubmode,
  SelectionMode,
} from '../../types';
import { ParticipantAvatar } from '../brand/BrandLogo';

interface MatchControlSectionProps {
  settings: SessionSettings;
  session?: GameSession | null;
  gameState?: GameState;
  currentTrack: QueueItemPayload | null;
  leaderboard: LeaderboardItem[];
  onAdvanceTrack: () => Promise<void>;
  onFinishTrack: () => Promise<void>;
  onUpdateSettings: (newMode: 'random' | 'voting', votingActive?: boolean) => Promise<void>;
  onRefreshSession?: () => Promise<void>;
}

export const MatchControlSection: React.FC<MatchControlSectionProps> = ({
  settings,
  session,
  gameState = 'idle',
  currentTrack,
  leaderboard,
  onAdvanceTrack,
  onFinishTrack,
  onUpdateSettings,
  onRefreshSession,
}) => {
  // Session Configuration Form State
  const [gameMode, setGameMode] = useState<GameMode>(session?.game_mode || 'infinite');
  const [championshipSubmode, setChampionshipSubmode] = useState<ChampionshipSubmode>(
    session?.championship_submode || 'music_quiz'
  );
  const [totalSongsLimit, setTotalSongsLimit] = useState<number>(session?.total_songs_limit || 5);
  const [selectionMode, setSelectionMode] = useState<SelectionMode>(
    session?.selection_mode || settings.selection_mode || 'random'
  );
  const [resetScores, setResetScores] = useState<boolean>(true);

  // Status & Loaders
  const [isConfiguringSession, setIsConfiguringSession] = useState(false);
  const [isUpdatingControls, setIsUpdatingControls] = useState(false);
  const [sessionNotification, setSessionNotification] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Sync state if session changes externally and user isn't configuring
  useEffect(() => {
    if (session) {
      setGameMode(session.game_mode);
      if (session.championship_submode) {
        setChampionshipSubmode(session.championship_submode);
      }
      setTotalSongsLimit(session.total_songs_limit || 5);
      setSelectionMode(session.selection_mode);
    }
  }, [session]);

  const handleConfigureSession = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsConfiguringSession(true);
    setSessionNotification(null);

    try {
      const payload = {
        game_mode: gameMode,
        championship_submode: gameMode === 'championship' ? championshipSubmode : null,
        total_songs_limit: Math.max(1, Number(totalSongsLimit) || 5),
        selection_mode: selectionMode,
      };

      const res = await fetch(`/api/admin/game-session?reset_scores=${resetScores}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.detail || 'Falha ao salvar configuração da sessão.');
      }

      setSessionNotification({
        type: 'success',
        message: `Sessão de jogo configurada com sucesso no modo ${
          gameMode === 'championship' ? 'Campeonato' : 'Infinito'
        }! ${resetScores ? 'Pontuações foram zeradas para a nova partida.' : ''}`,
      });

      if (onRefreshSession) {
        await onRefreshSession();
      }
    } catch (err: any) {
      console.error('Erro ao configurar sessão:', err);
      setSessionNotification({
        type: 'error',
        message: err.message || 'Erro inesperado ao configurar sessão.',
      });
    } finally {
      setIsConfiguringSession(false);
    }
  };

  const handleModeToggle = async (mode: 'random' | 'voting') => {
    setIsUpdatingControls(true);
    try {
      setSelectionMode(mode);
      await onUpdateSettings(mode, mode === 'voting' ? settings.is_voting_active : false);
    } finally {
      setIsUpdatingControls(false);
    }
  };

  const handleVotingToggle = async () => {
    setIsUpdatingControls(true);
    try {
      await onUpdateSettings('voting', !settings.is_voting_active);
    } finally {
      setIsUpdatingControls(false);
    }
  };

  const renderStateBadge = (st: GameState) => {
    switch (st) {
      case 'playing':
        return (
          <span className="px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            Cantando Agora
          </span>
        );
      case 'scoring_song':
        return (
          <span className="px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-brand-yellow/20 text-brand-yellow border border-brand-yellow/40 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-brand-yellow animate-ping" />
            Avaliação Aberta (Mobile)
          </span>
        );
      case 'quiz':
        return (
          <span className="px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-purple-500/20 text-purple-300 border border-purple-500/40 flex items-center gap-1.5">
            <Sparkles className="w-3 h-3 text-purple-300 animate-spin" />
            Quiz Musical Relâmpago
          </span>
        );
      case 'game_over':
        return (
          <span className="px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-1.5">
            <Trophy className="w-3 h-3 text-amber-300" />
            Campeonato Encerrado
          </span>
        );
      case 'song_selection':
        return (
          <span className="px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-blue-500/20 text-blue-300 border border-blue-500/40">
            Sorteando / Votando Próxima Faixa
          </span>
        );
      case 'idle':
      default:
        return (
          <span className="px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-brand-surface-light text-brand-muted border border-brand-purple/30">
            Aguardando Início
          </span>
        );
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* ============================================================== */}
      {/* 1. Painel de Controle de Sessão de Jogo */}
      {/* ============================================================== */}
      <div className="p-6 sm:p-7 rounded-3xl bg-brand-surface border border-brand-purple/40 shadow-2xl relative overflow-hidden">
        {/* Glow accent */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-brand-yellow/5 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-brand-purple/30">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-brand-yellow">
                Sessão de Jogo
              </span>
              {session && (
                <span className="text-xs px-2 py-0.5 rounded-md bg-brand-surface-light text-brand-muted border border-brand-purple/30">
                  ID #{session.id}
                </span>
              )}
            </div>
            <h2 className="text-2xl font-black text-white mt-1 flex items-center gap-2.5">
              <span>Painel de Controle da Sessão</span>
            </h2>
            <p className="text-xs text-brand-muted mt-1 max-w-xl">
              Configure as regras da partida, submodos com quiz de nivelamento, limite de músicas e resete pontuações para um novo campeonato.
            </p>
          </div>

          {/* Active status indicator badge */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-col items-end">
              <span className="text-[10px] font-bold text-brand-muted uppercase tracking-wider">
                Estado Atual
              </span>
              <div className="mt-1">{renderStateBadge(session?.state || gameState)}</div>
            </div>

            {session?.game_mode === 'championship' && (
              <div className="bg-brand-surface-light border border-brand-purple/30 px-3.5 py-1.5 rounded-2xl flex flex-col items-center">
                <span className="text-[10px] font-bold text-brand-muted uppercase">Progresso</span>
                <span className="text-sm font-black text-brand-yellow">
                  {session.songs_played_count} / {session.total_songs_limit} músicas
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Feedback Alert */}
        {sessionNotification && (
          <div
            className={`mt-4 p-4 rounded-2xl flex items-center gap-3 text-xs font-bold border transition-all ${
              sessionNotification.type === 'success'
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
            }`}
          >
            {sessionNotification.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
            )}
            <span className="flex-1">{sessionNotification.message}</span>
            <button
              onClick={() => setSessionNotification(null)}
              className="text-white/60 hover:text-white cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* Configuration Form */}
        <form onSubmit={handleConfigureSession} className="mt-6 flex flex-col gap-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {/* 1. Seletor de Modo */}
            <div className="flex flex-col gap-2">
              <label className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-1.5">
                <span>1. Modo de Jogo</span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setGameMode('infinite')}
                  className={`p-3.5 rounded-2xl font-black text-xs flex flex-col items-center justify-center gap-1.5 border transition-all cursor-pointer ${
                    gameMode === 'infinite'
                      ? 'bg-gradient-to-r from-brand-yellow to-brand-orange text-brand-bg-deep shadow-lg shadow-brand-yellow/30 border-transparent'
                      : 'bg-brand-surface-light border-brand-purple/40 text-brand-muted hover:text-white hover:border-brand-yellow/40'
                  }`}
                >
                  <InfinityIcon className="w-5 h-5" />
                  <span>Infinito</span>
                  <span className="text-[10px] font-normal opacity-80">Fila Contínua</span>
                </button>

                <button
                  type="button"
                  onClick={() => setGameMode('championship')}
                  className={`p-3.5 rounded-2xl font-black text-xs flex flex-col items-center justify-center gap-1.5 border transition-all cursor-pointer ${
                    gameMode === 'championship'
                      ? 'bg-gradient-to-r from-brand-yellow to-brand-orange text-brand-bg-deep shadow-lg shadow-brand-yellow/30 border-transparent'
                      : 'bg-brand-surface-light border-brand-purple/40 text-brand-muted hover:text-white hover:border-brand-yellow/40'
                  }`}
                >
                  <Trophy className="w-5 h-5" />
                  <span>Campeonato</span>
                  <span className="text-[10px] font-normal opacity-80">Disputa c/ Pódio</span>
                </button>
              </div>
            </div>

            {/* 2. Seletor de Escolha de Faixas */}
            <div className="flex flex-col gap-2">
              <label className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-1.5">
                <span>2. Escolha de Faixas</span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectionMode('random');
                    handleModeToggle('random');
                  }}
                  className={`p-3.5 rounded-2xl font-black text-xs flex flex-col items-center justify-center gap-1.5 border transition-all cursor-pointer ${
                    selectionMode === 'random'
                      ? 'bg-gradient-to-r from-brand-yellow to-brand-orange text-brand-bg-deep shadow-lg shadow-brand-yellow/30 border-transparent'
                      : 'bg-brand-surface-light border-brand-purple/40 text-brand-muted hover:text-white hover:border-brand-yellow/40'
                  }`}
                >
                  <Shuffle className="w-5 h-5" />
                  <span>Aleatório</span>
                  <span className="text-[10px] font-normal opacity-80">Sorteio das filas</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSelectionMode('voting');
                    handleModeToggle('voting');
                  }}
                  className={`p-3.5 rounded-2xl font-black text-xs flex flex-col items-center justify-center gap-1.5 border transition-all cursor-pointer ${
                    selectionMode === 'voting'
                      ? 'bg-gradient-to-r from-brand-yellow to-brand-orange text-brand-bg-deep shadow-lg shadow-brand-yellow/30 border-transparent'
                      : 'bg-brand-surface-light border-brand-purple/40 text-brand-muted hover:text-white hover:border-brand-yellow/40'
                  }`}
                >
                  <Vote className="w-5 h-5" />
                  <span>Votação</span>
                  <span className="text-[10px] font-normal opacity-80">Voto popular</span>
                </button>
              </div>
            </div>

            {/* 3. Opções Condicionais de Campeonato */}
            {gameMode === 'championship' ? (
              <div className="flex flex-col gap-2 md:col-span-2 lg:col-span-1">
                <label className="text-xs font-black text-white uppercase tracking-wider flex items-center justify-between">
                  <span>3. Submodo do Torneio</span>
                  <span className="text-[10px] text-brand-yellow font-bold">Modo Competitivo</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setChampionshipSubmode('music_only')}
                    className={`p-3.5 rounded-2xl font-black text-xs flex flex-col items-center justify-center gap-1.5 border transition-all cursor-pointer ${
                      championshipSubmode === 'music_only'
                        ? 'bg-gradient-to-r from-brand-yellow to-brand-orange text-brand-bg-deep shadow-lg shadow-brand-yellow/30 border-transparent'
                        : 'bg-brand-surface-light border-brand-purple/40 text-brand-muted hover:text-white hover:border-brand-yellow/40'
                    }`}
                  >
                    <Mic className="w-5 h-5" />
                    <span>Somente Música</span>
                    <span className="text-[10px] font-normal opacity-80">Notas de 0 a 100</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setChampionshipSubmode('music_quiz')}
                    className={`p-3.5 rounded-2xl font-black text-xs flex flex-col items-center justify-center gap-1.5 border transition-all cursor-pointer ${
                      championshipSubmode === 'music_quiz'
                        ? 'bg-gradient-to-r from-brand-yellow to-brand-orange text-brand-bg-deep shadow-lg shadow-brand-yellow/30 border-transparent'
                        : 'bg-brand-surface-light border-brand-purple/40 text-brand-muted hover:text-white hover:border-brand-yellow/40'
                    }`}
                  >
                    <HelpCircle className="w-5 h-5" />
                    <span>Música + Quiz</span>
                    <span className="text-[10px] font-normal opacity-80">+25 pts na rodada</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="hidden lg:flex flex-col justify-center p-4 rounded-2xl bg-brand-surface-light/40 border border-brand-purple/20 text-xs text-brand-muted">
                <p>
                  No <strong className="text-white">Modo Infinito</strong>, as faixas tocam continuamente sem encerramento automático. Alterne para Campeonato caso deseje pódio e disputa de campeão.
                </p>
              </div>
            )}
          </div>

          {/* Additional Championship limit selector if Championship */}
          {gameMode === 'championship' && (
            <div className="p-4 rounded-2xl bg-brand-surface-light/50 border border-brand-purple/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="text-xs font-black text-white uppercase tracking-wider block">
                  Quantidade Limite de Músicas do Campeonato
                </span>
                <span className="text-xs text-brand-muted">
                  Ao atingir esse total de músicas cantadas, o torneio declara automaticamente o campeão.
                </span>
              </div>

              <div className="flex items-center gap-2">
                {[3, 5, 10, 15, 20].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setTotalSongsLimit(num)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                      totalSongsLimit === num
                        ? 'bg-brand-yellow text-brand-bg-deep shadow-md'
                        : 'bg-brand-surface border border-brand-purple/30 text-brand-muted hover:text-white'
                    }`}
                  >
                    {num}
                  </button>
                ))}
                <div className="flex items-center ml-2">
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={totalSongsLimit}
                    onChange={(e) => setTotalSongsLimit(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-16 px-3 py-1.5 rounded-xl bg-brand-surface border border-brand-purple/40 text-center text-sm font-black text-white focus:outline-none focus:border-brand-yellow"
                  />
                  <span className="text-xs text-brand-muted ml-2 font-bold">músicas</span>
                </div>
              </div>
            </div>
          )}

          {/* Reset options and submit button */}
          <div className="pt-4 border-t border-brand-purple/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <label className="flex items-center gap-3 cursor-pointer group select-none">
              <input
                type="checkbox"
                checked={resetScores}
                onChange={(e) => setResetScores(e.target.checked)}
                className="w-5 h-5 rounded-lg border-brand-purple/50 bg-brand-surface-light text-brand-yellow focus:ring-0 cursor-pointer accent-brand-yellow"
              />
              <div className="text-xs">
                <span className="font-bold text-white group-hover:text-brand-yellow transition-colors">
                  Zerar pontuações acumuladas dos participantes
                </span>
                <span className="text-brand-muted block text-[11px]">
                  Recomendado ao iniciar uma nova partida ou campeonato do zero.
                </span>
              </div>
            </label>

            <button
              type="submit"
              disabled={isConfiguringSession}
              className="px-6 py-3.5 rounded-2xl bg-gradient-to-r from-brand-yellow to-brand-orange hover:from-yellow-400 hover:to-orange-500 text-brand-bg-deep font-black text-sm shadow-xl shadow-brand-yellow/30 flex items-center justify-center gap-2.5 transition-transform active:scale-95 cursor-pointer disabled:opacity-50"
            >
              {isConfiguringSession ? (
                <RotateCcw className="w-5 h-5 animate-spin" />
              ) : session?.is_active ? (
                <Play className="w-5 h-5 fill-current" />
              ) : (
                <Play className="w-5 h-5 fill-current" />
              )}
              <span>Iniciar / Reiniciar Sessão de Jogo</span>
            </button>
          </div>
        </form>
      </div>

      {/* ============================================================== */}
      {/* 2. Status da Música no Telão & Controles de Reprodução */}
      {/* ============================================================== */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Voting Sub-Card if voting is active */}
        <div className="p-6 rounded-3xl bg-brand-surface border border-brand-purple/30 flex flex-col justify-between gap-4 shadow-xl">
          <div>
            <span className="text-[10px] font-black uppercase tracking-widest text-brand-yellow">
              Modo de Escolha Atual
            </span>
            <h3 className="text-xl font-black text-white mt-1">
              {selectionMode === 'voting' ? 'Votação Popular Aberta' : 'Sorteio Aleatório Ativo'}
            </h3>
            <p className="text-xs text-brand-muted mt-1">
              {selectionMode === 'voting'
                ? 'Os participantes votam nos próprios celulares para escolher a próxima faixa da fila.'
                : 'O sistema realiza sorteio automático entre os pedidos cadastrados na fila.'}
            </p>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-brand-purple/30">
            <div className="text-xs text-brand-muted">
              Status da Votação:{' '}
              <strong className={settings.is_voting_active ? 'text-brand-yellow' : 'text-brand-muted'}>
                {settings.is_voting_active ? 'Aberta no Mobile' : 'Fechada'}
              </strong>
            </div>

            {selectionMode === 'voting' && (
              <button
                onClick={handleVotingToggle}
                disabled={isUpdatingControls}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  settings.is_voting_active
                    ? 'bg-brand-yellow/15 text-brand-yellow border border-brand-yellow/40 hover:bg-brand-yellow/25'
                    : 'bg-brand-surface-light text-brand-muted hover:text-white border border-brand-purple/30'
                }`}
              >
                {settings.is_voting_active ? 'Fechar Votação' : 'Abrir Votação Agora'}
              </button>
            )}
          </div>
        </div>

        {/* Live Track & Playback Buttons */}
        <div className="p-6 rounded-3xl bg-brand-surface border border-brand-purple/30 flex flex-col justify-between gap-4 shadow-xl">
          <div>
            <span className="text-[10px] font-black uppercase tracking-widest text-brand-yellow">
              Música no Telão
            </span>
            {currentTrack ? (
              <div className="mt-2.5 flex items-start gap-3.5">
                <ParticipantAvatar name={currentTrack.participant.name} size="md" />
                <div className="truncate">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-gradient-to-r from-brand-yellow to-brand-orange text-brand-bg-deep">
                      TOCANDO AGORA
                    </span>
                    <span className="text-xs text-brand-yellow font-bold">
                      Cantor(a): {currentTrack.participant.name}
                    </span>
                  </div>
                  <h4 className="text-2xl font-black text-white mt-1 truncate">
                    {currentTrack.track.title}
                  </h4>
                  <p className="text-xs text-brand-muted truncate">{currentTrack.track.artist}</p>
                </div>
              </div>
            ) : (
              <div className="mt-2 py-4 text-brand-muted text-sm flex items-center gap-2">
                <Music className="w-5 h-5 text-brand-purple" />
                <span>Nenhuma música em execução no momento.</span>
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-brand-purple/30">
            <button
              onClick={onAdvanceTrack}
              className="py-3 px-4 rounded-2xl bg-gradient-to-r from-brand-yellow to-brand-orange hover:from-yellow-400 hover:to-orange-500 text-brand-bg-deep font-black text-xs shadow-lg shadow-brand-yellow/30 flex items-center justify-center gap-2 transition-transform active:scale-95 cursor-pointer"
            >
              <SkipForward className="w-4 h-4 fill-current" />
              <span>Chamar Próxima Música</span>
            </button>

            <button
              onClick={onFinishTrack}
              disabled={!currentTrack}
              className="py-3 px-4 rounded-2xl bg-brand-surface-light hover:bg-brand-purple/50 disabled:opacity-40 text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer border border-brand-purple/30"
            >
              <Square className="w-4 h-4" />
              <span>Encerrar Música Atual</span>
            </button>
          </div>
        </div>
      </div>

      {/* ============================================================== */}
      {/* 3. Tabela de Pontuação Geral da Partida */}
      {/* ============================================================== */}
      <div className="p-6 rounded-3xl bg-brand-surface border border-brand-purple/30 shadow-xl">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-brand-yellow" />
            <h3 className="text-lg font-black text-white">Pontuação Geral da Partida</h3>
          </div>
          <span className="text-xs text-brand-muted font-bold">
            {leaderboard.length}{' '}
            {leaderboard.length === 1 ? 'participante ranqueado' : 'participantes ranqueados'}
          </span>
        </div>

        {leaderboard.length === 0 ? (
          <div className="py-8 text-center text-brand-muted text-sm">
            Nenhuma apresentação avaliada até o momento.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-brand-purple/30 text-brand-muted text-xs">
                  <th className="py-3 px-4">Posição</th>
                  <th className="py-3 px-4">Participante</th>
                  <th className="py-3 px-4 text-center">Músicas Cantadas</th>
                  <th className="py-3 px-4 text-center">🎤 Música</th>
                  <th className="py-3 px-4 text-center">🧠 Quiz</th>
                  <th className="py-3 px-4 text-center">⚖️ Consenso</th>
                  <th className="py-3 px-4 text-right">Total de Pontos</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-purple/20 font-medium">
                {leaderboard.map((item) => (
                  <tr
                    key={item.participant_id}
                    className="hover:bg-brand-surface-light/50 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        {item.rank === 1 ? (
                          <Crown className="w-4 h-4 text-brand-yellow fill-current" />
                        ) : (
                          <span className="text-xs font-bold text-brand-muted">#{item.rank}</span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <ParticipantAvatar name={item.name} size="sm" />
                        <span className="font-black text-white">{item.name}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-center text-brand-muted">
                      {item.songs_performed}
                    </td>
                    <td className="py-3 px-4 text-center text-emerald-400 font-bold font-mono">
                      {(item.score_music || 0).toFixed(1)}
                    </td>
                    <td className="py-3 px-4 text-center text-purple-300 font-bold font-mono">
                      {(item.score_quiz || 0).toFixed(1)}
                    </td>
                    <td className="py-3 px-4 text-center text-brand-orange font-bold font-mono">
                      +{(item.bonus_consensus || 0).toFixed(1)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Award className="w-4 h-4 text-brand-yellow" />
                        <span className="text-base font-black font-mono text-brand-yellow">
                          {item.total_points.toFixed(1)}
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
