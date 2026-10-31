import React, { useState } from 'react';
import { Star, Send, CheckCircle2, Mic, ShieldCheck, Award } from 'lucide-react';
import type { OpenScoringPayload, Participant } from '../../types';
import { ParticipantAvatar } from '../brand/BrandLogo';

interface ScoringModalOverlayProps {
  openScoring: OpenScoringPayload | null;
  token: string;
  participant: Participant;
  onScoreSubmitted?: () => void;
}

export const ScoringModalOverlay: React.FC<ScoringModalOverlayProps> = ({
  openScoring,
  token,
  participant,
  onScoreSubmitted,
}) => {
  const [score, setScore] = useState<number>(85);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedScore, setSubmittedScore] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!openScoring) return null;

  const isSelf = openScoring.singer_id === participant.id;

  // 1. Participant is the singer of this round -> Informative resting stage
  if (isSelf) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center p-6 bg-[#25103E]/98 backdrop-blur-2xl text-white select-none animate-in fade-in duration-200">
        <div className="p-8 rounded-3xl bg-[#452472] border-3 border-brand-yellow/60 text-center max-w-sm flex flex-col items-center gap-4 shadow-2xl box-glow-yellow">
          <div className="w-20 h-20 rounded-3xl bg-gradient-to-r from-brand-yellow to-brand-orange flex items-center justify-center text-[#351A5A] shadow-xl animate-bounce font-black">
            <Mic className="w-10 h-10 fill-current" />
          </div>

          <div>
            <span className="px-4 py-1.5 rounded-full text-xs font-black uppercase tracking-wider bg-gradient-to-r from-brand-yellow to-brand-orange text-[#351A5A] shadow-md">
              SEU MOMENTO NO PALCO
            </span>
            <h3 className="text-2xl font-black text-white mt-3">Você acabou de cantar!</h3>
            <p className="text-xs text-brand-muted mt-2 leading-relaxed">
              Respire fundo e beba uma água! Seus colegas estão te avaliando com notas de <strong>0 a 100</strong> pelo celular.
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#351A5A] border border-brand-purple/40 text-xs text-brand-muted font-medium flex items-center gap-2 text-left">
            <ShieldCheck className="w-5 h-5 text-brand-yellow shrink-0" />
            <span>Sua pontuação será a Mediana justa dos votos para evitar distorções!</span>
          </div>
        </div>
      </div>
    );
  }

  // 2. Evaluator submission logic
  const handleSubmitScore = async () => {
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      const res = await fetch('/api/mobile/score', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Participant-Token': token,
        },
        body: JSON.stringify({
          score_value: score,
          queue_item_id: openScoring.queue_item_id,
        }),
      });

      if (res.ok) {
        setSubmittedScore(score);
        onScoreSubmitted?.();
      } else {
        const err = await res.json().catch(() => ({}));
        setErrorMessage(err.detail || 'Não foi possível enviar a nota.');
      }
    } catch {
      setErrorMessage('Erro de conexão ao enviar avaliação.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const getScoreFeedback = (val: number) => {
    if (val >= 95) return { emoji: '👑', label: 'Lendário! Nota Máxima!' };
    if (val >= 85) return { emoji: '🔥', label: 'Show Incrível!' };
    if (val >= 70) return { emoji: '🎤', label: 'Mandou Muito Bem!' };
    if (val >= 50) return { emoji: '👏', label: 'Legal! Valeu o esforço!' };
    return { emoji: '😅', label: 'Desafinou um pouquinho...' };
  };

  const feedback = getScoreFeedback(score);

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-between p-4 bg-[#25103E]/98 backdrop-blur-2xl text-white select-none animate-in fade-in duration-200 overflow-y-auto no-scrollbar">
      
      {/* Top Header */}
      <div className="flex items-center justify-between gap-3 pt-2 pb-3 border-b border-brand-purple/30">
        <div className="flex items-center gap-2">
          <span className="p-2 rounded-xl bg-gradient-to-r from-brand-yellow to-brand-orange text-[#351A5A] font-black shadow-md">
            <Star className="w-5 h-5 fill-current animate-spin" style={{ animationDuration: '8s' }} />
          </span>
          <div>
            <span className="text-[10px] font-black tracking-widest uppercase text-brand-yellow">
              MOMENTO DE AVALIAÇÃO
            </span>
            <h2 className="text-sm font-black text-white">DÊ SUA NOTA DE 0 A 100</h2>
          </div>
        </div>

        <span className="text-xs font-black uppercase px-2.5 py-1 rounded-full bg-[#452472] text-brand-muted border border-brand-purple/40">
          AO VIVO
        </span>
      </div>

      {/* Target Singer Card */}
      <div className="my-auto py-3 flex flex-col items-center text-center gap-3">
        <ParticipantAvatar
          name={openScoring.singer_name}
          size="xl"
          className="border-3 border-brand-yellow shadow-xl scale-110"
        />

        <div>
          <h3 className="text-2xl font-black text-white tracking-tight">
            {openScoring.singer_name}
          </h3>
          <p className="text-sm font-extrabold text-brand-yellow mt-0.5">
            "{openScoring.track_title}" {openScoring.artist ? `• ${openScoring.artist}` : ''}
          </p>
        </div>

        {/* ALREADY SUBMITTED LOCKED VIEW */}
        {submittedScore !== null ? (
          <div className="w-full max-w-sm p-6 rounded-3xl bg-[#452472] border-2 border-emerald-400/80 shadow-2xl flex flex-col items-center gap-3 animate-in zoom-in-95 duration-300">
            <div className="p-3 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-400/50">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h4 className="text-lg font-black text-white">Sua nota foi computada!</h4>
            <div className="text-4xl font-black text-brand-yellow">
              {submittedScore.toFixed(0)} Pts
            </div>
            <p className="text-xs text-brand-muted text-center">
              Aguardando o telão consolidar a Mediana e revelar quem levou o <strong>Bônus de Consenso (+2 pts)</strong>!
            </p>
          </div>
        ) : (
          /* INTERACTIVE ANIMATED SLIDER & SCORE INPUT */
          <div className="w-full max-w-sm p-5 rounded-3xl bg-[#452472] border-2 border-brand-yellow/50 shadow-2xl flex flex-col items-center gap-4">
            
            {/* Big Score Display with Emojis */}
            <div className="flex flex-col items-center">
              <span className="text-4xl animate-bounce">{feedback.emoji}</span>
              <div className="text-5xl font-black text-brand-yellow drop-shadow-md tracking-tight my-1">
                {score}
              </div>
              <span className="text-xs font-bold text-white px-3 py-0.5 rounded-full bg-[#351A5A]">
                {feedback.label}
              </span>
            </div>

            {/* Slider with Smooth Gradient Track */}
            <div className="w-full px-2">
              <input
                type="range"
                min="0"
                max="100"
                step="1"
                value={score}
                onChange={(e) => setScore(Number(e.target.value))}
                className="w-full h-3 rounded-lg appearance-none cursor-pointer accent-[#FFC800] bg-[#351A5A]"
              />
              <div className="flex justify-between text-[11px] font-bold text-brand-muted/70 mt-1">
                <span>0 (Crítico)</span>
                <span>50</span>
                <span>100 (Perfeito)</span>
              </div>
            </div>

            {/* Quick Adjustment Preset Buttons */}
            <div className="flex items-center gap-2">
              {[70, 80, 85, 90, 100].map((preset) => (
                <button
                  key={preset}
                  onClick={() => setScore(preset)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all ${
                    score === preset
                      ? 'bg-brand-yellow text-[#351A5A] shadow-md scale-105'
                      : 'bg-[#351A5A] text-brand-muted hover:text-white border border-brand-purple/40'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>

            {/* Fair Play Notice */}
            <div className="p-3 rounded-xl bg-[#351A5A] border border-brand-purple/40 text-[11px] text-brand-muted flex items-center gap-2 text-left">
              <Award className="w-4 h-4 text-brand-orange shrink-0" />
              <span>
                Regra Fair Play: A nota oficial é a <strong>Mediana</strong>. Votos mais próximos faturam <strong>+2 pts</strong>!
              </span>
            </div>

            {errorMessage && (
              <p className="text-xs text-red-400 font-semibold">{errorMessage}</p>
            )}

            {/* Big Action Submit Button */}
            <button
              onClick={handleSubmitScore}
              disabled={isSubmitting}
              className="w-full py-4 rounded-2xl bg-gradient-to-r from-brand-yellow to-brand-orange hover:from-yellow-400 hover:to-orange-500 text-[#351A5A] font-black text-base shadow-xl shadow-brand-yellow/30 transition-transform active:scale-95 cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Send className="w-5 h-5 fill-current" />
              <span>{isSubmitting ? 'Enviando Nota...' : 'Enviar Avaliação (0 a 100)'}</span>
            </button>
          </div>
        )}
      </div>

      <div className="text-[11px] text-center text-brand-muted/70 pb-1">
        Karaokeijo Mobile • Votação Sincronizada em Tempo Real
      </div>

    </div>
  );
};
