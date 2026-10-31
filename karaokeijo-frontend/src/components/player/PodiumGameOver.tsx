import React from 'react';
import { Crown, Trophy, Medal, RotateCcw, Sparkles, Music, HelpCircle, Award } from 'lucide-react';
import type { GameOverPayload, LeaderboardItem } from '../../types';
import { ConfettiCanvas } from './ConfettiCanvas';
import { ParticipantAvatar } from '../brand/BrandLogo';

interface PodiumGameOverProps {
  gameOverData: GameOverPayload | null;
  leaderboard: LeaderboardItem[];
  onRestartGame: () => void;
}

export const PodiumGameOver: React.FC<PodiumGameOverProps> = ({
  gameOverData,
  leaderboard,
  onRestartGame,
}) => {
  // Use leaderboard from gameOverData or prop fallback
  const finalLeaderboard = gameOverData?.leaderboard && gameOverData.leaderboard.length > 0
    ? gameOverData.leaderboard
    : leaderboard;

  const first = finalLeaderboard[0] || null;
  const second = finalLeaderboard[1] || null;
  const third = finalLeaderboard[2] || null;
  const others = finalLeaderboard.slice(3);

  return (
    <div className="relative w-full h-full min-h-screen overflow-y-auto no-scrollbar flex flex-col items-center justify-center p-6 md:p-12 z-30 select-none bg-[#351A5A]">
      {/* Non-stop celebratory confetti cannons */}
      <ConfettiCanvas durationMs={20000} particleCount={180} />

      {/* Atmospheric ambient glows */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[70vw] h-[50vh] bg-brand-yellow/15 rounded-full blur-[170px] pointer-events-none" />
      <div className="absolute bottom-10 right-1/4 w-[45vw] h-[40vh] bg-brand-purple/25 rounded-full blur-[140px] pointer-events-none" />

      <div className="relative w-full max-w-6xl flex flex-col items-center gap-8 py-8 animate-in fade-in zoom-in-95 duration-500">
        
        {/* Championship Grand Title */}
        <div className="text-center flex flex-col items-center gap-2">
          <div className="flex items-center gap-2 px-5 py-1.5 rounded-full bg-[#452472] border border-brand-yellow/50 text-brand-yellow font-black text-xs md:text-sm uppercase tracking-widest shadow-lg">
            <Crown className="w-4 h-4 fill-current text-brand-yellow" />
            <span>RESULTADO FINAL DO CAMPEONATO</span>
            <Crown className="w-4 h-4 fill-current text-brand-yellow" />
          </div>

          <h1 className="text-4xl md:text-6xl lg:text-7xl font-black text-white tracking-tight drop-shadow-xl mt-2">
            PÓDIO DOS CAMPEÕES
          </h1>
          <p className="text-brand-muted text-base md:text-lg font-semibold max-w-xl">
            Pontuação consolidada entre performances no microfone e desafios de quiz!
          </p>
        </div>

        {/* 3-TIER STYLIZED PODIUM */}
        <div className="grid grid-cols-3 gap-4 md:gap-8 items-end w-full max-w-4xl mt-6">
          
          {/* 2º LUGAR (ESQUERDA - PRATA) */}
          <div className="flex flex-col items-center">
            {second ? (
              <div className="flex flex-col items-center w-full animate-in fade-in slide-in-from-bottom-8 duration-700 delay-150">
                <ParticipantAvatar name={second.name} size="lg" className="border-3 border-slate-300 shadow-xl mb-3" />
                <span className="text-xl md:text-2xl font-black text-white tracking-tight text-center truncate max-w-[180px]">
                  {second.name}
                </span>

                {/* Pedestal */}
                <div className="w-full h-56 md:h-64 mt-3 rounded-t-3xl bg-gradient-to-b from-[#452472] to-[#381B5E] border-2 border-slate-300/60 shadow-xl p-4 flex flex-col items-center justify-between">
                  <div className="p-2 rounded-xl bg-slate-300 text-[#351A5A] font-black flex items-center gap-1 shadow-md">
                    <Medal className="w-5 h-5" />
                    <span className="text-sm font-extrabold">2º LUGAR</span>
                  </div>

                  <div className="w-full flex flex-col gap-1.5 text-xs text-brand-muted font-bold text-center">
                    <div className="flex items-center justify-between px-2 py-0.5 rounded bg-[#351A5A]/60">
                      <span className="flex items-center gap-1"><Music className="w-3 h-3 text-brand-yellow" /> Música:</span>
                      <span className="text-white font-mono">{second.score_music ?? second.average_score ?? 0}</span>
                    </div>
                    <div className="flex items-center justify-between px-2 py-0.5 rounded bg-[#351A5A]/60">
                      <span className="flex items-center gap-1"><HelpCircle className="w-3 h-3 text-brand-orange" /> Quiz:</span>
                      <span className="text-white font-mono">{second.score_quiz ?? 0}</span>
                    </div>
                    <div className="flex items-center justify-between px-2 py-0.5 rounded bg-[#351A5A]/60">
                      <span className="flex items-center gap-1"><Award className="w-3 h-3 text-emerald-400" /> Bônus:</span>
                      <span className="text-white font-mono">+{second.bonus_consensus ?? 0}</span>
                    </div>
                  </div>

                  <div className="text-2xl md:text-3xl font-black text-slate-200 drop-shadow-md">
                    {second.total_points} pts
                  </div>
                </div>
              </div>
            ) : (
              <div className="h-44 w-full rounded-t-3xl bg-[#452472]/40 border border-white/10" />
            )}
          </div>

          {/* 1º LUGAR (CENTRO - OURO / CAMPEÃO) */}
          <div className="flex flex-col items-center z-10">
            {first ? (
              <div className="flex flex-col items-center w-full animate-in fade-in slide-in-from-bottom-12 duration-700">
                {/* Crown badge */}
                <div className="p-2.5 rounded-full bg-gradient-to-r from-brand-yellow to-brand-orange text-[#351A5A] shadow-xl animate-bounce mb-2">
                  <Crown className="w-7 h-7 fill-current" />
                </div>

                <ParticipantAvatar name={first.name} size="xl" className="border-4 border-brand-yellow shadow-2xl scale-125 mb-3" />
                
                <span className="text-2xl md:text-3xl font-black text-brand-yellow tracking-tight text-center truncate max-w-[220px] drop-shadow-md">
                  {first.name}
                </span>
                <span className="text-xs font-black uppercase tracking-wider px-3 py-0.5 rounded-full bg-brand-yellow text-[#351A5A] mt-1 shadow-sm">
                  GRANDE CAMPEÃO
                </span>

                {/* Highest Center Pedestal */}
                <div className="w-full h-72 md:h-80 mt-3 rounded-t-3xl bg-gradient-to-b from-[#452472] to-[#25103E] border-3 border-brand-yellow shadow-2xl p-5 flex flex-col items-center justify-between box-glow-yellow">
                  <div className="p-2.5 rounded-xl bg-gradient-to-r from-brand-yellow to-brand-orange text-[#351A5A] font-black flex items-center gap-1.5 shadow-lg">
                    <Trophy className="w-6 h-6 fill-current" />
                    <span className="text-base font-extrabold">1º LUGAR</span>
                  </div>

                  {/* Detailed Points Breakdown */}
                  <div className="w-full flex flex-col gap-2 text-xs md:text-sm text-brand-muted font-bold text-center">
                    <div className="flex items-center justify-between px-3 py-1 rounded-lg bg-[#351A5A] border border-brand-yellow/30">
                      <span className="flex items-center gap-1.5"><Music className="w-4 h-4 text-brand-yellow" /> Pontos Música:</span>
                      <span className="text-white font-mono text-base font-black">{first.score_music ?? first.average_score ?? 0}</span>
                    </div>
                    <div className="flex items-center justify-between px-3 py-1 rounded-lg bg-[#351A5A] border border-brand-orange/30">
                      <span className="flex items-center gap-1.5"><HelpCircle className="w-4 h-4 text-brand-orange" /> Pontos Quiz:</span>
                      <span className="text-white font-mono text-base font-black">{first.score_quiz ?? 0}</span>
                    </div>
                    <div className="flex items-center justify-between px-3 py-1 rounded-lg bg-[#351A5A] border border-emerald-400/30">
                      <span className="flex items-center gap-1.5"><Award className="w-4 h-4 text-emerald-400" /> Bônus Consenso:</span>
                      <span className="text-white font-mono text-base font-black">+{first.bonus_consensus ?? 0}</span>
                    </div>
                  </div>

                  <div className="text-3xl md:text-4xl font-black text-brand-yellow karaoke-glow-yellow">
                    {first.total_points} PONTOS
                  </div>
                </div>
              </div>
            ) : (
              <div className="h-56 w-full rounded-t-3xl bg-[#452472]/40 border border-white/10" />
            )}
          </div>

          {/* 3º LUGAR (DIREITA - BRONZE) */}
          <div className="flex flex-col items-center">
            {third ? (
              <div className="flex flex-col items-center w-full animate-in fade-in slide-in-from-bottom-6 duration-700 delay-300">
                <ParticipantAvatar name={third.name} size="lg" className="border-3 border-amber-600 shadow-xl mb-3" />
                <span className="text-xl md:text-2xl font-black text-white tracking-tight text-center truncate max-w-[180px]">
                  {third.name}
                </span>

                {/* Pedestal */}
                <div className="w-full h-44 md:h-52 mt-3 rounded-t-3xl bg-gradient-to-b from-[#452472] to-[#381B5E] border-2 border-amber-600/60 shadow-xl p-4 flex flex-col items-center justify-between">
                  <div className="p-2 rounded-xl bg-amber-600 text-white font-black flex items-center gap-1 shadow-md">
                    <Medal className="w-5 h-5" />
                    <span className="text-sm font-extrabold">3º LUGAR</span>
                  </div>

                  <div className="w-full flex flex-col gap-1.5 text-xs text-brand-muted font-bold text-center">
                    <div className="flex items-center justify-between px-2 py-0.5 rounded bg-[#351A5A]/60">
                      <span className="flex items-center gap-1"><Music className="w-3 h-3 text-brand-yellow" /> Música:</span>
                      <span className="text-white font-mono">{third.score_music ?? third.average_score ?? 0}</span>
                    </div>
                    <div className="flex items-center justify-between px-2 py-0.5 rounded bg-[#351A5A]/60">
                      <span className="flex items-center gap-1"><HelpCircle className="w-3 h-3 text-brand-orange" /> Quiz:</span>
                      <span className="text-white font-mono">{third.score_quiz ?? 0}</span>
                    </div>
                    <div className="flex items-center justify-between px-2 py-0.5 rounded bg-[#351A5A]/60">
                      <span className="flex items-center gap-1"><Award className="w-3 h-3 text-emerald-400" /> Bônus:</span>
                      <span className="text-white font-mono">+{third.bonus_consensus ?? 0}</span>
                    </div>
                  </div>

                  <div className="text-2xl md:text-3xl font-black text-amber-500 drop-shadow-md">
                    {third.total_points} pts
                  </div>
                </div>
              </div>
            ) : (
              <div className="h-36 w-full rounded-t-3xl bg-[#452472]/40 border border-white/10" />
            )}
          </div>

        </div>

        {/* COMPLEMENTARY TABLE FOR REMAINING PARTICIPANTS (4th, 5th, etc.) */}
        {others.length > 0 && (
          <div className="w-full max-w-4xl p-5 rounded-3xl bg-[#452472] border-2 border-brand-purple/40 shadow-xl mt-4">
            <h4 className="text-sm font-black uppercase tracking-wider text-brand-muted mb-3 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-brand-yellow" />
              <span>DEMAIS PARTICIPANTES CLASSIFICADOS</span>
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {others.map((item, index) => (
                <div
                  key={item.participant_id}
                  className="flex items-center justify-between p-3 rounded-2xl bg-[#351A5A] border border-brand-purple/30 text-sm"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-7 h-7 rounded-lg bg-brand-surface-light text-brand-muted flex items-center justify-center font-bold text-xs">
                      #{index + 4}
                    </span>
                    <span className="text-white font-bold">{item.name}</span>
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    <span className="text-brand-muted">M: {item.score_music ?? 0} | Q: {item.score_quiz ?? 0}</span>
                    <span className="text-brand-yellow font-black text-sm">{item.total_points} pts</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Restart Action Button */}
        <div className="pt-4 flex justify-center">
          <button
            onClick={onRestartGame}
            className="px-8 py-4 rounded-2xl bg-gradient-to-r from-brand-yellow to-brand-orange hover:from-yellow-400 hover:to-orange-500 text-[#351A5A] font-black text-lg shadow-xl shadow-brand-yellow/30 transition-transform active:scale-95 cursor-pointer flex items-center gap-3"
          >
            <RotateCcw className="w-5 h-5" />
            <span>Iniciar Nova Partida</span>
          </button>
        </div>

      </div>
    </div>
  );
};
