import type {
  Action,
  EchoSnapshot,
  GameState,
  GateDef,
  PlateId,
  Point,
  PuzzleDef,
} from './types';

export const ACTION_DELTAS: Record<Action, Point> = {
  U: { x: 0, y: -1 },
  D: { x: 0, y: 1 },
  L: { x: -1, y: 0 },
  R: { x: 1, y: 0 },
  W: { x: 0, y: 0 },
};

export function samePoint(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y;
}

export function findChar(grid: string[], target: string): Point {
  for (let y = 0; y < grid.length; y++) {
    const row = grid[y]!;
    for (let x = 0; x < row.length; x++) {
      if (row[x] === target) return { x, y };
    }
  }
  throw new Error(`Character '${target}' not found in puzzle grid`);
}

export function getStartPoint(puzzle: PuzzleDef): Point {
  return findChar(puzzle.grid, 'S');
}

export function getExitPoint(puzzle: PuzzleDef): Point {
  return findChar(puzzle.grid, 'E');
}

export function isWall(puzzle: PuzzleDef, p: Point): boolean {
  if (p.y < 0 || p.y >= puzzle.grid.length) return true;
  const row = puzzle.grid[p.y]!;
  if (p.x < 0 || p.x >= row.length) return true;
  return row[p.x] === '#';
}

export function computeActivePlates(puzzle: PuzzleDef, positions: Point[]): PlateId[] {
  const active = new Set<PlateId>();
  for (const plate of puzzle.plates) {
    if (positions.some((pos) => pos.x === plate.x && pos.y === plate.y)) {
      active.add(plate.id);
    }
  }
  return Array.from(active).sort();
}

export function isGateOpen(gate: GateDef, activePlates: PlateId[]): boolean {
  const mode = gate.mode ?? 'all';
  if (mode === 'any') {
    return gate.requires.some((req) => activePlates.includes(req));
  }
  return gate.requires.every((req) => activePlates.includes(req));
}

export function computeOpenGates(puzzle: PuzzleDef, activePlates: PlateId[]): string[] {
  return puzzle.gates.filter((g) => isGateOpen(g, activePlates)).map((g) => g.id);
}

function tryMove(
  puzzle: PuzzleDef,
  from: Point,
  action: Action,
  openGates: string[]
): { pos: Point; blocked: boolean } {
  if (action === 'W') return { pos: from, blocked: false };
  const delta = ACTION_DELTAS[action];
  const next: Point = { x: from.x + delta.x, y: from.y + delta.y };
  if (isWall(puzzle, next)) {
    return { pos: from, blocked: true };
  }
  const gateAtNext = puzzle.gates.find((g) => g.x === next.x && g.y === next.y);
  if (gateAtNext && !openGates.includes(gateAtNext.id)) {
    return { pos: from, blocked: true };
  }
  return { pos: next, blocked: false };
}

/**
 * Re-simulates a loop from tick 0 given echoActionLists and currentActions.
 * Deterministic causal simulation: echoes replay their recorded actions,
 * so opening a gate earlier in a later loop allows an earlier echo to pass through.
 */
export function simulateLoop(
  puzzle: PuzzleDef,
  echoActionLists: Action[][],
  currentActions: Action[],
  previousLoopsTotalSteps: number
): GameState {
  const start = getStartPoint(puzzle);
  const exit = getExitPoint(puzzle);

  let playerPos: Point = { ...start };
  const playerTrail: Point[] = [{ ...start }];

  const echoPositions: Point[] = echoActionLists.map(() => ({ ...start }));
  const echoTrails: Point[][] = echoActionLists.map(() => [{ ...start }]);
  const echoBlocked: boolean[] = echoActionLists.map(() => false);

  let activePlates = computeActivePlates(puzzle, [playerPos, ...echoPositions]);
  let openGates = computeOpenGates(puzzle, activePlates);
  let lastEvent: GameState['lastEvent'] = echoActionLists.length > 0 && currentActions.length === 0
    ? 'rewind'
    : 'init';
  let won = samePoint(playerPos, exit);

  for (let t = 0; t < currentActions.length; t++) {
    const prevOpenCount = openGates.length;
    const action = currentActions[t]!;

    // All entities move simultaneously against the gate state at the start of tick t.
    const playerMove = tryMove(puzzle, playerPos, action, openGates);
    playerPos = playerMove.pos;
    playerTrail.push({ ...playerPos });

    for (let i = 0; i < echoActionLists.length; i++) {
      const echoAction: Action = echoActionLists[i]![t] ?? 'W';
      const move = tryMove(puzzle, echoPositions[i]!, echoAction, openGates);
      echoPositions[i] = move.pos;
      echoBlocked[i] = move.blocked;
      echoTrails[i]!.push({ ...move.pos });
    }

    activePlates = computeActivePlates(puzzle, [playerPos, ...echoPositions]);
    openGates = computeOpenGates(puzzle, activePlates);

    if (samePoint(playerPos, exit)) {
      won = true;
      lastEvent = 'win';
      break;
    } else if (openGates.length > prevOpenCount) {
      lastEvent = 'gate_open';
    } else if (playerMove.blocked) {
      lastEvent = 'blocked';
    } else if (action === 'W') {
      lastEvent = 'wait';
    } else {
      lastEvent = 'move';
    }
  }

  const echoes: EchoSnapshot[] = echoPositions.map((pos, index) => ({
    index,
    pos,
    trail: echoTrails[index]!,
    blocked: echoBlocked[index] ?? false,
  }));

  const tick = currentActions.length;
  const totalSteps = previousLoopsTotalSteps + currentActions.length;
  const outOfSteps = !won && tick >= puzzle.maxStepsPerLoop;

  return {
    puzzleId: puzzle.id,
    tick,
    loopIndex: echoActionLists.length,
    playerPos,
    playerTrail,
    currentActions: [...currentActions],
    echoActionLists: echoActionLists.map((list) => [...list]),
    echoes,
    activePlates,
    openGates,
    totalSteps,
    won,
    outOfSteps,
    lastEvent,
  };
}

