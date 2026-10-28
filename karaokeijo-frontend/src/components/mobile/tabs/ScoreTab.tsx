import React, { useState } from 'react';
import { Star, Trophy, Send, CheckCircle2, Mic } from 'lucide-react';
import type { QueueItemPayload, Participant } from '../../../types';
import { ParticipantAvatar } from '../../brand/BrandLogo';

interface ScoreTabProps {
  token: string;
  participant: Participant;
  currentTrack: QueueItemPayload | null;
  onScoreSubmitted: () => void;
}

export const ScoreTab: React.FC<ScoreTabProps> = ({
  token,
  participant,
  currentTrack,
  onScoreSubmitted,
}) => {
  const [score, setScore] = useState<number>(85);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedScore, setSubmittedScore] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!currentTrack) {
    return (
      <div className="flex flex-col items-center justify-center p-8 rounded-3xl bg-brand-surface border border-brand-purple/30 text-center my-6 gap-4 shadow-xl">
        <div className="w-16 h-16 rounded-3xl bg-brand-surface-light flex items-center justify-center text-brand-yellow">
          <Star className="w-8 h-8" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-white">Nenhum Cantor no Palco</h3>
          <p className="text-xs text-brand-muted mt-1 max-w-xs mx-auto">
            Assim que uma música iniciar no telão, você poderá avaliar a apresentação aqui.
          </p>
        </div>
      </div>
    );
  }

  const isSelf = currentTrack.participant.id === participant.id;

  if (isSelf) {
    return (
      <div className="flex flex-col items-center justify-center p-8 rounded-3xl bg-brand-surface border border-brand-yellow/60 text-center my-6 gap-4 box-glow-yellow shadow-2xl">
        <div className="w-16 h-16 rounded-3xl bg-gradient-to-r from-brand-yellow to-brand-orange flex items-center justify-center text-brand-bg-deep shadow-lg animate-bounce font-black">
          <Mic className="w-8 h-8" />
        </div>
        <div>
          <span className="px-3.5 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-gradient-to-r from-brand-yellow to-brand-orange text-brand-bg-deep shadow-sm">
            SEU MOMENTO
          </span>
          <h3 className="text-2xl font-black text-white mt-3">Você está no palco!</h3>
          <p className="text-xs text-brand-muted mt-2 max-w-xs mx-auto leading-relaxed">
            Solte a voz em <strong className="text-brand-yellow font-extrabold">"{currentTrack.track.title}"</strong>! A galera está te ouvindo e avaliando seu show.
          </p>
        </div>
      </div>
    );
  }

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
          queue_item_id: currentTrack.queue_item_id,
        }),
      });

      if (res.ok) {
        setSubmittedScore(score);
        onScoreSubmitted();
      } else {
        const err = await res.json().catch(() => ({}));
        setErrorMessage(err.detail || 'Não foi possível enviar a nota.');
      }
    } catch (err) {
      setErrorMessage('Erro de conexão ao enviar avaliação.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const getScoreEmoji = (val: number) => {
    if (val >= 95) return { emoji: '👑', label: 'Lendário! Nota Máxima!' };
    if (val >= 85) return { emoji: '🔥', label: 'Show Incrível!' };
    if (val >= 70) return { emoji: '🎤', label: 'Mandou Muito Bem!' };
    if (val >= 50) return { emoji: '👏', label: 'Legal! Valeu o esforço!' };
    return { emoji: '😅', label: 'Desafinou um pouquinho...' };
  };

  const performance = getScoreEmoji(score);

  return (
    <div className="flex flex-col gap-5 pb-24">
      {/* Current Singer Banner with Participant Avatar */}
      <div className="p-5 rounded-3xl bg-brand-surface border border-brand-purple/40 flex items-center justify-between shadow-xl">
        <div className="flex items-center gap-3.5">
          <ParticipantAvatar name={currentTrack.participant.name} size="md" />
          <div>
            <div className="text-[10px] font-black text-brand-yellow uppercase tracking-widest">
              Avaliando Cantor(a)
            </div>
            <h2 className="text-xl font-black text-white mt-0.5">
              {currentTrack.participant.name}
            </h2>
            <p className="text-xs text-brand-muted truncate max-w-[190px]">
              {currentTrack.track.title} • {currentTrack.track.artist}
            </p>
          </div>
        </div>

        <div className="w-12 h-12 rounded-2xl bg-gradient-to-r from-brand-yellow to-brand-orange flex items-center justify-center text-brand-bg-deep shadow-md font-black shrink-0">
          <Trophy className="w-6 h-6" />
        </div>
      </div>

      {submittedScore !== null ? (
        <div className="p-8 rounded-3xl bg-brand-surface border border-emerald-500/50 text-center flex flex-col items-center gap-3 shadow-xl">
          <CheckCircle2 className="w-12 h-12 text-emerald-400 animate-bounce" />
          <h3 className="text-xl font-black text-white">Nota {submittedScore.toFixed(0)} enviada!</h3>
          <p className="text-xs text-brand-muted">
            Sua avaliação foi computada no Ranking da Partida.
          </p>
          <button
            onClick={() => setSubmittedScore(null)}
            className="mt-2 text-xs text-brand-yellow font-bold underline cursor-pointer hover:text-white transition-colors"
          >
            Deseja alterar a nota?
          </button>
        </div>
      ) : (
        <div className="p-6 rounded-3xl bg-brand-surface border border-brand-purple/40 flex flex-col items-center gap-6 shadow-2xl">
          <div className="text-center">
            <div className="text-5xl my-1">{performance.emoji}</div>
            <div className="text-6xl font-mono font-black text-transparent bg-clip-text bg-gradient-to-r from-brand-yellow to-brand-orange drop-shadow-sm">
              {score.toFixed(0)}
            </div>
            <div className="text-xs text-brand-muted font-bold mt-1">
              {performance.label}
            </div>
          </div>

          {/* Big Touch-Friendly Slider with Cheese Yellow Accent */}
          <div className="w-full px-2">
            <input
              type="range"
              min="0"
              max="100"
              step="1"
              value={score}
              onChange={(e) => setScore(parseInt(e.target.value, 10))}
              className="w-full h-3.5 bg-brand-bg-deep rounded-lg appearance-none cursor-pointer accent-brand-yellow"
            />
            <div className="flex justify-between text-[11px] text-brand-muted/70 font-bold mt-2">
              <span>0</span>
              <span>25</span>
              <span>50</span>
              <span>75</span>
              <span>100</span>
            </div>
          </div>

          {/* Quick Preset Buttons */}
          <div className="flex items-center gap-2 w-full justify-between">
            {[70, 80, 85, 90, 95, 100].map((val) => (
              <button
                key={val}
                onClick={() => setScore(val)}
                className={`py-2 px-2.5 rounded-xl font-black text-xs transition-all cursor-pointer flex-1 ${
                  score === val
                    ? 'bg-gradient-to-r from-brand-yellow to-brand-orange text-brand-bg-deep shadow-md'
                    : 'bg-brand-surface-light border border-brand-purple/30 text-brand-muted hover:text-white'
                }`}
              >
                {val}
              </button>
            ))}
          </div>

          {errorMessage && (
            <div className="w-full text-xs text-red-400 bg-red-950/60 p-3 rounded-xl border border-red-500/40 text-center font-medium">
              {errorMessage}
            </div>
          )}

          {/* Big Submit Button */}
          <button
            onClick={handleSubmitScore}
            disabled={isSubmitting}
            className="w-full py-4 rounded-2xl bg-gradient-to-r from-brand-yellow to-brand-orange hover:from-yellow-400 hover:to-orange-500 text-brand-bg-deep font-black text-base shadow-xl shadow-brand-yellow/30 transition-transform active:scale-95 cursor-pointer flex items-center justify-center gap-2"
          >
            <Send className="w-5 h-5" />
            <span>Confirmar Avaliação</span>
          </button>
        </div>
      )}
    </div>
  );
};

