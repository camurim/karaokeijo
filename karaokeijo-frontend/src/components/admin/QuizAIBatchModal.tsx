import React, { useState } from 'react';
import {
  Sparkles,
  X,
  AlertCircle,
  KeyRound,
  RefreshCw,
  CheckCircle2,
  ListFilter,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { QuizComparisonItem, QuizBatchAICleanResponse, QuizAICorrectResponse } from '../../types';

interface QuizAIBatchModalProps {
  isOpen: boolean;
  selectedIds: number[];
  unreviewedCount: number;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export const QuizAIBatchModal: React.FC<QuizAIBatchModalProps> = ({
  isOpen,
  selectedIds,
  unreviewedCount,
  onClose,
  onSuccess,
}) => {
  const [mode, setMode] = useState<'selected' | 'all_pending'>(
    selectedIds.length > 0 ? 'selected' : 'all_pending'
  );
  const [batchSize, setBatchSize] = useState<number>(5);
  const [maxQuestions, setMaxQuestions] = useState<number>(20);
  const [autoApply, setAutoApply] = useState<boolean>(true);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isMissingApiKey, setIsMissingApiKey] = useState<boolean>(false);
  const [batchResult, setBatchResult] = useState<QuizBatchAICleanResponse | QuizAICorrectResponse | null>(null);
  const [expandedItemId, setExpandedItemId] = useState<number | null>(null);

  if (!isOpen) return null;

  const handleStartBatchReview = async () => {
    setIsLoading(true);
    setErrorMessage(null);
    setIsMissingApiKey(false);
    setBatchResult(null);

    try {
      if (mode === 'selected' && selectedIds.length > 0) {
        // Envia as questões selecionadas para /api/admin/quiz/ai-correct
        const res = await fetch('/api/admin/quiz/ai-correct', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question_ids: selectedIds,
            auto_apply: autoApply,
          }),
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          const detail = data.detail || 'Erro ao processar revisão em lote por IA.';
          if (res.status === 400 && detail.includes('AI_API_KEY')) {
            setIsMissingApiKey(true);
          }
          throw new Error(detail);
        }

        setBatchResult(data);
        onSuccess(data.message || `${data.total_processed} pergunta(s) processada(s) com sucesso.`);
      } else {
        // Envia para /api/admin/quiz/batch-ai-clean
        const res = await fetch('/api/admin/quiz/batch-ai-clean', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            batch_size: Number(batchSize) || 5,
            max_questions: Number(maxQuestions) || 20,
            delay_between_batches: 0.3,
          }),
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          const detail = data.detail || 'Erro ao executar limpeza em lote por IA.';
          if (res.status === 400 && detail.includes('AI_API_KEY')) {
            setIsMissingApiKey(true);
          }
          throw new Error(detail);
        }

        setBatchResult(data);
        onSuccess(data.message || `${data.total_cleaned} pergunta(s) limpa(s) por IA com sucesso.`);
      }
    } catch (err: any) {
      console.error('Erro na revisão em lote por IA:', err);
      setErrorMessage(err.message || 'Erro inesperado.');
    } finally {
      setIsLoading(false);
    }
  };

  const comparisonItems: QuizComparisonItem[] = batchResult?.items || [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-3xl max-h-[92vh] flex flex-col rounded-3xl bg-brand-surface border border-brand-yellow/30 shadow-2xl shadow-brand-purple/40 overflow-hidden text-white">
        {/* Header */}
        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-brand-purple/30 bg-brand-surface-dark/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-brand-yellow to-brand-orange flex items-center justify-center text-brand-bg-deep shadow-lg shadow-brand-yellow/30">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-brand-yellow">
                  Karaokeijo AI Assistant
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-brand-purple/20 border border-brand-purple/40 text-brand-light font-bold">
                  Processamento em Lote
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-black text-white">
                Revisão Inteligente de Quiz com IA
              </h3>
            </div>
          </div>

          <button
            onClick={onClose}
            disabled={isLoading}
            className="p-2 rounded-xl text-brand-muted hover:text-white hover:bg-brand-surface-light border border-transparent hover:border-brand-purple/30 transition-all cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Missing Key or Error Banner */}
          {(errorMessage || isMissingApiKey) && (
            <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/40 text-rose-200 space-y-2">
              <div className="flex items-start gap-3">
                <div className="p-1.5 rounded-xl bg-rose-500/20 text-rose-400 shrink-0 mt-0.5">
                  {isMissingApiKey ? <KeyRound className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
                </div>
                <div className="text-xs space-y-1">
                  <h4 className="font-bold text-white">
                    {isMissingApiKey
                      ? 'AI_API_KEY não configurada no .env'
                      : 'Erro no Processamento por IA'}
                  </h4>
                  <p className="text-rose-300 leading-relaxed">
                    {isMissingApiKey
                      ? 'Configure a variável AI_API_KEY no arquivo .env do backend para habilitar a correção inteligente de perguntas com Google Gemini ou OpenAI.'
                      : errorMessage}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Configuration Selector */}
          {!batchResult && !isLoading && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-brand-surface-light/40 border border-brand-purple/30 space-y-3">
                <span className="text-xs font-black uppercase tracking-wider text-brand-yellow flex items-center gap-2">
                  <ListFilter className="w-4 h-4" />
                  <span>Escolha o Escopo da Revisão</span>
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setMode('selected')}
                    disabled={selectedIds.length === 0}
                    className={`p-3.5 rounded-2xl border text-left flex flex-col gap-1 transition-all cursor-pointer ${
                      mode === 'selected'
                        ? 'bg-brand-yellow/15 border-brand-yellow text-white shadow-md'
                        : 'bg-brand-surface border-brand-purple/30 text-brand-muted hover:border-brand-purple/60 disabled:opacity-40 disabled:cursor-not-allowed'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-white">
                        Perguntas Selecionadas
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-brand-yellow text-brand-bg-deep">
                        {selectedIds.length}
                      </span>
                    </div>
                    <span className="text-[11px] text-brand-muted">
                      {selectedIds.length > 0
                        ? `Processar apenas as ${selectedIds.length} perguntas marcadas na tabela.`
                        : 'Nenhuma pergunta selecionada na tabela.'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMode('all_pending')}
                    className={`p-3.5 rounded-2xl border text-left flex flex-col gap-1 transition-all cursor-pointer ${
                      mode === 'all_pending'
                        ? 'bg-brand-yellow/15 border-brand-yellow text-white shadow-md'
                        : 'bg-brand-surface border-brand-purple/30 text-brand-muted hover:border-brand-purple/60'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-white">
                        Todas as Pendentes (API)
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
                        {unreviewedCount} pendentes
                      </span>
                    </div>
                    <span className="text-[11px] text-brand-muted">
                      Limpar automaticamente em lotes as perguntas externas sem revisão por IA.
                    </span>
                  </button>
                </div>
              </div>

              {/* Parâmetros de Lote */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-2xl bg-brand-surface-dark/50 border border-brand-purple/20 text-xs">
                <div>
                  <label className="block text-[11px] font-bold text-brand-muted mb-1.5">
                    Tamanho do lote por chamada LLM:
                  </label>
                  <select
                    value={batchSize}
                    onChange={(e) => setBatchSize(Number(e.target.value))}
                    className="w-full bg-brand-surface-light border border-brand-purple/40 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-brand-yellow cursor-pointer"
                  >
                    <option value={3}>3 perguntas por chamada</option>
                    <option value={5}>5 perguntas por chamada (recomendado)</option>
                    <option value={10}>10 perguntas por chamada</option>
                  </select>
                </div>

                {mode === 'all_pending' ? (
                  <div>
                    <label className="block text-[11px] font-bold text-brand-muted mb-1.5">
                      Limite máximo nesta execução:
                    </label>
                    <select
                      value={maxQuestions}
                      onChange={(e) => setMaxQuestions(Number(e.target.value))}
                      className="w-full bg-brand-surface-light border border-brand-purple/40 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-brand-yellow cursor-pointer"
                    >
                      <option value={10}>Até 10 perguntas</option>
                      <option value={20}>Até 20 perguntas</option>
                      <option value={50}>Até 50 perguntas</option>
                      <option value={100}>Até 100 perguntas</option>
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-[11px] font-bold text-brand-muted mb-1.5">
                      Gravação no Banco:
                    </label>
                    <label className="flex items-center gap-2 p-2 rounded-xl bg-brand-surface border border-brand-purple/30 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoApply}
                        onChange={(e) => setAutoApply(e.target.checked)}
                        className="w-4 h-4 rounded text-brand-yellow focus:ring-0 cursor-pointer accent-brand-yellow"
                      />
                      <span className="text-[11px] font-bold text-white">
                        Aplicar e salvar automaticamente no SQLite
                      </span>
                    </label>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Loading State */}
          {isLoading && (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-center">
              <div className="relative">
                <div className="w-14 h-14 rounded-full border-4 border-brand-purple/30 border-t-brand-yellow animate-spin" />
                <Sparkles className="w-6 h-6 text-brand-yellow absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 animate-pulse" />
              </div>
              <h4 className="text-sm font-black text-white">
                Revisando perguntas com IA em lotes controlados...
              </h4>
              <p className="text-xs text-brand-muted max-w-sm">
                A IA está corrigindo a concordância e preservando termos de bandas, artistas e músicas.
              </p>
            </div>
          )}

          {/* Batch Result View */}
          {batchResult && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 flex items-center gap-3">
                <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" />
                <div className="text-xs space-y-0.5">
                  <h4 className="font-bold text-white text-sm">
                    Revisão em Lote Concluída!
                  </h4>
                  <p className="text-emerald-300">
                    {batchResult.message}
                  </p>
                </div>
              </div>

              {/* Lista dos itens processados */}
              {comparisonItems.length > 0 && (
                <div className="space-y-2">
                  <span className="text-[11px] font-black uppercase tracking-wider text-brand-muted block">
                    Resumo das {comparisonItems.length} perguntas revisadas:
                  </span>
                  <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                    {comparisonItems.map((item, idx) => {
                      const isExpanded = expandedItemId === (item.id || idx);
                      return (
                        <div
                          key={`batch-item-${item.id || idx}`}
                          className="p-3 rounded-xl bg-brand-surface-dark/70 border border-brand-purple/30 text-xs space-y-2"
                        >
                          <div
                            onClick={() => setExpandedItemId(isExpanded ? null : (item.id || idx))}
                            className="flex items-center justify-between cursor-pointer gap-2"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="px-1.5 py-0.5 rounded bg-brand-purple/30 text-brand-light font-mono text-[10px]">
                                #{item.id || idx + 1}
                              </span>
                              <span className="font-bold text-white truncate max-w-xs sm:max-w-md">
                                {item.after.question}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold">
                                Revisada
                              </span>
                              {isExpanded ? (
                                <ChevronUp className="w-4 h-4 text-brand-muted" />
                              ) : (
                                <ChevronDown className="w-4 h-4 text-brand-muted" />
                              )}
                            </div>
                          </div>

                          {isExpanded && (
                            <div className="pt-2 border-t border-brand-purple/20 space-y-2 text-[11px]">
                              {item.after.explanation && (
                                <p className="text-brand-yellow font-medium">
                                  💡 {item.after.explanation}
                                </p>
                              )}
                              <div className="grid grid-cols-2 gap-2 text-[11px]">
                                {item.after.options.map((opt, optIdx) => {
                                  const isCorrect = optIdx === item.after.correct_option_index;
                                  return (
                                    <div
                                      key={optIdx}
                                      className={`p-1.5 rounded-lg border truncate ${
                                        isCorrect
                                          ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300 font-bold'
                                          : 'bg-brand-surface-light border-brand-purple/20 text-brand-muted'
                                      }`}
                                    >
                                      {['A', 'B', 'C', 'D'][optIdx]}: {opt}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 sm:p-5 border-t border-brand-purple/30 bg-brand-surface-dark/80 flex items-center justify-between">
          <span className="text-xs text-brand-muted">
            Preserva nomes de bandas e cultura pop.
          </span>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isLoading}
              className="px-4 py-2 rounded-xl text-xs font-bold text-brand-muted hover:text-white hover:bg-brand-surface-light transition-all cursor-pointer"
            >
              {batchResult ? 'Concluir' : 'Cancelar'}
            </button>

            {!batchResult && (
              <button
                type="button"
                onClick={handleStartBatchReview}
                disabled={isLoading || (mode === 'selected' && selectedIds.length === 0)}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-brand-yellow to-brand-orange hover:from-yellow-400 hover:to-orange-500 text-brand-bg-deep font-black text-xs shadow-lg shadow-brand-yellow/30 flex items-center gap-2 transition-transform active:scale-95 cursor-pointer disabled:opacity-50"
              >
                {isLoading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Processando...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Iniciar Revisão com IA</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
