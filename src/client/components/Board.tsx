import React from 'react';
import type { Action, GameState, PuzzleDef } from '../../shared/types';

interface BoardProps {
  puzzle: PuzzleDef;
  state: GameState;
  rewindFlash: boolean;
  onAction: (action: Action) => void;
}

const CELL = 52;
const PAD = 10;
const SIZE = CELL * 7 + PAD * 2;

function center(x: number, y: number): { cx: number; cy: number } {
  return {
    cx: PAD + x * CELL + CELL / 2,
    cy: PAD + y * CELL + CELL / 2,
  };
}

const ECHO_COLORS = ['#D97706', '#DC2626'];

export const Board: React.FC<BoardProps> = ({ puzzle, state, rewindFlash, onAction }) => {
  const handleTileClick = (x: number, y: number) => {
    if (state.won) return;
    const dx = x - state.playerPos.x;
    const dy = y - state.playerPos.y;
    if (dx === 0 && dy === 0) {
      onAction('W');
    } else if (dx === 1 && dy === 0) {
      onAction('R');
    } else if (dx === -1 && dy === 0) {
      onAction('L');
    } else if (dx === 0 && dy === 1) {
      onAction('D');
    } else if (dx === 0 && dy === -1) {
      onAction('U');
    }
  };

  return (
    <div
      className={`ink-card relative rounded-md p-1.5 transition-shadow ${
        rewindFlash ? 'animate-rewind' : ''
      }`}
      style={{ width: 'min(88vw, 356px)', aspectRatio: '1 / 1' }}
    >
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="w-full h-full block"
        role="img"
        aria-label={`Echo Step blueprint ${puzzle.code}`}
      >
        <defs>
          <pattern
            id="wallHatch"
            width="8"
            height="8"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <line x1="0" y1="0" x2="0" y2="8" stroke="#2D2B26" strokeWidth="2.5" />
          </pattern>
          <pattern
            id="gateHatch"
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(-45)"
          >
            <line x1="0" y1="0" x2="0" y2="6" stroke="#B91C1C" strokeWidth="2" />
          </pattern>
        </defs>

        {/* Base grid tiles */}
        {puzzle.grid.map((row, y) =>
          row.split('').map((cell, x) => {
            const px = PAD + x * CELL;
            const py = PAD + y * CELL;
            const isWallCell = cell === '#';
            const isStart = cell === 'S';
            const isExit = cell === 'E';
            const dist = Math.abs(x - state.playerPos.x) + Math.abs(y - state.playerPos.y);
            const isAdjacent = !isWallCell && dist === 1 && !state.won;

            return (
              <g
                key={`${x}-${y}`}
                onClick={() => handleTileClick(x, y)}
                style={{ cursor: !isWallCell && dist <= 1 && !state.won ? 'pointer' : 'default' }}
              >
                {isWallCell ? (
                  <>
                    <rect
                      x={px + 1}
                      y={py + 1}
                      width={CELL - 2}
                      height={CELL - 2}
                      rx={3}
                      fill="#1C1B18"
                    />
                    <rect
                      x={px + 2}
                      y={py + 2}
                      width={CELL - 4}
                      height={CELL - 4}
                      rx={2}
                      fill="url(#wallHatch)"
                      opacity={0.45}
                    />
                  </>
                ) : (
                  <rect
                    x={px + 1}
                    y={py + 1}
                    width={CELL - 2}
                    height={CELL - 2}
                    rx={3}
                    fill={isExit ? '#FEF3C7' : isAdjacent ? '#F0EAE0' : '#FAF6EE'}
                    stroke="#1C1B18"
                    strokeOpacity={isAdjacent ? 0.35 : 0.16}
                    strokeWidth={1}
                  />
                )}

                {isStart && (
                  <text
                    x={px + 7}
                    y={py + 14}
                    fontSize="9"
                    fontWeight="700"
                    fill="#5C574F"
                    className="font-mono-tech"
                  >
                    START
                  </text>
                )}

                {isExit && (
                  <g>
                    <circle
                      cx={px + CELL / 2}
                      cy={py + CELL / 2}
                      r={16}
                      fill="none"
                      stroke="#1C1B18"
                      strokeWidth="2"
                      strokeDasharray="3 2"
                    />
                    <circle
                      cx={px + CELL / 2}
                      cy={py + CELL / 2}
                      r={10}
                      fill="#1C1B18"
                    />
                    <text
                      x={px + CELL / 2}
                      y={py + CELL / 2 + 4}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="800"
                      fill="#F6F1E7"
                      className="font-mono-tech"
                    >
                      E
                    </text>
                  </g>
                )}
              </g>
            );
          })
        )}

        {/* Circuit wiring lines connecting plates to their controlled gates */}
        {puzzle.gates.map((gate) => {
          const isOpen = state.openGates.includes(gate.id);
          const gc = center(gate.x, gate.y);
          return gate.requires.map((reqId) => {
            const plate = puzzle.plates.find((p) => p.id === reqId);
            if (!plate) return null;
            const pc = center(plate.x, plate.y);
            const active = state.activePlates.includes(reqId);
            return (
              <line
                key={`${gate.id}-${reqId}`}
                x1={pc.cx}
                y1={pc.cy}
                x2={gc.cx}
                y2={gc.cy}
                stroke={isOpen ? '#059669' : active ? '#D97706' : '#1C1B18'}
                strokeWidth={isOpen ? 2 : 1.25}
                strokeDasharray="4 4"
                strokeOpacity={isOpen ? 0.65 : active ? 0.55 : 0.18}
                pointerEvents="none"
              />
            );
          });
        })}

        {/* Pressure plates */}
        {puzzle.plates.map((plate) => {
          const px = PAD + plate.x * CELL;
          const py = PAD + plate.y * CELL;
          const active = state.activePlates.includes(plate.id);
          return (
            <g key={plate.id} pointerEvents="none">
              <rect
                x={px + 7}
                y={py + 7}
                width={CELL - 14}
                height={CELL - 14}
                rx={5}
                fill={active ? '#059669' : '#EDE5D6'}
                stroke={active ? '#065F46' : '#1C1B18'}
                strokeWidth={active ? 2 : 1.5}
                strokeDasharray={active ? undefined : '4 2'}
              />
              <text
                x={px + CELL / 2}
                y={py + CELL / 2 + 4}
                textAnchor="middle"
                fontSize="13"
                fontWeight="800"
                fill={active ? '#FAF6EE' : '#1C1B18'}
                className="font-mono-tech"
              >
                {plate.id}
              </text>
            </g>
          );
        })}

        {/* Linked gates */}
        {puzzle.gates.map((gate) => {
          const px = PAD + gate.x * CELL;
          const py = PAD + gate.y * CELL;
          const open = state.openGates.includes(gate.id);
          const label = gate.requires.join('+');
          return (
            <g key={gate.id} pointerEvents="none">
              {open ? (
                <>
                  <rect
                    x={px + 4}
                    y={py + 4}
                    width={CELL - 8}
                    height={CELL - 8}
                    rx={4}
                    fill="#D1FAE5"
                    fillOpacity={0.55}
                    stroke="#059669"
                    strokeWidth={1.75}
                    strokeDasharray="3 3"
                  />
                  <text
                    x={px + CELL / 2}
                    y={py + 15}
                    textAnchor="middle"
                    fontSize="8"
                    fontWeight="700"
                    fill="#065F46"
                    className="font-mono-tech"
                  >
                    OPEN
                  </text>
                </>
              ) : (
                <>
                  <rect
                    x={px + 4}
                    y={py + 4}
                    width={CELL - 8}
                    height={CELL - 8}
                    rx={4}
                    fill="#FEE2E2"
                    stroke="#B91C1C"
                    strokeWidth={2}
                  />
                  <rect
                    x={px + 5}
                    y={py + 5}
                    width={CELL - 10}
                    height={CELL - 10}
                    rx={3}
                    fill="url(#gateHatch)"
                    opacity={0.35}
                  />
                  <rect
                    x={px + 10}
                    y={py + 16}
                    width={CELL - 20}
                    height={20}
                    rx={3}
                    fill="#B91C1C"
                  />
                  <text
                    x={px + CELL / 2}
                    y={py + 29}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="800"
                    fill="#FFF7ED"
                    className="font-mono-tech"
                  >
                    {label}
                  </text>
                </>
              )}
            </g>
          );
        })}

        {/* Echo trails */}
        {state.echoes.map((echo) => {
          const color = ECHO_COLORS[echo.index % ECHO_COLORS.length]!;
          if (echo.trail.length < 2) return null;
          const pts = echo.trail
            .map((p) => {
              const c = center(p.x, p.y);
              return `${c.cx},${c.cy}`;
            })
            .join(' ');
          return (
            <polyline
              key={`trail-${echo.index}`}
              points={pts}
              fill="none"
              stroke={color}
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="4 4"
              opacity={0.6}
              pointerEvents="none"
            />
          );
        })}

        {/* Active player trail */}
        {state.playerTrail.length >= 2 && (
          <polyline
            points={state.playerTrail
              .map((p) => {
                const c = center(p.x, p.y);
                return `${c.cx},${c.cy}`;
              })
              .join(' ')}
            fill="none"
            stroke="#1D4ED8"
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={0.38}
            pointerEvents="none"
          />
        )}

        {/* Echo actors */}
        {state.echoes.map((echo) => {
          const c = center(echo.pos.x, echo.pos.y);
          const color = ECHO_COLORS[echo.index % ECHO_COLORS.length]!;
          const offset = (echo.index + 1) * 2;
          return (
            <g key={`echo-${echo.index}`} pointerEvents="none">
              <circle
                cx={c.cx - offset}
                cy={c.cy - offset}
                r={14}
                fill={color}
                fillOpacity={0.22}
                stroke={color}
                strokeWidth={2.5}
              />
              <text
                x={c.cx - offset}
                y={c.cy - offset + 4}
                textAnchor="middle"
                fontSize="10"
                fontWeight="800"
                fill={color}
                className="font-mono-tech"
              >
                E{echo.index + 1}
              </text>
            </g>
          );
        })}

        {/* Active player actor */}
        {(() => {
          const pc = center(state.playerPos.x, state.playerPos.y);
          return (
            <g pointerEvents="none">
              <circle
                cx={pc.cx}
                cy={pc.cy}
                r={15}
                fill="#1D4ED8"
                stroke="#1C1B18"
                strokeWidth={2}
              />
              <circle cx={pc.cx} cy={pc.cy} r={4.5} fill="#FAF6EE" />
            </g>
          );
        })()}
      </svg>
    </div>
  );
};
