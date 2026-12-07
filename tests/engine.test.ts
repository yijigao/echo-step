import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAction,
  createInitialState,
  getExitPoint,
  getStartPoint,
  isWall,
  rewindLoop,
  undoAction,
  verifySolution,
} from '../src/shared/engine.ts';
import { PUZZLES } from '../src/shared/puzzles.ts';
import { buildShareComment, getDayNumber, selectPuzzleForDate } from '../src/shared/daily.ts';
import type { Action, Point, PuzzleDef } from '../src/shared/types.ts';

function parseActions(str: string): Action[] {
  return str.split('') as Action[];
}

function isSolvableInSingleLoop(puzzle: PuzzleDef): boolean {
  const start = getStartPoint(puzzle);
  const exit = getExitPoint(puzzle);
  const visited = new Set<string>();
  const queue: Point[] = [start];
  visited.add(`${start.x},${start.y}`);

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.x === exit.x && cur.y === exit.y) return true;

    const deltas = [
      { x: 0, y: -1 },
      { x: 0, y: 1 },
      { x: -1, y: 0 },
      { x: 1, y: 0 },
    ];
    for (const d of deltas) {
      const next = { x: cur.x + d.x, y: cur.y + d.y };
      const key = `${next.x},${next.y}`;
      if (visited.has(key) || isWall(puzzle, next)) continue;
      // Single actor cannot stand on a plate and simultaneously cross a closed gate elsewhere
      const gate = puzzle.gates.find((g) => g.x === next.x && g.y === next.y);
      if (gate) {
        // Check if current tile alone satisfies the gate
        const currentPlates = puzzle.plates
          .filter((p) => p.x === cur.x && p.y === cur.y)
          .map((p) => p.id);
        const mode = gate.mode ?? 'all';
        const open =
          mode === 'any'
            ? gate.requires.some((r) => currentPlates.includes(r))
            : gate.requires.every((r) => currentPlates.includes(r));
        if (!open) continue;
      }
      visited.add(key);
      queue.push(next);
    }
  }
  return false;
}

const VERIFIED_SOLUTIONS: Record<string, string[]> = {
  'bp-01': ['DD', 'RRRDDDR'],
  'bp-02': ['DD', 'RRRUU'],
  'bp-03': ['UU', 'DD', 'RRRRDD'],
  'bp-04': ['DD', 'RRRRDDLL', 'RRRRDDWWDD'],
  'bp-05': ['DDDD', 'DDWWRRRRDD', 'DDWWRRRRWWUU'],
  'bp-06': ['RDDDD', 'RDDRRRUU'],
  'bp-07': ['DDDD', 'RRRRDDDD', 'DDDDRRWWUU'],
  'bp-08': ['UUU', 'RRRUUU'],
  'bp-09': ['UULL', 'UURR', 'UUWWUU'],
  'bp-10': ['RRUU', 'RRDD', 'WWLLUU'],
  'bp-11': ['RR', 'DDLL', 'WWWWUU'],
  'bp-12': ['RRDDLL', 'RRDDLLDDRRRR', 'RRDDLLDDRRRRUUUU'],
  'bp-13': ['RRRR', 'DDDD', 'RRRRDDLL'],
  'bp-14': ['DDDD', 'DDDRRRRD', 'DDDRRRRUUU'],
};

describe('Echo Step Engine & Curated Blueprints', () => {
  it('supports basic move, undo, rewind, and win flow', () => {
    const bp01 = PUZZLES[0]!;
    let state = createInitialState(bp01);
    assert.equal(state.loopIndex, 0);
    assert.equal(state.tick, 0);

    state = applyAction(bp01, state, 'D');
    state = applyAction(bp01, state, 'D');
    assert.deepEqual(state.activePlates, ['A']);
    assert.deepEqual(state.openGates, ['G1']);

    state = undoAction(bp01, state);
    assert.deepEqual(state.activePlates, []);
    state = applyAction(bp01, state, 'D');
    state = rewindLoop(bp01, state);
    assert.equal(state.loopIndex, 1);
    assert.equal(state.echoes.length, 1);
    assert.equal(state.tick, 0);

    for (const act of parseActions('RRRDDDR')) {
      state = applyAction(bp01, state, act);
    }
    assert.equal(state.won, true);
    assert.equal(state.totalSteps, 9);
  });

  it('has 14 valid blueprints that cannot be solved in 1 loop and pass verified solutions', () => {
    assert.equal(PUZZLES.length, 14);
    for (const puzzle of PUZZLES) {
      assert.equal(puzzle.grid.length, 7, `${puzzle.id}: height must be 7`);
      for (const row of puzzle.grid) {
        assert.equal(row.length, 7, `${puzzle.id}: width must be 7`);
      }

      // Check plates and gates sit on non-wall tiles
      for (const plate of puzzle.plates) {
        assert.equal(isWall(puzzle, plate), false, `${puzzle.id}: plate ${plate.id} on wall`);
      }
      for (const gate of puzzle.gates) {
        assert.equal(isWall(puzzle, gate), false, `${puzzle.id}: gate ${gate.id} on wall`);
      }

      // Must require at least 1 echo
      assert.equal(
        isSolvableInSingleLoop(puzzle),
        false,
        `${puzzle.id}: must NOT be solvable in a single loop`
      );

      const sol = VERIFIED_SOLUTIONS[puzzle.id];
      assert.ok(sol, `${puzzle.id}: missing verified solution`);
      const result = verifySolution(
        puzzle,
        sol.map((s) => parseActions(s))
      );
      assert.equal(result.valid, true, `${puzzle.id}: verified solution failed`);
      assert.ok(
        result.loops <= puzzle.parLoops,
        `${puzzle.id}: loops ${result.loops} > parLoops ${puzzle.parLoops}`
      );
      assert.ok(
        result.steps <= puzzle.parSteps,
        `${puzzle.id}: steps ${result.steps} > parSteps ${puzzle.parSteps}`
      );
    }
  });

  it('maps UTC dates deterministically and builds spoiler-free Reddit comment', () => {
    assert.equal(getDayNumber('2026-12-08'), 1);
    assert.equal(selectPuzzleForDate('2026-12-08', PUZZLES).id, 'bp-01');
    assert.equal(selectPuzzleForDate('2026-12-09', PUZZLES).id, 'bp-02');
    const comment = buildShareComment({
      dateKey: '2026-12-08',
      puzzle: PUZZLES[0]!,
      loops: 2,
      steps: 9,
      streak: 3,
    });
    assert.ok(comment.includes('ECHO STEP'));
    assert.ok(comment.includes('BP-01'));
    assert.ok(comment.includes('★ PAR'));
    assert.ok(comment.includes('3-day streak'));
  });
});
