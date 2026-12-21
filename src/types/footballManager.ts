/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type FMPosition =
  | 'GK'
  | 'CB'
  | 'LB'
  | 'RB'
  | 'LWB'
  | 'RWB'
  | 'CDM'
  | 'CM'
  | 'CAM'
  | 'LM'
  | 'RM'
  | 'LW'
  | 'RW'
  | 'CF'
  | 'ST';

export type FMPositionGroup = 'GK' | 'DEF' | 'MID' | 'ATT';

export type FMFormation =
  | '4-3-3'
  | '4-2-3-1'
  | '4-4-2'
  | '3-5-2'
  | '3-4-3'
  | '4-1-4-1'
  | '5-3-2';

export type FMMentality =
  | 'Very Defensive'
  | 'Defensive'
  | 'Balanced'
  | 'Attacking'
  | 'Very Attacking';

export type FMPlayingStyle =
  | 'Possession'
  | 'Counter-Attack'
  | 'High Press'
  | 'Low Block'
  | 'Direct'
  | 'Balanced';

export interface FMTactics {
  formation: FMFormation;
  mentality: FMMentality;
  playingStyle: FMPlayingStyle;
  buildUpApproach: 'Patient' | 'Mixed' | 'Fast';
  defensiveLine: 'Deep' | 'Standard' | 'High';
  pressingIntensity: 'Low' | 'Medium' | 'Gegenpress';
  width: 'Narrow' | 'Balanced' | 'Wide';
  passingStyle: 'Short' | 'Mixed' | 'Direct';
  counterAttack: boolean;
  attackingInstructions: 'Work Ball Into Box' | 'Overlap Wings' | 'Shoot On Sight' | 'Balanced';
  defensiveInstructions: 'Stay On Feet' | 'Aggressive Tackling' | 'Zonal Marking' | 'Balanced';
  setPieceStrategy: 'Zonal' | 'Man-to-Man' | 'Counter Threat';
}

export interface FMPlayerStats {
  pace: number;
  shooting: number;
  passing: number;
  dribbling: number;
  defending: number;
  physicality: number;
}

export interface FMGKStats {
  diving: number;
  handling: number;
  kicking: number;
  reflexes: number;
  positioning: number;
}

export interface FMPlayerSeasonStats {
  apps: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  yellowCards: number;
  redCards: number;
  ratingSum: number;
  ratedApps: number;
  motmCount: number;
}

export interface FMPlayer {
  id: string;
  name: string;
  age: number;
  nationality: string;
  position: FMPosition;
  preferredFoot: 'Right' | 'Left' | 'Both';
  overall: number;
  potential: number;
  stats: FMPlayerStats;
  gkStats: FMGKStats;
  clubId: string;
  contractYears: number;
  contractExpiryYear: number;
  marketValueEur: number;
  weeklyWageEur: number;
  fitness: number;
  sharpness: number;
  morale: number;
  form: 'Supersonic' | 'Good' | 'Average' | 'Poor';
  injury: { type: string; weeksRemaining: number } | null;
  loan: {
    parentClubId: string;
    parentClubName?: string;
    loanedToClubId: string;
    weeksRemaining: number;
  } | null;
  isTransferListed: boolean;
  isLoanListed: boolean;
  isFictionalFallback: boolean;
  isAcademyRegen?: boolean;
  shirtNumber?: number;
  dateOfBirth?: string;
  isRetired?: boolean;
  dataSource?: string;
  ratingEstimated?: boolean;
  realWorldStats?: {
    season: string;
    apps: number;
    subIns: number;
    goals: number;
    assists: number;
    shotsOnTarget: number;
    saves: number;
    yellowCards: number;
    redCards: number;
  };
  roleStatus: 'Key' | 'First Team' | 'Rotation' | 'Prospect';
  seasonStats: FMPlayerSeasonStats;
  careerStats: {
    apps: number;
    goals: number;
    assists: number;
  };
}

export interface FMClub {
  id: string;
  name: string;
  shortName: string;
  leagueId: string;
  country: string;
  tier: 1 | 2;
  primaryColor: string;
  secondaryColor: string;
  stadiumName: string;
  stadiumCapacity: number;
  reputation: number;
  startingManager: string;
  managerIsVerified: boolean;
  objective: string;
  boardConfidence: number;
  transferBudgetEur: number;
  wageBudgetWeeklyEur: number;
  currentWageBillEur: number;
  clubBalanceEur: number;
  matchdayRevenueBaseEur: number;
  tactics: FMTactics;
  startingXI: string[];
  bench: string[];
  captainId: string | null;
  viceCaptainId: string | null;
  penaltyTakerId: string | null;
  freeKickTakerId: string | null;
  cornerTakerId: string | null;
  incompleteSquadFlag?: boolean;
  verifiedPlayerCount?: number;
  badgeUrl?: string;
  externalTeamId?: string;
}

export interface FMLeague {
  id: string;
  name: string;
  country: string;
  tier: 1 | 2;
  currencySymbol: '€' | '£';
  promotionSpots: number;
  relegationSpots: number;
  playoffSpots: number;
  uclSpots: number;
  uelSpots: number;
  ueclSpots: number;
  domesticCupName: string;
  superCupName?: string;
}

