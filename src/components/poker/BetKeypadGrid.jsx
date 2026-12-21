import { Delete } from 'lucide-react';

const TOP_ROW = ['0', '1', '2', '3', '4', '5', '6'];
const BOTTOM_ROW = ['7', '8', '9', '.', 'K'];
const CASH_TOP_ROW = ['0', '1', '2', '3', '4', '5', '6'];
const CASH_BOTTOM_ROW = ['7', '8', '9', '.'];

/**
 * Seven-column number pad for bet/raise entry on touch screens.
 * Row 1 holds 0-6; row 2 holds 7-9, the decimal point, the ×1,000 shortcut
 * and delete. Parents own the value, so each screen keeps its own rules for
 * ×1,000 and the decimal point.
 */
export default function BetKeypadGrid({ onKey, disabled = false, cash = false, decimalDisabled = false, isKeyDisabled = null }) {
  const keyClass = 'py-2.5 rounded-xl bg-[#1f2632] active:bg-[#2c3647] text-white font-black text-base shadow border border-slate-700/80 transition-transform active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed';

  return (
    <div className="space-y-1">
      <div className="grid grid-cols-7 gap-1">
      {(cash ? CASH_TOP_ROW : TOP_ROW).map((key) => {
        const keyDisabled = disabled || Boolean(isKeyDisabled?.(key));
        return (
          <button key={key} type="button" disabled={keyDisabled} onClick={() => onKey(key)} className={keyClass}>
            {key}
          </button>
        );
      })}
      </div>
      <div className={`grid ${cash ? 'grid-cols-5' : 'grid-cols-7'} gap-1`}>
      {(cash ? CASH_BOTTOM_ROW : BOTTOM_ROW).map((key) => {
        const keyDisabled = disabled || (key === '.' && decimalDisabled) || Boolean(isKeyDisabled?.(key));
        return (
          <button
            key={key}
            type="button"
            disabled={keyDisabled}
            onClick={() => onKey(key)}
            className={key === 'K'
              ? 'col-span-2 py-2.5 px-1 rounded-xl bg-emerald-950/70 active:bg-emerald-900 text-emerald-300 font-black text-sm shadow border border-emerald-700/60 transition-transform active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed whitespace-nowrap'
              : keyClass}
          >
            {key === 'K' ? '×1,000' : key}
          </button>
        );
      })}
      <button
        type="button"
        disabled={disabled}
        aria-label="Delete last digit"
        onClick={() => onKey('⌫')}
        className="py-2.5 rounded-xl bg-rose-950/60 active:bg-rose-900 text-rose-300 font-black text-base shadow border border-rose-800/60 flex items-center justify-center transition-transform active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed"
      >
        <Delete size={16} />
      </button>
      </div>
    </div>
  );
}
