import React, { useEffect, useState } from 'react';
import { Trophy, Clock, CheckCircle2, Sparkles, Smartphone } from 'lucide-react';
import type { VotingOption } from '../../types';
import { BrandLogo } from '../brand/BrandLogo';

interface VotingModalProps {
  isOpen: boolean;
  options: VotingOption[];
  onCloseAndPickWinner: () => void;
}

export const VotingModal: React.FC<VotingModalProps> = ({
  isOpen,
  options,
  onCloseAndPickWinner,
}) => {
  const [secondsLeft, setSecondsLeft] = useState(30);

  // Timer countdown
  useEffect(() => {
    if (!isOpen) {
      setSecondsLeft(30);
      return;
    }

    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          onCloseAndPickWinner();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isOpen, onCloseAndPickWinner]);

  if (!isOpen) return null;

  const totalVotes = options.reduce((acc, curr) => acc + curr.votes, 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-brand-bg-deep/90 backdrop-blur-2xl animate-in fade-in duration-300">
      <div className="relative w-full max-w-4xl p-8 rounded-3xl bg-brand-surface border-2 border-brand-yellow/50 shadow-2xl flex flex-col gap-6 box-glow-yellow">
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 border-b border-brand-purple/40 pb-6">
          <div className="flex items-center gap-4">
            <BrandLogo variant="horizontal" className="h-12 w-auto drop-shadow-md" />
            <div className="hidden sm:block h-10 w-px bg-brand-purple/40 mx-2" />
            <div>
              <div className="flex items-center gap-2">
                <span className="px-3 py-0.5 rounded-full text-xs font-black uppercase tracking-wider bg-gradient-to-r from-brand-yellow to-brand-orange text-brand-bg-deep shadow-sm">
                  AO VIVO
                </span>
                <span className="text-brand-yellow text-xs font-bold uppercase tracking-widest flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-brand-orange" /> Modo Votação
                </span>
              </div>
              <h2 className="text-2xl font-black text-white mt-1">Qual música deve subir ao palco?</h2>
            </div>
          </div>

          {/* Countdown Clock */}
          <div className="flex items-center gap-3 px-5 py-2.5 rounded-2xl bg-brand-bg-deep border border-brand-yellow/30 text-white shadow-inner">
            <Clock className="w-6 h-6 text-brand-yellow animate-spin" style={{ animationDuration: '8s' }} />
            <div>
              <div className="text-[10px] text-brand-muted uppercase font-bold">Tempo Restante</div>
              <div className="text-2xl font-mono font-black text-brand-yellow leading-none">
                {secondsLeft}s
              </div>
            </div>
          </div>
        </div>

        {/* Voting Options List */}
        <div className="flex flex-col gap-4 max-h-[50vh] overflow-y-auto no-scrollbar py-2">
          {options.length === 0 ? (
            <div className="py-12 text-center text-brand-muted">
              Aguardando opções de músicas dos participantes...
            </div>
          ) : (
            options.map((opt, idx) => {
              const votePercentage = totalVotes > 0 ? Math.round((opt.votes / totalVotes) * 100) : 0;
              const isLeading = opt.votes > 0 && Math.max(...options.map((o) => o.votes)) === opt.votes;

              return (
                <div
                  key={opt.queue_item_id}
                  className={`relative p-5 rounded-2xl border transition-all duration-300 overflow-hidden ${
                    isLeading
                      ? 'bg-brand-surface-light border-brand-yellow shadow-lg shadow-brand-yellow/20'
                      : 'bg-brand-bg-deep/70 border-brand-purple/30'
                  }`}
                >
                  {/* Progress background bar with yellow to orange gradient */}
                  <div
                    className="absolute top-0 bottom-0 left-0 bg-gradient-to-r from-brand-yellow/30 via-brand-orange/30 to-brand-purple/20 transition-all duration-500"
                    style={{ width: `${votePercentage}%` }}
                  />

                  <div className="relative z-10 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-black text-lg ${
                        isLeading ? 'bg-gradient-to-r from-brand-yellow to-brand-orange text-brand-bg-deep' : 'bg-brand-surface border border-brand-purple/40 text-brand-muted'
                      }`}>
                        #{idx + 1}
                      </div>

                      <div>
                        <div className="text-xl font-black text-white flex items-center gap-2">
                          <span>{opt.title}</span>
                          {isLeading && <Trophy className="w-5 h-5 text-brand-yellow inline" />}
                        </div>
                        <div className="text-sm text-brand-muted">
                          {opt.artist} • <span className="text-brand-yellow font-semibold">Cantor(a): {opt.participant_name}</span>
                        </div>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-2xl font-black text-white">
                        {opt.votes} <span className="text-sm font-semibold text-brand-muted">votos</span>
                      </div>
                      <div className="text-xs font-mono font-bold text-brand-yellow">
                        {votePercentage}%
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer with Mobile prompt and Close button */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-brand-purple/40">
          <div className="flex items-center gap-3 text-brand-muted text-sm">
            <Smartphone className="w-5 h-5 text-brand-yellow" />
            <span>Abra a interface mobile no seu celular para votar!</span>
          </div>

          <button
            onClick={onCloseAndPickWinner}
            className="px-7 py-3.5 rounded-2xl bg-gradient-to-r from-brand-yellow to-brand-orange hover:from-yellow-400 hover:to-orange-500 text-brand-bg-deep font-black shadow-lg shadow-brand-yellow/30 transition-transform active:scale-95 cursor-pointer flex items-center gap-2.5 text-sm"
          >
            <CheckCircle2 className="w-5 h-5" />
            <span>Encerrar Votação e Tocar Vencedora</span>
          </button>
        </div>
      </div>
    </div>
  );
};

