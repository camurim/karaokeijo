import React, { useEffect, useState } from 'react';
import { HelpCircle, Clock, CheckCircle2, ArrowRight, Zap, Trophy, XCircle } from 'lucide-react';
import type { QuizQuestionPayload, QuizResultPayload } from '../../types';
import { ConfettiCanvas } from './ConfettiCanvas';

interface QuizStageProps {
  quizQuestion: QuizQuestionPayload | null;
  quizResult: QuizResultPayload | null;
  onFinishQuiz: () => void;
  isFinishing?: boolean;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export const QuizStage: React.FC<QuizStageProps> = ({
  quizQuestion,
  quizResult,
  onFinishQuiz,
  isFinishing = false,
}) => {
  const initialTime = quizQuestion?.time_limit_seconds || 15;
  const [timeLeft, setTimeLeft] = useState<number>(initialTime);

  // Sync / Reset timer when a new question arrives
  useEffect(() => {
    setTimeLeft(quizQuestion?.time_limit_seconds || 15);
  }, [quizQuestion?.question_id]);

  // Visual countdown timer — freezes when quizResult arrives
  useEffect(() => {
    if (quizResult) return; // Freeze timer on result
    if (timeLeft <= 0) return;

    const timer = setInterval(() => {
      setTimeLeft((prev) => Math.max(0, prev - 1));
    }, 1000);

    return () => clearInterval(timer);
  }, [timeLeft, quizResult]);

  if (!quizQuestion) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center select-none">
        <div className="p-10 rounded-3xl bg-[#452472] border-2 border-brand-yellow/40 max-w-lg flex flex-col items-center gap-4">
          <HelpCircle className="w-16 h-16 text-brand-yellow animate-bounce" />
          <h2 className="text-3xl font-black text-white">Carregando Pergunta do Quiz...</h2>
          <p className="text-brand-muted text-sm">Preparem seus celulares para a disputa de velocidade!</p>
        </div>
      </div>
    );
  }

  const isFrozen = !!quizResult;
  const timerPercentage = (timeLeft / initialTime) * 100;
  const timerColor = timeLeft > 7 ? 'text-brand-yellow' : timeLeft > 3 ? 'text-brand-orange' : 'text-red-500 animate-pulse';

  const winner = quizResult?.fastest_participant;
  const hasWinner = !!winner && winner.name;

  return (
    <div className="relative w-full h-full flex flex-col items-center justify-center p-6 md:p-10 z-30 select-none">
      {/* Confetti celebration when a winner is announced */}
      {hasWinner && <ConfettiCanvas durationMs={6000} particleCount={150} />}

      {/* Background glow effects */}
      <div className="absolute w-[60vw] h-[60vh] bg-brand-yellow/10 rounded-full blur-[160px] pointer-events-none" />
      <div className="absolute w-[50vw] h-[50vh] bg-brand-purple/20 rounded-full blur-[140px] pointer-events-none" />

      <div className="relative w-full max-w-5xl rounded-3xl bg-[#452472] border-3 border-brand-yellow/60 shadow-2xl p-8 md:p-12 flex flex-col gap-6 box-glow-yellow animate-in zoom-in-95 duration-300">
        
        {/* Top Bar: Category, Speed Challenge Badge, and Visual Countdown Timer */}
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-brand-purple/30">
          <div className="flex items-center gap-3">
            <span className="px-4 py-1.5 rounded-full bg-brand-surface-dark border border-brand-purple/40 text-brand-yellow font-black text-xs md:text-sm uppercase tracking-wider flex items-center gap-2">
              <Zap className="w-4 h-4 fill-current text-brand-yellow" />
              <span>DESAFIO DE QUIZ • +25 PONTOS</span>
            </span>

            {quizQuestion.category && (
              <span className="px-3 py-1 rounded-full bg-[#351A5A] text-brand-muted text-xs font-bold border border-brand-purple/30">
                {quizQuestion.category}
              </span>
            )}
          </div>

          {/* Regressive Timer Display */}
          <div className="flex items-center gap-3 px-5 py-2 rounded-2xl bg-[#351A5A] border border-brand-yellow/40 shadow-inner">
            <Clock className={`w-6 h-6 ${timerColor}`} />
            <span className={`text-2xl md:text-3xl font-black font-mono tracking-wider ${timerColor}`}>
              {isFrozen ? 'CONGELADO' : `${timeLeft}s`}
            </span>
          </div>
        </div>

        {/* Linear Progress Bar for Timer */}
        {!isFrozen && (
          <div className="w-full h-2 rounded-full bg-[#351A5A] overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-brand-yellow to-brand-orange transition-all duration-1000 ease-linear"
              style={{ width: `${timerPercentage}%` }}
            />
          </div>
        )}

        {/* The Question Text in Extra Large Typography for TV Readability */}
        <div className="py-2 text-center">
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-black text-white leading-tight tracking-tight drop-shadow-md">
            {quizQuestion.question}
          </h2>
        </div>

        {/* The 4 Options in 2x2 Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5 mt-2">
          {quizQuestion.options.map((option, idx) => {
            const isCorrect = isFrozen && idx === quizResult.correct_option_index;
            const isDimmed = isFrozen && !isCorrect;

            let cardStyles = 'bg-[#351A5A] border-2 border-brand-purple/40 text-white hover:border-brand-yellow/40';
            let badgeStyles = 'bg-brand-surface-light text-brand-yellow';

            if (isCorrect) {
              cardStyles = 'bg-emerald-950/90 border-3 border-emerald-400 text-emerald-100 shadow-[0_0_30px_rgba(16,185,129,0.5)] scale-[1.02]';
              badgeStyles = 'bg-emerald-400 text-emerald-950 font-black';
            } else if (isDimmed) {
              cardStyles = 'bg-[#351A5A]/40 border border-white/10 text-white/35 opacity-40 scale-98';
              badgeStyles = 'bg-white/10 text-white/40';
            }

            return (
              <div
                key={idx}
                className={`p-5 md:p-6 rounded-2xl flex items-center gap-4 transition-all duration-300 ${cardStyles}`}
              >
                <span className={`w-11 h-11 shrink-0 rounded-xl flex items-center justify-center font-black text-xl shadow-md ${badgeStyles}`}>
                  {isCorrect ? <CheckCircle2 className="w-7 h-7" /> : OPTION_LETTERS[idx]}
                </span>
                <span className="text-xl md:text-2xl font-bold leading-snug">
                  {option}
                </span>
              </div>
            );
          })}
        </div>

        {/* CELEBRATORY BANNER (When QUIZ_RESULT is active) */}
        {quizResult && (
          <div className="mt-4 p-6 rounded-3xl bg-gradient-to-r from-[#351A5A] via-brand-surface-dark to-[#351A5A] border-3 border-brand-yellow shadow-2xl flex flex-col md:flex-row items-center justify-between gap-6 animate-in zoom-in-95 duration-400 box-glow-yellow">
            <div className="flex items-center gap-4 text-center md:text-left">
              <div className="p-4 rounded-2xl bg-gradient-to-br from-brand-yellow to-brand-orange text-[#351A5A] shadow-xl">
                {hasWinner ? <Trophy className="w-10 h-10 animate-bounce" /> : <XCircle className="w-10 h-10" />}
              </div>
              <div>
                <span className="text-xs font-black uppercase tracking-widest text-brand-yellow">
                  {hasWinner ? 'PRIMEIRO A RESPONDER CORRETAMENTE' : 'TEMPO ESGOTADO'}
                </span>
                <h3 className="text-3xl md:text-4xl font-black text-white tracking-tight drop-shadow-md">
                  {hasWinner ? winner.name : 'Ninguém acertou a tempo!'}
                </h3>
                {hasWinner && (
                  <p className="text-brand-yellow text-sm md:text-base font-extrabold mt-0.5">
                    Faturou <strong>+25 PONTOS</strong> no placar individual!
                    {winner.response_time_ms ? ` (tempo: ${(winner.response_time_ms / 1000).toFixed(2)}s)` : ''}
                  </p>
                )}
              </div>
            </div>

            <button
              onClick={onFinishQuiz}
              disabled={isFinishing}
              className="px-8 py-4 rounded-2xl bg-gradient-to-r from-brand-yellow to-brand-orange hover:from-yellow-400 hover:to-orange-500 text-[#351A5A] font-black text-lg shadow-xl shadow-brand-yellow/30 transition-transform active:scale-95 cursor-pointer flex items-center gap-3 disabled:opacity-50 shrink-0"
            >
              <span>Continuar Partida</span>
              <ArrowRight className="w-6 h-6" />
            </button>
          </div>
        )}

      </div>
    </div>
  );
};
