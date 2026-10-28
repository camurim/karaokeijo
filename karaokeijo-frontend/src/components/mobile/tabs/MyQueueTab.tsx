import React from 'react';
import { Trash2, Mic, Clock, CheckCircle2, Music2 } from 'lucide-react';
import type { QueueItemPayload } from '../../../types';

interface MyQueueTabProps {
  queueItems: QueueItemPayload[];
  onRemoveItem: (queueItemId: number) => void;
  onGoToCatalog: () => void;
}

export const MyQueueTab: React.FC<MyQueueTabProps> = ({
  queueItems,
  onRemoveItem,
  onGoToCatalog,
}) => {
  return (
    <div className="flex flex-col gap-4 pb-24">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-black text-white">Minha Fila de Músicas</h2>
          <p className="text-xs text-brand-muted">
            {queueItems.length} {queueItems.length === 1 ? 'música agendada' : 'músicas agendadas'}
          </p>
        </div>

        <button
          onClick={onGoToCatalog}
          className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-brand-yellow to-brand-orange text-brand-bg-deep font-black text-xs shadow-md transition-transform active:scale-95 cursor-pointer"
        >
          + Adicionar Mais
        </button>
      </div>

      {queueItems.length === 0 ? (
        <div className="p-10 rounded-3xl bg-brand-surface border border-brand-purple/30 text-center flex flex-col items-center gap-4 my-6 shadow-xl">
          <div className="w-14 h-14 rounded-2xl bg-brand-surface-light flex items-center justify-center text-brand-yellow">
            <Music2 className="w-7 h-7" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white">Sua fila está vazia!</h3>
            <p className="text-xs text-brand-muted mt-1 max-w-xs mx-auto">
              Escolha suas músicas favoritas no catálogo para entrar na disputa.
            </p>
          </div>
          <button
            onClick={onGoToCatalog}
            className="px-6 py-3.5 rounded-2xl bg-gradient-to-r from-brand-yellow to-brand-orange hover:from-yellow-400 hover:to-orange-500 text-brand-bg-deep font-black text-sm shadow-xl shadow-brand-yellow/30 transition-transform active:scale-95 cursor-pointer"
          >
            Abrir Catálogo de Músicas
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {queueItems.map((item, index) => {
            const isPlaying = item.status === 'playing';
            const isFinished = item.status === 'finished';

            return (
              <div
                key={item.queue_item_id}
                className={`p-4 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                  isPlaying
                    ? 'bg-brand-surface-light border-brand-yellow shadow-lg shadow-brand-yellow/20 box-glow-yellow'
                    : isFinished
                    ? 'bg-brand-surface/40 border-brand-purple/20 opacity-60'
                    : 'bg-brand-surface border-brand-purple/30'
                }`}
              >
                <div className="flex items-center gap-3.5 overflow-hidden">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 font-black text-xs ${
                    isPlaying
                      ? 'bg-gradient-to-r from-brand-yellow to-brand-orange text-brand-bg-deep shadow-sm'
                      : 'bg-brand-surface-light text-brand-muted'
                  }`}>
                    {isPlaying ? <Mic className="w-4 h-4 animate-bounce" /> : `#${index + 1}`}
                  </div>

                  <div className="truncate">
                    <h4 className="text-sm font-bold text-white truncate">
                      {item.track.title}
                    </h4>
                    <p className="text-xs text-brand-muted truncate">
                      {item.track.artist}
                    </p>

                    <div className="mt-1 flex items-center gap-1.5">
                      {isPlaying && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase text-brand-bg-deep bg-gradient-to-r from-brand-yellow to-brand-orange px-2 py-0.5 rounded-full shadow-sm">
                          <span className="w-1.5 h-1.5 rounded-full bg-brand-bg-deep animate-ping" />
                          Cantando Agora
                        </span>
                      )}
                      {item.status === 'pending' && (
                        <span className="inline-flex items-center gap-1 text-[10px] text-brand-yellow bg-brand-yellow/10 px-2 py-0.5 rounded-full border border-brand-yellow/30 font-bold">
                          <Clock className="w-3 h-3" /> Na Fila
                        </span>
                      )}
                      {isFinished && (
                        <span className="inline-flex items-center gap-1 text-[10px] text-brand-muted bg-brand-surface-light px-2 py-0.5 rounded-full">
                          <CheckCircle2 className="w-3 h-3 text-emerald-400" /> Cantada
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {item.status === 'pending' && (
                  <button
                    onClick={() => onRemoveItem(item.queue_item_id)}
                    className="p-2.5 rounded-xl text-brand-muted hover:text-red-400 hover:bg-red-500/10 transition-colors shrink-0 cursor-pointer"
                    title="Remover da fila"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

