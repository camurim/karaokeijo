import React, { useEffect, useMemo, useRef } from 'react';
import { Music, Sparkles } from 'lucide-react';
import { parseLrc, findActiveLrcIndex, type LrcLine } from '../../utils/lrcParser';

interface KaraokeLyricsProps {
  lyricsLrc?: string | null;
  currentTime: number;
}

export const KaraokeLyrics: React.FC<KaraokeLyricsProps> = ({ lyricsLrc, currentTime }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const activeLineRef = useRef<HTMLDivElement | null>(null);

  // Parse lyrics memoized
  const lines: LrcLine[] = useMemo(() => {
    return parseLrc(lyricsLrc);
  }, [lyricsLrc]);

  // Find active line index based on playback time
  const activeIndex = useMemo(() => {
    return findActiveLrcIndex(lines, currentTime);
  }, [lines, currentTime]);

  // Auto-scroll to center the active lyric line smoothly
  useEffect(() => {
    if (activeLineRef.current) {
      activeLineRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [activeIndex]);

  if (!lyricsLrc || lines.length === 0) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center text-center p-8 z-20">
        <div className="p-8 rounded-3xl glass-panel-accent border border-brand-yellow/30 max-w-lg animate-pulse-subtle shadow-2xl">
          <Music className="w-16 h-16 text-brand-yellow mx-auto mb-4 animate-bounce" />
          <h3 className="text-2xl font-black text-brand-light mb-2">Faixa Instrumental ou Sem Letra</h3>
          <p className="text-brand-muted text-sm font-medium">
            Solte a voz e comande o show com a galera! 🧀🎤
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full overflow-y-auto no-scrollbar flex flex-col items-center py-[35vh] px-8 z-20 pointer-events-none select-none"
    >
      <div className="w-full max-w-4xl flex flex-col items-center gap-6 text-center">
        {lines.map((line, index) => {
          const isActive = index === activeIndex;
          const isPast = index < activeIndex;
          const isNext = index === activeIndex + 1;
          const isFar = Math.abs(index - activeIndex) > 3;

          return (
            <div
              key={line.id}
              ref={isActive ? activeLineRef : null}
              className={`transition-all duration-300 transform font-bold tracking-wide ${
                isActive
                  ? 'text-4xl md:text-5xl lg:text-6xl font-black text-brand-yellow scale-110 py-3 drop-shadow-[0_0_15px_rgba(255,200,0,0.65)] karaoke-glow-yellow'
                  : isNext
                  ? 'text-2xl md:text-3xl text-white/90 opacity-90 scale-100 drop-shadow-sm'
                  : isPast
                  ? 'text-xl md:text-2xl text-brand-muted/40 opacity-40 scale-95'
                  : isFar
                  ? 'text-lg text-brand-muted/20 opacity-20 scale-90'
                  : 'text-xl md:text-2xl text-brand-muted/60 opacity-60 scale-95'
              }`}
            >
              <div className="flex items-center justify-center gap-3">
                {isActive && (
                  <Sparkles className="w-6 h-6 md:w-8 md:h-8 text-brand-orange animate-spin" style={{ animationDuration: '5s' }} />
                )}
                <span>{line.text}</span>
                {isActive && (
                  <Sparkles className="w-6 h-6 md:w-8 md:h-8 text-brand-yellow animate-spin" style={{ animationDuration: '5s' }} />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
