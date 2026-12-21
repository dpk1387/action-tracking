import React, { useMemo } from 'react';
import { X, Calculator } from 'lucide-react';
import IcmCalculatorPanel from '@/components/poker/IcmCalculatorPanel';

function extractPayoutAmount(p) {
  if (typeof p === 'number') return p;
  if (p && typeof p === 'object') return Number(p.amount ?? p.value ?? p.prize ?? 0) || 0;
  return Number(p) || 0;
}

export default function DirectorIcmDialog({ isOpen, directorState, onClose }) {
  const initialRows = useMemo(() => {
    if (!isOpen || !directorState) return [];
    const remaining = Math.max(2, Number(directorState.remainingPlayers ?? directorState.totalPlayers ?? 2));
    const payoutsRaw = Array.isArray(directorState.payouts) ? directorState.payouts : [];
    const payouts = payoutsRaw.map(extractPayoutAmount).filter((v) => v > 0);
    const rowCount = Math.min(20, Math.max(remaining, payouts.length, 2));

    // Active (non-eliminated) player names if tracked
    const elimNames = new Set(
      (directorState.eliminations || []).map((e) => String(e.name || e.playerName || '').trim().toLowerCase()).filter(Boolean)
    );
    const activeNames = (directorState.players || [])
      .map((p) => (typeof p === 'string' ? p : p?.name || ''))
      .filter((n) => n && !elimNames.has(n.trim().toLowerCase()));

    const totalChips =
      Number(directorState.totalChips) ||
      Number(directorState.startingStack || 0) * Number(directorState.totalEntries || directorState.totalPlayers || remaining);
    const avgStack = remaining > 0 && totalChips > 0 ? Math.round(totalChips / remaining) : 0;

    return Array.from({ length: rowCount }, (_, i) => ({
      id: `td_icm_${i + 1}`,
      name: activeNames[i] || `Player ${i + 1}`,
      payout: i < payouts.length ? payouts[i] : '',
      chips: i < remaining && avgStack > 0 ? avgStack : '',
    }));
  }, [isOpen, directorState]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="bg-[#12161f] border border-slate-800 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl text-slate-200 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
              <Calculator size={18} />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">ICM / Chip Chop Calculator</h2>
              <p className="text-xs text-slate-400">
                Pre-loaded with remaining payouts and average stacks. Adjust each player&apos;s chip count for deal numbers.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer transition-colors"
            title="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1">
          <IcmCalculatorPanel
            key={`${directorState?.id || 'td'}_${directorState?.remainingPlayers || 0}_${(directorState?.payouts || []).length}`}
            initialRows={initialRows}
            showPlayerNames={true}
            showChipChopDefault={true}
            allowChipChopToggle={true}
            compact={true}
          />
        </div>
      </div>
    </div>
  );
}
