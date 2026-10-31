import React, { useState } from 'react';
import { Vote, CheckCircle2, Music } from 'lucide-react';
import type { VotingOption } from '../../types';

interface VotingModalOverlayProps {
  isVotingOpen: boolean;
  options: VotingOption[];
  token: string;
  onVoteCast?: () => void;
}

export const VotingModalOverlay: React.FC<VotingModalOverlayProps> = ({
  isVotingOpen,
  options,
  token,
  onVoteCast,
}) => {
  const [selectedQueueItemId, setSelectedQueueItemId] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  if (!isVotingOpen || options.length === 0) return null;

  const handleVote = async (queueItemId: number) => {
    if (isSubmitting || selectedQueueItemId === queueItemId) return;
    setIsSubmitting(true);
    setFeedbackMessage(null);

    // Tactile vibration
    try {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate([30, 20, 30]);
      }
    } catch {
      // Ignore
    }

    try {
      const res = await fetch('/api/mobile/vote', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Participant-Token': token,
        },
        body: JSON.stringify({ queue_item_id: queueItemId }),
      });

      if (res.ok) {
        setSelectedQueueItemId(queueItemId);
        setFeedbackMessage('Seu voto foi registrado com sucesso!');
        onVoteCast?.();
      } else {
        const err = await res.json().catch(() => ({}));
        setFeedbackMessage(err.detail || 'Não foi possível registrar o voto.');
      }
    } catch {
      setFeedbackMessage('Erro de conexão ao enviar voto.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const totalVotes = options.reduce((acc, curr) => acc + curr.votes, 0);

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-between p-4 bg-[#25103E]/98 backdrop-blur-2xl text-white select-none animate-in fade-in duration-200 overflow-y-auto no-scrollbar">
      
      {/* Top Header */}
      <div className="flex items-center justify-between gap-3 pt-2 pb-3 border-b border-brand-purple/30">
        <div className="flex items-center gap-2">
          <span className="p-2 rounded-xl bg-gradient-to-r from-brand-yellow to-brand-orange text-[#351A5A] font-black shadow-md">
            <Vote className="w-5 h-5 fill-current animate-bounce" />
          </span>
          <div>
            <span className="text-[10px] font-black tracking-widest uppercase text-brand-yellow">
              RODADA DE VOTAÇÃO
            </span>
            <h2 className="text-sm font-black text-white">ESCOLHA A PRÓXIMA MÚSICA</h2>
          </div>
        </div>

        <span className="text-xs font-black uppercase px-2.5 py-1 rounded-full bg-brand-yellow text-[#351A5A]">
          ABERTO
        </span>
      </div>

      {/* Options List */}
      <div className="my-auto py-3 flex flex-col gap-3">
        <p className="text-xs text-brand-muted text-center font-medium">
          Toque na faixa que você quer ouvir agora no telão:
        </p>

        {feedbackMessage && (
          <div className="p-3 rounded-2xl bg-emerald-950/80 border border-emerald-400/50 text-emerald-300 text-xs font-bold flex items-center gap-2 text-center justify-center">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{feedbackMessage}</span>
          </div>
        )}

        <div className="flex flex-col gap-3">
          {options.map((option) => {
            const isSelected = selectedQueueItemId === option.queue_item_id;
            const percentage = totalVotes > 0 ? Math.round((option.votes / totalVotes) * 100) : 0;

            let cardClass = 'bg-[#452472] border-2 border-brand-purple/40 text-white active:scale-98';
            if (isSelected) {
              cardClass = 'bg-gradient-to-r from-[#452472] to-[#532B87] border-2 border-brand-yellow shadow-xl shadow-brand-yellow/20 box-glow-yellow scale-[1.01]';
            }

            return (
              <button
                key={option.queue_item_id}
                onClick={() => handleVote(option.queue_item_id)}
                disabled={isSubmitting}
                className={`w-full p-4 rounded-3xl flex items-center justify-between gap-4 transition-all text-left shadow-lg cursor-pointer ${cardClass}`}
              >
                <div className="flex items-center gap-3.5 truncate">
                  <span className={`w-11 h-11 shrink-0 rounded-2xl flex items-center justify-center font-black ${
                    isSelected ? 'bg-brand-yellow text-[#351A5A]' : 'bg-[#351A5A] text-brand-yellow'
                  }`}>
                    {isSelected ? <CheckCircle2 className="w-6 h-6" /> : <Music className="w-6 h-6" />}
                  </span>
                  <div className="truncate">
                    <h4 className="text-base font-black text-white truncate">
                      {option.title}
                    </h4>
                    <p className="text-xs text-brand-yellow font-extrabold truncate">
                      {option.artist} • <span className="text-brand-muted font-normal">Pedida por {option.participant_name}</span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-col items-end shrink-0">
                  <span className="text-sm font-black text-white font-mono">
                    {option.votes} {option.votes === 1 ? 'voto' : 'votos'}
                  </span>
                  <span className="text-[10px] text-brand-muted font-bold">
                    {percentage}%
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="text-[11px] text-center text-brand-muted/70 pb-1">
        Toque na sua música favorita para computar o voto instantâneo
      </div>

    </div>
  );
};
