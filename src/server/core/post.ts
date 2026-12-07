import { reddit } from '@devvit/web/server';
import { getUtcDateKey, selectPuzzleForDate } from '../../shared/daily';
import { PUZZLES } from '../../shared/puzzles';

export const createPost = async () => {
  const dateKey = getUtcDateKey();
  const puzzle = selectPuzzleForDate(dateKey, PUZZLES);
  return await reddit.submitCustomPost({
    title: `Echo Step — ${puzzle.code}: ${puzzle.title} (${dateKey})`,
  });
};
