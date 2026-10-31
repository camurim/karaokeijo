import React from 'react';
import { Trophy, Crown, Medal } from 'lucide-react';
import type { LeaderboardItem, Participant } from '../../../types';
import { ParticipantAvatar } from '../../brand/BrandLogo';

interface RankingTabProps {
  leaderboard: LeaderboardItem[];
  currentParticipant: Participant;
}

export const RankingTab: React.FC<RankingTabProps> = ({
  leaderboard,
  currentParticipant,
}) => {
  return (
    <div className="flex flex-col gap-4 pb-24">
      {/* Leaderboard Header */}
      <div className="p-5 rounded-3xl bg-brand-surface border border-brand-yellow/40 flex items-center justify-between shadow-xl">
        <div>
          <div className="text-[10px] font-black text-brand-yellow uppercase tracking-widest flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5 text-brand-orange" /> Placar da Noite
          </div>
          <h2 className="text-xl font-black text-white mt-0.5">
            Ranking da Partida
          </h2>
          <p className="text-xs text-brand-muted">
            Atualizado ao vivo a cada apresentação
          </p>
        </div>

        <div className="w-12 h-12 rounded-2xl bg-gradient-to-r from-brand-yellow to-brand-orange flex items-center justify-center text-brand-bg-deep font-black shadow-lg shadow-brand-yellow/25">
          <Crown className="w-7 h-7 fill-current" />
        </div>
      </div>

      {/* Leaderboard List */}
      <div className="flex flex-col gap-2.5">
        {leaderboard.length === 0 ? (
          <div className="p-8 rounded-2xl bg-brand-surface border border-brand-purple/30 text-center text-brand-muted text-sm shadow-md">
            Nenhuma apresentação avaliada ainda. Seja o primeiro a cantar!
          </div>
        ) : (
          leaderboard.map((item) => {
            const isMe = item.participant_id === currentParticipant.id;
            const isTop1 = item.rank === 1;
            const isTop2 = item.rank === 2;
            const isTop3 = item.rank === 3;

            return (
              <div
                key={item.participant_id}
                className={`p-4 rounded-2xl border transition-all flex items-center justify-between gap-3 shadow-md ${
                  isMe
                    ? 'bg-brand-surface-light border-brand-yellow shadow-brand-yellow/20 box-glow-yellow'
                    : isTop1
                    ? 'bg-brand-surface border-brand-yellow/70'
                    : isTop2
                    ? 'bg-brand-surface/90 border-slate-400/40'
                    : isTop3
                    ? 'bg-brand-surface/90 border-brand-orange/40'
                    : 'bg-brand-surface/80 border-brand-purple/30'
                }`}
              >
                <div className="flex items-center gap-3.5">
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-black text-sm shrink-0 ${
                    isTop1
                      ? 'bg-gradient-to-r from-brand-yellow to-brand-orange text-brand-bg-deep shadow-md'
                      : isTop2
                      ? 'bg-slate-200 text-slate-900'
                      : isTop3
                      ? 'bg-brand-orange text-white'
                      : 'bg-brand-surface-light text-brand-muted border border-brand-purple/30'
                  }`}>
                    {isTop1 ? (
                      <Crown className="w-5 h-5 fill-current" />
                    ) : isTop2 || isTop3 ? (
                      <Medal className="w-5 h-5" />
                    ) : (
                      `#${item.rank}`
                    )}
                  </div>

                  <ParticipantAvatar name={item.name} size="sm" />

                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-black text-white text-sm">
                        {item.name}
                      </span>
                      {isMe && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-gradient-to-r from-brand-yellow to-brand-orange text-brand-bg-deep shadow-sm">
                          Você
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-brand-muted mt-0.5">
                      <span>🎤 {item.score_music ?? item.average_score ?? 0}</span>
                      <span>•</span>
                      <span>🧠 {item.score_quiz ?? 0}</span>
                      {(item.bonus_consensus ?? 0) > 0 && (
                        <>
                          <span>•</span>
                          <span className="text-emerald-400 font-bold">+{item.bonus_consensus} bônus</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-xl font-mono font-black text-brand-yellow">
                    {item.total_points ?? item.average_score.toFixed(1)}
                  </div>
                  <div className="text-[10px] text-brand-muted font-bold uppercase tracking-wider">
                    Total
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

