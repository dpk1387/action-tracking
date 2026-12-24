import React, { useState, useEffect, useRef } from 'react';
import { Camera } from 'lucide-react';
import { parseCards, variantRanks, bettingFrozen, SUIT_SYMBOL, SUIT_RED } from '@/lib/poker';
import { parseSpokenCards, supportsSuitedRuns } from '@/lib/spokenCards';
import ScanBoardModal from './ScanBoardModal';

const SUIT_INFO = {
  s: { symbol: '♠', color: 'text-slate-200', bg: 'bg-slate-800 border-slate-600' },
  h: { symbol: '♥', color: 'text-rose-500', bg: 'bg-rose-950/80 border-rose-700/80' },
  d: { symbol: '♦', color: 'text-blue-400', bg: 'bg-blue-950/80 border-blue-700/80' },
  c: { symbol: '♣', color: 'text-emerald-400', bg: 'bg-emerald-950/80 border-emerald-700/80' },
};

// Short deck has no 2-5, so those ranks are not offered at all (descending, as shown in the keypad).
const ranksForVariant = (variant) => [...variantRanks(variant)].reverse();

export default function CommunityCardInput({ hand, onDeal, onDealHidden, onFillBoard, holeCards = {}, onHoleChange, onRunIt, onDealBoard, onEndHand, onSetBoardCards, embedded = false }) {
  const [textA, setTextA] = useState('');
  const [textB, setTextB] = useState('');
  const [textC, setTextC] = useState('');
  const [multiText, setMultiText] = useState('');
  const [liveText, setLiveText] = useState('');
  const [activeTarget, setActiveTarget] = useState('A'); // 'A' | 'B' | 'C' | 'multi'
  const [liveSlot, setLiveSlot] = useState({ boardIdx: 1, slotIdx: 0 });
  const RANKS = React.useMemo(() => ranksForVariant(hand?.variant), [hand?.variant]);
  const [error, setError] = useState('');
  const [scanOpen, setScanOpen] = useState(false);
  const [voiceCardsOn, setVoiceCardsOn] = useState(false);
  const [voiceCardMsg, setVoiceCardMsg] = useState('');
  const [voiceCardInterim, setVoiceCardInterim] = useState('');
  const cardRecRef = useRef(null);
  const cardVoiceOnRef = useRef(false);
  const activeTargetRef = useRef(activeTarget);
  const appendSpokenRef = useRef(null);

  const usedCardsSet = React.useMemo(() => {
    const set = new Set();
    // Board cards
    (hand.communityCards || []).forEach((c) => { if (c && !c.hidden) set.add(c.rank + c.suit); });
    (hand.boardB || []).forEach((c) => { if (c && !c.hidden) set.add(c.rank + c.suit); });
    (hand.boardC || []).forEach((c) => { if (c && !c.hidden) set.add(c.rank + c.suit); });
    // Player hole cards
    if (holeCards) {
      Object.values(holeCards).forEach((cards) => {
        if (Array.isArray(cards)) cards.forEach((c) => { if (c) set.add(c.rank + c.suit); });
      });
    }
    return set;
  }, [hand.communityCards, hand.boardB, hand.boardC, holeCards]);

  // Cards typed/tapped so far but not dealt yet (all targets) — greyed out on the keypad.
  const pendingCardKeys = () => {
    const keys = new Set();
    [textA, textB, textC, multiText].forEach((t) => {
      ((t || '').match(/[2-9TJQKA][shdc]/gi) || []).forEach((m) => keys.add(m[0].toUpperCase() + m[1].toLowerCase()));
    });
    return keys;
  };

  const handlePickBoardCard = (rank, suitKey) => {
    const cardStr = rank + suitKey;
    if (usedCardsSet.has(cardStr) || pendingCardKeys().has(cardStr)) return;
    if (showLiveBoardEntry && onSetBoardCards) {
      if (liveMaxCards <= 0) return;
      const bi = liveSlot.boardIdx;
      const si = liveSlot.slotIdx;
      if (si >= liveMaxCards) return;
      const curArr = [...((bi === 1 ? hand.communityCards : bi === 2 ? hand.boardB : hand.boardC) || [])];
      while (curArr.length < si) curArr.push({ hidden: true });
      curArr[si] = { rank, suit: suitKey };
      setError('');
      onSetBoardCards(bi, curArr.slice(0, liveMaxCards));
      const totalBoards = isTriple ? 3 : dbl ? 2 : 1;
      if (si + 1 < liveMaxCards) {
        setLiveSlot({ boardIdx: bi, slotIdx: si + 1 });
      } else if (bi < totalBoards) {
        setLiveSlot({ boardIdx: bi + 1, slotIdx: 0 });
      }
      return;
    }
    if (activeTarget === 'A') {
      setTextA((prev) => (prev ? prev.trim() + ' ' + cardStr : cardStr));
    } else if (activeTarget === 'B') {
      setTextB((prev) => (prev ? prev.trim() + ' ' + cardStr : cardStr));
    } else if (activeTarget === 'C') {
      setTextC((prev) => (prev ? prev.trim() + ' ' + cardStr : cardStr));
    } else if (activeTarget === 'multi') {
      setMultiText((prev) => (prev ? prev.trim() + ' ' + cardStr : cardStr));
    }
  };

  // Append spoken cards to the active board's entry. Filters out cards already
  // used/pending/duplicated in the same utterance and caps at the number the
  // current entry still needs, so saying a whole runout mid-flop can never
  // overfill a street. Returns [added, skipped] card strings.
  const appendSpokenCards = (cardStrs) => {
    const allowed = new Set(variantRanks(hand.variant));
    const pending = pendingCardKeys();
    const seen = new Set();
    const fresh = [];
    const skipped = [];
    for (const cs of cardStrs) {
      const k = cs[0].toUpperCase() + cs[1].toLowerCase();
      if (!allowed.has(k[0]) || usedCardsSet.has(k) || pending.has(k) || seen.has(k)) skipped.push(cs);
      else { seen.add(k); fresh.push(k); }
    }
    if (!fresh.length) return [[], skipped];
    return [fresh, skipped];
  };

  useEffect(() => {
    setError('');
  }, [hand?.street, hand?.handNumber, hand?.phase, hand?.runTimes]);

  const nonFolded = hand.players.filter((p) => p.status !== 'folded');
  const frozen = bettingFrozen(hand);
  const isAllInShowdown = frozen && nonFolded.length >= 2;
  const noFurtherBetting = isAllInShowdown || hand.currentPlayer === -1;
  const isCash = hand.mode === 'cash' || !hand.mode;
  const allInContestants = nonFolded.filter((p) => p.status === 'allin' || p.stack <= 0);
  const isMultiAllIn = (allInContestants.length >= 2) || (allInContestants.length >= 1 && nonFolded.length >= 2 && frozen);

  const dbl = !!hand.doubleBoard;
  const isTriple = (Number(hand.bombBoards) >= 3) || (hand.boardC && hand.boardC.length > 0) || (Number(hand.runTimes) >= 3);
  const hiddenA = (hand.communityCards || []).filter((c) => c && c.hidden).length;
  const hiddenB = dbl ? (hand.boardB || []).filter((c) => c && c.hidden).length : 0;
  const hiddenC = isTriple ? (hand.boardC || []).filter((c) => c && c.hidden).length : 0;
  const hiddenCount = hiddenA + hiddenB + hiddenC;
  const next = { preflop: 'flop', flop: 'turn', turn: 'river', ...(hand.variant === 'ocean' ? { river: 'ocean' } : {}) }[hand.street];
  const isOcean = hand.variant === 'ocean';
  const isRiver = hand.street === 'river';
  const isOceanStreet = hand.street === 'ocean';
  const complete = (hand.currentPlayer === -1 || noFurtherBetting || frozen || hand.phase === 'ended') && hand.phase !== 'awarded';

  const cardsALen = (hand.communityCards || []).filter((c) => c && !c.hidden).length;
  const cardsBLen = (hand.boardB || []).filter((c) => c && !c.hidden).length;
  const cardsCLen = (hand.boardC || []).filter((c) => c && !c.hidden).length;

  const targetBoardLen = (hand.variant === 'three_two_one' || hand.variant === 'ocean') ? 6 : 5;
  const remA = Math.max(0, targetBoardLen - cardsALen);
  const remB = Math.max(0, targetBoardLen - cardsBLen);
  const remC = Math.max(0, targetBoardLen - cardsCLen);
  // Always offer run it 2x / 3x in cash games when 2+ players are all in and betting is complete
  const canRunIt = isCash && isMultiAllIn && noFurtherBetting && (!hand.runTimes || Number(hand.runTimes) <= 1) && !hand.runItSelected && cardsALen < targetBoardLen && hand.phase !== 'awarded';

  const isMultiRun = Number(hand.runTimes) >= 2;
  const isTripleRun = Number(hand.runTimes) >= 3;
  const isCommonHidden = isMultiRun && !dbl && !isTriple && !hand.bombPot && hiddenA > 0;

  const heldKeys = new Set();
  if (holeCards) {
    for (const pid of Object.keys(holeCards)) {
      const cards = holeCards[pid];
      if (Array.isArray(cards)) cards.forEach((c) => heldKeys.add(c.rank + c.suit));
    }
  }

  const boardKeys = new Set();
  (hand.communityCards || []).forEach((c) => { if (c && !c.hidden) boardKeys.add(c.rank + c.suit); });
  if (dbl) (hand.boardB || []).forEach((c) => { if (c && !c.hidden) boardKeys.add(c.rank + c.suit); });
  if (isTriple) (hand.boardC || []).forEach((c) => { if (c && !c.hidden) boardKeys.add(c.rank + c.suit); });

  const checkDuplicates = (cards, label) => {
    const seen = new Set();
    for (const c of cards) {
      const k = c.rank + c.suit;
      if (heldKeys.has(k)) return `${label}: ${c.rank}${c.suit} is in a player's hand`;
      if (boardKeys.has(k)) return `${label}: ${c.rank}${c.suit} is already on the board`;
      if (seen.has(k)) return `${label}: ${c.rank}${c.suit} entered twice`;
      seen.add(k);
    }
    return null;
  };

  const parseAllBoards = () => {
    const allowed = variantRanks(hand.variant);
    const a = parseCards(textA, allowed);
    if (a.error) return { error: `Board 1: ${a.error}` };
    let bCards = [];
    if (dbl) {
      const b = parseCards(textB, allowed);
      if (b.error) return { error: `Board 2: ${b.error}` };
      bCards = b.cards;
    }
    let cCards = [];
    if (isTriple) {
      const c = parseCards(textC, allowed);
      if (c.error) return { error: `Board 3: ${c.error}` };
      cCards = c.cards;
    }
    const eA = checkDuplicates(a.cards, 'Board 1');
    if (eA) return { error: eA };
    if (dbl) {
      const eB = checkDuplicates(bCards, 'Board 2');
      if (eB) return { error: eB };
    }
    if (isTriple) {
      const eC = checkDuplicates(cCards, 'Board 3');
      if (eC) return { error: eC };
    }
    return { aCards: a.cards, bCards, cCards };
  };

  const dealReal = () => {
    setError('');
    const expected = next === 'flop' ? 3 : (next === 'turn' && hand.variant === 'three_two_one') ? 2 : 1;
    const { aCards, bCards, cCards, error: perr } = parseAllBoards();
    if (perr) return setError(perr);
    if (aCards.length !== expected) return setError(`Board 1: enter ${expected} card(s) for the ${next.toUpperCase()}.`);
    if (dbl && bCards.length !== expected) return setError(`Board 2: enter ${expected} card(s) for the ${next.toUpperCase()}.`);
    if (isTriple && cCards.length !== expected) return setError(`Board 3: enter ${expected} card(s) for the ${next.toUpperCase()}.`);
    const all = isTriple ? [...aCards, ...bCards, ...cCards] : dbl ? [...aCards, ...bCards] : aCards;
    const res = onDeal(all);
    if (res && res.error) setError(res.error);
    else { setTextA(''); setTextB(''); setTextC(''); }
  };

  const handleDealNormalStreet = () => {
    if (!textA.trim() && (!dbl || !textB.trim()) && (!isTriple || !textC.trim())) {
      dealHidden();
    } else {
      dealReal();
    }
  };

  const fillHidden = () => {
    setError('');
    const allowed = variantRanks(hand.variant);
    if (isCommonHidden) {
      const a = parseCards(textA, allowed);
      if (a.error) return setError(a.error);
      if (a.cards.length !== hiddenA) {
        return setError(`Enter exactly ${hiddenA} card(s) for the ${hand.street === 'flop' ? 'flop' : 'flop & turn'}.`);
      }
      for (const c of a.cards) {
        const k = c.rank + c.suit;
        if (heldKeys.has(k)) return setError(`${c.rank}${c.suit} is in a player's hand`);
      }
      const res = onFillBoard(a.cards);
      if (res && res.error) setError(res.error);
      else { setTextA(''); setTextB(''); setTextC(''); }
      return;
    }

    const { aCards, bCards, cCards, error: perr } = parseAllBoards();
    if (perr) return setError(perr);
    if (aCards.length !== hiddenA) return setError(`Board 1: enter ${hiddenA} card(s).`);
    if (dbl && bCards.length !== hiddenB) return setError(`Board 2: enter ${hiddenB} card(s).`);
    if (isTriple && cCards.length !== hiddenC) return setError(`Board 3: enter ${hiddenC} card(s).`);
    const all = isTriple ? [...aCards, ...bCards, ...cCards] : dbl ? [...aCards, ...bCards] : aCards;
    const res = onFillBoard(all);
    if (res && res.error) setError(res.error);
    else { setTextA(''); setTextB(''); setTextC(''); }
  };

  const dealHidden = () => {
    setError('');
    const res = onDealHidden();
    if (res && res.error) setError(res.error);
  };

  // Determine active board when running multiple times (board-by-board deal flow)
  let activeMultiBoard = null;
  let activeMultiBoardName = '';
  let activeCardsNeeded = 0;
  if (isMultiRun && !isCommonHidden && !dbl && !isTriple && !hand.bombPot) {
    if (cardsALen < targetBoardLen) {
      activeMultiBoard = 1;
      activeMultiBoardName = 'Board 1';
      activeCardsNeeded = targetBoardLen - cardsALen;
    } else if (cardsBLen < targetBoardLen) {
      activeMultiBoard = 2;
      activeMultiBoardName = 'Board 2';
      activeCardsNeeded = targetBoardLen - cardsBLen;
    } else if (isTripleRun && cardsCLen < targetBoardLen) {
      activeMultiBoard = 3;
      activeMultiBoardName = 'Board 3';
      activeCardsNeeded = targetBoardLen - cardsCLen;
    }
  }

  const dealActiveMultiBoard = () => {
    if (!activeMultiBoard) return;
    setError('');
    const allowed = variantRanks(hand.variant);
    const parsed = parseCards(multiText, allowed);
    if (parsed.error) return setError(parsed.error);
    const cLen = parsed.cards.length;
    if (cLen === 0) return setError(`Enter cards for ${activeMultiBoardName}.`);
    if (cLen > activeCardsNeeded) return setError(`Enter up to ${activeCardsNeeded} card(s) to finish ${activeMultiBoardName}.`);
    // Validation: cannot be in player hand or already on any board
    const err = checkDuplicates(parsed.cards, activeMultiBoardName);
    if (err) return setError(err);

    if (onDealBoard) {
      const res = onDealBoard(activeMultiBoard, parsed.cards);
      if (res && res.error) setError(res.error);
      else setMultiText('');
    } else {
      const res = onDeal(parsed.cards);
      if (res && res.error) setError(res.error);
      else setMultiText('');
    }
  };

  // All-in runout: enter any number of streets at once (1..all remaining cards
  // per board) instead of confirming flop, then turn, then river separately.
  // Boards are appended independently via onDealBoard, so a lagging operator
  // can enter board 1's river while board 2 is still on the turn, etc.
  const dealAllInRunout = () => {
    setError('');
    if (!onDealBoard) return dealReal();
    const allowed = variantRanks(hand.variant);
    const specs = [
      { idx: 1, text: textA, rem: remA, label: 'Board 1', clear: setTextA },
      ...(dbl ? [{ idx: 2, text: textB, rem: remB, label: 'Board 2', clear: setTextB }] : []),
      ...(isTriple ? [{ idx: 3, text: textC, rem: remC, label: 'Board 3', clear: setTextC }] : []),
    ];
    const seen = new Set();
    const toDeal = [];
    for (const spec of specs) {
      const parsed = parseCards(spec.text, allowed);
      if (parsed.error) return setError(`${spec.label}: ${parsed.error}`);
      if (parsed.cards.length === 0) continue;
      if (parsed.cards.length > spec.rem) return setError(`${spec.label}: enter up to ${spec.rem} card(s) (all remaining streets).`);
      const err = checkDuplicates(parsed.cards, spec.label);
      if (err) return setError(err);
      for (const c of parsed.cards) {
        const k = c.rank + c.suit;
        if (seen.has(k)) return setError(`${spec.label}: ${c.rank}${c.suit} is also entered on another board`);
        seen.add(k);
      }
      toDeal.push({ ...spec, cards: parsed.cards });
    }
    if (!toDeal.length) return setError(`Enter cards for the ${streetUpper}.`);
    for (const spec of toDeal) {
      const res = onDealBoard(spec.idx, spec.cards);
      if (res && res.error) { setError(res.error); return; }
      spec.clear('');
    }
  };

  const is321 = hand.variant === 'three_two_one';
  const isRedRiver = hand.variant === 'red_river';

  const hiddenLabelA = isOcean
    ? (cardsALen === 5 ? 'Ocean' : cardsALen === 4 ? 'River' : cardsALen === 3 ? 'Turn' : 'Flop')
    : is321
    ? (cardsALen === 5 ? 'River' : cardsALen === 3 ? 'Turn (2 cards)' : cardsALen < 3 ? 'Flop' : 'cards')
    : isRedRiver
    ? (cardsALen >= 5 ? `River ${cardsALen - 3}` : cardsALen === 4 ? 'River' : cardsALen === 3 ? 'Turn' : 'Flop')
    : cardsALen >= 4
    ? 'River'
    : cardsALen === 3
    ? 'Turn'
    : hiddenA >= 5
    ? 'flop, turn & river'
    : hiddenA >= 4
    ? 'flop & turn'
    : hiddenA === 3
    ? 'flop'
    : 'turn';
  const isFinalStreet = isOcean ? (isOceanStreet || cardsALen >= 6) : (isRiver || cardsALen >= (is321 ? 6 : 5));
  const showdown = (isFinalStreet && (hand.currentPlayer === -1 || noFurtherBetting)) || (noFurtherBetting && isAllInShowdown) || hand.phase === 'ended';
  const streetUpper = next ? next.toUpperCase() : '';
  const expectedCardsCount = next === 'flop' ? 3 : (next === 'turn' && is321) ? 2 : 1;
  const countHint = isOcean
    ? (cardsALen === 5 ? '1 card (Ocean)' : cardsALen === 4 ? '1 card (River)' : next === 'turn' ? '1 card (Turn)' : '3 cards (Flop)')
    : is321
    ? (cardsALen === 5 ? '1 card (River)' : next === 'turn' ? '2 cards (Turn)' : '3 cards (Flop)')
    : isRedRiver
    ? (cardsALen >= 5 ? `1 card for River ${cardsALen - 3}` : next === 'flop' ? '3 cards' : '1 card')
    : cardsALen >= 4
    ? '1 card (River)'
    : next === 'flop'
    ? '3 cards'
    : '1 card';
  const boardsLabel = isTriple ? ' (all 3 boards)' : dbl ? ' (both boards)' : '';

  const renderRunItButtons = () => {
    if (!canRunIt) return null;
    return (
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onRunIt && onRunIt(2)}
          className="rounded-lg bg-[#223326] hover:bg-[#2b4231] border border-emerald-600/70 text-emerald-300 text-xs font-bold px-3 py-2 cursor-pointer shadow-md transition-colors"
        >
          Run It 2x
        </button>
        <button
          type="button"
          onClick={() => onRunIt && onRunIt(3)}
          className="rounded-lg bg-[#2e233d] hover:bg-[#3d2f52] border border-purple-600/70 text-purple-300 text-xs font-bold px-3 py-2 cursor-pointer shadow-md transition-colors"
        >
          Run It 3x
        </button>
      </div>
    );
  };

  const renderBoardKeyboard = () => {
    const targetName = activeTarget === 'A' ? 'Board 1' : activeTarget === 'B' ? 'Board 2' : activeTarget === 'C' ? 'Board 3' : 'Run It Board';
    const pending = pendingCardKeys();
    return (
      <div className="mt-3 rounded-lg bg-[#11151c] border border-slate-800 p-2.5 space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-300 font-bold">
            Tap a card to add to <span className="text-amber-300 font-extrabold">{targetName}</span> <span className="text-slate-500 font-normal">(one tap per card)</span>
          </span>
          <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
            <button
              type="button"
              onClick={() => setScanOpen(true)}
              className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded font-bold cursor-pointer border text-amber-300 bg-amber-950/50 border-amber-500/50 hover:bg-amber-900/50"
              title="Take or upload a photo of the board (and any visible hole cards)"
            >
              <Camera size={11} />
              Scan Board
            </button>
            <button
              type="button"
              onClick={() => setVoiceCardsOn((v) => !v)}
              className={`text-[10px] px-2 py-0.5 rounded font-bold cursor-pointer border ${voiceCardsOn ? 'text-white bg-rose-700 border-rose-500' : 'text-slate-300 bg-[#1c2129] border-slate-700 hover:border-slate-500'}`}
              title="Say cards as they land, e.g. 'ace of spades, king diamonds'. Say 'board two' to switch boards."
            >
              🎤 Cards {voiceCardsOn ? 'ON' : 'OFF'}
            </button>
          <button
            type="button"
            onClick={() => {
              if (activeTarget === 'A') setTextA('');
              else if (activeTarget === 'B') setTextB('');
              else if (activeTarget === 'C') setTextC('');
              else if (activeTarget === 'multi') setMultiText('');
            }}
            className="text-[10px] text-rose-400 hover:text-rose-300 bg-rose-950/60 border border-rose-800/80 px-2 py-0.5 rounded font-bold cursor-pointer"
          >
            Clear {targetName}
          </button>
          </div>
        </div>
        {(voiceCardsOn || voiceCardMsg) && (
          <div className="text-[11px] leading-tight">
            {voiceCardMsg && <span className="text-sky-300">{voiceCardMsg}</span>}
            {voiceCardsOn && voiceCardInterim && <span className="text-slate-500"> …{voiceCardInterim}</span>}
          </div>
        )}
        {Object.entries(SUIT_INFO).map(([suitKey, info]) => (
          <div
            key={suitKey}
            className="grid gap-1 items-center"
            style={{ gridTemplateColumns: `1.25rem repeat(${RANKS.length}, minmax(0, 1fr))` }}
          >
            <span className={`text-sm font-extrabold text-center leading-none ${info.color}`}>{info.symbol}</span>
            {RANKS.map((r) => {
              const cardKey = r + suitKey;
              const isUsed = usedCardsSet.has(cardKey) || pending.has(cardKey);
              return (
                <button
                  key={r}
                  type="button"
                  disabled={isUsed}
                  onClick={() => handlePickBoardCard(r, suitKey)}
                  className={`py-1.5 rounded-md font-black text-xs transition-all cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed border ${info.bg} ${info.color} hover:brightness-150 active:scale-95`}
                >
                  {r === 'T' ? '10' : r}
                </button>
              );
            })}
          </div>
        ))}
        <div className="text-[10px] text-slate-500">Greyed out = already on a board, in a player's hand, or already entered above.</div>
      </div>
    );
  };

  const showHiddenFill = hiddenCount > 0;
  const showMultiRunDeal = !showHiddenFill && isMultiRun && activeMultiBoard;
  const showAllInStreet = !showHiddenFill && !showMultiRunDeal && isAllInShowdown && complete && next;
  const showNormalStreet = !showHiddenFill && !showMultiRunDeal && !isAllInShowdown && complete && next;
  const isRedRiverRedCard = hand.variant === 'red_river' && (isRiver || cardsALen >= 5) && (() => {
    const realCards = (hand.communityCards || []).filter((c) => c && !c.hidden);
    const last = realCards[realCards.length - 1];
    return Boolean(last && (last.suit === 'd' || last.suit === 'h' || last.suit === '♦' || last.suit === '♥'));
  })();
  // How many cards the active entry still wants in the current branch —
  // used to cap voice dictation and to auto-advance between boards.
  const goalForTarget = (t) => {
    if (showMultiRunDeal) return activeCardsNeeded;
    if (showHiddenFill) return t === 'A' ? hiddenA : t === 'B' ? hiddenB : hiddenC;
    if (showAllInStreet) return t === 'A' ? remA : t === 'B' ? remB : remC;
    return expectedCardsCount;
  };
  const pendingCount = (t) => (t.match(/[2-9TJQKA][shdc]/gi) || []).length;

  // Process one spoken utterance: optional "board two" switch, then cards.
  const processSpokenUtterance = (raw) => {
    let txt = String(raw || '');
    const bm = txt.toLowerCase().match(/board\s+(one|two|three|1|2|3)/);
    if (bm && !showMultiRunDeal) {
      const n = { one: 'A', 1: 'A', two: 'B', 2: 'B', three: 'C', 3: 'C' }[bm[1]];
      if ((n === 'A') || (n === 'B' && (dbl || isTriple)) || (n === 'C' && isTriple)) {
        setActiveTarget(n);
        activeTargetRef.current = n;
      }
      txt = txt.replace(bm[0], ' ');
    }
    const { cards } = parseSpokenCards(txt, { allowSuitRun: supportsSuitedRuns(hand?.variant || hand?.baseVariant) });
    if (!cards.length) {
      setVoiceCardMsg("No card caught — say e.g. 'ace of spades, king diamonds'");
      return;
    }
    const t = activeTargetRef.current;
    const curText = t === 'A' ? textA : t === 'B' ? textB : t === 'C' ? textC : multiText;
    const room = Math.max(0, goalForTarget(t) - pendingCount(curText));
    const [fresh, skipped] = appendSpokenCards(cards);
    const add = fresh.slice(0, room);
    const excess = fresh.slice(room);
    const setter = t === 'A' ? setTextA : t === 'B' ? setTextB : t === 'C' ? setTextC : setMultiText;
    if (add.length) setter((prev) => (prev ? prev.trim() + ' ' + add.join(' ') : add.join(' ')));
    const boardName = t === 'A' ? 'Board 1' : t === 'B' ? 'Board 2' : t === 'C' ? 'Board 3' : activeMultiBoardName;
    const allSkipped = [...skipped, ...excess];
    setVoiceCardMsg(
      (add.length ? `Added ${add.join(' ')} to ${boardName}` : 'No new cards added')
      + (allSkipped.length ? ` — skipped: ${allSkipped.join(' ')} (used, in hand, or not needed)` : '')
    );
  };

  useEffect(() => {
    activeTargetRef.current = activeTarget;
    appendSpokenRef.current = processSpokenUtterance;
  });

  // Voice card dictation: stays on until toggled off, like action voice.
  useEffect(() => {
    cardVoiceOnRef.current = voiceCardsOn;
    if (!voiceCardsOn) {
      try { cardRecRef.current?.stop(); } catch { /* already stopped */ }
      cardRecRef.current = null;
      setVoiceCardInterim('');
      return;
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      setVoiceCardMsg('Voice cards not supported in this browser (try Chrome)');
      setVoiceCardsOn(false);
      return;
    }
    const rec = new SR();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = 'en-US';
    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i += 1) {
        const res = e.results[i];
        const txt = res[0]?.transcript || '';
        if (res.isFinal) {
          if (txt.trim()) appendSpokenRef.current?.(txt.trim());
        } else interim += txt;
      }
      setVoiceCardInterim(interim.trim());
    };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        setVoiceCardMsg('Microphone permission denied');
        setVoiceCardsOn(false);
      }
    };
    rec.onend = () => {
      if (cardVoiceOnRef.current) {
        try { rec.start(); } catch { /* restart race: onend fires again */ }
      }
    };
    cardRecRef.current = rec;
    try { rec.start(); } catch { /* already started */ }
    setVoiceCardMsg('Voice cards on — say cards as they land ("ace of spades, king diamonds"); tap 🎤 to turn off');
    return () => {
      try { rec.stop(); } catch { /* noop */ }
      if (cardRecRef.current === rec) cardRecRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceCardsOn]);

  useEffect(() => () => {
    try { cardRecRef.current?.stop(); } catch { /* noop */ }
  }, []);

  const showRedRiverStatus = !showHiddenFill && !showMultiRunDeal && !showAllInStreet && !showNormalStreet && isRedRiverRedCard;
  const showLiveBoardEntry = !showHiddenFill && !showMultiRunDeal && !showAllInStreet && !showNormalStreet && !showRedRiverStatus && Boolean(onSetBoardCards);
  const liveMaxCards = (() => {
    if (hand.phase === 'ended' || hand.phase === 'awarded' || frozen) return targetBoardLen;
    const s = hand.street || 'preflop';
    if (s === 'preflop') return 0;
    if (s === 'flop') return 3;
    if (s === 'turn') return is321 ? 5 : 4;
    if (s === 'river') return isOcean ? 5 : isRedRiver ? Math.max(5, cardsALen) : targetBoardLen;
    return targetBoardLen;
  })();
  const nextStreetTargetLen =
    next === 'flop'
      ? 3
      : next === 'turn'
      ? (is321 ? 5 : 4)
      : next === 'ocean'
      ? 6
      : (is321 ? 6 : 5);
  const nextStreetAlreadyEntered = Boolean(
    showNormalStreet &&
    cardsALen >= nextStreetTargetLen &&
    (!dbl || cardsBLen >= nextStreetTargetLen) &&
    (!isTriple || cardsCLen >= nextStreetTargetLen)
  );

  useEffect(() => {
    if (!showLiveBoardEntry || liveMaxCards <= 0) return;
    const arrA = (hand.communityCards || []).slice(0, liveMaxCards);
    const firstEmpty = arrA.findIndex((c) => !c || c.hidden);
    const nextIdx = firstEmpty >= 0 ? firstEmpty : Math.min(arrA.length, liveMaxCards - 1);
    setLiveSlot((prev) => ({
      boardIdx: prev.boardIdx <= (isTriple ? 3 : dbl ? 2 : 1) ? prev.boardIdx : 1,
      slotIdx: Math.max(0, Math.min(nextIdx, liveMaxCards - 1)),
    }));
  }, [hand?.handNumber, hand?.street, showLiveBoardEntry, liveMaxCards]);

  const clearLiveBoardSlot = (bi, si) => {
    if (!onSetBoardCards || si >= liveMaxCards) return;
    const curArr = [...((bi === 1 ? hand.communityCards : bi === 2 ? hand.boardB : hand.boardC) || [])];
    curArr[si] = { hidden: true };
    const streetMin =
      hand.street === 'preflop'
        ? 0
        : hand.street === 'flop'
        ? 3
        : hand.street === 'turn'
        ? (is321 ? 5 : 4)
        : liveMaxCards;
    while (curArr.length > 0 && curArr[curArr.length - 1]?.hidden && curArr.length > streetMin) {
      curArr.pop();
    }
    onSetBoardCards(bi, curArr);
    setLiveSlot({ boardIdx: bi, slotIdx: Math.min(si, Math.max(0, liveMaxCards - 1)) });
  };

  const applyLiveBoardText = () => {
    if (!onSetBoardCards) return;
    setError('');
    if (liveMaxCards <= 0) return setError('Board card entry is disabled during preflop.');
    const allowed = variantRanks(hand.variant);
    const parsed = parseCards(liveText, allowed);
    if (parsed.error) return setError(parsed.error);
    if (!parsed.cards.length) return setError('Enter board cards (e.g. As Kd 7c).');
    if (parsed.cards.length > liveMaxCards) {
      return setError(`On the ${(hand.street || 'current').toUpperCase()}, enter up to ${liveMaxCards} board card(s).`);
    }
    const bi = liveSlot.boardIdx;
    const seen = new Set();
    for (const c of parsed.cards) {
      const k = c.rank + c.suit;
      if (heldKeys.has(k)) return setError(`${c.rank}${c.suit} is in a player's hand`);
      if (seen.has(k)) return setError(`${c.rank}${c.suit} entered twice`);
      seen.add(k);
    }
    const otherBoards = [1, ...(dbl ? [2] : []), ...(isTriple ? [3] : [])].filter((id) => id !== bi);
    for (const oid of otherBoards) {
      const oArr = (oid === 1 ? hand.communityCards : oid === 2 ? hand.boardB : hand.boardC) || [];
      for (const c of parsed.cards) {
        if (oArr.some((oc) => oc && !oc.hidden && oc.rank === c.rank && oc.suit === c.suit)) {
          return setError(`${c.rank}${c.suit} is already on Board ${oid}`);
        }
      }
    }
    onSetBoardCards(bi, parsed.cards);
    setLiveText('');
    setLiveSlot({ boardIdx: bi, slotIdx: Math.min(parsed.cards.length, Math.max(0, liveMaxCards - 1)) });
  };

  // Instant entry: the moment an entry reaches the count the current street
  // needs, deal it — no confirm tap while cards are coming off the deck.
  //  - Normal street / hidden fill: auto-deal at the exact street count.
  //  - Run-it board: auto-deal at the next street boundary (flop/turn/river)
  //    or when the whole remaining board is entered.
  //  - All-in showdown: auto-deal when a board reaches all remaining cards
  //    (multi-street entry stays one submit per board otherwise).
  // Also auto-advances the keypad target to the next incomplete board.
  useEffect(() => {
    const allowed = variantRanks(hand.variant);
    const countOf = (t) => {
      if (!t || !t.trim()) return 0;
      const parsed = parseCards(t, allowed);
      return parsed.error ? -1 : parsed.cards.length;
    };
    const cA = countOf(textA);
    const cB = countOf(textB);
    const cC = countOf(textC);

    // Auto-advance keypad target between boards.
    if (showMultiRunDeal) {
      if (activeTarget !== 'multi') setActiveTarget('multi');
    } else if (activeTarget === 'A' && cA >= goalForTarget('A') && cA > 0) {
      if (dbl && cB < goalForTarget('B')) setActiveTarget('B');
      else if (!dbl && isTriple && cC < goalForTarget('C')) setActiveTarget('C');
    } else if (activeTarget === 'B' && cB >= goalForTarget('B') && cB > 0) {
      if (isTriple && cC < goalForTarget('C')) setActiveTarget('C');
    }

    if (showMultiRunDeal && activeMultiBoard && multiText.trim()) {
      const parsed = parseCards(multiText, allowed);
      if (!parsed.error) {
        const dealt = targetBoardLen - activeCardsNeeded;
        let boundary = dealt < 3 ? 3 : is321 ? (dealt === 3 ? 5 : 6) : dealt + 1;
        boundary = Math.min(boundary, targetBoardLen);
        if (parsed.cards.length === activeCardsNeeded || parsed.cards.length === boundary - dealt) {
          const err = checkDuplicates(parsed.cards, activeMultiBoardName);
          if (!err) {
            dealActiveMultiBoard(); // clears multiText on success, keeps it on error
          }
        }
      }
      return;
    }

    if (showHiddenFill) {
      if (isCommonHidden) {
        if (cA === hiddenA) fillHidden();
      } else if (cA === hiddenA && (!dbl || cB === hiddenB) && (!isTriple || cC === hiddenC)) {
        fillHidden();
      }
      return;
    }

    if (showNormalStreet) {
      if (cA === expectedCardsCount && (!dbl || cB === expectedCardsCount) && (!isTriple || cC === expectedCardsCount)) {
        handleDealNormalStreet();
      }
      return;
    }

    if (!showAllInStreet || !onDealBoard) return;
    const specs = [
      { idx: 1, text: textA, rem: remA, label: 'Board 1', clear: setTextA },
      ...(dbl ? [{ idx: 2, text: textB, rem: remB, label: 'Board 2', clear: setTextB }] : []),
      ...(isTriple ? [{ idx: 3, text: textC, rem: remC, label: 'Board 3', clear: setTextC }] : []),
    ];
    for (const spec of specs) {
      if (!spec.text.trim() || spec.rem <= 0) continue;
      const parsed = parseCards(spec.text, allowed);
      if (parsed.error || parsed.cards.length !== spec.rem) continue;
      const err = checkDuplicates(parsed.cards, spec.label);
      if (err) { setError(err); continue; }
      const res = onDealBoard(spec.idx, parsed.cards);
      if (res && res.error) setError(res.error);
      else { spec.clear(''); setError(''); }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [textA, textB, textC, multiText, showAllInStreet, showMultiRunDeal, showNormalStreet, showHiddenFill, activeMultiBoard, activeTarget, cardsALen, cardsBLen, cardsCLen, dbl, isTriple, isCommonHidden]);

  if (!showHiddenFill && !showMultiRunDeal && !showAllInStreet && !showNormalStreet && !showRedRiverStatus && !showLiveBoardEntry) {
    return null;
  }

  return (
    <div className={embedded ? '' : 'rounded-xl border border-[#2a2f37] bg-[#1e2227] p-4'}>
      {/* 1. Hidden Cards (can be entered mid-hand OR at showdown) */}
      {showHiddenFill ? (
        <>
          <div className="text-xs text-slate-400 mb-2">
            {isCommonHidden
              ? `Enter the ${hand.street === 'flop' ? 'flop' : 'flop & turn'} (appears on all boards) (rank-suit, e.g. Td 8s 2c). Use T for ten.`
              : `Enter ${hiddenLabelA} already on board 1 (${cardsALen} card${cardsALen > 1 ? 's' : ''} on board)${dbl ? ', board 2' : ''}${isTriple ? ', and board 3' : ''} (rank-suit, e.g. Td 8s 2c). Use T for ten.`}
          </div>
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTarget('A')}
                className={`w-20 shrink-0 text-xs text-left font-bold rounded px-1.5 py-1 ${activeTarget === 'A' ? 'text-amber-300 bg-amber-950/60 border border-amber-600/60' : 'text-slate-400'}`}
              >
                {isCommonHidden ? 'Common' : 'Board 1'}
              </button>
              <input
                value={textA}
                onFocus={() => setActiveTarget('A')}
                onChange={(e) => setTextA(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && fillHidden()}
                placeholder={
                  is321
                    ? (cardsALen === 5 ? '1 card for River' : cardsALen === 3 ? '2 cards for Turn' : `${hiddenA} cards`)
                    : isRedRiver
                    ? (cardsALen >= 5 ? `1 card for River ${cardsALen - 3}` : `${hiddenA} cards`)
                    : cardsALen >= 4
                    ? '1 card for River'
                    : `${hiddenA} cards${isCommonHidden ? ' (shared on all boards)' : ''}`
                }
                className="flex-1 rounded-lg bg-[#15181d] border border-[#2a2f37] focus:border-amber-500 px-3 py-2 text-white text-sm"
              />
            </div>
            {!isCommonHidden && dbl && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTarget('B')}
                  className={`w-20 shrink-0 text-xs text-left font-bold rounded px-1.5 py-1 ${activeTarget === 'B' ? 'text-amber-300 bg-amber-950/60 border border-amber-600/60' : 'text-slate-400'}`}
                >
                  Board 2
                </button>
                <input
                  value={textB}
                  onFocus={() => setActiveTarget('B')}
                  onChange={(e) => setTextB(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && fillHidden()}
                  placeholder={`${hiddenB} cards`}
                  className="flex-1 rounded-lg bg-[#15181d] border border-[#2a2f37] focus:border-amber-500 px-3 py-2 text-white text-sm"
                />
              </div>
            )}
            {!isCommonHidden && isTriple && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTarget('C')}
                  className={`w-20 shrink-0 text-xs text-left font-bold rounded px-1.5 py-1 ${activeTarget === 'C' ? 'text-amber-300 bg-amber-950/60 border border-amber-600/60' : 'text-slate-400'}`}
                >
                  Board 3
                </button>
                <input
                  value={textC}
                  onFocus={() => setActiveTarget('C')}
                  onChange={(e) => setTextC(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && fillHidden()}
                  placeholder={`${hiddenC} cards`}
                  className="flex-1 rounded-lg bg-[#15181d] border border-[#2a2f37] focus:border-amber-500 px-3 py-2 text-white text-sm"
                />
              </div>
            )}
          </div>
          {renderBoardKeyboard()}
          <div className="flex flex-wrap items-center gap-2 mt-2">
            <button onClick={fillHidden} className="rounded-lg bg-[#4a5a4a] hover:bg-[#5a6a5a] text-white text-sm px-4 py-2 cursor-pointer font-semibold">
              Confirm board
            </button>
            {renderRunItButtons()}
          </div>
        </>
      ) : isMultiRun && activeMultiBoard ? (
        /* 2. Board-by-Board Deal Flow when Running It Multiple Times */
        <>
          <div className="text-xs text-slate-300 mb-2 flex items-center justify-between">
            <div>
              <span className="font-bold text-amber-400 uppercase tracking-wide">
                Run It {hand.runTimes}x
              </span>
              <span className="text-slate-400 ml-1.5">
                – Deal <span className="text-white font-bold">{activeMultiBoardName}</span> first to completion ({activeCardsNeeded} card{activeCardsNeeded > 1 ? 's' : ''} remaining) — a full board deals itself
              </span>
            </div>
            <span className="text-[11px] text-slate-400">
              {activeMultiBoard === 1 ? `Board 1 of ${hand.runTimes}` : `Board ${activeMultiBoard} of ${hand.runTimes}`}
            </span>
          </div>
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="w-20 shrink-0 text-xs font-bold text-amber-300">
                {activeMultiBoardName}
              </span>
              <input
                value={multiText}
                onFocus={() => setActiveTarget('multi')}
                onChange={(e) => setMultiText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && dealActiveMultiBoard()}
                placeholder={
                  activeCardsNeeded === targetBoardLen
                    ? `${targetBoardLen} cards for full board (or 3 for flop)`
                    : activeCardsNeeded === 2
                    ? (isOcean ? '2 cards for river & ocean (or 1 for river)' : '2 cards for turn & river (or 1 for turn)')
                    : (isOcean ? '1 card for ocean (e.g. As)' : '1 card for river (e.g. As)')
                }
                className="flex-1 rounded-lg bg-[#15181d] border border-amber-600/50 focus:border-amber-400 px-3 py-2 text-white text-sm"
              />
            </div>
          </div>
          {renderBoardKeyboard()}
          <div className="flex items-center gap-2 mt-2">
            <button
              onClick={dealActiveMultiBoard}
              className="rounded-lg bg-amber-700 hover:bg-amber-600 text-white text-sm px-4 py-2 cursor-pointer font-semibold shadow-md transition-colors"
            >
              Deal {activeMultiBoardName}
            </button>
          </div>
        </>
      ) : isAllInShowdown && complete && next ? (
        /* 3. Regular All-In Showdown (multiple streets at once) */
        <>
          <div className="text-xs text-slate-400 mb-2">
            All-in – enter up to {remA} card(s) for board 1{dbl ? ', board 2' : ''}{isTriple ? ', and board 3' : ''} (flop, turn &amp; river in one go — a full board deals itself; or deal a street at a time with the button). Rank-suit, e.g. As Kd 2c 7h 3d. Use T for ten.
          </div>
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTarget('A')}
                className={`w-16 shrink-0 text-xs text-left font-bold rounded px-1.5 py-1 ${activeTarget === 'A' ? 'text-amber-300 bg-amber-950/60 border border-amber-600/60' : 'text-slate-400'}`}
              >
                Board 1
              </button>
              <input
                value={textA}
                onFocus={() => setActiveTarget('A')}
                onChange={(e) => setTextA(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && dealAllInRunout()}
                placeholder={`${remA} card(s) max`}
                className="flex-1 rounded-lg bg-[#15181d] border border-[#2a2f37] focus:border-amber-500 px-3 py-2 text-white text-sm"
              />
            </div>
            {dbl && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTarget('B')}
                  className={`w-16 shrink-0 text-xs text-left font-bold rounded px-1.5 py-1 ${activeTarget === 'B' ? 'text-amber-300 bg-amber-950/60 border border-amber-600/60' : 'text-slate-400'}`}
                >
                  Board 2
                </button>
                <input
                  value={textB}
                  onFocus={() => setActiveTarget('B')}
                  onChange={(e) => setTextB(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && dealAllInRunout()}
                  placeholder={`${remB} card(s) max`}
                  className="flex-1 rounded-lg bg-[#15181d] border border-[#2a2f37] focus:border-amber-500 px-3 py-2 text-white text-sm"
                />
              </div>
            )}
            {isTriple && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTarget('C')}
                  className={`w-16 shrink-0 text-xs text-left font-bold rounded px-1.5 py-1 ${activeTarget === 'C' ? 'text-amber-300 bg-amber-950/60 border border-amber-600/60' : 'text-slate-400'}`}
                >
                  Board 3
                </button>
                <input
                  value={textC}
                  onFocus={() => setActiveTarget('C')}
                  onChange={(e) => setTextC(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && dealAllInRunout()}
                  placeholder={`${remC} card(s) max`}
                  className="flex-1 rounded-lg bg-[#15181d] border border-[#2a2f37] focus:border-amber-500 px-3 py-2 text-white text-sm"
                />
              </div>
            )}
          </div>
          {renderBoardKeyboard()}
          <div className="flex flex-wrap items-center gap-2 mt-2">
            <button onClick={dealAllInRunout} className="rounded-lg bg-[#4a5a4a] hover:bg-[#5a6a5a] text-white text-sm px-4 py-2 cursor-pointer font-semibold">
              {remA > expectedCardsCount ? 'Deal Runout' : `Deal ${streetUpper}`}
            </button>
            {renderRunItButtons()}
          </div>
        </>
      ) : !isAllInShowdown && complete && next ? (
        /* 4. Normal street deal (optional cards or hidden) */
        <>
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="text-xs text-slate-400">
              Deal the {streetUpper}{boardsLabel} – enter cards (optional) or deal hidden. Use T for ten.
            </div>
            {renderRunItButtons()}
          </div>
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTarget('A')}
                className={`w-16 shrink-0 text-xs text-left font-bold rounded px-1.5 py-1 ${activeTarget === 'A' ? 'text-amber-300 bg-amber-950/60 border border-amber-600/60' : 'text-slate-400'}`}
              >
                Board 1
              </button>
              <input
                value={textA}
                onFocus={() => setActiveTarget('A')}
                onChange={(e) => setTextA(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleDealNormalStreet()}
                placeholder={`${countHint} (or deal hidden)`}
                className="flex-1 rounded-lg bg-[#15181d] border border-[#2a2f37] focus:border-amber-500 px-3 py-2 text-white text-sm"
              />
            </div>
            {dbl && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTarget('B')}
                  className={`w-16 shrink-0 text-xs text-left font-bold rounded px-1.5 py-1 ${activeTarget === 'B' ? 'text-amber-300 bg-amber-950/60 border border-amber-600/60' : 'text-slate-400'}`}
                >
                  Board 2
                </button>
                <input
                  value={textB}
                  onFocus={() => setActiveTarget('B')}
                  onChange={(e) => setTextB(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleDealNormalStreet()}
                  placeholder={`${countHint} (or deal hidden)`}
                  className="flex-1 rounded-lg bg-[#15181d] border border-[#2a2f37] focus:border-amber-500 px-3 py-2 text-white text-sm"
                />
              </div>
            )}
            {isTriple && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTarget('C')}
                  className={`w-16 shrink-0 text-xs text-left font-bold rounded px-1.5 py-1 ${activeTarget === 'C' ? 'text-amber-300 bg-amber-950/60 border border-amber-600/60' : 'text-slate-400'}`}
                >
                  Board 3
                </button>
                <input
                  value={textC}
                  onFocus={() => setActiveTarget('C')}
                  onChange={(e) => setTextC(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleDealNormalStreet()}
                  placeholder={`${countHint} (or deal hidden)`}
                  className="flex-1 rounded-lg bg-[#15181d] border border-[#2a2f37] focus:border-amber-500 px-3 py-2 text-white text-sm"
                />
              </div>
            )}
          </div>
          {renderBoardKeyboard()}
          {nextStreetAlreadyEntered ? (
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <button
                type="button"
                onClick={dealHidden}
                className="rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm px-4 py-2 cursor-pointer font-semibold shadow transition-colors"
              >
                Move to {streetUpper} (board entered)
              </button>
              {renderRunItButtons()}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <button
                onClick={handleDealNormalStreet}
                className="rounded-lg bg-[#4a5a4a] hover:bg-[#5a6a5a] text-white text-sm px-4 py-2 cursor-pointer font-semibold shadow transition-colors"
              >
                Deal {streetUpper}
              </button>
              <button
                onClick={dealHidden}
                className="rounded-lg bg-[#242930] hover:bg-[#303742] text-slate-300 hover:text-white border border-slate-700 text-sm px-4 py-2 cursor-pointer font-medium transition-colors"
              >
                Deal {streetUpper} (Hidden)
              </button>
              {renderRunItButtons()}
            </div>
          )}
        </>
      ) : showRedRiverStatus ? (
        <div className="flex items-center justify-between gap-3">
          <div className="text-xs text-slate-400">
            {(() => {
              const realCards = (hand.communityCards || []).filter((c) => c && !c.hidden);
              const last = realCards[realCards.length - 1];
              return `Red River card is RED (${last.rank}${last.suit === 'd' ? '♦' : '♥'}) — action continues, deal next river card.`;
            })()}
          </div>
          <button
            onClick={dealHidden}
            className="rounded-lg bg-rose-700 hover:bg-rose-600 text-white text-sm px-4 py-2 cursor-pointer font-semibold shadow transition-colors"
          >
            Deal Next River
          </button>
        </div>
      ) : showLiveBoardEntry ? (
        liveMaxCards <= 0 ? (
          <div className="text-xs text-slate-400 py-1">
            Board card entry is disabled during preflop — complete preflop action to deal the flop.
          </div>
        ) : (
        /* 5. Live Board Entry while betting is open (capped at current street) */
        <div className="space-y-2.5">
          <div className="text-[11px] text-slate-400 flex items-center justify-between gap-2 flex-wrap">
            <span>Tap a slot then pick cards below (up to {liveMaxCards} on {hand.street})</span>
            <span className="text-[10px] text-amber-300 font-semibold">
              Active: Board {liveSlot.boardIdx} · Card {Math.min(liveSlot.slotIdx + 1, liveMaxCards)}
            </span>
          </div>

          {[1, ...(dbl ? [2] : []), ...(isTriple ? [3] : [])].map((bi) => {
            const arr = (bi === 1 ? hand.communityCards : bi === 2 ? hand.boardB : hand.boardC) || [];
            const slotLabels = isOcean
              ? ['F1', 'F2', 'F3', 'T', 'R', 'O']
              : is321
              ? ['F1', 'F2', 'F3', 'T1', 'T2', 'R']
              : ['F1', 'F2', 'F3', 'T', 'R'];
            return (
              <div key={bi} className="flex items-center gap-2 flex-wrap">
                {(dbl || isTriple) && (
                  <button
                    type="button"
                    onClick={() => setLiveSlot({ boardIdx: bi, slotIdx: 0 })}
                    className={`text-[11px] font-bold px-1.5 py-1 rounded border cursor-pointer shrink-0 ${
                      liveSlot.boardIdx === bi
                        ? 'text-amber-300 bg-amber-950/60 border-amber-500/60'
                        : 'text-slate-400 bg-[#15181d] border-slate-700'
                    }`}
                  >
                    B{bi}
                  </button>
                )}
                <div className="flex items-center gap-1.5 flex-wrap">
                  {Array.from({ length: targetBoardLen }, (_, si) => {
                    const locked = si >= liveMaxCards;
                    const c = arr[si];
                    const real = c && !c.hidden ? c : null;
                    const isSelected = !locked && liveSlot.boardIdx === bi && liveSlot.slotIdx === si;
                    const colorCls = real
                      ? real.suit === 'h'
                        ? 'text-rose-600'
                        : real.suit === 'd'
                        ? 'text-blue-600'
                        : real.suit === 'c'
                        ? 'text-emerald-600'
                        : 'text-slate-900'
                      : 'text-slate-500';
                    return (
                      <button
                        key={si}
                        type="button"
                        disabled={locked}
                        onClick={() => { if (!locked) setLiveSlot({ boardIdx: bi, slotIdx: si }); }}
                        className={`w-9 h-11 rounded-lg flex flex-col items-center justify-center border transition-all relative ${
                          locked
                            ? 'bg-[#0b0d11] border-dashed border-slate-800/70 opacity-35 cursor-not-allowed'
                            : isSelected
                            ? 'border-amber-400 bg-amber-950/60 ring-2 ring-amber-400/70 cursor-pointer'
                            : real
                            ? 'bg-slate-100 border-white shadow-sm cursor-pointer'
                            : 'bg-[#0f1218] border-dashed border-slate-700 hover:border-slate-500 cursor-pointer'
                        }`}
                        title={locked ? 'Available on a later street' : undefined}
                      >
                        {real ? (
                          <>
                            <span className={`text-xs font-black leading-none ${colorCls}`}>
                              {real.rank === 'T' ? '10' : real.rank}
                            </span>
                            <span className={`text-xs font-bold leading-none ${colorCls}`}>
                              {SUIT_SYMBOL[real.suit]}
                            </span>
                            {!locked && (
                              <span
                                role="button"
                                tabIndex={0}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  clearLiveBoardSlot(bi, si);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.stopPropagation();
                                    e.preventDefault();
                                    clearLiveBoardSlot(bi, si);
                                  }
                                }}
                                className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-rose-600 text-white text-[9px] flex items-center justify-center font-black hover:bg-rose-500 cursor-pointer"
                                title="Clear card"
                              >
                                ×
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-[10px] font-semibold text-slate-500">{slotLabels[si] || si + 1}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div className="flex items-center gap-2">
            <input
              value={liveText}
              onChange={(e) => setLiveText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && applyLiveBoardText()}
              placeholder={`Or type up to ${liveMaxCards} card(s) (e.g. As Kd 7c)`}
              className="flex-1 rounded-lg bg-[#15181d] border border-[#2a2f37] focus:border-amber-500 px-2.5 py-1.5 text-white text-xs font-mono focus:outline-none"
            />
            <button
              type="button"
              onClick={applyLiveBoardText}
              className="rounded-lg bg-[#4a5a4a] hover:bg-[#5a6a5a] text-white text-xs font-semibold px-3 py-1.5 cursor-pointer shrink-0"
            >
              Set
            </button>
          </div>

          {renderBoardKeyboard()}
        </div>
        )
      ) : null}
      {error && <div className="text-xs text-rose-400 mt-2">{error}</div>}
      <ScanBoardModal
        open={scanOpen}
        onClose={() => setScanOpen(false)}
        hand={hand}
        nonFolded={(hand?.players || []).filter((p) => p.status !== 'folded')}
        defaultBoardIndex={activeTarget === 'B' ? 2 : activeTarget === 'C' ? 3 : 1}
        onApplyBoard={
          onSetBoardCards
            ? (boardIdx, cards) => {
                setError('');
                onSetBoardCards(boardIdx, cards);
              }
            : (boardIdx, cards) => {
                if (onDealBoard) onDealBoard(boardIdx, cards);
                else if (onDeal) onDeal(cards);
              }
        }
        onApplyHoleCards={onHoleChange}
      />
    </div>
  );
}
