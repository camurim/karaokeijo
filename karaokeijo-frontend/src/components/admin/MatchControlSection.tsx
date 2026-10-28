import React, { useState } from 'react';
import { SkipForward, Square, Vote, Shuffle, Trophy, Music, Crown } from 'lucide-react';
import type { SessionSettings, QueueItemPayload, LeaderboardItem } from '../../types';
import { ParticipantAvatar } from '../brand/BrandLogo';

interface MatchControlSectionProps {
  settings: SessionSettings;
  currentTrack: QueueItemPayload | null;
  leaderboard: LeaderboardItem[];
  onAdvanceTrack: () => Promise<void>;
  onFinishTrack: () => Promise<void>;
  onUpdateSettings: (newMode: 'random' | 'voting', votingActive?: boolean) => Promise<void>;
}

export const MatchControlSection: React.FC<MatchControlSectionProps> = ({
  settings,
  currentTrack,
  leaderboard,
  onAdvanceTrack,
  onFinishTrack,
  onUpdateSettings,
}) => {
  const [isUpdating, setIsUpdating] = useState(false);

  const handleModeToggle = async (mode: 'random' | 'voting') => {
    setIsUpdating(true);
    try {
      await onUpdateSettings(mode, mode === 'voting' ? settings.is_voting_active : false);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleVotingToggle = async () => {
    setIsUpdating(true);
    try {
      await onUpdateSettings('voting', !settings.is_voting_active);
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Status and Primary Controls */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Mode Selector Card */}
        <div className="p-6 rounded-3xl bg-brand-surface border border-brand-purple/30 flex flex-col justify-between gap-4 shadow-xl">
          <div>
            <span className="text-[10px] font-black uppercase tracking-widest text-brand-yellow">
              Modo da Partida
            </span>
            <h3 className="text-xl font-black text-white mt-1">Como as músicas são escolhidas?</h3>
            <p className="text-xs text-brand-muted mt-1">
              Alterne entre o sorteio aleatório das filas ou votação popular entre os convidados.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={() => handleModeToggle('random')}
              disabled={isUpdating}
              className={`p-3.5 rounded-2xl font-black text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
                settings.selection_mode === 'random'
                  ? 'bg-gradient-to-r from-brand-yellow to-brand-orange text-brand-bg-deep shadow-lg shadow-brand-yellow/30'
                  : 'bg-brand-surface-light border border-brand-purple/30 text-brand-muted hover:text-white'
              }`}
            >
              <Shuffle className="w-4 h-4" />
              <span>Sorteio Aleatório</span>
            </button>

            <button
              onClick={() => handleModeToggle('voting')}
              disabled={isUpdating}
              className={`p-3.5 rounded-2xl font-black text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
                settings.selection_mode === 'voting'
                  ? 'bg-gradient-to-r from-brand-yellow to-brand-orange text-brand-bg-deep shadow-lg shadow-brand-yellow/30'
                  : 'bg-brand-surface-light border border-brand-purple/30 text-brand-muted hover:text-white'
              }`}
            >
              <Vote className="w-4 h-4" />
              <span>Votação Popular</span>
            </button>
          </div>

          {settings.selection_mode === 'voting' && (
            <div className="pt-3 border-t border-brand-purple/30 flex items-center justify-between">
              <div className="text-xs text-brand-muted">
                Status da Votação: <strong className={settings.is_voting_active ? 'text-brand-yellow' : 'text-brand-muted'}>
                  {settings.is_voting_active ? 'Aberta no Mobile' : 'Fechada'}
                </strong>
              </div>
              <button
                onClick={handleVotingToggle}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  settings.is_voting_active
                    ? 'bg-brand-yellow/15 text-brand-yellow border border-brand-yellow/30'
                    : 'bg-brand-surface-light text-brand-muted hover:text-white'
                }`}
              >
                {settings.is_voting_active ? 'Fechar Votação' : 'Abrir Votação Agora'}
              </button>
            </div>
          )}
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
                  <p className="text-xs text-brand-muted truncate">
                    {currentTrack.track.artist}
                  </p>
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

      {/* 2. Real-time Leaderboard Table */}
      <div className="p-6 rounded-3xl bg-brand-surface border border-brand-purple/30 shadow-xl">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-brand-yellow" />
            <h3 className="text-lg font-black text-white">Pontuação Geral da Partida</h3>
          </div>
          <span className="text-xs text-brand-muted font-bold">
            {leaderboard.length} {leaderboard.length === 1 ? 'participante ranqueado' : 'participantes ranqueados'}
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
                  <th className="py-3 px-4 text-center">Avaliações Recebidas</th>
                  <th className="py-3 px-4 text-right">Nota Média</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-purple/20 font-medium">
                {leaderboard.map((item) => (
                  <tr key={item.participant_id} className="hover:bg-brand-surface-light/50 transition-colors">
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
                    <td className="py-3 px-4 text-center text-brand-muted">
                      {item.total_evaluations}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <span className="text-base font-black font-mono text-brand-yellow">
                        {item.average_score.toFixed(1)}
                      </span>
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

