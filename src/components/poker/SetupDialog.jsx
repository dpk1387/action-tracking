import React, { useState, useEffect, useMemo } from 'react';
import { X, Plus, Minus, FolderOpen, Clock, Trash2, Sparkles, ChevronDown, ChevronRight } from 'lucide-react';
import BlindScheduleEditor from '@/components/poker/BlindScheduleEditor';
import ChipDenominationPicker from '@/components/poker/ChipDenominationPicker';
import HelpHover from '@/components/HelpHover';
import SavedStructuresDialog from '@/components/poker/SavedStructuresDialog';
import { listProfiles, findProfile, upsertProfile } from '@/lib/playerProfilesStore';
import { defaultScheduleFor, defaultDenomsFor, generateBlindSchedule, bombPotScheduleFor, applyAnteTypeToSchedule } from '@/lib/tournamentStructures';
import { suggestAnte, parseAmount, formatKM, isBombPotVariant, isIndianPokerVariant, normalizeIndianPokerConfig, isAllInOrFoldVariant, aofDefaultStackBB } from '@/lib/poker';
import { ROUNDING_OPTIONS, isRoundingOptionDisabled, getDefaultStackRounding } from '@/lib/goMode';

const CASH_DEFAULT = { smallBlind: 1, bigBlind: 2, anteType: 'none', anteAmount: 0 };

// Variants with full GO Mode support (dealing, board size, pot-limit rules).
export const GO_MODE_VARIANTS = [
  { id: 'nlh', label: 'NLH' },
  { id: 'plo', label: 'PLO4' },
  { id: 'plo5', label: 'PLO5' },
  { id: 'plo6', label: 'PLO6' },
  { id: 'plo8', label: 'PLO8 (Hi/Lo)' },
  { id: 'short_deck', label: 'Short Deck (6+)' },
  { id: 'pineapple', label: 'Pineapple' },
  { id: 'crazy_pineapple', label: 'Crazy Pineapple' },
  { id: 'lazy_pineapple', label: 'Lazy Pineapple' },
  { id: 'super_holdem', label: "Super Hold'em" },
];

function ToggleRow({ label, checked, onChange, disabled }) {
  return (
    <button
      type="button"
      onClick={() => !disabled && onChange(!checked)}
      disabled={disabled}
      className="flex items-center justify-between w-full text-left py-1 disabled:opacity-40 cursor-pointer"
    >
      <span className="text-sm text-slate-300">{label}</span>
      <span className={`w-9 h-5 rounded-full p-0.5 transition-colors ${checked ? 'bg-[#4a5a4a]' : 'bg-[#2a2f37]'}`}>
        <span className={`block w-4 h-4 rounded-full bg-white transition-transform ${checked ? 'translate-x-4' : ''}`} />
      </span>
    </button>
  );
}

function CollapsibleSection({ title, subtitle, isOpen, onToggle, children, rightBadge }) {
  return (
    <div className="rounded-xl border border-[#2a2f37] bg-[#16191f] mb-3 overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-[#1b1f27] transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {isOpen ? (
            <ChevronDown size={17} className="text-emerald-400 shrink-0" />
          ) : (
            <ChevronRight size={17} className="text-slate-400 shrink-0" />
          )}
          <span className="text-sm font-semibold text-white">{title}</span>
          {subtitle && (
            <span className="text-xs text-slate-400 truncate hidden sm:inline">{subtitle}</span>
          )}
        </div>
        {rightBadge && <div className="shrink-0 ml-2">{rightBadge}</div>}
      </button>
      {isOpen && (
        <div className="px-4 pb-4 pt-3 border-t border-[#2a2f37]/70 space-y-4">
          {children}
        </div>
      )}
    </div>
  );
}

