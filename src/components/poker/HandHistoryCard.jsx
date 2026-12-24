import React, { useState } from 'react';
import { Play, Share2, Check, Loader2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { money, SUIT_SYMBOL, SUIT_RED, rankDisplay, indianPokerRankDisplay } from '@/lib/poker';
import { sortGoHoleCards } from '@/lib/goMode';
import { shouldResolveEffectiveActions, resolveEffectiveOnlineActions } from '@/lib/googleSheetsExport';
import HandReplayerModal from '@/components/poker/HandReplayerModal';
import { shareHandClip } from '@/lib/shareHandClip';

const STREETS = ['preflop', 'flop', 'turn', 'river'];

function MiniCard({ card, hand }) {
  if (card.hidden) return (
    <span className="inline-flex items-center justify-center w-6 h-8 rounded bg-[#3a4a3a] border border-[#4a5a4a] text-[11px] text-[#7fae7f] mr-0.5">?</span>
  );
  const red = card.suit === 'r' || SUIT_RED[card.suit];
  const label = hand ? indianPokerRankDisplay(card.rank, hand) : rankDisplay(card.rank);
  return (
    <span className={`inline-flex items-center justify-center w-6 h-8 rounded bg-slate-100 text-[11px] font-bold mr-0.5 shadow-sm ${red ? 'text-rose-600' : 'text-slate-900'}`}>
      <strong className="font-bold">{label}</strong>
      {card.suit ? <span className="suit-glyph">{SUIT_SYMBOL[card.suit]}</span> : null}
    </span>
  );
}

export default function HandHistoryCard({ h, displayUnit = 'chips', isLive = false, hideAmounts = false, onReplay = null }) {
  const [localReplayOpen, setLocalReplayOpen] = useState(false);
  const [shareStatus, setShareStatus] = useState({ busy: false, path: null, copied: false, error: '' });

  const handleShareClip = async () => {
    if (shareStatus.busy) return;
    setShareStatus({ busy: true, path: null, copied: false, error: '' });
    try {
      const res = await shareHandClip({ hand: h });
      if (!res.ok) {
        setShareStatus({ busy: false, path: null, copied: false, error: res.error || 'Share failed' });
      } else {
        setShareStatus({ busy: false, path: res.path, copied: res.copied, error: '' });
        setTimeout(() => setShareStatus((s) => (s.path === res.path ? { ...s, copied: false } : s)), 3500);
      }
    } catch {
      setShareStatus({ busy: false, path: null, copied: false, error: 'Share failed' });
    }
  };
  const isBB = displayUnit === 'bb';
  const bb = Number(h.bigBlind) || 1;
  const fmtVal = (val) => {
    if (val == null) return '';
    const v = Number(val) / bb;
    return Number.isInteger(v) ? `${v}` : v.toFixed(2).replace(/\.00$/, '').replace(/(\.[0-9])0$/, '$1');
  };

  const cur = isBB ? '' : h.currency;
  const byStreet = {};
  STREETS.forEach((s) => { byStreet[s] = {}; });
  const rawActions = Array.isArray(h.actions) && h.actions.length > 0 ? h.actions : (Array.isArray(h.actionHistory) ? h.actionHistory : []);
  const players = h.players || [];
  const hasSeats = players.some((p) => p && p.seat != null);
  const seatedPlayers = hasSeats
    ? players.filter((p) => p && p.seat != null).sort((a, b) => a.seat - b.seat)
    : players.filter(Boolean);
  const resolvedActions = shouldResolveEffectiveActions(h, { live: isLive, hideAmounts })
    ? resolveEffectiveOnlineActions(h, rawActions, seatedPlayers, { live: isLive, hideAmounts })
    : rawActions;
  resolvedActions.forEach((a) => {
    if (!a) return;
    const actType = a.displayType || a.type || a.rawType;
    const isZeroSuppressed = a.displaySuppressed || (!hideAmounts && ['bet', 'raise', 'allin', 'call', 'straddle', 'kill'].includes(actType) && !(Number(a.chips) > 0 || Number(a.displayAmount) > 0));
    if (isZeroSuppressed || !a.action) return;
    if (!byStreet[a.street]) byStreet[a.street] = {};
    const amtStr = a.chips ? ` ${isBB ? fmtVal(a.chips) : money(a.chips, cur)}` : '';
    const label = `${a.action}${amtStr}`.trim();
    if (!label) return;
    byStreet[a.street][a.player] = byStreet[a.street][a.player]
      ? `${byStreet[a.street][a.player]} → ${label}`
      : label;
  });
  const won = {};
  (h.winners || []).forEach((w) => { won[w.playerId] = (won[w.playerId] || 0) + w.amount; });
  const boardByStreet = {};
  const comm = h.communityCards || [];
  if (comm.length >= 3) boardByStreet.flop = comm.slice(0, 3);
  if (comm.length >= 4) boardByStreet.turn = comm.slice(3, 4);
  if (comm.length >= 5) boardByStreet.river = comm.slice(4, 5);

  const boardByStreetB = {};
  const commB = h.boardB || [];
  if (commB.length >= 3) boardByStreetB.flop = commB.slice(0, 3);
  if (commB.length >= 4) boardByStreetB.turn = commB.slice(3, 4);
  if (commB.length >= 5) boardByStreetB.river = commB.slice(4, 5);

  const boardByStreetC = {};
  const commC = h.boardC || [];
  if (commC.length >= 3) boardByStreetC.flop = commC.slice(0, 3);
  if (commC.length >= 4) boardByStreetC.turn = commC.slice(3, 4);
  if (commC.length >= 5) boardByStreetC.river = commC.slice(4, 5);

  const holeCardsMap = h.holeCards || h._holeCards || {};
  const isIndianPoker = h.variant === 'indian_poker';
  const streetsToShow = isIndianPoker ? ['preflop'] : STREETS;
  const isPermBombPot = (h.smallBlind === 0 && h.bigBlind === 0 && (h.bombPot || h.variant === 'bomb_pot' || h.variant === 'double_board_bomb_pot'))
    || h.variant === 'bomb_pot' || h.variant === 'double_board_bomb_pot';

  return (
    <div className="rounded-xl border border-[#2a2f37] bg-[#1e2227] p-4 shadow-md">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="font-semibold text-white">Hand #{h.handNumber}</div>
          <button
            type="button"
            onClick={() => (onReplay ? onReplay(h) : setLocalReplayOpen(true))}
            className="px-2 py-0.5 rounded-md bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-[11px] font-semibold text-emerald-300 inline-flex items-center gap-1 cursor-pointer transition-colors"
            title="Replay hand street by street"
          >
            <Play size={10} /> Replay
          </button>
          <button
            type="button"
            onClick={handleShareClip}
            disabled={shareStatus.busy}
            className="px-2 py-0.5 rounded-md bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/40 text-[11px] font-semibold text-sky-300 inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-60"
            title="Create a shareable replay link"
          >
            {shareStatus.busy ? <Loader2 size={10} className="animate-spin" /> : shareStatus.copied ? <Check size={10} /> : <Share2 size={10} />}
            {shareStatus.copied ? 'Link Copied!' : 'Share'}
          </button>
          {shareStatus.path && (
            <Link
              to={shareStatus.path}
              className="text-[11px] font-mono text-sky-300 hover:text-sky-200 underline"
            >
              Open Clip
            </Link>
          )}
          {shareStatus.error && (
            <span className="text-[10px] text-rose-400">{shareStatus.error}</span>
          )}
        </div>
        <div className="text-xs text-slate-400">
          {isIndianPoker ? (
            <>
              Indian Poker · Ante {money(h.anteAmount || 0, h.currency)}
              {Number(h.rollOverPot) > 0 ? ` · Roll-over ${money(h.rollOverPot, h.currency)}` : ''}
            </>
          ) : isPermBombPot ? (
            <>
              Ante {money(h.bombAmount || h.anteAmount, h.currency)}
              {' · '}
              {(h.doubleBoard || h.variant === 'double_board_bomb_pot') ? 'Double Board Bomb pot' : 'Bomb pot'}
            </>
          ) : (
            <>
              Blinds {money(h.smallBlind, h.currency)} / {money(h.bigBlind, h.currency)}
              {h.anteType === 'three_blinds' ? ` · 3B ${money(h.thirdBlind || (h.bigBlind * 2), h.currency)}` : h.anteType === 'bba' ? ` · BBA ${money(h.anteAmount || h.bigBlind, h.currency)}` : h.anteType === 'btn_ante' ? ` · BTN Ante ${money(h.anteAmount || h.bigBlind, h.currency)}` : h.anteType === 'sb_half_ante' ? ` · BB 1/2 Ante ${money(h.anteAmount || Math.round(h.bigBlind * 0.5), h.currency)}` : h.anteType === 'traditional' ? ` · Ante ${money(h.anteAmount, h.currency)}` : ''}
              {h.bombPot ? ' · Bomb pot' : ''}
            </>
          )}
          {h.killPot ? (h.halfKill ? ' · Half-kill' : ' · Kill pot') : ''}
          {(Number(h.runTimes) >= 2 || (commB.length > 0 && !h.bombPot)) ? ` · Run it ${commC.length > 0 || Number(h.runTimes) >= 3 ? '3×' : '2×'}` : ''}
        </div>
      </div>
      {h.notes && h.notes.length > 0 && (
        <div className="mb-3 space-y-1 rounded-md bg-[#15181d] border border-[#2a2f37] p-2">
          {h.notes.map((n, i) => (
            <div key={i} className="text-xs text-amber-300/90">{n}</div>
          ))}
        </div>
      )}
      <div className="space-y-1.5 mb-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {commB.length > 0 && <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Board 1:</span>}
          {['flop', 'turn', 'river'].map((s) => boardByStreet[s] ? (
            <div key={s} className="flex items-center gap-1">
              <span className="text-[10px] text-slate-500 capitalize">{s}:</span>
              {boardByStreet[s].map((c, i) => <MiniCard key={i} card={c} />)}
            </div>
          ) : null)}
        </div>
        {commB.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Board 2:</span>
            {['flop', 'turn', 'river'].map((s) => boardByStreetB[s] ? (
              <div key={s} className="flex items-center gap-1">
                <span className="text-[10px] text-slate-500 capitalize">{s}:</span>
                {boardByStreetB[s].map((c, i) => <MiniCard key={i} card={c} />)}
              </div>
            ) : null)}
          </div>
        )}
        {commC.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Board 3:</span>
            {['flop', 'turn', 'river'].map((s) => boardByStreetC[s] ? (
              <div key={s} className="flex items-center gap-1">
                <span className="text-[10px] text-slate-500 capitalize">{s}:</span>
                {boardByStreetC[s].map((c, i) => <MiniCard key={i} card={c} />)}
              </div>
            ) : null)}
          </div>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[11px] text-slate-400 border-b border-[#2a2f37]">
              <th className="py-1.5 pr-2">Player</th>
              {streetsToShow.map((s) => <th key={s} className="py-1.5 px-2 capitalize">{isIndianPoker ? 'Action' : s}</th>)}
              <th className="py-1.5 px-2">Result</th>
            </tr>
          </thead>
          <tbody>
            {(h.players || []).map((p) => {
              const rawHoles = (holeCardsMap[p.id] ?? holeCardsMap[String(p.id)]) || p.holeCards || [];
              const pHoles = sortGoHoleCards(rawHoles);

              return (
                <tr key={p.id} className="border-b border-[#15181d] align-top">
                  <td className="py-1.5 pr-2">
                    <div className="text-white font-medium flex items-center gap-1.5 flex-wrap">
                      <span>{p.name}</span>
                      {pHoles.length > 0 && (
                        <span className="inline-flex items-center gap-0.5">
                          {pHoles.map((c, ci) => <MiniCard key={ci} card={c} hand={h} />)}
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-400 font-mono flex items-center gap-1 flex-wrap">
                      <span>
                        {(() => {
                          let pos = p.position || '';
                          if (/^UTG\+\d+$/.test(pos)) pos = pos.slice(3);
                          if (pos === 'BTN' || pos === 'D' || pos === 'D/SB') pos = (h.players || []).length === 2 ? 'D/SB' : 'BTN';
                          return pos;
                        })()}
                      </span>
                      <span>·</span>
                      <span>{isBB ? `${fmtVal(p.stack)} BB` : money(p.stack, cur)}</span>
                    </div>
                  </td>
                    {streetsToShow.map((s) => (
                      <td key={s} className="py-1.5 px-2 text-slate-300 text-xs whitespace-nowrap">
                        {byStreet[s]?.[p.name] || <span className="text-slate-600">—</span>}
                      </td>
                    ))}
                    <td className="py-1.5 px-2">
                      {(() => {
                        let net = 0;
                        if (p.endStack != null && p.initialStack != null && p.endStack !== p.initialStack) {
                          net = p.endStack - p.initialStack;
                        } else if (won[p.id] || p.totalBet) {
                          net = (won[p.id] || 0) - (p.totalBet || 0);
                        }
                        if (net > 0) {
                          return <span className="text-emerald-300 font-semibold text-xs">+{isBB ? `${fmtVal(net)} BB` : money(net, cur)}</span>;
                        } else if (net < 0) {
                          return <span className="text-rose-400 font-semibold text-xs">-{isBB ? `${fmtVal(Math.abs(net))} BB` : money(Math.abs(net), cur)}</span>;
                        } else {
                          return <span className="text-slate-600">—</span>;
                        }
                      })()}
                    </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {localReplayOpen && (
        <HandReplayerModal hand={h} onClose={() => setLocalReplayOpen(false)} />
      )}
    </div>
  );
}
