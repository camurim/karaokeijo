import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  HelpCircle,
  Plus,
  Trash2,
  Edit2,
  Search,
  Download,
  CheckCircle2,
  AlertCircle,
  X,
  Check,
  ChevronLeft,
  ChevronRight,
  Filter,
  RefreshCw,
  Languages,
  Globe,
  Loader2,
  Sparkles,
} from 'lucide-react';
import type {
  QuizQuestionItem,
  QuizQuestionFormData,
  ExternalQuizFetchResponse,
  QuizCategoryItem,
  QuizStoredCategoryItem,
  QuizTranslateResponse,
  QuizComparisonItem,
  QuizQuestionOutput,
} from '../../types';
import { QuizAIDiffModal } from './QuizAIDiffModal';
import { QuizAIBatchModal } from './QuizAIBatchModal';

export const OPENTDB_CATEGORIES: QuizCategoryItem[] = [
  { id: 'any', name_pt: 'Qualquer Categoria (Aleatório)', name_en: 'Any Category' },
  { id: '9', name_pt: 'Conhecimentos Gerais', name_en: 'General Knowledge' },
  { id: '10', name_pt: 'Livros & Literatura', name_en: 'Entertainment: Books' },
  { id: '11', name_pt: 'Cinema & Filmes', name_en: 'Entertainment: Film' },
  { id: '12', name_pt: 'Música (Padrão)', name_en: 'Entertainment: Music' },
  { id: '13', name_pt: 'Musicais & Teatro', name_en: 'Entertainment: Musicals & Theatres' },
  { id: '14', name_pt: 'Televisão & Séries', name_en: 'Entertainment: Television' },
  { id: '15', name_pt: 'Videogames & Jogos', name_en: 'Entertainment: Video Games' },
  { id: '16', name_pt: 'Jogos de Tabuleiro', name_en: 'Entertainment: Board Games' },
  { id: '17', name_pt: 'Ciência & Natureza', name_en: 'Science & Nature' },
  { id: '18', name_pt: 'Computação & Tecnologia', name_en: 'Science: Computers' },
  { id: '19', name_pt: 'Matemática', name_en: 'Science: Mathematics' },
  { id: '20', name_pt: 'Mitologia', name_en: 'Mythology' },
  { id: '21', name_pt: 'Esportes', name_en: 'Sports' },
  { id: '22', name_pt: 'Geografia', name_en: 'Geography' },
  { id: '23', name_pt: 'História', name_en: 'History' },
  { id: '24', name_pt: 'Política', name_en: 'Politics' },
  { id: '25', name_pt: 'Arte & Cultura', name_en: 'Art' },
  { id: '26', name_pt: 'Celebridades', name_en: 'Celebrities' },
  { id: '27', name_pt: 'Animais & Fauna', name_en: 'Animals' },
  { id: '28', name_pt: 'Veículos & Automóveis', name_en: 'Vehicles' },
  { id: '29', name_pt: 'Quadrinhos & HQs', name_en: 'Entertainment: Comics' },
  { id: '30', name_pt: 'Gadgets & Dispositivos', name_en: 'Science: Gadgets' },
  { id: '31', name_pt: 'Animes & Mangás', name_en: 'Entertainment: Japanese Anime & Manga' },
  { id: '32', name_pt: 'Desenhos Animados', name_en: 'Entertainment: Cartoon & Animations' },
];

export const LANGUAGE_OPTIONS = [
  { code: 'pt', label: 'Português (Brasil)', flag: '🇧🇷' },
  { code: 'es', label: 'Espanhol', flag: '🇪🇸' },
  { code: 'en', label: 'Inglês', flag: '🇺🇸' },
  { code: 'fr', label: 'Francês', flag: '🇫🇷' },
  { code: 'it', label: 'Italiano', flag: '🇮🇹' },
  { code: 'de', label: 'Alemão', flag: '🇩🇪' },
];

export const MUSIC_GENRES = [
  'Rock Nacional',
  'MPB Clássica',
  'Pop Internacional',
  'Sertanejo & Raízes',
  'Samba & Pagode',
  'Axé & Carnaval',
  'Anos 80 & 90',
  'Hip-Hop & R&B',
  'Música Regional',
  'Soul / Pop',
  'Bossa Nova',
  'Pagode',
  'Rock Clássico',
  'Música Brasileira',
  'Música Internacional',
];

export const CATEGORY_SUGGESTIONS = MUSIC_GENRES;

