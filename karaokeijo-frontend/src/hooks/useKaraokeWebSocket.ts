import { useEffect, useRef, useState, useCallback } from 'react';
import { apiUrl, getWsUrl, SERVER_URL_CHANGED_EVENT } from '../config/api';
import type {
  QueueItemPayload,
  LeaderboardItem,
  VotingOption,
  RoundScorePayload,
  SessionSettings,
  GameState,
  GameSession,
  OpenScoringPayload,
  ScoreResultPayload,
  QuizQuestionPayload,
  QuizResultPayload,
  GameOverPayload,
} from '../types';

export interface UseKaraokeWebSocketReturn {
  isConnected: boolean;
  gameState: GameState;
  session: GameSession | null;
  currentTrack: QueueItemPayload | null;
  settings: SessionSettings;
  votingOptions: VotingOption[];
  leaderboard: LeaderboardItem[];
  latestRoundScore: RoundScorePayload | null;
  openScoring: OpenScoringPayload | null;
  scoreVotesCount: number;
  scoreResult: ScoreResultPayload | null;
  quizQuestion: QuizQuestionPayload | null;
  quizResult: QuizResultPayload | null;
  gameOverData: GameOverPayload | null;
  isVotingOpen: boolean;
  isScoreModalOpen: boolean;
  setIsScoreModalOpen: (open: boolean) => void;
  sendPing: () => void;
  advanceNextTrack: () => Promise<void>;
  finishCurrentTrack: () => Promise<void>;
  closeScoringAndAdvance: () => Promise<void>;
  finishQuizAndAdvance: () => Promise<void>;
  restartSession: () => Promise<void>;
  refreshState: () => Promise<void>;
}

