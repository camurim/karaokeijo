import React from 'react';
import { Trophy, ArrowRight, Award, Crown, Users } from 'lucide-react';
import type { LeaderboardItem, RoundScorePayload, QueueItemPayload } from '../../types';
import { BrandLogo, ParticipantAvatar } from '../brand/BrandLogo';

interface ScoreSummaryModalProps {
  isOpen: boolean;
  onNextTrack: () => void;
  onClose: () => void;
  latestScore: RoundScorePayload | null;
  currentTrack: QueueItemPayload | null;
  leaderboard: LeaderboardItem[];
}

export const ScoreSummaryModal: React.FC<ScoreSummaryModalProps> = ({
  isOpen,
  onNextTrack,
  onClose,
  latestScore,
  currentTrack,
  leaderboard,
}) => {
  if (!isOpen) return null;

  const averageScore = latestScore?.current_round_average ?? 85.0;
  const totalEvaluations = latestScore?.total_evaluations ?? 1;
  const singerName = currentTrack?.participant?.name ?? 'Cantor(a)';
  const songTitle = currentTrack?.track?.title ?? 'Música';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-brand-bg-deep/90 backdrop-blur-3xl animate-in zoom-in-95 duration-300">
      <div className="relative w-full max-w-4xl p-8 rounded-3xl bg-brand-surface border-2 border-brand-yellow/50 shadow-2xl flex flex-col gap-8 box-glow-yellow">
        {/* 1. Header & Score Big Showcase */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-6 pb-6 border-b border-brand-purple/40 text-center md:text-left">
          <div>
            <div className="flex items-center justify-center md:justify-start gap-3 mb-2">
              <BrandLogo variant="horizontal" className="h-8 w-auto drop-shadow-md" />
              <span className="px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-gradient-to-r from-brand-yellow to-brand-orange text-brand-bg-deep shadow-md">
                RODADA FINALIZADA
              </span>
            </div>
            <div className="flex items-center gap-3 mt-3">
              <ParticipantAvatar name={singerName} size="lg" />
              <div>
                <h2 className="text-3xl font-black text-white tracking-tight">
                  {singerName}
                </h2>
                <p className="text-brand-muted text-base mt-0.5">
                  cantou <strong className="text-brand-yellow font-extrabold">{songTitle}</strong>
                </p>
              </div>
            </div>
          </div>

          {/* Big Score Badge */}
          <div className="flex items-center gap-5 px-8 py-5 rounded-3xl bg-brand-bg-deep border-2 border-brand-yellow/60 shadow-xl">
            <div className="p-3.5 rounded-2xl bg-gradient-to-r from-brand-yellow to-brand-orange text-brand-bg-deep shadow-lg font-black">
              <Trophy className="w-9 h-9" />
            </div>
            <div>
              <div className="text-[11px] font-black uppercase tracking-widest text-brand-yellow">
                Nota Média
              </div>
              <div className="text-5xl font-mono font-black text-white leading-none mt-1">
                {averageScore.toFixed(1)}
              </div>
              <div className="text-xs text-brand-muted mt-1.5 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-brand-orange" />
                <span>{totalEvaluations} {totalEvaluations === 1 ? 'avaliação' : 'avaliações'}</span>
              </div>
            </div>
          </div>
        </div>

        {/* 2. Leaderboard Table / Ranking da Partida */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5 text-brand-yellow" />
              <h3 className="text-xl font-black text-white tracking-wide">
                Ranking Geral da Partida
              </h3>
            </div>
            <span className="text-xs text-brand-muted font-bold">Top Cantores da Noite</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[36vh] overflow-y-auto no-scrollbar">
            {leaderboard.length === 0 ? (
              <div className="col-span-2 py-8 text-center text-brand-muted text-sm">
                Nenhum participante pontuado ainda.
              </div>
            ) : (
              leaderboard.map((item) => {
                const isTop1 = item.rank === 1;
                const isTop2 = item.rank === 2;
                const isTop3 = item.rank === 3;

                return (
                  <div
                    key={item.participant_id}
                    className={`flex items-center justify-between p-4 rounded-2xl border transition-all ${
                      isTop1
                        ? 'bg-brand-surface-light border-brand-yellow shadow-md shadow-brand-yellow/15 text-white'
                        : isTop2
                        ? 'bg-brand-surface-light/60 border-slate-300/40 text-slate-200'
                        : isTop3
                        ? 'bg-brand-surface-light/40 border-brand-orange/40 text-brand-muted'
                        : 'bg-brand-bg-deep/70 border-brand-purple/20 text-brand-muted'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-black text-sm ${
                        isTop1
                          ? 'bg-gradient-to-r from-brand-yellow to-brand-orange text-brand-bg-deep shadow-sm'
                          : isTop2
                          ? 'bg-slate-200 text-slate-900'
                          : isTop3
                          ? 'bg-brand-orange text-white'
                          : 'bg-brand-surface border border-brand-purple/30 text-brand-muted'
                      }`}>
                        {isTop1 ? <Crown className="w-4 h-4 fill-current" /> : `#${item.rank}`}
                      </div>

                      <ParticipantAvatar name={item.name} size="sm" />

                      <div>
                        <div className="font-black text-white text-base truncate max-w-[140px]">
                          {item.name}
                        </div>
                        <div className="text-xs text-brand-muted">
                          {item.songs_performed} {item.songs_performed === 1 ? 'música' : 'músicas'}
                        </div>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-xl font-mono font-black text-brand-yellow">
                        {item.average_score.toFixed(1)}
                      </div>
                      <div className="text-[10px] text-brand-muted font-bold uppercase tracking-wider">
                        Média
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* 3. Action Buttons */}
        <div className="flex items-center justify-end gap-4 pt-4 border-t border-brand-purple/40">
          <button
            onClick={onClose}
            className="px-6 py-3.5 rounded-2xl bg-brand-surface-light hover:bg-brand-purple/50 text-white font-bold transition-colors cursor-pointer text-sm"
          >
            Fechar
          </button>

          <button
            onClick={onNextTrack}
            className="px-8 py-3.5 rounded-2xl bg-gradient-to-r from-brand-yellow to-brand-orange hover:from-yellow-400 hover:to-orange-500 text-brand-bg-deep font-black shadow-xl shadow-brand-yellow/30 transition-transform active:scale-95 cursor-pointer flex items-center gap-3 text-base"
          >
            <span>Próxima Música</span>
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};

