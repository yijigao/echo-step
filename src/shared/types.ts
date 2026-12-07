export type Direction = 'U' | 'D' | 'L' | 'R';
export type Action = Direction | 'W'; // W = Wait 1 tick in place

export interface Point {
  x: number;
  y: number;
}

export type PlateId = 'A' | 'B' | 'C';

export interface PlateDef {
  id: PlateId;
  x: number;
  y: number;
}

export interface GateDef {
  id: string;
  x: number;
  y: number;
  requires: PlateId[];
  mode?: 'all' | 'any';
}

export interface PuzzleDef {
  id: string;
  code: string; // e.g. "BP-01"
  title: string;
  subtitle: string;
  grid: string[]; // 7x7: '#' wall, '.' floor, 'S' start, 'E' exit
  plates: PlateDef[];
  gates: GateDef[];
  maxLoops: number; // total loops allowed (e.g. 2 => 1 echo, 3 => 2 echoes)
  maxStepsPerLoop: number;
  parLoops: number;
  parSteps: number; // total actions across all loops (including rewind ticks)
  hint: string;
}

export interface EchoSnapshot {
  index: number; // 0 = Echo 1 (Amber), 1 = Echo 2 (Vermilion)
  pos: Point;
  trail: Point[]; // positions from tick 0..currentTick
  blocked: boolean;
}

export interface GameState {
  puzzleId: string;
  tick: number;
  loopIndex: number; // 0-based (0 = Loop 1)
  playerPos: Point;
  playerTrail: Point[];
  currentActions: Action[];
  echoActionLists: Action[][];
  echoes: EchoSnapshot[];
  activePlates: PlateId[];
  openGates: string[];
  totalSteps: number; // cumulative actions across previous loops + current loop
  won: boolean;
  outOfSteps: boolean;
  lastEvent: 'init' | 'move' | 'wait' | 'blocked' | 'gate_open' | 'rewind' | 'win';
}

export interface LeaderboardEntry {
  username: string;
  loops: number;
  steps: number;
  solvedAt: number;
}

export interface DailyCommunityStats {
  dateKey: string;
  totalSolves: number;
  parSolves: number;
  stepHistogram: Record<string, number>; // bucket label -> count
  leaderboard: LeaderboardEntry[];
  userRank?: number;
  userPercentile?: number; // 0..100, higher is better
}

export interface PlayerDailyRecord {
  dateKey: string;
  puzzleId: string;
  loops: number;
  steps: number;
  underOrAtPar: boolean;
  sharedComment: boolean;
  flairGranted?: string;
}

export interface InitApiResponse {
  username: string;
  subredditName: string;
  todayKey: string;
  archiveKeys: string[];
  streak: number;
  bestStreak: number;
  completedDates: string[];
  todayRecord: PlayerDailyRecord | null;
  stats: DailyCommunityStats;
}

export interface SubmitSolveRequest {
  dateKey: string;
  puzzleId: string;
  loops: number;
  steps: number;
  actionHistory: Action[][];
}

export interface SubmitSolveResponse {
  ok: boolean;
  verified: boolean;
  record: PlayerDailyRecord;
  streak: number;
  bestStreak: number;
  stats: DailyCommunityStats;
  flairGranted?: string;
}

export interface ShareCommentRequest {
  dateKey: string;
  puzzleId: string;
  loops: number;
  steps: number;
}

export interface ShareCommentResponse {
  ok: boolean;
  alreadyShared?: boolean;
  commentText: string;
  error?: string;
}