export function useKaraokeWebSocket(
  token?: string | null,
  clientType: 'player' | 'mobile' = 'player'
): UseKaraokeWebSocketReturn {
  const [isConnected, setIsConnected] = useState(false);
  const [gameState, setGameState] = useState<GameState>('idle');
  const [session, setSession] = useState<GameSession | null>(null);
  const [currentTrack, setCurrentTrack] = useState<QueueItemPayload | null>(null);
  const [settings, setSettings] = useState<SessionSettings>({
    selection_mode: 'random',
    is_voting_active: false,
  });
  const [votingOptions, setVotingOptions] = useState<VotingOption[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardItem[]>([]);
  const [latestRoundScore, setLatestRoundScore] = useState<RoundScorePayload | null>(null);

  // Scoring & Quiz & GameOver specific states
  const [openScoring, setOpenScoring] = useState<OpenScoringPayload | null>(null);
  const [scoreVotesCount, setScoreVotesCount] = useState<number>(0);
  const [scoreResult, setScoreResult] = useState<ScoreResultPayload | null>(null);
  const [quizQuestion, setQuizQuestion] = useState<QuizQuestionPayload | null>(null);
  const [quizResult, setQuizResult] = useState<QuizResultPayload | null>(null);
  const [gameOverData, setGameOverData] = useState<GameOverPayload | null>(null);

  const [isVotingOpen, setIsVotingOpen] = useState(false);
  const [isScoreModalOpen, setIsScoreModalOpen] = useState(false);

  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);
  const pingIntervalRef = useRef<number | null>(null);
  const connectRef = useRef<(() => void) | null>(null);

  // Manual REST sync to ensure initial state is up to date
  const refreshState = useCallback(async () => {
    try {
      // 1. Fetch session info
      const sessRes = await fetch(apiUrl('/api/player/session'));
      if (sessRes.ok) {
        const sessData: GameSession = await sessRes.json();
        setSession(sessData);
        if (sessData.state) {
          setGameState(sessData.state);
        }
      }

      // 2. Fetch current track
      const trackRes = await fetch(apiUrl('/api/player/current-track'));
      if (trackRes.ok) {
        const trackData = await trackRes.json();
        if (trackData.status === 'playing' && trackData.track) {
          setCurrentTrack(trackData.track);
        } else {
          setCurrentTrack(null);
        }
      }

      // 3. Fetch settings & voting options
      const optRes = await fetch(apiUrl('/api/player/voting-options'));
      if (optRes.ok) {
        const optData = await optRes.json();
        setSettings({
          selection_mode: optData.selection_mode || 'random',
          is_voting_active: !!optData.is_voting_active,
        });
        setIsVotingOpen(!!optData.is_voting_active);
        setVotingOptions(optData.options || []);
      }

      // 4. Fetch leaderboard
      const lbRes = await fetch(apiUrl('/api/player/leaderboard'));
      if (lbRes.ok) {
        const lbData = await lbRes.json();
        setLeaderboard(lbData);
      }

      // 5. If in quiz state, fetch active question
      const quizRes = await fetch(apiUrl('/api/player/current-quiz'));
      if (quizRes.ok) {
        const qData = await quizRes.json();
        if (qData) {
          setQuizQuestion(qData);
        }
      }
    } catch (err) {
      console.warn('Erro ao carregar estado inicial via REST:', err);
    }
  }, []);

  const connect = useCallback(() => {
    if (socketRef.current && (socketRef.current.readyState === WebSocket.OPEN || socketRef.current.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const effectiveToken = token || (clientType === 'player' ? 'PLAYER' : '');
    const wsUrl = getWsUrl(
      `/ws/session?token=${encodeURIComponent(effectiveToken)}&client_type=${clientType}`
    );

    const ws = new WebSocket(wsUrl);
    socketRef.current = ws;

    ws.onopen = () => {
      setIsConnected(true);
      console.log(`⚡ WebSocket conectado como ${clientType} (${effectiveToken || 'anônimo'})`);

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
            if (data.session) {
              setSession(data.session);
              if (data.session.state) setGameState(data.session.state);
            }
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

          case 'STATE_CHANGE':
            if (data.current_state) {
              setGameState(data.current_state);
            }
            if (data.songs_played_count !== undefined) {
              setSession((prev) => prev ? {
                ...prev,
                state: data.current_state,
                songs_played_count: data.songs_played_count,
                total_songs_limit: data.total_songs_limit ?? prev.total_songs_limit,
              } : null);
            }
            if (data.current_state === 'song_selection' || data.current_state === 'idle') {
              setQuizQuestion(null);
              setQuizResult(null);
              setOpenScoring(null);
              setScoreResult(null);
            }
            break;

          case 'TRACK_STARTED':
            setGameState('playing');
            setIsScoreModalOpen(false);
            setIsVotingOpen(false);
            setScoreResult(null);
            setQuizQuestion(null);
            setQuizResult(null);
            if (data.track) {
              setCurrentTrack({
                queue_item_id: data.queue_item_id,
                status: 'playing',
                participant: data.singer || { id: 0, name: 'Cantor(a)' },
                track: data.track,
              });
            }
            break;

          case 'TRACK_CHANGED':
            setCurrentTrack(data);
            setGameState('playing');
            setIsScoreModalOpen(false);
            setIsVotingOpen(false);
            break;

          case 'TRACK_FINISHED':
            // Opens scoring modal or stage
            setIsScoreModalOpen(true);
            break;

          case 'OPEN_SCORING':
            setGameState('scoring_song');
            setOpenScoring(data);
            setScoreVotesCount(0);
            setScoreResult(null);
            setIsScoreModalOpen(false);
            break;

          case 'SCORE_SUBMITTED':
            setLatestRoundScore(data);
            if (data.total_evaluations !== undefined) {
              setScoreVotesCount(data.total_evaluations);
            } else {
              setScoreVotesCount((prev) => prev + 1);
            }
            break;

          case 'SCORE_RESULT':
            setScoreResult(data);
            if (data.total_evaluations !== undefined) {
              setScoreVotesCount(data.total_evaluations);
            }
            break;

          case 'QUIZ_QUESTION':
            setGameState('quiz');
            setQuizQuestion(data);
            setQuizResult(null);
            break;

          case 'QUIZ_RESULT':
            setQuizResult(data);
            break;

          case 'GAME_OVER':
            setGameState('game_over');
            setGameOverData(data);
            if (data.leaderboard) {
              setLeaderboard(data.leaderboard);
            }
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
        connectRef.current?.();
      }, 3000);
    };

    ws.onerror = (err) => {
      console.warn('WebSocket error, disconnecting:', err);
      ws.close();
    };
  }, [token, clientType]);

  connectRef.current = connect;

  useEffect(() => {
    refreshState();
    connect();

    const handleServerUrlChanged = () => {
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
      if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
      if (socketRef.current) {
        socketRef.current.onclose = null;
        socketRef.current.close();
        socketRef.current = null;
      }
      setIsConnected(false);
      refreshState();
      connect();
    };

    window.addEventListener(SERVER_URL_CHANGED_EVENT, handleServerUrlChanged);

    return () => {
      window.removeEventListener(SERVER_URL_CHANGED_EVENT, handleServerUrlChanged);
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
      const res = await fetch(apiUrl('/api/player/next-track'), { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        if (data.action === 'track_started') {
          setCurrentTrack(data.current_track || data.winner);
          setGameState('playing');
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
      // Calls POST /player/track-finished to open scoring state
      const res = await fetch(apiUrl('/player/track-finished'), { method: 'POST' });
      if (res.ok) {
        setGameState('scoring_song');
      }
    } catch (err) {
      console.error('Erro ao finalizar música:', err);
    }
  }, []);

  const closeScoringAndAdvance = useCallback(async () => {
    try {
      const res = await fetch(apiUrl('/api/player/close-scoring'), { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        if (data.status === 'quiz') {
          setGameState('quiz');
        } else if (data.status === 'game_over') {
          setGameState('game_over');
        } else if (data.status === 'song_selection') {
          setGameState('song_selection');
          // Automatically advances to next track if queue exists
          advanceNextTrack();
        }
      }
    } catch (err) {
      console.error('Erro ao consolidar notas e avançar:', err);
    }
  }, [advanceNextTrack]);

  const finishQuizAndAdvance = useCallback(async () => {
    try {
      const res = await fetch(apiUrl('/api/player/quiz-finished'), { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        if (data.status === 'game_over') {
          setGameState('game_over');
        } else {
          setGameState('song_selection');
          advanceNextTrack();
        }
      }
    } catch (err) {
      console.error('Erro ao finalizar quiz:', err);
    }
  }, [advanceNextTrack]);

  const restartSession = useCallback(async () => {
    try {
      const payload = {
        game_mode: session?.game_mode || 'infinite',
        championship_submode: session?.championship_submode || 'music_only',
        total_songs_limit: session?.total_songs_limit || 5,
        selection_mode: session?.selection_mode || 'random',
      };
      await fetch(apiUrl('/api/player/session?reset_scores=true'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      setGameOverData(null);
      setGameState('idle');
      refreshState();
    } catch (err) {
      console.error('Erro ao reiniciar sessão:', err);
    }
  }, [session, refreshState]);

  return {
    isConnected,
    gameState,
    session,
    currentTrack,
    settings,
    votingOptions,
    leaderboard,
    latestRoundScore,
    openScoring,
    scoreVotesCount,
    scoreResult,
    quizQuestion,
    quizResult,
    gameOverData,
    isVotingOpen,
    isScoreModalOpen,
    setIsScoreModalOpen,
    sendPing,
    advanceNextTrack,
    finishCurrentTrack,
    closeScoringAndAdvance,
    finishQuizAndAdvance,
    restartSession,
    refreshState,
  };
}
