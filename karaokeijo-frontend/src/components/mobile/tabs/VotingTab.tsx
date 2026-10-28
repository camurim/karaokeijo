import React, { useState } from 'react';
import { Vote, CheckCircle2, Clock } from 'lucide-react';
import type { VotingOption } from '../../../types';

interface VotingTabProps {
  token: string;
  isVotingOpen: boolean;
  options: VotingOption[];
}

export const VotingTab: React.FC<VotingTabProps> = ({
  token,
  isVotingOpen,
  options,
}) => {
  const [selectedQueueItemId, setSelectedQueueItemId] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const handleVote = async (queueItemId: number) => {
    setIsSubmitting(true);
    setMessage(null);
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
        setMessage('Voto registrado com sucesso!');
      } else {
        const err = await res.json().catch(() => ({}));
        setMessage(err.detail || 'Não foi possível registrar o voto.');
      }
    } catch (err) {
      setMessage('Erro de conexão ao enviar voto.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isVotingOpen) {
    return (
      <div className="flex flex-col items-center justify-center p-8 rounded-3xl bg-brand-surface border border-brand-purple/30 text-center my-6 gap-4 shadow-xl">
        <div className="w-16 h-16 rounded-3xl bg-brand-surface-light flex items-center justify-center text-brand-muted">
          <Clock className="w-8 h-8 animate-pulse text-brand-yellow" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-white">Votação Fechada</h3>
          <p className="text-xs text-brand-muted mt-1 max-w-xs mx-auto">
            Aguarde o término da música atual para o início da próxima rodada de votação.
          </p>
        </div>
      </div>
    );
  }

  const totalVotes = options.reduce((acc, curr) => acc + curr.votes, 0);

  return (
    <div className="flex flex-col gap-4 pb-24">
      {/* Header Banner */}
      <div className="p-4 rounded-2xl bg-brand-surface border border-brand-yellow/40 flex items-center gap-3.5 shadow-md">
        <div className="p-2.5 rounded-xl bg-gradient-to-r from-brand-yellow to-brand-orange text-brand-bg-deep shadow-md font-black">
          <Vote className="w-6 h-6 animate-bounce" />
        </div>
        <div>
          <h2 className="text-base font-black text-white">Votação Aberta!</h2>
          <p className="text-xs text-brand-muted">
            Escolha qual música deve subir ao palco agora.
          </p>
        </div>
      </div>

      {message && (
        <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
          <span>{message}</span>
        </div>
      )}

      {/* Candidate Cards */}
      <div className="flex flex-col gap-3">
        {options.map((option) => {
          const isSelected = selectedQueueItemId === option.queue_item_id;
          const percentage = totalVotes > 0 ? Math.round((option.votes / totalVotes) * 100) : 0;

          return (
            <div
              key={option.queue_item_id}
              className={`relative p-5 rounded-3xl border transition-all duration-200 overflow-hidden ${
                isSelected
                  ? 'bg-brand-surface border-brand-yellow shadow-xl shadow-brand-yellow/20 box-glow-yellow'
                  : 'bg-brand-surface/90 border-brand-purple/30'
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-black text-brand-yellow uppercase tracking-wider">
                  Cantor(a): {option.participant_name}
                </span>

                <div className="text-right">
                  <span className="text-base font-black text-white">{option.votes}</span>
                  <span className="text-xs text-brand-muted ml-1">votos ({percentage}%)</span>
                </div>
              </div>

              <h3 className="text-lg font-black text-white leading-tight">
                {option.title}
              </h3>
              <p className="text-xs text-brand-muted mt-0.5">
                {option.artist}
              </p>

              <button
                onClick={() => handleVote(option.queue_item_id)}
                disabled={isSubmitting || isSelected}
                className={`w-full mt-4 py-3.5 rounded-2xl font-black text-sm flex items-center justify-center gap-2 transition-transform active:scale-98 cursor-pointer ${
                  isSelected
                    ? 'bg-emerald-600 text-white'
                    : 'bg-gradient-to-r from-brand-yellow to-brand-orange hover:from-yellow-400 hover:to-orange-500 text-brand-bg-deep shadow-lg shadow-brand-yellow/30'
                }`}
              >
                {isSelected ? (
                  <>
                    <CheckCircle2 className="w-5 h-5" />
                    <span>Seu Voto Foi Registrado!</span>
                  </>
                ) : (
                  <>
                    <Vote className="w-5 h-5" />
                    <span>Votar Nesta Música</span>
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

