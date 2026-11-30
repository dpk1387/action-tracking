import React, { useEffect, useMemo, useState } from 'react';
import { X, Trash2 } from 'lucide-react';
import { SUIT_SYMBOL, rankDisplay, variantRanks } from '@/lib/poker';


const SUITS = [
  { key: 's', symbol: '♠', label: 'Spades', textClass: 'text-slate-100', btnClass: 'bg-slate-800 border-slate-600 hover:bg-slate-700' },
  { key: 'h', symbol: '♥', label: 'Hearts', textClass: 'text-rose-400', btnClass: 'bg-rose-950/75 border-rose-700/75 hover:bg-rose-900/75' },
  { key: 'd', symbol: '♦', label: 'Diamonds', textClass: 'text-blue-400', btnClass: 'bg-blue-950/75 border-blue-700/75 hover:bg-blue-900/75' },
  { key: 'c', symbol: '♣', label: 'Clubs', textClass: 'text-emerald-400', btnClass: 'bg-emerald-950/75 border-emerald-700/75 hover:bg-emerald-900/75' },
];

function cardColorClass(suit) {
  if (suit === 'h') return 'text-rose-500';
  if (suit === 'd') return 'text-blue-500';
  if (suit === 'c') return 'text-emerald-500';
  return 'text-slate-900';
}

