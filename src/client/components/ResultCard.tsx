import React, { useState } from 'react';
import { buildShareComment, formatCountdownToNextUtcDay } from '../../shared/daily';
import type { DailyCommunityStats, PuzzleDef } from '../../shared/types';

interface ResultCardProps {
  dateKey: string;
  puzzle: PuzzleDef;
  loops: number;
  steps: number;
  streak: number;
  flairGranted?: string | undefined;
  stats: DailyCommunityStats | null;
  username: string;
  onShareComment: () => Promise<{ ok: boolean; alreadyShared?: boolean; commentText: string; error?: string }>;
  onReplay: () => void;
  onOpenArchive: () => void;
  onClose: () => void;
}

export const ResultCard: React.FC<ResultCardProps> = ({
  dateKey,
  puzzle,
  loops,
  steps,
  streak,
  flairGranted,
  stats,
  username,
  onShareComment,
  onReplay,
  onOpenArchive,
  onClose,
}) => {
  const [shareStatus, setShareStatus] = useState<'idle' | 'posting' | 'posted' | 'copied'>('idle');
  const [shareNote, setShareNote] = useState<string>('');
  const isPar = loops <= puzzle.parLoops && steps <= puzzle.parSteps;

  const histogram = stats?.stepHistogram ?? {
    '≤ Par': isPar ? 1 : 0,
    '+1–2': !isPar && steps - puzzle.parSteps <= 2 ? 1 : 0,
    '+3–5': !isPar && steps - puzzle.parSteps > 2 && steps - puzzle.parSteps <= 5 ? 1 : 0,
    '+6+': !isPar && steps - puzzle.parSteps > 5 ? 1 : 0,
  };
  const maxBucket = Math.max(1, ...Object.values(histogram));

  const handleShare = async () => {
    setShareStatus('posting');
    setShareNote('');
    const res = await onShareComment();
    if (res.ok) {
      setShareStatus('posted');
      setShareNote(res.alreadyShared ? 'Already posted to comments today.' : 'Posted to thread comments!');
    } else {
      try {
        await navigator.clipboard.writeText(res.commentText);
        setShareStatus('copied');
        setShareNote('Copied spoiler-free card to clipboard!');
      } catch {
        setShareStatus('idle');
        setShareNote(res.error ?? 'Copy failed.');
      }
    }
  };

  const handleCopyOnly = async () => {
    const text = buildShareComment({ dateKey, puzzle, loops, steps, streak });
    try {
      await navigator.clipboard.writeText(text);
      setShareStatus('copied');
      setShareNote('Copied to clipboard.');
    } catch {
      setShareNote('Clipboard unavailable.');
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#1C1B18]/55 p-3">
      <div className="ink-card w-full max-w-[380px] rounded-lg p-4 flex flex-col gap-3 max-h-[94dvh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="font-mono-tech text-[10px] tracking-widest uppercase text-[#5C574F]">
              {puzzle.code} · {dateKey}
            </div>
            <h2 className="text-lg font-extrabold tracking-tight leading-tight">
              {puzzle.title} — Cleared
            </h2>
          </div>
          <span
            className={`font-mono-tech text-[11px] font-bold px-2 py-0.5 rounded border border-[#1C1B18] ${
              isPar ? 'bg-[#059669] text-white' : 'bg-[#EDE5D6] text-[#1C1B18]'
            }`}
          >
            {isPar ? '★ PAR' : 'SOLVED'}
          </span>
        </div>

        {/* Core metrics */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded border border-[#1C1B18]/25 bg-[#F6F1E7] py-1.5">
            <div className="font-mono-tech text-lg font-extrabold">{loops}</div>
            <div className="text-[10px] uppercase tracking-wider text-[#5C574F]">
              Loops (Par {puzzle.parLoops})
            </div>
          </div>
          <div className="rounded border border-[#1C1B18]/25 bg-[#F6F1E7] py-1.5">
            <div className="font-mono-tech text-lg font-extrabold">{steps}</div>
            <div className="text-[10px] uppercase tracking-wider text-[#5C574F]">
              Steps (Par {puzzle.parSteps})
            </div>
          </div>
          <div className="rounded border border-[#1C1B18]/25 bg-[#F6F1E7] py-1.5">
            <div className="font-mono-tech text-lg font-extrabold">{streak || 1}</div>
            <div className="text-[10px] uppercase tracking-wider text-[#5C574F]">
              Day Streak
            </div>
          </div>
        </div>

        {flairGranted && (
          <div className="flex items-center justify-between rounded border border-[#1C1B18]/30 bg-[#FEF3C7] px-2.5 py-1.5 text-xs">
            <span className="text-[#5C574F] font-medium">Subreddit Flair Unlocked</span>
            <span className="font-mono-tech font-bold text-[#1C1B18]">{flairGranted}</span>
          </div>
        )}

        {/* Community Redis Histogram */}
        <div className="rounded border border-[#1C1B18]/20 bg-[#F6F1E7] p-2.5">
          <div className="flex items-center justify-between text-[11px] mb-2">
            <span className="font-bold uppercase tracking-wider text-[#1C1B18]">
              Community Distribution
            </span>
            <span className="font-mono-tech text-[#5C574F]">
              {stats ? `${stats.totalSolves} solved` : 'Local preview'}
              {stats?.userPercentile !== undefined ? ` · Top ${Math.max(1, 100 - stats.userPercentile + 1)}%` : ''}
            </span>
          </div>
          <div className="flex flex-col gap-1.5">
            {Object.entries(histogram).map(([label, count]) => {
              const pct = Math.max(6, Math.round((count / maxBucket) * 100));
              const isParBucket = label === '≤ Par';
              return (
                <div key={label} className="flex items-center gap-2 text-[11px] font-mono-tech">
                  <span className="w-11 text-right text-[#5C574F] shrink-0">{label}</span>
                  <div className="flex-1 h-4 bg-[#EDE5D6] rounded-sm overflow-hidden">
                    <div
                      className="h-full rounded-sm transition-all"
                      style={{
                        width: `${count > 0 ? pct : 0}%`,
                        backgroundColor: isParBucket ? '#059669' : '#1D4ED8',
                      }}
                    />
                  </div>
                  <span className="w-6 text-right font-bold">{count}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Top 5 Leaderboard */}
        {stats && stats.leaderboard.length > 0 && (
          <div className="rounded border border-[#1C1B18]/20 bg-[#FAF6EE] p-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#1C1B18] mb-1.5">
              Today&apos;s Fastest Architects
            </div>
            <div className="flex flex-col gap-1 text-xs font-mono-tech">
              {stats.leaderboard.slice(0, 5).map((entry, idx) => (
                <div
                  key={`${entry.username}-${idx}`}
                  className={`flex items-center justify-between px-1.5 py-0.5 rounded ${
                    entry.username === username ? 'bg-[#DBEAFE] font-bold' : ''
                  }`}
                >
                  <span className="truncate">
                    #{idx + 1} u/{entry.username}
                  </span>
                  <span className="shrink-0 text-[#5C574F]">
                    {entry.loops}L · {entry.steps}S
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Share actions */}
        <div className="flex gap-2">
          <button
            type="button"
            disabled={shareStatus === 'posting'}
            onClick={() => void handleShare()}
            className="ink-btn flex-1 rounded bg-[#1C1B18] text-[#FAF6EE] py-2 px-3 text-xs font-bold tracking-wide cursor-pointer hover:bg-[#312F29]"
          >
            {shareStatus === 'posting'
              ? 'Posting...'
              : shareStatus === 'posted'
                ? '✓ Posted to Comments'
                : 'Share to Comments'}
          </button>
          <button
            type="button"
            onClick={() => void handleCopyOnly()}
            className="ink-btn rounded bg-[#F6F1E7] text-[#1C1B18] py-2 px-3 text-xs font-bold cursor-pointer hover:bg-[#EDE5D6]"
          >
            Copy
          </button>
        </div>

        {shareNote && (
          <div className="text-center text-[11px] font-medium text-[#059669]">{shareNote}</div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between pt-1 border-t border-[#1C1B18]/15 text-xs">
          <span className="font-mono-tech text-[11px] text-[#5C574F]">
            Next in {formatCountdownToNextUtcDay()}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onReplay}
              className="underline font-semibold text-[#1C1B18] cursor-pointer"
            >
              Replay
            </button>
            <button
              type="button"
              onClick={onOpenArchive}
              className="underline font-semibold text-[#1D4ED8] cursor-pointer"
            >
              Archive
            </button>
            <button
              type="button"
              onClick={onClose}
              className="underline font-semibold text-[#5C574F] cursor-pointer"
            >
              View Board
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
