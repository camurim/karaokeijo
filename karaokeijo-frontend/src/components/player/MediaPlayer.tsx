import React, { useEffect, useRef, useState } from 'react';
import ReactPlayer from 'react-player';
import { Play, Pause, Volume2, VolumeX, Disc3, Radio, Music } from 'lucide-react';
import { resolveMediaUrl } from '../../config/api';
import type { Track } from '../../types';

interface MediaPlayerProps {
  track: Track;
  isPlaying: boolean;
  onPlayPauseToggle: () => void;
  onTimeUpdate: (currentTime: number, duration: number) => void;
  onEnded: () => void;
  isMuted?: boolean;
}

export const MediaPlayer: React.FC<MediaPlayerProps> = ({
  track,
  isPlaying,
  onPlayPauseToggle,
  onTimeUpdate,
  onEnded,
  isMuted = false,
}) => {
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(track.duration || 0);
  const [volume, setVolume] = useState(0.85);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const youtubePlayerRef = useRef<any>(null);

  const normalizeMediaUrl = (url?: string | null) => {
    if (!url) return '';
    const raw = url.trim();
    if (raw.includes('youtube.com') || raw.includes('youtu.be')) return raw;
    if (raw.includes('karaokeijo-media')) {
      const parts = raw.split('karaokeijo-media/');
      if (parts.length > 1) {
        const sub = parts[parts.length - 1].split('?')[0].replace(/^\/+/, '');
        return resolveMediaUrl(`/karaokeijo-media/${sub}`);
      }
    }
    if (raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('data:')) return raw;
    return resolveMediaUrl(`/karaokeijo-media/${raw.replace(/^\/+/, '')}`);
  };

  const rawMediaUrl = track.media_url || track.streaming_url || track.media_path_or_url || '';
  const mediaUrl = normalizeMediaUrl(rawMediaUrl);
  const rawCoverUrl = track.cover_url || track.cover_image_url || '';
  const coverUrl = normalizeMediaUrl(rawCoverUrl);

  const isYouTube =
    track.media_type === 'youtube' ||
    mediaUrl.includes('youtube.com') ||
    mediaUrl.includes('youtu.be');
  const isVideo = track.media_type === 'local_video' || (!isYouTube && mediaUrl.endsWith('.mp4'));
  const isAudio = !isYouTube && !isVideo;

  // Sync play/pause with HTML5 video
  useEffect(() => {
    if (videoRef.current) {
      if (isPlaying) {
        videoRef.current.play().catch((e) => console.warn('Video auto-play blocked:', e));
      } else {
        videoRef.current.pause();
      }
    }
  }, [isPlaying, isVideo]);

  // Sync play/pause with HTML5 audio
  useEffect(() => {
    if (audioRef.current && isAudio) {
      if (isPlaying) {
        audioRef.current.play().catch((e) => console.warn('Audio auto-play blocked:', e));
      } else {
        audioRef.current.pause();
      }
    }
  }, [isPlaying, isAudio, mediaUrl]);

  // Sync play/pause with YouTube player element
  useEffect(() => {
    if (youtubePlayerRef.current) {
      if (isPlaying) {
        try {
          youtubePlayerRef.current.play?.()?.catch?.((e: any) => console.warn('YouTube auto-play blocked:', e));
        } catch {
          // ignore
        }
      } else {
        try {
          youtubePlayerRef.current.pause?.();
        } catch {
          // ignore
        }
      }
    }
  }, [isPlaying, isYouTube]);

  const handleHtml5TimeUpdate = (e: React.SyntheticEvent<HTMLMediaElement>) => {
    const target = e.currentTarget;
    const curr = target.currentTime;
    const dur = target.duration || track.duration || 0;
    setCurrentTime(curr);
    setDuration(dur);
    onTimeUpdate(curr, dur);
  };

  const handleMediaTimeUpdate = (e: any) => {
    let curr = 0;
    if (typeof e === 'number') {
      curr = e;
    } else if (e?.playedSeconds != null) {
      curr = e.playedSeconds;
    } else if (e?.currentTarget?.currentTime != null) {
      curr = e.currentTarget.currentTime;
    } else if (e?.target?.currentTime != null) {
      curr = e.target.currentTime;
    } else if (youtubePlayerRef.current?.currentTime != null) {
      curr = youtubePlayerRef.current.currentTime;
    }
    const dur = duration || track.duration || 0;
    setCurrentTime(curr);
    onTimeUpdate(curr, dur);
  };

  const handleMediaDuration = (e: any) => {
    let dur = 0;
    if (typeof e === 'number') {
      dur = e;
    } else if (e?.currentTarget?.duration != null) {
      dur = e.currentTarget.duration;
    } else if (e?.target?.duration != null) {
      dur = e.target.duration;
    } else if (track.duration) {
      dur = track.duration;
    }
    if (dur > 0 && !isNaN(dur)) {
      setDuration(dur);
    }
  };

  // Periodic ticker to ensure lyrics advance smoothly even if player events lag
  useEffect(() => {
    if (!isPlaying || !isYouTube) return;
    const interval = setInterval(() => {
      const node = youtubePlayerRef.current;
      if (node) {
        const t = typeof node.currentTime === 'number'
          ? node.currentTime
          : typeof node.getCurrentTime === 'function'
          ? node.getCurrentTime()
          : null;
        if (typeof t === 'number' && t >= 0) {
          setCurrentTime(t);
          onTimeUpdate(t, duration || track.duration || 0);
        }
      }
    }, 200);
    return () => clearInterval(interval);
  }, [isPlaying, isYouTube, duration, track.duration, onTimeUpdate]);

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const Player = ReactPlayer as any;

  return (
    <div className="relative w-full h-full flex flex-col justify-center items-center overflow-hidden bg-slate-950">
      {/* 1. YOUTUBE PLAYER */}
      {isYouTube && (
        <div className={`absolute inset-0 w-full h-full opacity-90 scale-105 filter brightness-90 transition-opacity ${currentTime > 0 && isPlaying ? 'pointer-events-none' : 'pointer-events-auto'}`}>
          <Player
            ref={youtubePlayerRef}
            src={mediaUrl}
            url={mediaUrl}
            playing={isPlaying}
            autoPlay={true}
            muted={isMuted}
            volume={volume}
            width="100%"
            height="100%"
            playsInline
            onPlay={() => {
              if (!isPlaying) onPlayPauseToggle();
            }}
            onPause={() => {
              if (isPlaying) onPlayPauseToggle();
            }}
            onTimeUpdate={handleMediaTimeUpdate}
            onProgress={handleMediaTimeUpdate}
            onDurationChange={handleMediaDuration}
            onDuration={handleMediaDuration}
            onEnded={onEnded}
            onError={(err: any) => console.error('YouTube Player Error:', err)}
            config={{
              youtube: {
                origin: typeof window !== 'undefined' ? window.location.origin : undefined,
                enablejsapi: 1,
                playerVars: {
                  autoplay: 1,
                  origin: typeof window !== 'undefined' ? window.location.origin : undefined,
                  enablejsapi: 1,
                  controls: 0,
                  modestbranding: 1,
                  rel: 0,
                  showinfo: 0,
                  iv_load_policy: 3,
                },
              },
            }}
          />
        </div>
      )}

      {/* 2. LOCAL VIDEO PLAYER (<video>) */}
      {isVideo && (
        <div className="absolute inset-0 w-full h-full flex items-center justify-center bg-black">
          <video
            ref={videoRef}
            src={mediaUrl}
            muted={isMuted}
            className="w-full h-full object-contain"
            onTimeUpdate={handleHtml5TimeUpdate}
            onEnded={onEnded}
            onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
            playsInline
          />
        </div>
      )}

      {/* 3. LOCAL AUDIO PLAYER (<audio> + Dynamic Album Art & Ambient Visuals) */}
      {isAudio && (
        <>
          <audio
            ref={audioRef}
            src={mediaUrl}
            autoPlay={isPlaying}
            muted={isMuted}
            playsInline
            onPlay={() => {
              if (!isPlaying) onPlayPauseToggle();
            }}
            onPause={() => {
              if (isPlaying) onPlayPauseToggle();
            }}
            onTimeUpdate={handleHtml5TimeUpdate}
            onEnded={onEnded}
            onLoadedMetadata={(e) => {
              const dur = e.currentTarget.duration;
              if (dur && !isNaN(dur) && dur > 0) setDuration(dur);
            }}
            onError={(e) => {
              console.error('Audio playback error on URL:', mediaUrl, e);
            }}
          />

          {/* Dynamic Fullscreen Ambient Artwork & Visualizer Background */}
          <div className="absolute inset-0 flex items-center justify-center overflow-hidden pointer-events-none select-none">
            {coverUrl ? (
              <>
                {/* Full-bleed ambient blur cover */}
                <img
                  src={coverUrl}
                  alt={track.title}
                  className="absolute inset-0 w-full h-full object-cover filter blur-3xl scale-125 opacity-35 brightness-75 transition-opacity duration-1000"
                />
                <div className="absolute inset-0 bg-brand-bg-deep/60 backdrop-blur-md" />
              </>
            ) : (
              <>
                <div className="absolute w-[700px] h-[700px] rounded-full bg-gradient-to-tr from-brand-purple/30 via-pink-600/20 to-brand-yellow/20 blur-[120px] animate-pulse-subtle" />
                <div className="absolute inset-0 bg-brand-bg-deep/80" />
              </>
            )}

            {/* Floating Album Art Sleeve & Spinning Vinyl Composition */}
            <div
              onClick={onPlayPauseToggle}
              className="relative z-0 flex flex-col items-center justify-center opacity-60 hover:opacity-100 transition-opacity duration-300 cursor-pointer pointer-events-auto"
              title="Clique no encarte para pausar ou reproduzir"
            >
              <div className="relative flex items-center justify-center">
                {/* Vinyl Record that spins and smoothly emerges from behind sleeve */}
                <div
                  className={`w-64 h-64 md:w-80 md:h-80 rounded-full border-8 border-slate-900/90 bg-gradient-to-br from-neutral-900 via-neutral-950 to-black shadow-2xl flex items-center justify-center transition-transform duration-1000 ${
                    isPlaying ? 'translate-x-16 md:translate-x-24 animate-spin' : 'translate-x-0'
                  }`}
                  style={{ animationDuration: '14s' }}
                >
                  {/* Vinyl Grooves */}
                  <div className="absolute inset-4 rounded-full border border-neutral-800/60 pointer-events-none" />
                  <div className="absolute inset-8 rounded-full border border-neutral-800/40 pointer-events-none" />
                  <div className="absolute inset-12 rounded-full border border-neutral-800/30 pointer-events-none" />

                  {/* Vinyl Center Label */}
                  <div className="w-24 h-24 md:w-28 md:h-28 rounded-full border-4 border-neutral-800 bg-brand-surface flex items-center justify-center overflow-hidden shadow-inner">
                    {coverUrl ? (
                      <img src={coverUrl} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-tr from-brand-yellow to-brand-orange flex items-center justify-center">
                        <Disc3 className="w-10 h-10 text-brand-bg-deep" />
                      </div>
                    )}
                    {/* Spindle hole */}
                    <div className="absolute w-4 h-4 rounded-full bg-neutral-950 border border-neutral-700" />
                  </div>
                </div>

                {/* Album Jacket / Cover Sleeve (Front) */}
                <div className="relative z-10 w-64 h-64 md:w-80 md:h-80 rounded-2xl overflow-hidden bg-brand-surface/90 border-2 border-brand-yellow/30 shadow-[0_20px_60px_rgba(0,0,0,0.8)] -translate-x-12 md:-translate-x-16">
                  {coverUrl ? (
                    <img
                      src={coverUrl}
                      alt={track.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-brand-purple/70 via-brand-surface to-brand-bg-deep flex flex-col items-center justify-center p-6 text-center">
                      <div className="w-16 h-16 rounded-2xl bg-brand-yellow/20 border border-brand-yellow/40 flex items-center justify-center mb-4">
                        <Music className="w-8 h-8 text-brand-yellow" />
                      </div>
                      <span className="text-white font-black text-lg line-clamp-2">{track.title}</span>
                      <span className="text-brand-muted text-xs font-semibold mt-1">{track.artist}</span>
                    </div>
                  )}
                  {/* Subtle glossy sheen overlay */}
                  <div className="absolute inset-0 bg-gradient-to-tr from-black/40 via-transparent to-white/10 pointer-events-none" />
                </div>
              </div>

              {/* Animated Audio Equalizer Bars */}
              <div className="flex items-center gap-1.5 mt-6">
                {[40, 75, 55, 90, 65, 80, 50, 95, 70, 85, 60, 90, 45].map((h, i) => (
                  <span
                    key={i}
                    className={`w-1 rounded-full bg-brand-yellow/70 transition-all ${
                      isPlaying ? 'animate-pulse' : 'h-2'
                    }`}
                    style={{
                      height: isPlaying ? `${Math.max(8, h * 0.35)}px` : '4px',
                      animationDelay: `${i * 120}ms`,
                      animationDuration: '600ms',
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Subtle Bottom Controls Bar overlay */}
      <div className="absolute bottom-4 left-6 right-6 z-30 flex items-center justify-between px-6 py-3 rounded-2xl glass-panel text-slate-300 transition-opacity hover:opacity-100 opacity-60">
        <div className="flex items-center gap-4">
          <button
            onClick={onPlayPauseToggle}
            className="p-2.5 rounded-xl bg-pink-600 hover:bg-pink-500 text-white shadow-lg transition-transform active:scale-95 cursor-pointer"
            title={isPlaying ? 'Pausar' : 'Reproduzir'}
          >
            {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current ml-0.5" />}
          </button>

          <div className="flex items-center gap-2 text-sm font-medium tracking-wide">
            <span className="text-white font-mono">{formatTime(currentTime)}</span>
            <span className="text-slate-500">/</span>
            <span className="text-slate-400 font-mono">{formatTime(duration)}</span>
          </div>

          <div className="hidden sm:flex items-center gap-2 px-3 py-1 rounded-lg bg-slate-800/60 border border-slate-700/50 text-xs text-slate-400">
            <Radio className="w-3.5 h-3.5 text-pink-400 animate-pulse" />
            <span className="uppercase tracking-wider font-semibold">
              {isYouTube ? 'YouTube Stream' : isVideo ? 'Vídeo Local' : 'Áudio Master'}
            </span>
          </div>
        </div>

        {/* Volume & Audio Type Indicator */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => setVolume((v) => (v > 0 ? 0 : 0.85))}
            className="p-1.5 text-slate-400 hover:text-white transition-colors"
          >
            {volume === 0 || isMuted ? <VolumeX className="w-5 h-5 text-red-400" /> : <Volume2 className="w-5 h-5" />}
          </button>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={isMuted ? 0 : volume}
            onChange={(e) => setVolume(parseFloat(e.target.value))}
            className="w-20 accent-pink-500 cursor-pointer h-1.5 bg-slate-700 rounded-lg appearance-none"
          />
        </div>
      </div>
    </div>
  );
};
