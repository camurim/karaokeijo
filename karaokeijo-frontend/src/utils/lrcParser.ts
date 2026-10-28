export interface LrcLine {
  id: number;
  time: number; // in seconds
  text: string;
}

/**
 * Parses raw LRC string into a sorted list of timed lyric lines.
 */
export function parseLrc(lrcContent?: string | null): LrcLine[] {
  if (!lrcContent || typeof lrcContent !== 'string') {
    return [];
  }

  const lines = lrcContent.split(/\r?\n/);
  const timeRegex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;
  const parsed: LrcLine[] = [];
  let idCounter = 1;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    // Skip metadata tags like [ti:Title], [ar:Artist], [al:Album], [length:04:12]
    if (/^\[(ti|ar|al|au|length|by|offset|re|ve):/i.test(trimmed)) {
      continue;
    }

    // Find all timestamp matches in this line
    const matches = Array.from(trimmed.matchAll(timeRegex));
    if (matches.length === 0) continue;

    // Clean text by stripping out all timestamp tags
    const text = trimmed.replace(timeRegex, '').trim();

    for (const match of matches) {
      const minutes = parseInt(match[1], 10);
      const seconds = parseInt(match[2], 10);
      let millis = 0;

      if (match[3]) {
        // Handle 2-digit (.xx -> centiseconds) or 3-digit (.xxx -> milliseconds)
        const fracStr = match[3];
        millis = fracStr.length === 2 ? parseInt(fracStr, 10) * 10 : parseInt(fracStr.padEnd(3, '0').slice(0, 3), 10);
      }

      const totalSeconds = minutes * 60 + seconds + millis / 1000;

      parsed.push({
        id: idCounter++,
        time: totalSeconds,
        text: text || '♪', // Use musical note if the timestamp marks an instrumental pause
      });
    }
  }

  // Sort chronologically
  parsed.sort((a, b) => a.time - b.time);

  return parsed;
}

/**
 * Finds the index of the currently active lyric line based on media playback time.
 */
export function findActiveLrcIndex(lines: LrcLine[], currentTime: number): number {
  if (!lines || lines.length === 0) return -1;
  if (currentTime < lines[0].time) return -1;

  for (let i = lines.length - 1; i >= 0; i--) {
    if (currentTime >= lines[i].time) {
      return i;
    }
  }

  return 0;
}
