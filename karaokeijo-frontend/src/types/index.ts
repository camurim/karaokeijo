export type MediaType = 'local_audio' | 'local_video' | 'youtube';
export type QueueStatus = 'pending' | 'playing' | 'finished';
export type SelectionMode = 'random' | 'voting';

export interface Participant {
  id: number;
  name: string;
  session_id: string;
  token?: string;
  is_active: boolean;
  created_at?: string;
}

export interface Track {
  id: number;
  title: string;
  artist: string;
  media_type: MediaType;
  media_path_or_url?: string;
  media_url?: string;
  streaming_url?: string;
  cover_image_url?: string | null;
  cover_url?: string | null;
  lyrics_lrc?: string | null;
  duration?: number | null;
}

export interface QueueItemPayload {
  queue_item_id: number;
  status: QueueStatus;
  participant: {
    id: number;
    name: string;
  };
  track: Track;
  added_at?: string;
}

export interface VotingOption {
  queue_item_id: number;
  track_id: number;
  title: string;
  artist: string;
  participant_id: number;
  participant_name: string;
  votes: number;
}

export interface LeaderboardItem {
  rank: number;
  participant_id: number;
  name: string;
  is_active: boolean;
  songs_performed: number;
  total_evaluations: number;
  average_score: number;
  total_points: number;
}

export interface RoundScorePayload {
  score_id: number;
  queue_item_id: number;
  singer_id: number;
  evaluator_id: number;
  score_value: number;
  current_round_average: number;
  total_evaluations: number;
}

export interface SessionSettings {
  selection_mode: SelectionMode;
  is_voting_active: boolean;
}

export interface WebSocketMessage {
  event: string;
  data: any;
}
