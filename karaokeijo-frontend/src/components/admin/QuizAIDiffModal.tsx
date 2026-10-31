import React, { useState } from 'react';
import {
  Sparkles,
  Check,
  Edit3,
  X,
  AlertCircle,
  KeyRound,
  RefreshCw,
  ArrowRight,
  Info,
  CheckCircle2,
  Copy,
  CheckCheck,
} from 'lucide-react';
import type { QuizComparisonItem, QuizQuestionOutput } from '../../types';

interface QuizAIDiffModalProps {
  isOpen: boolean;
  isLoading: boolean;
  comparisonItem: QuizComparisonItem | null;
  errorMessage: string | null;
  isMissingApiKey?: boolean;
  onClose: () => void;
  onAccept: (item: QuizComparisonItem) => Promise<void>;
  onEditManual: (suggested: QuizQuestionOutput, originalId?: number) => void;
  onRetry?: () => void;
}

export const QuizAIDiffModal: React.FC<QuizAIDiffModalProps> = ({
  isOpen,
  isLoading,
  comparisonItem,
  errorMessage,
  isMissingApiKey,
  onClose,
  onAccept,
  onEditManual,
  onRetry,
}) => {
  const [isSaving, setIsSaving] = useState(false);
  const [copiedKeyText, setCopiedKeyText] = useState(false);

  if (!isOpen) return null;

  const handleAcceptAndSave = async () => {
    if (!comparisonItem) return;
    setIsSaving(true);
    try {
      await onAccept(comparisonItem);
    } finally {
      setIsSaving(false);
    }
  };

  const handleCopyEnvExample = () => {
    navigator.clipboard.writeText('AI_API_KEY=sua_chave_gemini_ou_openai_aqui\nAI_MODEL_NAME=gemini-3.5-flash');
    setCopiedKeyText(true);
    setTimeout(() => setCopiedKeyText(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl max-h-[92vh] flex flex-col rounded-3xl bg-brand-surface border border-brand-yellow/30 shadow-2xl shadow-brand-purple/40 overflow-hidden text-white">
        {/* Header */}
        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-brand-purple/30 bg-brand-surface-dark/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-brand-yellow to-brand-orange flex items-center justify-center text-brand-bg-deep shadow-lg shadow-brand-yellow/30">
              <Sparkles className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-brand-yellow">
                  Karaokeijo AI Assistant
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-brand-purple/20 border border-brand-purple/40 text-brand-light font-bold">
                  Revisão Cultural & Musical
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-black text-white">
                Comparativo de Tradução & Correção Inteligente
              </h3>
            </div>
          </div>

          <button
            onClick={onClose}
            disabled={isSaving}
            className="p-2 rounded-xl text-brand-muted hover:text-white hover:bg-brand-surface-light border border-transparent hover:border-brand-purple/30 transition-all cursor-pointer disabled:opacity-50"
            title="Fechar modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* 1. Loading State */}
          {isLoading && (
            <div className="py-16 flex flex-col items-center justify-center gap-4 text-center">
              <div className="relative">
                <div className="w-16 h-16 rounded-full border-4 border-brand-purple/30 border-t-brand-yellow animate-spin" />
                <Sparkles className="w-7 h-7 text-brand-yellow absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 animate-pulse" />
              </div>
              <div className="space-y-1 max-w-md">
                <h4 className="text-base font-black text-white">
                  Consultando Inteligência Artificial...
                </h4>
                <p className="text-xs text-brand-muted leading-relaxed">
                  Preservando nomes próprios de bandas, artistas, títulos de músicas e adaptando a gramática para um Português do Brasil natural.
                </p>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-brand-yellow/80 bg-brand-surface-light px-3 py-1.5 rounded-full border border-brand-purple/30">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Modelo LLM em execução</span>
              </div>
            </div>
          )}

          {/* 2. Error / Missing Key State */}
          {!isLoading && (errorMessage || isMissingApiKey) && (
            <div className="p-5 rounded-2xl bg-rose-500/10 border border-rose-500/40 text-rose-200 space-y-4">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-xl bg-rose-500/20 text-rose-400 shrink-0">
                  {isMissingApiKey ? <KeyRound className="w-6 h-6" /> : <AlertCircle className="w-6 h-6" />}
                </div>
                <div className="space-y-1 flex-1">
                  <h4 className="text-sm font-black text-white">
                    {isMissingApiKey
                      ? 'Chave de API de IA Não Configurada'
                      : 'Falha ao Processar Revisão por IA'}
                  </h4>
                  <p className="text-xs text-rose-300 leading-relaxed">
                    {isMissingApiKey
                      ? 'Configure a variável AI_API_KEY no arquivo .env do backend para habilitar a correção inteligente de perguntas com Google Gemini ou OpenAI.'
                      : errorMessage}
                  </p>
                </div>
              </div>

              {/* Box explicativo para o usuário com exemplo de .env */}
              {isMissingApiKey && (
                <div className="p-3.5 rounded-xl bg-black/40 border border-brand-purple/40 space-y-2 text-xs font-mono">
                  <div className="flex items-center justify-between text-[11px] text-brand-muted font-sans font-bold">
                    <span>Adicione ao arquivo <code>karaokeijo-api/.env</code>:</span>
                    <button
                      type="button"
                      onClick={handleCopyEnvExample}
                      className="flex items-center gap-1 text-brand-yellow hover:text-white transition-colors cursor-pointer"
                    >
                      {copiedKeyText ? (
                        <>
                          <CheckCheck className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-emerald-400">Copiado!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copiar</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="text-brand-yellow overflow-x-auto p-2 bg-brand-surface-dark/70 rounded-lg select-all">
                    AI_API_KEY=sua_chave_gemini_ou_openai_aqui&#10;AI_MODEL_NAME=gemini-3.5-flash
                  </pre>
                  <p className="text-[11px] text-brand-muted font-sans">
                    Você pode gerar uma chave gratuita no <strong>Google AI Studio</strong> (Gemini) ou na <strong>OpenAI</strong>.
                  </p>
                </div>
              )}

              {onRetry && (
                <div className="pt-2 flex justify-end">
                  <button
                    onClick={onRetry}
                    className="px-4 py-2 rounded-xl bg-brand-surface-light border border-brand-purple/40 hover:border-brand-yellow text-xs font-bold text-white flex items-center gap-1.5 transition-all cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-brand-yellow" />
                    <span>Tentar Novamente</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 3. Comparison Diff View */}
          {!isLoading && comparisonItem && (
            <div className="space-y-4">
              {/* Resumo da Revisão / Justificativa Cultural */}
              {comparisonItem.after.explanation && (
                <div className="p-3.5 rounded-2xl bg-brand-surface-light border border-brand-yellow/30 flex items-start gap-3">
                  <div className="p-1.5 rounded-xl bg-brand-yellow/20 text-brand-yellow shrink-0 mt-0.5">
                    <Info className="w-4 h-4" />
                  </div>
                  <div className="text-xs space-y-0.5">
                    <span className="font-bold text-brand-yellow uppercase tracking-wider text-[10px] block">
                      Parecer Linguístico & Musical da IA
                    </span>
                    <p className="text-brand-light leading-relaxed">
                      {comparisonItem.after.explanation}
                    </p>
                  </div>
                </div>
              )}

              {/* Grade Lado a Lado: Antes vs Depois */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Coluna Esquerda: ANTES (Original / Tradução Automática) */}
                <div className="flex flex-col rounded-2xl bg-brand-surface-dark/70 border border-brand-purple/30 p-4 space-y-3.5">
                  <div className="flex items-center justify-between border-b border-brand-purple/20 pb-2.5">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-rose-500/20 text-rose-300 border border-rose-500/30">
                        Original / Atual
                      </span>
                      {comparisonItem.id && (
                        <span className="text-xs font-mono text-brand-muted">
                          #{comparisonItem.id}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-brand-muted font-bold">
                      {comparisonItem.before.category || 'Geral'}
                    </span>
                  </div>

                  {/* Enunciado Anterior */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-brand-muted">
                      Enunciado Atual:
                    </span>
                    <div className="p-3 rounded-xl bg-brand-surface/60 border border-brand-purple/20 text-xs text-brand-muted leading-relaxed font-medium min-h-[64px]">
                      {comparisonItem.before.question}
                    </div>
                  </div>

                  {/* Alternativas Anteriores */}
                  <div className="space-y-1.5 flex-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-brand-muted">
                      Alternativas Originais:
                    </span>
                    <div className="space-y-1.5 text-xs">
                      {comparisonItem.before.options.map((opt, idx) => {
                        const isCorrect = idx === comparisonItem.before.correct_option_index;
                        return (
                          <div
                            key={`before-${idx}`}
                            className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                              isCorrect
                                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300 font-bold'
                                : 'bg-brand-surface/40 border-brand-purple/20 text-brand-muted'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="w-5 h-5 rounded-lg bg-black/40 flex items-center justify-center text-[10px] font-black shrink-0">
                                {['A', 'B', 'C', 'D'][idx]}
                              </span>
                              <span className="truncate" title={opt}>
                                {opt}
                              </span>
                            </div>
                            {isCorrect && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-black shrink-0">
                                Gabarito
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Coluna Direita: DEPOIS (Sugestão Aprimorada pela IA) */}
                <div className="flex flex-col rounded-2xl bg-brand-surface-light/50 border-2 border-brand-yellow/50 p-4 space-y-3.5 shadow-lg shadow-brand-yellow/10 relative overflow-hidden">
                  <div className="flex items-center justify-between border-b border-brand-yellow/30 pb-2.5">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-gradient-to-r from-brand-yellow to-brand-orange text-brand-bg-deep flex items-center gap-1 shadow-sm">
                        <Sparkles className="w-3 h-3" />
                        <span>Sugestão da IA</span>
                      </span>
                    </div>
                    <span className="text-[11px] text-brand-yellow font-bold">
                      {comparisonItem.after.category || comparisonItem.before.category || 'Geral'}
                    </span>
                  </div>

                  {/* Enunciado Revisado */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-brand-yellow flex items-center gap-1">
                      <span>Enunciado Revisado (PT-BR Natural):</span>
                    </span>
                    <div className="p-3 rounded-xl bg-brand-surface border border-brand-yellow/40 text-xs text-white leading-relaxed font-bold min-h-[64px] shadow-inner">
                      {comparisonItem.after.question}
                    </div>
                  </div>

                  {/* Alternativas Revisadas */}
                  <div className="space-y-1.5 flex-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-brand-yellow">
                      Alternativas com Termos Preservados:
                    </span>
                    <div className="space-y-1.5 text-xs">
                      {comparisonItem.after.options.map((opt, idx) => {
                        const isCorrect = idx === comparisonItem.after.correct_option_index;
                        const wasChanged = opt !== comparisonItem.before.options[idx];
                        return (
                          <div
                            key={`after-${idx}`}
                            className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 transition-all ${
                              isCorrect
                                ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200 font-black shadow-sm'
                                : 'bg-brand-surface border-brand-purple/30 text-white'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="w-5 h-5 rounded-lg bg-black/40 flex items-center justify-center text-[10px] font-black shrink-0 text-brand-yellow">
                                {['A', 'B', 'C', 'D'][idx]}
                              </span>
                              <span className="truncate font-semibold" title={opt}>
                                {opt}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {wasChanged && (
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-brand-purple/30 text-brand-light font-bold border border-brand-purple/40">
                                  Ajustado
                                </span>
                              )}
                              {isCorrect && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/30 text-emerald-200 font-black flex items-center gap-1">
                                  <Check className="w-3 h-3 text-emerald-300" />
                                  <span>Correta</span>
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer Actions */}
        <div className="p-4 sm:p-5 border-t border-brand-purple/30 bg-brand-surface-dark/80 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-xs text-brand-muted flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-brand-yellow" />
            <span>Nomes de bandas, álbuns e músicas permanecem intactos.</span>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 w-full sm:w-auto">
            {/* Descartar */}
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving || isLoading}
              className="px-4 py-2 rounded-xl text-xs font-bold text-brand-muted hover:text-white hover:bg-brand-surface-light border border-brand-purple/30 transition-all cursor-pointer disabled:opacity-50"
            >
              Descartar Sugestão
            </button>

            {/* Editar Manualmente */}
            {!isLoading && comparisonItem && (
              <button
                type="button"
                onClick={() => onEditManual(comparisonItem.after, comparisonItem.id || comparisonItem.before.id)}
                disabled={isSaving}
                className="px-4 py-2 rounded-xl bg-brand-surface-light border border-brand-purple/40 hover:border-brand-yellow text-xs font-bold text-white flex items-center gap-1.5 transition-all cursor-pointer shadow-md disabled:opacity-50"
                title="Transferir texto sugerido para o formulário de edição manual"
              >
                <Edit3 className="w-3.5 h-3.5 text-brand-yellow" />
                <span>Editar Manualmente</span>
              </button>
            )}

            {/* Aceitar e Salvar */}
            {!isLoading && comparisonItem && (
              <button
                type="button"
                onClick={handleAcceptAndSave}
                disabled={isSaving}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-brand-yellow to-brand-orange hover:from-yellow-400 hover:to-orange-500 text-brand-bg-deep font-black text-xs shadow-lg shadow-brand-yellow/30 flex items-center gap-2 transition-transform active:scale-95 cursor-pointer disabled:opacity-50"
              >
                {isSaving ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Salvando...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Aceitar e Salvar</span>
                    <ArrowRight className="w-3.5 h-3.5" />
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