export function createInitialState(puzzle: PuzzleDef): GameState {
  return simulateLoop(puzzle, [], [], 0);
}

export function applyAction(puzzle: PuzzleDef, state: GameState, action: Action): GameState {
  if (state.won || state.tick >= puzzle.maxStepsPerLoop) {
    return state;
  }
  const previousTotal = state.echoActionLists.reduce((acc, list) => acc + list.length, 0);
  const nextActions = [...state.currentActions, action];
  return simulateLoop(puzzle, state.echoActionLists, nextActions, previousTotal);
}

export function undoAction(puzzle: PuzzleDef, state: GameState): GameState {
  if (state.won || state.currentActions.length === 0) {
    return state;
  }
  const previousTotal = state.echoActionLists.reduce((acc, list) => acc + list.length, 0);
  const nextActions = state.currentActions.slice(0, -1);
  return simulateLoop(puzzle, state.echoActionLists, nextActions, previousTotal);
}

export function rewindLoop(puzzle: PuzzleDef, state: GameState): GameState {
  if (state.won) return state;
  if (state.currentActions.length === 0) return state;
  if (state.loopIndex + 1 >= puzzle.maxLoops) return state;

  const nextEchoLists = [...state.echoActionLists, [...state.currentActions]];
  const previousTotal = nextEchoLists.reduce((acc, list) => acc + list.length, 0);
  return simulateLoop(puzzle, nextEchoLists, [], previousTotal);
}

export function resetCurrentLoop(puzzle: PuzzleDef, state: GameState): GameState {
  if (state.won) return state;
  const previousTotal = state.echoActionLists.reduce((acc, list) => acc + list.length, 0);
  return simulateLoop(puzzle, state.echoActionLists, [], previousTotal);
}

export function resetAllLoops(puzzle: PuzzleDef): GameState {
  return createInitialState(puzzle);
}

/**
 * Server-side verification of a submitted solution.
 * Replays every recorded loop to guarantee no spoofed scores.
 */
export function verifySolution(
  puzzle: PuzzleDef,
  actionHistory: Action[][]
): { valid: boolean; loops: number; steps: number } {
  if (!Array.isArray(actionHistory) || actionHistory.length === 0) {
    return { valid: false, loops: 0, steps: 0 };
  }
  if (actionHistory.length > puzzle.maxLoops) {
    return { valid: false, loops: 0, steps: 0 };
  }

  const validActions = new Set<string>(['U', 'D', 'L', 'R', 'W']);
  for (const loop of actionHistory) {
    if (!Array.isArray(loop) || loop.length === 0 || loop.length > puzzle.maxStepsPerLoop) {
      return { valid: false, loops: 0, steps: 0 };
    }
    for (const act of loop) {
      if (!validActions.has(act)) {
        return { valid: false, loops: 0, steps: 0 };
      }
    }
  }

  const echoLists = actionHistory.slice(0, -1);
  const finalLoop = actionHistory[actionHistory.length - 1]!;
  const previousSteps = echoLists.reduce((sum, l) => sum + l.length, 0);
  const finalState = simulateLoop(puzzle, echoLists, finalLoop, previousSteps);

  return {
    valid: finalState.won,
    loops: actionHistory.length,
    steps: finalState.totalSteps,
  };
}
