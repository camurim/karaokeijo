import React, { useState, useEffect, useRef } from 'react';
import { Zap, Clock, Trophy, XCircle, CheckCircle2 } from 'lucide-react';
import type { QuizQuestionPayload, QuizResultPayload, Participant } from '../../types';

interface QuizModalOverlayProps {
  quizQuestion: QuizQuestionPayload | null;
  quizResult: QuizResultPayload | null;
  token: string;
  participant: Participant;
}

interface AnswerFeedback {
  status: 'winner' | 'late' | 'incorrect' | 'submitting';
  message: string;
  pointsAwarded: number;
  winnerName?: string | null;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export const QuizModalOverlay: React.FC<QuizModalOverlayProps> = ({
  quizQuestion,
  quizResult,
  token,
}) => {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<AnswerFeedback | null>(null);
  const startTimeRef = useRef<number>(performance.now());
  const initialTime = quizQuestion?.time_limit_seconds || 15;
  const [timeLeft, setTimeLeft] = useState<number>(initialTime);

  // Reset when question changes
  useEffect(() => {
    setSelectedIndex(null);
    setFeedback(null);
    startTimeRef.current = performance.now();
    setTimeLeft(quizQuestion?.time_limit_seconds || 15);
  }, [quizQuestion?.question_id]);

  // Visual countdown timer — freezes when feedback or result exists
  useEffect(() => {
    if (feedback || quizResult) return;
    if (timeLeft <= 0) return;

    const timer = setInterval(() => {
      setTimeLeft((prev) => Math.max(0, prev - 1));
    }, 1000);

    return () => clearInterval(timer);
  }, [timeLeft, feedback, quizResult]);

  if (!quizQuestion) return null;

  const handleSelectOption = async (optionIndex: number) => {
    if (selectedIndex !== null || feedback !== null) return; // Locked against double submission

    const responseTimeMs = Math.round(performance.now() - startTimeRef.current);
    setSelectedIndex(optionIndex);

    // Immediate tactile feedback if supported by device
    try {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate([40, 20, 40]);
      }
    } catch {
      // Ignore vibration errors on unsupported devices
    }

    setFeedback({
      status: 'submitting',
      message: 'Registrando resposta no servidor...',
      pointsAwarded: 0,
    });

    try {
      const res = await fetch('/api/mobile/quiz/answer', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Participant-Token': token,
        },
        body: JSON.stringify({
          question_id: quizQuestion.question_id,
          selected_option_index: optionIndex,
          response_time_ms: responseTimeMs,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setFeedback({
          status: data.status,
          message: data.message,
          pointsAwarded: data.points_awarded || 0,
          winnerName: data.winner_name,
        });
      } else {
        const errData = await res.json().catch(() => ({}));
        setFeedback({
          status: 'incorrect',
          message: errData.detail || 'Resposta enviada!',
          pointsAwarded: 0,
        });
      }
    } catch (err) {
      setFeedback({
        status: 'incorrect',
        message: 'Erro de conexão ao enviar resposta.',
        pointsAwarded: 0,
      });
    }
  };

  const isLocked = selectedIndex !== null || !!feedback || !!quizResult;
  const isWinner = feedback?.status === 'winner';
  const isLate = feedback?.status === 'late';
  const isIncorrect = feedback?.status === 'incorrect';

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-between p-4 bg-[#25103E]/98 backdrop-blur-2xl text-white select-none animate-in fade-in duration-200 overflow-y-auto no-scrollbar">
      
      {/* Top Header: Speed Challenge Alert & Countdown */}
      <div className="flex items-center justify-between gap-3 pt-2 pb-3 border-b border-brand-purple/30">
        <div className="flex items-center gap-2">
          <span className="p-2 rounded-xl bg-gradient-to-r from-brand-yellow to-brand-orange text-[#351A5A] font-black shadow-md">
            <Zap className="w-5 h-5 fill-current animate-bounce" />
          </span>
          <div>
            <span className="text-[10px] font-black tracking-widest uppercase text-brand-yellow">
              DISPUTA DE VELOCIDADE
            </span>
            <h2 className="text-sm font-black text-white">QUIZ RELÂMPAGO • +25 PTS</h2>
          </div>
        </div>

        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#452472] border border-brand-yellow/40">
          <Clock className="w-4 h-4 text-brand-yellow" />
          <span className="font-mono font-black text-sm text-brand-yellow">
            {isLocked ? 'TRAVADO' : `${timeLeft}s`}
          </span>
        </div>
      </div>

      {/* Center Question Card */}
      <div className="my-auto py-3 flex flex-col items-center text-center gap-3">
        {quizQuestion.category && (
          <span className="px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-[#452472] text-brand-muted border border-brand-purple/40">
            {quizQuestion.category}
          </span>
        )}

        <h3 className="text-xl sm:text-2xl font-black text-white leading-snug drop-shadow-md px-2">
          {quizQuestion.question}
        </h3>

        <p className="text-xs text-brand-muted font-medium">
          Apenas o <strong>primeiro a acertar</strong> fatura os 25 pontos!
        </p>
      </div>

      {/* 4 Extra-Large Mobile Buttons (A, B, C, D) for Quick Tap without Misclicks */}
      <div className="grid grid-cols-1 gap-2.5 pb-2">
        {quizQuestion.options.map((option, idx) => {
          const isSelected = selectedIndex === idx;
          const isOfficialCorrect = quizResult && quizResult.correct_option_index === idx;

          let btnClass = 'bg-[#452472] border-2 border-brand-purple/40 text-white active:scale-98 active:bg-brand-purple/40';
          let letterBadge = 'bg-[#351A5A] text-brand-yellow border border-brand-purple/40';

          if (isOfficialCorrect) {
            btnClass = 'bg-emerald-900 border-2 border-emerald-400 text-emerald-100 shadow-[0_0_20px_rgba(16,185,129,0.4)]';
            letterBadge = 'bg-emerald-400 text-emerald-950 font-black';
          } else if (isSelected) {
            btnClass = 'bg-gradient-to-r from-brand-yellow to-brand-orange text-[#351A5A] font-black border-2 border-white shadow-xl scale-[1.01]';
            letterBadge = 'bg-[#351A5A] text-white';
          } else if (isLocked) {
            btnClass = 'bg-[#452472]/40 border border-white/10 text-white/40 opacity-40';
            letterBadge = 'bg-white/10 text-white/30';
          }

          return (
            <button
              key={idx}
              onClick={() => handleSelectOption(idx)}
              disabled={isLocked}
              className={`w-full min-h-[64px] p-3.5 rounded-2xl flex items-center gap-3.5 transition-all text-left shadow-lg cursor-pointer disabled:cursor-default ${btnClass}`}
            >
              <span className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center font-black text-lg shadow-sm ${letterBadge}`}>
                {isOfficialCorrect ? <CheckCircle2 className="w-6 h-6" /> : OPTION_LETTERS[idx]}
              </span>
              <span className="text-base sm:text-lg font-bold leading-tight flex-1">
                {option}
              </span>
            </button>
          );
        })}
      </div>

      {/* IMMEDIATE RESULT OVERLAY BANNER UPON TAP */}
      {feedback && (
        <div className="mt-2 p-4 rounded-2xl bg-[#351A5A] border-2 border-brand-yellow/60 shadow-2xl flex items-center gap-3.5 animate-in slide-in-from-bottom-4 duration-300">
          <div className="shrink-0">
            {isWinner ? (
              <div className="p-3 rounded-xl bg-gradient-to-r from-brand-yellow to-brand-orange text-[#351A5A] shadow-md animate-bounce font-black">
                <Trophy className="w-7 h-7 fill-current" />
              </div>
            ) : isLate ? (
              <div className="p-3 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/40">
                <Clock className="w-7 h-7" />
              </div>
            ) : isIncorrect ? (
              <div className="p-3 rounded-xl bg-red-500/20 text-red-300 border border-red-500/40">
                <XCircle className="w-7 h-7" />
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-brand-surface text-brand-yellow animate-spin">
                <Zap className="w-7 h-7" />
              </div>
            )}
          </div>

          <div className="text-left flex-1 truncate">
            <h4 className="text-sm font-black text-white uppercase tracking-wider">
              {isWinner
                ? '🎉 VOCÊ FOI O MAIS RÁPIDO!'
                : isLate
                ? '⏳ QUASE! ALGUÉM FOI MAIS RÁPIDO'
                : isIncorrect
                ? '❌ RESPOSTA INCORRETA'
                : 'PROCESSANDO...'}
            </h4>
            <p className="text-xs text-brand-muted mt-0.5 truncate">
              {feedback.message}
            </p>
          </div>
        </div>
      )}

    </div>
  );
};
