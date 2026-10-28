import React, { useEffect, useRef, useState } from 'react';
import ReactPlayer from 'react-player';
import { Play, Pause, Volume2, VolumeX, Disc3, Radio } from 'lucide-react';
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

  const mediaUrl = track.media_url || track.streaming_url || track.media_path_or_url || '';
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
    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.play().catch((e) => console.warn('Audio auto-play blocked:', e));
      } else {
        audioRef.current.pause();
      }
    }
  }, [isPlaying, isAudio]);

  const handleHtml5TimeUpdate = (e: React.SyntheticEvent<HTMLMediaElement>) => {
    const target = e.currentTarget;
    const curr = target.currentTime;
    const dur = target.duration || track.duration || 0;
    setCurrentTime(curr);
    setDuration(dur);
    onTimeUpdate(curr, dur);
  };

  const handleYouTubeProgress = (state: any) => {
    const played = state?.playedSeconds ?? 0;
    setCurrentTime(played);
    onTimeUpdate(played, duration);
  };

  const handleYouTubeDuration = (dur: number) => {
    setDuration(dur);
  };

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
        <div className="absolute inset-0 w-full h-full pointer-events-none opacity-90 scale-105 filter brightness-90">
          <Player
            ref={youtubePlayerRef}
            url={mediaUrl}
            playing={isPlaying}
            muted={isMuted}
            volume={volume}
            width="100%"
            height="100%"
            onProgress={handleYouTubeProgress}
            onDuration={handleYouTubeDuration}
            onEnded={onEnded}
            config={{
              youtube: {
                playerVars: {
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

      {/* 3. LOCAL AUDIO PLAYER (<audio> + Visualizer Background) */}
      {isAudio && (
        <>
          <audio
            ref={audioRef}
            src={mediaUrl}
            muted={isMuted}
            onTimeUpdate={handleHtml5TimeUpdate}
            onEnded={onEnded}
            onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
          />

          {/* Dynamic Audio Visualizer Background */}
          <div className="absolute inset-0 flex items-center justify-center overflow-hidden pointer-events-none">
            <div className="absolute w-[600px] h-[600px] rounded-full bg-gradient-to-tr from-pink-600/20 via-purple-600/20 to-cyan-500/20 blur-3xl animate-pulse-subtle" />
            
            {/* Spinning Vinyl Record Effect */}
            <div className="relative z-10 flex flex-col items-center justify-center opacity-30">
              <div className={`w-80 h-80 rounded-full border-8 border-slate-800/80 bg-slate-900 shadow-2xl flex items-center justify-center ${isPlaying ? 'animate-spin' : ''}`} style={{ animationDuration: '18s' }}>
                <div className="w-32 h-32 rounded-full border-4 border-pink-500/40 bg-gradient-to-tr from-pink-600 to-indigo-700 flex items-center justify-center shadow-inner">
                  <Disc3 className="w-12 h-12 text-white/80" />
                </div>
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
