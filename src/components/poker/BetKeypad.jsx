import { Delete } from 'lucide-react';
import { parseAmount } from '@/lib/poker';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'K'];

function computeNextValue(current, key) {
  const next = String(current ?? '');
  if (key === 'K') {
    if (next === '') return '1000';
    if (next.includes('.')) return next;
    return `${next}000`;
  }
  if (key === '.') {
    if (next.includes('.')) return next;
    return next === '' ? '0.' : `${next}.`;
  }
  if (next === '0') return key === '0' ? '0' : key;
  return `${next}${key}`;
}

/**
 * Bottom-sheet numeric keypad for bet/raise entry on touch screens.
 * "×1,000" appends three zeros so 2 -> 2000 and the value stays numeric.
 */
export default function BetKeypad({ value = '', maxAmount = null, onChange, onDone, label = 'Bet amount' }) {
  const hasMax = maxAmount != null && Number.isFinite(Number(maxAmount)) && Number(maxAmount) >= 0;
  const maxVal = hasMax ? Number(maxAmount) : Infinity;

  const isKeyDisabled = (key) => {
    const cur = String(value ?? '');
    if (key === '.' && cur.includes('.')) return true;
    if (!hasMax) return false;
    const nextStr = computeNextValue(cur, key);
    const parsed = parseAmount(nextStr);
    if (parsed == null) return false;
    return parsed > maxVal + 1e-9;
  };

  const press = (key) => {
    if (isKeyDisabled(key)) return;
    onChange(computeNextValue(value, key));
  };

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 md:hidden bg-[#0f1319] border-t border-slate-700 shadow-2xl p-3 pb-4">
      <div className="flex items-center justify-between mb-2">
        <div className="text-[10px] uppercase tracking-widest font-bold text-slate-500">{label}</div>
        <div className="text-lg font-mono font-black text-amber-300">{value || '0'}</div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {KEYS.map((key) => {
          const disabled = isKeyDisabled(key);
          return (
            <button
              key={key}
              type="button"
              disabled={disabled}
              onClick={() => press(key)}
              className={`py-3 rounded-xl bg-[#1b2230] active:bg-[#2a3446] border border-slate-700 font-bold cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                key === 'K' ? 'text-emerald-300 text-base' : 'text-white text-lg'
              }`}
            >
              {key === 'K' ? '×1,000' : key}
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-2 gap-2 mt-2">
        <button
          type="button"
          onClick={() => onChange(String(value ?? '').slice(0, -1))}
          className="py-3 rounded-xl bg-[#1b2230] active:bg-[#2a3446] border border-slate-700 text-slate-200 font-bold flex items-center justify-center gap-2 cursor-pointer"
        >
          <Delete size={16} /> Back
        </button>
        <button
          type="button"
          onClick={onDone}
          className="py-3 rounded-xl bg-emerald-600 active:bg-emerald-500 text-white font-bold cursor-pointer"
        >
          Done
        </button>
      </div>
    </div>
  );
}
