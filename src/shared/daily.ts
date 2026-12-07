import type { PuzzleDef } from './types';

/**
 * Returns UTC date key in YYYY-MM-DD format.
 */
export function getUtcDateKey(date: Date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getRecentDateKeys(count: number = 5, baseDate: Date = new Date()): string[] {
  const keys: string[] = [];
  for (let i = 0; i < count; i++) {
    const dt = new Date(
      Date.UTC(baseDate.getUTCFullYear(), baseDate.getUTCMonth(), baseDate.getUTCDate() - i)
    );
    keys.push(getUtcDateKey(dt));
  }
  return keys;
}

/**
 * Deterministic epoch day index from YYYY-MM-DD.
 * Anchored to 2026-12-08 (Day #1 = BP-01) so judging days Dec 8-16
 * showcase the curated escalating blueprint progression.
 */
export function getDayNumber(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  const targetUtc = Date.UTC(y!, m! - 1, d!);
  const anchorUtc = Date.UTC(2026, 11, 8); // 2026-12-08
  const diffDays = Math.floor((targetUtc - anchorUtc) / 86_400_000);
  return diffDays + 1;
}

export function selectPuzzleForDate(dateKey: string, puzzles: PuzzleDef[]): PuzzleDef {
  const dayNum = getDayNumber(dateKey);
  const len = puzzles.length;
  const idx = (((dayNum - 1) % len) + len) % len;
  return puzzles[idx]!;
}

export function formatCountdownToNextUtcDay(now: Date = new Date()): string {
  const nextUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0
  );
  const diffSec = Math.max(0, Math.floor((nextUtc - now.getTime()) / 1000));
  const h = String(Math.floor(diffSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
  const s = String(diffSec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

/**
 * Generates a spoiler-free shareable Reddit comment card.
 */
export function buildShareComment(params: {
  dateKey: string;
  puzzle: PuzzleDef;
  loops: number;
  steps: number;
  streak?: number;
}): string {
  const { dateKey, puzzle, loops, steps, streak } = params;
  const isPar = loops <= puzzle.parLoops && steps <= puzzle.parSteps;
  const badge = isPar ? '★ PAR' : '✓ CLEARED';

  const loopIcons = Array.from({ length: loops }, (_, i) => {
    if (i === loops - 1) return '🔵';
    if (i === 0) return '🟠';
    return '🔴';
  }).join(' → ');

  const stepBarCount = Math.min(12, Math.max(4, Math.round((steps / (puzzle.parSteps * 1.5)) * 10)));
  const efficiencyBar = '▪'.repeat(stepBarCount) + '▫'.repeat(Math.max(0, 12 - stepBarCount));
  const streakLine = streak && streak > 1 ? ` · 🔥 ${streak}-day streak` : '';

  return [
    `**ECHO STEP** · \`${puzzle.code}\` (${dateKey}) — **${badge}**`,
    `${loopIcons} → 🚪  |  **${loops} ${loops === 1 ? 'Loop' : 'Loops'}** · **${steps} Steps** (Par ${puzzle.parSteps})${streakLine}`,
    `\`[${efficiencyBar}]\` *No spoilers — can you beat ${steps} steps?*`,
  ].join('\n\n');
}
