import { useEffect, useRef, useState, useCallback } from 'react';
import type {
  QueueItemPayload,
  LeaderboardItem,
  VotingOption,
  RoundScorePayload,
  SessionSettings,
} from '../types';

export interface UseKaraokeWebSocketReturn {
  isConnected: boolean;
  currentTrack: QueueItemPayload | null;
  settings: SessionSettings;
  votingOptions: VotingOption[];
  leaderboard: LeaderboardItem[];
  latestRoundScore: RoundScorePayload | null;
  isVotingOpen: boolean;
  isScoreModalOpen: boolean;
  setIsScoreModalOpen: (open: boolean) => void;
  sendPing: () => void;
  advanceNextTrack: () => Promise<void>;
  finishCurrentTrack: () => Promise<void>;
  refreshState: () => Promise<void>;
}

export function useKaraokeWebSocket(): UseKaraokeWebSocketReturn {
  const [isConnected, setIsConnected] = useState(false);
  const [currentTrack, setCurrentTrack] = useState<QueueItemPayload | null>(null);
  const [settings, setSettings] = useState<SessionSettings>({
    selection_mode: 'random',
    is_voting_active: false,
  });
  const [votingOptions, setVotingOptions] = useState<VotingOption[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardItem[]>([]);
  const [latestRoundScore, setLatestRoundScore] = useState<RoundScorePayload | null>(null);
  const [isVotingOpen, setIsVotingOpen] = useState(false);
  const [isScoreModalOpen, setIsScoreModalOpen] = useState(false);

  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);
  const pingIntervalRef = useRef<number | null>(null);

  // Manual REST sync to ensure initial state is up to date
  const refreshState = useCallback(async () => {
    try {
      // 1. Fetch current track
      const trackRes = await fetch('/api/player/current-track');
      if (trackRes.ok) {
        const trackData = await trackRes.json();
        if (trackData.status === 'playing' && trackData.track) {
          setCurrentTrack(trackData.track);
        } else {
          setCurrentTrack(null);
        }
      }

      // 2. Fetch settings & voting options
      const optRes = await fetch('/api/player/voting-options');
      if (optRes.ok) {
        const optData = await optRes.json();
        setSettings({
          selection_mode: optData.selection_mode || 'random',
          is_voting_active: !!optData.is_voting_active,
        });
        setIsVotingOpen(!!optData.is_voting_active);
        setVotingOptions(optData.options || []);
      }

      // 3. Fetch leaderboard
      const lbRes = await fetch('/api/player/leaderboard');
      if (lbRes.ok) {
        const lbData = await lbRes.json();
        setLeaderboard(lbData);
      }
    } catch (err) {
      console.warn('Erro ao carregar estado inicial via REST:', err);
    }
  }, []);

  const connect = useCallback(() => {
    if (socketRef.current && (socketRef.current.readyState === WebSocket.OPEN || socketRef.current.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    // Use relative path through Vite proxy, or direct backend port 8000
    const host = window.location.port === '5173' ? `${window.location.hostname}:8000` : window.location.host;
    const wsUrl = `${protocol}//${host}/ws`;

    const ws = new WebSocket(wsUrl);
    socketRef.current = ws;

    ws.onopen = () => {
      setIsConnected(true);
      console.log('⚡ Conectado ao WebSocket do Karaokeijo');

      // Heartbeat ping every 25s
      if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
      pingIntervalRef.current = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'PING' }));
        }
      }, 25000);
    };

    ws.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);
        const { event: eventName, data } = message;

        switch (eventName) {
          case 'INITIAL_STATE':
            if (data.current_track) setCurrentTrack(data.current_track);
            if (data.selection_mode) {
              setSettings((prev) => ({
                ...prev,
                selection_mode: data.selection_mode,
                is_voting_active: !!data.is_voting_active,
              }));
              setIsVotingOpen(!!data.is_voting_active);
            }
            if (data.voting_options) setVotingOptions(data.voting_options);
            if (data.leaderboard) setLeaderboard(data.leaderboard);
            break;

          case 'TRACK_CHANGED':
            setCurrentTrack(data);
            setIsScoreModalOpen(false); // Close previous score modal when new track starts
            setIsVotingOpen(false);
            break;

          case 'TRACK_FINISHED':
            // Prompt score modal or prepare next
            setIsScoreModalOpen(true);
            break;

          case 'VOTING_OPENED':
            setIsVotingOpen(true);
            setSettings((prev) => ({ ...prev, is_voting_active: true }));
            if (data.options) setVotingOptions(data.options);
            break;

          case 'VOTING_CLOSED':
            setIsVotingOpen(false);
            setSettings((prev) => ({ ...prev, is_voting_active: false }));
            break;

          case 'VOTE_REGISTERED':
            setVotingOptions((prev) =>
              prev.map((opt) =>
                opt.queue_item_id === data.queue_item_id
                  ? { ...opt, votes: data.votes_for_item }
                  : opt
              )
            );
            break;

          case 'SCORE_SUBMITTED':
            setLatestRoundScore(data);
            setIsScoreModalOpen(true);
            break;

          case 'LEADERBOARD_UPDATED':
            if (data.leaderboard) setLeaderboard(data.leaderboard);
            break;

          case 'SETTINGS_CHANGED':
            setSettings((prev) => ({
              ...prev,
              selection_mode: data.selection_mode ?? prev.selection_mode,
              is_voting_active: data.is_voting_active ?? prev.is_voting_active,
            }));
            setIsVotingOpen(!!data.is_voting_active);
            break;

          default:
            break;
        }
      } catch (err) {
        console.error('Falha ao processar mensagem do WebSocket:', err);
      }
    };

    ws.onclose = () => {
      setIsConnected(false);
      socketRef.current = null;
      if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);

      // Reconnect attempt in 3s
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = window.setTimeout(() => {
        connect();
      }, 3000);
    };

    ws.onerror = (err) => {
      console.warn('WebSocket error, disconnecting:', err);
      ws.close();
    };
  }, []);

  useEffect(() => {
    refreshState();
    connect();

    return () => {
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
      if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
      if (socketRef.current) {
        socketRef.current.close();
        socketRef.current = null;
      }
    };
  }, [connect, refreshState]);

  const sendPing = useCallback(() => {
    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: 'PING' }));
    }
  }, []);

  const advanceNextTrack = useCallback(async () => {
    try {
      const res = await fetch('/api/player/next-track', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        if (data.action === 'track_started') {
          setCurrentTrack(data.current_track || data.winner);
          setIsScoreModalOpen(false);
        } else if (data.action === 'voting_opened') {
          setIsVotingOpen(true);
          setVotingOptions(data.options || []);
        }
      }
    } catch (err) {
      console.error('Erro ao avançar próxima música:', err);
    }
  }, []);

  const finishCurrentTrack = useCallback(async () => {
    try {
      const res = await fetch('/api/player/finish-track', { method: 'POST' });
      if (res.ok) {
        setIsScoreModalOpen(true);
      }
    } catch (err) {
      console.error('Erro ao finalizar música:', err);
    }
  }, []);

  return {
    isConnected,
    currentTrack,
    settings,
    votingOptions,
    leaderboard,
    latestRoundScore,
    isVotingOpen,
    isScoreModalOpen,
    setIsScoreModalOpen,
    sendPing,
    advanceNextTrack,
    finishCurrentTrack,
    refreshState,
  };
}
