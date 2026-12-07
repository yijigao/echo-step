import React from 'react';
import type { PuzzleDef } from '../../shared/types';

interface MiniBlueprintProps {
  puzzle: PuzzleDef;
}

export const MiniBlueprint: React.FC<MiniBlueprintProps> = ({ puzzle }) => {
  const cell = 18;
  const pad = 4;
  const size = cell * 7 + pad * 2;

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="w-28 h-28 ink-card rounded-md p-1 bg-[#FAF6EE]"
      aria-label={`Preview of ${puzzle.code}`}
    >
      {puzzle.grid.map((row, y) =>
        row.split('').map((ch, x) => {
          const px = pad + x * cell;
          const py = pad + y * cell;
          const isWall = ch === '#';
          const plate = puzzle.plates.find((p) => p.x === x && p.y === y);
          const gate = puzzle.gates.find((g) => g.x === x && g.y === y);

          let fill = '#FAF6EE';
          if (isWall) fill = '#1C1B18';
          else if (ch === 'S') fill = '#1D4ED8';
          else if (ch === 'E') fill = '#D97706';
          else if (plate) fill = '#059669';
          else if (gate) fill = '#B91C1C';

          return (
            <rect
              key={`${x}-${y}`}
              x={px + 1}
              y={py + 1}
              width={cell - 2}
              height={cell - 2}
              rx={2}
              fill={fill}
              stroke="#1C1B18"
              strokeOpacity={isWall ? 0 : 0.14}
              strokeWidth={0.75}
            />
          );
        })
      )}
    </svg>
  );
};
