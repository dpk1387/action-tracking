import React, { useMemo, useState } from 'react';
import {
  PUSH_FOLD_DEPTHS,
  PUSH_FOLD_POSITIONS,
  getPushFoldRange,
} from '@/lib/toolsMath';

export default function PushFoldNashToolPanel() {
  const [depth, setDepth] = useState(10);
  const [position, setPosition] = useState('SB');
  const [action, setAction] = useState('push'); // 'push' | 'call'
  const [ante, setAnte] = useState('bba'); // 'bba' | 'none'
  const [activeCell, setActiveCell] = useState(null);

  const range = useMemo(
    () => getPushFoldRange({ depth, position, action, ante }),
    [depth, position, action, ante]
  );

  const isPush = action === 'push';
  const activeBg = isPush
    ? 'bg-emerald-700/80 border-emerald-500/70 text-white'
    : 'bg-sky-700/80 border-sky-500/70 text-white';

  return (
    <div className="space-y-5">
      {/* Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Action + Ante + Position */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-xl bg-[#121417] p-1 border border-[#2a2f37]">
              <button
                type="button"
                onClick={() => setAction('push')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                  isPush ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Push (All-In)
              </button>
              <button
                type="button"
                onClick={() => setAction('call')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                  !isPush ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Call vs Jam
              </button>
            </div>

            <div className="inline-flex rounded-xl bg-[#121417] p-1 border border-[#2a2f37]">
              <button
                type="button"
                onClick={() => setAnte('bba')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                  ante === 'bba' ? 'bg-[#2a2f37] text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                BB Ante
              </button>
              <button
                type="button"
                onClick={() => setAnte('none')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                  ante === 'none' ? 'bg-[#2a2f37] text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                No Ante
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-400 mr-1">
              {isPush ? 'Position:' : 'Opponent jammed from:'}
            </span>
            {PUSH_FOLD_POSITIONS.map((pos) => (
              <button
                key={pos.id}
                type="button"
                onClick={() => setPosition(pos.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors whitespace-nowrap ${
                  position === pos.id
                    ? 'bg-[#2a2f37] border-slate-500 text-white'
                    : 'bg-[#121417] border-[#2a2f37] text-slate-400 hover:text-slate-200'
                }`}
              >
                {pos.label}
              </button>
            ))}
          </div>
        </div>

        {/* Stack Depth */}
        <div className="lg:col-span-5 rounded-xl border border-[#2a2f37] bg-[#121417] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-300">Effective Stack</span>
            <span className="text-lg font-mono font-bold text-white tabular-nums">{depth} BB</span>
          </div>
          <input
            type="range"
            min={3}
            max={20}
            step={1}
            value={depth}
            onChange={(e) => setDepth(Number(e.target.value))}
            className="w-full accent-emerald-500 cursor-pointer"
          />
          <div className="flex flex-wrap gap-1">
            {PUSH_FOLD_DEPTHS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDepth(d)}
                className={`px-2 py-0.5 rounded text-[11px] font-mono cursor-pointer transition-colors tabular-nums ${
                  depth === d
                    ? 'bg-emerald-600 text-white font-bold'
                    : 'bg-[#1a1d22] text-slate-400 hover:text-white'
                }`}
              >
                {d}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Range summary band */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2a2f37] bg-[#121417] px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <span className="text-slate-400 mr-1.5">{isPush ? 'Push range:' : 'Call range:'}</span>
            <span className={`text-base font-mono font-bold tabular-nums ${isPush ? 'text-emerald-400' : 'text-sky-400'}`}>
              {range.rangePct.toFixed(1)}%
            </span>
          </div>
          <span className="text-slate-600">·</span>
          <span className="text-slate-300 font-mono tabular-nums">
            {range.totalCombos} / 1,326 combos
          </span>
          <span className="text-slate-600">·</span>
          <span className="text-slate-400">
            {position} · {depth} BB · {ante === 'bba' ? 'BB Ante' : 'No Ante'}
          </span>
        </div>

        <div className="text-slate-300 font-mono tabular-nums">
          {activeCell ? (
            <span>
              <strong className="text-white">{activeCell.hand}</strong> · {activeCell.combos} combos ·{' '}
              <span className={activeCell.inRange ? (isPush ? 'text-emerald-400' : 'text-sky-400') : 'text-slate-500'}>
                {activeCell.inRange ? (isPush ? 'PUSH' : 'CALL') : 'FOLD'}
              </span>
            </span>
          ) : (
            <span className="text-slate-500">Hover or tap any hand</span>
          )}
        </div>
      </div>

      {/* 13x13 Chart */}
      <div className="overflow-x-auto -mx-1 px-1">
        <div className="grid grid-cols-13 gap-1 min-w-[520px] max-w-[740px] mx-auto">
          {range.grid.map((row, rIdx) =>
            row.map((cell, cIdx) => {
              const isFocused = activeCell?.hand === cell.hand;
              return (
                <button
                  key={`${rIdx}-${cIdx}`}
                  type="button"
                  onMouseEnter={() => setActiveCell(cell)}
                  onClick={() => setActiveCell(cell)}
                  className={`aspect-square rounded border text-[10px] sm:text-xs font-mono font-bold flex items-center justify-center transition-colors cursor-pointer select-none ${
                    cell.inRange
                      ? activeBg
                      : cell.kind === 'pair'
                      ? 'bg-[#1a1f28] border-[#2a313e] text-slate-400'
                      : 'bg-[#12151b] border-[#222730] text-slate-500'
                  } ${isFocused ? 'ring-2 ring-white/80' : ''}`}
                >
                  {cell.hand}
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] text-slate-400">
        <span className="flex items-center gap-1.5">
          <span className={`w-3 h-3 rounded-sm ${isPush ? 'bg-emerald-600' : 'bg-sky-600'}`} />
          {isPush ? 'Nash Push' : 'Nash Call'}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-[#12151b] border border-[#222730]" />
          Fold
        </span>
        <span className="text-slate-600">·</span>
        <span>Diagonal: Pairs · Above: Suited · Below: Offsuit</span>
      </div>
    </div>
  );
}
