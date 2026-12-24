import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Grid3x3, Camera } from 'lucide-react';
import {
  parseCards,
  variantRanks,
  effectiveHoleSize,
  SUIT_SYMBOL,
  rankDisplay,
  isIndianPokerVariant,
  normalizeIndianPokerConfig,
  indianPokerRankDisplay,
  INDIAN_POKER_SHORT_20_RANKS,
  INDIAN_POKER_SHORT_20_SUITS,
} from '@/lib/poker';
import StartingGridModal from './StartingGridModal';
import ScanBoardModal from './ScanBoardModal';
import { parseSpokenCards, supportsSuitedRuns } from '@/lib/spokenCards';

const SUIT_INFO = {
  s: { symbol: '♠', color: 'text-slate-200', bg: 'bg-slate-800 border-slate-600', name: 'Spades' },
  h: { symbol: '♥', color: 'text-rose-500', bg: 'bg-rose-950/80 border-rose-700/80', name: 'Hearts' },
  d: { symbol: '♦', color: 'text-blue-400', bg: 'bg-blue-950/80 border-blue-700/80', name: 'Diamonds' },
  c: { symbol: '♣', color: 'text-emerald-400', bg: 'bg-emerald-950/80 border-emerald-700/80', name: 'Clubs' },
};

// Short deck has no 2-5, so those ranks are not offered at all.
const ranksForVariant = (v) => [...variantRanks(v)].reverse();