export interface FMTableRow {
  clubId: string;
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

export type FMCompetitionType =
  | 'league'
  | 'domestic_cup'
  | 'league_cup'
  | 'super_cup'
  | 'ucl'
  | 'uel'
  | 'uecl';

export type FMMatchEventType =
  | 'goal'
  | 'assist'
  | 'yellow_card'
  | 'red_card'
  | 'substitution'
  | 'injury'
  | 'save'
  | 'miss'
  | 'corner'
  | 'offside'
  | 'var_check';

export interface FMMatchEvent {
  id: string;
  minute: number;
  teamSide: 'home' | 'away';
  clubId: string;
  type: FMMatchEventType;
  playerId: string;
  playerName: string;
  assistPlayerId?: string;
  assistPlayerName?: string;
  subOutPlayerId?: string;
  subOutPlayerName?: string;
  text: string;
}

export interface FMMatchStats {
  homePossession: number;
  awayPossession: number;
  homeShots: number;
  awayShots: number;
  homeShotsOnTarget: number;
  awayShotsOnTarget: number;
  homeCorners: number;
  awayCorners: number;
  homeFouls: number;
  awayFouls: number;
  homeOffsides: number;
  awayOffsides: number;
  homeXG: number;
  awayXG: number;
  homeYellows: number;
  awayYellows: number;
  homeReds: number;
  awayReds: number;
}

export interface FMFixture {
  id: string;
  competitionType: FMCompetitionType;
  competitionId: string;
  competitionName: string;
  roundLabel: string;
  matchday: number;
  weekIndex: number;
  dateStr: string;
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeGoals: number;
  awayGoals: number;
  extraTime: boolean;
  penalties: { home: number; away: number } | null;
  events: FMMatchEvent[];
  stats: FMMatchStats | null;
  ratings: Record<string, number>;
  motmPlayerId: string | null;
  homeScorers: string[];
  awayScorers: string[];
}

export interface FMCupCompetition {
  id: string;
  name: string;
  country: string;
  type: FMCompetitionType;
  participantClubIds: string[];
  remainingClubIds: string[];
  currentRound: number;
  roundNames: string[];
  winnerClubId: string | null;
  finished: boolean;
}

export interface FMTransferOffer {
  id: string;
  playerId: string;
  playerName: string;
  fromClubId: string;
  toClubId: string;
  direction: 'incoming' | 'outgoing';
  offerType: 'permanent' | 'loan';
  feeEur: number;
  loanWageSplitPct?: number;
  status: 'pending' | 'negotiating_contract' | 'accepted' | 'rejected' | 'countered' | 'expired';
  counterFeeEur?: number;
  createdWeek: number;
  message: string;
}

export interface FMTransferHistoryRecord {
  id: string;
  playerId: string;
  playerName: string;
  fromClubId: string;
  fromClubName: string;
  toClubId: string;
  toClubName: string;
  feeEur: number;
  type: 'permanent' | 'loan' | 'free';
  weekIndex: number;
  dateStr: string;
  seasonLabel: string;
}

export interface FMFinancialTx {
  id: string;
  dateStr: string;
  weekIndex: number;
  category:
    | 'Matchday'
    | 'Sponsorship'
    | 'TV Rights'
    | 'Prize Money'
    | 'Player Sales'
    | 'Player Purchases'
    | 'Wages'
    | 'Facilities'
    | 'Board Injection';
  description: string;
  amountEur: number; // positive = income, negative = expense
}

export interface FMNewsArticle {
  id: string;
  dateStr: string;
  weekIndex: number;
  category: 'Match Report' | 'Transfers' | 'Injuries' | 'Title Race' | 'Cup' | 'Board & Jobs' | 'Awards';
  headline: string;
  body: string;
  relatedClubIds: string[];
}

export interface FMManagerCareerEntry {
  clubId: string;
  clubName: string;
  leagueName: string;
  startSeason: string;
  endSeason: string | null;
  matches: number;
  wins: number;
  draws: number;
  losses: number;
  trophies: string[];
}

export interface FMManagerProfile {
  name: string;
  nationality: string;
  age: number;
  reputation: number;
  clubId: string;
  contractYearsLeft: number;
  weeklySalaryEur: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  trophies: { name: string; season: string; clubName: string }[];
  history: FMManagerCareerEntry[];
}

export interface FMSeasonAwards {
  seasonLabel: string;
  leagueChampions: Record<string, string>;
  cupWinners: Record<string, string>;
  topScorer: { playerName: string; clubName: string; goals: number; leagueName: string } | null;
  topAssister: { playerName: string; clubName: string; assists: number; leagueName: string } | null;
  playerOfTheSeason: { playerName: string; clubName: string; rating: number } | null;
  managerOfTheSeason: { managerName: string; clubName: string; leagueName: string } | null;
  promotions: { clubName: string; toLeague: string }[];
  relegations: { clubName: string; toLeague: string }[];
  retiredPlayersCount: number;
  regensAddedCount: number;
}

export type FMMatchSimMode = 'instant' | 'highlights' | 'extended';

export interface FMPitchDot {
  playerId: string;
  label: string;
  side: 'home' | 'away';
  x: number; // 0..100
  y: number; // 0..100
  isGK?: boolean;
}

export interface FMLiveMatchState {
  fixtureId: string;
  mode: FMMatchSimMode;
  minute: number;
  isFinished: boolean;
  isPaused: boolean;
  halfTimeReached: boolean;
  speed: 1 | 2 | 4;
  homeClubId: string;
  awayClubId: string;
  homeGoals: number;
  awayGoals: number;
  homeLineupIds: string[];
  awayLineupIds: string[];
  homeBenchIds: string[];
  awayBenchIds: string[];
  homeTactics: FMTactics;
  awayTactics: FMTactics;
  homeYellowIds: string[];
  awayYellowIds: string[];
  homeRedIds: string[];
  awayRedIds: string[];
  homeSubsUsed: number;
  awaySubsUsed: number;
  homeStoppagesUsed: number;
  awayStoppagesUsed: number;
  maxSubs: number;
  maxStoppages: number;
  playerEnergyMap: Record<string, number>;
  playerPerfScoreMap: Record<string, number>;
  events: FMMatchEvent[];
  commentary: string[];
  stats: FMMatchStats;
  ballPos: { x: number; y: number };
  possessionSide: 'home' | 'away';
  phaseText: string;
  homeDots: FMPitchDot[];
  awayDots: FMPitchDot[];
  motmPlayerId: string | null;
  finalRatings: Record<string, number>;
}

export interface FMDatabaseValidationCheck {
  id: string;
  label: string;
  passed: boolean;
  issueCount: number;
  details: string;
}

export interface FMVerifiedDatabaseMeta {
  seasonLabel: string;
  lastVerifiedIso: string;
  sourceName: string;
  providerConfigured: boolean;
  providerName: string;
  validationStatus: 'verified' | 'failed';
  leaguesCount: number;
  clubsCount: number;
  playersCount: number;
  incompleteClubsCount: number;
  checks: FMDatabaseValidationCheck[];
}

export interface FMVerifiedClubRecord {
  id: string;
  externalId?: string;
  name: string;
  shortName: string;
  leagueId: string;
  country: string;
  tier: 1 | 2;
  primaryColor: string;
  secondaryColor: string;
  stadiumName: string;
  stadiumCapacity: number;
  reputation: number;
  startingManager: string;
  managerIsVerified: boolean;
  objective: string;
  transferBudgetEur: number;
  wageBudgetWeeklyEur: number;
  formation: FMFormation;
  playingStyle: FMPlayingStyle;
  mentality: FMMentality;
  badgeUrl?: string;
  incompleteSquadFlag?: boolean;
}

export interface FMVerifiedPlayerRecord {
  id: string;
  clubId: string;
  name: string;
  age: number;
  dateOfBirth?: string;
  nationality: string;
  position: FMPosition;
  shirtNumber?: number;
  preferredFoot: 'Right' | 'Left' | 'Both';
  overall: number;
  potential: number;
  contractYears?: number;
  isLoaned?: boolean;
  parentClubId?: string;
  parentClubName?: string;
  isRetired?: boolean;
  isFictional?: boolean;
  dataSource: string;
  ratingEstimated: boolean;
  realWorldStats?: {
    season: string;
    apps: number;
    subIns: number;
    goals: number;
    assists: number;
    shotsOnTarget: number;
    saves: number;
    yellowCards: number;
    redCards: number;
  };
}

export interface FMVerifiedFootballDataset {
  meta: FMVerifiedDatabaseMeta;
  leagues: FMLeague[];
  clubs: FMVerifiedClubRecord[];
  players: FMVerifiedPlayerRecord[];
}

export interface FMSaveState {
  version: number;
  accountUid: string;
  accountUsername: string;
  savedAtIso: string;
  seasonYearStart: number; // e.g. 2026 => 2026/27
  seasonLabel: string;
  currentWeek: number; // 1..44
  currentDateStr: string;
  isTransferWindowOpen: boolean;
  transferWindowLabel: string;
  seasonEnded: boolean;
  userClubId: string;
  allowFictionalPlayers?: boolean;
  databaseMeta?: FMVerifiedDatabaseMeta;
  manager: FMManagerProfile;
  leagues: FMLeague[];
  clubs: Record<string, FMClub>;
  players: Record<string, FMPlayer>;
  tables: Record<string, FMTableRow[]>;
  fixtures: FMFixture[];
  cups: Record<string, FMCupCompetition>;
  incomingOffers: FMTransferOffer[];
  outgoingOffers: FMTransferOffer[];
  transferHistory: FMTransferHistoryRecord[];
  financesLog: FMFinancialTx[];
  news: FMNewsArticle[];
  lastSeasonSummary: FMSeasonAwards | null;
  sackedAlert: string | null;
}

export type FMNavSection =
  | 'home'
  | 'squad'
  | 'tactics'
  | 'fixtures'
  | 'competitions'
  | 'transfers'
  | 'club'
  | 'news'
  | 'manager'
  | 'database';

