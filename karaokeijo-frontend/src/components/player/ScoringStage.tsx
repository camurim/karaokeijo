import React from 'react';
import { Star, Users, Trophy, Award, ArrowRight, ShieldCheck, Sparkles } from 'lucide-react';
import type { OpenScoringPayload, ScoreResultPayload } from '../../types';
import { ParticipantAvatar } from '../brand/BrandLogo';

interface ScoringStageProps {
  scoringData: OpenScoringPayload | null;
  votesCount: number;
  scoreResult: ScoreResultPayload | null;
  onCloseScoring: () => void;
  isClosing?: boolean;
}

export const ScoringStage: React.FC<ScoringStageProps> = ({
  scoringData,
  votesCount,
  scoreResult,
  onCloseScoring,
  isClosing = false,
}) => {
  const singerName = scoringData?.singer_name || scoreResult?.singer_name || 'Cantor da Vez';
  const trackTitle = scoringData?.track_title || scoreResult?.track_title || 'Música';
  const artist = scoringData?.artist || '';

  return (
    <div className="relative w-full h-full flex flex-col items-center justify-center p-6 md:p-12 z-30 select-none">
      {/* Background radial glow */}
      <div className="absolute w-[60vw] h-[60vh] bg-brand-yellow/10 rounded-full blur-[150px] pointer-events-none" />
      <div className="absolute w-[45vw] h-[45vh] bg-brand-purple/20 rounded-full blur-[130px] pointer-events-none" />

      <div className="relative w-full max-w-5xl rounded-3xl bg-[#452472] border-3 border-brand-yellow/60 shadow-2xl p-8 md:p-12 flex flex-col gap-8 box-glow-yellow text-center animate-in zoom-in-95 duration-300">
        
        {/* Top Header Banner */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-4 pb-6 border-b border-brand-purple/30">
          <div className="flex items-center gap-3">
            <span className="px-5 py-2 rounded-full bg-gradient-to-r from-brand-yellow to-brand-orange text-[#351A5A] font-black text-sm tracking-wider uppercase shadow-md flex items-center gap-2">
              <Star className="w-4 h-4 fill-current animate-spin" style={{ animationDuration: '6s' }} />
              <span>MOMENTO DE AVALIAÇÃO</span>
            </span>
          </div>

          <div className="flex items-center gap-2 text-brand-muted text-sm font-semibold">
            <ShieldCheck className="w-5 h-5 text-brand-yellow" />
            <span>Cálculo justo por Mediana & Bônus de Consenso</span>
          </div>
        </div>

        {/* Singer & Track Showcase */}
        <div className="flex flex-col items-center gap-4">
          <div className="relative">
            <ParticipantAvatar name={singerName} size="xl" className="border-4 border-brand-yellow shadow-2xl scale-125" />
            <span className="absolute -bottom-2 -right-2 p-2 rounded-full bg-brand-yellow text-[#351A5A] shadow-lg">
              <Trophy className="w-5 h-5 fill-current" />
            </span>
          </div>

          <div className="mt-2">
            <h2 className="text-4xl md:text-5xl lg:text-6xl font-black text-white tracking-tight drop-shadow-md">
              {singerName}
            </h2>
            <p className="text-xl md:text-2xl text-brand-yellow font-extrabold mt-1">
              "{trackTitle}" {artist ? `— ${artist}` : ''}
            </p>
          </div>
        </div>

        {/* Dynamic Voting Progress & Counter or Score Result Showcase */}
        {!scoreResult ? (
          <div className="flex flex-col items-center gap-6 py-4">
            {/* Live Counter Display */}
            <div className="flex items-center gap-5 px-8 py-5 rounded-3xl bg-[#351A5A] border-2 border-brand-yellow/40 shadow-xl">
              <div className="p-4 rounded-2xl bg-gradient-to-br from-brand-yellow to-brand-orange text-[#351A5A] shadow-md">
                <Users className="w-10 h-10 animate-bounce" />
              </div>
              <div className="text-left">
                <div className="flex items-baseline gap-2">
                  <span className="text-5xl md:text-6xl font-black text-brand-yellow drop-shadow-md">
                    {votesCount}
                  </span>
                  <span className="text-xl text-white font-bold">
                    {votesCount === 1 ? 'voto recebido' : 'votos recebidos'}
                  </span>
                </div>
                <p className="text-brand-muted text-sm font-medium mt-0.5">
                  Aguardando os jurados no celular...
                </p>
              </div>
            </div>

            {/* Instruction & Fair Play Callout */}
            <div className="p-4 rounded-2xl bg-brand-surface-dark/70 border border-brand-purple/40 max-w-2xl text-sm md:text-base text-brand-muted font-medium flex items-center gap-3">
              <Sparkles className="w-6 h-6 text-brand-yellow shrink-0" />
              <span>
                Avalie a afinação e presença de palco de <strong>0 a 100</strong>. Quem der a nota mais próxima da mediana oficial fatura <strong>+2 pontos de Bônus de Consenso</strong>!
              </span>
            </div>
          </div>
        ) : (
          /* SCORE_RESULT CONSOLIDATED VIEW */
          <div className="flex flex-col items-center gap-6 py-2 animate-in fade-in zoom-in duration-300">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full max-w-3xl">
              {/* Official Median Score Card */}
              <div className="p-6 rounded-3xl bg-[#351A5A] border-2 border-brand-yellow shadow-xl flex flex-col items-center text-center gap-2">
                <span className="text-xs font-black uppercase tracking-wider text-brand-yellow">
                  NOTA OFICIAL DA MÚSICA (MEDIANA)
                </span>
                <div className="text-6xl md:text-7xl font-black text-brand-yellow karaoke-glow-yellow">
                  {scoreResult.median_score.toFixed(1)}
                </div>
                <span className="text-xs text-brand-muted">
                  Baseada em {scoreResult.total_evaluations} avaliações coletadas
                </span>
              </div>

              {/* Consensus Bonus Card */}
              <div className="p-6 rounded-3xl bg-[#351A5A] border-2 border-brand-orange shadow-xl flex flex-col items-center text-center gap-2">
                <span className="text-xs font-black uppercase tracking-wider text-brand-orange flex items-center gap-1.5">
                  <Award className="w-4 h-4" /> BÔNUS DE CONSENSO (+2 PTS)
                </span>
                {scoreResult.consensus_bonus_winners && scoreResult.consensus_bonus_winners.length > 0 ? (
                  <div className="flex flex-wrap items-center justify-center gap-2 my-auto">
                    {scoreResult.consensus_bonus_winners.map((w) => (
                      <span
                        key={w.participant_id}
                        className="px-4 py-2 rounded-2xl bg-gradient-to-r from-brand-orange to-brand-yellow text-[#351A5A] font-black text-base shadow-md"
                      >
                        {w.name} (nota {w.submitted_score})
                      </span>
                    ))}
                  </div>
                ) : (
                  <div className="my-auto text-brand-muted text-sm italic">
                    Nenhum voto elegível para bônus
                  </div>
                )}
                <span className="text-xs text-brand-muted">
                  Menor diferença em relação à Mediana!
                </span>
              </div>
            </div>

            {/* Raw scores pill list */}
            {scoreResult.raw_scores && scoreResult.raw_scores.length > 0 && (
              <div className="flex items-center gap-2 text-xs text-brand-muted">
                <span className="font-bold">Notas registradas:</span>
                <div className="flex flex-wrap gap-1.5">
                  {scoreResult.raw_scores.map((sc, idx) => (
                    <span key={idx} className="px-2 py-0.5 rounded-md bg-[#351A5A] text-white font-mono font-bold">
                      {sc}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Action Button */}
        <div className="pt-2 flex justify-center">
          <button
            onClick={onCloseScoring}
            disabled={isClosing}
            className="px-8 py-4 rounded-2xl bg-gradient-to-r from-brand-yellow to-brand-orange hover:from-yellow-400 hover:to-orange-500 text-[#351A5A] font-black text-lg shadow-xl shadow-brand-yellow/30 transition-transform active:scale-95 cursor-pointer flex items-center gap-3 disabled:opacity-50"
          >
            <span>{scoreResult ? 'Avançar Próxima Etapa' : 'Encerrar Votação & Calcular Notas'}</span>
            <ArrowRight className="w-6 h-6" />
          </button>
        </div>

      </div>
    </div>
  );
};