export default function StartingGridModal({
  open,
  onClose,
  hand,
  holeCards = {},
  holeSize = 2,
  initialPlayerId = null,
  onAssignCards,
}) {
  const players = hand?.players || [];
  const allowedRanks = useMemo(() => new Set(variantRanks(hand?.variant || 'nlh')), [hand?.variant]);
  // Short deck has no 2-5, so the matrix is 9x9 there instead of greying out four rows.
  const MATRIX_RANKS = useMemo(() => [...variantRanks(hand?.variant || 'nlh')].reverse(), [hand?.variant]);

  const [selectedPid, setSelectedPid] = useState(initialPlayerId ?? players[0]?.id ?? null);
  const [selectedCombo, setSelectedCombo] = useState(null); // { r1, r2, kind: 'pair' | 'suited' | 'offsuit', label }
  const [pairSuits, setPairSuits] = useState([]);
  const [suitedSuit, setSuitedSuit] = useState(null);
  const [offHighSuit, setOffHighSuit] = useState(null);
  const [offLowSuit, setOffLowSuit] = useState(null);

  useEffect(() => {
    if (!open) return;
    if (initialPlayerId != null && players.some((p) => p.id === initialPlayerId)) {
      setSelectedPid(initialPlayerId);
    } else if (!players.some((p) => p.id === selectedPid)) {
      setSelectedPid(players[0]?.id ?? null);
    }
    setSelectedCombo(null);
    setPairSuits([]);
    setSuitedSuit(null);
    setOffHighSuit(null);
    setOffLowSuit(null);
  }, [open, initialPlayerId, players.length]);

  useEffect(() => {
    setPairSuits([]);
    setSuitedSuit(null);
    setOffHighSuit(null);
    setOffLowSuit(null);
  }, [selectedPid]);

  const usedByOthersSet = useMemo(() => {
    const set = new Set();
    (hand?.communityCards || []).forEach((c) => { if (c && !c.hidden) set.add(c.rank + c.suit); });
    (hand?.boardB || []).forEach((c) => { if (c && !c.hidden) set.add(c.rank + c.suit); });
    (hand?.boardC || []).forEach((c) => { if (c && !c.hidden) set.add(c.rank + c.suit); });
    players.forEach((p) => {
      if (p.id === selectedPid) return;
      (holeCards[p.id] || []).forEach((c) => {
        if (c) set.add(c.rank + c.suit);
      });
    });
    return set;
  }, [hand?.communityCards, hand?.boardB, hand?.boardC, players, holeCards, selectedPid]);

  if (!open) return null;

  const selectedPlayer = players.find((p) => p.id === selectedPid) || players[0];
  const activePid = selectedPlayer?.id;
  const currentCards = activePid != null ? (holeCards[activePid] || []) : [];

  const commitComboCards = (c1, c2) => {
    if (activePid == null || !onAssignCards) return;
    if (holeSize <= 2) {
      onAssignCards(activePid, [c1, c2]);
      return;
    }
    const existing = [...(holeCards[activePid] || [])].filter(Boolean);
    const filtered = existing.filter((c) => (c.rank + c.suit) !== (c1.rank + c1.suit) && (c.rank + c.suit) !== (c2.rank + c2.suit));
    const next = [...filtered, c1, c2].slice(0, holeSize);
    onAssignCards(activePid, next);
  };

  const handleSelectCell = (r1, r2, kind, label) => {
    if (!allowedRanks.has(r1) || !allowedRanks.has(r2)) return;
    setSelectedCombo({ r1, r2, kind, label });
    setPairSuits([]);
    setSuitedSuit(null);
    setOffHighSuit(null);
    setOffLowSuit(null);
  };

  const handlePickPairSuit = (suitKey) => {
    if (!selectedCombo || selectedCombo.kind !== 'pair') return;
    if (usedByOthersSet.has(selectedCombo.r1 + suitKey)) return;
    if (pairSuits.includes(suitKey)) {
      setPairSuits(pairSuits.filter((s) => s !== suitKey));
      return;
    }
    const next = pairSuits.length >= 2 ? [pairSuits[1], suitKey] : [...pairSuits, suitKey];
    setPairSuits(next);
    if (next.length === 2) {
      commitComboCards(
        { rank: selectedCombo.r1, suit: next[0] },
        { rank: selectedCombo.r2, suit: next[1] },
      );
    }
  };

  const handlePickSuitedSuit = (suitKey) => {
    if (!selectedCombo || selectedCombo.kind !== 'suited') return;
    if (usedByOthersSet.has(selectedCombo.r1 + suitKey) || usedByOthersSet.has(selectedCombo.r2 + suitKey)) return;
    setSuitedSuit(suitKey);
    commitComboCards(
      { rank: selectedCombo.r1, suit: suitKey },
      { rank: selectedCombo.r2, suit: suitKey },
    );
  };

  const handlePickOffHighSuit = (suitKey) => {
    if (!selectedCombo || selectedCombo.kind !== 'offsuit') return;
    if (usedByOthersSet.has(selectedCombo.r1 + suitKey) || suitKey === offLowSuit) return;
    setOffHighSuit(suitKey);
    if (offLowSuit) {
      commitComboCards(
        { rank: selectedCombo.r1, suit: suitKey },
        { rank: selectedCombo.r2, suit: offLowSuit },
      );
    }
  };

  const handlePickOffLowSuit = (suitKey) => {
    if (!selectedCombo || selectedCombo.kind !== 'offsuit') return;
    if (usedByOthersSet.has(selectedCombo.r2 + suitKey) || suitKey === offHighSuit) return;
    setOffLowSuit(suitKey);
    if (offHighSuit) {
      commitComboCards(
        { rank: selectedCombo.r1, suit: offHighSuit },
        { rank: selectedCombo.r2, suit: suitKey },
      );
    }
  };

  const isCellBlocked = (r1, r2, kind) => {
    if (!allowedRanks.has(r1) || !allowedRanks.has(r2)) return true;
    if (kind === 'pair') {
      const avail = SUITS.filter((s) => !usedByOthersSet.has(r1 + s.key));
      return avail.length < 2;
    }
    if (kind === 'suited') {
      return !SUITS.some((s) => !usedByOthersSet.has(r1 + s.key) && !usedByOthersSet.has(r2 + s.key));
    }
    // offsuit: must exist s1 != s2 both available
    return !SUITS.some((s1) =>
      !usedByOthersSet.has(r1 + s1.key) &&
      SUITS.some((s2) => s2.key !== s1.key && !usedByOthersSet.has(r2 + s2.key)),
    );
  };

  return (
    <div
      className="hidden md:flex fixed inset-0 z-50 bg-black/80 backdrop-blur-sm items-center justify-center p-3 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-slate-700 bg-[#141820] text-slate-100 shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-3.5 py-2 border-b border-slate-800 bg-[#181d27]">
          <div className="flex items-center gap-2 min-w-0">
            <h3 className="text-sm font-bold text-white tracking-tight whitespace-nowrap">Starting Hand Grid</h3>
            <span className="text-[11px] text-slate-400 truncate">Pick player, combo, then suits</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Close starting grid"
          >
            <X size={15} />
          </button>
        </div>

        <div className="p-2.5 space-y-2">
          {/* Player Selector Tabs (all players: active, all-in, folded) */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {players.map((p) => {
              const active = p.id === activePid;
              const pCards = (holeCards[p.id] || []).filter(Boolean);
              const isFolded = p.status === 'folded';
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPid(p.id)}
                  className={`shrink-0 px-2 py-1 rounded-lg border text-left transition-all cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-amber-500/15 border-amber-400 text-white shadow-[0_0_10px_rgba(245,158,11,0.2)]'
                      : isFolded
                      ? 'bg-[#0f1319] border-slate-800/80 text-slate-400 hover:border-slate-700 opacity-75'
                      : 'bg-[#10141c] border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-1 text-[11px] font-bold">
                    <span className="truncate max-w-[90px]">{p.name}</span>
                    {isFolded && (
                      <span className="text-[9px] font-semibold uppercase tracking-wider text-purple-300">Folded</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 mt-0.5 h-3.5">
                    {pCards.length > 0 ? (
                      pCards.map((c, idx) => (
                        <span
                          key={idx}
                          className={`inline-flex items-center justify-center px-1 rounded bg-slate-100 text-[9px] font-extrabold leading-tight tabular-nums ${cardColorClass(c.suit)}`}
                        >
                          {rankDisplay(c.rank)}{SUIT_SYMBOL[c.suit]}
                        </span>
                      ))
                    ) : (
                      <span className="text-[9px] text-slate-500 tabular-nums">0/{holeSize}</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Player Status Bar */}
          {selectedPlayer && (
            <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#0e1219] border border-slate-800 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-slate-400">Assigning to:</span>
                <span className="font-bold text-amber-300 truncate">{selectedPlayer.name}</span>
                {currentCards.length > 0 && (
                  <div className="flex items-center gap-1">
                    {currentCards.map((c, idx) => (
                      <span
                        key={idx}
                        className={`inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-black leading-none ${cardColorClass(c.suit)}`}
                      >
                        {rankDisplay(c.rank)}{SUIT_SYMBOL[c.suit]}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              {currentCards.length > 0 && (
                <button
                  type="button"
                  onClick={() => onAssignCards && onAssignCards(activePid, null)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-950/60 hover:bg-rose-900/70 border border-rose-700/60 text-rose-300 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Trash2 size={11} />
                  Clear
                </button>
              )}
            </div>
          )}

          {/* 13x13 Starting Hand Matrix */}
          <div className="rounded-lg bg-[#0b0e14] border border-slate-800 p-1.5 overflow-x-auto">
            <div
              className="grid gap-0.5"
              style={{ gridTemplateColumns: `repeat(${MATRIX_RANKS.length}, minmax(0, 1fr))`, minWidth: MATRIX_RANKS.length > 10 ? 440 : 320 }}
            >
              {MATRIX_RANKS.map((rRow, i) =>
                MATRIX_RANKS.map((rCol, j) => {
                  const isPair = i === j;
                  const isSuited = i < j;
                  const r1 = isPair ? rRow : (isSuited ? rRow : rCol);
                  const r2 = isPair ? rCol : (isSuited ? rCol : rRow);
                  const kind = isPair ? 'pair' : isSuited ? 'suited' : 'offsuit';
                  const label = isPair ? `${r1}${r2}` : `${r1}${r2}${isSuited ? 's' : 'o'}`;
                  const blocked = isCellBlocked(r1, r2, kind);
                  const isSelected = selectedCombo?.label === label;

                  return (
                    <button
                      key={label}
                      type="button"
                      disabled={blocked}
                      onClick={() => handleSelectCell(r1, r2, kind, label)}
                      className={`h-6 rounded text-[10px] font-mono font-bold flex items-center justify-center border transition-all cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed whitespace-nowrap ${
                        isSelected
                          ? 'bg-amber-500 text-black border-amber-300 shadow ring-1 ring-amber-300 scale-[1.03] z-10'
                          : isPair
                          ? 'bg-[#222938] hover:bg-[#2d374c] text-amber-200 border-slate-700/80'
                          : isSuited
                          ? 'bg-[#172431] hover:bg-[#203345] text-sky-200 border-slate-800'
                          : 'bg-[#161a23] hover:bg-[#222836] text-slate-300 border-slate-800/80'
                      }`}
                    >
                      {label}
                    </button>
                  );
                }),
              )}
            </div>
          </div>

          {/* Suit Selection Panel */}
          <div className="rounded-lg bg-[#0e1219] border border-slate-800 p-2 space-y-1.5">
            {!selectedCombo ? (
              <div className="text-[11px] text-slate-400 text-center py-1">
                Click any hand in the 13×13 matrix above to choose suits.
              </div>
            ) : selectedCombo.kind === 'pair' ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-white">
                    Pocket Pair <span className="text-amber-300 font-mono">{selectedCombo.label}</span>
                  </span>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    Pick 2 of 4 suits ({pairSuits.length}/2 selected)
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {SUITS.map((s) => {
                    const cardKey = selectedCombo.r1 + s.key;
                    const used = usedByOthersSet.has(cardKey);
                    const picked = pairSuits.includes(s.key);
                    return (
                      <button
                        key={s.key}
                        type="button"
                        disabled={used}
                        onClick={() => handlePickPairSuit(s.key)}
                        className={`py-1.5 px-2 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed whitespace-nowrap ${
                          picked
                            ? 'bg-amber-500/25 border-amber-400 ring-1 ring-amber-400 text-white'
                            : s.btnClass
                        }`}
                      >
                        <span className={`text-sm leading-none ${s.textClass}`}>{s.symbol}</span>
                        <span className="font-mono text-white">{rankDisplay(selectedCombo.r1)}{s.symbol}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : selectedCombo.kind === 'suited' ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-white">
                    Suited <span className="text-sky-300 font-mono">{selectedCombo.label}</span>
                  </span>
                  <span className="text-[11px] text-slate-400">Pick 1 of 4 suits</span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {SUITS.map((s) => {
                    const used = usedByOthersSet.has(selectedCombo.r1 + s.key) || usedByOthersSet.has(selectedCombo.r2 + s.key);
                    const picked = suitedSuit === s.key;
                    return (
                      <button
                        key={s.key}
                        type="button"
                        disabled={used}
                        onClick={() => handlePickSuitedSuit(s.key)}
                        className={`py-1.5 px-2 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed whitespace-nowrap ${
                          picked
                            ? 'bg-amber-500/25 border-amber-400 ring-1 ring-amber-400 text-white'
                            : s.btnClass
                        }`}
                      >
                        <span className={`text-sm leading-none ${s.textClass}`}>{s.symbol}</span>
                        <span className="font-mono text-white">
                          {rankDisplay(selectedCombo.r1)}{s.symbol} {rankDisplay(selectedCombo.r2)}{s.symbol}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-white">
                    Offsuit <span className="text-slate-200 font-mono">{selectedCombo.label}</span>
                  </span>
                  <span className="text-[11px] text-slate-400">Pick 1 suit per card (different suits)</span>
                </div>
                {/* Row 1: High Rank */}
                <div className="flex items-center gap-1.5">
                  <span className="w-6 text-right font-mono font-black text-xs text-amber-300 shrink-0">
                    {rankDisplay(selectedCombo.r1)}
                  </span>
                  <div className="grid grid-cols-4 gap-1.5 flex-1">
                    {SUITS.map((s) => {
                      const used = usedByOthersSet.has(selectedCombo.r1 + s.key);
                      const sameSuitBlocked = offLowSuit === s.key;
                      const picked = offHighSuit === s.key;
                      return (
                        <button
                          key={s.key}
                          type="button"
                          disabled={used || sameSuitBlocked}
                          onClick={() => handlePickOffHighSuit(s.key)}
                          className={`py-1.5 px-2 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed whitespace-nowrap ${
                            picked
                              ? 'bg-amber-500/25 border-amber-400 ring-1 ring-amber-400 text-white'
                              : s.btnClass
                          }`}
                        >
                          <span className={`text-sm leading-none ${s.textClass}`}>{s.symbol}</span>
                          <span className="font-mono text-white">{rankDisplay(selectedCombo.r1)}{s.symbol}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                {/* Row 2: Low Rank */}
                <div className="flex items-center gap-1.5">
                  <span className="w-6 text-right font-mono font-black text-xs text-slate-200 shrink-0">
                    {rankDisplay(selectedCombo.r2)}
                  </span>
                  <div className="grid grid-cols-4 gap-1.5 flex-1">
                    {SUITS.map((s) => {
                      const used = usedByOthersSet.has(selectedCombo.r2 + s.key);
                      const sameSuitBlocked = offHighSuit === s.key;
                      const picked = offLowSuit === s.key;
                      return (
                        <button
                          key={s.key}
                          type="button"
                          disabled={used || sameSuitBlocked}
                          onClick={() => handlePickOffLowSuit(s.key)}
                          className={`py-1.5 px-2 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed whitespace-nowrap ${
                            picked
                              ? 'bg-amber-500/25 border-amber-400 ring-1 ring-amber-400 text-white'
                              : s.btnClass
                          }`}
                        >
                          <span className={`text-sm leading-none ${s.textClass}`}>{s.symbol}</span>
                          <span className="font-mono text-white">{rankDisplay(selectedCombo.r2)}{s.symbol}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
