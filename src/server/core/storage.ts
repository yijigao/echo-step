import { redis } from '@devvit/web/server';
import type {
  DailyCommunityStats,
  LeaderboardEntry,
  PlayerDailyRecord,
  PuzzleDef,
} from '../../shared/types';

interface UserMeta {
  streak: number;
  bestStreak: number;
  lastSolvedDate: string;
  completedDates: string[];
}

function lbKey(dateKey: string): string {
  return `es:lb:${dateKey}`;
}

function statsKey(dateKey: string): string {
  return `es:stats:${dateKey}`;
}

function recordKey(dateKey: string, userId: string): string {
  return `es:rec:${dateKey}:${userId}`;
}

function userMetaKey(userId: string): string {
  return `es:user:${userId}`;
}

function stepBucket(steps: number, parSteps: number): string {
  const diff = steps - parSteps;
  if (diff <= 0) return '≤ Par';
  if (diff <= 2) return '+1–2';
  if (diff <= 5) return '+3–5';
  return '+6+';
}

function previousDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d! - 1));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export async function getUserMeta(userId: string): Promise<UserMeta> {
  const raw = await redis.get(userMetaKey(userId));
  if (!raw) {
    return { streak: 0, bestStreak: 0, lastSolvedDate: '', completedDates: [] };
  }
  try {
    const parsed = JSON.parse(raw) as Partial<UserMeta>;
    return {
      streak: typeof parsed.streak === 'number' ? parsed.streak : 0,
      bestStreak: typeof parsed.bestStreak === 'number' ? parsed.bestStreak : 0,
      lastSolvedDate: typeof parsed.lastSolvedDate === 'string' ? parsed.lastSolvedDate : '',
      completedDates: Array.isArray(parsed.completedDates) ? parsed.completedDates : [],
    };
  } catch {
    return { streak: 0, bestStreak: 0, lastSolvedDate: '', completedDates: [] };
  }
}

export async function getPlayerRecord(
  dateKey: string,
  userId: string
): Promise<PlayerDailyRecord | null> {
  const raw = await redis.get(recordKey(dateKey, userId));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PlayerDailyRecord;
  } catch {
    return null;
  }
}

export async function savePlayerRecord(
  dateKey: string,
  userId: string,
  record: PlayerDailyRecord
): Promise<void> {
  await redis.set(recordKey(dateKey, userId), JSON.stringify(record));
}

export async function getDailyStats(
  dateKey: string,
  username?: string
): Promise<DailyCommunityStats> {
  const hash = await redis.hGetAll(statsKey(dateKey));
  const totalSolves = Number(hash.totalSolves ?? 0);
  const parSolves = Number(hash.parSolves ?? 0);

  const stepHistogram: Record<string, number> = {
    '≤ Par': Number(hash['b:≤ Par'] ?? 0),
    '+1–2': Number(hash['b:+1–2'] ?? 0),
    '+3–5': Number(hash['b:+3–5'] ?? 0),
    '+6+': Number(hash['b:+6+'] ?? 0),
  };

  const topRaw = await redis.zRange(lbKey(dateKey), 0, 4, { by: 'rank' });
  const leaderboard: LeaderboardEntry[] = topRaw.map((entry) => {
    const score = Math.round(entry.score);
    const steps = Math.floor(score / 100);
    const loops = score % 100;
    return {
      username: entry.member,
      loops,
      steps,
      solvedAt: Date.now(),
    };
  });

  let userRank: number | undefined;
  let userPercentile: number | undefined;

  if (username && totalSolves > 0) {
    const rank = await redis.zRank(lbKey(dateKey), username);
    if (rank !== undefined) {
      userRank = rank + 1;
      const card = await redis.zCard(lbKey(dateKey));
      if (card <= 1) {
        userPercentile = 100;
      } else {
        userPercentile = Math.max(1, Math.round(((card - userRank) / (card - 1)) * 100));
      }
    }
  }

  return {
    dateKey,
    totalSolves,
    parSolves,
    stepHistogram,
    leaderboard,
    ...(userRank !== undefined ? { userRank } : {}),
    ...(userPercentile !== undefined ? { userPercentile } : {}),
  };
}

export async function recordSolve(params: {
  dateKey: string;
  todayKey: string;
  userId: string;
  username: string;
  puzzle: PuzzleDef;
  loops: number;
  steps: number;
  flairGranted?: string;
}): Promise<{
  record: PlayerDailyRecord;
  meta: UserMeta;
  stats: DailyCommunityStats;
}> {
  const { dateKey, todayKey, userId, username, puzzle, loops, steps, flairGranted } = params;
  const underOrAtPar = loops <= puzzle.parLoops && steps <= puzzle.parSteps;
  const existing = await getPlayerRecord(dateKey, userId);

  const compositeScore = steps * 100 + loops;

  if (!existing) {
    // First time this user solves this date
    await redis.hIncrBy(statsKey(dateKey), 'totalSolves', 1);
    if (underOrAtPar) {
      await redis.hIncrBy(statsKey(dateKey), 'parSolves', 1);
    }
    const bucket = stepBucket(steps, puzzle.parSteps);
    await redis.hIncrBy(statsKey(dateKey), `b:${bucket}`, 1);
    await redis.zAdd(lbKey(dateKey), { member: username, score: compositeScore });
  } else {
    // Keep personal best on leaderboard
    const prevScore = existing.steps * 100 + existing.loops;
    if (compositeScore < prevScore) {
      await redis.zAdd(lbKey(dateKey), { member: username, score: compositeScore });
    }
  }

  const bestLoops = existing
    ? compositeScore < existing.steps * 100 + existing.loops
      ? loops
      : existing.loops
    : loops;
  const bestSteps = existing
    ? compositeScore < existing.steps * 100 + existing.loops
      ? steps
      : existing.steps
    : steps;

  const record: PlayerDailyRecord = {
    dateKey,
    puzzleId: puzzle.id,
    loops: bestLoops,
    steps: bestSteps,
    underOrAtPar: bestLoops <= puzzle.parLoops && bestSteps <= puzzle.parSteps,
    sharedComment: existing?.sharedComment ?? false,
    ...(flairGranted ?? existing?.flairGranted
      ? { flairGranted: flairGranted ?? existing?.flairGranted }
      : {}),
  };

  await savePlayerRecord(dateKey, userId, record);

  const meta = await getUserMeta(userId);
  if (!meta.completedDates.includes(dateKey)) {
    meta.completedDates.push(dateKey);
    if (meta.completedDates.length > 60) {
      meta.completedDates = meta.completedDates.slice(-60);
    }
  }

  // Update daily streak only when solving today's puzzle
  if (dateKey === todayKey && meta.lastSolvedDate !== todayKey) {
    if (meta.lastSolvedDate === previousDateKey(todayKey)) {
      meta.streak += 1;
    } else {
      meta.streak = 1;
    }
    meta.bestStreak = Math.max(meta.bestStreak, meta.streak);
    meta.lastSolvedDate = todayKey;
  }

  await redis.set(userMetaKey(userId), JSON.stringify(meta));
  const stats = await getDailyStats(dateKey, username);

  return { record, meta, stats };
}