export default function AllInEquity({ hand, nonFolded, holeCards = {}, onHoleChange, onSetBoardCards }) {
  const [scanOpen, setScanOpen] = useState(false);
  const variant = hand.variant || 'nlh';
  const street = hand?.street || 'preflop';
  const isIndianPoker = isIndianPokerVariant(variant);
  const ipCfg = useMemo(
    () => (isIndianPoker ? normalizeIndianPokerConfig(hand?.indianPokerConfig) : null),
    [isIndianPoker, hand?.indianPokerConfig]
  );
  const hasSuitTiebreaker = isIndianPoker && ipCfg?.deckType === 'standard_52' && ipCfg?.tieBreaker === 'suit_rank';
  const isRankOnly = isIndianPoker && !hasSuitTiebreaker;
  const canUseStartingGrid =
    variant === 'nlh' ||
    variant === 'holdem' ||
    variant === 'short_deck' ||
    variant === 'pineapple' ||
    (variant === 'crazy_pineapple' && ['flop', 'turn', 'river'].includes(street));
  const RANKS = useMemo(() => {
    if (isIndianPoker && ipCfg?.deckType === 'short_20') {
      return [...INDIAN_POKER_SHORT_20_RANKS].reverse();
    }
    return ranksForVariant(variant);
  }, [variant, isIndianPoker, ipCfg?.deckType]);
  const holeSize = effectiveHoleSize(hand);
  const [text, setText] = useState({});
  const [activeSlot, setActiveSlot] = useState(null); // { pid, idx }
  const [error, setError] = useState('');
  const isShowtime = hand?.variant === 'showtime';
  const [showFolded, setShowFolded] = useState(() => isShowtime);
  const [gridOpen, setGridOpen] = useState(false);
  const [voiceOn, setVoiceOn] = useState(false);
  const [voiceMsg, setVoiceMsg] = useState('');
  const voiceRecRef = useRef(null);
  const voiceOnRef = useRef(false);
  // When set, spoken cards go ONLY to this player (their own mic button) —
  // they never spill onto the next player, so the wrong player can't get
  // the wrong cards. Null = sequential fill from the highlighted slot.
  const [voiceTargetPid, setVoiceTargetPid] = useState(null);
  const voiceTargetPidRef = useRef(null);
  const spokenHoleRef = useRef(null);

  useEffect(() => {
    if (isShowtime) setShowFolded(true);
  }, [isShowtime]);

  const allPlayers = hand?.players || nonFolded;
  const foldedPlayersCount = allPlayers.filter((p) => p.status === 'folded').length;
  const displayPlayers = showFolded ? allPlayers : nonFolded;

  // Sync state from props
  useEffect(() => {
    const initText = {};
    displayPlayers.forEach((p) => {
      if (holeCards[p.id]) {
        initText[p.id] = holeCards[p.id].map((c) => (c ? c.rank + c.suit : '')).join(' ').trim();
      }
    });
    setText(initText);
    setError('');

    // Default active slot to first incomplete hole card slot
    for (const p of displayPlayers) {
      const cards = holeCards[p.id] || [];
      if (cards.filter(Boolean).length < holeSize) {
        setActiveSlot({ pid: p.id, idx: cards.filter(Boolean).length });
        break;
      }
    }
  }, [hand?.handNumber, hand?.street, displayPlayers.map((p) => p.id).join(',')]);

  const usedCardsSet = useMemo(() => {
    const set = new Set();
    if (isRankOnly) return set;
    // Community cards on all boards
    (hand.communityCards || []).forEach((c) => { if (c && !c.hidden) set.add(c.rank + c.suit); });
    (hand.boardB || []).forEach((c) => { if (c && !c.hidden) set.add(c.rank + c.suit); });
    (hand.boardC || []).forEach((c) => { if (c && !c.hidden) set.add(c.rank + c.suit); });
    // Player hole cards
    allPlayers.forEach((p) => {
      const cards = holeCards[p.id] || [];
      cards.forEach((c) => { if (c) set.add(c.rank + c.suit); });
    });
    return set;
  }, [hand.communityCards, hand.boardB, hand.boardC, isRankOnly, allPlayers, holeCards]);

  const onText = (pid, val) => {
    setText((prev) => ({ ...prev, [pid]: val }));
    const parseOpts = isIndianPoker && ipCfg
      ? {
          allowJokers: ipCfg.jokers !== 'off',
          oneAsAce: ipCfg.deckType === 'short_20',
          allowRankOnly: isRankOnly,
          allowedSuits: (!isRankOnly && ipCfg.deckType === 'short_20') ? INDIAN_POKER_SHORT_20_SUITS : undefined,
        }
      : undefined;
    const { cards, error: perr } = parseCards(val, variantRanks(variant, ipCfg), parseOpts);
    if (perr && val.trim().length > 0) {
      setError(perr);
    } else {
      setError('');
    }
    if (!perr && cards) {
      onHoleChange(pid, cards.length > 0 ? cards : null);
    } else if (!val.trim()) {
      onHoleChange(pid, null);
    }
  };

  const handlePickCard = (rank, suit) => {
    if (!activeSlot) return;
    const { pid, idx } = activeSlot;
    const existing = [...(holeCards[pid] || [])];
    existing[idx] = { rank, suit };
    const validCards = existing.filter(Boolean);

    // Update text representation for this player
    const textStr = validCards.map((c) => c.rank + c.suit).join(' ');
    setText((prev) => ({ ...prev, [pid]: textStr }));
    setError('');

    // Send updated cards array to parent
    onHoleChange(pid, validCards.length > 0 ? validCards : null);

    // Auto-advance active slot
    if (idx + 1 < holeSize) {
      setActiveSlot({ pid, idx: idx + 1 });
    } else {
      // Find next player who needs cards
      const pIndex = displayPlayers.findIndex((p) => p.id === pid);
      let found = false;
      for (let i = pIndex + 1; i < displayPlayers.length; i++) {
        const nextP = displayPlayers[i];
        const pCards = holeCards[nextP.id] || [];
        if (pCards.filter(Boolean).length < holeSize) {
          setActiveSlot({ pid: nextP.id, idx: pCards.filter(Boolean).length });
          found = true;
          break;
        }
      }
      if (!found) {
        for (let i = 0; i <= pIndex; i++) {
          const nextP = displayPlayers[i];
          const pCards = nextP.id === pid ? validCards : (holeCards[nextP.id] || []);
          if (pCards.filter(Boolean).length < holeSize) {
            setActiveSlot({ pid: nextP.id, idx: pCards.filter(Boolean).length });
            break;
          }
        }
      }
    }
  };

  const handleClearSlot = (pid, idx) => {
    const existing = [...(holeCards[pid] || [])];
    existing.splice(idx, 1);
    const validCards = existing.filter(Boolean);
    const textStr = validCards.map((c) => c.rank + c.suit).join(' ');
    setText((prev) => ({ ...prev, [pid]: textStr }));
    onHoleChange(pid, validCards.length > 0 ? validCards : null);
    setActiveSlot({ pid, idx: Math.min(idx, validCards.length) });
  };

  const handleAssignFromGrid = (pid, cardsOrNull) => {
    const valid = Array.isArray(cardsOrNull) ? cardsOrNull.filter(Boolean) : [];
    const textStr = valid.map((c) => c.rank + c.suit).join(' ');
    setText((prev) => ({ ...prev, [pid]: textStr }));
    setError('');
    const targetPlayer = allPlayers.find((p) => p.id === pid);
    if (targetPlayer?.status === 'folded' && valid.length > 0 && !showFolded) {
      setShowFolded(true);
    }
    onHoleChange(pid, valid.length > 0 ? valid : null);
  };

  const processSpokenHoleCards = (txt) => {
    const { cards } = parseSpokenCards(txt, {
      allowSuitRun: supportsSuitedRuns(hand?.variant || hand?.baseVariant),
    });
    if (!cards.length) {
      setVoiceMsg("No card caught — say e.g. 'ace of spades, king of diamonds' or 'queen ten of diamonds'");
      return;
    }
    const allowed = variantRanks(variant, ipCfg);
    const used = new Set(usedCardsSet);
    const targetPid = voiceTargetPidRef.current;
    // Targeted mode: a player's own mic button — cards land on THAT player
    // only, extras are reported instead of spilling to anyone else.
    if (targetPid) {
      const arr = [...(holeCards[targetPid] || [])];
      const tName = displayPlayers.find((pl) => pl.id === targetPid)?.name || 'player';
      let added = 0;
      const skipped = [];
      for (const cardStr of cards) {
        const rank = cardStr[0];
        const suit = isRankOnly ? '' : cardStr[1];
        const idx = arr.findIndex((x, xi) => xi < holeSize && !x);
        if (!allowed.includes(rank) || (!isRankOnly && used.has(cardStr)) || idx < 0) { skipped.push(cardStr); continue; }
        arr[idx] = { rank, suit };
        if (!isRankOnly) used.add(cardStr);
        added += 1;
      }
      if (!added) {
        setVoiceMsg(`No new cards for ${tName}` + (skipped.length ? ` — skipped: ${skipped.join(' ')} (used or ${tName} is full)` : ''));
        return;
      }
      const valid = arr.filter(Boolean);
      setText((prev) => ({ ...prev, [targetPid]: valid.map((c) => c.rank + c.suit).join(' ') }));
      onHoleChange(targetPid, valid.length > 0 ? valid : null);
      const nextIdx = arr.findIndex((x, xi) => xi < holeSize && !x);
      setActiveSlot({ pid: targetPid, idx: nextIdx >= 0 ? nextIdx : Math.max(0, holeSize - 1) });
      setError('');
      setVoiceMsg(`Added ${added} card(s) for ${tName}` + (skipped.length ? ` — skipped: ${skipped.join(' ')} (used, not needed, or extra — ${tName} keeps only ${holeSize})` : ''));
      return;
    }
    // Sequential mode (header mic): fill from the highlighted slot onward.
    const nextHole = {};
    displayPlayers.forEach((pl) => { nextHole[pl.id] = [...(holeCards[pl.id] || [])]; });
    const findSlot = (fromPid) => {
      const order = displayPlayers.map((pl) => pl.id);
      const startIdx = fromPid ? Math.max(0, order.indexOf(fromPid)) : 0;
      for (let k = 0; k < order.length; k += 1) {
        const pid = order[(startIdx + k) % order.length];
        const arr = nextHole[pid];
        for (let i = 0; i < holeSize; i += 1) {
          if (!arr[i]) return { pid, idx: i };
        }
      }
      return null;
    };
    let cursor = activeSlot && nextHole[activeSlot.pid] && !nextHole[activeSlot.pid][activeSlot.idx]
      ? { ...activeSlot }
      : findSlot(activeSlot?.pid);
    if (!cursor) cursor = findSlot(null);
    let added = 0;
    const skipped = [];
    const changed = new Set();
    for (const cardStr of cards) {
      const rank = cardStr[0];
      const suit = isRankOnly ? '' : cardStr[1];
      if (!allowed.includes(rank) || (!isRankOnly && used.has(cardStr)) || !cursor) { skipped.push(cardStr); continue; }
      nextHole[cursor.pid][cursor.idx] = { rank, suit };
      if (!isRankOnly) used.add(cardStr);
      changed.add(cursor.pid);
      added += 1;
      cursor = findSlot(cursor.pid);
    }
    if (!added) {
      setVoiceMsg('No new hole cards added' + (skipped.length ? ` — skipped: ${skipped.join(' ')} (used or not needed)` : ''));
      return;
    }
    changed.forEach((pid) => {
      const valid = nextHole[pid].filter(Boolean);
      setText((prev) => ({ ...prev, [pid]: valid.map((c) => c.rank + c.suit).join(' ') }));
      onHoleChange(pid, valid.length > 0 ? valid : null);
    });
    if (cursor) setActiveSlot(cursor);
    setError('');
    setVoiceMsg(`Added ${added} hole card(s)` + (skipped.length ? ` — skipped: ${skipped.join(' ')} (used or not needed)` : ''));
  };

  // Per-player mic: tap a player's button, dictate ONLY their cards.
  const toggleVoiceForPlayer = (pid) => {
    if (voiceTargetPid === pid && voiceOn) {
      voiceTargetPidRef.current = null;
      setVoiceTargetPid(null);
      setVoiceOn(false);
      return;
    }
    voiceTargetPidRef.current = pid;
    setVoiceTargetPid(pid);
    setVoiceOn(true);
    const arr = holeCards[pid] || [];
    const emptyIdx = arr.findIndex((x, xi) => xi < holeSize && !x);
    setActiveSlot({ pid, idx: emptyIdx >= 0 ? emptyIdx : 0 });
  };

  useEffect(() => {
    spokenHoleRef.current = processSpokenHoleCards;
  });

  // Voice hole-card dictation: stays on until toggled off, like board voice.
  useEffect(() => {
    voiceOnRef.current = voiceOn;
    if (!voiceOn) {
      try { voiceRecRef.current?.stop(); } catch { /* already stopped */ }
      voiceRecRef.current = null;
      return;
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      setVoiceMsg('Voice not supported in this browser (try Chrome)');
      setVoiceOn(false);
      voiceTargetPidRef.current = null;
      setVoiceTargetPid(null);
      return;
    }
    const rec = new SR();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = 'en-US';
    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i += 1) {
        const res = e.results[i];
        const txt = res[0]?.transcript || '';
        if (res.isFinal && txt.trim()) spokenHoleRef.current?.(txt.trim());
      }
    };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        setVoiceMsg('Microphone permission denied');
        setVoiceOn(false);
        voiceTargetPidRef.current = null;
        setVoiceTargetPid(null);
      }
    };
    rec.onend = () => {
      if (voiceOnRef.current) {
        try { rec.start(); } catch { /* restart race: onend fires again */ }
      }
    };
    voiceRecRef.current = rec;
    try { rec.start(); } catch { /* already started */ }
    setVoiceMsg(voiceTargetPidRef.current
      ? `Voice on for ${displayPlayers.find((pl) => pl.id === voiceTargetPidRef.current)?.name || 'that player'} only — tap their 🎤 again to turn off`
      : 'Voice hole cards on — say cards for the highlighted player ("ace of spades, king diamonds"); tap 🎤 to turn off');
    return () => {
      try { rec.stop(); } catch { /* noop */ }
      if (voiceRecRef.current === rec) voiceRecRef.current = null;
    };
  }, [voiceOn]);

  useEffect(() => () => {
    try { voiceRecRef.current?.stop(); } catch { /* noop */ }
  }, []);

  const activePlayer = displayPlayers.find((p) => p.id === activeSlot?.pid);
  const placeholder = isIndianPoker
    ? (isRankOnly
        ? (ipCfg?.deckType === 'short_20' ? 'e.g. 10 or 1' : 'e.g. A or K')
        : 'e.g. As')
    : ('e.g. ' + ['As', 'Kd', 'Qh', '2c', '3s', '4d'].slice(0, Math.max(2, holeSize)).join(' '));

  return (
    <div className="rounded-xl border border-[#2a2f37] bg-[#1e2227] p-4 shadow-lg space-y-3">
      <div className="flex items-center justify-between border-b border-slate-800 pb-2.5 flex-wrap gap-2">
        <div>
          <div className="text-sm font-bold text-white flex items-center gap-2">
            <span>{isIndianPoker ? 'Forehead Cards' : 'Showdown Hole Cards'}</span>
            <span className="text-xs text-amber-300 font-mono font-normal">
              {isIndianPoker ? '(1 outward per player)' : `(${holeSize} per player)`}
            </span>
          </div>
          <div className="text-[11px] text-slate-400">
            Click slots or type text cards ({placeholder})
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setScanOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold transition-all cursor-pointer border bg-amber-950/50 hover:bg-amber-900/50 text-amber-300 border-amber-500/50 whitespace-nowrap"
            title="Take or upload a photo of the board and visible hole cards"
          >
            <Camera size={13} />
            {isIndianPoker ? 'Scan Cards' : 'Scan Board'}
          </button>
          <button
            type="button"
            onClick={() => { if (voiceOn) { voiceTargetPidRef.current = null; setVoiceTargetPid(null); } setVoiceOn((v) => !v); }}
            className={`px-2.5 py-1 rounded-md text-xs font-bold transition-all cursor-pointer border whitespace-nowrap ${voiceOn ? 'bg-rose-950/80 text-rose-300 border-rose-500/50' : 'bg-[#151921] hover:bg-[#1f2633] text-slate-200 border-slate-600'}`}
          >
            🎤 Hole voice {voiceOn ? 'ON' : 'OFF'}
          </button>
          {canUseStartingGrid && (
            <button
              type="button"
              onClick={() => setGridOpen(true)}
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold transition-all cursor-pointer border bg-[#151921] hover:bg-[#1f2633] text-amber-300 border-amber-500/40 whitespace-nowrap"
            >
              <Grid3x3 size={13} />
              Starting Grid
            </button>
          )}
          {foldedPlayersCount > 0 && (
            <button
              type="button"
              onClick={() => setShowFolded(!showFolded)}
              className={`px-2.5 py-1 rounded-md text-xs font-bold transition-all cursor-pointer border whitespace-nowrap ${
                showFolded
                  ? 'bg-purple-950 text-purple-300 border-purple-500/70 shadow'
                  : 'bg-[#151921] hover:bg-[#1f2633] text-slate-400 border-slate-700'
              }`}
            >
              {showFolded ? 'Hide Folded Players' : `+ ${foldedPlayersCount} Folded Player${foldedPlayersCount > 1 ? 's' : ''}`}
            </button>
          )}
        </div>
      </div>

      <div className="space-y-3">
        {/* Player Cards Grid with Integrated Visual Slots & Text Input */}
        <div className={`grid grid-cols-1 ${holeSize >= 4 ? '' : 'xl:grid-cols-2'} gap-2.5`}>
          {displayPlayers.map((p) => {
            const cards = holeCards[p.id] || [];
            return (
              <div
                key={p.id}
                className={`flex flex-wrap sm:flex-nowrap items-center justify-between px-3 py-2.5 rounded-xl border gap-2.5 transition-all ${
                  activeSlot?.pid === p.id
                    ? 'bg-[#18202d] border-amber-500/70 shadow-[0_0_10px_rgba(245,158,11,0.2)]'
                    : 'bg-[#141820] border-slate-800'
                }`}
              >
                <div className="min-w-[120px] sm:min-w-[150px] flex-1">
                  <div className="text-xs sm:text-sm font-bold text-white flex items-center gap-1.5" title={p.name}>
                    <span className="truncate">{p.name}</span>
                    {p.status === 'folded' && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-950/90 text-purple-300 border border-purple-500/60 font-semibold shrink-0">
                        {isShowtime ? "Naked Hold 'Em Fold" : 'Folded'}
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {cards.filter(Boolean).length}/{holeSize} cards
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleVoiceForPlayer(p.id)}
                    aria-label={`Voice cards for ${p.name}`}
                    title={voiceTargetPid === p.id && voiceOn ? `Listening for ${p.name} only — tap to stop` : `Say ${p.name}'s cards by voice`}
                    className={`px-2 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer border whitespace-nowrap shrink-0 ${
                      voiceTargetPid === p.id && voiceOn
                        ? 'bg-rose-950/80 text-rose-300 border-rose-500/70 shadow-[0_0_8px_rgba(244,63,94,0.4)]'
                        : 'bg-[#151921] hover:bg-[#1f2633] text-slate-300 border-slate-600'
                    }`}
                  >
                    🎤{voiceTargetPid === p.id && voiceOn ? ' ON' : ''}
                  </button>

                  {/* Card Slots */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    {Array.from({ length: holeSize }, (_, k) => {
                      const c = cards[k];
                      const isCurrent = activeSlot?.pid === p.id && activeSlot?.idx === k;
                      const isHeart = c && (c.suit === 'h' || c.suit === 'r');
                      const isDiamond = c && c.suit === 'd';
                      const isClub = c && c.suit === 'c';
                      const cardColor = isHeart
                        ? 'text-rose-600 font-bold'
                        : isDiamond
                        ? 'text-blue-600 font-bold'
                        : isClub
                        ? 'text-emerald-600 font-bold'
                        : 'text-slate-900 font-bold';

                      return (
                        <button
                          key={k}
                          type="button"
                          onClick={() => setActiveSlot({ pid: p.id, idx: k })}
                          className={`w-8 h-10 rounded-lg flex flex-col items-center justify-center font-bold border transition-all cursor-pointer relative ${
                            isCurrent
                              ? 'border-amber-400 bg-amber-950/60 shadow-[0_0_10px_rgba(245,158,11,0.5)] ring-2 ring-amber-400/80 scale-105'
                              : c
                              ? 'bg-slate-100 border-white shadow-sm'
                              : 'bg-[#0f1218] border-dashed border-slate-700 text-slate-500 hover:border-slate-500'
                          }`}
                        >
                          {c ? (
                            <>
                              <span className={`leading-none ${c.suit ? 'text-xs' : 'text-sm'} font-black font-bold ${cardColor}`}>
                                <strong className="font-bold">{isIndianPoker ? indianPokerRankDisplay(c.rank, ipCfg) : rankDisplay(c.rank)}</strong>
                              </span>
                              {c.suit ? (
                                <span className={`leading-none text-xs font-bold ${cardColor}`}>
                                  {SUIT_SYMBOL[c.suit]}
                                </span>
                              ) : null}
                              <span
                                role="button"
                                tabIndex={0}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleClearSlot(p.id, k);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.stopPropagation();
                                    e.preventDefault();
                                    handleClearSlot(p.id, k);
                                  }
                                }}
                                className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-rose-600 text-white text-[9px] flex items-center justify-center font-black hover:bg-rose-500 cursor-pointer"
                                title="Remove card"
                              >
                                ×
                              </span>
                            </>
                          ) : (
                            <span className="text-[10px] text-slate-500">{k + 1}</span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Inline Quick Text Entry */}
                  <input
                    value={text[p.id] || ''}
                    onChange={(e) => onText(p.id, e.target.value)}
                    onFocus={() => {
                      const cList = holeCards[p.id] || [];
                      const nextIdx = Math.min(cList.filter(Boolean).length, holeSize - 1);
                      setActiveSlot({ pid: p.id, idx: Math.max(0, nextIdx) });
                    }}
                    placeholder={placeholder}
                    className="w-24 sm:w-28 rounded-lg bg-[#0e1218] border border-slate-700 focus:border-amber-400 px-2 py-1 text-white text-xs font-mono shrink-0 focus:outline-none"
                    title="Or type cards directly (e.g. As Kd)"
                  />
                </div>
              </div>
            );
          })}
        </div>

          {/* Interactive Card Selection Keyboard */}
          <div className="rounded-xl bg-[#0e1219] border border-slate-800 p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300 font-bold">
                Filling Card for:{' '}
                <span className="text-amber-300 font-extrabold">
                  {activePlayer ? `${activePlayer.name} (Card ${(activeSlot?.idx ?? 0) + 1})` : 'Select a card slot above'}
                </span>
              </span>
              <span className="text-[10px] text-slate-500">{isRankOnly ? 'Tap a rank (duplicates allowed)' : 'Tap a card'}</span>
            </div>

            {/* Card grid: rank-only in Indian Poker without suit tiebreaker, otherwise rank+suit */}
            {isRankOnly ? (
              <div className="space-y-1.5">
                <div className={`grid ${RANKS.length <= 10 ? 'grid-cols-5 sm:grid-cols-10' : 'grid-cols-7 sm:grid-cols-[repeat(13,minmax(0,1fr))]'} gap-1.5`}>
                  {RANKS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      disabled={!activeSlot}
                      onClick={() => handlePickCard(r, '')}
                      className="py-2 rounded-md font-black text-xs transition-all cursor-pointer border disabled:opacity-25 disabled:cursor-not-allowed hover:brightness-125 bg-slate-800 border-slate-600 text-white"
                    >
                      {indianPokerRankDisplay(r, ipCfg)}
                    </button>
                  ))}
                </div>
                {ipCfg?.jokers !== 'off' && (
                  <div className="pt-1 border-t border-slate-800/80">
                    <button
                      type="button"
                      disabled={!activeSlot}
                      onClick={() => handlePickCard('JK', '')}
                      className="w-full py-1.5 rounded-md font-black text-xs transition-all cursor-pointer border disabled:opacity-25 disabled:cursor-not-allowed hover:brightness-125 bg-amber-950/70 border-amber-500/60 text-amber-300"
                    >
                      Joker ({ipCfg.jokers === 'highest' ? 'Highest' : 'Lowest (0)'})
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-1.5">
                {Object.entries(SUIT_INFO)
                  .filter(([suitKey]) => !(isIndianPoker && ipCfg?.deckType === 'short_20') || INDIAN_POKER_SHORT_20_SUITS.includes(suitKey))
                  .map(([suitKey, info]) => {
                    const activeCard = activeSlot ? (holeCards[activeSlot.pid] || [])[activeSlot.idx] : null;
                    const rowLabel = isIndianPoker && ipCfg?.deckType === 'short_20'
                      ? (suitKey === 's' ? 'S1' : 'S2')
                      : info.symbol;
                    return (
                      <div key={suitKey} className="flex items-center gap-1.5">
                        <span className={`w-4 shrink-0 text-center text-xs font-black ${info.color}`}>{rowLabel}</span>
                        <div className="grid gap-1 flex-1" style={{ gridTemplateColumns: `repeat(${RANKS.length}, minmax(0, 1fr))` }}>
                          {RANKS.map((r) => {
                            const cardKey = r + suitKey;
                            const isCurrentActiveCard = activeCard && activeCard.rank === r && activeCard.suit === suitKey;
                            const isUsed = usedCardsSet.has(cardKey) && !isCurrentActiveCard;
                            return (
                              <button
                                key={r}
                                type="button"
                                disabled={!activeSlot || isUsed}
                                onClick={() => handlePickCard(r, suitKey)}
                                className={`py-1.5 rounded-md font-black text-xs transition-all cursor-pointer border disabled:opacity-25 disabled:cursor-not-allowed hover:brightness-125 ${info.bg} ${info.color}`}
                              >
                                {isIndianPoker ? indianPokerRankDisplay(r, ipCfg) : (r === 'T' ? '10' : r)}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                {isIndianPoker && ipCfg?.jokers !== 'off' && (
                  <div className="flex items-center gap-1.5 pt-1 border-t border-slate-800/80">
                    <span className="w-4 shrink-0 text-center text-[10px] font-black text-amber-300">JK</span>
                    <div className="grid grid-cols-2 gap-1.5 flex-1">
                      {[
                        { suit: 'r', label: 'Joker ★ (Red)', cls: 'bg-rose-950/80 border-rose-700/80 text-rose-400' },
                        { suit: 'b', label: 'Joker ☆ (Black)', cls: 'bg-slate-800 border-slate-600 text-slate-200' },
                      ].map((jk) => {
                        const activeCard = activeSlot ? (holeCards[activeSlot.pid] || [])[activeSlot.idx] : null;
                        const isCurr = activeCard && activeCard.rank === 'JK' && activeCard.suit === jk.suit;
                        const isUsed = usedCardsSet.has('JK' + jk.suit) && !isCurr;
                        return (
                          <button
                            key={jk.suit}
                            type="button"
                            disabled={!activeSlot || isUsed}
                            onClick={() => handlePickCard('JK', jk.suit)}
                            className={`py-1.5 rounded-md font-black text-xs transition-all cursor-pointer border disabled:opacity-25 disabled:cursor-not-allowed hover:brightness-125 ${jk.cls}`}
                          >
                            {jk.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {error && <div className="text-sm text-rose-400 mt-1 font-semibold">{error}</div>}
        {voiceMsg && <div className="text-[11px] text-amber-300 mt-1">{voiceMsg}</div>}
        {canUseStartingGrid && (
          <StartingGridModal
            open={gridOpen}
            onClose={() => setGridOpen(false)}
            hand={hand}
            holeCards={holeCards}
            holeSize={holeSize}
            initialPlayerId={activeSlot?.pid ?? displayPlayers[0]?.id ?? null}
            onAssignCards={handleAssignFromGrid}
          />
        )}
        <ScanBoardModal
          open={scanOpen}
          onClose={() => setScanOpen(false)}
          hand={hand}
          nonFolded={nonFolded}
          onApplyBoard={onSetBoardCards}
          onApplyHoleCards={onHoleChange}
        />
      </div>
  );
}
