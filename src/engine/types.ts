export type Position = 'GK' | 'DEF' | 'MID' | 'FWD';

export type FormationId = '4-3-3' | '4-4-2' | '3-5-2' | '4-2-3-1' | '5-4-1';

export type Mentality = 'defensive' | 'balanced' | 'attacking';
export type Pressing = 'low' | 'medium' | 'high';
export type PassingStyle = 'short' | 'mixed' | 'direct';
export type TacticalApproach = 'balanced' | 'possession' | 'counter' | 'wing_play';

export type TeamTacticPreset =
  | 'balanced'
  | 'attacking'
  | 'defensive'
  | 'possession'
  | 'counter'
  | 'high_press'
  | 'low_block'
  | 'direct_play';

export type PlayerRole =
  | 'goalkeeper'
  | 'center_back'
  | 'fullback'
  | 'defensive_mid'
  | 'central_mid'
  | 'attacking_mid'
  | 'winger'
  | 'striker';

export type DetailedPlayerRole =
  // Goalkeeper
  | 'shot_stopper'
  | 'sweeper_keeper'
  // Center Back
  | 'ball_playing_def'
  | 'stopper'
  | 'cover'
  // Fullback
  | 'defensive_fullback'
  | 'attacking_fullback'
  | 'wing_back'
  // Midfielder
  | 'playmaker'
  | 'box_to_box'
  | 'ball_winner'
  | 'deep_lying'
  // Winger
  | 'winger'
  | 'inside_forward'
  | 'wide_playmaker'
  // Striker
  | 'target_man'
  | 'poacher'
  | 'pressing_forward'
  | 'complete_forward';

export type InstructionAttacking = 'balanced' | 'stay_forward' | 'get_into_box' | 'roam';
export type InstructionDefensive = 'balanced' | 'stay_back' | 'press_more' | 'mark_tighter';
export type InstructionPassing = 'mixed' | 'short' | 'direct';
export type InstructionPositioning = 'hold' | 'roam' | 'stay_wide' | 'cut_inside';

export interface PlayerInstructions {
  attacking: InstructionAttacking;
  defensive: InstructionDefensive;
  passing: InstructionPassing;
  positioning: InstructionPositioning;
}

export interface TacticalSliders {
  defensiveLine: number; // 15 - 90
  pressingIntensity: number; // 15 - 95
  passingTempo: number; // 20 - 95
  passingDirectness: number; // 15 - 90
  attackingWidth: number; // 25 - 95
  defensiveWidth: number; // 25 - 90
  mentality: number; // 20 - 90
  buildUpSpeed: number; // 20 - 95
}

export type CornerRoutine = 'near_post' | 'far_post' | 'short';
export type FreeKickRoutine = 'direct' | 'cross' | 'short';
export type DefensiveSetPieceMarking = 'marking' | 'zonal' | 'mixed';

export interface SetPieceTactics {
  cornerRoutine: CornerRoutine;
  cornerTargetId?: string;
  cornerTakerId?: string;
  freeKickRoutine: FreeKickRoutine;
  freeKickTakerId?: string;
  penaltyTakerId?: string;
  penaltyBackupId?: string;
  defensiveMarking: DefensiveSetPieceMarking;
}

export type RelationshipStatus = 'compatible' | 'neutral' | 'conflict';

export interface PlayerRelationship {
  playerAId: string;
  playerBId: string;
  status: RelationshipStatus;
  matchesTogether: number;
  note: string;
}

export type DevelopmentTrend = 'rising' | 'steady' | 'declining';

export type MatchPreparationFocus =
  | 'attacking'
  | 'defensive'
  | 'possession'
  | 'set_pieces'
  | 'fitness'
  | 'pressing'
  | 'counter_attack';

export type WeatherCondition = 'clear' | 'rain' | 'windy' | 'humid';
export type InjurySeverity = 'minor' | 'moderate' | 'serious';

export type EmblemShape = 'shield' | 'crest' | 'diamond' | 'banner';

export type LeagueId = 'premier-league' | 'laliga';

export interface PlayerAttributes {
  pac: number; // Pace
  sho: number; // Shooting
  pas: number; // Passing
  dri: number; // Dribbling
  def: number; // Defending
  phy: number; // Physicality
}

