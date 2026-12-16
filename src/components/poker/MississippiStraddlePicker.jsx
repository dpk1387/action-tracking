import React from 'react';
import { straddlePriorityList } from '@/lib/poker';

// Mississippi straddle picker: replaces the betting menu with one button per
// player in priority order (BTN first, then CO/HJ/... all the way to SB).
// onPick(playerIndex) posts the straddle for that player.
export default function MississippiStraddlePicker({ hand, amountLabel, onPick, onCancel }) {
  const list = straddlePriorityList(hand).filter(({ player }) =>
    player.status === 'active' && (player.stack || 0) > 0
    && !player.hasActed
    && !(player.lastAction && player.lastAction.type === 'straddle')
  );

  return (
    <div className="rounded-xl border border-amber-600/50 bg-[#1e2227] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="text-sm font-bold text-amber-200">
          Who is Mississippi straddling{amountLabel ? ` (${amountLabel})` : ''}?
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="text-xs text-slate-400 hover:text-slate-200 cursor-pointer shrink-0"
        >
          Cancel
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {list.map(({ index, player, label }, i) => (
          <button
            key={player.id}
            type="button"
            onClick={() => onPick(index)}
            className={`rounded-lg text-white text-xs sm:text-sm px-3 py-2 min-h-[38px] cursor-pointer transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
              i === 0
                ? 'bg-[#8a6238] hover:bg-[#9c7346] font-bold ring-2 ring-amber-300 shadow-lg shadow-amber-950/40'
                : 'bg-[#6b4a2a] hover:bg-[#7d5934]'
            }`}
          >
            <span className="font-semibold">{player.name}</span>
            {label && <span className="text-[10px] text-amber-300/90 font-bold">{label}</span>}
            {i === 0 && <span className="text-[9px] text-amber-200 font-bold uppercase tracking-wide">1st priority</span>}
          </button>
        ))}
        {list.length === 0 && (
          <div className="text-xs text-slate-400">No eligible player can straddle right now.</div>
        )}
      </div>
    </div>
  );
}