export const QuizManagerSection: React.FC = () => {
  const [questions, setQuestions] = useState<QuizQuestionItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [notification, setNotification] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedDifficulty, setSelectedDifficulty] = useState('');
  const [selectedOrigin, setSelectedOrigin] = useState<
    'all' | 'manual' | 'external' | 'ai_reviewed' | 'unreviewed'
  >('all');

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Modal: Create / Edit Question
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingQuestionId, setEditingQuestionId] = useState<number | null>(null);
  const [formData, setFormData] = useState<QuizQuestionFormData>({
    question: '',
    options: ['', '', '', ''],
    correct_option_index: 0,
    difficulty: 'medium',
    category: 'Geral',
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmittingForm, setIsSubmittingForm] = useState(false);

  // Modal: AI Single Question Review (Diff Modal)
  const [isAIDiffModalOpen, setIsAIDiffModalOpen] = useState(false);
  const [isAILoading, setIsAILoading] = useState(false);
  const [aiComparisonItem, setAiComparisonItem] = useState<QuizComparisonItem | null>(null);
  const [aiErrorMessage, setAiErrorMessage] = useState<string | null>(null);
  const [aiMissingApiKey, setAiMissingApiKey] = useState(false);
  const [currentAIQuestion, setCurrentAIQuestion] = useState<QuizQuestionItem | null>(null);

  // Modal: AI Batch Clean / Review
  const [isAIBatchModalOpen, setIsAIBatchModalOpen] = useState(false);

  // Modal: Batch Import (External API)
  const [isBatchModalOpen, setIsBatchModalOpen] = useState(false);
  const [batchAmount, setBatchAmount] = useState(10);
  const [batchCategory, setBatchCategory] = useState('12');
  const [batchDifficulty, setBatchDifficulty] = useState('');
  const [batchTranslate, setBatchTranslate] = useState(true);
  const [batchTargetLang, setBatchTargetLang] = useState('pt');
  const [isBatchLoading, setIsBatchLoading] = useState(false);
  const [batchResult, setBatchResult] = useState<ExternalQuizFetchResponse | null>(null);
  const [categories, setCategories] = useState<QuizCategoryItem[]>(OPENTDB_CATEGORIES);
  const [storedCategories, setStoredCategories] = useState<QuizStoredCategoryItem[]>([]);

  // Modal: Translate Existing Questions
  const [isTranslateModalOpen, setIsTranslateModalOpen] = useState(false);
  const [translateTargetLang, setTranslateTargetLang] = useState('pt');
  const [translateScope, setTranslateScope] = useState<'all' | 'api_only' | 'selected'>('all');
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<number[]>([]);
  const [isTranslating, setIsTranslating] = useState(false);
  const [translateResult, setTranslateResult] = useState<QuizTranslateResponse | null>(null);

  // Modal: Delete confirmation
  const [deletingQuestion, setDeletingQuestion] = useState<QuizQuestionItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Fetch Questions from SQLite
  const fetchQuestions = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.append('q', searchQuery.trim());
      if (selectedCategory.trim()) params.append('category', selectedCategory.trim());
      if (selectedDifficulty) params.append('difficulty', selectedDifficulty);
      if (selectedOrigin === 'manual') params.append('is_manual', 'true');
      if (selectedOrigin === 'external' || selectedOrigin === 'unreviewed') {
        params.append('is_manual', 'false');
      }

      params.append('skip', '0');
      params.append('limit', '200');

      const res = await fetch(`/api/admin/quiz?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setQuestions(data);
        setCurrentPage(1);
      } else {
        throw new Error('Falha ao carregar banco de perguntas.');
      }
    } catch (err: any) {
      console.error('Erro ao listar perguntas de quiz:', err);
      setNotification({
        type: 'error',
        message: err.message || 'Erro ao consultar perguntas de quiz.',
      });
    } finally {
      setIsLoading(false);
    }
  }, [searchQuery, selectedCategory, selectedDifficulty, selectedOrigin]);

  useEffect(() => {
    fetchQuestions();
  }, [fetchQuestions]);

  // Open Create Modal
  const handleOpenCreateModal = () => {
    setEditingQuestionId(null);
    setFormData({
      question: '',
      options: ['', '', '', ''],
      correct_option_index: 0,
      difficulty: 'medium',
      category: 'Geral',
    });
    setFormError(null);
    setIsFormModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEditModal = (q: QuizQuestionItem) => {
    setEditingQuestionId(q.id);
    setFormData({
      question: q.question,
      options: [...q.options] as [string, string, string, string],
      correct_option_index: q.correct_option_index,
      difficulty: q.difficulty || 'medium',
      category: q.category || 'Geral',
    });
    setFormError(null);
    setIsFormModalOpen(true);
  };

  // Save (Create or Update)
  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    // Validation
    if (!formData.question.trim() || formData.question.trim().length < 3) {
      setFormError('O enunciado da pergunta deve ter pelo menos 3 caracteres.');
      return;
    }

    for (let i = 0; i < 4; i++) {
      if (!formData.options[i] || !formData.options[i].trim()) {
        setFormError(`A alternativa ${i + 1} não pode ficar em branco.`);
        return;
      }
    }

    setIsSubmittingForm(true);

    try {
      const payload = {
        question: formData.question.trim(),
        options: formData.options.map((opt) => opt.trim()),
        correct_option_index: Number(formData.correct_option_index),
        difficulty: formData.difficulty,
        category: formData.category.trim() || 'Geral',
      };

      const url = editingQuestionId
        ? `/api/admin/quiz/${editingQuestionId}`
        : '/api/admin/quiz';

      const method = editingQuestionId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.detail || 'Erro ao salvar pergunta de quiz.');
      }

      setNotification({
        type: 'success',
        message: editingQuestionId
          ? 'Pergunta de quiz atualizada com sucesso!'
          : 'Nova pergunta manual criada com sucesso!',
      });

      setIsFormModalOpen(false);
      fetchQuestions();
      fetchStoredCategories();
    } catch (err: any) {
      console.error('Erro ao salvar pergunta:', err);
      setFormError(err.message || 'Erro inesperado ao salvar.');
    } finally {
      setIsSubmittingForm(false);
    }
  };

  // Delete Question
  const handleConfirmDelete = async () => {
    if (!deletingQuestion) return;
    setIsDeleting(true);

    try {
      const res = await fetch(`/api/admin/quiz/${deletingQuestion.id}`, {
        method: 'DELETE',
      });

      if (!res.ok) {
        throw new Error('Falha ao excluir pergunta.');
      }

      setNotification({
        type: 'success',
        message: `Pergunta #${deletingQuestion.id} excluída com sucesso.`,
      });

      setDeletingQuestion(null);
      fetchQuestions();
      fetchStoredCategories();
    } catch (err: any) {
      console.error('Erro ao deletar pergunta:', err);
      setNotification({
        type: 'error',
        message: err.message || 'Erro ao excluir pergunta.',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  // Fetch Categories from Backend API (OpenTDB catalog and currently stored categories)
  const fetchStoredCategories = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/quiz/stored-categories');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setStoredCategories(data);
        }
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    fetch('/api/admin/quiz/categories')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setCategories(data);
        }
      })
      .catch(() => {});

    fetchStoredCategories();
  }, [fetchStoredCategories]);

  const allCategorySuggestions = useMemo(() => {
    const set = new Set<string>();
    storedCategories.forEach((sc) => set.add(sc.category));
    categories.filter((c) => c.id !== 'any').forEach((c) => set.add(c.name_pt));
    MUSIC_GENRES.forEach((g) => set.add(g));
    return Array.from(set);
  }, [storedCategories, categories]);

  // Batch Import Trigger
  const handleTriggerBatchImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsBatchLoading(true);
    setBatchResult(null);

    try {
      const payload = {
        amount: Math.min(50, Math.max(1, Number(batchAmount) || 10)),
        category: batchCategory || null,
        difficulty: batchDifficulty || null,
        translate: batchTranslate,
        target_lang: batchTargetLang,
      };

      const res = await fetch('/api/admin/quiz/fetch-external', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || 'Falha ao importar perguntas externas.');
      }

      const data: ExternalQuizFetchResponse = await res.json();
      setBatchResult(data);

      const translatedNotice = batchTranslate
        ? ` (traduzidas para ${batchTargetLang.toUpperCase()} via Google Translator)`
        : '';
      setNotification({
        type: 'success',
        message: `Carga concluída! ${data.imported_count} perguntas salvas no SQLite via ${
          data.source === 'open_trivia_db' ? 'Open Trivia DB' : 'Acervo Curado Local'
        }${translatedNotice}.`,
      });

      fetchQuestions();
      fetchStoredCategories();
    } catch (err: any) {
      console.error('Erro ao importar em lote:', err);
      setNotification({
        type: 'error',
        message: err.message || 'Erro ao realizar carga em lote de perguntas.',
      });
    } finally {
      setIsBatchLoading(false);
    }
  };

  // Translate Stored Questions Trigger
  const handleTranslateStoredQuestions = async (e?: React.FormEvent, specificId?: number) => {
    if (e) e.preventDefault();
    setIsTranslating(true);
    setTranslateResult(null);

    try {
      let idsToTranslate: number[] | undefined;
      if (specificId) {
        idsToTranslate = [specificId];
      } else if (translateScope === 'selected') {
        idsToTranslate = selectedQuestionIds;
      } else if (translateScope === 'api_only') {
        idsToTranslate = questions.filter((q) => !q.is_manual).map((q) => q.id);
      }

      const res = await fetch('/api/admin/quiz/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_lang: translateTargetLang,
          source_lang: 'auto',
          question_ids: idsToTranslate && idsToTranslate.length > 0 ? idsToTranslate : undefined,
          batch_size: 5,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || 'Falha ao traduzir perguntas.');
      }

      const data: QuizTranslateResponse = await res.json();
      setTranslateResult(data);
      setNotification({
        type: 'success',
        message: `Tradução concluída! ${data.translated_count} perguntas traduzidas para ${data.target_lang.toUpperCase()} via Google Translator.`,
      });

      fetchQuestions();
      fetchStoredCategories();
    } catch (err: any) {
      console.error('Erro ao traduzir perguntas:', err);
      setNotification({
        type: 'error',
        message: err.message || 'Erro ao traduzir perguntas.',
      });
    } finally {
      setIsTranslating(false);
    }
  };

  const handleToggleSelectQuestion = (id: number) => {
    setSelectedQuestionIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectAllVisible = () => {
    const visibleIds = paginatedQuestions.map((q) => q.id);
    const allSelected = visibleIds.every((id) => selectedQuestionIds.includes(id));
    if (allSelected) {
      setSelectedQuestionIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedQuestionIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  // AI Handlers
  const handleRequestAICorrection = async (q: QuizQuestionItem) => {
    setCurrentAIQuestion(q);
    setIsAIDiffModalOpen(true);
    setIsAILoading(true);
    setAiErrorMessage(null);
    setAiMissingApiKey(false);
    setAiComparisonItem(null);

    try {
      const payload = {
        single_question: {
          id: q.id,
          question: q.question,
          options: q.options,
          correct_option_index: q.correct_option_index,
          category: q.category,
          difficulty: q.difficulty,
        },
        auto_apply: false,
      };

      const res = await fetch('/api/admin/quiz/ai-correct', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        const detail = data.detail || 'Falha ao solicitar revisão por IA.';
        if (
          res.status === 400 &&
          (detail.includes('AI_API_KEY') || detail.toLowerCase().includes('chave'))
        ) {
          setAiMissingApiKey(true);
          setNotification({
            type: 'error',
            message:
              'Configure a variável AI_API_KEY no arquivo .env do backend para habilitar a correção inteligente.',
          });
        }
        throw new Error(detail);
      }

      if (data.items && data.items.length > 0) {
        setAiComparisonItem(data.items[0]);
      } else {
        throw new Error('Nenhuma sugestão retornada pelo modelo de IA.');
      }
    } catch (err: any) {
      console.error('Erro na revisão por IA:', err);
      setAiErrorMessage(err.message || 'Erro inesperado.');
    } finally {
      setIsAILoading(false);
    }
  };

  const handleAcceptAndSaveAI = async (item: QuizComparisonItem) => {
    const targetId = item.id || currentAIQuestion?.id;
    if (!targetId) return;

    try {
      const res = await fetch(`/api/admin/quiz/${targetId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: item.after.question,
          options: item.after.options,
          correct_option_index: item.after.correct_option_index,
          category: item.after.category || item.before.category,
          difficulty: item.before.difficulty,
          ai_reviewed: true,
        }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.detail || 'Falha ao salvar a sugestão da IA.');
      }

      setNotification({
        type: 'success',
        message: `Pergunta #${targetId} atualizada com sucesso com a revisão inteligente da IA!`,
      });

      setIsAIDiffModalOpen(false);
      fetchQuestions();
      fetchStoredCategories();
    } catch (err: any) {
      console.error('Erro ao salvar sugestão da IA:', err);
      setNotification({
        type: 'error',
        message: err.message || 'Erro ao persistir a sugestão da IA.',
      });
    }
  };

  const handleEditManualFromAI = (suggested: QuizQuestionOutput, originalId?: number) => {
    setIsAIDiffModalOpen(false);
    const targetId = originalId || currentAIQuestion?.id || null;
    setEditingQuestionId(targetId);
    setFormData({
      question: suggested.question,
      options: [...suggested.options] as [string, string, string, string],
      correct_option_index: suggested.correct_option_index,
      difficulty: currentAIQuestion?.difficulty || 'medium',
      category: suggested.category || currentAIQuestion?.category || 'Geral',
    });
    setFormError(null);
    setIsFormModalOpen(true);
    setNotification({
      type: 'success',
      message: 'Sugestão da IA carregada no formulário para ajustes manuais.',
    });
  };

  // Filtered Questions & Unreviewed Count
  const filteredQuestions = useMemo(() => {
    return questions.filter((q) => {
      if (selectedOrigin === 'ai_reviewed') return !!q.ai_reviewed;
      if (selectedOrigin === 'unreviewed') return !q.is_manual && !q.ai_reviewed;
      if (selectedOrigin === 'manual') return q.is_manual;
      if (selectedOrigin === 'external') return !q.is_manual;
      return true;
    });
  }, [questions, selectedOrigin]);

  const unreviewedCount = useMemo(
    () => questions.filter((q) => !q.is_manual && !q.ai_reviewed).length,
    [questions]
  );

  // Pagination calculation
  const totalItems = filteredQuestions.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const startIndex = (currentPage - 1) * pageSize;
  const paginatedQuestions = filteredQuestions.slice(startIndex, startIndex + pageSize);

  const getDifficultyBadge = (difficulty: string) => {
    switch (difficulty?.toLowerCase()) {
      case 'easy':
      case 'fácil':
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
            Fácil
          </span>
        );
      case 'hard':
      case 'difícil':
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-rose-500/20 text-rose-400 border border-rose-500/30">
            Difícil
          </span>
        );
      case 'medium':
      case 'médio':
      default:
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/30">
            Médio
          </span>
        );
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Top Header & Action Buttons */}
      <div className="p-6 sm:p-7 rounded-3xl bg-brand-surface border border-brand-purple/40 shadow-2xl relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-brand-yellow">
                Gestão do Quiz
              </span>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-brand-surface-light text-brand-muted border border-brand-purple/30 font-bold">
                {totalItems} perguntas cadastradas
              </span>
            </div>
            <h2 className="text-2xl font-black text-white mt-1 flex items-center gap-2.5">
              <HelpCircle className="w-6 h-6 text-brand-yellow" />
              <span>Banco de Perguntas de Quiz Musical</span>
            </h2>
            <p className="text-xs text-brand-muted mt-1 max-w-2xl">
              Crie perguntas manuais com 4 alternativas ou dispare cargas automáticas da Open Trivia DB para o banco SQLite local com latência zero durante as rodadas do campeonato.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => {
                setBatchResult(null);
                setIsBatchModalOpen(true);
              }}
              className="px-4 py-2.5 rounded-2xl bg-brand-surface-light border border-brand-yellow/50 hover:border-brand-yellow text-brand-yellow hover:text-white font-bold text-xs flex items-center gap-2 transition-all cursor-pointer shadow-md"
            >
              <Download className="w-4 h-4" />
              <span>Carga em Lote (API)</span>
            </button>

            <button
              onClick={() => {
                setTranslateResult(null);
                setIsTranslateModalOpen(true);
              }}
              className="px-4 py-2.5 rounded-2xl bg-brand-surface-light border border-brand-purple/40 hover:border-brand-yellow/60 text-brand-light hover:text-brand-yellow font-bold text-xs flex items-center gap-2 transition-all cursor-pointer shadow-md"
              title="Traduzir perguntas já cadastradas no banco de dados via Google Translate"
            >
              <Languages className="w-4 h-4 text-brand-orange" />
              <span>Traduzir Perguntas</span>
              {selectedQuestionIds.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-brand-yellow text-brand-bg-deep text-[10px] font-black">
                  {selectedQuestionIds.length}
                </span>
              )}
            </button>

            {/* Botão Superior em Lote: Revisar com IA */}
            <button
              onClick={() => setIsAIBatchModalOpen(true)}
              className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-brand-purple to-brand-orange hover:from-brand-purple-dark hover:to-brand-orange-deep text-white font-black text-xs flex items-center gap-2 transition-all cursor-pointer shadow-lg shadow-brand-purple/30 active:scale-95"
              title="Revisar perguntas em lote utilizando Inteligência Artificial"
            >
              <Sparkles className="w-4 h-4 text-brand-yellow animate-pulse" />
              <span>Revisar com IA</span>
              {unreviewedCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-brand-yellow text-brand-bg-deep text-[10px] font-black">
                  {unreviewedCount}
                </span>
              )}
            </button>

            <button
              onClick={handleOpenCreateModal}
              className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-brand-yellow to-brand-orange hover:from-yellow-400 hover:to-orange-500 text-brand-bg-deep font-black text-xs shadow-lg shadow-brand-yellow/30 flex items-center gap-2 transition-transform active:scale-95 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Nova Pergunta Manual</span>
            </button>
          </div>
        </div>

        {/* Global Notification */}
        {notification && (
          <div
            className={`mt-4 p-4 rounded-2xl flex items-center gap-3 text-xs font-bold border transition-all ${
              notification.type === 'success'
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
            }`}
          >
            {notification.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
            )}
            <span className="flex-1">{notification.message}</span>
            <button
              onClick={() => setNotification(null)}
              className="text-white/60 hover:text-white cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}
      </div>

      {/* 2. Filters & Search Bar */}
      <div className="p-5 rounded-3xl bg-brand-surface border border-brand-purple/30 shadow-xl flex flex-col gap-4">
        <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-brand-muted">
          <Filter className="w-3.5 h-3.5 text-brand-yellow" />
          <span>Filtros de Pesquisa</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Search Query */}
          <div className="relative">
            <Search className="w-4 h-4 text-brand-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Buscar no enunciado..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-brand-surface-light border border-brand-purple/40 rounded-2xl pl-10 pr-4 py-2.5 text-xs text-white placeholder:text-brand-muted focus:outline-none focus:border-brand-yellow transition-all"
            />
          </div>

          {/* Category Filter */}
          <div className="min-w-[200px]">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full bg-brand-surface-light border border-brand-purple/40 rounded-2xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-brand-yellow transition-all cursor-pointer"
            >
              <option value="">Todas as Categorias</option>

              {storedCategories.length > 0 && (
                <optgroup label="📂 Categorias no Banco de Dados">
                  {storedCategories.map((item) => (
                    <option key={`stored-${item.category}`} value={item.category}>
                      {item.category} ({item.count})
                    </option>
                  ))}
                </optgroup>
              )}

              <optgroup label="🌐 Temas Gerais (Open Trivia DB)">
                {categories
                  .filter((cat) => cat.id !== 'any')
                  .map((cat) => (
                    <option key={`opentdb-${cat.id}`} value={cat.name_pt}>
                      {cat.name_pt}
                    </option>
                  ))}
              </optgroup>

              <optgroup label="🎵 Gêneros Musicais & Karaokê">
                {MUSIC_GENRES.map((genre) => (
                  <option key={`music-${genre}`} value={genre}>
                    {genre}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          {/* Difficulty Filter */}
          <div>
            <select
              value={selectedDifficulty}
              onChange={(e) => setSelectedDifficulty(e.target.value)}
              className="w-full bg-brand-surface-light border border-brand-purple/40 rounded-2xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-brand-yellow transition-all"
            >
              <option value="">Todas as Dificuldades</option>
              <option value="easy">Fácil</option>
              <option value="medium">Médio</option>
              <option value="hard">Difícil</option>
            </select>
          </div>

          {/* Origin & Status Filter */}
          <div>
            <select
              value={selectedOrigin}
              onChange={(e) =>
                setSelectedOrigin(e.target.value as any)
              }
              className="w-full bg-brand-surface-light border border-brand-purple/40 rounded-2xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-brand-yellow transition-all cursor-pointer"
            >
              <option value="all">Todas as Origens & Status</option>
              <option value="unreviewed">⚡ Pendentes de Revisão por IA ({unreviewedCount})</option>
              <option value="ai_reviewed">✨ Revisadas por IA</option>
              <option value="manual">✍️ Criadas Manualmente</option>
              <option value="external">🌐 Importadas (API/Curadas)</option>
            </select>
          </div>
        </div>

        {/* Clear Filters & Refresh */}
        <div className="flex items-center justify-between pt-2 border-t border-brand-purple/20">
          <span className="text-xs text-brand-muted">
            Mostrando <strong>{totalItems}</strong> perguntas encontradas
          </span>

          <div className="flex items-center gap-2">
            {(searchQuery || selectedCategory || selectedDifficulty || selectedOrigin !== 'all') && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('');
                  setSelectedDifficulty('');
                  setSelectedOrigin('all');
                }}
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-brand-muted hover:text-white transition-colors cursor-pointer"
              >
                Limpar Filtros
              </button>
            )}

            <button
              onClick={() => fetchQuestions()}
              disabled={isLoading}
              className="px-3 py-1.5 rounded-xl bg-brand-surface-light border border-brand-purple/30 text-brand-yellow hover:text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Atualizar</span>
            </button>
          </div>
        </div>
      </div>

      {/* 3. Perguntas Table & Pagination */}
      <div className="p-6 rounded-3xl bg-brand-surface border border-brand-purple/30 shadow-xl flex flex-col gap-4">
        {/* Selection Action Bar */}
        {selectedQuestionIds.length > 0 && (
          <div className="p-3 px-4 rounded-2xl bg-brand-surface-light border border-brand-yellow/40 flex flex-wrap items-center justify-between gap-2 text-xs text-white animate-in fade-in">
            <span className="font-bold text-brand-yellow flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-brand-orange" />
              <span>{selectedQuestionIds.length} pergunta(s) selecionada(s) na tabela</span>
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setIsAIBatchModalOpen(true)}
                className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-brand-purple to-brand-orange text-white font-black text-xs flex items-center gap-1.5 cursor-pointer shadow-md active:scale-95 transition-transform"
                title="Revisar perguntas selecionadas com IA"
              >
                <Sparkles className="w-3.5 h-3.5 text-brand-yellow animate-pulse" />
                <span>Revisar com IA ({selectedQuestionIds.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTranslateScope('selected');
                  setIsTranslateModalOpen(true);
                }}
                className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-brand-yellow to-brand-orange text-brand-bg-deep font-black text-xs flex items-center gap-1.5 cursor-pointer shadow-md active:scale-95 transition-transform"
              >
                <Languages className="w-3.5 h-3.5" />
                <span>Traduzir Selecionadas</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedQuestionIds([])}
                className="px-2 py-1 text-xs text-brand-muted hover:text-white transition-colors cursor-pointer"
              >
                Desmarcar
              </button>
            </div>
          </div>
        )}

        {isLoading ? (
          <div className="py-16 text-center flex flex-col items-center justify-center gap-3">
            <RefreshCw className="w-8 h-8 text-brand-yellow animate-spin" />
            <span className="text-xs text-brand-muted font-bold">Carregando perguntas de quiz...</span>
          </div>
        ) : questions.length === 0 ? (
          <div className="py-16 text-center flex flex-col items-center justify-center gap-3">
            <HelpCircle className="w-12 h-12 text-brand-purple/60" />
            <h4 className="text-base font-black text-white">Nenhuma pergunta encontrada</h4>
            <p className="text-xs text-brand-muted max-w-sm">
              Não encontramos perguntas para os filtros selecionados. Crie uma nova pergunta manual ou realize uma carga em lote da Open Trivia DB.
            </p>
            <div className="flex items-center gap-3 mt-2">
              <button
                onClick={handleOpenCreateModal}
                className="px-4 py-2 rounded-xl bg-brand-surface-light border border-brand-yellow/40 text-brand-yellow text-xs font-bold hover:text-white transition-colors cursor-pointer"
              >
                Nova Pergunta Manual
              </button>
              <button
                onClick={() => setIsBatchModalOpen(true)}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-brand-yellow to-brand-orange text-brand-bg-deep text-xs font-black shadow-md cursor-pointer"
              >
                Carga em Lote da API
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-brand-purple/30 text-brand-muted text-xs">
                  <th className="py-3 px-3 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={
                        paginatedQuestions.length > 0 &&
                        paginatedQuestions.every((q) => selectedQuestionIds.includes(q.id))
                      }
                      onChange={handleSelectAllVisible}
                      className="w-4 h-4 rounded text-brand-yellow focus:ring-0 cursor-pointer accent-brand-yellow"
                      title="Selecionar todas visíveis"
                    />
                  </th>
                  <th className="py-3 px-3">#ID</th>
                  <th className="py-3 px-4 min-w-[220px]">Enunciado</th>
                  <th className="py-3 px-4 min-w-[260px]">Alternativas (Correta destacada)</th>
                  <th className="py-3 px-3">Categoria</th>
                  <th className="py-3 px-3 text-center">Dificuldade</th>
                  <th className="py-3 px-3 text-center">Status / Origem</th>
                  <th className="py-3 px-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-purple/20">
                {paginatedQuestions.map((q) => (
                  <tr key={q.id} className="hover:bg-brand-surface-light/40 transition-colors">
                    <td className="py-3.5 px-3 text-center">
                      <input
                        type="checkbox"
                        checked={selectedQuestionIds.includes(q.id)}
                        onChange={() => handleToggleSelectQuestion(q.id)}
                        className="w-4 h-4 rounded text-brand-yellow focus:ring-0 cursor-pointer accent-brand-yellow"
                      />
                    </td>
                    <td className="py-3.5 px-3 font-mono font-bold text-brand-muted">
                      #{q.id}
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="font-bold text-white text-xs leading-relaxed max-w-md">
                        {q.question}
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                        {q.options.map((opt, idx) => {
                          const isCorrect = idx === q.correct_option_index;
                          return (
                            <div
                              key={idx}
                              className={`px-2.5 py-1 rounded-lg flex items-center gap-1.5 border truncate ${
                                isCorrect
                                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 font-bold'
                                  : 'bg-brand-surface-light text-brand-muted border-brand-purple/20'
                              }`}
                              title={opt}
                            >
                              <span className="w-4 h-4 rounded-full bg-black/30 flex items-center justify-center text-[9px] font-black shrink-0">
                                {['A', 'B', 'C', 'D'][idx]}
                              </span>
                              <span className="truncate">{opt}</span>
                              {isCorrect && (
                                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 ml-auto" />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </td>

                    <td className="py-3.5 px-3">
                      <span className="px-2.5 py-1 rounded-xl text-[11px] font-bold bg-brand-surface-light border border-brand-purple/30 text-brand-yellow whitespace-nowrap">
                        {q.category || 'Geral'}
                      </span>
                    </td>

                    <td className="py-3.5 px-3 text-center">
                      {getDifficultyBadge(q.difficulty)}
                    </td>

                    <td className="py-3.5 px-3 text-center">
                      {q.ai_reviewed ? (
                        <span className="px-2.5 py-1 rounded-xl text-[10px] font-black bg-gradient-to-r from-brand-yellow/20 to-brand-orange/20 text-brand-yellow border border-brand-yellow/40 inline-flex items-center gap-1 shadow-sm whitespace-nowrap">
                          <Sparkles className="w-3 h-3 text-brand-orange animate-pulse" />
                          <span>Revisada por IA</span>
                        </span>
                      ) : q.is_manual ? (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30 whitespace-nowrap">
                          Manual
                        </span>
                      ) : (
                        <span
                          className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 whitespace-nowrap"
                          title="Importada da API externa / pendente de revisão por IA"
                        >
                          Importada (Crua)
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 px-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {/* Botão de Ação Rápida por Linha: IA (Sparkles) */}
                        <button
                          onClick={() => handleRequestAICorrection(q)}
                          title="Revisão Inteligente com IA (Prévia e Correção de Termos Musicais)"
                          className="p-1.5 rounded-xl bg-brand-surface-light hover:bg-brand-yellow/20 text-brand-yellow hover:text-white border border-brand-yellow/40 transition-all cursor-pointer shadow-sm active:scale-95 group"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-brand-yellow group-hover:scale-110 transition-transform" />
                        </button>
                        <button
                          onClick={() => handleTranslateStoredQuestions(undefined, q.id)}
                          disabled={isTranslating}
                          title="Traduzir esta pergunta para Português"
                          className="p-1.5 rounded-xl bg-brand-surface-light hover:bg-brand-yellow/20 text-brand-muted hover:text-brand-yellow border border-brand-purple/30 transition-colors cursor-pointer disabled:opacity-40"
                        >
                          <Languages className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleOpenEditModal(q)}
                          title="Editar Pergunta"
                          className="p-1.5 rounded-xl bg-brand-surface-light hover:bg-brand-purple/40 text-brand-muted hover:text-white border border-brand-purple/30 transition-colors cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setDeletingQuestion(q)}
                          title="Excluir Pergunta"
                          className="p-1.5 rounded-xl bg-brand-surface-light hover:bg-rose-500/20 text-brand-muted hover:text-rose-400 border border-brand-purple/30 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Controls */}
        {totalItems > 0 && (
          <div className="pt-4 border-t border-brand-purple/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-xs text-brand-muted">
              <span>Linhas por página:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="bg-brand-surface-light border border-brand-purple/30 rounded-lg px-2 py-1 text-white text-xs focus:outline-none"
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
              </select>
              <span>
                Mostrando {startIndex + 1} a {Math.min(startIndex + pageSize, totalItems)} de {totalItems}
              </span>
            </div>

            <div className="flex items-center gap-1.5 self-center sm:self-auto">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="p-2 rounded-xl bg-brand-surface-light border border-brand-purple/30 text-brand-muted hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <span className="px-3 py-1 text-xs font-bold text-white">
                Página {currentPage} de {totalPages}
              </span>

              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="p-2 rounded-xl bg-brand-surface-light border border-brand-purple/30 text-brand-muted hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ============================================================== */}
      {/* 4. Modal: Criar / Editar Pergunta Manual */}
      {/* ============================================================== */}
      {isFormModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="bg-brand-bg-deep border border-brand-purple/40 rounded-3xl p-6 sm:p-8 max-w-2xl w-full shadow-2xl overflow-y-auto max-h-[90vh] flex flex-col gap-5">
            <div className="flex items-center justify-between pb-4 border-b border-brand-purple/30">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-brand-yellow to-brand-orange flex items-center justify-center text-brand-bg-deep font-black shadow-md">
                  <HelpCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-white">
                    {editingQuestionId ? `Editar Pergunta #${editingQuestionId}` : 'Nova Pergunta Manual'}
                  </h3>
                  <p className="text-xs text-brand-muted">
                    Preencha o enunciado e as 4 opções, marcando a alternativa correta.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsFormModalOpen(false)}
                className="p-2 rounded-xl text-brand-muted hover:text-white hover:bg-brand-surface transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSaveQuestion} className="flex flex-col gap-4">
              {/* Enunciado */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-black text-white uppercase tracking-wider">
                  Enunciado da Pergunta *
                </label>
                <textarea
                  required
                  rows={3}
                  value={formData.question}
                  onChange={(e) => setFormData({ ...formData, question: e.target.value })}
                  placeholder="Ex: Qual cantor brasileiro é conhecido como o 'Rei do Baião'?"
                  className="w-full bg-brand-surface-light border border-brand-purple/40 rounded-2xl px-4 py-3 text-sm text-white placeholder:text-brand-muted focus:outline-none focus:border-brand-yellow transition-all"
                />
              </div>

              {/* Categorias & Dificuldade */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-black text-white uppercase tracking-wider">
                    Categoria *
                  </label>
                  <input
                    type="text"
                    list="category-suggestions"
                    required
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    placeholder="Ex: MPB Clássica"
                    className="w-full bg-brand-surface-light border border-brand-purple/40 rounded-2xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-brand-yellow transition-all"
                  />
                  <datalist id="category-suggestions">
                    {allCategorySuggestions.map((cat) => (
                      <option key={cat} value={cat} />
                    ))}
                  </datalist>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-black text-white uppercase tracking-wider">
                    Dificuldade *
                  </label>
                  <select
                    value={formData.difficulty}
                    onChange={(e) => setFormData({ ...formData, difficulty: e.target.value })}
                    className="w-full bg-brand-surface-light border border-brand-purple/40 rounded-2xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-brand-yellow transition-all"
                  >
                    <option value="easy">Fácil</option>
                    <option value="medium">Médio</option>
                    <option value="hard">Difícil</option>
                  </select>
                </div>
              </div>

              {/* 4 Alternativas */}
              <div className="flex flex-col gap-2 pt-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-black text-white uppercase tracking-wider">
                    4 Alternativas (Marque a Correta) *
                  </label>
                  <span className="text-[11px] text-brand-yellow font-bold">
                    Alternativa {['A', 'B', 'C', 'D'][formData.correct_option_index]} selecionada como correta
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2.5">
                  {formData.options.map((opt, idx) => {
                    const isSelectedAsCorrect = formData.correct_option_index === idx;
                    return (
                      <div
                        key={idx}
                        className={`flex items-center gap-3 p-2.5 rounded-2xl border transition-all ${
                          isSelectedAsCorrect
                            ? 'bg-emerald-500/10 border-emerald-500/50'
                            : 'bg-brand-surface-light border-brand-purple/30'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setFormData({ ...formData, correct_option_index: idx })}
                          className={`w-9 h-9 rounded-xl flex items-center justify-center font-black text-xs shrink-0 cursor-pointer transition-all ${
                            isSelectedAsCorrect
                              ? 'bg-emerald-400 text-brand-bg-deep shadow-md'
                              : 'bg-brand-surface border border-brand-purple/40 text-brand-muted hover:text-white'
                          }`}
                          title="Marcar esta alternativa como correta"
                        >
                          {isSelectedAsCorrect ? <Check className="w-4 h-4 stroke-[3]" /> : ['A', 'B', 'C', 'D'][idx]}
                        </button>

                        <input
                          type="text"
                          required
                          value={opt}
                          onChange={(e) => {
                            const newOpts = [...formData.options] as [string, string, string, string];
                            newOpts[idx] = e.target.value;
                            setFormData({ ...formData, options: newOpts });
                          }}
                          placeholder={`Texto da alternativa ${['A', 'B', 'C', 'D'][idx]}...`}
                          className="flex-1 bg-transparent border-0 px-2 text-xs text-white placeholder:text-brand-muted focus:outline-none"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Submit Buttons */}
              <div className="pt-4 border-t border-brand-purple/30 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsFormModalOpen(false)}
                  className="px-5 py-2.5 rounded-2xl bg-brand-surface-light border border-brand-purple/30 text-brand-muted hover:text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingForm}
                  className="px-6 py-2.5 rounded-2xl bg-gradient-to-r from-brand-yellow to-brand-orange hover:from-yellow-400 hover:to-orange-500 text-brand-bg-deep font-black text-xs shadow-lg shadow-brand-yellow/30 flex items-center gap-2 transition-transform active:scale-95 cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingForm && <RefreshCw className="w-4 h-4 animate-spin" />}
                  <span>{editingQuestionId ? 'Salvar Alterações' : 'Criar Pergunta'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 5. Modal: Carga em Lote (Importar da API Pública) */}
      {/* ============================================================== */}
      {isBatchModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="bg-brand-bg-deep border border-brand-purple/40 rounded-3xl p-6 sm:p-8 max-w-xl w-full shadow-2xl flex flex-col gap-5">
            <div className="flex items-center justify-between pb-4 border-b border-brand-purple/30">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-brand-yellow to-brand-orange flex items-center justify-center text-brand-bg-deep font-black shadow-md">
                  <Download className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-white">Carga em Lote de Perguntas</h3>
                  <p className="text-xs text-brand-muted">
                    Consome a Open Trivia DB e salva no SQLite local com latência zero.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsBatchModalOpen(false)}
                className="p-2 rounded-xl text-brand-muted hover:text-white hover:bg-brand-surface transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Batch Results Banner */}
            {batchResult && (
              <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 flex flex-col gap-1 text-xs">
                <div className="flex items-center gap-2 font-black text-sm">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Sucesso! {batchResult.imported_count} perguntas importadas</span>
                </div>
                <p className="text-emerald-300/80 mt-1">
                  Fonte utilizada:{' '}
                  <strong>
                    {batchResult.source === 'open_trivia_db' ? 'Open Trivia DB' : 'Fallback Curado'}
                  </strong>
                </p>
                <p className="text-emerald-300/80">{batchResult.message}</p>
              </div>
            )}

            <form onSubmit={handleTriggerBatchImport} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-black text-white uppercase tracking-wider">
                  Quantidade de Perguntas a Importar
                </label>
                <div className="flex items-center gap-2">
                  {[5, 10, 20, 30, 50].map((qty) => (
                    <button
                      key={qty}
                      type="button"
                      onClick={() => setBatchAmount(qty)}
                      className={`flex-1 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                        batchAmount === qty
                          ? 'bg-brand-yellow text-brand-bg-deep shadow-md'
                          : 'bg-brand-surface-light border border-brand-purple/30 text-brand-muted hover:text-white'
                      }`}
                    >
                      {qty}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] text-brand-muted mt-0.5">
                  Máximo de 50 perguntas por requisição.
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-black text-white uppercase tracking-wider flex items-center justify-between">
                    <span>Categoria Temática (OpenTDB)</span>
                    <span className="text-[10px] text-brand-yellow font-normal">Selecione na lista</span>
                  </label>
                  <select
                    value={batchCategory}
                    onChange={(e) => setBatchCategory(e.target.value)}
                    className="w-full bg-brand-surface-light border border-brand-purple/40 rounded-2xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-brand-yellow transition-all cursor-pointer"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name_pt} ({cat.name_en})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-black text-white uppercase tracking-wider">
                    Dificuldade
                  </label>
                  <select
                    value={batchDifficulty}
                    onChange={(e) => setBatchDifficulty(e.target.value)}
                    className="w-full bg-brand-surface-light border border-brand-purple/40 rounded-2xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-brand-yellow transition-all cursor-pointer"
                  >
                    <option value="">Todas (Mista)</option>
                    <option value="easy">Fácil</option>
                    <option value="medium">Médio</option>
                    <option value="hard">Difícil</option>
                  </select>
                </div>
              </div>

              {/* Translation Controls in Batch Modal */}
              <div className="p-4 rounded-2xl bg-brand-surface-light/40 border border-brand-yellow/30 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={batchTranslate}
                      onChange={(e) => setBatchTranslate(e.target.checked)}
                      className="w-4 h-4 rounded text-brand-yellow focus:ring-0 focus:outline-none cursor-pointer accent-brand-yellow"
                    />
                    <span className="text-xs font-black text-white flex items-center gap-1.5">
                      <Languages className="w-4 h-4 text-brand-yellow" />
                      <span>Traduzir automaticamente (Google Translator)</span>
                    </span>
                  </label>

                  {batchTranslate && (
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-brand-muted">Para:</span>
                      <select
                        value={batchTargetLang}
                        onChange={(e) => setBatchTargetLang(e.target.value)}
                        className="bg-brand-surface border border-brand-purple/40 rounded-xl px-2.5 py-1 text-xs text-brand-yellow font-bold focus:outline-none cursor-pointer"
                      >
                        {LANGUAGE_OPTIONS.map((lang) => (
                          <option key={lang.code} value={lang.code}>
                            {lang.flag} {lang.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <p className="text-[11px] text-brand-muted leading-relaxed">
                  As perguntas são importadas em lotes pequenos com pausas assíncronas para evitar bloqueios ou sobrecarga de requisições no serviço de tradução.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="pt-4 border-t border-brand-purple/30 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsBatchModalOpen(false)}
                  className="px-5 py-2.5 rounded-2xl bg-brand-surface-light border border-brand-purple/30 text-brand-muted hover:text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  Fechar
                </button>
                <button
                  type="submit"
                  disabled={isBatchLoading}
                  className="px-6 py-2.5 rounded-2xl bg-gradient-to-r from-brand-yellow to-brand-orange hover:from-yellow-400 hover:to-orange-500 text-brand-bg-deep font-black text-xs shadow-lg shadow-brand-yellow/30 flex items-center gap-2 transition-transform active:scale-95 cursor-pointer disabled:opacity-50"
                >
                  {isBatchLoading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Importando & Salvando...</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      <span>Iniciar Carga em Lote</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 6. Modal: Traduzir Perguntas Existentes no Banco */}
      {/* ============================================================== */}
      {isTranslateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="bg-brand-bg-deep border border-brand-purple/40 rounded-3xl p-6 sm:p-8 max-w-xl w-full shadow-2xl flex flex-col gap-5 text-white">
            <div className="flex items-center justify-between pb-4 border-b border-brand-purple/30">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-brand-yellow to-brand-orange flex items-center justify-center text-brand-bg-deep font-black shadow-md">
                  <Languages className="w-5 h-5 stroke-[2.5]" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-white">Traduzir Perguntas do Banco</h3>
                  <p className="text-xs text-brand-muted">
                    Traduza perguntas e alternativas já cadastradas usando Google Translator em lotes controlados.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsTranslateModalOpen(false)}
                disabled={isTranslating}
                className="p-2 rounded-xl text-brand-muted hover:text-white hover:bg-brand-surface transition-colors cursor-pointer disabled:opacity-40"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Translation Result Banner */}
            {translateResult && (
              <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 flex flex-col gap-1 text-xs animate-in zoom-in-95">
                <div className="flex items-center gap-2 font-black text-sm">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Tradução Concluída!</span>
                </div>
                <p className="text-emerald-300/90 mt-1">{translateResult.message}</p>
              </div>
            )}

            <form onSubmit={handleTranslateStoredQuestions} className="flex flex-col gap-4">
              {/* Language Selection */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-1.5">
                  <Globe className="w-4 h-4 text-brand-yellow" />
                  <span>Idioma de Destino</span>
                </label>
                <select
                  value={translateTargetLang}
                  onChange={(e) => setTranslateTargetLang(e.target.value)}
                  disabled={isTranslating}
                  className="w-full bg-brand-surface-light border border-brand-purple/40 rounded-2xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-brand-yellow transition-all cursor-pointer font-bold disabled:opacity-50"
                >
                  {LANGUAGE_OPTIONS.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.flag} {lang.label} ({lang.code.toUpperCase()})
                    </option>
                  ))}
                </select>
              </div>

              {/* Scope Selection */}
              <div className="flex flex-col gap-2">
                <label className="text-xs font-black text-white uppercase tracking-wider">
                  Escopo da Tradução
                </label>

                <div className="grid grid-cols-1 gap-2">
                  <label
                    className={`p-3 rounded-2xl border flex items-center gap-3 cursor-pointer transition-all ${
                      translateScope === 'all'
                        ? 'bg-brand-yellow/15 border-brand-yellow text-white'
                        : 'bg-brand-surface-light border-brand-purple/30 text-brand-muted hover:text-white'
                    }`}
                  >
                    <input
                      type="radio"
                      name="translateScope"
                      value="all"
                      checked={translateScope === 'all'}
                      onChange={() => setTranslateScope('all')}
                      disabled={isTranslating}
                      className="accent-brand-yellow"
                    />
                    <div className="flex-1 text-xs">
                      <span className="font-bold block">Todas as Perguntas do Banco</span>
                      <span className="text-[11px] opacity-80">
                        Processa todas as {totalItems} perguntas cadastradas
                      </span>
                    </div>
                  </label>

                  <label
                    className={`p-3 rounded-2xl border flex items-center gap-3 cursor-pointer transition-all ${
                      translateScope === 'api_only'
                        ? 'bg-brand-yellow/15 border-brand-yellow text-white'
                        : 'bg-brand-surface-light border-brand-purple/30 text-brand-muted hover:text-white'
                    }`}
                  >
                    <input
                      type="radio"
                      name="translateScope"
                      value="api_only"
                      checked={translateScope === 'api_only'}
                      onChange={() => setTranslateScope('api_only')}
                      disabled={isTranslating}
                      className="accent-brand-yellow"
                    />
                    <div className="flex-1 text-xs">
                      <span className="font-bold block">Apenas Perguntas Importadas da API</span>
                      <span className="text-[11px] opacity-80">
                        {questions.filter((q) => !q.is_manual).length} perguntas originadas da OpenTDB
                      </span>
                    </div>
                  </label>

                  {selectedQuestionIds.length > 0 && (
                    <label
                      className={`p-3 rounded-2xl border flex items-center gap-3 cursor-pointer transition-all ${
                        translateScope === 'selected'
                          ? 'bg-brand-yellow/15 border-brand-yellow text-white'
                          : 'bg-brand-surface-light border-brand-purple/30 text-brand-muted hover:text-white'
                      }`}
                    >
                      <input
                        type="radio"
                        name="translateScope"
                        value="selected"
                        checked={translateScope === 'selected'}
                        onChange={() => setTranslateScope('selected')}
                        disabled={isTranslating}
                        className="accent-brand-yellow"
                      />
                      <div className="flex-1 text-xs">
                        <span className="font-bold block">Apenas Perguntas Selecionadas</span>
                        <span className="text-[11px] opacity-80">
                          {selectedQuestionIds.length} pergunta(s) marcada(s) na tabela
                        </span>
                      </div>
                    </label>
                  )}
                </div>
              </div>

              {/* Progress Indicator */}
              {isTranslating && (
                <div className="p-4 rounded-2xl bg-brand-surface border border-brand-yellow/40 flex items-center gap-3 text-xs text-brand-yellow animate-in fade-in">
                  <Loader2 className="w-5 h-5 animate-spin text-brand-orange shrink-0" />
                  <div className="flex flex-col gap-0.5">
                    <span className="font-bold">Traduzindo em lotes controlados...</span>
                    <span className="text-[11px] text-brand-muted">
                      Aplicando pausas assíncronas entre lotes para respeitar a política de requisições.
                    </span>
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="pt-4 border-t border-brand-purple/30 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsTranslateModalOpen(false)}
                  disabled={isTranslating}
                  className="px-5 py-2.5 rounded-2xl bg-brand-surface-light border border-brand-purple/30 text-brand-muted hover:text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-40"
                >
                  Fechar
                </button>
                <button
                  type="submit"
                  disabled={isTranslating || totalItems === 0}
                  className="px-6 py-2.5 rounded-2xl bg-gradient-to-r from-brand-yellow to-brand-orange hover:from-yellow-400 hover:to-orange-500 text-brand-bg-deep font-black text-xs shadow-lg shadow-brand-yellow/30 flex items-center gap-2 transition-transform active:scale-95 cursor-pointer disabled:opacity-50"
                >
                  {isTranslating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Traduzindo Perguntas...</span>
                    </>
                  ) : (
                    <>
                      <Languages className="w-4 h-4 stroke-[2.5]" />
                      <span>Iniciar Tradução</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 7. Modal: Confirmação de Exclusão */}
      {/* ============================================================== */}
      {deletingQuestion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="bg-brand-bg-deep border border-brand-purple/40 rounded-3xl p-6 max-w-md w-full shadow-2xl flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-500/20 text-rose-400 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-black text-white">Excluir Pergunta</h3>
                <p className="text-xs text-brand-muted">
                  Tem certeza que deseja excluir esta pergunta do quiz?
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-brand-surface-light border border-brand-purple/20 text-xs text-white">
              <span className="font-mono text-brand-yellow font-bold">
                #{deletingQuestion.id}:
              </span>{' '}
              {deletingQuestion.question}
            </div>

            <div className="pt-2 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeletingQuestion(null)}
                className="px-4 py-2 rounded-xl bg-brand-surface-light border border-brand-purple/30 text-brand-muted hover:text-white text-xs font-bold transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs shadow-lg shadow-rose-600/30 flex items-center gap-1.5 transition-transform active:scale-95 cursor-pointer disabled:opacity-50"
              >
                {isDeleting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirmar Exclusão</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 8. Modal: Comparativo de Revisão por IA (Diff Modal) */}
      {/* ============================================================== */}
      <QuizAIDiffModal
        isOpen={isAIDiffModalOpen}
        isLoading={isAILoading}
        comparisonItem={aiComparisonItem}
        errorMessage={aiErrorMessage}
        isMissingApiKey={aiMissingApiKey}
        onClose={() => setIsAIDiffModalOpen(false)}
        onAccept={handleAcceptAndSaveAI}
        onEditManual={handleEditManualFromAI}
        onRetry={currentAIQuestion ? () => handleRequestAICorrection(currentAIQuestion) : undefined}
      />

      {/* ============================================================== */}
      {/* 9. Modal: Revisão e Limpeza em Lote por IA */}
      {/* ============================================================== */}
      <QuizAIBatchModal
        isOpen={isAIBatchModalOpen}
        selectedIds={selectedQuestionIds}
        unreviewedCount={unreviewedCount}
        onClose={() => setIsAIBatchModalOpen(false)}
        onSuccess={(msg) => {
          setNotification({ type: 'success', message: msg });
          setSelectedQuestionIds([]);
          fetchQuestions();
          fetchStoredCategories();
        }}
      />
    </div>
  );
};