export default function SetupDialog({ initial, onSave, onClose }) {
  const [sessionName, setSessionName] = useState(initial?.sessionName || '');
  // All-In or Fold is a cash game only.
  const [mode, setMode] = useState(() => (isAllInOrFoldVariant(initial?.variant) ? 'cash' : (initial?.mode || 'tournament')));
  const [variant, setVariant] = useState(!initial?.variant || initial.variant === 'holdem' ? 'nlh' : initial.variant);
  const [currency, setCurrency] = useState(initial?.currency || '$');
  const [seatCount, setSeatCount] = useState(Math.min(10, Math.max(2, initial?.tableSize || initial?.players?.length || 6)));
  const [players, setPlayers] = useState(() => {
    const size = Math.min(10, Math.max(2, initial?.tableSize || initial?.players?.length || 6));
    const aofInitStack = isAllInOrFoldVariant(initial?.variant) ? String(aofDefaultStackBB(initial?.variant)) : '';
    const arr = Array.from({ length: size }, (_, i) => ({ name: '', seat: i + 1, stack: aofInitStack, occupied: false }));
    if (initial?.players?.length) {
      initial.players.slice(0, 10).forEach((p) => {
        const idx = arr.findIndex((a) => a.seat === p.seat);
        if (idx >= 0) arr[idx] = { ...p, occupied: p.occupied !== false };
      });
    } else {
      for (let i = 0; i < Math.min(size, 6); i++) {
        if (arr[i]) arr[i].occupied = true;
      }
    }
    return arr;
  });
  const [tournamentFormat, setTournamentFormat] = useState(initial?.tournamentFormat || 'freezeout');
  const [maxReEntries, setMaxReEntries] = useState(initial?.maxReEntries ?? 1);
  const [lateRegEnabled, setLateRegEnabled] = useState(initial?.lateRegEnabled ?? true);
  const [lateRegLevel, setLateRegLevel] = useState(() => {
    if (initial?.lateRegLevel != null) return initial.lateRegLevel;
    return 4; // Default late reg to level 4
  });
  const [buyIn, setBuyIn] = useState(initial?.buyIn ?? 50);
  const [rebuyPrice, setRebuyPrice] = useState(initial?.rebuyPrice ?? '');
  const [rebuyChips, setRebuyChips] = useState(initial?.rebuyChips ?? '');
  const [allowAddOn, setAllowAddOn] = useState(initial?.allowAddOn || false);
  const [addOnPrice, setAddOnPrice] = useState(initial?.addOnPrice ?? '');
  const [addOnChips, setAddOnChips] = useState(initial?.addOnChips ?? '');
  const [rebuyTimeEnabled, setRebuyTimeEnabled] = useState(initial?.rebuyRules?.timeLimitEnabled ?? true);
  const [rebuyCutoffLevel, setRebuyCutoffLevel] = useState(initial?.rebuyRules?.timeCutoffLevel ?? 4);
  const [rebuyStackCapEnabled, setRebuyStackCapEnabled] = useState(initial?.rebuyRules?.stackCapEnabled ?? true);
  const [rebuyStackCapAmount, setRebuyStackCapAmount] = useState(initial?.rebuyRules?.stackCapAmount ?? '');
  const [rebuyCappedEnabled, setRebuyCappedEnabled] = useState(initial?.rebuyRules?.cappedRebuysEnabled ?? false);
  const [rebuyMaxRebuys, setRebuyMaxRebuys] = useState(initial?.rebuyRules?.maxRebuys ?? 1);
  const [bbaEarlyHalfAnte, setBbaEarlyHalfAnte] = useState(initial?.bbaEarlyHalfAnte || false);
  const [bbaEarlyHalfAnteLevel, setBbaEarlyHalfAnteLevel] = useState(initial?.bbaEarlyHalfAnteLevel ?? 2);
  const [bulkStack, setBulkStack] = useState(() => (isAllInOrFoldVariant(initial?.variant) ? String(aofDefaultStackBB(initial?.variant)) : ''));
  const [chipDenoms, setChipDenoms] = useState(() => {
    if (initial?.chipDenominations?.length) return initial.chipDenominations;
    return defaultDenomsFor(25);
  });
  const [stackInBB, setStackInBB] = useState(() => Boolean(initial?.stackInBB) || isAllInOrFoldVariant(initial?.variant));
  const [x1000, setX1000] = useState(() => Boolean(initial?.scale1000));
  const [smallBlind, setSmallBlind] = useState(initial?.smallBlind ?? (isAllInOrFoldVariant(initial?.variant) ? 1 : 25));
  const [bigBlind, setBigBlind] = useState(initial?.bigBlind ?? (isAllInOrFoldVariant(initial?.variant) ? 2 : 50));
  const initBB = Number(initial?.bigBlind) || (isAllInOrFoldVariant(initial?.variant) || initial?.mode === 'cash' ? 2 : 50);
  const [thirdBlind, setThirdBlind] = useState(initial?.thirdBlind ?? (initBB * 2));
  const [fourthBlind, setFourthBlind] = useState(initial?.fourthBlind ?? (initBB * 4));
  const [thirdBlindCustomized, setThirdBlindCustomized] = useState(initial?.thirdBlind != null);
  const [fourthBlindCustomized, setFourthBlindCustomized] = useState(initial?.fourthBlind != null);
  const initVariant = !initial?.variant || initial.variant === 'holdem' ? 'nlh' : initial.variant;
  const initIsBomb = isBombPotVariant(initVariant);
  const initIsIndian = isIndianPokerVariant(initVariant);
  const initIsBlindFree = initIsBomb || initIsIndian;
  const [anteType, setAnteType] = useState(initIsBlindFree ? 'traditional' : (initial?.anteType || 'bba'));
  const [anteAmount, setAnteAmount] = useState(initial?.anteAmount ?? (initIsBomb ? (initial?.mode === 'cash' ? 5 : 25) : initIsIndian ? (initial?.mode === 'cash' ? 1 : 25) : 50));
  const [ipConfig, setIpConfig] = useState(() => normalizeIndianPokerConfig(initial?.indianPokerConfig));
  const updateIpConfig = (patch) => {
    setIpConfig((prev) => normalizeIndianPokerConfig({ ...prev, ...patch }));
  };
  const [sbHalfAnteShortHanded, setSbHalfAnteShortHanded] = useState(initial?.sbHalfAnteShortHanded ?? false);
  const [shortHandedThreshold, setShortHandedThreshold] = useState(initial?.shortHandedThreshold ?? 5);
  const [cashBlindsTouched, setCashBlindsTouched] = useState(false);
  const [allowStraddle, setAllowStraddle] = useState(initial ? !!initial.allowStraddle : false);
  const [straddleType, setStraddleType] = useState(initial?.straddleType || (initial?.allowStraddle ? 'utg' : 'none'));
  const [straddleAmount, setStraddleAmount] = useState(initial?.straddleAmount ?? '');
  const [allowMultiStraddle, setAllowMultiStraddle] = useState(initial?.allowMultiStraddle || false);
  const [mandatoryStraddle, setMandatoryStraddle] = useState(initial?.mandatoryStraddle || false);
  const [mandatoryStraddleAmount, setMandatoryStraddleAmount] = useState(initial?.mandatoryStraddleAmount ?? '');
  const [mandatoryDoubleStraddle, setMandatoryDoubleStraddle] = useState(initial?.mandatoryDoubleStraddle || false);
  const [mandatoryDoubleStraddleAmount, setMandatoryDoubleStraddleAmount] = useState(initial?.mandatoryDoubleStraddleAmount ?? '');
  const [bombPot, setBombPot] = useState(initIsBomb || initial?.bombPot || false);
  const [bombAmount, setBombAmount] = useState(initial?.bombAmount ?? (initIsBomb ? (initial?.anteAmount || (initial?.mode === 'cash' ? 5 : 25)) : (initial?.bigBlind ? initial.bigBlind * 5 : 10)));
  const [doubleBoard, setDoubleBoard] = useState(initVariant === 'double_board_bomb_pot' ? true : false);
  const [firstButton, setFirstButton] = useState(initial?.firstButton ?? initial?.buttonSeat ?? 'random');
  const [defaultStructureType, setDefaultStructureType] = useState(initial?.defaultStructureType || 'balanced');
  const [simultaneousEliminationRule, setSimultaneousEliminationRule] = useState(initial?.simultaneousEliminationRule || 'equal');
  const [schedule, setSchedule] = useState(() => {
    if (initial?.blindSchedule?.length) return initial.blindSchedule;
    const denoms = initial?.chipDenominations || chipDenoms;
    const lowest = [...denoms].sort((a, b) => a - b)[0];
    return initIsBlindFree ? bombPotScheduleFor(lowest) : defaultScheduleFor(lowest, initial?.defaultStructureType || 'balanced', initial?.anteType || 'bba');
  });
  const omahaVariants = ['plo', 'plo5', 'plo6', 'plo8', 'plo_aof'];
  const degenVariantLabels = {
    second_best: '2nd Best',
    three_two_one: '3-2-1',
    ocean: 'Ocean',
    showtime: "Naked Hold 'Em",
    pirate_poker: 'Pirate Poker',
    mandatory_3bet: 'Mandatory 3-Bet',
    mandatory_raise: 'Mandatory Raise',
    nlh_aof: 'NLH AoF',
    plo_aof: 'PLO AoF',
    red_river: 'Red River',
    win_button: 'Win the Button',
    deuces_wild: 'Deuces Wild',
    bomb_pot: 'Bomb Pot',
    double_board_bomb_pot: 'Double Board Bomb Pot',
    indian_poker: 'Indian Poker',
  };
  const [gameType, setGameType] = useState(() => {
    const initV = !initial?.variant || initial.variant === 'holdem' ? 'nlh' : initial.variant;
    return omahaVariants.includes(initV) ? 'pl' : (initial?.gameType || 'nl');
  });
  // Preset schedules are generated at base scale; when x1,000 is on, scale them
  // up (as K/M strings) so the table matches the toggle and untoggling divides
  // back to the original instead of 1/1000 of it.
  const scaleSchedule = (sched) => {
    if (!x1000) return sched;
    const sc = (v) => {
      if (v === '' || v == null) return v;
      const n = parseAmount(v) ?? Number(v);
      return n ? formatKM(n * 1000) : v;
    };
    return (sched || []).map((l) => (!l || l.type === 'break' || l.type === 'color_up') ? l : { ...l, smallBlind: sc(l.smallBlind), bigBlind: sc(l.bigBlind), ante: sc(l.ante) });
  };
  const handleVariantChange = (v) => {
    const prevWasBomb = isBombPotVariant(variant);
    const prevWasIndian = isIndianPokerVariant(variant);
    const prevWasBlindFree = prevWasBomb || prevWasIndian;
    const nextIsBomb = isBombPotVariant(v);
    const nextIsIndian = isIndianPokerVariant(v);
    const nextIsBlindFree = nextIsBomb || nextIsIndian;
    const validDenoms = chipDenoms.map(Number).filter((d) => d > 0);
    const lowest = validDenoms.length ? Math.min(...validDenoms) : 25;
    setVariant(v);
    if (isAllInOrFoldVariant(v)) {
      // AoF seats everyone at the tiny default stack (8 BB NLH / 4 BB PLO).
      const defBB = String(aofDefaultStackBB(v));
      setStackInBB(true);
      setBulkStack(defBB);
      setPlayers((prev) => prev.map((p) => ({ ...p, stack: defBB })));
      setAllowStraddle(false);
      setStraddleType('none');
      setAllowMultiStraddle(false);
      setMode('cash');
      setSmallBlind(1);
      setBigBlind(2);
      setThirdBlind(4);
      setFourthBlind(8);
      setAnteType('none');
      setAnteAmount(0);
    }
    if (v === 'short_deck') {
      if (!anteAmount || Number(anteAmount) <= 0 || Number(anteAmount) === 50) {
        setAnteAmount(isCash ? 1 : 25);
      }
    }
    if (nextIsBlindFree) {
      setGameType('nl');
      setStackInBB(false);
      setAnteType('traditional');
      setAllowStraddle(false);
      setStraddleType('none');
      setAllowMultiStraddle(false);
      setBombPot(nextIsBomb);
      setDoubleBoard(v === 'double_board_bomb_pot');
      if (!prevWasBlindFree) {
        const defAnte = isCash ? (nextIsIndian ? 1 : 5) : lowest;
        setAnteAmount(defAnte);
        if (nextIsBomb) setBombAmount(defAnte);
        setSchedule(scaleSchedule(bombPotScheduleFor(lowest)));
      }
      return;
    }
    if (prevWasBlindFree && !nextIsBlindFree) {
      setBombPot(false);
      setDoubleBoard(false);
      if (isCash) {
        setAnteType(CASH_DEFAULT.anteType);
        setAnteAmount(CASH_DEFAULT.anteAmount);
      } else {
        setAnteType('bba');
        const defSched = scaleSchedule(defaultScheduleFor(lowest, defaultStructureType, 'bba'));
        setSchedule(defSched);
        setAnteAmount((parseAmount(defSched[0]?.bigBlind) ?? Number(defSched[0]?.bigBlind)) || 50);
      }
    }
    setGameType(omahaVariants.includes(v) ? 'pl' : 'nl');
  };
  const [smallBet, setSmallBet] = useState(initial?.smallBet ?? 10);
  const [bigBet, setBigBet] = useState(initial?.bigBet ?? 20);
  const [flMaxRaises, setFlMaxRaises] = useState(initial?.flMaxRaises ?? 4);
  const [isGoMode, setIsGoMode] = useState(initial?.isGoMode || false);
  // GO mode plays online with no scheduled stops: hide and strip break/color-up rows.
  const strippedSchedule = useMemo(
    () => (isGoMode ? (schedule || []).filter((r) => r.type !== 'break' && r.type !== 'color_up') : (schedule || [])),
    [schedule, isGoMode],
  );
  const [stackRounding, setStackRounding] = useState(initial?.stackRounding || 100);
  const [error, setError] = useState('');
  const [showStructures, setShowStructures] = useState(false);

  // Tournament Bounties (tournament mode only)
  const [tournamentBounty, setTournamentBounty] = useState(initial?.bountyConfig?.bounty ?? initial?.sideGames?.bounty ?? false);
  const [bountyAmount, setBountyAmount] = useState(initial?.bountyConfig?.bountyAmount ?? initial?.sideGames?.bountyAmount ?? 50);
  const [mysteryBounty, setMysteryBounty] = useState(initial?.bountyConfig?.mysteryBounty ?? initial?.sideGames?.mysteryBounty ?? false);

  // Clock system configuration
  const [clockSystem, setClockSystem] = useState(initial?.clockConfig?.clockSystem || 'call_clock');
  const [callClockSeconds, setCallClockSeconds] = useState(initial?.clockConfig?.callClockSeconds ?? 30);
  const [timeBankMode, setTimeBankMode] = useState(initial?.clockConfig?.timeBankMode || 'split'); // 'single' | 'split'
  const [singleSeconds, setSingleSeconds] = useState(initial?.clockConfig?.singleSeconds ?? 30);
  const [preflopSeconds, setPreflopSeconds] = useState(initial?.clockConfig?.preflopSeconds ?? 20);
  const [postflopSplitStreet, setPostflopSplitStreet] = useState(initial?.clockConfig?.postflopSplitStreet || false);
  const [postflopSeconds, setPostflopSeconds] = useState(initial?.clockConfig?.postflopSeconds ?? 40);
  const [flopSeconds, setFlopSeconds] = useState(initial?.clockConfig?.flopSeconds ?? 40);
  const [turnSeconds, setTurnSeconds] = useState(initial?.clockConfig?.turnSeconds ?? 40);
  const [riverSeconds, setRiverSeconds] = useState(initial?.clockConfig?.riverSeconds ?? 40);
  const [initialTimeBanks, setInitialTimeBanks] = useState(initial?.clockConfig?.initialTimeBanks ?? 3);
  const [timeBankAddSeconds, setTimeBankAddSeconds] = useState(initial?.clockConfig?.timeBankAddSeconds ?? 30);
  const [addOnRules, setAddOnRules] = useState(() => {
    if (Array.isArray(initial?.clockConfig?.addOnRules)) return initial.clockConfig.addOnRules;
    return [];
  });
  const [levelMethod, setLevelMethod] = useState(initial?.levelConfig?.method || 'minutes');
  const [levelValue, setLevelValue] = useState(initial?.levelConfig?.value ?? 15);
  const [breakDurationMinutes, setBreakDurationMinutes] = useState(initial?.breakDurationMinutes ?? 10);
  const [breakEveryLevels, setBreakEveryLevels] = useState(initial?.breakEveryLevels ?? 4);
  const [desiredDurationMinutes, setDesiredDurationMinutes] = useState(
    initial?.desiredDurationMinutes != null ? Math.max(30, Number(initial.desiredDurationMinutes) || 180) : 180
  );
  const [desiredTotalHands, setDesiredTotalHands] = useState(
    initial?.desiredTotalHands != null ? Math.max(10, Number(initial.desiredTotalHands) || 150) : 150
  );
  const [desiredTotalOrbits, setDesiredTotalOrbits] = useState(
    initial?.desiredTotalOrbits != null ? Math.max(3, Number(initial.desiredTotalOrbits) || 20) : 20
  );
  const [colorUpBreaksOnly, setColorUpBreaksOnly] = useState(Boolean(initial?.colorUpBreaksOnly));
  const [generatorSpeed, setGeneratorSpeed] = useState(initial?.generatorSpeed || 'balanced');
  const LEVEL_PRESETS = { minutes: 15, hands: 15, orbits: 2 };
  const handleLevelMethodChange = (m) => {
    setLevelMethod(m);
    setLevelValue(LEVEL_PRESETS[m]);
  };

  const [openSections, setOpenSections] = useState({
    players: true,
    structure: false,
    blinds: false,
    advanced: false,
  });
  const toggleSection = (key) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const buildStructureData = () => {
    const isBombVar = isBombPotVariant(variant);
    const isIndianVar = isIndianPokerVariant(variant);
    const isBlindFreeVar = isBombVar || isIndianVar;
    const schedUnit = isBlindFreeVar
      ? (schedule?.[0]?.ante ? (parseAmount(schedule[0].ante) ?? Number(schedule[0].ante)) : 25)
      : (schedule?.[0]?.bigBlind ? (parseAmount(schedule[0].bigBlind) ?? Number(schedule[0].bigBlind)) : 50);
    const effStartingStack = bulkStack !== '' ? (parseAmount(bulkStack) ?? Number(bulkStack)) : (players[0]?.stack ? (parseAmount(players[0].stack) ?? Number(players[0].stack)) : schedUnit * 100);

    return {
      mode, variant, gameType, currency, stackInBB: isBlindFreeVar ? false : stackInBB, seatCount,
      playersRoster: players.filter((pl) => pl.occupied !== false).map((pl, idx) => ({ name: (pl.name || '').trim(), stack: pl.stack, seat: pl.seat || idx + 1 })),
      smallBlind: isBlindFreeVar ? 0 : smallBlind, bigBlind: isBlindFreeVar ? 0 : bigBlind, thirdBlind, fourthBlind,
      anteType: isBlindFreeVar ? 'traditional' : anteType, anteAmount,
      indianPokerConfig: isIndianVar ? normalizeIndianPokerConfig(ipConfig) : undefined,
      sbHalfAnteShortHanded, shortHandedThreshold,
      bbaEarlyHalfAnte, bbaEarlyHalfAnteLevel,
      smallBet, bigBet, flMaxRaises,
      doubleBoard: variant === 'double_board_bomb_pot', allowStraddle: isBlindFreeVar ? false : (straddleType !== 'none' && allowStraddle), straddleType: (isBlindFreeVar || !allowStraddle) ? 'none' : straddleType,
      allowMultiStraddle: isBlindFreeVar ? false : (straddleType !== 'none' && allowStraddle && allowMultiStraddle), mandatoryStraddle,
      bombPot: isBombVar || (!isIndianVar && bombPot), bombAmount: isBombVar ? (parseAmount(anteAmount) ?? Number(anteAmount) ?? bombAmount) : bombAmount,
      firstButton: firstButton === 'random' ? 'random' : Number(firstButton),
      levelMethod, levelValue,
      levelDurationMinutes: levelMethod === 'minutes' ? (Number(levelValue) || 15) : undefined,
      breakDurationMinutes: Number(breakDurationMinutes) || 10,
      breakEveryLevels: Number(breakEveryLevels) || 4,
      desiredDurationMinutes: Math.max(30, Number(desiredDurationMinutes) || 180),
      desiredTotalHands: Math.max(10, Number(desiredTotalHands) || 150),
      desiredTotalOrbits: Math.max(3, Number(desiredTotalOrbits) || 20),
      colorUpBreaksOnly: Boolean(colorUpBreaksOnly),
      generatorSpeed,
      defaultStructureType,
      simultaneousEliminationRule: isCash ? undefined : simultaneousEliminationRule,
      chipDenoms,
      startingStack: effStartingStack,
      tournamentFormat, maxReEntries, lateRegEnabled, lateRegLevel,
      rebuyPrice, rebuyChips, allowAddOn, addOnPrice, addOnChips,
      rebuyRules: {
        timeLimitEnabled: !!rebuyTimeEnabled,
        timeCutoffLevel: Number(rebuyCutoffLevel) || 4,
        stackCapEnabled: !!rebuyStackCapEnabled,
        stackCapAmount: rebuyStackCapAmount !== '' ? (parseAmount(rebuyStackCapAmount) ?? Number(rebuyStackCapAmount)) : effStartingStack,
        cappedRebuysEnabled: !!rebuyCappedEnabled,
        maxRebuys: Number(rebuyMaxRebuys) || 1,
      },
      schedule,
      bountyConfig: {
        bounty: !isCash && tournamentBounty,
        bountyAmount: !isCash && tournamentBounty ? (Number(bountyAmount) || 0) : 0,
        mysteryBounty: !isCash && mysteryBounty,
      },
      sideGames: {
        ...(initial?.sideGames || {}),
        bounty: !isCash && tournamentBounty,
        bountyAmount: !isCash && tournamentBounty ? (Number(bountyAmount) || 0) : 0,
        mysteryBounty: !isCash && mysteryBounty,
      },
      clockConfig: {
        clockSystem,
        callClockSeconds: Number(callClockSeconds) || 30,
        timeBankMode,
        singleSeconds: Number(singleSeconds) || 30,
        preflopSeconds: Number(preflopSeconds) || 20,
        postflopSplitStreet: !!postflopSplitStreet,
        postflopSeconds: Number(postflopSeconds) || 40,
        flopSeconds: Number(flopSeconds) || 40,
        turnSeconds: Number(turnSeconds) || 40,
        riverSeconds: Number(riverSeconds) || 40,
        initialTimeBanks: Math.max(0, Number(initialTimeBanks) || 0),
        timeBankAddSeconds: Number(timeBankAddSeconds) || 30,
        addOnRules,
      },
    };
  };

  const applyStructure = (d) => {
    if (!d) return;
    if (d.mode) setMode(d.mode);
    if (d.variant) {
      setVariant(d.variant);
      setGameType(omahaVariants.includes(d.variant) ? 'pl' : (d.gameType || 'nl'));
    } else if (d.gameType) {
      setGameType(d.gameType);
    }
    if (d.currency != null) setCurrency(d.currency);
    if (d.stackInBB != null) setStackInBB(d.stackInBB);
    if (d.seatCount != null) {
      const count = Math.min(10, Math.max(2, Number(d.seatCount) || 6));
      setSeatCount(count);
      setPlayers((prev) => {
        const arr = [...prev];
        while (arr.length < count) arr.push({ name: '', seat: arr.length + 1, stack: '', occupied: true });
        arr.length = count;
        return arr.map((p, i) => ({ ...p, seat: i + 1 }));
      });
    }
    if (d.startingStack != null) {
      setBulkStack(String(d.startingStack));
      setPlayers((prev) => prev.map((p) => ({ ...p, stack: String(d.startingStack) })));
    }
    if (Array.isArray(d.playersRoster) && d.playersRoster.length) {
      const roster = d.playersRoster;
      const count = Math.min(10, Math.max(2, roster.length));
      setSeatCount(count);
      setPlayers((prev) => {
        const arr = [...prev];
        while (arr.length < count) arr.push({ name: '', seat: arr.length + 1, stack: '', occupied: true });
        arr.length = count;
        return arr.map((pl, i) => ({ ...pl, seat: i + 1, occupied: true, name: roster[i]?.name ?? pl.name, stack: roster[i]?.stack !== '' && roster[i]?.stack != null ? String(roster[i].stack) : pl.stack }));
      });
    }
    if (d.smallBlind != null) setSmallBlind(d.smallBlind);
    if (d.bigBlind != null) { setBigBlind(d.bigBlind); setCashBlindsTouched(true); }
    if (d.thirdBlind != null) setThirdBlind(d.thirdBlind);
    if (d.fourthBlind != null) setFourthBlind(d.fourthBlind);
    if (d.anteType != null) setAnteType(d.anteType);
    if (d.anteAmount != null) setAnteAmount(d.anteAmount);
    if (d.indianPokerConfig) setIpConfig(normalizeIndianPokerConfig(d.indianPokerConfig));
    if (d.sbHalfAnteShortHanded != null) setSbHalfAnteShortHanded(d.sbHalfAnteShortHanded);
    if (d.shortHandedThreshold != null) setShortHandedThreshold(d.shortHandedThreshold);
    if (d.bbaEarlyHalfAnte != null) setBbaEarlyHalfAnte(Boolean(d.bbaEarlyHalfAnte));
    if (d.bbaEarlyHalfAnteLevel != null) setBbaEarlyHalfAnteLevel(Math.max(1, Number(d.bbaEarlyHalfAnteLevel) || 2));
    if (d.smallBet != null) setSmallBet(d.smallBet);
    if (d.bigBet != null) setBigBet(d.bigBet);
    if (d.flMaxRaises != null) setFlMaxRaises(d.flMaxRaises);
    if (d.doubleBoard != null) setDoubleBoard(d.doubleBoard);
    if (d.allowStraddle != null) setAllowStraddle(d.allowStraddle);
    if (d.straddleType != null) { setStraddleType(d.straddleType); setAllowStraddle(d.straddleType !== 'none'); }
    if (d.straddleAmount != null) setStraddleAmount(d.straddleAmount);
    if (d.allowMultiStraddle != null) setAllowMultiStraddle(d.allowMultiStraddle);
    if (d.mandatoryStraddle != null) setMandatoryStraddle(d.mandatoryStraddle);
    if (d.mandatoryStraddleAmount != null) setMandatoryStraddleAmount(d.mandatoryStraddleAmount);
    if (d.mandatoryDoubleStraddle != null) setMandatoryDoubleStraddle(d.mandatoryDoubleStraddle);
    if (d.mandatoryDoubleStraddleAmount != null) setMandatoryDoubleStraddleAmount(d.mandatoryDoubleStraddleAmount);
    if (d.bombPot != null) setBombPot(d.bombPot);
    if (d.bombAmount != null) setBombAmount(d.bombAmount);
    if (d.levelMethod != null) setLevelMethod(d.levelMethod);
    if (d.levelValue != null) setLevelValue(d.levelValue);
    if (d.levelDurationMinutes != null) {
      setLevelMethod('minutes');
      setLevelValue(d.levelDurationMinutes);
    }
    if (d.breakDurationMinutes != null) setBreakDurationMinutes(d.breakDurationMinutes);
    if (d.breakEveryLevels != null) setBreakEveryLevels(d.breakEveryLevels);
    if (d.desiredDurationMinutes != null) setDesiredDurationMinutes(Math.max(30, Number(d.desiredDurationMinutes) || 180));
    if (d.desiredTotalHands != null) setDesiredTotalHands(Math.max(10, Number(d.desiredTotalHands) || 150));
    if (d.desiredTotalOrbits != null) setDesiredTotalOrbits(Math.max(3, Number(d.desiredTotalOrbits) || 20));
    if (d.colorUpBreaksOnly != null) setColorUpBreaksOnly(Boolean(d.colorUpBreaksOnly));
    if (d.generatorSpeed) setGeneratorSpeed(d.generatorSpeed);
    if (d.defaultStructureType) setDefaultStructureType(d.defaultStructureType);
    if (d.simultaneousEliminationRule) setSimultaneousEliminationRule(d.simultaneousEliminationRule);
    if (Array.isArray(d.chipDenominations)) setChipDenoms(d.chipDenominations);
    else if (Array.isArray(d.chipDenoms)) setChipDenoms(d.chipDenoms);
    if (d.tournamentFormat != null) setTournamentFormat(d.tournamentFormat);
    if (d.maxReEntries != null) setMaxReEntries(d.maxReEntries);
    if (d.lateRegEnabled != null) setLateRegEnabled(d.lateRegEnabled);
    if (d.lateRegLevel != null) setLateRegLevel(d.lateRegLevel);
    if (d.rebuyPrice != null) setRebuyPrice(d.rebuyPrice);
    if (d.rebuyChips != null) setRebuyChips(d.rebuyChips);
    if (d.allowAddOn != null) setAllowAddOn(d.allowAddOn);
    if (d.addOnPrice != null) setAddOnPrice(d.addOnPrice);
    if (d.addOnChips != null) setAddOnChips(d.addOnChips);
    if (d.rebuyRules) {
      if (d.rebuyRules.timeLimitEnabled != null) setRebuyTimeEnabled(d.rebuyRules.timeLimitEnabled);
      if (d.rebuyRules.timeCutoffLevel != null) setRebuyCutoffLevel(d.rebuyRules.timeCutoffLevel);
      if (d.rebuyRules.stackCapEnabled != null) setRebuyStackCapEnabled(d.rebuyRules.stackCapEnabled);
      if (d.rebuyRules.stackCapAmount != null) setRebuyStackCapAmount(d.rebuyRules.stackCapAmount);
      if (d.rebuyRules.cappedRebuysEnabled != null) setRebuyCappedEnabled(d.rebuyRules.cappedRebuysEnabled);
      if (d.rebuyRules.maxRebuys != null) setRebuyMaxRebuys(d.rebuyRules.maxRebuys);
    }
    if (Array.isArray(d.schedule)) setSchedule(d.schedule);
    if (d.bountyConfig) {
      if (d.bountyConfig.bounty != null) setTournamentBounty(d.bountyConfig.bounty);
      if (d.bountyConfig.bountyAmount != null) setBountyAmount(d.bountyConfig.bountyAmount);
      if (d.bountyConfig.mysteryBounty != null) setMysteryBounty(d.bountyConfig.mysteryBounty);
    } else if (d.sideGames) {
      if (d.sideGames.bounty != null) setTournamentBounty(d.sideGames.bounty);
      if (d.sideGames.bountyAmount != null) setBountyAmount(d.sideGames.bountyAmount);
      if (d.sideGames.mysteryBounty != null) setMysteryBounty(d.sideGames.mysteryBounty);
    }
    if (d.clockConfig) {
      if (d.clockConfig.clockSystem) setClockSystem(d.clockConfig.clockSystem);
      if (d.clockConfig.callClockSeconds != null) setCallClockSeconds(d.clockConfig.callClockSeconds);
      if (d.clockConfig.timeBankMode) setTimeBankMode(d.clockConfig.timeBankMode);
      if (d.clockConfig.singleSeconds != null) setSingleSeconds(d.clockConfig.singleSeconds);
      if (d.clockConfig.preflopSeconds != null) setPreflopSeconds(d.clockConfig.preflopSeconds);
      if (d.clockConfig.postflopSplitStreet != null) setPostflopSplitStreet(d.clockConfig.postflopSplitStreet);
      if (d.clockConfig.postflopSeconds != null) setPostflopSeconds(d.clockConfig.postflopSeconds);
      if (d.clockConfig.flopSeconds != null) setFlopSeconds(d.clockConfig.flopSeconds);
      if (d.clockConfig.turnSeconds != null) setTurnSeconds(d.clockConfig.turnSeconds);
      if (d.clockConfig.riverSeconds != null) setRiverSeconds(d.clockConfig.riverSeconds);
      if (d.clockConfig.initialTimeBanks != null) setInitialTimeBanks(d.clockConfig.initialTimeBanks);
      if (d.clockConfig.timeBankAddSeconds != null) setTimeBankAddSeconds(d.clockConfig.timeBankAddSeconds);
      if (Array.isArray(d.clockConfig.addOnRules)) setAddOnRules(d.clockConfig.addOnRules);
    }
    setError('');
  };

  const isCash = mode === 'cash';
  const isAoFVariant = isAllInOrFoldVariant(variant);
  const isBombVariant = isBombPotVariant(variant);
  const isIndianPoker = isIndianPokerVariant(variant);
  const isBlindFreeVariant = isBombVariant || isIndianPoker;
  const isDoubleBombVariant = variant === 'double_board_bomb_pot';
  const isBBA = !isBlindFreeVariant && anteType === 'bba';
  const isBtnAnte = !isBlindFreeVariant && anteType === 'btn_ante';
  const isSBHalfAnte = !isBlindFreeVariant && anteType === 'sb_half_ante';
  const isThreeBlinds = !isBlindFreeVariant && isCash && anteType === 'three_blinds';
  const sym = isCash ? currency || '$' : '';
  const stackUnit = stackInBB && !isBlindFreeVariant ? 'bb' : sym;
  const isLow = false;
  const isShortDeck = variant === 'short_deck';
  const schedFirstAnte = parseAmount(schedule[0]?.ante) ?? Number(schedule[0]?.ante) ?? 0;
  const effAnteBomb = isCash ? (parseAmount(anteAmount) ?? (Number(anteAmount) || (isIndianPoker ? 1 : 5))) : (schedFirstAnte || (parseAmount(anteAmount) ?? (Number(anteAmount) || 25)));
  const effBB = isBlindFreeVariant ? effAnteBomb : (isCash ? (parseAmount(bigBlind) ?? Number(bigBlind || 0)) : ((parseAmount(schedule[0]?.bigBlind) ?? Number(schedule[0]?.bigBlind)) || (parseAmount(bigBlind) ?? Number(bigBlind || 0))));
  const bb = effBB || (isCash ? 2 : 50);
  const smallestChip = !isCash && chipDenoms.length ? Math.min(...chipDenoms.map(Number).filter((d) => d > 0)) : effBB;
  const dispChips = (v) => (x1000 ? formatKM(v) : String(Math.round(v)));

  useEffect(() => {
    if (isBlindFreeVariant) return;
    if (isBBA || isBtnAnte) setAnteAmount(parseAmount(bigBlind) ?? Number(bigBlind));
    else if (isSBHalfAnte) setAnteAmount(Math.max(1, Math.round((parseAmount(bigBlind) ?? Number(bigBlind) ?? 0) * 0.5)));
  }, [isBlindFreeVariant, isBBA, isBtnAnte, isSBHalfAnte, bigBlind]);

  const handleModeChange = (newMode) => {
    if (newMode === mode) return;
    // All-In or Fold is cash-only.
    if (isAllInOrFoldVariant(variant)) return;
    setMode(newMode);
    if (isBlindFreeVariant) {
      setStackInBB(false);
      setAnteType('traditional');
      setAllowStraddle(false);
      setStraddleType('none');
      setAllowMultiStraddle(false);
      if (newMode === 'cash') {
        const curA = parseAmount(anteAmount) ?? Number(anteAmount);
        if (isBombVariant && (!curA || curA <= 0)) setAnteAmount(5);
        else if (isIndianPoker && (curA == null || Number.isNaN(curA) || curA < 0)) setAnteAmount(1);
      } else {
        if (seatCount > 10) setSeatCount(10);
        setPlayers((prev) => (prev.length > 10 ? prev.slice(0, 10) : prev));
        setAnteAmount(schedFirstAnte || smallestChip || 25);
      }
      return;
    }
    if (newMode === 'cash') {
      if (!cashBlindsTouched) {
        setSmallBlind(CASH_DEFAULT.smallBlind);
        setBigBlind(CASH_DEFAULT.bigBlind);
        setThirdBlind(CASH_DEFAULT.bigBlind * 2);
        setFourthBlind(CASH_DEFAULT.bigBlind * 4);
        setAnteType(CASH_DEFAULT.anteType);
        setAnteAmount(CASH_DEFAULT.anteAmount);
      }
      setAllowStraddle(true);
    } else {
      if (seatCount > 10) setSeatCount(10);
      setPlayers((prev) => {
        if (prev.length > 10) return prev.slice(0, 10);
        return prev;
      });
      setAnteType('bba');
      setAnteAmount((parseAmount(schedule[0]?.bigBlind) ?? Number(schedule[0]?.bigBlind)) || 50);
    }
  };

  const applyBulk = () => {
    const v = parseAmount(bulkStack);
    if (!v || v <= 0) return;
    setPlayers((prev) => prev.map((p) => ({ ...p, stack: bulkStack })));
  };

  // x1000: rewrite every chip-denominated field (blinds, antes, straddles,
  // fixed-limit bets, chip stacks and the blind-structure table) x1000 or back,
  // displayed in K/M so nobody has to type the zeros. All downstream parsing
  // already understands "1K" / "1.5M" via parseAmount, so save logic is unchanged.
  // BB-denominated stacks are left alone -- they scale with the blinds.
  const handleScale1000 = (on) => {
    setX1000(on);
    const f = (v) => {
      if (v === '' || v == null) return v;
      const n = parseAmount(v);
      if (n == null || isNaN(n)) return v;
      return on ? formatKM(n * 1000) : String(Math.round((n / 1000) * 100) / 100);
    };
    setSmallBlind((v) => f(v));
    setBigBlind((v) => f(v));
    setThirdBlind((v) => f(v));
    setFourthBlind((v) => f(v));
    setAnteAmount((v) => f(v));
    setSmallBet((v) => f(v));
    setBigBet((v) => f(v));
    setStraddleAmount((v) => f(v));
    setMandatoryStraddleAmount((v) => f(v));
    setMandatoryDoubleStraddleAmount((v) => f(v));
    setBombAmount((v) => f(v));
    setRebuyChips((v) => f(v));
    setAddOnChips((v) => f(v));
    setRebuyStackCapAmount((v) => f(v));
    if (!stackInBB) {
      setBulkStack((v) => f(v));
      setPlayers((prev) => prev.map((pl) => ({ ...pl, stack: f(pl.stack) })));
    }
    setSchedule((prev) => (prev || []).map((l) => {
      if (!l || l.type === 'break' || l.type === 'color_up') return l;
      return { ...l, smallBlind: f(l.smallBlind), bigBlind: f(l.bigBlind), ante: f(l.ante) };
    }));
  };

  const applyQuickBB = (presetBB) => {
    const unitBB = effBB || (isCash ? 2 : 50);
    const nextVal = (!isBlindFreeVariant && stackInBB) ? String(presetBB) : (x1000 ? formatKM(presetBB * unitBB) : String(Math.round(presetBB * unitBB)));
    setBulkStack(nextVal);
    setPlayers((prev) => prev.map((p) => ({ ...p, stack: nextVal })));
  };

  // Chips <-> BB toggle converts the amounts already entered (bulk + per-player
  // stacks) using the current big blind, instead of leaving the same digits
  // meaning something completely different. Blanks stay blank (placeholders rule).
  const handleStackUnitChange = (toBB) => {
    if (toBB === stackInBB || isBlindFreeVariant) { setStackInBB(toBB); return; }
    const unit = bb;
    const conv = (v) => {
      if (v === '' || v == null) return v;
      const n = parseAmount(v);
      if (n == null || isNaN(n) || !unit) return v;
      if (toBB) return String(Math.round((n / unit) * 100) / 100);
      const c = Math.round(n * unit * 100) / 100;
      return x1000 ? formatKM(c) : String(c);
    };
    setBulkStack((v) => conv(v));
    setPlayers((prev) => prev.map((p) => ({ ...p, stack: conv(p.stack) })));
    setStackInBB(toBB);
  };

  const adjustSeats = (delta) => {
    const maxSeats = 10;
    const next = Math.min(maxSeats, Math.max(2, seatCount + delta));
    setSeatCount(next);
    setPlayers((prev) => {
      const arr = [...prev];
      while (arr.length < next) arr.push({ name: '', seat: arr.length + 1, stack: '', occupied: true });
      arr.length = next;
      return arr.map((p, i) => ({ ...p, seat: i + 1 }));
    });
  };

  const removePlayer = (i) => {
    if (players.length <= 2) return;
    setPlayers((prev) => {
      const next = prev.filter((_, idx) => idx !== i).map((p, idx) => ({ ...p, seat: idx + 1 }));
      setSeatCount(next.length);
      return next;
    });
  };

  const toggleSeatOccupied = (i) => {
    setPlayers((prev) => prev.map((p, idx) => idx === i ? { ...p, occupied: !p.occupied } : p));
  };

  const updatePlayer = (i, field, value) => setPlayers((prev) => prev.map((p, idx) => idx === i ? { ...p, [field]: value } : p));

  const save = () => {
    const isFL = !isBlindFreeVariant && gameType === 'fl';
    const useScheduleBlinds = !isCash && !isFL;
    const schedFirst = schedule[0] || { smallBlind: isBlindFreeVariant ? 0 : 25, bigBlind: isBlindFreeVariant ? 0 : 50, ante: isBlindFreeVariant ? 25 : 0 };
    const failBlinds = (msg) => {
      if (!isCash) setOpenSections((prev) => ({ ...prev, blinds: true }));
      return setError(msg);
    };
    const failPlayers = (msg) => {
      if (!isCash) setOpenSections((prev) => ({ ...prev, players: true }));
      return setError(msg);
    };
    if (isBombVariant) {
      if (isCash) {
        const cashBombAnte = parseAmount(anteAmount) ?? Number(anteAmount);
        if (!cashBombAnte || cashBombAnte <= 0) return failBlinds('Ante must be positive.');
      } else {
        for (const l of schedule) {
          if (l.type !== 'break' && l.type !== 'color_up') {
            const lvlAnte = parseAmount(l.ante) ?? Number(l.ante);
            if (!lvlAnte || lvlAnte <= 0) return failBlinds('Every ante level must be positive.');
          }
        }
      }
    } else if (isIndianPoker) {
      if (isCash) {
        const cashIndianAnte = anteAmount === '' || anteAmount == null ? 0 : (parseAmount(anteAmount) ?? Number(anteAmount));
        if (cashIndianAnte == null || Number.isNaN(cashIndianAnte) || cashIndianAnte < 0) return failBlinds('Ante cannot be negative.');
      } else {
        for (const l of schedule) {
          if (l.type !== 'break' && l.type !== 'color_up') {
            const lvlAnte = l.ante === '' || l.ante == null ? 0 : (parseAmount(l.ante) ?? Number(l.ante));
            if (lvlAnte == null || Number.isNaN(lvlAnte) || lvlAnte < 0) return failBlinds('Antes cannot be negative.');
          }
        }
      }
    } else if (isFL) {
      if ((parseAmount(smallBet) ?? Number(smallBet)) <= 0) return failBlinds('Small bet must be positive.');
      if ((parseAmount(bigBet) ?? Number(bigBet)) <= 0) return failBlinds('Big bet must be positive.');
      if (Number(flMaxRaises) < 1) return failBlinds('Max raises must be at least 1.');
    } else {
      if (useScheduleBlinds) {
        if ((parseAmount(schedFirst.bigBlind) ?? Number(schedFirst.bigBlind)) <= 0 || (parseAmount(schedFirst.smallBlind) ?? Number(schedFirst.smallBlind)) <= 0) return failBlinds('Level 1 blinds must be positive.');
      } else {
        if ((parseAmount(bigBlind) ?? Number(bigBlind)) <= 0 || (parseAmount(smallBlind) ?? Number(smallBlind)) <= 0) return failBlinds('Blinds must be positive.');
      }
    }
    if (!isBlindFreeVariant && (anteType === 'three_blinds' || anteType === 'four_blinds')) {
      const tbVal = parseAmount(thirdBlind) ?? Number(thirdBlind);
      if (tbVal <= 0) return failBlinds('Third blind must be positive.');
    }
    if (!isBlindFreeVariant && anteType === 'four_blinds') {
      const fbVal = parseAmount(fourthBlind) ?? Number(fourthBlind);
      if (fbVal <= 0) return failBlinds('Fourth blind must be positive.');
    }
    if (!isBlindFreeVariant && isCash && anteType === 'traditional' && anteAmount !== '' && (parseAmount(anteAmount) ?? Number(anteAmount)) < 0) return failBlinds('Ante cannot be negative.');
    if (!isBlindFreeVariant && !isCash) {
      for (const l of schedule) {
        if (l.type !== 'break' && ((parseAmount(l.smallBlind) ?? Number(l.smallBlind)) <= 0 || (parseAmount(l.bigBlind) ?? Number(l.bigBlind)) <= 0)) return failBlinds('Every blind level must be positive.');
      }
    }
    const occupiedPlayers = isCash
      ? players.map((p, idx) => ({ ...p, seat: idx + 1, occupied: true }))
      : players.filter((p) => p.occupied);
    if (occupiedPlayers.length < 2) return failPlayers('At least 2 active players are required.');
    const shortDeckSB = isCash
      ? (parseAmount(smallBlind) ?? Number(smallBlind))
      : (parseAmount(schedFirst.smallBlind) ?? Number(schedFirst.smallBlind));
    const effAnte = isShortDeck
      ? shortDeckSB
      : isIndianPoker
      ? (anteAmount === '' || anteAmount == null ? 0 : (parseAmount(anteAmount) ?? Number(anteAmount) ?? 0))
      : (parseAmount(anteAmount) ?? Number(anteAmount) ?? (isCash ? (isBombVariant ? 5 : 1) : 25));
    if (isShortDeck && !(effAnte > 0)) return failBlinds('Ante must be positive.');

    const bombLvl1Ante = isBombVariant
      ? (isCash ? effAnte : (parseAmount(schedFirst.ante) ?? Number(schedFirst.ante) ?? 25))
      : 0;
    const indianLvl1Ante = isIndianPoker
      ? (isCash ? Math.max(0, Number(effAnte) || 0) : Math.max(0, Number(schedFirst.ante === '' || schedFirst.ante == null ? 0 : (parseAmount(schedFirst.ante) ?? Number(schedFirst.ante))) || 0))
      : 0;
    const sb = isBlindFreeVariant ? 0 : isFL ? Math.max(1, Math.round((parseAmount(smallBet) ?? Number(smallBet)) / 2)) : useScheduleBlinds ? (parseAmount(schedFirst.smallBlind) ?? Number(schedFirst.smallBlind)) : (parseAmount(smallBlind) ?? Number(smallBlind));
    const bb = isBlindFreeVariant ? 0 : isFL ? (parseAmount(smallBet) ?? Number(smallBet)) : useScheduleBlinds ? (parseAmount(schedFirst.bigBlind) ?? Number(schedFirst.bigBlind)) : (parseAmount(bigBlind) ?? Number(bigBlind));
    const toChips = (val) => {
      let s = parseAmount(val);
      if (s == null) s = Number(val);
      const blank = s == null || isNaN(s) || s <= 0;
      if (!isBlindFreeVariant && stackInBB) return (blank ? (isAllInOrFoldVariant(variant) ? aofDefaultStackBB(variant) : 100) : s) * bb;
      if (isBombVariant) return blank ? (isCash ? 100 * bombLvl1Ante : 200 * smallestChip) : s;
      if (isIndianPoker) return blank ? (isCash ? (indianLvl1Ante > 0 ? 100 * indianLvl1Ante : 100) : 200 * smallestChip) : s;
      return blank ? (isShortDeck ? 100 * effAnte : 100 * bb) : s;
    };
      const tbVal = (!isBlindFreeVariant && !isShortDeck && (anteType === 'three_blinds' || anteType === 'four_blinds')) ? (parseAmount(thirdBlind) ?? Number(thirdBlind) ?? (bb * 2)) : 0;
      const fbVal = (!isBlindFreeVariant && !isShortDeck && anteType === 'four_blinds') ? (parseAmount(fourthBlind) ?? Number(fourthBlind) ?? (bb * 4)) : 0;
      const highestBlind = Math.max(bb, tbVal || 0, fbVal || 0);
      const finalPlayers = occupiedPlayers.map((p) => ({ ...p, name: (p.name || '').trim() || `Player ${p.seat}`, stack: toChips(p.stack) }));
      if (isCash) {
        occupiedPlayers.forEach((p, idx) => {
          const nm = (p.name || '').trim() || `Player ${p.seat || idx + 1}`;
          upsertProfile(nm, { usualBuyIn: p.stack, stackInBB: !isBlindFreeVariant && stackInBB, notes: p.notes });
        });
      }
      const determinedStartingStack = initial?.startingStack || (finalPlayers.length ? finalPlayers[0].stack : (bulkStack ? toChips(bulkStack) : (isBlindFreeVariant ? 200 * smallestChip : 100 * bb)));

      const finalVariant = variant;
      const finalGameType = isBlindFreeVariant
        ? 'nl'
        : omahaVariants.includes(finalVariant)
        ? 'pl'
        : (isGoMode ? (gameType === 'fl' ? 'nl' : gameType) : gameType);

      onSave({
      sessionName: sessionName.trim() || undefined,
      mode: isAoFVariant ? 'cash' : mode,
      variant: finalVariant,
      isGoMode,
      stackRounding,
      firstButton: firstButton === 'random' ? 'random' : Number(firstButton),
      gameType: finalGameType,
      currency: sym,
      stackInBB: !isBlindFreeVariant && stackInBB,
      scale1000: x1000,
      tableSize: isCash ? occupiedPlayers.length : seatCount,
      players: finalPlayers,
      smallBlind: sb,
      bigBlind: bb,
      thirdBlind: (!isBlindFreeVariant && !isShortDeck && (anteType === 'three_blinds' || anteType === 'four_blinds')) ? tbVal : undefined,
      fourthBlind: (!isBlindFreeVariant && !isShortDeck && anteType === 'four_blinds') ? fbVal : undefined,
      smallBet: isFL ? (parseAmount(smallBet) ?? Number(smallBet)) : undefined,
      bigBet: isFL ? (parseAmount(bigBet) ?? Number(bigBet)) : undefined,
      flMaxRaises: isFL ? Number(flMaxRaises) : undefined,
      anteType: isAoFVariant ? 'none' : isBlindFreeVariant ? 'traditional' : isShortDeck ? 'btn_ante' : anteType,
      sbHalfAnteShortHanded: (isBlindFreeVariant || isShortDeck) ? false : (anteType === 'bba' ? sbHalfAnteShortHanded : false),
      shortHandedThreshold: Number(shortHandedThreshold) || 5,
      anteAmount: isAoFVariant
        ? 0
        : isBombVariant
        ? bombLvl1Ante
        : isIndianPoker
        ? indianLvl1Ante
        : isShortDeck
        ? effAnte
        : (anteType === 'bba' || anteType === 'btn_ante')
        ? bb
        : anteType === 'sb_half_ante'
        ? Math.max(1, Math.round(bb * 0.5))
        : isCash
        ? (anteType === 'traditional' ? (parseAmount(anteAmount) ?? Number(anteAmount)) : 0)
        : anteType === 'traditional'
        ? (parseAmount(schedFirst.ante) ?? Number(schedFirst.ante))
        : 0,
      ...(isIndianPoker ? { indianPokerConfig: normalizeIndianPokerConfig(ipConfig) } : {}),
      doubleBoard: isDoubleBombVariant,
      baseDoubleBoard: isDoubleBombVariant,
      allowStraddle: (isAoFVariant || isBlindFreeVariant || isShortDeck) ? false : (isCash && !isFL && straddleType !== 'none'),
      straddleType: (isAoFVariant || isBlindFreeVariant || isShortDeck || !isCash || isFL) ? 'none' : straddleType,
      straddleAmount: isCash && !isFL && !isBlindFreeVariant && !isAoFVariant && straddleType !== 'none' ? (highestBlind * 2) : (bb * 2),
      allowMultiStraddle: (isAoFVariant || isBlindFreeVariant || isShortDeck) ? false : (isCash && !isFL && straddleType !== 'none' && allowMultiStraddle),
      mandatoryStraddle: false,
      mandatoryStraddleAmount: undefined,
      mandatoryDoubleStraddle: false,
      mandatoryDoubleStraddleAmount: undefined,
      bombPot: isBombVariant || (isCash && !isIndianPoker && bombPot),
      baseBombPot: isBombVariant || (isCash && !isIndianPoker && bombPot),
      bombBoards: isDoubleBombVariant ? 2 : 1,
      baseBombBoards: isDoubleBombVariant ? 2 : 1,
      bombAmount: isBombVariant ? bombLvl1Ante : (isCash && !isIndianPoker ? (parseAmount(bombAmount) ?? Number(bombAmount)) || (bb * 5) : 0),
      levelConfig: isCash ? null : { method: levelMethod, value: Number(levelValue) > 0 ? Number(levelValue) : LEVEL_PRESETS[levelMethod] },
      chipDenominations: isCash ? null : chipDenoms.filter((d) => Number(d) > 0).map((d) => Number(d)).sort((a, b) => a - b),
      bbaEarlyHalfAnte: !isBlindFreeVariant && anteType === 'bba' ? bbaEarlyHalfAnte : false,
      bbaEarlyHalfAnteLevel: !isBlindFreeVariant && anteType === 'bba' ? Number(bbaEarlyHalfAnteLevel) || 2 : 2,
      buyIn: isCash ? undefined : (Number(buyIn) || 50),
      tournamentFormat: isCash ? undefined : tournamentFormat,
      maxReEntries: isCash ? undefined : (tournamentFormat === 'reentry' ? Number(maxReEntries) : 0),
      lateRegEnabled: isCash ? undefined : lateRegEnabled,
      lateRegLevel: isCash ? undefined : Number(lateRegLevel),
      startingStack: isCash ? undefined : determinedStartingStack,
      rebuyPrice: isCash || tournamentFormat !== 'rebuy' ? undefined : (rebuyPrice !== '' ? (parseAmount(rebuyPrice) ?? Number(rebuyPrice)) : (Number(buyIn) || 50)),
      rebuyChips: isCash || tournamentFormat !== 'rebuy' ? undefined : (rebuyChips !== '' ? (parseAmount(rebuyChips) ?? Number(rebuyChips)) : determinedStartingStack),
      allowAddOn: isCash || tournamentFormat !== 'rebuy' ? undefined : allowAddOn,
      addOnPrice: isCash || tournamentFormat !== 'rebuy' || !allowAddOn ? undefined : (addOnPrice !== '' ? (parseAmount(addOnPrice) ?? Number(addOnPrice)) : (Number(buyIn) || 50)),
      addOnChips: isCash || tournamentFormat !== 'rebuy' || !allowAddOn ? undefined : (addOnChips !== '' ? (parseAmount(addOnChips) ?? Number(addOnChips)) : Math.round(determinedStartingStack * 1.5)),
      rebuyRules: isCash || tournamentFormat !== 'rebuy' ? undefined : {
        timeLimitEnabled: !!rebuyTimeEnabled,
        timeCutoffLevel: Number(rebuyCutoffLevel) || 4,
        stackCapEnabled: !!rebuyStackCapEnabled,
        stackCapAmount: rebuyStackCapAmount !== '' ? (parseAmount(rebuyStackCapAmount) ?? Number(rebuyStackCapAmount)) : determinedStartingStack,
        cappedRebuysEnabled: !!rebuyCappedEnabled,
        maxRebuys: Number(rebuyMaxRebuys) || 1,
      },
      breakDurationMinutes: isCash ? undefined : (Number(breakDurationMinutes) || 10),
      breakEveryLevels: isCash ? undefined : (Number(breakEveryLevels) || 4),
      desiredDurationMinutes: isCash ? undefined : Math.max(30, Number(desiredDurationMinutes) || 180),
      desiredTotalHands: isCash ? undefined : Math.max(10, Number(desiredTotalHands) || 150),
      desiredTotalOrbits: isCash ? undefined : Math.max(3, Number(desiredTotalOrbits) || 20),
      colorUpBreaksOnly: isCash ? undefined : Boolean(colorUpBreaksOnly),
      generatorSpeed: isCash ? undefined : generatorSpeed,
      defaultStructureType: isCash ? undefined : defaultStructureType,
      simultaneousEliminationRule: isCash ? undefined : simultaneousEliminationRule,
      blindSchedule: isCash ? [] : strippedSchedule.map((l) => {
        if (l.type === 'break') {
          const hasRace = l.race && (parseAmount(l.race.retired) ?? Number(l.race.retired)) > 0 && (parseAmount(l.race.replacement) ?? Number(l.race.replacement)) > 0;
          return {
            type: 'break',
            minutes: Number(l.minutes) > 0 ? Number(l.minutes) : 10,
            isColorUp: Boolean(l.isColorUp || hasRace),
            race: hasRace
              ? { retired: parseAmount(l.race.retired) ?? Number(l.race.retired), replacement: parseAmount(l.race.replacement) ?? Number(l.race.replacement) }
              : null,
          };
        }
        if (isBlindFreeVariant) {
          const lvlAnte = l.ante === '' || l.ante == null ? 0 : (parseAmount(l.ante) ?? Number(l.ante || 0));
          return {
            type: 'level',
            smallBlind: 0,
            bigBlind: 0,
            ante: lvlAnte,
            minutes: l.minutes === '' || l.minutes == null ? '' : (Number(l.minutes) > 0 ? Number(l.minutes) : ''),
          };
        }
        return {
          type: 'level',
          smallBlind: parseAmount(l.smallBlind) ?? Number(l.smallBlind),
          bigBlind: parseAmount(l.bigBlind) ?? Number(l.bigBlind),
          ante: isShortDeck ? (parseAmount(l.smallBlind) ?? Number(l.smallBlind)) : isBBA ? (parseAmount(l.bigBlind) ?? Number(l.bigBlind)) : anteType === 'none' ? 0 : anteType === 'traditional' ? (l.ante != null && l.ante !== '' ? (parseAmount(l.ante) ?? Number(l.ante)) : '') : (parseAmount(l.ante) ?? Number(l.ante || 0)),
          minutes: l.minutes === '' || l.minutes == null ? '' : (Number(l.minutes) > 0 ? Number(l.minutes) : ''),
        };
      }),
      bountyConfig: {
        bounty: !isCash && tournamentFormat === 'bounty',
        bountyAmount: !isCash && tournamentFormat === 'bounty' ? (Number(bountyAmount) || 50) : 0,
        mysteryBounty: !isCash && tournamentFormat === 'mystery bounty',
      },
      sideGames: {
        ...(initial?.sideGames || {}),
        bounty: !isCash && tournamentFormat === 'bounty',
        bountyAmount: !isCash && tournamentFormat === 'bounty' ? (Number(bountyAmount) || 50) : 0,
        mysteryBounty: !isCash && tournamentFormat === 'mystery bounty',
      },
      clockConfig: {
        clockSystem,
        callClockSeconds: Number(callClockSeconds) || 30,
        timeBankMode,
        singleSeconds: Number(singleSeconds) || 30,
        preflopSeconds: Number(preflopSeconds) || 20,
        postflopSplitStreet: !!postflopSplitStreet,
        postflopSeconds: Number(postflopSeconds) || 40,
        flopSeconds: Number(flopSeconds) || 40,
        turnSeconds: Number(turnSeconds) || 40,
        riverSeconds: Number(riverSeconds) || 40,
        initialTimeBanks: Math.max(0, Number(initialTimeBanks) || 0),
        timeBankAddSeconds: Number(timeBankAddSeconds) || 30,
        addOnRules: addOnRules.map((r) => ({
          id: r.id || String(Math.random()),
          triggerType: r.triggerType || 'level',
          triggerValue: Number(r.triggerValue) || 1,
          chips: Number(r.chips) || 1,
        })),
      },
    });
  };

  const renderIndianPokerAdvancedSettings = () => (
    <div className="space-y-3">
      {/* 1. Deck & Jokers */}
      <div className="rounded-lg border border-[#2a2f37] bg-[#12161c] p-3 space-y-3">
        <div className="text-xs font-semibold text-white">1. Deck &amp; Jokers</div>
        <div>
          <label className="text-[11px] text-slate-400 block mb-1.5">Deck Type</label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {[
              { id: 'standard_52', label: 'Standard 52-Card (2–Ace high)' },
              { id: 'short_20', label: '20-Card Short Deck (Two sets of 1–10, Ace = 1 low)' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => updateIpConfig({ deckType: opt.id })}
                className={`px-3 py-2 rounded-lg border text-xs font-semibold text-left cursor-pointer transition-colors ${
                  ipConfig.deckType === opt.id
                    ? 'border-emerald-500/70 bg-emerald-950/50 text-white'
                    : 'border-[#2a2f37] bg-[#1c2026] text-slate-300 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="text-[11px] text-slate-400 block mb-1.5">Jokers</label>
          <div className="grid grid-cols-3 gap-1.5">
            {[
              { id: 'off', label: 'Off' },
              { id: 'highest', label: 'Highest Card' },
              { id: 'lowest', label: 'Lowest Card (0)' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => updateIpConfig({ jokers: opt.id })}
                className={`px-2.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                  ipConfig.jokers === opt.id
                    ? 'border-emerald-500/70 bg-emerald-950/50 text-white'
                    : 'border-[#2a2f37] bg-[#1c2026] text-slate-300 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 2. Top-Card Fold Penalty */}
      <div className="rounded-lg border border-[#2a2f37] bg-[#12161c] p-3 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-white">2. Top-Card Fold Penalty</div>
            <div className="text-[11px] text-slate-400">
              Triggers when folding the highest card ({ipConfig.jokers === 'highest' ? 'Joker' : ipConfig.deckType === 'short_20' ? '10' : 'Ace'})
            </div>
          </div>
          <div className="inline-flex rounded-lg bg-[#1c2026] p-0.5 border border-[#2a2f37] shrink-0">
            {[
              { id: false, label: 'Off' },
              { id: true, label: 'On' },
            ].map((opt) => (
              <button
                key={String(opt.id)}
                type="button"
                onClick={() => updateIpConfig({ foldPenaltyEnabled: opt.id })}
                className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                  ipConfig.foldPenaltyEnabled === opt.id ? 'bg-[#4a5a4a] text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        {ipConfig.foldPenaltyEnabled && (
          <div className="space-y-3 pt-2 border-t border-[#2a2f37]/70">
            <div>
              <label className="text-[11px] text-slate-400 block mb-1.5">Penalty Amount</label>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg bg-[#1c2026] p-0.5 border border-[#2a2f37]">
                  <button
                    type="button"
                    onClick={() => updateIpConfig({ foldPenaltyMode: 'multiplier' })}
                    className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                      ipConfig.foldPenaltyMode === 'multiplier' ? 'bg-[#4a5a4a] text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Ante Multiplier
                  </button>
                  <button
                    type="button"
                    onClick={() => updateIpConfig({ foldPenaltyMode: 'fixed' })}
                    className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                      ipConfig.foldPenaltyMode === 'fixed' ? 'bg-[#4a5a4a] text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Fixed Chips
                  </button>
                </div>
                {ipConfig.foldPenaltyMode === 'multiplier' ? (
                  <div className="flex items-center gap-1.5">
                    {[5, 10].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => updateIpConfig({ foldPenaltyMultiplier: m })}
                        className={`px-2.5 py-1 rounded border text-xs font-mono font-semibold cursor-pointer ${
                          Number(ipConfig.foldPenaltyMultiplier) === m
                            ? 'border-amber-500/70 bg-amber-950/40 text-amber-200'
                            : 'border-[#2a2f37] bg-[#1c2026] text-slate-300'
                        }`}
                      >
                        {m}× Ante
                      </button>
                    ))}
                    <input
                      type="number"
                      min="1"
                      value={ipConfig.foldPenaltyMultiplier}
                      onChange={(e) => updateIpConfig({ foldPenaltyMultiplier: Math.max(1, Number(e.target.value) || 1) })}
                      className="w-16 rounded-md bg-[#1e2227] border border-[#2a2f37] px-2 py-1 text-white text-xs font-mono text-center"
                    />
                    <span className="text-[11px] text-slate-400">× Ante</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5">
                    {sym && <span className="text-xs text-slate-400">{sym}</span>}
                    <input
                      type="number"
                      min="1"
                      value={ipConfig.foldPenaltyFixed}
                      onChange={(e) => updateIpConfig({ foldPenaltyFixed: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-24 rounded-md bg-[#1e2227] border border-[#2a2f37] px-2.5 py-1 text-white text-xs font-mono"
                    />
                    <span className="text-[11px] text-slate-400">chips</span>
                  </div>
                )}
              </div>
            </div>
            <div>
              <label className="text-[11px] text-slate-400 block mb-1.5">Penalty Destination</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {[
                  { id: 'rollover', label: 'Roll Over to Next Pot', sub: 'Best for multi-way games' },
                  { id: 'direct', label: 'Direct to Remaining Players', sub: 'Split among active players; best for heads-up' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateIpConfig({ foldPenaltyDestination: opt.id })}
                    className={`px-3 py-2 rounded-lg border text-left cursor-pointer transition-colors ${
                      ipConfig.foldPenaltyDestination === opt.id
                        ? 'border-emerald-500/70 bg-emerald-950/50 text-white'
                        : 'border-[#2a2f37] bg-[#1c2026] text-slate-300 hover:text-white'
                    }`}
                  >
                    <div className="text-xs font-semibold">{opt.label}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{opt.sub}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3. Tie-Breaker Resolution */}
      <div className="rounded-lg border border-[#2a2f37] bg-[#12161c] p-3 space-y-2">
        <div className="text-xs font-semibold text-white">3. Tie-Breaker Resolution</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
          {[
            { id: 'split', label: 'Split Pot', sub: 'Even chop (default)' },
            { id: 'rollover', label: 'Roll-Over Pot', sub: 'Stays in center for next hand' },
            ...(ipConfig.deckType === 'short_20' ? [] : [{ id: 'suit_rank', label: 'Suit Ranking', sub: '♠ > ♥ > ♦ > ♣' }]),
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => updateIpConfig({ tieBreaker: opt.id })}
              className={`px-3 py-2 rounded-lg border text-left cursor-pointer transition-colors ${
                ipConfig.tieBreaker === opt.id
                  ? 'border-emerald-500/70 bg-emerald-950/50 text-white'
                  : 'border-[#2a2f37] bg-[#1c2026] text-slate-300 hover:text-white'
              }`}
            >
              <div className="text-xs font-semibold">{opt.label}</div>
              <div className="text-[11px] text-slate-400 mt-0.5">{opt.sub}</div>
            </button>
          ))}
        </div>
      </div>

      {/* 4. Heads-Up Adjustments */}
      <div className="rounded-lg border border-[#2a2f37] bg-[#12161c] p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-white">4. Heads-Up Adjustments (Tournament &amp; 2-Player Cash)</div>
            <div className="text-[11px] text-slate-400">
              Auto-switch when table starts with or drops to 2 players
            </div>
          </div>
          <div className="inline-flex rounded-lg bg-[#1c2026] p-0.5 border border-[#2a2f37] shrink-0">
            {[
              { id: false, label: 'Off' },
              { id: true, label: 'On' },
            ].map((opt) => (
              <button
                key={String(opt.id)}
                type="button"
                onClick={() => updateIpConfig({ headsUpAutoSwitch: opt.id })}
                className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                  ipConfig.headsUpAutoSwitch === opt.id ? 'bg-[#4a5a4a] text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        <div className="text-[11px] text-slate-400 space-y-1 pl-1">
          <div>• Forced Bet Mode: Switch from Universal Ante to Button Blind (dealer posts 1× ante, non-dealer acts first for free).</div>
          <div>• Penalty Payout: Automatically switch fold penalty destination to Direct to Opponent.</div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-5xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#2a2f37] bg-[#1e2227] p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-semibold text-white">Structure setup</h2>
            <HelpHover sections={[
              { title: 'Tournament vs Cash', body: 'Tournament: blinds rise on a schedule (set below), players are eliminated when they bust, and one player ends up with all the chips. Cash: blinds stay fixed, players can rebuy or cash out any time.' },
              { title: 'Game type', body: 'No Limit – bet or raise any amount up to your stack. Pot Limit – max raise is the size of the pot. Fixed Limit – bets are fixed sizes (small bet before the river, big bet after); set max raises per street.' },
              { title: 'Players & stacks', body: 'Add 2–10 players. "Set all stacks" applies one starting amount to everyone. Tournament stacks default to 200 × the smallest chip; cash defaults to 100 × the big blind.' },
              { title: 'Chip denominations', body: 'Tournament only. Bets and raises must be makeable with these chips. The blind schedule auto-generates from the lowest chip.' },
              { title: 'Blind schedule', body: 'Each level has its own blinds and optional ante. Add timed breaks between levels. A break can include a chip race.' },
              { title: 'Ante', body: 'No ante – no forced bet beyond the blinds. Traditional – every player posts a set ante each hand. Big blind ante (BBA) – the big blind posts an extra bet equal to the BB for the whole table.' },
              { title: 'Level timing', body: 'Minutes – levels and breaks advance on a countdown. Hands – a level lasts N completed hands. Orbits – a level lasts N button orbits.' },
            ]} />
          </div>
          <button onClick={() => setShowStructures(true)} className="flex items-center gap-1.5 rounded-md bg-[#2a2f37] hover:bg-[#363c45] text-slate-300 text-sm px-3 py-1.5 cursor-pointer">
            <FolderOpen size={15} /> Saved structures
          </button>
          {onClose && (
            <button onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer"><X size={20} /></button>
          )}
        </div>
        {/* Session Name (Optional) */}
        <div className="mb-4">
          <label className="text-xs text-slate-300 font-semibold block mb-1">Session Name (Optional)</label>
          <input
            type="text"
            value={sessionName}
            onChange={(e) => setSessionName(e.target.value)}
            placeholder="e.g. Friday Night Game"
            className="w-full rounded-lg bg-[#15181d] border border-[#2a2f37] px-3.5 py-2 text-white text-sm focus:outline-none focus:border-[#4a5a4a] placeholder:text-slate-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-4 mb-5">
          <div className="flex rounded-lg border border-[#2a2f37] overflow-hidden">
            <button onClick={() => handleModeChange('tournament')} disabled={isAoFVariant} title={isAoFVariant ? 'All-In or Fold is a cash game only' : undefined} className={`px-4 py-2 text-sm cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${mode === 'tournament' ? 'bg-[#4a5a4a] text-white' : 'bg-[#15181d] text-slate-300'}`}>Tournament</button>
            <button onClick={() => handleModeChange('cash')} className={`px-4 py-2 text-sm cursor-pointer ${mode === 'cash' ? 'bg-[#4a5a4a] text-white' : 'bg-[#15181d] text-slate-300'}`}>Cash</button>
          </div>
          <select
            value={variant}
            onChange={(e) => handleVariantChange(e.target.value)}
            className="rounded-lg border border-[#2a2f37] bg-[#15181d] px-3 py-2 text-sm text-white cursor-pointer"
          >
            {isGoMode ? (
              <>
                {GO_MODE_VARIANTS.map((v) => (
                  <option key={v.id} value={v.id}>{v.label}</option>
                ))}
                {!GO_MODE_VARIANTS.some((v) => v.id === variant) && (
                  <option value={variant}>{degenVariantLabels[variant] || variant}</option>
                )}
              </>
            ) : (
              <>
                <option value="nlh">NLH</option>
                <option value="plo">PLO</option>
                <option value="short_deck">Short Deck</option>
                <option value="pineapple">Pineapple</option>
                <option value="crazy_pineapple">Crazy Pineapple</option>
                <option value="lazy_pineapple">Lazy Pineapple</option>
                <option value="super_holdem">Super Hold 'Em</option>
                <option value="plo5">PLO5</option>
                <option value="plo6">PLO6</option>
                <option value="plo8">PLO8</option>
                {degenVariantLabels[variant] && !['nlh', 'plo', 'short_deck', 'pineapple', 'crazy_pineapple', 'lazy_pineapple', 'super_holdem', 'plo5', 'plo6', 'plo8', 'bomb_pot', 'double_board_bomb_pot'].includes(variant) && (
                  <option value={variant}>{degenVariantLabels[variant]}</option>
                )}
              </>
            )}
          </select>
          {isCash && (
            <>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400">Currency</span>
                <input value={currency} onChange={(e) => setCurrency(e.target.value)} placeholder="$" className="w-16 rounded-md bg-[#15181d] border border-[#2a2f37] px-3 py-2 text-white text-sm" />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400">Button</span>
                <select
                  value={firstButton}
                  onChange={(e) => setFirstButton(e.target.value)}
                  className="rounded-lg border border-[#2a2f37] bg-[#15181d] px-3 py-2 text-sm text-white"
                >
                  <option value="random">Random</option>
                  {players.map((p, i) => (
                    <option key={p.seat} value={p.seat}>
                      Player {i + 1}{p.name ? ` (${p.name})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}
        </div>

        {/* CASH MODE: Keep existing non-collapsible layout unchanged */}
        {isCash && (
          <>
            {isGoMode && (
              <div className="space-y-3 p-3 mb-4 rounded-xl border border-amber-500/30 bg-amber-950/20">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <span className="text-xs font-bold text-amber-200">
                    Stack Approximation
                  </span>
                  <div className="flex items-center gap-2">
                    <select
                      value={stackRounding || getDefaultStackRounding(smallBlind)}
                      onChange={(e) => setStackRounding(e.target.value === 'exact' ? 'exact' : Number(e.target.value))}
                      className="rounded-lg border border-amber-500/40 bg-[#15181d] px-3 py-1.5 text-xs font-bold text-white"
                    >
                      {ROUNDING_OPTIONS.map((opt) => {
                        const disabled = isRoundingOptionDisabled(opt.value, smallBlind);
                        return (
                          <option key={opt.value} value={opt.value} disabled={disabled}>
                            {opt.label} {disabled ? '(Disabled)' : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>
                <div className="border-t border-amber-500/20 pt-2.5 text-[11px] text-slate-400 leading-relaxed">
                  Every turn opens behind a hold-to-open handoff screen. Each player can add a 3-digit hole-card PIN from
                  <span className="text-amber-200 font-bold"> Settings</span> during the game (off by default).
                </div>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3 mb-4">
              <div className="flex items-center gap-3">
                <span className="text-sm text-slate-400">Players</span>
                <button onClick={() => adjustSeats(-1)} className="rounded-md bg-[#2a2f37] p-1.5 text-white hover:bg-[#363c45] cursor-pointer"><Minus size={16} /></button>
                <span className="w-8 text-center text-white font-medium">{seatCount}</span>
                <button onClick={() => adjustSeats(1)} className="rounded-md bg-[#2a2f37] p-1.5 text-white hover:bg-[#363c45] cursor-pointer"><Plus size={16} /></button>
                <span className="text-[11px] text-slate-500">active players at table</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 ml-auto">
                <span className="text-xs text-slate-400">Set all stacks</span>
                <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer" title="Multiply blinds, antes and stacks by 1,000 (shown as K/M)">
                  <input type="checkbox" checked={x1000} onChange={(e) => handleScale1000(e.target.checked)} className="accent-amber-400" />
                  ×1,000
                </label>
                {stackUnit && <span className="text-xs text-slate-400">{stackUnit}</span>}
                <input
                  type="text"
                  inputMode="decimal"
                  value={bulkStack}
                  onChange={(e) => setBulkStack(e.target.value)}
                  placeholder={!isBlindFreeVariant && stackInBB ? '100' : dispChips(isBlindFreeVariant ? (effAnteBomb > 0 ? 100 * effAnteBomb : 100) : 100 * effBB)}
                  className="w-24 rounded-md bg-[#15181d] border border-[#2a2f37] px-3 py-1.5 text-white text-sm text-left font-mono"
                />
                <button onClick={applyBulk} className="rounded-md bg-[#4a5a4a] hover:bg-[#5a6a5a] text-white text-sm px-3 py-1.5 cursor-pointer">Apply to all</button>
                {!isBlindFreeVariant && !isAoFVariant && (
                  <>
                    <div className="flex items-center gap-1">
                      {[25, 50, 100, 150, 200].map((bbPreset) => (
                        <button
                          key={bbPreset}
                          type="button"
                          onClick={() => applyQuickBB(bbPreset)}
                          title={`Set all stacks to ${bbPreset} BB`}
                          className="px-2 py-1.5 rounded-md bg-[#15181d] hover:bg-[#2a2f37] border border-[#2a2f37] text-[11px] font-mono font-semibold text-slate-300 hover:text-white cursor-pointer transition-colors"
                        >
                          {bbPreset}BB
                        </button>
                      ))}
                    </div>
                    <div className="inline-flex rounded-lg bg-[#15181d] p-0.5 border border-[#2a2f37]">
                      <button
                        type="button"
                        onClick={() => handleStackUnitChange(false)}
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                          !stackInBB ? 'bg-[#4a5a4a] text-white' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Chips
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStackUnitChange(true)}
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                          stackInBB ? 'bg-[#4a5a4a] text-white' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        BB
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
            {isCash && (
              <datalist id="player-profile-names">
                {listProfiles().map((prof) => (<option key={prof.id} value={prof.name} />))}
              </datalist>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-5">
              {players.map((p, i) => (
                <div key={i} className="rounded-lg border p-3 border-[#2a2f37] bg-[#15181d]">
                  <div className="flex items-center justify-between mb-2">
                    <div className="text-xs text-slate-400 font-medium">Player {i + 1}</div>
                    {players.length > 2 && (
                      <button
                        type="button"
                        onClick={() => removePlayer(i)}
                        className="text-slate-500 hover:text-rose-400 p-1 rounded cursor-pointer transition-colors"
                        title="Remove player"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                  <input
                    value={p.name}
                    list={isCash ? 'player-profile-names' : undefined}
                    onChange={(e) => {
                      const nm = e.target.value;
                      updatePlayer(i, 'name', nm);
                      if (isCash) {
                        const prof = findProfile(nm);
                        if (prof && (!p.stack || !p.notes)) {
                          setPlayers((prev) => prev.map((x, xi) => {
                            if (xi !== i) return x;
                            const nx = { ...x };
                            if (!x.stack && prof.usualBuyIn !== '' && prof.usualBuyIn != null) nx.stack = String(prof.usualBuyIn);
                            if (!x.notes && prof.notes) nx.notes = prof.notes;
                            return nx;
                          }));
                        }
                      }
                    }}
                    placeholder={`Player ${p.seat || (i + 1)}`}
                    className="w-full rounded-md bg-[#1e2227] border border-[#2a2f37] px-3 py-2 text-white text-sm mb-2 focus:outline-none focus:border-[#4a5a4a] placeholder:text-slate-500"
                  />
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500">Stack</span>
                    {stackUnit && <span className="text-xs text-slate-400">{stackUnit}</span>}
                    <input
                      type="text"
                      inputMode="decimal"
                      value={p.stack}
                      onChange={(e) => updatePlayer(i, 'stack', e.target.value)}
                      placeholder={!isBlindFreeVariant && stackInBB ? '100' : dispChips(isBlindFreeVariant ? (effAnteBomb > 0 ? 100 * effAnteBomb : 100) : 100 * effBB)}
                      className="flex-1 rounded-md bg-[#1e2227] border border-[#2a2f37] px-3 py-2 text-white text-sm focus:outline-none focus:border-[#4a5a4a] placeholder:text-slate-500 font-mono"
                    />
                  </div>
                  {isCash && (
                    <textarea
                      value={p.notes || ''}
                      onChange={(e) => updatePlayer(i, 'notes', e.target.value)}
                      placeholder="Notes (e.g. calls down light, hates straddles)…"
                      rows={2}
                      className="w-full rounded-md bg-[#1e2227] border border-[#2a2f37] px-3 py-2 text-white text-sm mt-2 focus:outline-none focus:border-[#4a5a4a] placeholder:text-slate-500 resize-y"
                    />
                  )}
                </div>
              ))}
            </div>
            {players.length < 10 && (
              <div className="mb-5">
                <button
                  type="button"
                  onClick={() => adjustSeats(1)}
                  className="px-3.5 py-2 rounded-lg border border-dashed border-[#2a2f37] hover:border-emerald-500/50 bg-[#15181d] hover:bg-[#1a2027] text-xs font-semibold text-emerald-400 flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Plus size={14} /> Add Player ({players.length + 1} of 10)
                </button>
              </div>
            )}
            {isIndianPoker ? (
              <div className="flex flex-wrap items-end gap-3 mb-4">
                <div className="flex-1 min-w-[160px]">
                  <label className="text-xs text-amber-300 font-semibold block mb-1">
                    Ante {sym && `(${sym})`}
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={anteAmount !== '' && anteAmount != null ? anteAmount : '0'}
                    onChange={(e) => setAnteAmount(e.target.value)}
                    placeholder="0"
                    className="w-full rounded-md bg-[#15181d] border border-amber-500/40 px-3 py-2 text-white text-sm focus:border-amber-400"
                  />
                  <span className="text-[11px] text-slate-400 block mt-1">
                    Each player posts {sym}{anteAmount || '0'} ante before the forehead lift (enter 0 for no ante). Single betting round; no blinds or straddles.
                  </span>
                </div>
              </div>
            ) : isBombVariant ? (
              <div className="flex flex-wrap items-end gap-3 mb-4">
                <div className="flex-1 min-w-[160px]">
                  <label className="text-xs text-amber-300 font-semibold block mb-1">
                    Ante (per player) {sym && `(${sym})`}
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={anteAmount !== '' ? anteAmount : '5'}
                    onChange={(e) => setAnteAmount(e.target.value)}
                    placeholder="5"
                    className="w-full rounded-md bg-[#15181d] border border-amber-500/40 px-3 py-2 text-white text-sm focus:border-amber-400"
                  />
                  <span className="text-[11px] text-slate-400 block mt-1">
                    Every player pays {sym}{anteAmount || '5'} to enter each bomb pot. No small/big blinds; action starts on the flop{isDoubleBombVariant ? ' with 2 boards' : ''}.
                  </span>
                </div>
              </div>
            ) : isShortDeck ? (
              <div className="flex flex-wrap items-end gap-3 mb-4">
                <div className="flex-1 min-w-[120px]">
                  <label className="text-xs text-amber-300 font-semibold block mb-1">Small blind / ante {sym && `(${sym})`}</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={smallBlind !== '' ? smallBlind : '1'}
                    onChange={(e) => { setSmallBlind(e.target.value); setCashBlindsTouched(true); }}
                    placeholder="1"
                    className="w-full rounded-md bg-[#15181d] border border-amber-500/40 px-3 py-2 text-white text-sm focus:border-amber-400"
                  />
                </div>
                <div className="flex-1 min-w-[120px]">
                  <label className="text-xs text-amber-300 font-semibold block mb-1">Big blind / BTN total {sym && `(${sym})`}</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={bigBlind !== '' ? bigBlind : String((Number(smallBlind) || 1) * 2)}
                    onChange={(e) => { setBigBlind(e.target.value); setCashBlindsTouched(true); }}
                    placeholder={String((Number(smallBlind) || 1) * 2)}
                    className="w-full rounded-md bg-[#15181d] border border-amber-500/40 px-3 py-2 text-white text-sm focus:border-amber-400"
                  />
                </div>
                <div className="w-full">
                  <span className="text-[11px] text-slate-400 block">
                    Everyone posts the small blind as an ante; the button posts the big blind in total. Action starts left of the button.
                  </span>
                </div>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-end gap-3 mb-4">
                  <div className="flex-1 min-w-[120px]">
                    <label className="text-xs text-slate-400 block mb-1">{gameType === 'fl' ? 'Small bet' : 'Small blind'}</label>
                    <input type="text" inputMode="decimal" value={gameType === 'fl' ? smallBet : smallBlind} onChange={(e) => { if (gameType === 'fl') setSmallBet(e.target.value); else { setSmallBlind(e.target.value); setCashBlindsTouched(true); } }} className="w-full rounded-md bg-[#15181d] border border-[#2a2f37] px-3 py-2 text-white text-sm" />
                  </div>
                  <div className="flex-1 min-w-[120px]">
                    <label className="text-xs text-slate-400 block mb-1">{gameType === 'fl' ? 'Big bet' : 'Big blind'}</label>
                    <input type="text" inputMode="decimal" value={gameType === 'fl' ? bigBet : bigBlind} onChange={(e) => {
                      const v = e.target.value;
                      if (gameType === 'fl') {
                        setBigBet(v);
                      } else {
                        setBigBlind(v);
                        setCashBlindsTouched(true);
                        const parsedBB = parseAmount(v) ?? Number(v);
                        if (parsedBB && parsedBB > 0) {
                          if (!thirdBlindCustomized) setThirdBlind(parsedBB * 2);
                          if (!fourthBlindCustomized) setFourthBlind(parsedBB * 4);
                        }
                        if (anteType === 'traditional') setAnteAmount(suggestAnte(v));
                      }
                    }} className="w-full rounded-md bg-[#15181d] border border-[#2a2f37] px-3 py-2 text-white text-sm" />
                  </div>
                  {(anteType === 'three_blinds' || anteType === 'four_blinds') && (
                    <div className="flex-1 min-w-[120px]">
                      <label className="text-xs text-amber-300 font-semibold block mb-1">Third blind</label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={thirdBlind}
                        onChange={(e) => {
                          setThirdBlind(e.target.value);
                          setThirdBlindCustomized(true);
                        }}
                        placeholder={String((parseAmount(bigBlind) ?? Number(bigBlind) ?? 2) * 2)}
                        className="w-full rounded-md bg-[#15181d] border border-amber-500/40 px-3 py-2 text-white text-sm focus:border-amber-400"
                      />
                    </div>
                  )}
                  {anteType === 'four_blinds' && (
                    <div className="flex-1 min-w-[120px]">
                      <label className="text-xs text-amber-300 font-semibold block mb-1">Fourth blind</label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={fourthBlind}
                        onChange={(e) => {
                          setFourthBlind(e.target.value);
                          setFourthBlindCustomized(true);
                        }}
                        placeholder={String((parseAmount(bigBlind) ?? Number(bigBlind) ?? 2) * 4)}
                        className="w-full rounded-md bg-[#15181d] border border-amber-500/40 px-3 py-2 text-white text-sm focus:border-amber-400"
                      />
                    </div>
                  )}
                  {!isAoFVariant && (
                  <div className="min-w-[160px] flex-1">
                    <label className="text-xs text-slate-400 block mb-1">Ante / Blind Structure</label>
                    <select
                      value={anteType}
                      onChange={(e) => {
                        const t = e.target.value;
                        setAnteType(t);
                        const bbVal = parseAmount(bigBlind) ?? Number(bigBlind) ?? 2;
                        if (t === 'three_blinds') {
                          if (!thirdBlindCustomized || Number(thirdBlind) === 5 || Number(thirdBlind) === 0) {
                            setThirdBlind(bbVal * 2);
                          }
                        } else if (t === 'four_blinds') {
                          if (!thirdBlindCustomized || Number(thirdBlind) === 5 || Number(thirdBlind) === 0) {
                            setThirdBlind(bbVal * 2);
                          }
                          if (!fourthBlindCustomized || Number(fourthBlind) === 10 || Number(fourthBlind) === 0) {
                            setFourthBlind(bbVal * 4);
                          }
                        }
                        if (t === 'traditional') setAnteAmount(suggestAnte(bigBlind));
                        else if (t === 'bba' || t === 'btn_ante') setAnteAmount(Number(bigBlind));
                        else if (t === 'sb_half_ante') setAnteAmount(Math.max(1, Math.round(Number(bigBlind) * 0.5)));
                        else setAnteAmount(0);
                      }}
                      className="w-full rounded-md bg-[#15181d] border border-[#2a2f37] px-3 py-2 text-white text-sm"
                    >
                      <option value="none">No ante</option>
                      <option value="traditional">Traditional ante</option>
                      <option value="bba">Big blind ante (BBA)</option>
                      <option value="sb_half_ante">Big blind half ante (0.5 BB)</option>
                      <option value="btn_ante">Button ante (BTN 1 BB)</option>
                      <option value="three_blinds">3 blinds</option>
                      <option value="four_blinds">4 blinds</option>
                    </select>
                  </div>
                  )}
                  {!isAoFVariant && anteType !== 'three_blinds' && anteType !== 'four_blinds' && (
                    <div className="flex-1 min-w-[120px]">
                      <label className="text-xs text-slate-400 block mb-1">Ante amount</label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={anteAmount}
                        disabled={anteType === 'none' || isBBA || isBtnAnte || isSBHalfAnte}
                        onChange={(e) => setAnteAmount(e.target.value)}
                        className="w-full rounded-md bg-[#15181d] border border-[#2a2f37] px-3 py-2 text-white text-sm disabled:opacity-40"
                      />
                      {isBBA && <div className="text-[10px] text-slate-500 mt-1">= 1 BB ({effBB}) for table</div>}
                      {isBtnAnte && <div className="text-[10px] text-emerald-400/80 mt-1">= 1 BB ({effBB}) paid by BTN</div>}
                      {isSBHalfAnte && <div className="text-[10px] text-amber-400/80 mt-1">= 0.5 BB ({Math.max(1, Math.round(effBB * 0.5))}) paid by BB</div>}
                    </div>
                  )}
                </div>
                {anteType === 'bba' && (
                  <div className="rounded-lg border border-[#2a2f37] bg-[#12161c] p-3 mb-4 space-y-2">
                    <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-200">
                      <input
                        type="checkbox"
                        checked={sbHalfAnteShortHanded}
                        onChange={(e) => setSbHalfAnteShortHanded(e.target.checked)}
                        className="w-4 h-4 rounded border-[#2a2f37] bg-[#1e2227] accent-emerald-500 cursor-pointer"
                      />
                      <span>Short-handed BBA reduction (BB pays 0.5 BB ante for table when fewer than X players remain)</span>
                    </label>
                    {sbHalfAnteShortHanded && (
                      <div className="flex flex-wrap items-center gap-2 pl-6 pt-1 text-xs text-slate-400">
                        <span>When remaining players are fewer than:</span>
                        <input
                          type="number"
                          min="2"
                          max="10"
                          value={shortHandedThreshold}
                          onChange={(e) => setShortHandedThreshold(Math.max(2, Math.min(10, Number(e.target.value) || 5)))}
                          className="w-16 rounded bg-[#1e2227] border border-[#2a2f37] px-2 py-1 text-white font-semibold text-center text-xs"
                        />
                        <span className="text-[11px] text-slate-500">
                          (Default: 5 — if less than {shortHandedThreshold} players remain, BB pays 1/2 ante instead of full BBA)
                        </span>
                      </div>
                    )}
                    <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-200 pt-1 border-t border-[#2a2f37]/60">
                      <input
                        type="checkbox"
                        checked={bbaEarlyHalfAnte}
                        onChange={(e) => setBbaEarlyHalfAnte(e.target.checked)}
                        className="w-4 h-4 rounded border-[#2a2f37] bg-[#1e2227] accent-emerald-500 cursor-pointer"
                      />
                      <span>Early level no BBA (no ante through level X)</span>
                    </label>
                    {bbaEarlyHalfAnte && (
                      <div className="flex flex-wrap items-center gap-2 pl-6 pt-1 text-xs text-slate-400">
                        <span>No ante through level:</span>
                        <input
                          type="number"
                          min="1"
                          max="20"
                          value={bbaEarlyHalfAnteLevel}
                          onChange={(e) => setBbaEarlyHalfAnteLevel(Math.max(1, Number(e.target.value) || 2))}
                          className="w-16 rounded bg-[#1e2227] border border-[#2a2f37] px-2 py-1 text-white font-semibold text-center text-xs"
                        />
                        <span className="text-[11px] text-slate-500">
                          (No ante for levels 1 to {bbaEarlyHalfAnteLevel}; full 1 BB ante starts on level {Number(bbaEarlyHalfAnteLevel) + 1})
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
            {!isBlindFreeVariant && gameType === 'fl' && (
              <div className="flex items-center gap-3 mb-4">
                <label className="text-xs text-slate-400 whitespace-nowrap">Max raises / street</label>
                <input type="number" min="1" value={flMaxRaises} onChange={(e) => setFlMaxRaises(e.target.value)} className="w-20 rounded-md bg-[#15181d] border border-[#2a2f37] px-3 py-2 text-white text-sm" />
                <span className="text-[11px] text-slate-500">e.g. 3 – 4-bet is the cap</span>
              </div>
            )}
            {!isBlindFreeVariant && !isShortDeck && !isAoFVariant && (
              <div className="rounded-lg border border-[#2a2f37] bg-[#15181d] p-3 mb-4 space-y-2.5">
                <div className="text-xs font-semibold text-slate-300">Straddle Settings</div>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-slate-400 whitespace-nowrap">Straddle</span>
                  <div className="flex gap-1 flex-wrap">
                    {[['none', 'No straddle'], ['utg', 'Straddle (UTG)'], ['mississippi', 'Mississippi']].map(([val, lbl]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => { setStraddleType(val); setAllowStraddle(val !== 'none'); }}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-semibold border cursor-pointer transition-colors ${
                          straddleType === val
                            ? 'bg-amber-600/30 border-amber-500 text-amber-200'
                            : 'bg-[#1c2026] border-[#2a2f37] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
                <ToggleRow label="Allow re-straddle" checked={allowMultiStraddle} onChange={setAllowMultiStraddle} disabled={straddleType === 'none'} />
              </div>
            )}
            {isIndianPoker && (
              <CollapsibleSection
                title="Advanced"
                subtitle="Deck & shuffle, top-card penalty, tie-breaker & heads-up rules"
                isOpen={openSections.advanced}
                onToggle={() => toggleSection('advanced')}
              >
                {renderIndianPokerAdvancedSettings()}
              </CollapsibleSection>
            )}
          </>
        )}

        {/* TOURNAMENT MODE: 4 independent collapsible sections */}
        {!isCash && (() => {
          const occupiedPlayersList = players.filter((p) => p.occupied);
          const activePlayerCount = occupiedPlayersList.length;

          const effBuyIn = Number(buyIn) || 50;
          const currentStartingChips = Math.round(Number(players[0]?.stack) || (stackInBB ? 100 * bb : (parseAmount(bulkStack) || 100 * bb)) || 10000);
          const dynamicRebuyPrice = rebuyPrice !== '' ? rebuyPrice : effBuyIn;
          const dynamicRebuyChips = rebuyChips !== '' ? rebuyChips : currentStartingChips;
          const dynamicAddOnPrice = addOnPrice !== '' ? addOnPrice : effBuyIn;
          const dynamicAddOnChips = addOnChips !== '' ? addOnChips : Math.round(currentStartingChips * 1.5);
          const dynamicStackCapAmount = rebuyStackCapAmount !== '' ? rebuyStackCapAmount : currentStartingChips;

          const validDenoms = chipDenoms.map(Number).filter((d) => d > 0);
          const lowestChip = validDenoms.length ? Math.min(...validDenoms) : 25;
          const firstSchedBB = schedule?.[0]?.bigBlind
            ? (parseAmount(schedule[0].bigBlind) ?? Number(schedule[0].bigBlind))
            : (lowestChip * 2);
          const bulkParsed = parseAmount(bulkStack);
          const resolveSeatStack = (p) => {
            let s = parseAmount(p.stack);
            if (s == null && p.stack !== '') s = Number(p.stack);
            const blank = s == null || Number.isNaN(s) || s <= 0;
            if (!blank) {
              return (!isBlindFreeVariant && stackInBB) ? s * (firstSchedBB || lowestChip * 2) : s;
            }
            if (bulkParsed && bulkParsed > 0) {
              return (!isBlindFreeVariant && stackInBB) ? bulkParsed * (firstSchedBB || lowestChip * 2) : bulkParsed;
            }
            return 100 * (firstSchedBB || lowestChip * 2);
          };
          const seatStacks = occupiedPlayersList.map(resolveSeatStack);
          const totalChipsInPlay = seatStacks.reduce((acc, v) => acc + v, 0);
          const estStartingStack = activePlayerCount > 0 ? (totalChipsInPlay / activePlayerCount) : (200 * lowestChip);
          const minLevelUnit = levelMethod === 'minutes' ? 3 : levelMethod === 'hands' ? 2 : 1;
          const genLevelDurationUnits = Math.max(minLevelUnit, Number(levelValue) || LEVEL_PRESETS[levelMethod]);
          const safeDesiredMinutes = Math.max(30, Number(desiredDurationMinutes) || 180);
          const safeDesiredHands = Math.max(10, Number(desiredTotalHands) || 150);
          const safeDesiredOrbits = Math.max(3, Number(desiredTotalOrbits) || 20);
          const genDesiredUnits = levelMethod === 'minutes'
            ? safeDesiredMinutes
            : levelMethod === 'hands'
            ? safeDesiredHands
            : safeDesiredOrbits;

          const rawPlanSchedule = generateBlindSchedule({
            lowestChip,
            startingStack: estStartingStack,
            levelDurationMinutes: genLevelDurationUnits,
            breakDurationMinutes: levelMethod === 'minutes' ? (Number(breakDurationMinutes) || 10) : 0,
            breakEveryLevels: Number(breakEveryLevels) || 4,
            desiredMinutes: genDesiredUnits,
            colorUpBreaksOnly,
            chipDenominations: chipDenoms,
            speed: generatorSpeed,
            anteType,
            bombPot: isBlindFreeVariant,
          });
          const planSchedule = rawPlanSchedule
            .filter((item) => !isGoMode || (item.type !== 'break' && item.type !== 'color_up'))
            .map((item) => {
              if (item.type === 'break' || item.type === 'color_up') {
                return { ...item, minutes: Number(breakDurationMinutes) || 10 };
              }
              return { ...item, minutes: levelMethod === 'minutes' ? genLevelDurationUnits : '' };
            });
          const planPlayLevels = planSchedule.filter((item) => item && item.type !== 'break' && item.type !== 'color_up');
          const planBreaks = planSchedule.filter((item) => item && (item.type === 'break' || item.type === 'color_up'));
          const planLastLevel = planPlayLevels[planPlayLevels.length - 1];
          const planFinishBB = planLastLevel
            ? ((parseAmount(planLastLevel.bigBlind) ?? Number(planLastLevel.bigBlind)) || 0)
            : 0;
          const planTotalMinutes = planSchedule.reduce(
            (sum, item) => sum + ((item.type === 'break' || item.type === 'color_up') ? (Number(item.minutes) || 10) : (Number(item.minutes) || genLevelDurationUnits)),
            0,
          );
          const planHours = Math.floor(planTotalMinutes / 60);
          const planMins = planTotalMinutes % 60;
          const planFinishFormatted = levelMethod === 'minutes'
            ? (planHours > 0 ? `${planHours}h ${planMins}m` : `${planMins}m`)
            : levelMethod === 'hands'
            ? `${planPlayLevels.length * genLevelDurationUnits} hands`
            : `${planPlayLevels.length * genLevelDurationUnits} orbits`;
          const schedulePlan = {
            schedule: planSchedule,
            levelCount: planPlayLevels.length,
            breakCount: planBreaks.length,
            targetFinishLevel: Math.max(1, planPlayLevels.length),
            estFinishFormatted: planFinishFormatted,
            targetFinishBB: planFinishBB,
            targetFinishBBPercent: totalChipsInPlay > 0 ? Math.round((planFinishBB / totalChipsInPlay) * 1000) / 10 : 0,
            tooFewLevels: planPlayLevels.length < 3,
          };

          const buildPresetSchedule = (lowest, presetType) => {
            if (isBlindFreeVariant) return scaleSchedule(bombPotScheduleFor(lowest));
            return scaleSchedule(defaultScheduleFor(lowest, presetType, anteType));
          };

          const handleDenomsChange = (newDenoms) => {
            setChipDenoms(newDenoms);
            if (newDenoms.length > 0) {
              const lowest = Math.min(...newDenoms);
              setSchedule(buildPresetSchedule(lowest, defaultStructureType));
            }
          };

          const handleDefaultStructureChange = (nextType) => {
            setDefaultStructureType(nextType);
            setSchedule(buildPresetSchedule(lowestChip, nextType));
          };

          const handleGenerateBlindStructure = () => {
            setLevelValue(genLevelDurationUnits);
            setSchedule(scaleSchedule(schedulePlan.schedule));
          };

          const curDurMins = Number(desiredDurationMinutes) || 0;
          const curDurH = Math.floor(curDurMins / 60);
          const curDurM = curDurMins % 60;

          const sched = strippedSchedule;
          let playMinutes = 0;
          let breakMinutes = 0;
          let levelCount = 0;
          const defVal = Number(levelValue) > 0 ? Number(levelValue) : 15;

          sched.forEach((item) => {
            if (item.type === 'break' || item.type === 'color_up') {
              const isCol = Boolean(item.isColorUp || item.type === 'color_up' || (item.race && (item.race.retired || item.race.replacement)));
              const bMin = Number(item.minutes) || (isCol ? 2 : 10);
              breakMinutes += bMin;
            } else {
              levelCount++;
              const itemMin = Number(item.minutes);
              const lMin = (itemMin != null && itemMin > 0) ? itemMin : defVal;
              playMinutes += lMin;
            }
          });

          const fmtDuration = (totalM) => {
            const h = Math.floor(totalM / 60);
            const m = totalM % 60;
            if (h > 0 && m > 0) return `${h}h ${m}m`;
            if (h > 0) return `${h}h`;
            return `${m}m`;
          };

          const totalMinutes = playMinutes + breakMinutes;

          const STRUCTURE_BUTTON_STYLES = {
            balanced: {
              active: 'bg-emerald-600 border-emerald-400 text-white shadow-[0_0_10px_rgba(16,185,129,0.3)]',
              inactive: 'bg-[#15201c] border-emerald-500/40 text-emerald-200 hover:bg-emerald-950/60 hover:border-emerald-400/70',
              subActive: 'text-emerald-100',
              subInactive: 'text-emerald-300/70',
            },
            turbo: {
              active: 'bg-rose-600 border-rose-400 text-white shadow-[0_0_10px_rgba(225,29,72,0.35)]',
              inactive: 'bg-[#23151a] border-rose-500/40 text-rose-200 hover:bg-rose-950/60 hover:border-rose-400/70',
              subActive: 'text-rose-100',
              subInactive: 'text-rose-300/70',
            },
            deep: {
              active: 'bg-blue-600 border-blue-400 text-white shadow-[0_0_10px_rgba(37,99,235,0.35)]',
              inactive: 'bg-[#151c27] border-blue-500/40 text-blue-200 hover:bg-blue-950/60 hover:border-blue-400/70',
              subActive: 'text-blue-100',
              subInactive: 'text-blue-300/70',
            },
          };

          const formatLabelMap = {
            freezeout: 'Freezeout',
            reentry: 'Re-entry',
            rebuy: 'Re-buy',
            bounty: 'Bounty',
            'mystery bounty': 'Mystery Bounty',
          };

          return (
            <div className="mb-4">
              {/* 1. Players & Stacks */}
              <CollapsibleSection
                title="Players & Stacks"
                subtitle={`${activePlayerCount} of ${seatCount} seated · Starting stack ${Math.round(estStartingStack).toLocaleString()}`}
                isOpen={openSections.players}
                onToggle={() => toggleSection('players')}
              >
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-3">
                    <span className="text-sm text-slate-400">Seats</span>
                    <button type="button" onClick={() => adjustSeats(-1)} className="rounded-md bg-[#2a2f37] p-1.5 text-white hover:bg-[#363c45] cursor-pointer"><Minus size={16} /></button>
                    <span className="w-8 text-center text-white font-medium">{seatCount}</span>
                    <button type="button" onClick={() => adjustSeats(1)} className="rounded-md bg-[#2a2f37] p-1.5 text-white hover:bg-[#363c45] cursor-pointer"><Plus size={16} /></button>
                    <span className="text-[11px] text-slate-500">table size – empty seats stay open</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 ml-auto">
                    <span className="text-xs text-slate-400">Set all stacks</span>
                <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer" title="Multiply blinds, antes and stacks by 1,000 (shown as K/M)">
                  <input type="checkbox" checked={x1000} onChange={(e) => handleScale1000(e.target.checked)} className="accent-amber-400" />
                  ×1,000
                </label>
                    {stackUnit && <span className="text-xs text-slate-400">{stackUnit}</span>}
                    <input type="text" inputMode="decimal" value={bulkStack} onChange={(e) => setBulkStack(e.target.value)} placeholder={!isBlindFreeVariant && stackInBB ? '100' : dispChips(200 * smallestChip * (x1000 ? 1000 : 1))} className="w-24 rounded-md bg-[#15181d] border border-[#2a2f37] px-3 py-1.5 text-white text-sm text-left font-mono" />
                    <button type="button" onClick={applyBulk} className="rounded-md bg-[#4a5a4a] hover:bg-[#5a6a5a] text-white text-sm px-3 py-1.5 cursor-pointer">Apply to all</button>
                    {!isBlindFreeVariant && !isAoFVariant && (
                      <>
                        <div className="flex items-center gap-1">
                          {[25, 50, 100, 150, 200].map((bbPreset) => (
                            <button
                              key={bbPreset}
                              type="button"
                              onClick={() => applyQuickBB(bbPreset)}
                              title={`Set all stacks to ${bbPreset} BB`}
                              className="px-2 py-1.5 rounded-md bg-[#15181d] hover:bg-[#2a2f37] border border-[#2a2f37] text-[11px] font-mono font-semibold text-slate-300 hover:text-white cursor-pointer transition-colors"
                            >
                              {bbPreset}BB
                            </button>
                          ))}
                        </div>
                        <div className="inline-flex rounded-lg bg-[#15181d] p-0.5 border border-[#2a2f37]">
                          <button
                            type="button"
                            onClick={() => handleStackUnitChange(false)}
                            className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                              !stackInBB ? 'bg-[#4a5a4a] text-white' : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            Chips
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStackUnitChange(true)}
                            className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                              stackInBB ? 'bg-[#4a5a4a] text-white' : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            BB
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {players.map((p, i) => (
                    <div key={i} className={`rounded-lg border p-3 ${p.occupied ? 'border-[#2a2f37] bg-[#15181d]' : 'border-dashed border-[#2a2f37] bg-[#121417] opacity-50'}`}>
                      <div className="flex items-center justify-between mb-2">
                        <div className="text-xs text-slate-400 font-medium">Seat {p.seat}</div>
                        <button type="button" onClick={() => toggleSeatOccupied(i)} className={`text-[10px] px-2 py-0.5 rounded cursor-pointer ${p.occupied ? 'bg-[#4a5a4a] text-white' : 'bg-[#2a2f37] text-slate-400'}`}>
                          {p.occupied ? 'Occupied' : 'Empty'}
                        </button>
                      </div>
                      {p.occupied && (
                        <>
                          <input
                            value={p.name}
                            onChange={(e) => updatePlayer(i, 'name', e.target.value)}
                            placeholder={`Player ${p.seat || (i + 1)}`}
                            className="w-full rounded-md bg-[#1e2227] border border-[#2a2f37] px-3 py-2 text-white text-sm mb-2 focus:outline-none focus:border-[#4a5a4a] placeholder:text-slate-500"
                          />
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-slate-500">Stack</span>
                            {stackUnit && <span className="text-xs text-slate-400">{stackUnit}</span>}
                            <input
                              type="text"
                              inputMode="decimal"
                              value={p.stack}
                              onChange={(e) => updatePlayer(i, 'stack', e.target.value)}
                              placeholder={stackInBB ? '100' : dispChips(200 * smallestChip * (x1000 ? 1000 : 1))}
                              className="flex-1 rounded-md bg-[#1e2227] border border-[#2a2f37] px-3 py-2 text-white text-sm focus:outline-none focus:border-[#4a5a4a] placeholder:text-slate-500 font-mono"
                            />
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </CollapsibleSection>

              {/* 2. Structure */}
              <CollapsibleSection
                title="Structure"
                subtitle={`${formatLabelMap[tournamentFormat] || tournamentFormat} · Buy-in ${effBuyIn}`}
                isOpen={openSections.structure}
                onToggle={() => toggleSection('structure')}
              >
                <div className="rounded-lg border border-[#2a2f37] bg-[#15181d] p-3">
                  <div className="text-xs text-slate-400 mb-2">Tournament format</div>
                  <div className="flex flex-wrap items-center gap-3 mb-3">
                    <select value={tournamentFormat} onChange={(e) => setTournamentFormat(e.target.value)} className="rounded-md bg-[#1e2227] border border-[#2a2f37] px-3 py-2 text-white text-sm">
                      <option value="freezeout">Freezeout</option>
                      <option value="reentry">Re-entry</option>
                      <option value="rebuy">Re-buy</option>
                      <option value="bounty">Bounty</option>
                      <option value="mystery bounty">Mystery Bounty</option>
                    </select>
                    <div className="flex items-center gap-2">
                      <label className="text-xs text-slate-400">Buy-in</label>
                      <input
                        type="number"
                        min="0"
                        value={buyIn}
                        onChange={(e) => setBuyIn(e.target.value)}
                        className="w-24 rounded-md bg-[#1e2227] border border-[#2a2f37] px-3 py-2 text-white text-sm"
                      />
                    </div>
                    {tournamentFormat === 'reentry' && (
                      <div className="flex items-center gap-2">
                        <label className="text-xs text-slate-400">Max re-entries</label>
                        <input type="number" min="0" value={maxReEntries} onChange={(e) => setMaxReEntries(e.target.value)} className="w-20 rounded-md bg-[#1e2227] border border-[#2a2f37] px-3 py-2 text-white text-sm" />
                        <span className="text-[11px] text-slate-500">0 = unlimited</span>
                      </div>
                    )}
                    {tournamentFormat === 'bounty' && (
                      <div className="flex items-center gap-2">
                        <label className="text-xs text-amber-300 font-semibold">Bounty amount</label>
                        <input
                          type="number"
                          min="1"
                          value={bountyAmount}
                          onChange={(e) => setBountyAmount(e.target.value)}
                          placeholder="50"
                          className="w-24 rounded-md bg-[#1e2227] border border-[#2a2f37] px-3 py-2 text-white text-sm"
                        />
                      </div>
                    )}
                  </div>
                  {tournamentFormat === 'mystery bounty' && (
                    <div className="text-[11px] text-amber-300/90 mb-3 bg-amber-950/30 border border-amber-500/30 rounded-lg p-2.5">
                      Mystery Bounty: Eliminating a player prompts host to enter the drawn envelope amount after the hand.
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-3 mb-3">
                    <ToggleRow label="Late registration" checked={lateRegEnabled} onChange={setLateRegEnabled} />
                    {lateRegEnabled && (
                      <div className="flex items-center gap-2">
                        <label className="text-xs text-slate-400">Until level</label>
                        <input type="number" min="1" value={lateRegLevel} onChange={(e) => setLateRegLevel(e.target.value)} className="w-20 rounded-md bg-[#1e2227] border border-[#2a2f37] px-3 py-2 text-white text-sm" />
                      </div>
                    )}
                  </div>

                  {tournamentFormat === 'rebuy' && (
                    <div className="border-t border-[#2a2f37] pt-3 mt-2 space-y-3">
                      <div className="text-xs font-semibold text-slate-300">Re-buy Configuration</div>
                      <div className="flex flex-wrap items-center gap-3">
                        <div className="flex items-center gap-2">
                          <label className="text-xs text-slate-400">Rebuy price</label>
                          <input
                            type="number"
                            value={rebuyPrice}
                            onChange={(e) => setRebuyPrice(e.target.value)}
                            placeholder={String(dynamicRebuyPrice)}
                            className="w-28 rounded-md bg-[#1e2227] border border-[#2a2f37] px-3 py-2 text-white text-sm"
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <label className="text-xs text-slate-400">Rebuy chips</label>
                          <input
                            type="number"
                            value={rebuyChips}
                            onChange={(e) => setRebuyChips(e.target.value)}
                            placeholder={String(dynamicRebuyChips)}
                            className="w-32 rounded-md bg-[#1e2227] border border-[#2a2f37] px-3 py-2 text-white text-sm"
                          />
                        </div>
                      </div>

                      <div className="rounded-lg bg-[#12161c] border border-[#2a2f37] p-2.5 space-y-2">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Rebuy Modifiers</div>

                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-200">
                            <input
                              type="checkbox"
                              checked={rebuyTimeEnabled}
                              onChange={(e) => setRebuyTimeEnabled(e.target.checked)}
                              className="w-4 h-4 rounded border-[#2a2f37] bg-[#1e2227] accent-emerald-500 cursor-pointer"
                            />
                            <span>Cutoff level (time limit)</span>
                          </label>
                          {rebuyTimeEnabled && (
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11px] text-slate-400">Level:</span>
                              <input
                                type="number"
                                min="1"
                                value={rebuyCutoffLevel}
                                onChange={(e) => setRebuyCutoffLevel(e.target.value)}
                                placeholder="4"
                                className="w-16 rounded bg-[#1e2227] border border-[#2a2f37] px-2 py-1 text-white text-xs text-center font-bold"
                              />
                            </div>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-200">
                            <input
                              type="checkbox"
                              checked={rebuyStackCapEnabled}
                              onChange={(e) => setRebuyStackCapEnabled(e.target.checked)}
                              className="w-4 h-4 rounded border-[#2a2f37] bg-[#1e2227] accent-emerald-500 cursor-pointer"
                            />
                            <span>Stack requirement (must be ≤ amount)</span>
                          </label>
                          {rebuyStackCapEnabled && (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                min="0"
                                value={rebuyStackCapAmount}
                                onChange={(e) => setRebuyStackCapAmount(e.target.value)}
                                placeholder={String(dynamicStackCapAmount)}
                                className="w-24 rounded bg-[#1e2227] border border-[#2a2f37] px-2 py-1 text-white text-xs text-center font-bold"
                              />
                            </div>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-200">
                            <input
                              type="checkbox"
                              checked={rebuyCappedEnabled}
                              onChange={(e) => setRebuyCappedEnabled(e.target.checked)}
                              className="w-4 h-4 rounded border-[#2a2f37] bg-[#1e2227] accent-emerald-500 cursor-pointer"
                            />
                            <span>Capped rebuys per player</span>
                          </label>
                          {rebuyCappedEnabled && (
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11px] text-slate-400">Max:</span>
                              <input
                                type="number"
                                min="1"
                                value={rebuyMaxRebuys}
                                onChange={(e) => setRebuyMaxRebuys(e.target.value)}
                                placeholder="1"
                                className="w-16 rounded bg-[#1e2227] border border-[#2a2f37] px-2 py-1 text-white text-xs text-center font-bold"
                              />
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="pt-1">
                        <ToggleRow label="Allow add-on (at break)" checked={allowAddOn} onChange={setAllowAddOn} />
                        {allowAddOn && (
                          <div className="flex flex-wrap items-center gap-3 mt-2">
                            <div className="flex items-center gap-2">
                              <label className="text-xs text-slate-400">Add-on price</label>
                              <input
                                type="number"
                                value={addOnPrice}
                                onChange={(e) => setAddOnPrice(e.target.value)}
                                placeholder={String(dynamicAddOnPrice)}
                                className="w-28 rounded-md bg-[#1e2227] border border-[#2a2f37] px-3 py-2 text-white text-sm"
                              />
                            </div>
                            <div className="flex items-center gap-2">
                              <label className="text-xs text-slate-400">Add-on chips</label>
                              <input
                                type="number"
                                value={addOnChips}
                                onChange={(e) => setAddOnChips(e.target.value)}
                                placeholder={String(dynamicAddOnChips)}
                                className="w-32 rounded-md bg-[#1e2227] border border-[#2a2f37] px-3 py-2 text-white text-sm"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </CollapsibleSection>

              {/* 3. Blinds / Antes */}
              <CollapsibleSection
                title={isBlindFreeVariant ? 'Antes' : 'Blinds'}
                subtitle={`Base ${lowestChip} · ${levelCount} levels · ${levelValue} ${levelMethod}`}
                isOpen={openSections.blinds}
                onToggle={() => toggleSection('blinds')}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {gameType !== 'fl' ? (
                    <div className="text-xs text-slate-500">
                      {isBlindFreeVariant ? 'Antes come from level 1 of the schedule below.' : 'Blinds come from level 1 of the schedule below.'}
                    </div>
                  ) : <div />}
                  <button
                    type="button"
                    onClick={() => setShowStructures(true)}
                    className="flex items-center gap-1.5 rounded-md bg-[#2a2f37] hover:bg-[#363c45] text-slate-300 text-xs px-3 py-1.5 cursor-pointer"
                  >
                    <FolderOpen size={14} /> Saved structures
                  </button>
                </div>

                {isShortDeck ? (
                  <div className="text-[11px] text-slate-400 mb-3">
                    Short Deck uses the blind schedule only: the small blind is the ante every player posts and the big blind is the button's total. Action starts left of the button.
                  </div>
                ) : !isBlindFreeVariant && (
                  <div className="flex flex-wrap items-end gap-3">
                    {gameType === 'fl' && (
                      <>
                        <div className="flex-1 min-w-[120px]">
                          <label className="text-xs text-slate-400 block mb-1">Small bet</label>
                          <input type="text" inputMode="decimal" value={smallBet} onChange={(e) => setSmallBet(e.target.value)} className="w-full rounded-md bg-[#15181d] border border-[#2a2f37] px-3 py-2 text-white text-sm" />
                        </div>
                        <div className="flex-1 min-w-[120px]">
                          <label className="text-xs text-slate-400 block mb-1">Big bet</label>
                          <input type="text" inputMode="decimal" value={bigBet} onChange={(e) => setBigBet(e.target.value)} className="w-full rounded-md bg-[#15181d] border border-[#2a2f37] px-3 py-2 text-white text-sm" />
                        </div>
                      </>
                    )}
                    <div className="min-w-[160px] flex-1">
                      <label className="text-xs text-slate-400 block mb-1">Ante / Blind Structure</label>
                      <select
                        value={anteType}
                        onChange={(e) => {
                          const t = e.target.value;
                          setAnteType(t);
                          const validDenoms = chipDenoms.map(Number).filter((d) => d > 0);
                          const lowest = validDenoms.length ? Math.min(...validDenoms) : 25;
                          const updated = applyAnteTypeToSchedule(schedule || [], lowest, defaultStructureType, t, x1000 ? 1000 : 1);
                          setSchedule(updated);
                          if (t === 'traditional') {
                            const firstLvl = updated.find((r) => r && r.type !== 'break' && r.type !== 'color_up');
                            setAnteAmount(firstLvl && firstLvl.ante !== '' && firstLvl.ante != null ? (parseAmount(firstLvl.ante) ?? Number(firstLvl.ante)) : 0);
                          } else if (t === 'bba' || t === 'btn_ante') {
                            setAnteAmount(Number(bigBlind));
                          } else if (t === 'sb_half_ante') {
                            setAnteAmount(Math.max(1, Math.round(Number(bigBlind) * 0.5)));
                          } else {
                            setAnteAmount(0);
                          }
                        }}
                        className="w-full rounded-md bg-[#15181d] border border-[#2a2f37] px-3 py-2 text-white text-sm"
                      >
                        <option value="none">No ante</option>
                        <option value="traditional">Traditional ante</option>
                        <option value="bba">Big blind ante (BBA)</option>
                        <option value="sb_half_ante">Big blind half ante (0.5 BB)</option>
                        <option value="btn_ante">Button ante (BTN 1 BB)</option>
                      </select>
                    </div>
                  </div>
                )}

                {!isBlindFreeVariant && gameType === 'fl' && (
                  <div className="flex items-center gap-3">
                    <label className="text-xs text-slate-400 whitespace-nowrap">Max raises / street</label>
                    <input type="number" min="1" value={flMaxRaises} onChange={(e) => setFlMaxRaises(e.target.value)} className="w-20 rounded-md bg-[#15181d] border border-[#2a2f37] px-3 py-2 text-white text-sm" />
                    <span className="text-[11px] text-slate-500">e.g. 3 – 4-bet is the cap</span>
                  </div>
                )}

                <div className="rounded-lg border border-[#2a2f37] bg-[#15181d] p-3 space-y-3">
                  <ChipDenominationPicker selected={chipDenoms} onChange={handleDenomsChange} />
                  {!isBlindFreeVariant && (
                    <div className="pt-2.5 border-t border-[#2a2f37] space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">
                          Blind Structure
                        </label>
                        <span className="text-[11px] text-slate-400">
                          {defaultStructureType === 'balanced'
                            ? '16 levels · Balanced'
                            : defaultStructureType === 'turbo'
                            ? '12 levels · Turbo'
                            : '20 levels · Deep'}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { id: 'balanced', label: 'Balanced', sub: '16 levels' },
                          { id: 'turbo', label: 'Turbo', sub: '12 levels' },
                          { id: 'deep', label: 'Deep', sub: '20 levels' },
                        ].map((opt) => {
                          const active = defaultStructureType === opt.id;
                          const st = STRUCTURE_BUTTON_STYLES[opt.id];
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => handleDefaultStructureChange(opt.id)}
                              className={`py-2 px-3 rounded-xl text-xs font-bold transition-all border flex flex-col items-center justify-center cursor-pointer ${
                                active ? st.active : st.inactive
                              }`}
                            >
                              <span>{opt.label}</span>
                              <span className={`text-[10px] font-normal ${active ? st.subActive : st.subInactive}`}>{opt.sub}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Level timing: Length (e.g. 15) first, then Type (e.g. Minutes) */}
                <div className="rounded-lg border border-[#2a2f37] bg-[#15181d] p-3">
                  <div className="text-xs text-slate-400 mb-2">Level timing</div>
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="w-28">
                      <label className="text-xs text-slate-400 block mb-1">Each level lasts</label>
                      <input
                        type="number"
                        min={levelMethod === 'minutes' ? 3 : levelMethod === 'hands' ? 2 : 1}
                        value={levelValue}
                        onChange={(e) => setLevelValue(e.target.value)}
                        onBlur={() => {
                          const minVal = levelMethod === 'minutes' ? 3 : levelMethod === 'hands' ? 2 : 1;
                          setLevelValue((v) => Math.max(minVal, Number(v) || LEVEL_PRESETS[levelMethod]));
                        }}
                        className="w-full rounded-md bg-[#1e2227] border border-[#2a2f37] px-3 py-2 text-white text-sm"
                      />
                    </div>
                    <div className="min-w-[130px]">
                      <label className="text-xs text-slate-400 block mb-1">Unit</label>
                      <select value={levelMethod} onChange={(e) => handleLevelMethodChange(e.target.value)} className="w-full rounded-md bg-[#1e2227] border border-[#2a2f37] px-3 py-2 text-white text-sm">
                        <option value="minutes">Minutes</option>
                        <option value="hands">Hands</option>
                        <option value="orbits">Orbits</option>
                      </select>
                    </div>
                    <div className="text-[11px] text-slate-500 max-w-[220px]">
                      {levelMethod === 'minutes' ? 'Levels and breaks advance automatically on the clock.' : levelMethod === 'hands' ? 'One completed hand counts toward the level.' : 'One dealer-button orbit counts toward the level.'}
                    </div>
                  </div>
                </div>

                {/* Level Pacing & Blind Structure Generator */}
                <div className="rounded-lg border border-[#2a2f37] bg-[#15181d] p-3.5 space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#2a2f37] pb-2.5">
                    <div>
                      <div className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                        <Clock size={14} className="text-emerald-400" />
                        <span>{isBlindFreeVariant ? 'Level Pacing & Ante Structure Generator' : 'Level Pacing & Blind Structure Generator'}</span>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {isBlindFreeVariant
                          ? 'Generate an ante progression sized to your players, total chips in play, and tournament length.'
                          : 'Generate a blind progression sized to reach finish blinds at your target length, plus extra buffer levels.'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleGenerateBlindStructure}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#4a5a4a] hover:bg-[#5a6a5a] text-white flex items-center gap-1.5 cursor-pointer transition-colors shadow self-start sm:self-center shrink-0"
                    >
                      <Sparkles size={14} /> {isBlindFreeVariant ? 'Generate Ante Schedule' : 'Generate Blind Schedule'}
                    </button>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg bg-[#1e2227] border border-[#2a2f37] px-3 py-2">
                    <div>
                      <div className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider">Pacing Unit</div>
                      <div className="text-[10px] text-slate-400">
                        {levelMethod === 'minutes'
                          ? 'Levels advance by clock minutes (breaks subtracted from target play time).'
                          : levelMethod === 'hands'
                          ? 'Levels advance every N completed hands.'
                          : 'Levels advance by orbits (locked to hands × active players at level start).'}
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#15181d] p-0.5 border border-[#2a2f37] shrink-0">
                      {[
                        { id: 'minutes', label: 'Minutes' },
                        { id: 'hands', label: 'Hands' },
                        { id: 'orbits', label: 'Orbits' },
                      ].map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => handleLevelMethodChange(u.id)}
                          className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                            levelMethod === u.id
                              ? 'bg-[#4a5a4a] text-white'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {u.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 uppercase tracking-wider mb-1">
                        Desired Length
                      </label>
                      {levelMethod === 'minutes' ? (
                        <div className="grid grid-cols-2 gap-1.5">
                          <div className="relative">
                            <input
                              type="number"
                              min="0"
                              max="24"
                              value={curDurH}
                              onChange={(e) => {
                                const raw = e.target.value;
                                const h = raw === '' ? 0 : Math.max(0, Math.min(24, parseInt(raw, 10) || 0));
                                const m = curDurM;
                                const next = h * 60 + m;
                                setDesiredDurationMinutes(next < 30 ? 30 : next);
                              }}
                              onBlur={() => setDesiredDurationMinutes((v) => Math.max(30, Number(v) || 30))}
                              className="w-full rounded-lg bg-[#1e2227] border border-[#2a2f37] px-2 py-1.5 pr-6 text-white font-mono focus:outline-none focus:border-[#4a5a4a]"
                            />
                            <span className="absolute right-2 top-1.5 text-slate-400 text-[11px] pointer-events-none">hr</span>
                          </div>
                          <div className="relative">
                            <input
                              type="number"
                              min={curDurH === 0 ? 30 : 0}
                              max="59"
                              step="5"
                              value={curDurM}
                              onKeyDown={(e) => {
                                if (e.key === 'ArrowDown' && curDurM === 0 && curDurH >= 1) {
                                  e.preventDefault();
                                  setDesiredDurationMinutes(Math.max(30, curDurMins - 5));
                                }
                              }}
                              onChange={(e) => {
                                const raw = e.target.value;
                                const m = raw === '' ? 0 : Math.max(0, Math.min(59, parseInt(raw, 10) || 0));
                                const next = curDurH * 60 + m;
                                setDesiredDurationMinutes(next < 30 ? 30 : next);
                              }}
                              onBlur={() => setDesiredDurationMinutes((v) => Math.max(30, Number(v) || 30))}
                              className="w-full rounded-lg bg-[#1e2227] border border-[#2a2f37] px-2 py-1.5 pr-6 text-white font-mono focus:outline-none focus:border-[#4a5a4a]"
                            />
                            <span className="absolute right-2 top-1.5 text-slate-400 text-[11px] pointer-events-none">m</span>
                          </div>
                        </div>
                      ) : levelMethod === 'hands' ? (
                        <div className="relative">
                          <input
                            type="number"
                            min="10"
                            max="2000"
                            step="10"
                            value={desiredTotalHands}
                            onChange={(e) => setDesiredTotalHands(e.target.value)}
                            onBlur={() => setDesiredTotalHands((v) => Math.max(10, Number(v) || 10))}
                            className="w-full rounded-lg bg-[#1e2227] border border-[#2a2f37] px-2.5 py-1.5 pr-12 text-white font-mono focus:outline-none focus:border-[#4a5a4a]"
                          />
                          <span className="absolute right-2.5 top-1.5 text-slate-400 text-xs pointer-events-none">hands</span>
                        </div>
                      ) : (
                        <div className="relative">
                          <input
                            type="number"
                            min="3"
                            max="200"
                            value={desiredTotalOrbits}
                            onChange={(e) => setDesiredTotalOrbits(e.target.value)}
                            onBlur={() => setDesiredTotalOrbits((v) => Math.max(3, Number(v) || 3))}
                            className="w-full rounded-lg bg-[#1e2227] border border-[#2a2f37] px-2.5 py-1.5 pr-12 text-white font-mono focus:outline-none focus:border-[#4a5a4a]"
                          />
                          <span className="absolute right-2.5 top-1.5 text-slate-400 text-xs pointer-events-none">orbits</span>
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 uppercase tracking-wider mb-1">
                        Level Duration
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          min={minLevelUnit}
                          max={levelMethod === 'minutes' ? 120 : levelMethod === 'hands' ? 200 : 50}
                          value={levelValue}
                          onChange={(e) => setLevelValue(e.target.value)}
                          onBlur={() => setLevelValue((v) => Math.max(minLevelUnit, Number(v) || LEVEL_PRESETS[levelMethod]))}
                          className="w-full rounded-lg bg-[#1e2227] border border-[#2a2f37] px-2.5 py-1.5 pr-12 text-white font-mono focus:outline-none focus:border-[#4a5a4a]"
                        />
                        <span className="absolute right-2.5 top-1.5 text-slate-400 text-xs pointer-events-none">
                          {levelMethod === 'minutes' ? 'min' : levelMethod}
                        </span>
                      </div>
                    </div>

                    {!isGoMode && (
                      <>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-300 uppercase tracking-wider mb-1">
                            Break Duration
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              min="1"
                              max="60"
                              value={breakDurationMinutes}
                              onChange={(e) => setBreakDurationMinutes(e.target.value)}
                              className="w-full rounded-lg bg-[#1e2227] border border-[#2a2f37] px-2.5 py-1.5 text-white font-mono focus:outline-none focus:border-[#4a5a4a]"
                            />
                            <span className="absolute right-2.5 top-1.5 text-slate-400 text-xs pointer-events-none">min</span>
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-300 uppercase tracking-wider mb-1">
                            Break Schedule
                          </label>
                          <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#1e2227] p-0.5 border border-[#2a2f37]">
                            <button
                              type="button"
                              onClick={() => setColorUpBreaksOnly(false)}
                              className={`py-1 text-center rounded text-[11px] font-medium cursor-pointer transition-colors ${
                                !colorUpBreaksOnly
                                  ? 'bg-[#4a5a4a] text-white'
                                  : 'text-slate-400 hover:text-white'
                              }`}
                            >
                              Interval
                            </button>
                            <button
                              type="button"
                              onClick={() => setColorUpBreaksOnly(true)}
                              className={`py-1 text-center rounded text-[11px] font-medium cursor-pointer transition-colors ${
                                colorUpBreaksOnly
                                  ? 'bg-[#4a5a4a] text-white'
                                  : 'text-slate-400 hover:text-white'
                              }`}
                            >
                              Color-ups
                            </button>
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-300 uppercase tracking-wider mb-1">
                            Break Every
                          </label>
                          {colorUpBreaksOnly ? (
                            <div className="w-full rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-2.5 py-1.5 text-[11px] text-slate-400 italic leading-tight">
                              Breaks occur only at chip color-ups
                            </div>
                          ) : (
                            <div className="relative">
                              <input
                                type="number"
                                min="1"
                                max="12"
                                value={breakEveryLevels}
                                onChange={(e) => setBreakEveryLevels(e.target.value)}
                                className="w-full rounded-lg bg-[#1e2227] border border-[#2a2f37] px-2.5 py-1.5 text-white font-mono focus:outline-none focus:border-[#4a5a4a]"
                              />
                              <span className="absolute right-2.5 top-1.5 text-slate-400 text-xs pointer-events-none">lvls</span>
                            </div>
                          )}
                        </div>
                      </>
                    )}
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 uppercase tracking-wider mb-1">
                        Structure Speed
                      </label>
                      <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#1e2227] p-0.5 border border-[#2a2f37]">
                        {[
                          { id: 'deep', label: 'Deep' },
                          { id: 'balanced', label: 'Balanced' },
                          { id: 'turbo', label: 'Turbo' },
                        ].map((spd) => {
                          const active = generatorSpeed === spd.id;
                          const st = STRUCTURE_BUTTON_STYLES[spd.id];
                          return (
                            <button
                              key={spd.id}
                              type="button"
                              onClick={() => setGeneratorSpeed(spd.id)}
                              className={`py-1 text-center rounded text-xs font-medium cursor-pointer transition-colors border ${
                                active
                                  ? st.active
                                  : 'border-transparent text-slate-400 hover:text-white'
                              }`}
                            >
                              {spd.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5 text-[11px] text-slate-400 bg-[#1e2227] p-2.5 rounded-lg border border-[#2a2f37]">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                      <span>
                        Active Players: <span className="font-mono text-white font-bold">{activePlayerCount}</span> · Total Chips in Play: <span className="font-mono text-emerald-400 font-bold">{Math.round(totalChipsInPlay).toLocaleString()}</span> · Base Chip: <span className="font-mono text-emerald-400 font-bold">{lowestChip}</span> · Avg Stack: <span className="font-mono text-white font-bold">{Math.round(estStartingStack).toLocaleString()}</span> (
                        {isBlindFreeVariant
                          ? `${Math.round(estStartingStack / (schedFirstAnte || lowestChip))} Antes`
                          : `${Math.round(estStartingStack / (firstSchedBB || 2 * lowestChip))} BBs`}
                        )
                      </span>
                      <span className="text-slate-300 font-medium">
                        {`Est. Finish: Level ${schedulePlan.targetFinishLevel} (${schedulePlan.estFinishFormatted})`}
                        {` · ${schedulePlan.levelCount} Levels Generated`}
                        {!isBlindFreeVariant && ` · Finish BB: ${schedulePlan.targetFinishBB.toLocaleString()} (${schedulePlan.targetFinishBBPercent}% of chips)`}
                        {isGoMode
                          ? ' · no breaks'
                          : colorUpBreaksOnly
                          ? ` · ${schedulePlan.breakCount} color-up break${schedulePlan.breakCount === 1 ? '' : 's'} (${breakDurationMinutes}m)`
                          : ` · breaks every ${breakEveryLevels} lvls`}
                      </span>
                    </div>
                    {schedulePlan.tooFewLevels && (
                      <div className="rounded border border-amber-500/40 bg-amber-950/40 px-2.5 py-1.5 text-[11px] text-amber-200">
                        Short schedule warning: Current Desired Length and Level Duration yield fewer than 3 playable levels (Est. Finish: Level {schedulePlan.targetFinishLevel}). Increase Desired Length or lower Level Duration for a fuller progression.
                      </div>
                    )}
                  </div>
                </div>

                <BlindScheduleEditor schedule={strippedSchedule} onChange={setSchedule} anteType={anteType} chipDenominations={chipDenoms} allowBreaks={!isGoMode} isBombPot={isBlindFreeVariant} shortDeck={isShortDeck} scale1000={x1000} />

                <div className="rounded-xl border border-emerald-500/30 bg-[#141c18] p-3.5 shadow-sm">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-400 mb-2 flex items-center gap-1.5">
                    <Clock size={13} />
                    <span>Structure Schedule Timing Breakdown</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                    {levelMethod === 'minutes' ? (
                      <>
                        <div className="rounded-lg bg-black/40 border border-slate-800 p-2.5">
                          <span className="text-slate-400 text-[10px] uppercase font-bold block mb-0.5">Playing Time</span>
                          <span className="text-white font-mono font-bold text-sm">{fmtDuration(playMinutes)}</span>
                          <span className="text-slate-500 text-[10px] block mt-0.5">({levelCount} levels)</span>
                        </div>
                        {!isGoMode && (
                          <div className="rounded-lg bg-black/40 border border-slate-800 p-2.5">
                            <span className="text-amber-400 text-[10px] uppercase font-bold block mb-0.5">On Break</span>
                            <span className="text-amber-300 font-mono font-bold text-sm">{fmtDuration(breakMinutes)}</span>
                            <span className="text-slate-500 text-[10px] block mt-0.5">total break time</span>
                          </div>
                        )}
                        <div className="col-span-2 sm:col-span-1 rounded-lg bg-emerald-950/40 border border-emerald-600/40 p-2.5">
                          <span className="text-emerald-400 text-[10px] uppercase font-bold block mb-0.5">Total Time</span>
                          <span className="text-emerald-200 font-mono font-black text-sm">{fmtDuration(totalMinutes)}</span>
                          <span className="text-emerald-400/60 text-[10px] block mt-0.5">{isGoMode ? 'play time' : 'play + breaks'}</span>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="rounded-lg bg-black/40 border border-slate-800 p-2.5">
                          <span className="text-slate-400 text-[10px] uppercase font-bold block mb-0.5">
                            {levelMethod === 'hands' ? 'Total Hands Playing' : 'Total Orbits Playing'}
                          </span>
                          <span className="text-white font-mono font-bold text-sm">
                            {levelCount * defVal} {levelMethod}
                          </span>
                          <span className="text-slate-500 text-[10px] block mt-0.5">({levelCount} levels × {defVal} {levelMethod})</span>
                        </div>
                        {!isGoMode && (
                          <div className="rounded-lg bg-black/40 border border-slate-800 p-2.5">
                            <span className="text-amber-400 text-[10px] uppercase font-bold block mb-0.5">On Break</span>
                            <span className="text-amber-300 font-mono font-bold text-sm">{fmtDuration(breakMinutes)}</span>
                            <span className="text-slate-500 text-[10px] block mt-0.5">total break time</span>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </CollapsibleSection>

              {/* 4. Advanced */}
              <CollapsibleSection
                title="Advanced"
                subtitle={isIndianPoker ? 'Indian Poker rules, calling clock & specialized options' : 'BBA rules, calling clock & specialized options'}
                isOpen={openSections.advanced}
                onToggle={() => toggleSection('advanced')}
              >
                {isIndianPoker && renderIndianPokerAdvancedSettings()}
                {/* Short-handed BBA reduction & Early level no BBA */}
                {!isBlindFreeVariant && !isShortDeck && (
                  <div className="rounded-lg border border-[#2a2f37] bg-[#12161c] p-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-300">BBA Ante Rules</span>
                      {anteType !== 'bba' && (
                        <span className="text-[11px] text-slate-500 italic">Applies when Ante is Big blind ante (BBA)</span>
                      )}
                    </div>
                    <div className={anteType !== 'bba' ? 'opacity-50 pointer-events-none space-y-2' : 'space-y-2'}>
                      <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-200">
                        <input
                          type="checkbox"
                          checked={sbHalfAnteShortHanded}
                          disabled={anteType !== 'bba'}
                          onChange={(e) => setSbHalfAnteShortHanded(e.target.checked)}
                          className="w-4 h-4 rounded border-[#2a2f37] bg-[#1e2227] accent-emerald-500 cursor-pointer"
                        />
                        <span>Short-handed BBA reduction (BB pays 0.5 BB ante for table when fewer than X players remain)</span>
                      </label>
                      {sbHalfAnteShortHanded && (
                        <div className="flex flex-wrap items-center gap-2 pl-6 pt-1 text-xs text-slate-400">
                          <span>When remaining players are fewer than:</span>
                          <input
                            type="number"
                            min="2"
                            max="10"
                            value={shortHandedThreshold}
                            disabled={anteType !== 'bba'}
                            onChange={(e) => setShortHandedThreshold(Math.max(2, Math.min(10, Number(e.target.value) || 5)))}
                            className="w-16 rounded bg-[#1e2227] border border-[#2a2f37] px-2 py-1 text-white font-semibold text-center text-xs"
                          />
                          <span className="text-[11px] text-slate-500">
                            (Default: 5 — if less than {shortHandedThreshold} players remain, BB pays 1/2 ante instead of full BBA)
                          </span>
                        </div>
                      )}
                      <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-200 pt-2 border-t border-[#2a2f37]/60">
                        <input
                          type="checkbox"
                          checked={bbaEarlyHalfAnte}
                          disabled={anteType !== 'bba'}
                          onChange={(e) => setBbaEarlyHalfAnte(e.target.checked)}
                          className="w-4 h-4 rounded border-[#2a2f37] bg-[#1e2227] accent-emerald-500 cursor-pointer"
                        />
                        <span>Early level no BBA (no ante through level X)</span>
                      </label>
                      {bbaEarlyHalfAnte && (
                        <div className="flex flex-wrap items-center gap-2 pl-6 pt-1 text-xs text-slate-400">
                          <span>No ante through level:</span>
                          <input
                            type="number"
                            min="1"
                            max="20"
                            value={bbaEarlyHalfAnteLevel}
                            disabled={anteType !== 'bba'}
                            onChange={(e) => setBbaEarlyHalfAnteLevel(Math.max(1, Number(e.target.value) || 2))}
                            className="w-16 rounded bg-[#1e2227] border border-[#2a2f37] px-2 py-1 text-white font-semibold text-center text-xs"
                          />
                          <span className="text-[11px] text-slate-500">
                            (No ante for levels 1 to {bbaEarlyHalfAnteLevel}; full 1 BB ante starts on level {Number(bbaEarlyHalfAnteLevel) + 1})
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* First Button & GO Mode Stack Approximation */}
                <div className="rounded-lg border border-[#2a2f37] bg-[#15181d] p-3 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="text-xs font-semibold text-slate-200 block">First Dealer Button</span>
                      <span className="text-[11px] text-slate-400">Choose who starts with the button on Hand 1</span>
                    </div>
                    <select
                      value={firstButton}
                      onChange={(e) => setFirstButton(e.target.value)}
                      className="rounded-lg border border-[#2a2f37] bg-[#1e2227] px-3 py-2 text-sm text-white"
                    >
                      <option value="random">Random</option>
                      {players.map((p) => (
                        <option key={p.seat} value={p.seat}>
                          Seat {p.seat}{p.name ? ` (${p.name})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  {isGoMode && (
                    <div className="space-y-3 p-3 rounded-xl border border-amber-500/30 bg-amber-950/20">
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <span className="text-xs font-bold text-amber-200">
                          Stack Approximation
                        </span>
                        <div className="flex items-center gap-2">
                          <select
                            value={stackRounding || getDefaultStackRounding(smallBlind)}
                            onChange={(e) => setStackRounding(e.target.value === 'exact' ? 'exact' : Number(e.target.value))}
                            className="rounded-lg border border-amber-500/40 bg-[#15181d] px-3 py-1.5 text-xs font-bold text-white"
                          >
                            {ROUNDING_OPTIONS.map((opt) => {
                              const disabled = isRoundingOptionDisabled(opt.value, smallBlind);
                              return (
                                <option key={opt.value} value={opt.value} disabled={disabled}>
                                  {opt.label} {disabled ? '(Disabled)' : ''}
                                </option>
                              );
                            })}
                          </select>
                        </div>
                      </div>
                      <div className="border-t border-amber-500/20 pt-2.5 text-[11px] text-slate-400 leading-relaxed">
                        Every turn opens behind a hold-to-open handoff screen. Each player can add a 3-digit hole-card PIN from
                        <span className="text-amber-200 font-bold"> Settings</span> during the game (off by default).
                      </div>
                    </div>
                  )}
                </div>

                {!isCash && (
                  <div className="rounded-lg border border-[#2a2f37] bg-[#15181d] p-3">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-semibold text-white">Simultaneous Eliminations</span>
                      <span className="text-[11px] text-slate-400">
                        {simultaneousEliminationRule === 'stack' ? 'Rank by stack' : 'Equal rank'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setSimultaneousEliminationRule('equal')}
                        className={`rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                          simultaneousEliminationRule === 'equal'
                            ? 'border-emerald-500/70 bg-emerald-950/50 text-white'
                            : 'border-[#2a2f37] bg-[#1e2227] text-slate-300 hover:bg-[#252a31]'
                        }`}
                      >
                        <div className="text-xs font-semibold">Equal rank</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          Simultaneous eliminations finish tied with the same place.
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSimultaneousEliminationRule('stack')}
                        className={`rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                          simultaneousEliminationRule === 'stack'
                            ? 'border-emerald-500/70 bg-emerald-950/50 text-white'
                            : 'border-[#2a2f37] bg-[#1e2227] text-slate-300 hover:bg-[#252a31]'
                        }`}
                      >
                        <div className="text-xs font-semibold">Rank by stack</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          Higher starting stacks place higher; tied stacks finish with the same place.
                        </div>
                      </button>
                    </div>
                  </div>
                )}

                {/* Action Clock System (Calling clock) */}
                <div className="rounded-lg border border-[#2a2f37] bg-[#15181d] p-3">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <Clock size={16} className="text-emerald-400" />
                      <span className="text-sm font-semibold text-white">Action Clock System</span>
                    </div>
                    <span className="text-[11px] text-slate-400">
                      {clockSystem === 'call_clock' ? 'Passive Clock' : 'Shot Clock with Time Banks'}
                    </span>
                  </div>

                  <div className="mb-3">
                    <label className="text-xs text-slate-400 block mb-1">Clock Mode</label>
                    <select
                      value={clockSystem}
                      onChange={(e) => setClockSystem(e.target.value)}
                      className="w-full rounded-md bg-[#1e2227] border border-[#2a2f37] px-3 py-2 text-white text-sm"
                    >
                      <option value="call_clock">Call the clock (default)</option>
                      <option value="time_banks">Time banks (Shot clock)</option>
                    </select>
                  </div>

                  {clockSystem === 'call_clock' ? (
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="w-48">
                        <label className="text-xs text-slate-400 block mb-1">Time given when clock is called</label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min="5"
                            max="300"
                            value={callClockSeconds}
                            onChange={(e) => setCallClockSeconds(e.target.value)}
                            className="w-24 rounded-md bg-[#1e2227] border border-[#2a2f37] px-3 py-2 text-white text-sm"
                          />
                          <span className="text-xs text-slate-400">seconds (default 30s)</span>
                        </div>
                      </div>
                      <div className="text-[11px] text-slate-500 max-w-sm mt-1">
                        A "Clock" button appears in the control menu. When pressed, the active player gets {callClockSeconds || 30}s to act before auto fold/check.
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div>
                        <label className="text-xs text-slate-400 block mb-1">Base Action Timing</label>
                        <select
                          value={timeBankMode}
                          onChange={(e) => setTimeBankMode(e.target.value)}
                          className="w-full rounded-md bg-[#1e2227] border border-[#2a2f37] px-3 py-2 text-white text-sm"
                        >
                          <option value="single">1. One base time for all actions</option>
                          <option value="split">2. Separate preflop and postflop times</option>
                        </select>
                      </div>

                      {timeBankMode === 'single' ? (
                        <div>
                          <label className="text-xs text-slate-400 block mb-1">Base time for all actions</label>
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              min="5"
                              max="180"
                              value={singleSeconds}
                              onChange={(e) => setSingleSeconds(e.target.value)}
                              className="w-24 rounded-md bg-[#1e2227] border border-[#2a2f37] px-3 py-2 text-white text-sm"
                            />
                            <span className="text-xs text-slate-400">seconds (default 30s)</span>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-3 bg-[#181c22] p-2.5 rounded-lg border border-[#252a33]">
                          <div>
                            <label className="text-xs text-slate-400 block mb-1">Preflop time</label>
                            <div className="flex items-center gap-2">
                              <input
                                type="number"
                                min="5"
                                max="180"
                                value={preflopSeconds}
                                onChange={(e) => setPreflopSeconds(e.target.value)}
                                className="w-24 rounded-md bg-[#1e2227] border border-[#2a2f37] px-3 py-2 text-white text-sm"
                              />
                              <span className="text-xs text-slate-400">seconds (default 20s)</span>
                            </div>
                          </div>

                          <div>
                            <label className="text-xs text-slate-400 block mb-1">Postflop configuration</label>
                            <div className="flex flex-wrap items-center gap-4 mb-2">
                              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                                <input
                                  type="radio"
                                  name="postflopSplit"
                                  checked={!postflopSplitStreet}
                                  onChange={() => setPostflopSplitStreet(false)}
                                  className="accent-[#4a5a4a]"
                                />
                                One time for all postflop streets (default 40s)
                              </label>
                              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                                <input
                                  type="radio"
                                  name="postflopSplit"
                                  checked={postflopSplitStreet}
                                  onChange={() => setPostflopSplitStreet(true)}
                                  className="accent-[#4a5a4a]"
                                />
                                Split postflop by street
                              </label>
                            </div>

                            {!postflopSplitStreet ? (
                              <div className="flex items-center gap-2">
                                <input
                                  type="number"
                                  min="5"
                                  max="180"
                                  value={postflopSeconds}
                                  onChange={(e) => setPostflopSeconds(e.target.value)}
                                  className="w-24 rounded-md bg-[#1e2227] border border-[#2a2f37] px-3 py-2 text-white text-sm"
                                />
                                <span className="text-xs text-slate-400">seconds for flop, turn, and river</span>
                              </div>
                            ) : (
                              <div className="grid grid-cols-3 gap-2">
                                <div>
                                  <label className="text-[11px] text-slate-400 block mb-1">Flop time (s)</label>
                                  <input
                                    type="number"
                                    min="5"
                                    max="180"
                                    value={flopSeconds}
                                    onChange={(e) => setFlopSeconds(e.target.value)}
                                    className="w-full rounded-md bg-[#1e2227] border border-[#2a2f37] px-2 py-1.5 text-white text-sm"
                                  />
                                </div>
                                <div>
                                  <label className="text-[11px] text-slate-400 block mb-1">Turn time (s)</label>
                                  <input
                                    type="number"
                                    min="5"
                                    max="180"
                                    value={turnSeconds}
                                    onChange={(e) => setTurnSeconds(e.target.value)}
                                    className="w-full rounded-md bg-[#1e2227] border border-[#2a2f37] px-2 py-1.5 text-white text-sm"
                                  />
                                </div>
                                <div>
                                  <label className="text-[11px] text-slate-400 block mb-1">River time (s)</label>
                                  <input
                                    type="number"
                                    min="5"
                                    max="180"
                                    value={riverSeconds}
                                    onChange={(e) => setRiverSeconds(e.target.value)}
                                    className="w-full rounded-md bg-[#1e2227] border border-[#2a2f37] px-2 py-1.5 text-white text-sm"
                                  />
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      <div className="pt-2 border-t border-[#252a33]">
                        <div className="flex items-center gap-2 mb-2">
                          <label className="text-xs text-slate-400">Initial time bank chips per player:</label>
                          <input
                            type="number"
                            min="0"
                            max="20"
                            value={initialTimeBanks}
                            onChange={(e) => setInitialTimeBanks(e.target.value)}
                            className="w-16 rounded-md bg-[#1e2227] border border-[#2a2f37] px-2 py-1 text-white text-sm text-center"
                          />
                          <span className="text-xs text-slate-500">(default 3 chips)</span>
                        </div>

                        <div className="flex items-center gap-2 mb-2">
                          <label className="text-xs text-slate-400">Time added per bank chip:</label>
                          <input
                            type="number"
                            min="5"
                            max="300"
                            value={timeBankAddSeconds}
                            onChange={(e) => setTimeBankAddSeconds(e.target.value)}
                            className="w-16 rounded-md bg-[#1e2227] border border-[#2a2f37] px-2 py-1 text-white text-sm text-center"
                          />
                          <span className="text-xs text-slate-500">seconds (default 30s)</span>
                        </div>

                        <div className="mt-2">
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-xs text-slate-300 font-medium">Scheduled Time Bank Chip Add-ons</span>
                            <button
                              type="button"
                              onClick={() =>
                                setAddOnRules((prev) => [
                                  ...prev,
                                  { id: Date.now().toString(), triggerType: 'level', triggerValue: 4, chips: 1 },
                                ])
                              }
                              className="flex items-center gap-1 rounded bg-[#2a2f37] hover:bg-[#363c45] text-emerald-400 text-xs px-2 py-1 cursor-pointer"
                            >
                              <Plus size={13} /> Add chip rule
                            </button>
                          </div>
                          {addOnRules.length === 0 ? (
                            <div className="text-[11px] text-slate-500 italic">
                              No chips will be added on later (default). You can schedule chips after certain levels or during breaks.
                            </div>
                          ) : (
                            <div className="space-y-1.5">
                              {addOnRules.map((rule, idx) => (
                                <div
                                  key={rule.id || idx}
                                  className="flex items-center gap-2 bg-[#1b2027] border border-[#2a2f37] rounded-md px-2.5 py-1.5 text-xs text-white"
                                >
                                  <span className="text-slate-400">Add</span>
                                  <input
                                    type="number"
                                    min="1"
                                    max="10"
                                    value={rule.chips}
                                    onChange={(e) =>
                                      setAddOnRules((prev) =>
                                        prev.map((r, i) => (i === idx ? { ...r, chips: Number(e.target.value) || 1 } : r))
                                      )
                                    }
                                    className="w-12 rounded bg-[#15181d] border border-[#2a2f37] px-1.5 py-0.5 text-center text-white"
                                  />
                                  <span className="text-slate-400">chip{rule.chips > 1 ? 's' : ''}</span>
                                  <select
                                    value={rule.triggerType}
                                    onChange={(e) =>
                                      setAddOnRules((prev) =>
                                        prev.map((r, i) => (i === idx ? { ...r, triggerType: e.target.value } : r))
                                      )
                                    }
                                    className="rounded bg-[#15181d] border border-[#2a2f37] px-2 py-0.5 text-white"
                                  >
                                    <option value="level">After level</option>
                                    <option value="break">During break</option>
                                  </select>
                                  <input
                                    type="number"
                                    min="1"
                                    value={rule.triggerValue}
                                    onChange={(e) =>
                                      setAddOnRules((prev) =>
                                        prev.map((r, i) => (i === idx ? { ...r, triggerValue: Number(e.target.value) || 1 } : r))
                                      )
                                    }
                                    className="w-14 rounded bg-[#15181d] border border-[#2a2f37] px-1.5 py-0.5 text-center text-white"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setAddOnRules((prev) => prev.filter((_, i) => i !== idx))}
                                    className="ml-auto text-rose-400 hover:text-rose-300 p-1 cursor-pointer"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </CollapsibleSection>
            </div>
          );
        })()}

        {error && <div className="text-sm text-rose-400 mb-3">{error}</div>}
        <button onClick={save} className="w-full rounded-lg bg-[#4a5a4a] hover:bg-[#5a6a5a] text-white font-medium py-2.5 transition-colors cursor-pointer">
          Start hand
        </button>
      </div>
      {showStructures && (
        <SavedStructuresDialog
          getCurrentData={buildStructureData}
          onLoad={applyStructure}
          onClose={() => setShowStructures(false)}
        />
      )}
    </div>
  );
}
