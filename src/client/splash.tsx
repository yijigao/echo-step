import './index.css';

import { context, requestExpandedMode } from '@devvit/web/client';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { getUtcDateKey, selectPuzzleForDate } from '../shared/daily';
import { PUZZLES } from '../shared/puzzles';
import type { InitApiResponse } from '../shared/types';
import { MiniBlueprint } from './components/MiniBlueprint';

export const Splash = () => {
  const [initData, setInitData] = useState<InitApiResponse | null>(null);
  const todayKey = initData?.todayKey ?? getUtcDateKey();
  const puzzle = selectPuzzleForDate(todayKey, PUZZLES);

  useEffect(() => {
    let active = true;
    fetch('/api/init')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: InitApiResponse | null) => {
        if (active && data) setInitData(data);
      })
      .catch(() => {
        // Fallback cleanly to local date preview
      });
    return () => {
      active = false;
    };
  }, []);

  const solvedToday = Boolean(initData?.todayRecord);
  const totalSolves = initData?.stats.totalSolves ?? 0;
  const streak = initData?.streak ?? 0;
  const username = initData?.username ?? context.username ?? 'Architect';

  return (
    <div className="blueprint-bg w-full h-dvh flex flex-col items-center justify-center p-4">
      <div className="ink-card w-full max-w-[400px] rounded-lg p-5 flex flex-col items-center gap-4 text-center">
        <div className="w-full flex items-center justify-between text-[11px] font-mono-tech text-[#5C574F] border-b border-[#1C1B18]/15 pb-2">
          <span>DAILY BLUEPRINT · {puzzle.code}</span>
          <span>{todayKey}</span>
        </div>

        <div className="flex items-center gap-4 w-full justify-center">
          <MiniBlueprint puzzle={puzzle} />
          <div className="text-left flex-1 min-w-0">
            <h1 className="text-2xl font-black tracking-tight leading-none">ECHO STEP</h1>
            <p className="text-sm font-bold text-[#1D4ED8] mt-1 truncate">{puzzle.title}</p>
            <p className="text-xs text-[#5C574F] mt-1 leading-snug">
              Rewind time and cooperate with your past self to unlock today&apos;s blueprint.
            </p>
            <div className="flex flex-wrap gap-1.5 mt-2 font-mono-tech text-[10px]">
              <span className="px-1.5 py-0.5 rounded bg-[#EDE5D6] border border-[#1C1B18]/25">
                PAR {puzzle.parLoops}L · {puzzle.parSteps}S
              </span>
              {streak > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-[#FEF3C7] border border-[#1C1B18]/25 font-bold">
                  🔥 {streak}d
                </span>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            try {
              requestExpandedMode(e.nativeEvent, 'game');
            } catch {
              window.location.href = '/game.html';
            }
          }}
          className="ink-btn w-full rounded-md bg-[#1C1B18] text-[#FAF6EE] py-2.5 px-4 text-sm font-extrabold tracking-wide cursor-pointer hover:bg-[#312F29]"
        >
          {solvedToday ? 'VIEW RESULT / REPLAY' : 'PLAY TODAY’S BLUEPRINT →'}
        </button>

        <div className="w-full flex items-center justify-between text-[11px] font-mono-tech text-[#5C574F]">
          <span>u/{username}</span>
          <span>
            {totalSolves > 0
              ? `${totalSolves} ${totalSolves === 1 ? 'player' : 'players'} solved today`
              : 'Be the first to solve today'}
          </span>
        </div>
      </div>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
