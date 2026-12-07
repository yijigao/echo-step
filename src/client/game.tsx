import './index.css';

import { StrictMode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  buildShareComment,
  getRecentDateKeys,
  getUtcDateKey,
  selectPuzzleForDate,
} from '../shared/daily';
import { PUZZLES } from '../shared/puzzles';
import {
  applyAction,
  createInitialState,
  resetAllLoops,
  resetCurrentLoop,
  rewindLoop,
  undoAction,
} from '../shared/engine';
import type {
  Action,
  DailyCommunityStats,
  GameState,
  InitApiResponse,
  ShareCommentResponse,
  SubmitSolveResponse,
} from '../shared/types';
import { synth } from './audio/synth';
import { Board } from './components/Board';
import { ResultCard } from './components/ResultCard';

export const Game = () => {
  const [initData, setInitData] = useState<InitApiResponse | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>(() => getUtcDateKey());
  const puzzle = useMemo(() => selectPuzzleForDate(selectedDate, PUZZLES), [selectedDate]);

  const [state, setState] = useState<GameState>(() => createInitialState(puzzle));
  const [rewindFlash, setRewindFlash] = useState(false);
  const [muted, setMuted] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [showArchive, setShowArchive] = useState(false);
  const [showResult, setShowResult] = useState(false);

  const [dateStats, setDateStats] = useState<DailyCommunityStats | null>(null);
  const [streak, setStreak] = useState(0);
  const [completedDates, setCompletedDates] = useState<string[]>([]);
  const [flairGranted, setFlairGranted] = useState<string | undefined>(undefined);
  const submittedRef = useRef<string | null>(null);

  const archiveKeys = useMemo(
    () => initData?.archiveKeys ?? getRecentDateKeys(5),
    [initData]
  );

  // Initial load from Devvit server
  useEffect(() => {
    let active = true;
    fetch('/api/init')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: InitApiResponse | null) => {
        if (!active || !data) return;
        setInitData(data);
        setSelectedDate(data.todayKey);
        setDateStats(data.stats);
        setStreak(data.streak);
        setCompletedDates(data.completedDates);
        if (data.todayRecord?.flairGranted) {
          setFlairGranted(data.todayRecord.flairGranted);
        }
      })
      .catch(() => {
        // Local standalone preview works without server
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSelectDate = useCallback(
    (dk: string) => {
      setSelectedDate(dk);
      setState(createInitialState(selectPuzzleForDate(dk, PUZZLES)));
      setShowHint(false);
      setShowResult(false);
      submittedRef.current = null;
      if (initData && dk === initData.todayKey) {
        setDateStats(initData.stats);
      }
    },
    [initData]
  );

  // Fetch stats when switching to an archive date
  useEffect(() => {
    if (initData && selectedDate === initData.todayKey) return;
    let active = true;
    fetch(`/api/stats?date=${encodeURIComponent(selectedDate)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { stats?: DailyCommunityStats } | null) => {
        if (active && data?.stats) setDateStats(data.stats);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [selectedDate, initData]);

  // Trigger win submission once per solve
  useEffect(() => {
    if (!state.won) return;
    const solveKey = `${selectedDate}:${state.loopIndex}:${state.totalSteps}`;
    if (submittedRef.current === solveKey) return;
    submittedRef.current = solveKey;

    synth.playWin();
    const timer = window.setTimeout(() => setShowResult(true), 240);

    const actionHistory: Action[][] = [...state.echoActionLists, state.currentActions];
    fetch('/api/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dateKey: selectedDate,
        puzzleId: puzzle.id,
        loops: state.loopIndex + 1,
        steps: state.totalSteps,
        actionHistory,
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: SubmitSolveResponse | null) => {
        if (!data || !data.ok) return;
        setDateStats(data.stats);
        setStreak(data.streak);
        if (data.flairGranted) setFlairGranted(data.flairGranted);
        setCompletedDates((prev) =>
          prev.includes(selectedDate) ? prev : [...prev, selectedDate]
        );
      })
      .catch(() => {
        setCompletedDates((prev) =>
          prev.includes(selectedDate) ? prev : [...prev, selectedDate]
        );
      });

    return () => window.clearTimeout(timer);
  }, [state, selectedDate, puzzle.id]);

  const handleAction = useCallback(
    (action: Action) => {
      setState((prev) => {
        if (prev.won || prev.outOfSteps) return prev;
        const next = applyAction(puzzle, prev, action);
        if (next.lastEvent === 'win') {
          // Win sound plays in effect
        } else if (next.lastEvent === 'gate_open') {
          synth.playGateOpen();
        } else if (next.lastEvent === 'blocked') {
          synth.playBlocked();
        } else if (next.lastEvent === 'wait') {
          synth.playWait();
        } else if (next.lastEvent === 'move') {
          synth.playStep();
        }
        return next;
      });
    },
    [puzzle]
  );

  const handleRewind = useCallback(() => {
    setState((prev) => {
      if (prev.won || prev.currentActions.length === 0 || prev.loopIndex + 1 >= puzzle.maxLoops) {
        return prev;
      }
      synth.playRewind();
      setRewindFlash(true);
      window.setTimeout(() => setRewindFlash(false), 360);
      return rewindLoop(puzzle, prev);
    });
  }, [puzzle]);

  const handleUndo = useCallback(() => {
    setState((prev) => undoAction(puzzle, prev));
  }, [puzzle]);

  const handleResetLoop = useCallback(() => {
    setState((prev) => resetCurrentLoop(puzzle, prev));
  }, [puzzle]);

  const handleResetAll = useCallback(() => {
    submittedRef.current = null;
    setShowResult(false);
    setState(resetAllLoops(puzzle));
  }, [puzzle]);

  // Keyboard bindings
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showArchive) return;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        handleAction('U');
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        handleAction('D');
      } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        handleAction('L');
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        handleAction('R');
      } else if (e.key === ' ') {
        e.preventDefault();
        handleAction('W');
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        handleRewind();
      } else if (e.key === 'z' || e.key === 'Z' || e.key === 'Backspace') {
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleAction, handleRewind, handleUndo, showArchive]);

  const toggleMute = () => {
    synth.muted = !muted;
    setMuted(!muted);
  };

  const handleShareComment = async (): Promise<ShareCommentResponse> => {
    const fallbackText = buildShareComment({
      dateKey: selectedDate,
      puzzle,
      loops: state.loopIndex + 1,
      steps: state.totalSteps,
      streak,
    });
    try {
      const res = await fetch('/api/share-comment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dateKey: selectedDate,
          puzzleId: puzzle.id,
          loops: state.loopIndex + 1,
          steps: state.totalSteps,
        }),
      });
      if (!res.ok) {
        return { ok: false, commentText: fallbackText, error: 'Share endpoint unavailable' };
      }
      return (await res.json()) as ShareCommentResponse;
    } catch {
      return { ok: false, commentText: fallbackText, error: 'Offline preview' };
    }
  };

  const canRewind =
    !state.won && state.currentActions.length > 0 && state.loopIndex + 1 < puzzle.maxLoops;

  const inlinePrompt = state.won
    ? 'Blueprint cleared! Tap Results to compare with the community.'
    : state.outOfSteps
      ? canRewind
        ? 'Loop step limit reached — press REWIND to lock this echo or Undo.'
        : 'Out of steps on final loop — Undo or Reset to try another route.'
      : state.loopIndex === 0 && state.tick === 0
        ? 'Step onto Plate A, then press REWIND so your echo holds it for you.'
        : state.loopIndex === 0 && state.activePlates.length > 0 && canRewind
          ? 'Plate held! Press REWIND (R) now to freeze this echo and run Loop 2.'
          : `${puzzle.subtitle}`;

  return (
    <div className="blueprint-bg w-full h-dvh flex flex-col items-center justify-between py-2 px-3 overflow-hidden">
      {/* Top Bar */}
      <header className="w-full max-w-[420px] flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="font-black text-sm tracking-tight">ECHO STEP</span>
            <span className="font-mono-tech text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#1C1B18] text-[#FAF6EE]">
              {puzzle.code}
            </span>
            {selectedDate !== (initData?.todayKey ?? getUtcDateKey()) && (
              <span className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded bg-[#FEF3C7] border border-[#1C1B18]/30">
                ARCHIVE
              </span>
            )}
          </div>
          <div className="text-[11px] text-[#5C574F] truncate">
            {puzzle.title} · Par {puzzle.parLoops}L / {puzzle.parSteps}S
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowArchive(true)}
            className="ink-btn rounded bg-[#FAF6EE] px-2 py-1 text-[11px] font-bold cursor-pointer"
            title="Past 5 Daily Blueprints"
          >
            Archive
          </button>
          <button
            type="button"
            onClick={() => setShowHint((h) => !h)}
            className={`ink-btn rounded px-2 py-1 text-[11px] font-bold cursor-pointer ${
              showHint ? 'bg-[#FEF3C7]' : 'bg-[#FAF6EE]'
            }`}
            title="Toggle Hint"
          >
            Hint
          </button>
          <button
            type="button"
            onClick={toggleMute}
            className="ink-btn rounded bg-[#FAF6EE] px-2 py-1 text-[11px] font-bold cursor-pointer"
            title={muted ? 'Unmute sound' : 'Mute sound'}
          >
            {muted ? '🔇' : '🔊'}
          </button>
        </div>
      </header>

      {/* Main Board & Contextual Hint */}
      <main className="flex-1 w-full max-w-[420px] flex flex-col items-center justify-center gap-1.5 min-h-0">
        {showHint && (
          <div className="w-full max-w-[356px] rounded border border-[#1C1B18]/40 bg-[#FEF3C7] px-2.5 py-1 text-[11px] text-[#1C1B18] leading-snug">
            <strong className="font-mono-tech mr-1">HINT:</strong>
            {puzzle.hint}
          </div>
        )}

        <Board
          puzzle={puzzle}
          state={state}
          rewindFlash={rewindFlash}
          onAction={handleAction}
        />

        <p className="text-[11px] text-center text-[#5C574F] max-w-[356px] leading-tight min-h-[28px] flex items-center justify-center">
          {inlinePrompt}
        </p>
      </main>

      {/* Timeline + Controls */}
      <footer className="w-full max-w-[420px] flex flex-col gap-2">
        {/* Timeline strip */}
        <div className="ink-card rounded-md px-2.5 py-1.5 flex flex-col gap-1">
          <div className="flex items-center justify-between text-[11px] font-mono-tech">
            <span className="font-bold">
              LOOP {state.loopIndex + 1}/{puzzle.maxLoops}
              {state.echoes.length > 0 && (
                <span className="ml-1.5 text-[#D97706]">
                  ({state.echoes.length} {state.echoes.length === 1 ? 'Echo' : 'Echoes'})
                </span>
              )}
            </span>
            <span className="text-[#5C574F]">
              TICK {String(state.tick).padStart(2, '0')}/{puzzle.maxStepsPerLoop} · TOTAL {state.totalSteps}
            </span>
          </div>
          <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${puzzle.maxStepsPerLoop}, minmax(0, 1fr))` }}>
            {Array.from({ length: puzzle.maxStepsPerLoop }, (_, i) => {
              const filled = i < state.tick;
              return (
                <div
                  key={i}
                  className="h-1.5 rounded-[2px] transition-colors"
                  style={{
                    backgroundColor: filled
                      ? state.won
                        ? '#059669'
                        : '#1D4ED8'
                      : '#E2DACB',
                  }}
                />
              );
            })}
          </div>
        </div>

        {/* Action bar */}
        <div className="flex items-center justify-between gap-2">
          {/* Compact D-Pad */}
          <div className="grid grid-cols-3 gap-1 w-[126px] shrink-0">
            <div />
            <button
              type="button"
              onClick={() => handleAction('U')}
              disabled={state.won || state.outOfSteps}
              className="ink-btn h-8 rounded bg-[#FAF6EE] text-xs font-black cursor-pointer"
              aria-label="Move Up"
            >
              ▲
            </button>
            <div />
            <button
              type="button"
              onClick={() => handleAction('L')}
              disabled={state.won || state.outOfSteps}
              className="ink-btn h-8 rounded bg-[#FAF6EE] text-xs font-black cursor-pointer"
              aria-label="Move Left"
            >
              ◀
            </button>
            <button
              type="button"
              onClick={() => handleAction('W')}
              disabled={state.won || state.outOfSteps}
              className="ink-btn h-8 rounded bg-[#EDE5D6] text-[10px] font-mono-tech font-bold cursor-pointer"
              title="Wait 1 tick (Space)"
            >
              WAIT
            </button>
            <button
              type="button"
              onClick={() => handleAction('R')}
              disabled={state.won || state.outOfSteps}
              className="ink-btn h-8 rounded bg-[#FAF6EE] text-xs font-black cursor-pointer"
              aria-label="Move Right"
            >
              ▶
            </button>
            <div />
            <button
              type="button"
              onClick={() => handleAction('D')}
              disabled={state.won || state.outOfSteps}
              className="ink-btn h-8 rounded bg-[#FAF6EE] text-xs font-black cursor-pointer"
              aria-label="Move Down"
            >
              ▼
            </button>
            <div />
          </div>

          {/* Primary Loop Controls */}
          <div className="flex-1 flex flex-col gap-1.5">
            {state.won ? (
              <button
                type="button"
                onClick={() => setShowResult(true)}
                className="ink-btn w-full h-11 rounded bg-[#059669] text-white text-xs font-extrabold tracking-wider cursor-pointer"
              >
                VIEW RESULTS &amp; SHARE
              </button>
            ) : (
              <button
                type="button"
                disabled={!canRewind}
                onClick={handleRewind}
                className={`ink-btn w-full h-11 rounded text-xs font-extrabold tracking-wider cursor-pointer ${
                  canRewind
                    ? 'bg-[#D97706] text-white hover:bg-[#B45309]'
                    : 'bg-[#EDE5D6] text-[#5C574F]'
                }`}
              >
                ⟲ REWIND &amp; SPAWN ECHO ({puzzle.maxLoops - state.loopIndex - 1} LEFT)
              </button>
            )}

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                disabled={state.won || state.currentActions.length === 0}
                onClick={handleUndo}
                className="ink-btn h-8 rounded bg-[#FAF6EE] text-[11px] font-bold cursor-pointer"
              >
                Undo
              </button>
              <button
                type="button"
                disabled={state.won || state.currentActions.length === 0}
                onClick={handleResetLoop}
                className="ink-btn h-8 rounded bg-[#FAF6EE] text-[11px] font-bold cursor-pointer"
              >
                Loop 0
              </button>
              <button
                type="button"
                onClick={handleResetAll}
                className="ink-btn h-8 rounded bg-[#FAF6EE] text-[11px] font-bold cursor-pointer"
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      </footer>

      {/* Result Card Overlay */}
      {showResult && state.won && (
        <ResultCard
          dateKey={selectedDate}
          puzzle={puzzle}
          loops={state.loopIndex + 1}
          steps={state.totalSteps}
          streak={streak}
          flairGranted={flairGranted}
          stats={dateStats}
          username={initData?.username ?? 'player'}
          onShareComment={handleShareComment}
          onReplay={handleResetAll}
          onOpenArchive={() => {
            setShowResult(false);
            setShowArchive(true);
          }}
          onClose={() => setShowResult(false)}
        />
      )}

      {/* Archive Drawer */}
      {showArchive && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#1C1B18]/55 p-3">
          <div className="ink-card w-full max-w-[360px] rounded-lg p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-extrabold">Daily Blueprint Archive</h2>
                <p className="text-[11px] text-[#5C574F]">
                  Switch between today and recent daily puzzles
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowArchive(false)}
                className="ink-btn rounded px-2 py-0.5 text-xs font-bold bg-[#F6F1E7] cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="flex flex-col gap-1.5">
              {archiveKeys.map((dk, i) => {
                const p = selectPuzzleForDate(dk, PUZZLES);
                const solved = completedDates.includes(dk);
                const isSelected = dk === selectedDate;
                return (
                  <button
                    key={dk}
                    type="button"
                    onClick={() => {
                      handleSelectDate(dk);
                      setShowArchive(false);
                    }}
                    className={`ink-btn flex items-center justify-between rounded px-3 py-2 text-left cursor-pointer ${
                      isSelected ? 'bg-[#1C1B18] text-[#FAF6EE]' : 'bg-[#FAF6EE] text-[#1C1B18]'
                    }`}
                  >
                    <div>
                      <div className="font-mono-tech text-[10px] opacity-75">
                        {i === 0 ? `TODAY · ${dk}` : dk} · {p.code}
                      </div>
                      <div className="text-xs font-bold">{p.title}</div>
                    </div>
                    <span className="font-mono-tech text-[11px] font-bold">
                      {solved ? '✓' : `Par ${p.parSteps}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Game />
  </StrictMode>
);