export interface Player {
  id: string;
  name: string;
  nationality: string;
  age: number;
  position: Position;
  ovr: number;
  stamina: number; // 0 - 100
  fitness?: number; // 0 - 100 physical readiness
  fatigue?: number; // 0 - 100 accumulated workload (higher = more tired)
  matchSharpness?: number; // 0 - 100 match rhythm
  recovery?: number; // 0 - 100 recovery rate
  leadership?: number; // 40 - 95
  potential?: number; // OVR ceiling
  trainingProgress?: number; // 0 - 100
  developmentTrend?: DevelopmentTrend;
  attributeDeltas?: Partial<Record<keyof PlayerAttributes, number>>;
  preferredRole?: DetailedPlayerRole;
  matchesMissedInRow?: number;
  morale: number; // 0 - 100
  lastMoraleDelta?: number;
  lastMoraleSource?: 'match' | 'press' | 'squad';
  value: number; // in EUR (e.g. 4_500_000)
  wage: number; // weekly EUR
  contractYears: number;
  yellowCards: number;
  suspendedMatches: number;
  injuredMatches?: number;
  injuryType?: string;
  goals: number;
  assists: number;
  appearances: number;
  cleanSheets: number;
  attributes: PlayerAttributes;
  formHistory: number[]; // last 5 match ratings (6.0 - 9.5)
}

export interface Tactics {
  formation: FormationId;
  mentality: Mentality;
  pressing: Pressing;
  passing: PassingStyle;
  approach?: TacticalApproach;
  preset?: TeamTacticPreset;
  sliders?: TacticalSliders;
  slotRoles?: Record<number, DetailedPlayerRole>;
  slotInstructions?: Record<number, PlayerInstructions>;
  captainId?: string;
  setPieces?: SetPieceTactics;
}

export interface Club {
  id: string;
  name: string;
  shortName: string;
  city: string;
  stadium: string;
  primaryColor: string;
  secondaryColor: string;
  emblemShape: EmblemShape;
  budget: number;
  reputation: number; // 60 - 95
  targetRank: number;
  description: string;
  tactics: Tactics;
  lineupIds: string[]; // 11 player IDs matching formation slots
  players: Player[];
  relationships?: PlayerRelationship[];
  lastLineupIds?: string[];
  lineupStability?: number; // 0 - 100 continuity score
}

export interface TransferListing {
  id: string;
  player: Player;
  sellerClubId: string | null; // null = Free Agent
  sellerClubName: string;
  askingPrice: number;
  isFreeAgent: boolean;
}

export interface Fixture {
  id: string;
  week: number; // 1 - 38
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeGoals: number;
  awayGoals: number;
  events: MatchEvent[];
}

export type MatchEventType =
  | 'kickoff'
  | 'goal'
  | 'save'
  | 'miss'
  | 'key_pass'
  | 'tackle'
  | 'interception'
  | 'dribble'
  | 'foul'
  | 'corner'
  | 'free_kick'
  | 'offside'
  | 'yellow'
  | 'red'
  | 'injury'
  | 'var'
  | 'sub'
  | 'halftime'
  | 'fulltime'
  | 'chance';

export type VarIncidentCategory =
  | 'goal_check'
  | 'penalty_check'
  | 'red_card_check'
  | 'mistaken_identity';

export type VarDecisionType =
  | 'GOAL_AWARDED'
  | 'GOAL_DISALLOWED'
  | 'PENALTY_AWARDED'
  | 'NO_PENALTY'
  | 'RED_CARD'
  | 'NO_RED_CARD'
  | 'MISTAKEN_IDENTITY_FIXED';

export interface VarReviewState {
  id: string;
  minute: number;
  category: VarIncidentCategory;
  categoryLabel: string;
  infractionLabel: string;
  team: 'home' | 'away';
  subjectPlayerId?: string;
  subjectPlayerName: string;
  assistPlayerId?: string;
  correctPlayerId?: string;
  correctPlayerName?: string;
  initialCallText: string;
  decision: VarDecisionType;
  decisionHeadline: string;
  decisionDetail: string;
  requiresOnFieldReview: boolean;
}

export interface MatchEvent {
  id: string;
  minute: number;
  team: 'home' | 'away' | 'neutral';
  type: MatchEventType;
  text: string;
  playerId?: string;
  assistPlayerId?: string;
  severity?: InjurySeverity;
  roleTag?: string;
}

