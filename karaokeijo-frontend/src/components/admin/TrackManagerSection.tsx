import React, { useState, useEffect, useRef } from 'react';
import {
  Music,
  Plus,
  Trash2,
  Search,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Radio,
  Video,
  FileText,
  Image as ImageIcon,
  Upload,
  X,
  Edit2,
  Check,
  Clock,
  UploadCloud,
  Globe,
  User as UserIcon,
  Lock,
} from 'lucide-react';
import type { Track, MediaType } from '../../types';
import { MediaUploadModal } from './MediaUploadModal';
import { useAuth } from '../../contexts/AuthContext';

interface ArtworkResult {
  title: string;
  artist: string;
  album: string;
  artwork_url: string;
  thumbnail_url: string;
}

export const TrackManagerSection: React.FC = () => {
  const { appMode, user } = useAuth();
  const [tracks, setTracks] = useState<Track[]>([]);
  const [catalogTab, setCatalogTab] = useState<'all' | 'mine' | 'official'>('all');
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isSearchingLrc, setIsSearchingLrc] = useState(false);
  const [searchFilter, setSearchFilter] = useState('');
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);

  // Form State (New Track)
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [mediaType, setMediaType] = useState<MediaType>('local_audio');
  const [mediaPathOrUrl, setMediaPathOrUrl] = useState('');
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [lyricsLrc, setLyricsLrc] = useState('');
  const [duration, setDuration] = useState('');

  // Artwork Search & Upload State (Form)
  const [isSearchingArtwork, setIsSearchingArtwork] = useState(false);
  const [artworkResults, setArtworkResults] = useState<ArtworkResult[]>([]);
  const [showArtworkPicker, setShowArtworkPicker] = useState(false);
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Full Edit Track Modal State
  const [editingTrack, setEditingTrack] = useState<Track | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editArtist, setEditArtist] = useState('');
  const [editMediaType, setEditMediaType] = useState<MediaType>('local_audio');
  const [editMediaPathOrUrl, setEditMediaPathOrUrl] = useState('');
  const [editCoverUrl, setEditCoverUrl] = useState('');
  const [editLyricsLrc, setEditLyricsLrc] = useState('');
  const [editDuration, setEditDuration] = useState('');
  const [isSavingEditTrack, setIsSavingEditTrack] = useState(false);
  const [isSearchingEditLrc, setIsSearchingEditLrc] = useState(false);
  const [editArtworkResults, setEditArtworkResults] = useState<ArtworkResult[]>([]);
  const [isSearchingEditArtwork, setIsSearchingEditArtwork] = useState(false);
  const editFileInputRef = useRef<HTMLInputElement | null>(null);

  const fetchTracks = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/admin/tracks');
      if (res.ok) {
        const data = await res.json();
        setTracks(data);
      }
    } catch (err) {
      console.error('Erro ao buscar músicas:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchTracks();
  }, []);

  // Auto-search LRCLIB for synced lyrics
  const handleAutoSearchLrclib = async () => {
    if (!title.trim() || !artist.trim()) {
      setNotification({
        type: 'error',
        message: 'Preencha o Título e o Artista para buscar no LRCLIB.',
      });
      return;
    }

    setIsSearchingLrc(true);
    setNotification(null);
    try {
      const params = new URLSearchParams({
        title: title.trim(),
        artist: artist.trim(),
      });
      const res = await fetch(`/api/admin/lrclib/search?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        const foundLyrics = data.synced_lyrics || data.plain_lyrics || '';
        if (foundLyrics) {
          setLyricsLrc(foundLyrics);
          if (data.duration && !duration) {
            setDuration(data.duration.toString());
          }
          setNotification({
            type: 'success',
            message: `Letra sincronizada encontrada no LRCLIB via ${data.source}!`,
          });
        } else {
          setNotification({
            type: 'error',
            message: 'Nenhuma letra sincronizada encontrada para essa faixa.',
          });
        }
      } else {
        setNotification({
          type: 'error',
          message: 'Música não localizada no banco de dados do LRCLIB.',
        });
      }
    } catch (err) {
      setNotification({
        type: 'error',
        message: 'Falha de conexão ao consultar a API do LRCLIB.',
      });
    } finally {
      setIsSearchingLrc(false);
    }
  };

  // Search Album Artwork Online (Apple / iTunes high resolution)
  const handleSearchArtwork = async (searchTitle: string, searchArtist: string, isForEdit = false) => {
    const t = searchTitle.trim();
    const a = searchArtist.trim();
    if (!t && !a) {
      setNotification({
        type: 'error',
        message: 'Preencha o Título ou o Artista para buscar a capa online.',
      });
      return;
    }

    if (isForEdit) {
      setIsSearchingEditArtwork(true);
    } else {
      setIsSearchingArtwork(true);
    }

    try {
      const params = new URLSearchParams({ title: t, artist: a });
      const res = await fetch(`/api/admin/artwork/search?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        if (data.results && data.results.length > 0) {
          if (isForEdit) {
            setEditArtworkResults(data.results);
          } else {
            setArtworkResults(data.results);
            setShowArtworkPicker(true);
          }
        } else {
          setNotification({
            type: 'error',
            message: 'Nenhuma capa correspondente encontrada online.',
          });
        }
      }
    } catch (err) {
      console.error('Erro ao buscar capa online:', err);
      setNotification({
        type: 'error',
        message: 'Erro ao conectar ao serviço de busca de capas.',
      });
    } finally {
      if (isForEdit) {
        setIsSearchingEditArtwork(false);
      } else {
        setIsSearchingArtwork(false);
      }
    }
  };

  // Upload Local Image File to MinIO
  const handleUploadFile = (e: React.ChangeEvent<HTMLInputElement>, isForEdit = false) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setNotification({
        type: 'error',
        message: 'Selecione um arquivo de imagem válido (.jpg, .png, .webp).',
      });
      return;
    }

    setIsUploadingCover(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const base64Data = reader.result as string;
        const res = await fetch('/api/admin/tracks/upload-cover-base64', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            image_base64: base64Data,
            filename: file.name,
          }),
        });

        if (res.ok) {
          const data = await res.json();
          if (isForEdit) {
            setEditCoverUrl(data.cover_url || data.cover_path);
          } else {
            setCoverImageUrl(data.cover_url || data.cover_path);
          }
          setNotification({
            type: 'success',
            message: 'Imagem de capa enviada com sucesso para o MinIO!',
          });
        } else {
          setNotification({
            type: 'error',
            message: 'Erro ao fazer upload da imagem.',
          });
        }
      } catch (err) {
        setNotification({
          type: 'error',
          message: 'Erro de conexão no upload da imagem.',
        });
      } finally {
        setIsUploadingCover(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreateTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !artist.trim() || !mediaPathOrUrl.trim()) {
      setNotification({
        type: 'error',
        message: 'Preencha todos os campos obrigatórios (Título, Artista e Caminho/URL).',
      });
      return;
    }

    setIsSaving(true);
    setNotification(null);
    try {
      const payload = {
        title: title.trim(),
        artist: artist.trim(),
        media_type: mediaType,
        media_path_or_url: mediaPathOrUrl.trim(),
        cover_image_url: coverImageUrl.trim() || null,
        lyrics_lrc: lyricsLrc.trim() || null,
        duration: duration ? parseFloat(duration) : null,
      };

      const res = await fetch('/api/admin/tracks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setNotification({
          type: 'success',
          message: 'Música cadastrada no catálogo com sucesso!',
        });
        // Clear form
        setTitle('');
        setArtist('');
        setMediaPathOrUrl('');
        setCoverImageUrl('');
        setLyricsLrc('');
        setDuration('');
        fetchTracks();
      } else {
        const err = await res.json().catch(() => ({}));
        setNotification({
          type: 'error',
          message: err.detail || 'Erro ao cadastrar música.',
        });
      }
    } catch (err) {
      setNotification({
        type: 'error',
        message: 'Erro de conexão ao salvar música.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteTrack = async (trackId: number) => {
    if (!confirm('Deseja realmente excluir esta música do catálogo?')) return;
    try {
      const res = await fetch(`/api/admin/tracks/${trackId}`, { method: 'DELETE' });
      if (res.ok) {
        setTracks((prev) => prev.filter((t) => t.id !== trackId));
      }
    } catch (err) {
      console.error('Erro ao excluir música:', err);
    }
  };

  // Open Full Edit Modal for Existing Track
  const handleOpenEditTrack = (track: Track) => {
    setEditingTrack(track);
    setEditTitle(track.title || '');
    setEditArtist(track.artist || '');
    setEditMediaType(track.media_type || 'local_audio');
    setEditMediaPathOrUrl(track.media_path_or_url || track.streaming_url || track.media_url || '');
    setEditCoverUrl(track.cover_url || track.cover_image_url || '');
    setEditLyricsLrc(track.lyrics_lrc || '');
    setEditDuration(track.duration ? track.duration.toString() : '');
    setEditArtworkResults([]);
  };

  // Search LRCLIB for lyrics within edit modal
  const handleAutoSearchEditLrclib = async () => {
    if (!editTitle.trim() || !editArtist.trim()) {
      setNotification({
        type: 'error',
        message: 'Preencha o Título e o Artista para buscar no LRCLIB.',
      });
      return;
    }

    setIsSearchingEditLrc(true);
    try {
      const params = new URLSearchParams({
        title: editTitle.trim(),
        artist: editArtist.trim(),
      });
      const res = await fetch(`/api/admin/lrclib/search?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        const foundLyrics = data.synced_lyrics || data.plain_lyrics || '';
        if (foundLyrics) {
          setEditLyricsLrc(foundLyrics);
          if (data.duration && !editDuration) {
            setEditDuration(data.duration.toString());
          }
          setNotification({
            type: 'success',
            message: `Letra sincronizada encontrada no LRCLIB via ${data.source}!`,
          });
        } else {
          setNotification({
            type: 'error',
            message: 'Nenhuma letra encontrada para essa faixa no LRCLIB.',
          });
        }
      } else {
        setNotification({
          type: 'error',
          message: 'Música não localizada no banco de dados do LRCLIB.',
        });
      }
    } catch (err) {
      setNotification({
        type: 'error',
        message: 'Falha ao consultar a API do LRCLIB.',
      });
    } finally {
      setIsSearchingEditLrc(false);
    }
  };

  // Save All Changes for Existing Track
  const handleSaveEditTrack = async () => {
    if (!editingTrack) return;
    if (!editTitle.trim() || !editArtist.trim() || !editMediaPathOrUrl.trim()) {
      setNotification({
        type: 'error',
        message: 'Preencha os campos obrigatórios (Título, Artista e Caminho/URL da mídia).',
      });
      return;
    }

    setIsSavingEditTrack(true);
    try {
      const payload = {
        title: editTitle.trim(),
        artist: editArtist.trim(),
        media_type: editMediaType,
        media_path_or_url: editMediaPathOrUrl.trim(),
        cover_image_url: editCoverUrl.trim() || null,
        lyrics_lrc: editLyricsLrc.trim() || null,
        duration: editDuration ? parseFloat(editDuration) : null,
      };

      const res = await fetch(`/api/admin/tracks/${editingTrack.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setNotification({
          type: 'success',
          message: `Configurações da música "${editTitle}" atualizadas com sucesso!`,
        });
        setEditingTrack(null);
        fetchTracks();
      } else {
        const err = await res.json().catch(() => ({}));
        setNotification({
          type: 'error',
          message: err.detail || 'Falha ao atualizar música.',
        });
      }
    } catch (err) {
      setNotification({
        type: 'error',
        message: 'Erro de conexão ao atualizar música.',
      });
    } finally {
      setIsSavingEditTrack(false);
    }
  };

  const canModifyTrack = (track: Track): boolean => {
    if (appMode === 'home' || user?.is_superadmin) return true;
    if (track.is_public_library) return false;
    if (!track.owner_id) return false;
    return track.owner_id === user?.id;
  };

  const officialCount = tracks.filter((t) => Boolean(t.is_public_library)).length;
  const mineCount = tracks.filter((t) => !t.is_public_library).length;

  const filteredTracks = tracks.filter((t) => {
    const matchesSearch =
      t.title.toLowerCase().includes(searchFilter.toLowerCase()) ||
      t.artist.toLowerCase().includes(searchFilter.toLowerCase());
    if (!matchesSearch) return false;
    if (catalogTab === 'official') return Boolean(t.is_public_library);
    if (catalogTab === 'mine') return !t.is_public_library;
    return true;
  });

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Track Registration Form */}
      <div className="p-6 rounded-3xl bg-brand-surface border border-brand-purple/30 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-brand-surface-light text-brand-yellow">
              <Music className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-black text-white">Cadastrar Nova Música</h3>
              <p className="text-xs text-brand-muted">
                Adicione faixas de áudio MP3/OGG com capa, vídeos MP4 locais ou YouTube.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsUploadModalOpen(true)}
            className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-brand-yellow to-brand-orange hover:from-yellow-400 hover:to-orange-500 text-brand-bg-deep text-xs font-black flex items-center gap-2 shadow-md shadow-brand-yellow/20 transition-transform active:scale-95 cursor-pointer self-start sm:self-auto"
          >
            <UploadCloud className="w-4 h-4 stroke-[2.5]" />
            <span>Upload Direto para o MinIO</span>
          </button>
        </div>

        {notification && (
          <div
            className={`mb-4 p-3.5 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
              notification.type === 'success'
                ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                : 'bg-red-950/60 border-red-500/40 text-red-300'
            }`}
          >
            {notification.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            )}
            <span>{notification.message}</span>
          </div>
        )}

        <form onSubmit={handleCreateTrack} className="flex flex-col gap-4">
          {/* Title & Artist */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-brand-muted mb-1">Título da Música *</label>
              <input
                type="text"
                placeholder="Ex: Sentimental"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-brand-bg-deep border border-brand-purple/40 text-white placeholder-brand-muted/50 text-sm focus:outline-none focus:border-brand-yellow"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-brand-muted mb-1">Artista / Banda *</label>
              <input
                type="text"
                placeholder="Ex: Los Hermanos"
                value={artist}
                onChange={(e) => setArtist(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-brand-bg-deep border border-brand-purple/40 text-white placeholder-brand-muted/50 text-sm focus:outline-none focus:border-brand-yellow"
              />
            </div>
          </div>

          {/* Media Type & Path/URL */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-brand-muted mb-1">Tipo de Mídia *</label>
              <select
                value={mediaType}
                onChange={(e) => setMediaType(e.target.value as MediaType)}
                className="w-full px-4 py-3 rounded-xl bg-brand-bg-deep border border-brand-purple/40 text-white text-sm focus:outline-none focus:border-brand-yellow cursor-pointer"
              >
                <option value="local_audio">Áudio Local (MinIO MP3/OGG)</option>
                <option value="local_video">Vídeo Local (MinIO MP4)</option>
                <option value="youtube">Vídeo do YouTube</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-brand-muted mb-1">
                {mediaType === 'youtube'
                  ? 'URL do YouTube *'
                  : 'Caminho do Arquivo no Bucket MinIO *'}
              </label>
              <input
                type="text"
                placeholder={
                  mediaType === 'youtube'
                    ? 'https://www.youtube.com/watch?v=...'
                    : 'tracks/minha_musica.mp3'
                }
                value={mediaPathOrUrl}
                onChange={(e) => setMediaPathOrUrl(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-brand-bg-deep border border-brand-purple/40 text-white placeholder-brand-muted/50 text-sm focus:outline-none focus:border-brand-yellow font-mono"
              />
            </div>
          </div>

          {/* Cover Art / Artwork Section */}
          <div className="p-4 rounded-2xl bg-brand-bg-deep/70 border border-brand-purple/30 flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
              <label className="text-xs font-bold text-white flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-brand-yellow" />
                <span>Arte da Música / Capa do Álbum (Ideal para MP3/OGG)</span>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSearchArtwork(title, artist, false)}
                  disabled={isSearchingArtwork || (!title.trim() && !artist.trim())}
                  className="px-3 py-1.5 rounded-xl bg-brand-surface hover:bg-brand-purple/40 border border-brand-yellow/40 text-brand-yellow text-xs font-black flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40"
                  title="Buscar capa oficial em alta resolução online"
                >
                  <Sparkles className={`w-3.5 h-3.5 text-brand-orange ${isSearchingArtwork ? 'animate-spin' : ''}`} />
                  <span>Buscar Capa Online</span>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploadingCover}
                  className="px-3 py-1.5 rounded-xl bg-brand-surface hover:bg-brand-surface-light border border-brand-purple/40 text-brand-muted hover:text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Enviar arquivo de imagem local do computador"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{isUploadingCover ? 'Enviando...' : 'Upload Arquivo'}</span>
                </button>
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={(e) => handleUploadFile(e, false)}
                  accept="image/*"
                  className="hidden"
                />
              </div>
            </div>

            <div className="flex items-center gap-3">
              {coverImageUrl && (
                <div className="relative group shrink-0">
                  <img
                    src={coverImageUrl}
                    alt="Preview da capa"
                    className="w-14 h-14 rounded-xl object-cover border border-brand-yellow/50 shadow-md"
                  />
                  <button
                    type="button"
                    onClick={() => setCoverImageUrl('')}
                    className="absolute -top-1.5 -right-1.5 p-1 rounded-full bg-red-600 text-white opacity-0 group-hover:opacity-100 transition-opacity shadow-md"
                    title="Remover capa"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}

              <input
                type="text"
                placeholder="URL da imagem (ex: https://... ou caminho MinIO covers/...)"
                value={coverImageUrl}
                onChange={(e) => setCoverImageUrl(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-brand-bg-deep border border-brand-purple/40 text-white placeholder-brand-muted/40 text-xs focus:outline-none focus:border-brand-yellow font-mono"
              />
            </div>

            {/* Quick Online Artwork Picker Gallery */}
            {showArtworkPicker && artworkResults.length > 0 && (
              <div className="mt-2 p-3 rounded-xl bg-brand-surface border border-brand-yellow/30 flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs font-bold text-brand-yellow">
                  <span>Escolha uma das capas encontradas:</span>
                  <button
                    type="button"
                    onClick={() => setShowArtworkPicker(false)}
                    className="text-brand-muted hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                  {artworkResults.map((art, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setCoverImageUrl(art.artwork_url);
                        setShowArtworkPicker(false);
                      }}
                      className="group relative rounded-xl overflow-hidden border border-brand-purple/40 hover:border-brand-yellow hover:scale-105 transition-all text-left bg-brand-bg-deep p-1.5 flex flex-col gap-1 cursor-pointer"
                    >
                      <img
                        src={art.thumbnail_url || art.artwork_url}
                        alt={art.album || art.title}
                        className="w-full aspect-square object-cover rounded-lg"
                      />
                      <span className="text-[10px] text-white font-bold truncate block">{art.album || art.title}</span>
                      <span className="text-[9px] text-brand-muted truncate block">{art.artist}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* LRCLIB Auto-search button and lyrics input */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-brand-muted flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-brand-yellow" />
                <span>Letra Sincronizada (.lrc)</span>
              </label>

              <button
                type="button"
                onClick={handleAutoSearchLrclib}
                disabled={isSearchingLrc || !title.trim() || !artist.trim()}
                className="px-3.5 py-1.5 rounded-xl bg-brand-surface-light hover:bg-brand-purple/40 border border-brand-yellow/40 text-brand-yellow text-xs font-black flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40"
              >
                <Sparkles className={`w-3.5 h-3.5 text-brand-orange ${isSearchingLrc ? 'animate-spin' : ''}`} />
                <span>Auto-buscar Letra no LRCLIB</span>
              </button>
            </div>

            <textarea
              rows={4}
              placeholder="[00:15.00] Letra sincronizada no formato .lrc..."
              value={lyricsLrc}
              onChange={(e) => setLyricsLrc(e.target.value)}
              className="w-full px-4 py-3 rounded-xl bg-brand-bg-deep border border-brand-purple/40 text-white placeholder-brand-muted/40 text-xs font-mono focus:outline-none focus:border-brand-yellow no-scrollbar"
            />
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="w-full py-4 rounded-2xl bg-gradient-to-r from-brand-yellow to-brand-orange hover:from-yellow-400 hover:to-orange-500 text-brand-bg-deep font-black text-sm shadow-xl shadow-brand-yellow/30 flex items-center justify-center gap-2 transition-transform active:scale-95 cursor-pointer mt-2"
          >
            <Plus className="w-5 h-5 stroke-[3]" />
            <span>Salvar Música no Catálogo</span>
          </button>
        </form>
      </div>

      {/* 2. Track Catalog Table */}
      <div className="p-6 rounded-3xl bg-brand-surface border border-brand-purple/30 shadow-xl">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-4">
          <div>
            <h3 className="text-lg font-black text-white">Catálogo de Músicas</h3>
            <p className="text-xs text-brand-muted">
              {tracks.length} {tracks.length === 1 ? 'música cadastrada' : 'músicas cadastradas'}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setIsUploadModalOpen(true)}
              className="px-4 py-2 rounded-xl bg-brand-surface-light hover:bg-brand-purple/40 border border-brand-yellow/40 text-brand-yellow text-xs font-black flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <UploadCloud className="w-4 h-4 text-brand-orange" />
              <span>Upload Direto MinIO</span>
            </button>

            <div className="relative w-full sm:w-60">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-brand-muted/60" />
              <input
                type="text"
                placeholder="Filtrar catálogo..."
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-brand-bg-deep border border-brand-purple/40 text-white placeholder-brand-muted/50 text-xs focus:outline-none focus:border-brand-yellow"
              />
            </div>
          </div>
        </div>

        {/* Hybrid Library Filter Tabs: Todas / Minhas Músicas / Catálogo Oficial Karaokeijo */}
        <div className="flex flex-wrap items-center gap-2 mb-5 pb-3 border-b border-brand-purple/25">
          <button
            type="button"
            onClick={() => setCatalogTab('all')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${
              catalogTab === 'all'
                ? 'bg-gradient-to-r from-[#FFC800] to-[#FF8400] text-[#311752] shadow-md'
                : 'bg-brand-bg-deep border border-brand-purple/30 text-brand-muted hover:text-white'
            }`}
          >
            <Music className="w-3.5 h-3.5" />
            <span>Todas ({tracks.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setCatalogTab('mine')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${
              catalogTab === 'mine'
                ? 'bg-gradient-to-r from-[#FFC800] to-[#FF8400] text-[#311752] shadow-md'
                : 'bg-brand-bg-deep border border-brand-purple/30 text-brand-muted hover:text-white'
            }`}
          >
            <UserIcon className="w-3.5 h-3.5" />
            <span>Minhas Músicas ({mineCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setCatalogTab('official')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${
              catalogTab === 'official'
                ? 'bg-gradient-to-r from-[#FFC800] to-[#FF8400] text-[#311752] shadow-md'
                : 'bg-brand-bg-deep border border-brand-purple/30 text-brand-muted hover:text-white'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Catálogo Oficial Karaokeijo ({officialCount})</span>
          </button>
        </div>

        {isLoading ? (
          <div className="py-8 text-center text-brand-muted text-sm">Carregando catálogo...</div>
        ) : filteredTracks.length === 0 ? (
          <div className="py-8 text-center text-brand-muted text-sm">
            Nenhuma música encontrada no catálogo.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-brand-purple/30 text-brand-muted text-xs">
                  <th className="py-3 px-4">Capa</th>
                  <th className="py-3 px-4">Música / Artista</th>
                  <th className="py-3 px-4">Tipo</th>
                  <th className="py-3 px-4">Letra LRC</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-purple/20 font-medium">
                {filteredTracks.map((t) => (
                  <tr key={t.id} className="hover:bg-brand-surface-light/40 transition-colors">
                    {/* Cover Thumbnail */}
                    <td className="py-3 px-4">
                      <div
                        onClick={() => canModifyTrack(t) && handleOpenEditTrack(t)}
                        className={`w-12 h-12 rounded-xl overflow-hidden bg-brand-bg-deep border border-brand-purple/40 flex items-center justify-center transition-all group relative ${
                          canModifyTrack(t) ? 'cursor-pointer hover:border-brand-yellow' : 'cursor-default'
                        }`}
                        title={
                          canModifyTrack(t)
                            ? 'Clique para editar as configurações e arquivos da música'
                            : 'Música do Catálogo Oficial Karaokeijo (disponível para fila e playlists)'
                        }
                      >
                        {t.cover_url || t.cover_image_url ? (
                          <img
                            src={t.cover_url || t.cover_image_url || ''}
                            alt=""
                            className="w-full h-full object-cover group-hover:scale-110 transition-transform"
                          />
                        ) : (
                          <ImageIcon className="w-5 h-5 text-brand-muted/50 group-hover:text-brand-yellow" />
                        )}
                        {canModifyTrack(t) && (
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                            <Edit2 className="w-3.5 h-3.5 text-white" />
                          </div>
                        )}
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-black text-white text-sm">{t.title}</span>
                        {t.is_public_library && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFC800]/15 border border-[#FFC800]/40 text-[#FFC800] text-[10px] font-black uppercase">
                            <Globe className="w-2.5 h-2.5" /> Oficial
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-brand-muted">{t.artist}</div>
                    </td>

                    <td className="py-3 px-4">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-brand-surface-light border border-brand-purple/30 text-xs font-bold text-white">
                        {t.media_type === 'youtube' ? (
                          <Radio className="w-3.5 h-3.5 text-red-400" />
                        ) : t.media_type === 'local_video' ? (
                          <Video className="w-3.5 h-3.5 text-brand-orange" />
                        ) : (
                          <Music className="w-3.5 h-3.5 text-brand-yellow" />
                        )}
                        <span>{t.media_type}</span>
                      </span>
                    </td>

                    <td className="py-3 px-4">
                      {t.lyrics_lrc ? (
                        <span className="text-emerald-400 text-xs font-black flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Sincronizada
                        </span>
                      ) : (
                        <span className="text-brand-muted/60 text-xs">Sem letra</span>
                      )}
                    </td>

                    <td className="py-3 px-4 text-right">
                      {canModifyTrack(t) ? (
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleOpenEditTrack(t)}
                            className="p-2 rounded-xl bg-brand-surface hover:bg-brand-surface-light text-brand-orange border border-brand-purple/40 hover:border-brand-orange/60 transition-colors cursor-pointer"
                            title="Editar configurações da música"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteTrack(t.id)}
                            className="p-2 rounded-xl bg-brand-surface hover:bg-red-500/10 text-brand-muted hover:text-red-400 border border-brand-purple/40 hover:border-red-500/40 transition-colors cursor-pointer"
                            title="Excluir música"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <span
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-brand-bg-deep border border-brand-purple/30 text-[11px] font-bold text-brand-muted/80"
                          title="Músicas do Catálogo Oficial podem ser usadas na fila/playlists, mas não editadas ou excluídas"
                        >
                          <Lock className="w-3 h-3 text-[#FFC800]" />
                          <span>Catálogo Oficial</span>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 3. Comprehensive Modal for Editing Track Configuration */}
      {editingTrack && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
          <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-brand-surface border border-brand-yellow/40 p-6 shadow-2xl flex flex-col gap-5">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-brand-purple/30">
              <div className="flex items-center gap-2.5">
                <Edit2 className="w-5 h-5 text-brand-yellow" />
                <h4 className="text-base font-black text-white">
                  Editar Música: {editingTrack.title}
                </h4>
              </div>
              <button
                onClick={() => setEditingTrack(null)}
                className="p-1.5 rounded-xl hover:bg-brand-surface-light text-brand-muted hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Section 1: Title & Artist */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-brand-muted mb-1">
                  Título da Música *
                </label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  placeholder="Título da música"
                  className="w-full px-4 py-2.5 rounded-xl bg-brand-bg-deep border border-brand-purple/40 text-white placeholder-brand-muted/40 text-xs focus:outline-none focus:border-brand-yellow font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-brand-muted mb-1">
                  Artista / Banda *
                </label>
                <input
                  type="text"
                  value={editArtist}
                  onChange={(e) => setEditArtist(e.target.value)}
                  placeholder="Nome do artista"
                  className="w-full px-4 py-2.5 rounded-xl bg-brand-bg-deep border border-brand-purple/40 text-white placeholder-brand-muted/40 text-xs focus:outline-none focus:border-brand-yellow font-bold"
                />
              </div>
            </div>

            {/* Section 2: Media Type & Path/URL */}
            <div className="p-4 rounded-2xl bg-brand-bg-deep border border-brand-purple/30 flex flex-col gap-3">
              <div>
                <label className="block text-xs font-bold text-brand-muted mb-1.5">
                  Tipo de Mídia *
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setEditMediaType('local_audio')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      editMediaType === 'local_audio'
                        ? 'bg-brand-yellow/20 border-brand-yellow text-brand-yellow shadow-sm'
                        : 'bg-brand-surface border-brand-purple/40 text-brand-muted hover:text-white'
                    }`}
                  >
                    <Music className="w-3.5 h-3.5" />
                    <span>Áudio (MinIO)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setEditMediaType('local_video')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      editMediaType === 'local_video'
                        ? 'bg-brand-orange/20 border-brand-orange text-brand-orange shadow-sm'
                        : 'bg-brand-surface border-brand-purple/40 text-brand-muted hover:text-white'
                    }`}
                  >
                    <Video className="w-3.5 h-3.5" />
                    <span>Vídeo (MinIO)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setEditMediaType('youtube')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      editMediaType === 'youtube'
                        ? 'bg-red-500/20 border-red-500 text-red-400 shadow-sm'
                        : 'bg-brand-surface border-brand-purple/40 text-brand-muted hover:text-white'
                    }`}
                  >
                    <Radio className="w-3.5 h-3.5" />
                    <span>YouTube</span>
                  </button>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-brand-muted">
                    {editMediaType === 'youtube'
                      ? 'URL do Vídeo no YouTube *'
                      : 'Caminho do Arquivo no MinIO *'}
                  </label>
                  <span className="text-[11px] text-brand-yellow font-bold">
                    {editMediaType === 'youtube' ? 'Link de compartilhamento ou vídeo' : 'Aceita formato copiado do console'}
                  </span>
                </div>
                <input
                  type="text"
                  value={editMediaPathOrUrl}
                  onChange={(e) => setEditMediaPathOrUrl(e.target.value)}
                  placeholder={
                    editMediaType === 'youtube'
                      ? 'https://www.youtube.com/watch?v=...'
                      : 'karaokeijo-media/artista/musica.mp3 ou artista/musica.mp3'
                  }
                  className="w-full px-4 py-2.5 rounded-xl bg-brand-surface border border-brand-purple/40 text-white placeholder-brand-muted/40 text-xs focus:outline-none focus:border-brand-yellow font-mono"
                />
                <p className="text-[11px] text-brand-muted/70 mt-1">
                  {editMediaType === 'youtube'
                    ? 'Vídeo incorporado do YouTube para reprodução de áudio e clipe.'
                    : 'Você pode colar o caminho copiado diretamente da barra de navegação do MinIO (ex: karaokeijo-media/pasta/musica.mp3). O sistema normaliza automaticamente.'}
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-brand-muted mb-1">
                  Duração Estimada (segundos, opcional)
                </label>
                <div className="relative">
                  <Clock className="w-4 h-4 text-brand-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="number"
                    step="0.1"
                    value={editDuration}
                    onChange={(e) => setEditDuration(e.target.value)}
                    placeholder="Ex: 309"
                    className="w-full pl-9 pr-4 py-2 rounded-xl bg-brand-surface border border-brand-purple/40 text-white placeholder-brand-muted/40 text-xs focus:outline-none focus:border-brand-yellow font-mono"
                  />
                </div>
              </div>
            </div>

            {/* Section 3: Synced Lyrics (LRC) */}
            <div className="p-4 rounded-2xl bg-brand-bg-deep border border-brand-purple/30 flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                  <FileText className="w-4 h-4 text-brand-yellow" />
                  <span>Letra Sincronizada (.lrc)</span>
                </div>

                <button
                  type="button"
                  onClick={handleAutoSearchEditLrclib}
                  disabled={isSearchingEditLrc || !editTitle.trim() || !editArtist.trim()}
                  className="px-3 py-1.5 rounded-xl bg-brand-surface hover:bg-brand-purple/40 border border-brand-yellow/40 text-brand-yellow text-xs font-black flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40"
                  title="Busca automática de letra sincronizada no catálogo online do LRCLIB"
                >
                  <Sparkles className={`w-3.5 h-3.5 text-brand-orange ${isSearchingEditLrc ? 'animate-spin' : ''}`} />
                  <span>{isSearchingEditLrc ? 'Consultando LRCLIB...' : 'Buscar no LRCLIB'}</span>
                </button>
              </div>

              <textarea
                rows={5}
                value={editLyricsLrc}
                onChange={(e) => setEditLyricsLrc(e.target.value)}
                placeholder="[00:15.30] Primeira estrofe da música...&#10;[00:20.50] Segunda estrofe sincronizada..."
                className="w-full px-4 py-2.5 rounded-xl bg-brand-surface border border-brand-purple/40 text-white placeholder-brand-muted/40 text-xs focus:outline-none focus:border-brand-yellow font-mono resize-y"
              />
              <p className="text-[11px] text-brand-muted/70">
                A letra sincronizada é formatada com timestamps [mm:ss.xx] e corre automaticamente no telão durante a música.
              </p>
            </div>

            {/* Section 4: Album Artwork / Cover */}
            <div className="p-4 rounded-2xl bg-brand-bg-deep border border-brand-purple/30 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                  <ImageIcon className="w-4 h-4 text-brand-yellow" />
                  <span>Arte da Capa / Álbum</span>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl overflow-hidden bg-brand-surface border-2 border-brand-yellow/40 shrink-0 shadow-lg flex items-center justify-center">
                  {editCoverUrl ? (
                    <img src={editCoverUrl} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <Music className="w-7 h-7 text-brand-muted/40" />
                  )}
                </div>

                <div className="flex-1 flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleSearchArtwork(editTitle, editArtist, true)}
                      disabled={isSearchingEditArtwork}
                      className="flex-1 py-2 px-3 rounded-xl bg-brand-surface hover:bg-brand-purple/40 border border-brand-yellow/40 text-brand-yellow text-xs font-black flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Sparkles className={`w-3.5 h-3.5 text-brand-orange ${isSearchingEditArtwork ? 'animate-spin' : ''}`} />
                      <span>Buscar Capa Online</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => editFileInputRef.current?.click()}
                      disabled={isUploadingCover}
                      className="flex-1 py-2 px-3 rounded-xl bg-brand-surface hover:bg-brand-surface-light border border-brand-purple/40 text-brand-muted hover:text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload de Imagem</span>
                    </button>
                    <input
                      type="file"
                      ref={editFileInputRef}
                      onChange={(e) => handleUploadFile(e, true)}
                      accept="image/*"
                      className="hidden"
                    />
                  </div>

                  <input
                    type="text"
                    value={editCoverUrl}
                    onChange={(e) => setEditCoverUrl(e.target.value)}
                    placeholder="https://... ou caminho de imagem no MinIO"
                    className="w-full px-3 py-2 rounded-xl bg-brand-surface border border-brand-purple/40 text-white placeholder-brand-muted/40 text-xs focus:outline-none focus:border-brand-yellow font-mono"
                  />
                </div>
              </div>

              {/* Search results gallery for modal */}
              {editArtworkResults.length > 0 && (
                <div className="p-3 rounded-2xl bg-brand-surface border border-brand-yellow/30 flex flex-col gap-2">
                  <span className="text-xs font-bold text-brand-yellow">Selecione uma das capas encontradas:</span>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {editArtworkResults.map((art, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setEditCoverUrl(art.artwork_url)}
                        className="group rounded-xl overflow-hidden border border-brand-purple/40 hover:border-brand-yellow hover:scale-105 transition-all text-left bg-brand-bg-deep p-1.5 flex flex-col gap-1 cursor-pointer"
                      >
                        <img
                          src={art.thumbnail_url || art.artwork_url}
                          alt=""
                          className="w-full aspect-square object-cover rounded-lg"
                        />
                        <span className="text-[10px] text-white font-bold truncate block">{art.album || art.title}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-brand-purple/30">
              <button
                type="button"
                onClick={() => setEditingTrack(null)}
                className="px-4 py-2.5 rounded-xl text-brand-muted hover:text-white text-xs font-bold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveEditTrack}
                disabled={isSavingEditTrack || !editTitle.trim() || !editArtist.trim() || !editMediaPathOrUrl.trim()}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-brand-yellow to-brand-orange hover:from-yellow-400 hover:to-orange-500 text-brand-bg-deep text-xs font-black shadow-lg shadow-brand-yellow/30 flex items-center gap-2 transition-transform active:scale-95 cursor-pointer disabled:opacity-50"
              >
                {isSavingEditTrack ? (
                  <Sparkles className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                <span>{isSavingEditTrack ? 'Salvando...' : 'Salvar Alterações'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* 4. Direct Upload Modal to MinIO */}
      <MediaUploadModal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        onUploadSuccess={(newTrack) => {
          fetchTracks();
          setNotification({
            type: 'success',
            message: `Música "${newTrack.title}" enviada diretamente para o MinIO e catalogada!`,
          });
        }}
      />
    </div>
  );
};
