import React, { useState, useEffect } from 'react';
import { Music, Plus, Trash2, Search, Sparkles, CheckCircle2, AlertCircle, Radio, Video, FileText } from 'lucide-react';
import type { Track, MediaType } from '../../types';

export const TrackManagerSection: React.FC = () => {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isSearchingLrc, setIsSearchingLrc] = useState(false);
  const [searchFilter, setSearchFilter] = useState('');
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Form State
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [mediaType, setMediaType] = useState<MediaType>('local_audio');
  const [mediaPathOrUrl, setMediaPathOrUrl] = useState('');
  const [lyricsLrc, setLyricsLrc] = useState('');
  const [duration, setDuration] = useState('');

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

  const filteredTracks = tracks.filter(
    (t) =>
      t.title.toLowerCase().includes(searchFilter.toLowerCase()) ||
      t.artist.toLowerCase().includes(searchFilter.toLowerCase())
  );

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Track Registration Form */}
      <div className="p-6 rounded-3xl bg-brand-surface border border-brand-purple/30 shadow-xl">
        <div className="flex items-center gap-3 mb-4">
          <div className="p-2.5 rounded-xl bg-brand-surface-light text-brand-yellow">
            <Music className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-lg font-black text-white">Cadastrar Nova Música</h3>
            <p className="text-xs text-brand-muted">
              Adicione faixas locais no MinIO ou links do YouTube, com busca automática de letras.
            </p>
          </div>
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
                placeholder="Ex: Evidências"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-brand-bg-deep border border-brand-purple/40 text-white placeholder-brand-muted/50 text-sm focus:outline-none focus:border-brand-yellow"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-brand-muted mb-1">Artista / Banda *</label>
              <input
                type="text"
                placeholder="Ex: Chitãozinho & Xororó"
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

          <div className="relative w-full sm:w-64">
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
                  <th className="py-3 px-4">Música / Artista</th>
                  <th className="py-3 px-4">Tipo</th>
                  <th className="py-3 px-4">Letra LRC</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-purple/20 font-medium">
                {filteredTracks.map((t) => (
                  <tr key={t.id} className="hover:bg-brand-surface-light/40 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-black text-white text-sm">{t.title}</div>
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
                      <button
                        onClick={() => handleDeleteTrack(t.id)}
                        className="p-2 rounded-xl text-brand-muted hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                        title="Excluir música"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