export interface MatchStats {
  homePossession: number;
  awayPossession: number;
  homeShots: number;
  awayShots: number;
  homeOnTarget: number;
  awayOnTarget: number;
  homeXG: number;
  awayXG: number;
  homeCorners: number;
  awayCorners: number;
  homeFouls: number;
  awayFouls: number;
  homeSaves?: number;
  awaySaves?: number;
  homeKeyPasses?: number;
  awayKeyPasses?: number;
  homeTackles?: number;
  awayTackles?: number;
  homeInterceptions?: number;
  awayInterceptions?: number;
  homeDribbles?: number;
  awayDribbles?: number;
  homeOffsides?: number;
  awayOffsides?: number;
  homeFreeKicks?: number;
  awayFreeKicks?: number;
}

export interface LiveMatchState {
  fixtureId: string;
  week: number;
  homeClubId: string;
  awayClubId: string;
  userClubId?: string;
  minute: number;
  isHalfTime: boolean;
  isFullTime: boolean;
  homeGoals: number;
  awayGoals: number;
  homeLineupIds: string[];
  awayLineupIds: string[];
  homeSubsUsed: number;
  awaySubsUsed: number;
  homeRedCardIds: string[];
  awayRedCardIds: string[];
  homeInjuredIds?: string[];
  awayInjuredIds?: string[];
  ballX: number; // 0 (home goal) -> 100 (away goal)
  ballY: number; // 0 (top touchline) -> 100 (bottom touchline)
  momentum: number; // -1 (away) to +1 (home)
  weather?: WeatherCondition;
  weatherLabel?: string;
  homeChemistry?: number;
  awayChemistry?: number;
  homeTactics?: Tactics;
  awayTactics?: Tactics;
  homeMatchPrep?: MatchPreparationFocus | null;
  awayMatchPrep?: MatchPreparationFocus | null;
  halfTimeAvgStamina?: { home: number; away: number };
  tacticalChangesCount?: number;
  stats: MatchStats;
  events: MatchEvent[];
  playerStamina: Record<string, number>;
  playerRatings: Record<string, number>;
  pendingVar?: VarReviewState | null;
  varChecksCount?: number;
}

export interface LeagueStandingRow {
  clubId: string;
  clubName: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  emblemShape: EmblemShape;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  points: number;
  form: ('W' | 'D' | 'L')[];
}

export type GameScreenState = 'title' | 'playing' | 'paused' | 'gameover';
export type MainTab = 'home' | 'squad' | 'match' | 'transfers' | 'club' | 'league';

export interface NewsItem {
  id: string;
  week: number;
  category: 'Laga' | 'Transfer' | 'Skuad' | 'Liga';
  headline: string;
  detail: string;
}

export interface TransferNotification {
  id: string;
  week: number;
  type: 'offer' | 'rumor';
  playerId: string;
  playerName: string;
  playerPos: Position;
  playerOvr: number;
  interestedClubId: string;
  interestedClubName: string;
  offerAmount?: number;
  message: string;
  read: boolean;
  status: 'pending' | 'accepted' | 'rejected' | 'info';
}

export type ScoutTier = 'regional' | 'elite';
export type ScoutAttributeFocus = 'ANY' | keyof PlayerAttributes;

export interface ScoutRequest {
  position: Position | 'ANY';
  attributeFocus: ScoutAttributeFocus;
  tier: ScoutTier;
}

export interface PressConferenceOption {
  id: string;
  tone: 'inspirational' | 'calm' | 'critical';
  label: string;
  replyText: string;
  moraleDelta: number;
  feedbackHeadline: string;
}

export interface PressConferenceState {
  id: string;
  week: number;
  opponentName: string;
  scoreline: string;
  outcome: 'win' | 'draw' | 'loss';
  question: string;
  options: PressConferenceOption[];
  answeredOptionId?: string;
}

export type TrainingFocusArea = 'attack' | 'midfield' | 'defense' | 'stamina';

export interface CareerState {
  season: number;
  leagueId: LeagueId;
  leagueName: string;
  currentWeek: number; // 1 to 38 (39 = season ended)
  totalWeeks: number;
  userClubId: string;
  clubs: Club[];
  fixtures: Fixture[];
  market: TransferListing[];
  scoutedListings: TransferListing[];
  shortlistIds: string[];
  transferNotifications: TransferNotification[];
  news: NewsItem[];
  recoveryUsedThisWeek: boolean;
  trainingUsedThisWeek: number;
  weeklyTrainingFocus?: TrainingFocusArea | null;
  weeklyTrainingWeek?: number;
  matchPreparation?: MatchPreparationFocus | null;
  matchPreparationWeek?: number;
  activeMatch: LiveMatchState | null;
  pendingPressConference?: PressConferenceState | null;
}


