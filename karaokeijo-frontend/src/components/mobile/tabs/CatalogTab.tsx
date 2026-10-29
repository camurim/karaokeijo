import React, { useState, useEffect, useMemo } from 'react';
import { Search, Plus, Check, Music, Video, Radio, Sparkles } from 'lucide-react';
import type { Track, MediaType } from '../../../types';

interface CatalogTabProps {
  token: string;
  onTrackAdded: () => void;
}

export const CatalogTab: React.FC<CatalogTabProps> = ({ token, onTrackAdded }) => {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMediaType, setSelectedMediaType] = useState<string>('all');
  const [isLoading, setIsLoading] = useState(true);
  const [addingId, setAddingId] = useState<number | null>(null);
  const [addedIds, setAddedIds] = useState<Set<number>>(new Set());

  useEffect(() => {
    const fetchTracks = async () => {
      setIsLoading(true);
      try {
        const res = await fetch('/api/mobile/tracks', {
          headers: { 'X-Participant-Token': token },
        });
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

    fetchTracks();
  }, [token]);

  const filteredTracks = useMemo(() => {
    return tracks.filter((t) => {
      const matchesQuery =
        !searchQuery ||
        t.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.artist.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesType =
        selectedMediaType === 'all' || t.media_type === selectedMediaType;

      return matchesQuery && matchesType;
    });
  }, [tracks, searchQuery, selectedMediaType]);

  const handleAddToQueue = async (track: Track) => {
    setAddingId(track.id);
    try {
      const res = await fetch('/api/mobile/queue', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Participant-Token': token,
        },
        body: JSON.stringify({ track_id: track.id }),
      });

      if (res.ok) {
        setAddedIds((prev) => new Set(prev).add(track.id));
        onTrackAdded();
        setTimeout(() => {
          setAddedIds((prev) => {
            const next = new Set(prev);
            next.delete(track.id);
            return next;
          });
        }, 2500);
      }
    } catch (err) {
      console.error('Erro ao adicionar à fila:', err);
    } finally {
      setAddingId(null);
    }
  };

  const getMediaIcon = (type: MediaType) => {
    switch (type) {
      case 'local_video':
        return <Video className="w-4 h-4 text-brand-orange" />;
      case 'youtube':
        return <Radio className="w-4 h-4 text-red-400" />;
      default:
        return <Music className="w-4 h-4 text-brand-yellow" />;
    }
  };

  return (
    <div className="flex flex-col gap-4 pb-24">
      {/* Search Input Bar */}
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-brand-muted/70 pointer-events-none" />
        <input
          type="text"
          placeholder="Buscar por música ou artista..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full pl-11 pr-4 py-3.5 rounded-2xl bg-brand-surface border border-brand-purple/40 text-white placeholder-brand-muted/60 text-sm focus:outline-none focus:border-brand-yellow shadow-inner"
        />
      </div>

      {/* Media Type Filters */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
        {[
          { id: 'all', label: 'Todas' },
          { id: 'local_audio', label: 'Áudio Local' },
          { id: 'local_video', label: 'Vídeo' },
          { id: 'youtube', label: 'YouTube' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setSelectedMediaType(tab.id)}
            className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
              selectedMediaType === tab.id
                ? 'bg-gradient-to-r from-brand-yellow to-brand-orange text-brand-bg-deep shadow-md'
                : 'bg-brand-surface border border-brand-purple/30 text-brand-muted hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Track List */}
      <div className="flex flex-col gap-3">
        {isLoading ? (
          <div className="py-12 text-center text-brand-muted flex flex-col items-center gap-2">
            <Sparkles className="w-6 h-6 text-brand-yellow animate-spin" />
            <span className="text-sm font-medium">Carregando catálogo...</span>
          </div>
        ) : filteredTracks.length === 0 ? (
          <div className="p-8 rounded-2xl bg-brand-surface/60 border border-brand-purple/30 text-center text-brand-muted text-sm">
            Nenhuma música encontrada com esse termo.
          </div>
        ) : (
          filteredTracks.map((track) => {
            const isAdded = addedIds.has(track.id);
            const isAdding = addingId === track.id;

            return (
              <div
                key={track.id}
                className="p-4 rounded-2xl bg-brand-surface border border-brand-purple/30 flex items-center justify-between gap-3 shadow-md hover:border-brand-purple/60 transition-colors"
              >
                <div className="flex items-center gap-3.5 overflow-hidden">
                  {track.cover_url || track.cover_image_url ? (
                    <img
                      src={track.cover_url || track.cover_image_url || ''}
                      alt={track.title}
                      className="w-10 h-10 rounded-xl object-cover shrink-0 border border-brand-purple/40 shadow-sm"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-xl bg-brand-surface-light border border-brand-purple/30 flex items-center justify-center shrink-0">
                      {getMediaIcon(track.media_type)}
                    </div>
                  )}
                  <div className="truncate">
                    <h4 className="text-sm font-bold text-white truncate">
                      {track.title}
                    </h4>
                    <p className="text-xs text-brand-muted truncate">
                      {track.artist}
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => handleAddToQueue(track)}
                  disabled={isAdded || isAdding}
                  className={`px-4 py-2.5 rounded-xl font-black text-xs flex items-center gap-1.5 shrink-0 transition-transform active:scale-95 cursor-pointer min-h-[44px] ${
                    isAdded
                      ? 'bg-emerald-600/30 text-emerald-300 border border-emerald-500/50'
                      : 'bg-gradient-to-r from-brand-yellow to-brand-orange hover:from-yellow-400 hover:to-orange-500 text-brand-bg-deep shadow-md shadow-brand-yellow/20'
                  }`}
                >
                  {isAdded ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Na Fila!</span>
                    </>
                  ) : isAdding ? (
                    <span>Adicionando...</span>
                  ) : (
                    <>
                      <Plus className="w-4 h-4 stroke-[3]" />
                      <span>Cantar</span>
                    </>
                  )}
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

