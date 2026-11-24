export type MediaType = 'local_audio' | 'local_video' | 'youtube';
export type QueueStatus = 'pending' | 'playing' | 'finished';
export type SelectionMode = 'random' | 'voting';

export type GameState =
  | 'idle'
  | 'song_selection'
  | 'playing'
  | 'scoring_song'
  | 'quiz'
  | 'game_over';

export type GameMode = 'infinite' | 'championship';
export type ChampionshipSubmode = 'music_only' | 'music_quiz';

export interface Participant {
  id: number;
  name: string;
  session_id: string;
  token?: string;
  score_music?: number;
  score_quiz?: number;
  bonus_consensus?: number;
  total_score?: number;
  is_active: boolean;
  created_at?: string;
}

export interface Track {
  id: number;
  owner_id?: string | null;
  is_public_library?: boolean;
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

export type AppMode = 'saas' | 'home';
export type SubscriptionStatus = 'trialing' | 'active' | 'grace_period' | 'expired' | 'canceled';
export type PlanType = 'trial' | 'one_time' | 'recurring';

export interface AuthUser {
  id: string | null;
  email: string;
  full_name: string;
  is_superadmin: boolean;
  subscription_status: SubscriptionStatus;
  plan_type: PlanType;
  current_period_end?: string | null;
  grace_period_end?: string | null;
  stripe_customer_id?: string | null;
  gateway_customer_id?: string | null;
  created_at?: string | null;
  app_mode: AppMode;
  days_remaining: number;
  grace_days_remaining: number;
  in_grace_period: boolean;
  is_subscription_valid: boolean;
}

export interface BillingPlan {
  id: 'trial' | 'single_pass' | 'pro_recurring' | string;
  name: string;
  description: string;
  plan_type: PlanType;
  checkout_mode?: 'payment' | 'subscription' | null;
  price_cents: number;
  currency: string;
  billing_interval?: string | null;
  duration_days: number;
  grace_period_days: number;
  requires_credit_card: boolean;
  benefits: string[];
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
  score_music?: number;
  score_quiz?: number;
  bonus_consensus?: number;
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

export interface GameSession {
  id: number;
  is_active: boolean;
  game_mode: GameMode;
  championship_submode?: ChampionshipSubmode | null;
  total_songs_limit: number;
  songs_played_count: number;
  selection_mode: SelectionMode;
  state: GameState;
  current_track_id?: number | null;
  current_queue_item_id?: number | null;
  current_question_id?: number | null;
}

export interface ConsensusWinner {
  participant_id: number;
  name: string;
  submitted_score: number;
  diff_from_median: number;
  bonus_awarded: number;
}

export interface ScoreResultPayload {
  queue_item_id: number;
  track_title: string;
  singer_id: number;
  singer_name: string;
  median_score: number;
  total_evaluations: number;
  raw_scores: number[];
  consensus_bonus_winners: ConsensusWinner[];
  bonus_points_awarded: number;
  timestamp: string;
}

export interface OpenScoringPayload {
  queue_item_id: number;
  track_id?: number;
  track_title: string;
  artist: string;
  singer_id: number;
  singer_name: string;
  min_score?: number;
  max_score?: number;
  duration_seconds: number;
  timestamp?: string;
}

export interface QuizQuestionPayload {
  question_id: number;
  question: string;
  options: string[];
  difficulty: string;
  category: string;
  time_limit_seconds: number;
  timestamp?: string;
}

export interface FastestParticipant {
  id: number;
  name: string;
  points: number;
  response_time_ms?: number | null;
}

export interface QuizResultPayload {
  question_id: number;
  correct_option_index: number;
  correct_option_text: string;
  fastest_participant?: FastestParticipant | null;
  scores_update?: Array<{
    participant_id: number;
    name: string;
    score_quiz: number;
    total_score: number;
  }>;
  timestamp?: string;
}

export interface GameOverPayload {
  session_id: number;
  champion: LeaderboardItem;
  podium: LeaderboardItem[];
  total_songs_played: number;
  leaderboard: LeaderboardItem[];
  session_summary?: {
    game_mode: string;
    championship_submode?: string | null;
    total_songs_limit: number;
    songs_played_count: number;
  };
  timestamp?: string;
}

export interface WebSocketMessage {
  event: string;
  data: any;
}

export interface QuizQuestionItem {
  id: number;
  question: string;
  options: string[];
  correct_option_index: number;
  difficulty: 'easy' | 'medium' | 'hard' | string;
  category: string;
  is_manual: boolean;
  ai_reviewed?: boolean;
  created_at?: string;
}

export interface QuizQuestionInput {
  id?: number;
  question: string;
  options: string[];
  correct_option_index: number;
  original_question?: string;
  original_options?: string[];
  category?: string;
  difficulty?: string;
}

export interface QuizQuestionOutput {
  id?: number;
  question: string;
  options: string[];
  correct_option_index: number;
  explanation?: string;
  category?: string;
}

export interface QuizComparisonItem {
  id?: number;
  applied: boolean;
  before: QuizQuestionInput;
  after: QuizQuestionOutput;
}

export interface QuizAICorrectRequest {
  question_ids?: number[];
  single_question?: QuizQuestionInput;
  auto_apply?: boolean;
}

export interface QuizAICorrectResponse {
  success: boolean;
  auto_applied: boolean;
  total_processed: number;
  items: QuizComparisonItem[];
  message: string;
}

export interface QuizBatchAICleanRequest {
  batch_size?: number;
  max_questions?: number;
  delay_between_batches?: number;
}

export interface QuizBatchAICleanResponse {
  total_found: number;
  total_cleaned: number;
  remaining_unreviewed: number;
  message: string;
  items?: QuizComparisonItem[];
}

export interface QuizQuestionFormData {
  question: string;
  options: string[];
  correct_option_index: number;
  difficulty: string;
  category: string;
}

export interface ExternalQuizFetchRequest {
  amount: number;
  category?: string;
  difficulty?: string;
  translate?: boolean;
  target_lang?: string;
}

export interface ExternalQuizFetchResponse {
  imported_count: number;
  source: string;
  message: string;
  questions?: QuizQuestionItem[];
}

export interface QuizTranslateRequest {
  target_lang: string;
  source_lang?: string;
  question_ids?: number[];
  batch_size?: number;
}

export interface QuizTranslateResponse {
  translated_count: number;
  target_lang: string;
  message: string;
  questions?: QuizQuestionItem[];
}

export interface QuizCategoryItem {
  id: string;
  name_en: string;
  name_pt: string;
}

export interface QuizStoredCategoryItem {
  category: string;
  count: number;
}

