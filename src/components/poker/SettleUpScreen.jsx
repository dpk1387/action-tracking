import React, { useMemo, useState } from 'react';
import { Copy, Check, Scale, X } from 'lucide-react';
import { money } from '@/lib/poker';
import { settleUpRows, buildSettlements } from '@/lib/cashLedger';

function fmtSigned(n, cur) {
  const v = money(Math.abs(n), cur);
  return n > 0.005 ? `+${v}` : n < -0.005 ? `−${v}` : v;
}

/**
 * End-of-night cash-game settle-up: per player buy-ins (incl. rebuys), cash-out
 * (or current stack if still in), net, plus who-pays-whom transfers.
 * Props: activePlayers [{seat,name,stack}], currency, onClose?, onProceed? (label), plain (no card chrome)
 */
export default function SettleUpScreen({ activePlayers = [], currency = '', onClose = null, onProceed = null, proceedLabel = 'Continue', plain = false, startedAt = null, bigBlind = null }) {
  const { rows, totalIn, totalOut, imbalance } = useMemo(() => settleUpRows(activePlayers), [activePlayers]);
  const payments = useMemo(() => buildSettlements(rows), [rows]);
  const [copied, setCopied] = useState(false);

  // Session clock: how long the session has run, and each player's net in
  // big blinds per hour. Only shown when we know both the start time and BB.
  const hours = startedAt && Date.now() > startedAt ? (Date.now() - startedAt) / 3600000 : 0;
  const bb = Number(bigBlind) > 0 ? Number(bigBlind) : 0;
  const showBB = hours > 0 && bb > 0;
  const bbPerHour = (net) => (showBB ? net / bb / hours : null);
  const fmtBBhr = (v) => `${v > 0.005 ? '+' : v < -0.005 ? '−' : ''}${Math.abs(v).toFixed(1)} BB/hr`;
  const durationText = (() => {
    if (!hours) return null;
    const mins = Math.round(hours * 60);
    const h = Math.floor(mins / 60); const m = mins % 60;
    return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
  })();

  const cur = currency || '';
  const summaryText = [
    'Settle-up',
    ...(durationText ? [`Session length: ${durationText}`] : []),
    ...rows.map((r) => `${r.name}: bought in ${money(r.boughtIn, cur)}, cashed out ${money(r.cashedOut, cur)}, net ${fmtSigned(r.net, cur)}${bbPerHour(r.net) != null ? ` (${fmtBBhr(bbPerHour(r.net))})` : ''}`),
    payments.length ? '' : null,
    ...(payments.length ? ['Payments:', ...payments.map((p) => `${p.from} pays ${p.to} ${money(p.amount, cur)}`)] : ['All square — no payments needed.']),
  ].filter((l) => l != null).join('\n');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch (_) {}
  };

  const body = (
    <>
      <div className="flex items-center justify-between mb-1">
        <div className="flex items-center gap-2">
          <Scale size={18} className="text-emerald-300" />
          <h2 className="text-lg font-semibold text-white">Settle up</h2>
        </div>
        {onClose && (
          <button onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer"><X size={18} /></button>
        )}
      </div>
      <p className="text-xs text-slate-400 mb-4">Buy-ins include rebuys. Players still in the game are settled at their current stack.</p>
      {durationText && (
        <p className="text-xs text-slate-300 mb-3 -mt-2">⏱ Session length: <span className="font-mono font-semibold text-white">{durationText}</span></p>
      )}

      {rows.length === 0 ? (
        <div className="text-sm text-slate-500 py-4 text-center">No buy-in data for this session.</div>
      ) : (
        <>
          <div className="space-y-1.5 mb-4">
            <div className="flex text-[10px] uppercase tracking-wider text-slate-500 font-semibold px-2">
              <span className="flex-1">Player</span>
              <span className="w-24 text-right">Bought in</span>
              <span className="w-24 text-right">Cashed out</span>
              <span className="w-20 text-right">Net</span>
              {showBB && <span className="w-20 text-right">BB/hr</span>}
            </div>
            {rows.map((r) => (
              <div key={r.seat} className="flex items-center text-sm rounded-lg bg-[#15181d] border border-[#2a2f37] px-2 py-1.5">
                <span className="flex-1 flex items-center gap-2 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: r.color }} />
                  <span className="text-white truncate">{r.name}</span>
                </span>
                <span className="w-24 text-right font-mono text-slate-300">{money(r.boughtIn, cur)}</span>
                <span className="w-24 text-right font-mono text-slate-300">{money(r.cashedOut, cur)}</span>
                <span className={`w-20 text-right font-mono font-bold ${r.net > 0.005 ? 'text-emerald-300' : r.net < -0.005 ? 'text-rose-300' : 'text-slate-300'}`}>
                  {fmtSigned(r.net, cur)}
                </span>
                {showBB && (
                  <span className={`w-20 text-right font-mono text-xs ${r.net > 0.005 ? 'text-emerald-300' : r.net < -0.005 ? 'text-rose-300' : 'text-slate-400'}`}>
                    {fmtBBhr(bbPerHour(r.net))}
                  </span>
                )}
              </div>
            ))}
            <div className="flex text-xs text-slate-400 px-2 pt-1">
              <span className="flex-1">Totals</span>
              <span className="w-24 text-right font-mono">{money(totalIn, cur)}</span>
              <span className="w-24 text-right font-mono">{money(totalOut, cur)}</span>
              <span className="w-20 text-right font-mono">{money(totalOut, cur) === money(totalIn, cur) ? '✓ balanced' : `Δ ${fmtSigned(imbalance, cur)}`}</span>
              {showBB && <span className="w-20 text-right font-mono">—</span>}
            </div>
          </div>

          <div className="rounded-xl border border-[#2a2f37] bg-[#15181d] p-3 mb-4">
            <div className="text-xs uppercase tracking-wider text-slate-400 font-semibold mb-2">Who pays whom</div>
            {payments.length === 0 ? (
              <div className="text-sm text-emerald-300">All square — nobody owes anybody.</div>
            ) : (
              <div className="space-y-1">
                {payments.map((p, i) => (
                  <div key={i} className="flex items-center justify-between text-sm">
                    <span className="text-slate-200">{p.from} <span className="text-slate-500">pays</span> {p.to}</span>
                    <span className="font-mono font-bold text-white">{money(p.amount, cur)}</span>
                  </div>
                ))}
              </div>
            )}
            {Math.abs(imbalance) > 0.005 && (
              <div className="text-[11px] text-amber-300 mt-2">
                Totals are off by {money(Math.abs(imbalance), cur)} — a buy-in, rebuy, or cash-out may not have been recorded (e.g. a player who busted and bought back in outside the Rebuy / Cash out dialog).
              </div>
            )}
          </div>
        </>
      )}

      <div className="flex gap-2">
        <button
          onClick={handleCopy}
          className="flex-1 rounded-lg bg-[#2a2f37] hover:bg-[#363c45] text-white text-sm py-2.5 flex items-center justify-center gap-1.5 cursor-pointer"
        >
          {copied ? <Check size={15} className="text-emerald-300" /> : <Copy size={15} />} {copied ? 'Copied!' : 'Copy summary'}
        </button>
        {onProceed && (
          <button
            onClick={onProceed}
            className="flex-1 rounded-lg bg-[#4a5a4a] hover:bg-[#5a6a5a] text-white text-sm py-2.5 font-semibold cursor-pointer"
          >
            {proceedLabel}
          </button>
        )}
      </div>
    </>
  );

  if (plain) return <div className="text-left">{body}</div>;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[#2a2f37] bg-[#1e2227] p-6 shadow-2xl">
        {body}
      </div>
    </div>
  );
}
