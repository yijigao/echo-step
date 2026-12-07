import { Hono } from 'hono';
import { context, reddit } from '@devvit/web/server';
import {
  buildShareComment,
  getRecentDateKeys,
  getUtcDateKey,
  selectPuzzleForDate,
} from '../../shared/daily';
import { PUZZLES } from '../../shared/puzzles';
import { verifySolution } from '../../shared/engine';
import type {
  InitApiResponse,
  ShareCommentRequest,
  ShareCommentResponse,
  SubmitSolveRequest,
  SubmitSolveResponse,
} from '../../shared/types';
import {
  getDailyStats,
  getPlayerRecord,
  getUserMeta,
  recordSolve,
  savePlayerRecord,
} from '../core/storage';

export const api = new Hono();

async function resolveUser(): Promise<{ userId: string; username: string }> {
  const userId = context.userId ?? 'anon';
  let username = context.username;
  if (!username) {
    try {
      username = (await reddit.getCurrentUsername()) ?? 'player';
    } catch {
      username = 'player';
    }
  }
  return { userId, username };
}

function chooseFlairText(underOrAtPar: boolean, streak: number): string {
  if (streak >= 3) return `🔥 ${streak}-Day Looper`;
  if (underOrAtPar) return '★ Time Architect';
  return '◎ Echo Runner';
}

api.get('/init', async (c) => {
  const { userId, username } = await resolveUser();
  const todayKey = getUtcDateKey();
  const archiveKeys = getRecentDateKeys(5);
  const [meta, todayRecord, stats] = await Promise.all([
    getUserMeta(userId),
    getPlayerRecord(todayKey, userId),
    getDailyStats(todayKey, username),
  ]);

  const payload: InitApiResponse = {
    username,
    subredditName: context.subredditName ?? 'echostep_dev',
    todayKey,
    archiveKeys,
    streak: meta.streak,
    bestStreak: meta.bestStreak,
    completedDates: meta.completedDates,
    todayRecord,
    stats,
  };
  return c.json(payload);
});

api.get('/stats', async (c) => {
  const dateKey = c.req.query('date') ?? getUtcDateKey();
  const { userId, username } = await resolveUser();
  const [record, stats] = await Promise.all([
    getPlayerRecord(dateKey, userId),
    getDailyStats(dateKey, username),
  ]);
  return c.json({ record, stats });
});

api.post('/submit', async (c) => {
  const body = await c.req.json<SubmitSolveRequest>();
  const dateKey = body.dateKey || getUtcDateKey();
  const todayKey = getUtcDateKey();
  const puzzle = selectPuzzleForDate(dateKey, PUZZLES);

  if (body.puzzleId && body.puzzleId !== puzzle.id) {
    return c.json({ ok: false, error: 'Puzzle mismatch for date' }, 400);
  }

  const verification = verifySolution(puzzle, body.actionHistory);
  if (!verification.valid) {
    return c.json({ ok: false, verified: false, error: 'Solution verification failed' }, 400);
  }

  const { userId, username } = await resolveUser();
  const prevMeta = await getUserMeta(userId);
  const nextStreakEstimate =
    dateKey === todayKey && prevMeta.lastSolvedDate !== todayKey ? prevMeta.streak + 1 : prevMeta.streak || 1;
  const underOrAtPar =
    verification.loops <= puzzle.parLoops && verification.steps <= puzzle.parSteps;

  let flairGranted: string | undefined;
  const subredditName = context.subredditName;
  if (subredditName && username && username !== 'player') {
    const flairText = chooseFlairText(underOrAtPar, nextStreakEstimate);
    try {
      await reddit.setUserFlair({
        subredditName,
        username,
        text: flairText,
        backgroundColor: underOrAtPar ? '#1C1B18' : '#2563EB',
        textColor: 'light',
      });
      flairGranted = flairText;
    } catch (err) {
      // Non-blocking: some subreddits restrict user flair updates
      console.warn('setUserFlair skipped:', err);
    }
  }

  const { record, meta, stats } = await recordSolve({
    dateKey,
    todayKey,
    userId,
    username,
    puzzle,
    loops: verification.loops,
    steps: verification.steps,
    ...(flairGranted ? { flairGranted } : {}),
  });

  const resp: SubmitSolveResponse = {
    ok: true,
    verified: true,
    record,
    streak: meta.streak,
    bestStreak: meta.bestStreak,
    stats,
    ...(flairGranted ? { flairGranted } : {}),
  };
  return c.json(resp);
});

api.post('/share-comment', async (c) => {
  const body = await c.req.json<ShareCommentRequest>();
  const dateKey = body.dateKey || getUtcDateKey();
  const puzzle = selectPuzzleForDate(dateKey, PUZZLES);
  const { userId } = await resolveUser();
  const [record, meta] = await Promise.all([
    getPlayerRecord(dateKey, userId),
    getUserMeta(userId),
  ]);

  const loops = record?.loops ?? body.loops;
  const steps = record?.steps ?? body.steps;
  const commentText = buildShareComment({
    dateKey,
    puzzle,
    loops,
    steps,
    streak: meta.streak,
  });

  if (record?.sharedComment) {
    const resp: ShareCommentResponse = {
      ok: true,
      alreadyShared: true,
      commentText,
    };
    return c.json(resp);
  }

  const postId = context.postId;
  if (!postId) {
    return c.json<ShareCommentResponse>(
      {
        ok: false,
        commentText,
        error: 'No active Reddit post context',
      },
      400
    );
  }

  try {
    await reddit.submitComment({
      id: postId,
      text: commentText,
      runAs: 'USER',
    });

    if (record) {
      await savePlayerRecord(dateKey, userId, { ...record, sharedComment: true });
    }

    return c.json<ShareCommentResponse>({
      ok: true,
      commentText,
    });
  } catch (err) {
    console.warn('submitComment failed:', err);
    return c.json<ShareCommentResponse>(
      {
        ok: false,
        commentText,
        error: 'Could not post comment directly; copied text can be pasted manually.',
      },
      200
    );
  }
});
