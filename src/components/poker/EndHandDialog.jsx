import React, { useState, useEffect } from 'react';
import {
  money,
  parseCards,
  evaluateWinners,
  variantRanks,
  effectiveHoleSize,
  holeCardsComplete,
  isIndianPokerVariant,
  normalizeIndianPokerConfig,
  INDIAN_POKER_SHORT_20_SUITS,
} from '@/lib/poker';

export default function EndHandDialog({ hand, pots, holeCards, onHoleChange, onAward, onClose }) {
  const variant = hand.variant || 'nlh';
  const isIndianPoker = isIndianPokerVariant(variant);
  const ipCfg = isIndianPoker ? normalizeIndianPokerConfig(hand.indianPokerConfig) : null;
  const hasSuitTiebreaker = isIndianPoker && ipCfg?.deckType === 'standard_52' && ipCfg?.tieBreaker === 'suit_rank';
  const isRankOnly = isIndianPoker && !hasSuitTiebreaker;
  const evalOpts = isIndianPoker ? { indianPokerConfig: ipCfg } : undefined;
  const holeSize = effectiveHoleSize(hand);
  const nonFolded = hand.players.filter((p) => p.status !== 'folded');
  const isTriple = (Number(hand.bombBoards) >= 3) || (hand.boardC && hand.boardC.length > 0) || (Number(hand.runTimes) >= 3);
  const doubleBoard = !!hand.doubleBoard || isTriple || (Number(hand.runTimes) >= 2);
  const boardB = hand.boardB || [];
  const boardC = hand.boardC || [];
  const [text, setText] = useState(() => {
    const init = {};
    nonFolded.forEach((p) => {
      if (holeCards[p.id]) init[p.id] = holeCards[p.id].map((c) => c.rank + (c.suit || '')).join(' ');
    });
    return init;
  });
  const [winnersA, setWinnersA] = useState({});
  const [winnersB, setWinnersB] = useState({});
  const [winnersC, setWinnersC] = useState({});

  useEffect(() => {
    setWinnersA((prev) => {
      const next = {};
      pots.forEach((pot, i) => {
        if (pot.eligible.length === 1) { next[i] = [pot.eligible[0]]; return; }
        const auto = evaluateWinners(pot.eligible, holeCards, hand.communityCards, variant, holeSize, evalOpts);
        if (auto) next[i] = auto;
        else if (prev[i] && prev[i].length) next[i] = prev[i];
      });
      return next;
    });
    if (doubleBoard) {
      setWinnersB((prev) => {
        const next = {};
        pots.forEach((pot, i) => {
          if (pot.eligible.length === 1) { next[i] = [pot.eligible[0]]; return; }
          const auto = evaluateWinners(pot.eligible, holeCards, boardB, variant, holeSize, evalOpts);
          if (auto) next[i] = auto;
          else if (prev[i] && prev[i].length) next[i] = prev[i];
        });
        return next;
      });
    }
    if (isTriple) {
      setWinnersC((prev) => {
        const next = {};
        pots.forEach((pot, i) => {
          if (pot.eligible.length === 1) { next[i] = [pot.eligible[0]]; return; }
          const auto = evaluateWinners(pot.eligible, holeCards, boardC, variant, holeSize, evalOpts);
          if (auto) next[i] = auto;
          else if (prev[i] && prev[i].length) next[i] = prev[i];
        });
        return next;
      });
    }
  }, [pots, holeCards, hand.communityCards, boardB, boardC, variant, doubleBoard, isTriple, holeSize]);

  const onText = (pid, val) => {
    setText((prev) => ({ ...prev, [pid]: val }));
    const parseOpts = isIndianPoker
      ? {
          allowJokers: ipCfg.jokers !== 'off',
          oneAsAce: ipCfg.deckType === 'short_20',
          allowRankOnly: isRankOnly,
          allowedSuits: (!isRankOnly && ipCfg.deckType === 'short_20') ? INDIAN_POKER_SHORT_20_SUITS : undefined,
        }
      : undefined;
    const parsed = parseCards(val, variantRanks(variant, ipCfg), parseOpts);
    if (!parsed.error && holeCardsComplete(hand, parsed.cards)) onHoleChange(pid, parsed.cards);
    else onHoleChange(pid, null);
  };

  const rollOverPots = {};
  if (isIndianPoker && ipCfg?.tieBreaker === 'rollover') {
    pots.forEach((_, i) => {
      if ((winnersA[i]?.length || 0) > 1) {
        rollOverPots[i] = true;
      }
    });
  }
  const hasRollover = Object.keys(rollOverPots).length > 0;

  const canAward = pots.every((_, i) =>
    (winnersA[i] && winnersA[i].length > 0) &&
    (!doubleBoard || (winnersB[i] && winnersB[i].length > 0)) &&
    (!isTriple || (winnersC[i] && winnersC[i].length > 0))
  );

  const toggle = (which, i, pid) => {
    const set = which === 'a' ? setWinnersA : which === 'b' ? setWinnersB : setWinnersC;
    set((prev) => {
      const cur = prev[i] || [];
      const arr = cur.includes(pid) ? cur.filter((x) => x !== pid) : [...cur, pid];
      return { ...prev, [i]: arr };
    });
  };

  const placeholder = isIndianPoker
    ? (isRankOnly
        ? (ipCfg?.deckType === 'short_20' ? 'e.g. 10 or 1' : 'e.g. A or K')
        : 'e.g. As')
    : ('e.g. ' + ['As', 'Kd', 'Qh', '2c', '3s', '4d'].slice(0, Math.max(2, holeSize)).join(' '));

  const renderEligible = (pot, i, which, board) => {
    const auto = pot.eligible.length > 1 && evaluateWinners(pot.eligible, holeCards, board, variant, holeSize, evalOpts);
    const sel = (which === 'a' ? winnersA : which === 'b' ? winnersB : winnersC)[i] || [];
    const label = which === 'a' ? 'Board A' : which === 'b' ? 'Board B' : 'Board C';
    return (
      <div>
        {doubleBoard && <div className="text-xs text-slate-500 mb-1">{label}{auto ? ' – auto' : ''}</div>}
        <div className="flex flex-wrap gap-2">
          {pot.eligible.map((pid) => {
            const p = hand.players.find((pl) => pl.id === pid);
            const selected = sel.includes(pid);
            return (
              <button key={pid} onClick={() => !auto && toggle(which, i, pid)} disabled={!!auto}
                className={`rounded-md px-3 py-1.5 text-sm border transition-colors ${selected ? 'bg-[#4a5a4a] border-[#7fae7f] text-white' : 'bg-[#1e2227] border-[#2a2f37] text-slate-300 hover:border-[#4a5a4a]'} ${auto ? 'cursor-default' : ''}`}>
                {p?.name}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[#2a2f37] bg-[#1e2227] p-6 shadow-2xl">
        <h2 className="text-xl font-semibold text-white mb-1">Award pots – Hand #{hand.handNumber}</h2>
        <div className="text-xs text-slate-400 mb-4">
          {isIndianPoker
            ? 'Enter each player’s single forehead card or tap the winning player(s) below.'
            : 'Select the winning player(s) for each pot below. Hole cards entry is optional (used to auto-evaluate winners).'}
        </div>
        <div className="space-y-2 mb-4">
          {nonFolded.map((p) => (
            <div key={p.id} className="flex items-center gap-2">
              <div className="w-24 text-sm text-slate-200 truncate">{p.name}</div>
              <input value={text[p.id] || ''} onChange={(e) => onText(p.id, e.target.value)} placeholder={placeholder} className="flex-1 rounded-md bg-[#15181d] border border-[#2a2f37] px-3 py-1.5 text-white text-sm focus:outline-none focus:border-[#4a5a4a]" />
            </div>
          ))}
        </div>
        <div className="space-y-3">
          {pots.map((pot, i) => (
            <div key={i} className="rounded-lg border border-[#2a2f37] bg-[#15181d] p-3">
              <div className="flex justify-between mb-2">
                <span className="text-sm text-slate-300">
                  {i === 0 ? 'Main pot' : `Side pot ${i}`}
                  {isTriple ? ' (split 3 ways)' : doubleBoard ? ' (split 2 ways)' : ''}
                </span>
                <span className="text-sm font-semibold text-white">{money(pot.amount, hand.currency)}</span>
              </div>
              <div className={doubleBoard ? 'space-y-2' : ''}>
                {renderEligible(pot, i, 'a', hand.communityCards)}
                {doubleBoard && renderEligible(pot, i, 'b', boardB)}
                {isTriple && renderEligible(pot, i, 'c', boardC)}
              </div>
              {rollOverPots[i] && (
                <div className="mt-2 rounded-md border border-amber-500/40 bg-amber-950/35 px-2.5 py-1.5 text-[11px] font-medium text-amber-200">
                  Tie detected — pot will roll over to the next hand.
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="flex gap-2 mt-5">
          <button onClick={onClose} className="flex-1 rounded-lg bg-[#2a2f37] hover:bg-[#363c45] text-white text-sm py-2.5">Cancel</button>
          <button
            onClick={() => canAward && onAward(winnersA, {
              winnersB: doubleBoard ? winnersB : undefined,
              winnersC: isTriple ? winnersC : undefined,
              holeCards,
              rollOverPots: hasRollover ? rollOverPots : undefined,
            })}
            disabled={!canAward}
            className="flex-1 rounded-lg bg-[#4a5a4a] hover:bg-[#5a6a5a] text-white text-sm py-2.5 disabled:opacity-30 cursor-pointer"
          >
            {hasRollover ? 'Roll over tied pot' : 'Award pots'}
          </button>
        </div>
      </div>
    </div>
  );
}
