import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import {
  UploadCloud,
  Music,
  Video,
  FileText,
  X,
  Folder,
  FolderPlus,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Trash2,
  Sparkles,
  Check,
  Clock,
} from 'lucide-react';
import type { MediaType } from '../../types';

export interface MediaUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUploadSuccess?: (track: any) => void;
}

const ALLOWED_MEDIA_EXTENSIONS = ['.mp3', '.ogg', '.mp4'];
const ALLOWED_LYRICS_EXTENSIONS = ['.lrc', '.txt'];

export const MediaUploadModal: React.FC<MediaUploadModalProps> = ({
  isOpen,
  onClose,
  onUploadSuccess,
}) => {
  // Form fields
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [selectedFolder, setSelectedFolder] = useState('geral');
  const [customFolder, setCustomFolder] = useState('');
  const [folders, setFolders] = useState<string[]>(['geral', 'nacionais', 'internacionais', 'rock']);
  const [isLoadingFolders, setIsLoadingFolders] = useState(false);

  // Files state
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [lyricsFile, setLyricsFile] = useState<File | null>(null);
  const [mediaType, setMediaType] = useState<MediaType>('local_audio');
  const [duration, setDuration] = useState<number | null>(null);

  // Drag and drop states
  const [isMediaDragging, setIsMediaDragging] = useState(false);
  const [isLyricsDragging, setIsLyricsDragging] = useState(false);

  // Upload execution state
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [currentStepMessage, setCurrentStepMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successData, setSuccessData] = useState<any | null>(null);

  // Refs for hidden file inputs and abort controller
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const lyricsInputRef = useRef<HTMLInputElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const resetForm = React.useCallback(() => {
    setTitle('');
    setArtist('');
    setSelectedFolder('geral');
    setCustomFolder('');
    setMediaFile(null);
    setLyricsFile(null);
    setMediaType('local_audio');
    setDuration(null);
    setIsUploading(false);
    setUploadProgress(0);
    setCurrentStepMessage('');
    setErrorMessage(null);
    setSuccessData(null);
  }, []);

  // Fetch folders on modal open
  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    const fetchFolders = async () => {
      setIsLoadingFolders(true);
      try {
        const res = await fetch('/api/admin/media/folders');
        if (res.ok) {
          const data = await res.json();
          if (isMounted && data.folders && Array.isArray(data.folders)) {
            setFolders(data.folders);
            setSelectedFolder((prev) => (data.folders.includes(prev) ? prev : data.folders[0] || 'geral'));
          }
        }
      } catch (err) {
        console.error('Erro ao listar pastas do MinIO:', err);
      } finally {
        if (isMounted) setIsLoadingFolders(false);
      }
    };

    fetchFolders();
    return () => {
      isMounted = false;
    };
  }, [isOpen]);

  // Reset form when modal closes
  useEffect(() => {
    if (!isOpen) {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      resetForm();
    }
  }, [isOpen, resetForm]);

  // Helper to extract duration from media file in browser
  const extractMediaMetadata = (file: File) => {
    const isVideo = file.type.startsWith('video') || file.name.toLowerCase().endsWith('.mp4');
    setMediaType(isVideo ? 'local_video' : 'local_audio');

    try {
      const tempUrl = URL.createObjectURL(file);
      if (isVideo) {
        const videoEl = document.createElement('video');
        videoEl.preload = 'metadata';
        videoEl.onloadedmetadata = () => {
          if (videoEl.duration && !isNaN(videoEl.duration)) {
            setDuration(Math.round(videoEl.duration));
          }
          URL.revokeObjectURL(tempUrl);
        };
        videoEl.onerror = () => URL.revokeObjectURL(tempUrl);
        videoEl.src = tempUrl;
      } else {
        const audioEl = new Audio();
        audioEl.preload = 'metadata';
        audioEl.onloadedmetadata = () => {
          if (audioEl.duration && !isNaN(audioEl.duration)) {
            setDuration(Math.round(audioEl.duration));
          }
          URL.revokeObjectURL(tempUrl);
        };
        audioEl.onerror = () => URL.revokeObjectURL(tempUrl);
        audioEl.src = tempUrl;
      }
    } catch {
      // Ignore duration extraction failure if browser doesn't support codec
    }

    // Auto-infer title and artist if fields are empty
    const fileNameWithoutExt = file.name.replace(/\.[^/.]+$/, '');
    if (!title && !artist) {
      if (fileNameWithoutExt.includes(' - ')) {
        const parts = fileNameWithoutExt.split(' - ');
        setArtist(parts[0].replace(/_/g, ' ').trim());
        setTitle(parts.slice(1).join(' - ').replace(/_/g, ' ').trim());
      } else {
        setTitle(fileNameWithoutExt.replace(/_/g, ' ').trim());
      }
    } else if (!title) {
      setTitle(fileNameWithoutExt.replace(/_/g, ' ').trim());
    }
  };

  const handleMediaFileSelect = (file: File) => {
    const ext = '.' + file.name.split('.').pop()?.toLowerCase();
    if (!ALLOWED_MEDIA_EXTENSIONS.includes(ext)) {
      setErrorMessage(
        `Extensão inválida para mídia principal (${ext}). Utilize apenas MP3, OGG ou MP4.`
      );
      return;
    }
    setErrorMessage(null);
    setMediaFile(file);
    extractMediaMetadata(file);
  };

  const handleLyricsFileSelect = (file: File) => {
    const ext = '.' + file.name.split('.').pop()?.toLowerCase();
    if (!ALLOWED_LYRICS_EXTENSIONS.includes(ext)) {
      setErrorMessage(
        `Extensão inválida para letra (${ext}). Utilize um arquivo .lrc sincronizado.`
      );
      return;
    }
    setErrorMessage(null);
    setLyricsFile(file);
  };

  // Drag and drop handlers for Media
  const handleMediaDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsMediaDragging(true);
  };

  const handleMediaDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsMediaDragging(false);
  };

  const handleMediaDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsMediaDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleMediaFileSelect(e.dataTransfer.files[0]);
    }
  };

  // Drag and drop handlers for Lyrics
  const handleLyricsDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsLyricsDragging(true);
  };

  const handleLyricsDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsLyricsDragging(false);
  };

  const handleLyricsDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsLyricsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleLyricsFileSelect(e.dataTransfer.files[0]);
    }
  };

  // Format file size
  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  // Helper to determine accurate MIME content-type
  const getMimeType = (file: File, fallbackType: string) => {
    if (file.type && file.type.trim() !== '') return file.type;
    const ext = '.' + file.name.split('.').pop()?.toLowerCase();
    switch (ext) {
      case '.mp3':
        return 'audio/mpeg';
      case '.ogg':
        return 'audio/ogg';
      case '.mp4':
        return 'video/mp4';
      case '.lrc':
      case '.txt':
        return 'text/plain';
      default:
        return fallbackType;
    }
  };

  // Normaliza a URL pré-assinada do MinIO para passar pelo proxy reverso do frontend.
  // Isso garante que o cabeçalho 'Host: minio:9000' assinado pelo AWS SigV4 seja entregue
  // intacto ao MinIO via Nginx/Vite, evitando o erro HTTP 403 (SignatureDoesNotMatch).
  const normalizeUploadUrl = (url: string) => {
    try {
      const parsed = new URL(url, window.location.href);
      return parsed.pathname + parsed.search;
    } catch {
      const marker = '/karaokeijo-media/';
      const index = url.indexOf(marker);
      if (index !== -1) {
        return url.substring(index);
      }
      return url;
    }
  };

  // Upload flow execution
  const handleStartUpload = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!mediaFile) {
      setErrorMessage('Selecione um arquivo de mídia principal (MP3, OGG ou MP4) para continuar.');
      return;
    }

    const folderToUse =
      selectedFolder === '__new__' ? customFolder.trim() || 'geral' : selectedFolder;

    setErrorMessage(null);
    setIsUploading(true);
    setUploadProgress(0);
    setCurrentStepMessage('Iniciando envio...');

    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    try {
      // ============================================================
      // Passo 1: Solicitar URL Pré-assinada para o Arquivo de Mídia
      // ============================================================
      setCurrentStepMessage('Passo 1/4: Solicitando autorização de upload no MinIO...');
      const mediaCategory = mediaType === 'local_video' ? 'video' : 'audio';
      const mediaContentType = getMimeType(
        mediaFile,
        mediaCategory === 'video' ? 'video/mp4' : 'audio/mpeg'
      );

      const requestPayload = {
        filename: mediaFile.name,
        content_type: mediaContentType,
        folder: folderToUse,
        file_category: mediaCategory,
      };

      const reqUploadRes = await axios.post('/api/admin/media/request-upload', requestPayload, {
        signal: abortController.signal,
      });

      const { upload_url: mediaUploadUrl, object_key: mediaObjectKey } = reqUploadRes.data;

      // ============================================================
      // Passo 2 & 3: Upload HTTP PUT direto para o MinIO com progresso
      // ============================================================
      setCurrentStepMessage(`Passo 2/4: Enviando arquivo de mídia para o MinIO (${mediaFile.name})...`);

      const normalizedMediaUrl = normalizeUploadUrl(mediaUploadUrl);

      const hasLyrics = Boolean(lyricsFile);
      const mediaProgressMax = hasLyrics ? 75 : 90;

      await axios.put(normalizedMediaUrl, mediaFile, {
        headers: {
          'Content-Type': mediaContentType,
        },
        signal: abortController.signal,
        onUploadProgress: (progressEvent) => {
          if (progressEvent.total) {
            const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
            const scaled = Math.round((percent / 100) * mediaProgressMax);
            setUploadProgress(scaled);
            setCurrentStepMessage(
              `Passo 2/4: Enviando mídia direta para o MinIO (${percent}% concluído)...`
            );
          }
        },
      });

      // ============================================================
      // Passo 4: Confirmar Upload da Mídia Principal no SQLite
      // ============================================================
      setUploadProgress(hasLyrics ? 78 : 95);
      setCurrentStepMessage('Passo 3/4: Catalogando faixa no banco de dados SQLite...');

      const confirmMediaPayload = {
        object_key: mediaObjectKey,
        title: title.trim() || undefined,
        artist: artist.trim() || undefined,
        media_type: mediaType,
        duration: duration || undefined,
        folder: folderToUse,
      };

      const confirmMediaRes = await axios.post(
        '/api/admin/media/confirm-upload',
        confirmMediaPayload,
        {
          signal: abortController.signal,
        }
      );

      const createdTrack = confirmMediaRes.data;

      // ============================================================
      // Se houver arquivo de letra sincronizada (.lrc) anexado:
      // ============================================================
      if (lyricsFile) {
        setCurrentStepMessage(`Passo 4/4: Enviando letra sincronizada (${lyricsFile.name})...`);
        setUploadProgress(82);

        const lyricsContentType = getMimeType(lyricsFile, 'text/plain');
        const lyricsReqRes = await axios.post(
          '/api/admin/media/request-upload',
          {
            filename: lyricsFile.name,
            content_type: lyricsContentType,
            folder: folderToUse,
            file_category: 'lyrics',
          },
          { signal: abortController.signal }
        );

        const { upload_url: lyricsUploadUrl, object_key: lyricsObjectKey } = lyricsReqRes.data;
        const normalizedLyricsUrl = normalizeUploadUrl(lyricsUploadUrl);

        await axios.put(normalizedLyricsUrl, lyricsFile, {
          headers: { 'Content-Type': lyricsContentType },
          signal: abortController.signal,
          onUploadProgress: (progressEvent) => {
            if (progressEvent.total) {
              const p = Math.round((progressEvent.loaded * 100) / progressEvent.total);
              setUploadProgress(82 + Math.round((p / 100) * 13));
            }
          },
        });

        // Confirma a letra associando ao track recém-criado
        setCurrentStepMessage('Vinculando letra sincronizada à música...');
        await axios.post(
          '/api/admin/media/confirm-upload',
          {
            object_key: lyricsObjectKey,
            title: title.trim() || undefined,
            artist: artist.trim() || undefined,
            track_id: createdTrack.id,
            folder: folderToUse,
          },
          { signal: abortController.signal }
        );
      }

      // Conclusão com sucesso
      setUploadProgress(100);
      setCurrentStepMessage('Música cadastrada e enviada com sucesso!');
      setSuccessData(createdTrack);

      // Notifica o componente pai para atualizar a tabela de músicas
      if (onUploadSuccess) {
        onUploadSuccess(createdTrack);
      }
    } catch (err: any) {
      if (axios.isCancel(err)) {
        setErrorMessage('Upload cancelado pelo usuário.');
      } else {
        console.error('Erro durante o fluxo de upload direto:', err);
        const serverError =
          err.response?.data?.detail ||
          err.response?.data?.message ||
          err.message ||
          'Falha de conexão com o storage MinIO ou API.';
        setErrorMessage(`Falha no upload: ${serverError}`);
      }
    } finally {
      setIsUploading(false);
      abortControllerRef.current = null;
    }
  };

  const handleCancelUpload = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    setIsUploading(false);
    setCurrentStepMessage('Upload cancelado.');
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-3xl bg-brand-surface border border-brand-yellow/40 p-6 sm:p-7 shadow-2xl flex flex-col gap-5 text-white">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-brand-purple/30">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-gradient-to-tr from-brand-yellow to-brand-orange text-brand-bg-deep shadow-md shadow-brand-yellow/20">
              <UploadCloud className="w-6 h-6 stroke-[2.5]" />
            </div>
            <div>
              <h2 className="text-xl font-black text-white tracking-wide flex items-center gap-2">
                <span>Upload Direto para o MinIO</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-brand-surface-light border border-brand-yellow/30 text-brand-yellow uppercase tracking-wider">
                  Storage
                </span>
              </h2>
              <p className="text-xs text-brand-muted">
                Envie arquivos de áudio, vídeo e letras diretamente sem acessar a console do MinIO.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            disabled={isUploading}
            className="p-2 rounded-xl bg-brand-surface-light hover:bg-brand-purple/40 text-brand-muted hover:text-white transition-colors cursor-pointer disabled:opacity-40"
            title="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Error Notification */}
        {errorMessage && (
          <div className="p-3.5 rounded-2xl bg-red-950/70 border border-red-500/50 text-red-200 text-xs font-semibold flex items-start gap-2.5 animate-in slide-in-from-top-1">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <div className="flex-1">{errorMessage}</div>
            <button
              onClick={() => setErrorMessage(null)}
              className="text-red-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Success Screen */}
        {successData ? (
          <div className="p-6 rounded-3xl bg-brand-bg-deep/80 border border-emerald-500/40 flex flex-col items-center text-center gap-4 animate-in zoom-in-95">
            <div className="p-4 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 shadow-lg shadow-emerald-500/10">
              <CheckCircle2 className="w-12 h-12" />
            </div>

            <div>
              <span className="text-xs font-black uppercase tracking-widest text-emerald-400">
                Upload Concluído com Sucesso!
              </span>
              <h3 className="text-2xl font-black text-white mt-1">{successData.title}</h3>
              <p className="text-sm font-semibold text-brand-muted">{successData.artist}</p>
            </div>

            <div className="w-full max-w-md p-3.5 rounded-2xl bg-brand-surface/70 border border-brand-purple/30 text-xs text-left flex flex-col gap-1.5 font-mono">
              <div className="flex justify-between text-brand-muted">
                <span>Caminho no MinIO:</span>
                <span className="text-white font-bold truncate max-w-[220px]">
                  {successData.media_path_or_url || successData.object_key}
                </span>
              </div>
              <div className="flex justify-between text-brand-muted">
                <span>Tipo:</span>
                <span className="text-brand-yellow font-bold uppercase">{successData.media_type}</span>
              </div>
              {lyricsFile && (
                <div className="flex justify-between text-emerald-300">
                  <span>Letra (.lrc):</span>
                  <span>Sincronizada vinculada</span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-3 w-full max-w-md mt-2">
              <button
                type="button"
                onClick={resetForm}
                className="flex-1 py-3 px-4 rounded-xl bg-brand-surface hover:bg-brand-surface-light border border-brand-purple/40 text-brand-muted hover:text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-brand-yellow" />
                <span>Enviar Outra Música</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-brand-yellow to-brand-orange hover:from-yellow-400 hover:to-orange-500 text-brand-bg-deep font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-brand-yellow/30 transition-transform active:scale-95 cursor-pointer"
              >
                <Check className="w-4 h-4 stroke-[3]" />
                <span>Concluir e Voltar</span>
              </button>
            </div>
          </div>
        ) : (
          /* Form Content */
          <form onSubmit={handleStartUpload} className="flex flex-col gap-4">
            {/* Title & Artist */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-brand-muted mb-1">
                  Título da Música <span className="text-brand-yellow">*</span>
                </label>
                <input
                  type="text"
                  placeholder="Ex: Cheia de Manias"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  disabled={isUploading}
                  className="w-full px-4 py-2.5 rounded-xl bg-brand-bg-deep border border-brand-purple/40 text-white placeholder-brand-muted/40 text-xs focus:outline-none focus:border-brand-yellow font-bold disabled:opacity-50"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-brand-muted mb-1">
                  Artista / Banda <span className="text-brand-yellow">*</span>
                </label>
                <input
                  type="text"
                  placeholder="Ex: Raça Negra"
                  value={artist}
                  onChange={(e) => setArtist(e.target.value)}
                  disabled={isUploading}
                  className="w-full px-4 py-2.5 rounded-xl bg-brand-bg-deep border border-brand-purple/40 text-white placeholder-brand-muted/40 text-xs focus:outline-none focus:border-brand-yellow font-bold disabled:opacity-50"
                />
              </div>
            </div>

            {/* Folder / Category Selection */}
            <div className="p-3.5 rounded-2xl bg-brand-bg-deep/70 border border-brand-purple/30 flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-brand-muted flex items-center gap-1.5">
                  <Folder className="w-3.5 h-3.5 text-brand-yellow" />
                  <span>Pasta / Categoria de Destino no MinIO</span>
                </label>
                {isLoadingFolders && (
                  <span className="text-[10px] text-brand-muted flex items-center gap-1">
                    <Loader2 className="w-3 h-3 animate-spin text-brand-yellow" />
                    Carregando pastas...
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <select
                    value={selectedFolder}
                    onChange={(e) => setSelectedFolder(e.target.value)}
                    disabled={isUploading}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-brand-surface border border-brand-purple/40 text-white text-xs focus:outline-none focus:border-brand-yellow cursor-pointer disabled:opacity-50"
                  >
                    {folders.map((f) => (
                      <option key={f} value={f}>
                        📁 tracks/{f}/
                      </option>
                    ))}
                    <option value="__new__" className="text-brand-yellow font-bold">
                      ➕ Nova Pasta...
                    </option>
                  </select>
                </div>

                {selectedFolder === '__new__' && (
                  <div className="relative animate-in fade-in">
                    <FolderPlus className="w-4 h-4 text-brand-orange absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Nome da nova pasta (ex: pagode, sertanejo)"
                      value={customFolder}
                      onChange={(e) => setCustomFolder(e.target.value)}
                      disabled={isUploading}
                      autoFocus
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-brand-surface border border-brand-orange/60 text-white placeholder-brand-muted/50 text-xs focus:outline-none focus:border-brand-yellow font-mono"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Drag & Drop Zone 1: Main Media File (MP3, OGG, MP4) */}
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-bold text-white flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Music className="w-4 h-4 text-brand-yellow" />
                  <span>Arquivo Principal de Mídia (Áudio ou Vídeo) *</span>
                </span>
                <span className="text-[11px] font-normal text-brand-muted">
                  Formatos aceitos: MP3, OGG, MP4
                </span>
              </label>

              <div
                onDragOver={handleMediaDragOver}
                onDragLeave={handleMediaDragLeave}
                onDrop={handleMediaDrop}
                onClick={() => !isUploading && mediaInputRef.current?.click()}
                className={`p-4 rounded-2xl border-2 border-dashed transition-all flex flex-col items-center justify-center text-center cursor-pointer min-h-[110px] ${
                  isMediaDragging
                    ? 'border-brand-yellow bg-brand-yellow/10 scale-[1.01]'
                    : mediaFile
                    ? 'border-emerald-500/60 bg-emerald-950/20'
                    : 'border-brand-purple/40 bg-brand-bg-deep/60 hover:border-brand-yellow/50 hover:bg-brand-bg-deep/90'
                } ${isUploading ? 'pointer-events-none opacity-60' : ''}`}
              >
                <input
                  type="file"
                  ref={mediaInputRef}
                  onChange={(e) => e.target.files?.[0] && handleMediaFileSelect(e.target.files[0])}
                  accept=".mp3,.ogg,.mp4,audio/mpeg,audio/ogg,video/mp4"
                  className="hidden"
                />

                {mediaFile ? (
                  <div className="flex items-center justify-between w-full px-2">
                    <div className="flex items-center gap-3 text-left overflow-hidden">
                      <div className="p-2.5 rounded-xl bg-emerald-500/20 text-emerald-400 shrink-0">
                        {mediaType === 'local_video' ? (
                          <Video className="w-5 h-5" />
                        ) : (
                          <Music className="w-5 h-5" />
                        )}
                      </div>
                      <div className="overflow-hidden">
                        <p className="text-xs font-bold text-white truncate max-w-[320px] sm:max-w-md">
                          {mediaFile.name}
                        </p>
                        <div className="flex items-center gap-2 text-[10px] text-brand-muted mt-0.5">
                          <span>{formatFileSize(mediaFile.size)}</span>
                          <span>•</span>
                          <span className="text-brand-yellow uppercase font-bold">
                            {mediaType === 'local_video' ? 'Vídeo MP4' : 'Áudio MP3/OGG'}
                          </span>
                          {duration && (
                            <>
                              <span>•</span>
                              <span className="flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {Math.floor(duration / 60)}:
                                {(duration % 60).toString().padStart(2, '0')}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setMediaFile(null);
                        setDuration(null);
                      }}
                      className="p-1.5 rounded-lg hover:bg-red-500/20 text-brand-muted hover:text-red-400 transition-colors"
                      title="Remover arquivo"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-1.5 py-1">
                    <UploadCloud className="w-7 h-7 text-brand-yellow" />
                    <p className="text-xs font-bold text-white">
                      Arraste e solte o arquivo aqui, ou <span className="text-brand-yellow underline">clique para selecionar</span>
                    </p>
                    <p className="text-[10px] text-brand-muted">
                      MP3, OGG ou MP4 (o arquivo binário será enviado diretamente ao MinIO)
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Drag & Drop Zone 2: Optional Synced Lyrics (.lrc) */}
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-bold text-brand-muted flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-white">
                  <FileText className="w-4 h-4 text-brand-orange" />
                  <span>Arquivo de Letra Sincronizada (.lrc)</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-brand-surface-light text-brand-muted font-normal">
                    Opcional
                  </span>
                </span>
                <span className="text-[11px] font-normal text-brand-muted">Formato .lrc</span>
              </label>

              <div
                onDragOver={handleLyricsDragOver}
                onDragLeave={handleLyricsDragLeave}
                onDrop={handleLyricsDrop}
                onClick={() => !isUploading && lyricsInputRef.current?.click()}
                className={`p-3.5 rounded-2xl border-2 border-dashed transition-all flex flex-col items-center justify-center text-center cursor-pointer min-h-[85px] ${
                  isLyricsDragging
                    ? 'border-brand-orange bg-brand-orange/10 scale-[1.01]'
                    : lyricsFile
                    ? 'border-brand-yellow/60 bg-brand-yellow/10'
                    : 'border-brand-purple/30 bg-brand-bg-deep/40 hover:border-brand-orange/50 hover:bg-brand-bg-deep/80'
                } ${isUploading ? 'pointer-events-none opacity-60' : ''}`}
              >
                <input
                  type="file"
                  ref={lyricsInputRef}
                  onChange={(e) =>
                    e.target.files?.[0] && handleLyricsFileSelect(e.target.files[0])
                  }
                  accept=".lrc,.txt"
                  className="hidden"
                />

                {lyricsFile ? (
                  <div className="flex items-center justify-between w-full px-2">
                    <div className="flex items-center gap-2.5 text-left overflow-hidden">
                      <div className="p-2 rounded-lg bg-brand-orange/20 text-brand-orange shrink-0">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div className="overflow-hidden">
                        <p className="text-xs font-bold text-white truncate max-w-[320px] sm:max-w-md">
                          {lyricsFile.name}
                        </p>
                        <div className="flex items-center gap-2 text-[10px] text-brand-muted">
                          <span>{formatFileSize(lyricsFile.size)}</span>
                          <span>•</span>
                          <span className="text-brand-orange font-bold">Letra Sincronizada</span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setLyricsFile(null);
                      }}
                      className="p-1.5 rounded-lg hover:bg-red-500/20 text-brand-muted hover:text-red-400 transition-colors"
                      title="Remover letra"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 py-0.5">
                    <FileText className="w-4 h-4 text-brand-orange/80 shrink-0" />
                    <p className="text-xs text-brand-muted">
                      Arraste o arquivo <span className="text-brand-orange font-bold">.lrc</span> ou{' '}
                      <span className="text-brand-yellow underline">clique para anexar</span>
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Real-time Dynamic Progress Indicator */}
            {isUploading && (
              <div className="p-4 rounded-2xl bg-brand-bg-deep border border-brand-yellow/30 flex flex-col gap-2.5 animate-in fade-in">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-brand-yellow flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-brand-orange" />
                    <span>{currentStepMessage}</span>
                  </span>
                  <span className="text-white font-mono text-sm">{uploadProgress}%</span>
                </div>

                {/* Progress bar */}
                <div className="w-full h-3 bg-brand-surface rounded-full overflow-hidden p-0.5 border border-brand-purple/40">
                  <div
                    className="h-full bg-gradient-to-r from-brand-yellow to-brand-orange rounded-full transition-all duration-300 shadow-sm shadow-brand-yellow/50"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-[11px] text-brand-muted">
                  <span>Enviando direto para o MinIO sem sobrecarregar a API</span>
                  <button
                    type="button"
                    onClick={handleCancelUpload}
                    className="text-red-400 hover:text-red-300 underline font-semibold cursor-pointer"
                  >
                    Cancelar envio
                  </button>
                </div>
              </div>
            )}

            {/* Actions Footer */}
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-brand-purple/30">
              <button
                type="button"
                onClick={onClose}
                disabled={isUploading}
                className="px-5 py-2.5 rounded-xl text-brand-muted hover:text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-40"
              >
                Cancelar
              </button>

              <button
                type="submit"
                disabled={isUploading || !mediaFile}
                className="px-7 py-3 rounded-2xl bg-gradient-to-r from-brand-yellow to-brand-orange hover:from-yellow-400 hover:to-orange-500 text-brand-bg-deep font-black text-xs shadow-lg shadow-brand-yellow/30 flex items-center gap-2 transition-transform active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isUploading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Enviando...</span>
                  </>
                ) : (
                  <>
                    <UploadCloud className="w-4 h-4 stroke-[2.5]" />
                    <span>Iniciar Envio</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
