import React, { useState, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import SetupDialog from '@/components/poker/SetupDialog';
import MysteryBountyDialog from '@/components/poker/MysteryBountyDialog';
import StacksBar from '@/components/poker/StacksBar';
import PokerTable from '@/components/poker/PokerTable';
import ActionRecorder from '@/components/poker/ActionRecorder';
import OutOfTurnRecorder from '@/components/poker/OutOfTurnRecorder';
import CommunityCardInput from '@/components/poker/CommunityCardInput';
import EndHandDialog from '@/components/poker/EndHandDialog';
import SevenTwoAward from '@/components/poker/SevenTwoAward';
import AllInEquity from '@/components/poker/AllInEquity';
import DiscardStep from '@/components/poker/DiscardStep';
import ExposeStep from '@/components/poker/ExposeStep';
import NextLevelDialog from '@/components/poker/NextLevelDialog';
import RebuyCashoutDialog from '@/components/poker/RebuyCashoutDialog';
import AofHandEndModal from '@/components/poker/AofHandEndModal';
import LateEntryDialog from '@/components/poker/LateEntryDialog';
import ReentryDialog from '@/components/poker/ReentryDialog';
import RebuyDialog from '@/components/poker/RebuyDialog';
import BustRecoveryDialog from '@/components/poker/BustRecoveryDialog';
import ShareDialog from '@/components/poker/ShareDialog';
import SettingsModal from '@/components/poker/SettingsModal';
import StartScreen from '@/components/poker/StartScreen';
import EndSessionDialog from '@/components/poker/EndSessionDialog';
import SettleUpScreen from '@/components/poker/SettleUpScreen';
import { seedCashLedger, seedCashLedgerFromHand, recordCashBuyIn, recordCashOut } from '@/lib/cashLedger';
import BreakDialog from '@/components/poker/BreakDialog';
import GameOverScreen from '@/components/poker/GameOverScreen';
import SetLevelDialog from '@/components/poker/SetLevelDialog';
import BombPotDialog from '@/components/poker/BombPotDialog';
import CompactModeView from '@/components/poker/CompactModeView';
import GoModeView from '@/components/poker/GoModeView';
import { findPlanForHand } from '@/lib/tempGameScheduler';
import { dealGoHoleCards, goHoleSize, fillGoCommunityCards, runOutGoBoardIfFrozen, dealNextGoStreet, setGoRunTimes, getDefaultStackRounding, getLowestDenomination } from '@/lib/goMode';
import VerifyTableTotalModal from '@/components/poker/VerifyTableTotalModal';
import LiveChipUndoBar from '@/components/poker/LiveChipUndoBar';
import { loadTableAppearance, saveTableAppearance } from '@/lib/tableAppearance';
import { Undo2, Eye, EyeOff, Share2, Save, Power, Rewind, FastForward, Snowflake, Clock, UserPlus, Minimize2, Maximize2, Zap, Settings, ChevronDown, ChevronUp, Calculator } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { sessionStore } from '@/lib/sessionStore';
import { useAuth } from '@/lib/AuthContext';
import { mttStore } from '@/lib/mttStore';
import {
  publishLive, getShareCode, setShareCode, ensureSaveCode, saveNow, loadSavedSession,
  discardSavedSession, getSaveStatus, subscribeSaveStatus, setSessionToken,
} from '@/lib/liveSync';
import { mergeHandHistories } from '@/lib/handHistoryMerge';
import { saveCompletedSession } from '@/lib/completedSessionsStore';
import { saveHandHistory, findHandHistoryByCode, deleteHandHistory } from '@/lib/handHistoriesStore';
import {
  startHand, applyAction, reconcileHandHideAmounts, dealNextStreet, fillBoard, endHand, computePots, awardPots, nextHand,
  positionForSeat, getButtonIndex, firstActiveAfter, money, formatPotAmount, formatPotOutcome, formatSessionName, getMultipleBoardWinPercentages, potTotal, STREET_LABEL, calcEquity, VARIANTS, GAME_TYPES, variantMeta, tryAutoWinners, winningHandCards, refundUncontestedPots, effectiveHoleSize, holeCardsComplete, recomputeBlindsForLevel, postBlinds, bbaPotOpts, recordOutOfTurn, formatBlinds, bettingFrozen, isAllInShowdown, parseAmount, clone, calcAnteForType,
  anteForLevel, rankDisplay, SUIT_SYMBOL,
  goDiscardStage, rebuyBlocker, isPotLimitVariant, goModeSupported, isBombPotVariant, isIndianPokerVariant, isNoBoardVariant, normalizeIndianPokerConfig, indianPokerTopCardLabel, isIndianPokerTopCard, isAllInOrFoldVariant, aofDefaultStackBB,
} from '@/lib/poker';
import { rewardFor, mixedRewardFor } from '@/lib/sevenTwoPatterns';
import { suggestAnte } from '@/lib/poker';
import { suggestNextBlinds, suggestNextAnte } from '@/lib/tournamentStructures';
import { advanceToNextHand, initLevelTimer, advanceTimerSegment, removeScheduleStops, pauseLevelTimer, resumeLevelTimer, levelTimerState, formatTimer, formatTimerLabel, nudgeLevelTimer, scheduledLevelNumber, appliedLevelNumber } from '@/lib/levelTimer';
import { playBlindUpChime } from '@/lib/chime';
import { minChipForBlinds, roundHandToMinChip } from '@/lib/tableRules';
import { buildBustRecovery, recoveryChips } from '@/lib/bustRecovery';

// GO Mode pineapple games: flag the hand once the discard step is due. For Pineapple the
// flop stays face down until the discards are in; Crazy/Lazy Pineapple have a visible board.
function applyGoDiscardGate(h, holeCards) {
  const stage = goDiscardStage(h);
  if (!stage) return h;
  const due = stage === 'preflop'
    ? h.street === 'flop'
    : stage === 'flop'
      ? h.street === 'flop'
      : (h.street === 'river' || h.street === 'ocean');
  if (!due) return h;
  const withBoard = stage === 'preflop' ? h : fillGoCommunityCards(h, holeCards);
  return { ...withBoard, cpNeedsDiscard: true };
}

export default function PokerTracker() {
  const [helpOn, setHelpOn] = useState(() => { try { return localStorage.getItem('poker_help_mode') === '1'; } catch { return false; } });
  useEffect(() => { try { localStorage.setItem('poker_help_mode', helpOn ? '1' : '0'); } catch {} }, [helpOn]);
  const [config, setConfig] = useState(() => sessionStore.get().config);
  const [hand, setHand] = useState(() => sessionStore.get().hand);
  const [history, setHistory] = useState(() => sessionStore.get().undoHistory || []);
  const [redoHistory, setRedoHistory] = useState([]);
  const [sessionHandCount, setSessionHandCount] = useState(() => sessionStore.get().history.length);
  const [showSetup, setShowSetup] = useState(false);
  const [showEnd, setShowEnd] = useState(false);
  const [showBlinds, setShowBlinds] = useState(false);
  const [blindsPrefill, setBlindsPrefill] = useState(null);
  const [preplannerLevel, setPreplannerLevel] = useState(false);
  const [gameOver, setGameOver] = useState(() => sessionStore.get().gameOver);
  const [holeCards, setHoleCards] = useState(() => sessionStore.get().holeCards || {});
  const [equity, setEquity] = useState(null);
  const [hideAmounts, setHideAmounts] = useState(() => Boolean(sessionStore.get().hideAmounts));
  const [showStacksRow, setShowStacksRow] = useState(() => sessionStore.get().showStacksRow ?? false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showVerifyTotal, setShowVerifyTotal] = useState(false);
  const [isFullScreen, setIsFullScreen] = useState(() => Boolean(sessionStore.get().isFullScreen));
  const updateHideAmounts = (nextVal) => {
    const resolved = typeof nextVal === 'function' ? nextVal(hideAmounts) : Boolean(nextVal);
    setHideAmounts(resolved);
    if (resolved) {
      setShowStacksRow(false);
    }
    if (!isGoMode) {
      const currentHandNum = hand?.handNumber;
      const reconciledHand = hand ? reconcileHandHideAmounts(hand, resolved) : hand;
      setHand((prev) => (prev ? reconcileHandHideAmounts(prev, resolved) : prev));
      setHistory((prevHist) =>
        Array.isArray(prevHist)
          ? prevHist.map((snap) => (snap ? reconcileHandHideAmounts(snap, resolved) : snap))
          : prevHist
      );
      if (currentHandNum != null && reconciledHand) {
        sessionStore.set((s) => ({
          ...s,
          hideAmounts: resolved,
          ...(resolved ? { showStacksRow: false } : {}),
          history: Array.isArray(s.history)
            ? s.history.map((item) =>
                item && item.handNumber === currentHandNum
                  ? {
                      ...item,
                      hideAmounts: resolved,
                      actions: reconciledHand.actionHistory,
                      actionHistory: reconciledHand.actionHistory,
                    }
                  : item
              )
            : s.history,
        }));
      }
    }
  };
  const [showRebuy, setShowRebuy] = useState(false);
  const [showAofHandEnd, setShowAofHandEnd] = useState(false);
  const [showReentry, setShowReentry] = useState(false);
  const [ruleNotice, setRuleNotice] = useState(null);
  const [showLateEntry, setShowLateEntry] = useState(false);
  const [showBombPotModal, setShowBombPotModal] = useState(false);
  const [runTimesInput, setRunTimesInput] = useState('2');
  const [runTimesApplied, setRunTimesApplied] = useState(1);
  const [freezeStacks, setFreezeStacks] = useState(true);
  const [frozenStacks, setFrozenStacks] = useState({});
  const [displayUnit, setDisplayUnit] = useState(() => {
    try {
      return localStorage.getItem('poker_display_unit') || 'chips';
    } catch (_) {
      return 'chips';
    }
  });
  const [showPosition, setShowPosition] = useState(true);
  const [suitColors, setSuitColors] = useState(2);
  const [actionDisplayMode, setActionDisplayMode] = useState('all');
  const [boardPanelOpen, setBoardPanelOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [tableAppearance, setTableAppearance] = useState(() => loadTableAppearance());
  const updateTableAppearance = (patch) => {
    setTableAppearance((prev) => {
      const next = { ...prev, ...patch };
      saveTableAppearance(next);
      return next;
    });
  };
  useEffect(() => {
    setRedoHistory([]);
  }, [hand?.handNumber]);
  const [isGoMode, setIsGoMode] = useState(() => config?.isGoMode || hand?.isGoMode || false);
  const [stackRounding, setStackRounding] = useState(() => config?.stackRounding || hand?.stackRounding || getDefaultStackRounding(config?.smallBlind || hand?.smallBlind || 25));
  // Per-player GO-mode display prefs (chips/BB, deck colors, optional 3-digit hole-card PIN)
  const [goPlayerPrefs, setGoPlayerPrefs] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(`poker_go_player_prefs_${getShareCode() || 'local'}`) || '{}');
    } catch {
      return {};
    }
  });
  const updateGoPlayerPrefs = (playerId, patch) => {
    if (playerId == null) return;
    setGoPlayerPrefs((prev) => {
      const merged = { ...(prev[playerId] || {}), ...patch };
      if (!merged.pin) delete merged.pin;
      const next = { ...prev, [playerId]: merged };
      try {
        localStorage.setItem(`poker_go_player_prefs_${getShareCode() || 'local'}`, JSON.stringify(next));
      } catch {}
      return next;
    });
  };
  const [goHoleCards, setGoHoleCards] = useState(() => sessionStore.get().goHoleCards || {});
  const [goDiscards, setGoDiscards] = useState({});
  const [goExposed, setGoExposed] = useState({});
  const [goExposeDone, setGoExposeDone] = useState(false);
  const [bustRecovery, setBustRecovery] = useState(null);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  // Which player's GO settings the modal edits: the player whose turn it is (the one holding the phone)
  const goSettingsPlayer = isGoMode && hand?.players ? hand.players[hand.currentPlayer] : null;
  const [discards, setDiscards] = useState({});
  // Pirate Poker: playerId -> index of the hole card that was turned face up.
  const [pirateExposed, setPirateExposed] = useState({});
  const [pirateDone, setPirateDone] = useState(false);
  const [actionError, setActionError] = useState('');
  const [showShare, setShowShare] = useState(false);
  const [shareVersion, setShareVersion] = useState(0);
  const [savedSession, setSavedSession] = useState(null);
  const [savedUpdatedAt, setSavedUpdatedAt] = useState(null);
  const [resumeChecked, setResumeChecked] = useState(false);
  const [showEndSession, setShowEndSession] = useState(false);
  const [showSettleUp, setShowSettleUp] = useState(false);
  const [endingSession, setEndingSession] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [showBreak, setShowBreak] = useState(false);
  const [showRaceOverride, setShowRaceOverride] = useState(null);
  const [showSetLevel, setShowSetLevel] = useState(false);
  const [bonusApplied, setBonusApplied] = useState(false);
  const [sevenTwoFoldWinner, setSevenTwoFoldWinner] = useState(null);
  const [pendingIpFold, setPendingIpFold] = useState(null);

  // Compact Mode state (auto-enabled on small screens, persists preference)
  const [isCompactMode, setIsCompactMode] = useState(() => {
    try {
      const saved = localStorage.getItem('poker_compact_mode');
      if (saved !== null) return saved === 'true';
    } catch (_) {}
    return typeof window !== 'undefined' && window.innerWidth < 768;
  });

  useEffect(() => {
    try {
      localStorage.setItem('poker_compact_mode', String(isCompactMode));
    } catch (_) {}
  }, [isCompactMode]);

  useEffect(() => {
    if (hand) {
      document.title = `${formatSessionName(hand)} | Poker Action Tracker`;
    }
  }, [hand?.variant, hand?.bombPot, hand?.handNumber]);

  useEffect(() => {
    if (isGoMode && hand && hand.players && hand.players.length > 0) {
      setGoHoleCards((prev) => {
        const keys = Object.keys(prev || {});
        if (keys.length === 0 || (hand?.street === 'preflop' && (!hand?.actionHistory || hand.actionHistory.length === 0))) {
          return dealGoHoleCards(hand.players, goHoleSize(hand), hand.communityCards, hand.variant);
        }
        return prev;
      });
    }
  }, [isGoMode, hand?.handNumber, hand?.street]);

  // GO Mode pineapple discard step: apply every pick once all live players have chosen.
  useEffect(() => {
    if (!isGoMode || !hand || !hand.cpNeedsDiscard || hand.cpDiscarded) return;
    const live = (hand.players || []).filter((p) => p.status !== 'folded');
    if (!live.length || !live.every((p) => goDiscards[p.id] != null)) return;
    const nextHole = {};
    Object.entries(goHoleCards).forEach(([pid, cards]) => {
      const di = goDiscards[pid];
      nextHole[pid] = Array.isArray(cards) && di != null ? cards.filter((_, i) => i !== di) : cards;
    });
    const cleared = fillGoCommunityCards({ ...hand, cpDiscarded: true, cpNeedsDiscard: false }, nextHole);
    const targetLen = (cleared.variant === 'three_two_one' || cleared.variant === 'ocean') ? 6 : 5;
    const realCommLen = (cleared.communityCards || []).filter((c) => c && !c.hidden).length;
    if (cleared.phase === 'ended' || (cleared.currentPlayer === -1 && realCommLen >= targetLen)) {
      const w = tryAutoWinners(cleared, nextHole);
      if (w) {
        const awarded = awardPots(cleared, w.winnersA, { winnersB: w.winnersB, winnersC: w.winnersC, winnersLow: w.winnersLow, holeCards: nextHole });
        setGoHoleCards(nextHole);
        setHand(awarded);
        setGoDiscards({});
        advanceAfterAward(awarded);
        return;
      }
    }
    setGoHoleCards(nextHole);
    setHand(cleared);
    setGoDiscards({});
  }, [goDiscards, goHoleCards, isGoMode, hand?.cpNeedsDiscard, hand?.cpDiscarded, hand?.handNumber]);

  useEffect(() => { setGoDiscards({}); setGoExposed({}); setGoExposeDone(false); }, [hand?.handNumber]);

  const handleGoExposePick = (playerId, cardIndex) => {
    setGoExposed((prev) => ({ ...prev, [playerId]: cardIndex }));
  };
  const handleGoExposeConfirm = () => setGoExposeDone(true);

  const handleGoDiscardPick = (playerId, cardIndex) => {
    setGoDiscards((prev) => ({ ...prev, [playerId]: cardIndex }));
  };

  // Auto-adjust GO Mode stack approximation on level changes / color ups (never override manual 'exact')
  useEffect(() => {
    if (!hand || !isGoMode) return;
    const lowest = getLowestDenomination(hand);
    const def = getDefaultStackRounding(lowest);
    setStackRounding((prev) => {
      if (prev === 'exact') return prev;
      const curVal = Number(prev);
      if (!curVal || curVal < def) {
        return def;
      }
      return prev;
    });
  }, [hand?.blindLevel, hand?.tLevel, hand?.smallBlind, hand?.chipDenominations, isGoMode]);

  // GO runs without scheduled color-ups, so a level that brings a bigger minimum
  // chip rounds every bet to it and tops stacks up the way a live color-up does.
  const goMinChipRef = useRef(null);
  useEffect(() => {
    if (!isGoMode || !hand) {
      goMinChipRef.current = null;
      return;
    }
    const chip = minChipForBlinds(hand.bigBlind);
    const prev = goMinChipRef.current;
    goMinChipRef.current = chip;
    if (prev == null || prev === chip) return;
    setHand((h) => (h ? roundHandToMinChip(h, chip) : h));
  }, [hand?.bigBlind, isGoMode]);

  // Action Clock System
  const [shotClockEnabled, setShotClockEnabled] = useState(true);
  const [calledClockActive, setCalledClockActive] = useState(false);
  const [actionClockSecondsLeft, setActionClockSecondsLeft] = useState(null);
  const [actionClockTotal, setActionClockTotal] = useState(null);
  const [actionClockType, setActionClockType] = useState(null); // 'shot_clock' | 'call_clock'

  const getBaseActionSeconds = (h) => {
    const cfg = h?.clockConfig;
    if (!cfg) return 30;
    if (cfg.timeBankMode === 'single') {
      return Number(cfg.singleSeconds) || 30;
    }
    if (h.street === 'preflop') {
      return Number(cfg.preflopSeconds) || 20;
    }
    if (cfg.postflopSplitStreet) {
      if (h.street === 'flop') return Number(cfg.flopSeconds) || 40;
      if (h.street === 'turn') return Number(cfg.turnSeconds) || 40;
      if (h.street === 'river' || h.street === 'ocean') return Number(cfg.riverSeconds) || 40;
    }
    return Number(cfg.postflopSeconds) || 40;
  };

  const handleCallClock = () => {
    if (!hand || hand.currentPlayer < 0) return;
    if (calledClockActive) {
      setCalledClockActive(false);
      setActionClockSecondsLeft(null);
      setActionClockTotal(null);
      setActionClockType(null);
      return;
    }
    const sec = Number(hand.clockConfig?.callClockSeconds) || 30;
    setCalledClockActive(true);
    setActionClockSecondsLeft(sec);
    setActionClockTotal(sec);
    setActionClockType('call_clock');
  };

  const handleUseTimeBank = (playerId) => {
    if (!hand) return;
    setHand((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        players: prev.players.map((p) => {
          if (p.id === playerId) {
            const banks = p.timeBanks ?? prev.clockConfig?.initialTimeBanks ?? 3;
            if (banks <= 0) return p;
            return { ...p, timeBanks: banks - 1, usedBanks: (p.usedBanks || 0) + 1 };
          }
          return p;
        }),
      };
    });
    if (hand.currentPlayer >= 0 && hand.players[hand.currentPlayer]?.id === playerId) {
      const addSec = Number(hand.clockConfig?.timeBankAddSeconds) || 30;
      setActionClockSecondsLeft((curr) => (curr != null ? curr + addSec : addSec));
      setActionClockTotal((curr) => (curr != null ? curr + addSec : addSec));
    }
  };

  const handleAdjustTimeBanks = (playerId, delta) => {
    if (!hand) return;
    setHand((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        players: prev.players.map((p) => {
          if (p.id === playerId) {
            const banks = Math.max(0, (p.timeBanks ?? prev.clockConfig?.initialTimeBanks ?? 3) + delta);
            return { ...p, timeBanks: banks };
          }
          return p;
        }),
      };
    });
  };

  const currentActionKey = hand && hand.phase === 'playing' && hand.currentPlayer >= 0
    ? `${hand.handNumber}-${hand.street}-${hand.currentPlayer}`
    : null;

  useEffect(() => {
    setCalledClockActive(false);

    if (!hand || hand.phase !== 'playing' || hand.currentPlayer < 0) {
      setActionClockSecondsLeft(null);
      setActionClockTotal(null);
      setActionClockType(null);
      return;
    }

    const clockSys = hand.clockConfig?.clockSystem || 'call_clock';
    if (clockSys === 'time_banks' && shotClockEnabled) {
      const baseSec = getBaseActionSeconds(hand);
      setActionClockSecondsLeft(baseSec);
      setActionClockTotal(baseSec);
      setActionClockType('shot_clock');
    } else {
      setActionClockSecondsLeft(null);
      setActionClockTotal(null);
      setActionClockType(null);
    }
  }, [currentActionKey, shotClockEnabled, hand?.clockConfig?.clockSystem]);

  useEffect(() => {
    if (actionClockSecondsLeft == null) return;
    if (!hand || hand.phase !== 'playing' || hand.currentPlayer < 0) return;

    if (actionClockSecondsLeft <= 0) {
      const cp = hand.players[hand.currentPlayer];
      if (!cp) return;

      if (actionClockType === 'shot_clock') {
        const banks = cp.timeBanks ?? hand.clockConfig?.initialTimeBanks ?? 3;
        if (banks > 0) {
          // Automatically deduct 1 time bank, increment usedBanks, and reset timer
          setHand((prev) => {
            if (!prev || prev.currentPlayer < 0) return prev;
            return {
              ...prev,
              players: prev.players.map((p, idx) =>
                idx === prev.currentPlayer
                  ? { ...p, timeBanks: Math.max(0, (p.timeBanks ?? 3) - 1), usedBanks: (p.usedBanks || 0) + 1 }
                  : p
              ),
            };
          });
          const addSec = Number(hand.clockConfig?.timeBankAddSeconds) || 30;
          setActionClockSecondsLeft(addSec);
          setActionClockTotal(addSec);
          return;
        }
      }

      // If out of time banks or called clock expired: auto-fold if facing a bet, auto-check if facing no bet
      const toCall = (hand.currentBet || 0) - (cp.currentBet || 0);
      setCalledClockActive(false);
      setActionClockSecondsLeft(null);
      setActionClockTotal(null);
      setActionClockType(null);
      handleAction(toCall > 0 ? 'fold' : 'check');
      return;
    }

    const timer = setTimeout(() => {
      setActionClockSecondsLeft((prev) => (prev != null && prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => clearTimeout(timer);
  }, [actionClockSecondsLeft, actionClockType, hand]);

  const offeredRaceRef = useRef(null);
  const recordedHandNumbers = useRef(new Set());
  const { isAuthenticated } = useAuth();
  const saveStatus = useSyncExternalStore(subscribeSaveStatus, getSaveStatus, getSaveStatus);

  useEffect(() => {
    try {
      localStorage.setItem('poker_display_unit', displayUnit);
    } catch (_) {}
  }, [displayUnit]);

  useEffect(() => {
    sessionStore.set({
      config,
      hand,
      gameOver,
      sessionStartedAt: sessionStore.get().sessionStartedAt,
      hideAmounts,
      showStacksRow,
      displayUnit,
      holeCards,
      goHoleCards,
      undoHistory: history,
      isFullScreen,
    });
  }, [config, hand, gameOver, hideAmounts, showStacksRow, displayUnit, holeCards, goHoleCards, history, isFullScreen]);

  // Blind-up chime: fire whenever the applied blind level advances, however
  // it advanced (timer, manual Next Level, color-up race, Director-style skip).
  const prevBlindLevelRef = useRef(hand?.blindLevel ?? 0);
  useEffect(() => {
    const lvl = hand?.blindLevel ?? 0;
    if (lvl > prevBlindLevelRef.current) playBlindUpChime();
    prevBlindLevelRef.current = lvl;
  }, [hand?.blindLevel]);

  useEffect(() => {
    if (!hand || hand.mode !== 'tournament') return;
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      const adv = advanceTimerSegment(hand, t);
      if (adv !== hand) setHand(adv);
    }, 1000);
    return () => clearInterval(id);
  }, [hand]);

  // GO mode is played online, so scheduled breaks and chip races are skipped.
  useEffect(() => {
    if (!isGoMode || !hand) return;
    setHand((prev) => {
      const next = removeScheduleStops(prev);
      return next === prev ? prev : next;
    });
  }, [isGoMode, hand]);

  useEffect(() => {
    if (!hand || !hand.pendingRace) return;
    const isIdle = !hand.actionHistory || hand.actionHistory.length === 0;
    if (hand.phase !== 'awarded' && !isIdle) return;
    const rc = hand.pendingRace;
    const key = `${rc.tLevel}:${rc.retired}-${rc.replacement}`;
    if (offeredRaceRef.current === key) return;
    offeredRaceRef.current = key;
    setShowRaceOverride(rc);
    setShowBreak(true);
  }, [hand]);

  useEffect(() => {
    if (!hand || !hand.pendingMissedRaces || !hand.pendingMissedRaces.length) return;
    if (hand.phase !== 'awarded') return;
    const races = hand.pendingMissedRaces;
    const key = 'missed:' + races.map((r) => `${r.tLevel}:${r.retired}-${r.replacement}`).join(',');
    if (offeredRaceRef.current === key) return;
    offeredRaceRef.current = key;
    setShowRaceOverride(races[0]);
    setShowBreak(true);
  }, [hand]);

  useEffect(() => { if (hand) ensureSaveCode(); }, [hand]);
  useEffect(() => {
    publishLive({
      config,
      hand,
      gameOver,
      equity,
      hideAmounts,
      showStacksRow,
      showPosition,
      suitColors,
      actionDisplayMode,
      displayUnit,
      tableTheme: tableAppearance.tableTheme,
      deckStyle: tableAppearance.deckStyle,
      tableAnimations: tableAppearance.tableAnimations,
      holeCards,
      isGoMode,
      history: sessionStore.get().history,
    });
  }, [config, hand, gameOver, equity, hideAmounts, showStacksRow, showPosition, suitColors, actionDisplayMode, displayUnit, tableAppearance, holeCards, isGoMode, shareVersion, sessionHandCount]);

  useEffect(() => {
    if (!hand || !hand.players) return;
    const snap = {};
    hand.players.forEach((p) => {
      snap[p.seat] = p.initialStack != null ? p.initialStack : p.stack;
    });
    setFrozenStacks(snap);
  }, [hand?.handNumber]);

  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const code = urlParams.get('code') || urlParams.get('resume');
    if (code && code !== getShareCode()) {
      setShareCode(code);
      setResumeChecked(false);
    }
    if (hand || resumeChecked) return;
    if (isAuthenticated) { setResumeChecked(true); return; }
    let cancelled = false;
    loadSavedSession().then((res) => {
      if (cancelled) return;
      if (res) { setSavedSession(res.saved); setSavedUpdatedAt(res.updatedAt); }
      setResumeChecked(true);
    }).catch(() => { if (!cancelled) setResumeChecked(true); });
    return () => { cancelled = true; };
  }, [hand, resumeChecked, location.pathname, location.search, isAuthenticated]);

  useEffect(() => {
    const s = sessionStore.get();
    if (s.hand !== hand || s.config !== config || s.gameOver !== gameOver) {
      setConfig(s.config); setHand(s.hand); setGameOver(s.gameOver);
    }
    if (s.holeCards && s.holeCards !== holeCards) setHoleCards(s.holeCards);
    if (s.goHoleCards && s.goHoleCards !== goHoleCards) setGoHoleCards(s.goHoleCards);
    if (s.undoHistory && s.undoHistory !== history) setHistory(s.undoHistory);
    if (s.hideAmounts !== undefined && s.hideAmounts !== hideAmounts) setHideAmounts(Boolean(s.hideAmounts));
    if (s.showStacksRow !== undefined && s.showStacksRow !== showStacksRow) setShowStacksRow(Boolean(s.showStacksRow));
    if (s.isFullScreen !== undefined && s.isFullScreen !== isFullScreen) setIsFullScreen(Boolean(s.isFullScreen));
  }, [location.pathname]);

  const recordHand = (h) => {
    if (recordedHandNumbers.current.has(h.handNumber)) return;
    recordedHandNumbers.current.add(h.handNumber);
    const pos = positions(h);
    const activeHoles = isGoMode ? goHoleCards : holeCards;
    const resolvedHoles = clone(activeHoles || {});
    const isBlindFreeVar = isBombPotVariant(h.variant) || isIndianPokerVariant(h.variant);
    sessionStore.addHand({
      handNumber: h.handNumber,
      mode: h.mode || config?.mode || 'cash',
      variant: h.variant,
      gameType: h.gameType,
      currency: h.currency,
      hideAmounts: Boolean(hideAmounts),
      buttonSeat: h.buttonSeat,
      sbSeat: h.sbSeat,
      bbSeat: h.bbSeat,
      smallBlind: isBlindFreeVar ? 0 : h.smallBlind,
      bigBlind: isBlindFreeVar ? 0 : h.bigBlind,
      thirdBlind: h.thirdBlind,
      fourthBlind: h.fourthBlind,
      anteType: h.anteType,
      anteAmount: h.anteAmount,
      bombAmount: h.bombAmount,
      bombPot: h.bombPot,
      bombBoards: h.bombBoards,
      ...(h.indianPokerConfig ? { indianPokerConfig: clone(h.indianPokerConfig) } : {}),
      ...(h.rollOverPot ? { rollOverPot: h.rollOverPot } : {}),
      ...(h.nextRollOverPot ? { nextRollOverPot: h.nextRollOverPot } : {}),
      ...(h.pendingPenaltyRollover ? { pendingPenaltyRollover: h.pendingPenaltyRollover } : {}),
      ...(Array.isArray(h.penalties) && h.penalties.length ? { penalties: clone(h.penalties) } : {}),
      runTimes: Math.max(1, Math.min(3, Number(h.runTimes) || (h.boardC?.length ? 3 : h.boardB?.length ? 2 : 1))),
      doubleBoard: h.doubleBoard,
      killPot: h.killPot,
      halfKill: h.halfKill,
      notes: h.sideNotes || [],
      communityCards: clone(h.communityCards || []),
      boardB: clone(h.boardB || []),
      boardC: clone(h.boardC || []),
      actions: clone(h.actionHistory || []),
      actionHistory: clone(h.actionHistory || []),
      holeCards: resolvedHoles,
      pots: clone(h.pots || []),
      winners: clone(h.winners || []),
      refunds: clone(h.refunds || []),
      players: (h.players || []).map((p, i) => ({
        id: p.id,
        name: p.name,
        seat: p.seat,
        stack: p.stack,
        endStack: p.stack,
        initialStack: p.initialStack,
        totalBet: p.totalBet,
        antePaid: p.antePaid,
        status: p.status,
        position: pos[i] || '',
        holeCards: resolvedHoles[p.id] ? clone(resolvedHoles[p.id]) : [],
      })),
    });
    setSessionHandCount(sessionStore.get().history.length);
  };

  const setupInitial = useMemo(() => {
    if (!hand) return config;
    return {
      ...config,
      ...hand,
      isMidGame: true,
      isGoMode,
      stackRounding,
      variant: hand.variant || config?.variant,
      gameType: hand.gameType || config?.gameType,
      smallBlind: hand.smallBlind ?? config?.smallBlind,
      bigBlind: hand.bigBlind ?? config?.bigBlind,
      anteAmount: hand.anteAmount ?? config?.anteAmount,
      anteType: hand.anteType || config?.anteType,
      doubleBoard: hand.doubleBoard ?? config?.doubleBoard,
      bombPot: hand.bombPot ?? config?.bombPot,
      bombAmount: hand.bombAmount ?? config?.bombAmount,
      players: (hand.players || []).map((p) => ({
        seat: p.seat,
        name: p.name,
        stack: p.stack, // MID-GAME ONLY: prefill with player's current stack size
        occupied: p.status !== 'eliminated' && p.status !== 'out',
      })),
    };
  }, [hand, config, isGoMode, stackRounding]);

  const positions = (h) => {
    if (!h) return [];
    const n = h.players.length;
    const bi = getButtonIndex(h);
    return h.players.map((_, i) => positionForSeat(n, bi, i, h.variant));
  };

  const resetHoleCards = () => { setHoleCards({}); setEquity(null); setPirateExposed({}); setPirateDone(false); setPendingIpFold(null); };
  const pushHistory = (h) => {
    setHistory((prev) => [...prev, h]);
    setRedoHistory([]);
  };

  const handleSave = (cfg) => {
    if (!hand && (cfg?.mode === 'cash' || cfg?.players?.length)) seedCashLedger(cfg.players || []);
    setConfig(cfg);
    if (cfg.stackRounding !== undefined) setStackRounding(cfg.stackRounding);
    if (hand) {
      const newSchedule = cfg.blindSchedule || [];
      const updatedPlayers = cfg.players.map((cp, idx) => {
        const existing = hand.players.find((p) => p.seat === cp.seat) || hand.players[idx];
        const prevStack = existing?.stack ?? cp.stack;
        const delta = cp.stack - prevStack;
        const nextInitialStack = existing?.initialStack != null
          ? Math.max(0, existing.initialStack + delta)
          : cp.stack;
        return {
          ...(existing || {}),
          id: existing?.id ?? idx,
          name: cp.name || (existing ? existing.name : `Player ${cp.seat}`),
          seat: cp.seat,
          initialStack: nextInitialStack,
          stack: cp.stack,
          currentBet: existing?.currentBet || 0,
          totalBet: existing?.totalBet || 0,
          antePaid: existing?.antePaid || 0,
          status: cp.stack > 0 ? (existing?.status === 'folded' ? 'folded' : 'active') : (existing?.currentBet > 0 || existing?.totalBet > 0 ? 'allin' : 'busted'),
          lastAction: existing?.lastAction || null,
          timeBanks: existing?.timeBanks != null ? existing.timeBanks : (cfg.clockConfig?.initialTimeBanks ?? 3),
          usedBanks: existing?.usedBanks || 0,
        };
      });

      if (hand.mode === 'cash' || cfg.mode === 'cash') {
        updatedPlayers.forEach((p, idx) => {
          const existing = hand.players.find((x) => x.seat === p.seat) || hand.players[idx];
          const d = (Number(p.stack) || 0) - (Number(existing?.stack) || 0);
          if (d > 0) recordCashBuyIn(Number(p.seat), p.name, d);
          else if (d < 0) recordCashOut(Number(p.seat), p.name, -d);
        });
      }

      const snap = {};
      updatedPlayers.forEach((p) => { snap[p.seat] = p.stack; });
      setFrozenStacks(snap);

      setHand((prev) => {
        let updated = {
          ...prev,
          players: updatedPlayers,
          stackRounding: cfg.stackRounding !== undefined ? cfg.stackRounding : prev.stackRounding,
          blindSchedule: newSchedule,
          levelConfig: cfg.levelConfig || prev.levelConfig,
          chipDenominations: cfg.chipDenominations || prev.chipDenominations,
          currency: cfg.currency || prev.currency,
          gameType: cfg.gameType || prev.gameType,
          mode: cfg.mode || prev.mode,
          variant: cfg.variant || prev.variant,
          baseVariant: cfg.variant || prev.baseVariant || prev.variant,
          tableSize: cfg.tableSize || prev.tableSize,
          doubleBoard: !!cfg.doubleBoard,
          baseDoubleBoard: !!cfg.doubleBoard,
          allowStraddle: cfg.straddleType ? cfg.straddleType !== 'none' : !!cfg.allowStraddle,
          straddleType: cfg.straddleType || (cfg.allowStraddle ? 'utg' : 'none'),
          allowMultiStraddle: !!cfg.allowMultiStraddle,
          mandatoryStraddle: !!cfg.mandatoryStraddle,
          bombPot: !!cfg.bombPot,
          baseBombPot: !!cfg.bombPot,
          bombBoards: cfg.bombBoards || (cfg.doubleBoard ? 2 : 1),
          baseBombBoards: cfg.bombBoards || (cfg.doubleBoard ? 2 : 1),
          bombAmount: cfg.bombAmount || prev.bombAmount,
          indianPokerConfig: cfg.indianPokerConfig ? normalizeIndianPokerConfig(cfg.indianPokerConfig) : prev.indianPokerConfig,
          smallBlind: cfg.smallBlind != null ? cfg.smallBlind : prev.smallBlind,
          bigBlind: cfg.bigBlind != null ? cfg.bigBlind : prev.bigBlind,
          thirdBlind: cfg.thirdBlind != null ? cfg.thirdBlind : prev.thirdBlind,
          anteAmount: cfg.anteAmount != null ? cfg.anteAmount : prev.anteAmount,
          anteType: cfg.anteType || prev.anteType,
          sbHalfAnteShortHanded: cfg.sbHalfAnteShortHanded !== undefined ? cfg.sbHalfAnteShortHanded : prev.sbHalfAnteShortHanded,
          shortHandedThreshold: cfg.shortHandedThreshold || prev.shortHandedThreshold,
          bbaEarlyHalfAnte: cfg.bbaEarlyHalfAnte !== undefined ? cfg.bbaEarlyHalfAnte : prev.bbaEarlyHalfAnte,
          bbaEarlyHalfAnteLevel: cfg.bbaEarlyHalfAnteLevel || prev.bbaEarlyHalfAnteLevel,
          smallBet: Number(cfg.smallBet) || prev.smallBet,
          bigBet: Number(cfg.bigBet) || prev.bigBet,
          flMaxRaises: Number(cfg.flMaxRaises) || prev.flMaxRaises,
          lateRegEnabled: cfg.lateRegEnabled !== false,
          lateRegLevel: cfg.lateRegLevel || prev.lateRegLevel,
          tournamentFormat: cfg.tournamentFormat || prev.tournamentFormat,
          maxReEntries: cfg.maxReEntries ?? prev.maxReEntries,
          startingStack: cfg.startingStack || prev.startingStack,
          rebuyPrice: cfg.rebuyPrice,
          rebuyChips: cfg.rebuyChips,
          rebuyRules: cfg.tournamentFormat === 'rebuy' ? (cfg.rebuyRules || prev.rebuyRules || null) : null,
          allowAddOn: cfg.allowAddOn,
          addOnPrice: cfg.addOnPrice,
          addOnChips: cfg.addOnChips,
          bountyConfig: cfg.bountyConfig || prev.bountyConfig,
          pendingLevelIdx: Math.min(prev.pendingLevelIdx || 0, Math.max(0, newSchedule.length - 1)),
          tLevel: Math.min(prev.tLevel || 0, Math.max(0, newSchedule.length - 1)),
          clockConfig: cfg.clockConfig || prev.clockConfig,
          simultaneousEliminationRule: cfg.simultaneousEliminationRule || prev.simultaneousEliminationRule || 'equal',
        };
        if (cfg.firstButton && cfg.firstButton !== 'random') {
          const chosenSeat = Number(cfg.firstButton);
          if (updated.players.some((p) => p.seat === chosenSeat)) {
            updated.buttonSeat = chosenSeat;
          }
        }
        const levelCfgChanged =
          (cfg.levelConfig?.method && cfg.levelConfig.method !== prev.levelConfig?.method) ||
          (cfg.levelConfig?.value != null && Number(cfg.levelConfig.value) !== Number(prev.levelConfig?.value));
        if (levelCfgChanged || (prev.levelHandsCompleted || 0) === 0) {
          updated.levelCount = Math.max(1, updated.players.length);
        }
        const noActionYet = !updated.actionHistory || updated.actionHistory.length === 0;
        if (noActionYet && (updated.street === 'preflop' || isBombPotVariant(updated.variant) || isIndianPokerVariant(updated.variant))) {
          updated = recomputeBlindsForLevel(updated, updated.smallBlind, updated.bigBlind, updated.anteAmount);
        }
        return updated;
      });
      setShowSetup(false);
      return;
    }

    recordedHandNumbers.current.clear();
    const validPlayers = cfg.players.filter((p) => p.occupied !== false);
    const pool = validPlayers.length ? validPlayers : cfg.players;
    let btn;
    if (cfg.firstButton === 'random' || cfg.firstButton == null) {
      const randIdx = Math.floor(Math.random() * pool.length);
      btn = pool[randIdx].seat;
    } else {
      const chosenSeat = Number(cfg.firstButton);
      const exists = pool.some((p) => p.seat === chosenSeat);
      btn = exists ? chosenSeat : pool[0].seat;
    }
    if (cfg.isGoMode !== undefined) setIsGoMode(cfg.isGoMode && goModeSupported(cfg.variant));
    if (cfg.stackRounding !== undefined) setStackRounding(cfg.stackRounding);
    // A fresh game starts everyone on the defaults: chips, 2-color deck, PIN off.
    setGoPlayerPrefs({});
    try { localStorage.removeItem(`poker_go_player_prefs_${getShareCode() || 'local'}`); } catch {}
    const newHand = initLevelTimer(startHand(cfg, btn, 1), cfg.levelConfig);
    setHand(newHand);
    if (cfg.isGoMode) {
      setGoHoleCards(dealGoHoleCards(newHand.players, goHoleSize(newHand), newHand.communityCards, newHand.variant));
    }
    const initFrozen = {};
    cfg.players.forEach((p) => { initFrozen[p.seat] = p.stack; });
    setFrozenStacks(initFrozen);
    setHistory([]);
    setShowSetup(false);
    resetHoleCards();
  };

  const handleBatchAction = (kind, targetId) => {
    if (!hand || hand.currentPlayer < 0 || bettingFrozen(hand)) return 0;
    pushHistory(hand);
    let curHand = clone(hand);
    let count = 0;
    const maxLoops = 25;

    while (curHand.currentPlayer >= 0 && !bettingFrozen(curHand) && count < maxLoops) {
      const actor = curHand.players[curHand.currentPlayer];
      if (!actor || actor.status === 'folded' || actor.status === 'allin') break;

      if (kind === 'fold_to') {
        if (targetId && actor.id === targetId) break;
        const nextH = applyAction(curHand, curHand.currentPlayer, 'fold');
        if (nextH && !nextH.error) {
          curHand = nextH;
          count += 1;
        } else {
          break;
        }
      } else if (kind === 'limp_to') {
        if (targetId && actor.id === targetId) break;
        const currentBet = curHand.currentBet || 0;
        const actorBet = getDisplayStreetBet(curHand, actor);
        const toCall = Math.max(0, currentBet - actorBet);
        const actionType = toCall === 0 ? 'check' : 'call';
        const nextH = applyAction(curHand, curHand.currentPlayer, actionType);
        if (nextH && !nextH.error) {
          curHand = nextH;
          count += 1;
        } else {
          break;
        }
      } else if (kind === 'check_around') {
        const currentBet = curHand.currentBet || 0;
        const actorBet = getDisplayStreetBet(curHand, actor);
        const toCall = Math.max(0, currentBet - actorBet);
        if (toCall > 0) break;
        const nextH = applyAction(curHand, curHand.currentPlayer, 'check');
        if (nextH && !nextH.error) {
          curHand = nextH;
          count += 1;
        } else {
          break;
        }
      } else if (kind === 'fold_around') {
        const nf = curHand.players.filter((p) => p.status !== 'folded');
        if (nf.length <= 1) break;
        const nextH = applyAction(curHand, curHand.currentPlayer, 'fold');
        if (nextH && !nextH.error) {
          curHand = nextH;
          count += 1;
        } else {
          break;
        }
      } else {
        break;
      }
    }

    if (count > 0) {
      setHand(curHand);
    }
    return count;
  };

  const handleAction = (...args) => {
    let type;
    let amount;
    let actingPlayerId = hand?.currentPlayer;

    if (args.length >= 2 && typeof args[1] === 'string') {
      // Called as onAction(playerId, type, amount)
      actingPlayerId = args[0];
      type = args[1];
      amount = args[2];
      if (typeof actingPlayerId === 'string' && hand?.players) {
        const idx = hand.players.findIndex((p) => p.id === actingPlayerId);
        if (idx >= 0) actingPlayerId = idx;
      }
    } else {
      // Called as onAction(type, amount)
      type = args[0];
      amount = args[1];
    }

    if (isIndianPokerVariant(hand?.variant) && type === 'fold') {
      const ipCfg = normalizeIndianPokerConfig(hand.indianPokerConfig);
      const actingP = hand.players?.[actingPlayerId];
      const knownCard = actingP ? (isGoMode ? goHoleCards : holeCards)?.[actingP.id]?.[0] : null;
      if (knownCard) {
        executeAction(actingPlayerId, 'fold', amount, {
          foldedCard: knownCard,
          isTopCardFold: ipCfg.foldPenaltyEnabled && isIndianPokerTopCard(knownCard, ipCfg),
        });
        return;
      }
      if (ipCfg.foldPenaltyEnabled && actingP) {
        setPendingIpFold({
          playerIdx: actingPlayerId,
          playerId: actingP.id,
          playerName: actingP.name,
          topCardLabel: indianPokerTopCardLabel(ipCfg),
          ipCfg,
          amount,
        });
        return;
      }
    }

    executeAction(actingPlayerId, type, amount);
  };

  const executeAction = (actingPlayerId, type, amount, extraOpts = {}) => {
    setCalledClockActive(false);
    let next = applyAction(hand, actingPlayerId, type, amount, { resolveEffective: isGoMode || !hideAmounts, ...extraOpts });
    if (next && next.error) { setActionError(next.error); return; }
    if (isGoMode && next) {
      // Crazy Pineapple discards on the flop, never preflop in GO Mode.
      if (next.variant === 'crazy_pineapple' && next.street === 'preflop') {
        next.cpNeedsDiscard = false;
      }
      const nf = next.players.filter((p) => p.status !== 'folded');
      if (nf.length === 1) {
        next.phase = 'ended';
      } else if (bettingFrozen(next)) {
        // All-in situation with 2+ players: do NOT auto-run all cards.
        // Keep cards as they are, let user manually press Deal Flop / Deal Turn / Deal River!
        next.currentPlayer = -1;
        // Pineapple still needs its preflop discard round before the flop is dealt.
        if (goDiscardStage(next) === 'preflop' && !next.cpDiscarded) {
          next.cpNeedsDiscard = true;
        }
      } else {
        next = applyGoDiscardGate(next, goHoleCards);
        if (!next.cpNeedsDiscard) next = fillGoCommunityCards(next, goHoleCards);
      }
    }
    setActionError('');
    pushHistory(hand);
    const activeHoleCards = isGoMode ? goHoleCards : holeCards;
    if (next.phase === 'ended') {
      const nf = next.players.filter((p) => p.status !== 'folded');
      if (nf.length === 1) {
        const pots = computePots(next.players, bbaPotOpts(next));
        const winners = {};
        pots.forEach((pot, i) => { winners[i] = nf[0].id; });
        const awarded = awardPots(next, winners, { holeCards: activeHoleCards });
        setHand(awarded);
        advanceAfterAward(awarded);
      } else {
        const w = tryAutoWinners(next, activeHoleCards);
        if (w) {
          const awarded = awardPots(next, w.winnersA, { winnersB: w.winnersB, winnersC: w.winnersC, winnersLow: w.winnersLow, holeCards: activeHoleCards });
          setHand(awarded);
          advanceAfterAward(awarded);
        } else {
          setHand(next);
          if (!isGoMode) {
            setShowEnd(true);
          }
        }
      }
    } else {
      setHand(next);
    }
  };

  const handleConfirmIpFold = ({ isTopCardFold, foldedCard }) => {
    if (!pendingIpFold) return;
    const { playerIdx, playerId, amount } = pendingIpFold;
    setPendingIpFold(null);
    if (foldedCard && playerId != null) {
      setHoleCards((prev) => ({ ...prev, [playerId]: [foldedCard] }));
    }
    executeAction(playerIdx, 'fold', amount, { isTopCardFold, foldedCard });
  };

  const handleGoRunTimes = (times) => {
    if (!hand || !isGoMode || hand.mode !== 'cash') return;
    setHand((prev) => setGoRunTimes(prev, times));
  };

  const handleDealNextGoStreet = () => {
    if (!hand || !isGoMode) return;
    const dealing = dealNextGoStreet(hand, goHoleCards);
    const next = applyGoDiscardGate(dealing, goHoleCards);
    if (next.cpNeedsDiscard) {
      setHand(next);
      return;
    }
    const activeHoleCards = goHoleCards;
    const targetLen = (next.variant === 'three_two_one' || next.variant === 'ocean') ? 6 : 5;
    const finalStreet = next.variant === 'ocean' ? 'ocean' : 'river';
    const runTimes = Math.max(1, Math.min(3, Number(next.runTimes) || (next.doubleBoard ? 2 : 1)));
    const allBoardsComplete = next.communityCards.length >= targetLen
      && (runTimes < 2 || (next.boardB?.length || 0) >= targetLen)
      && (runTimes < 3 || (next.boardC?.length || 0) >= targetLen);
    if (allBoardsComplete || (runTimes === 1 && next.street === finalStreet)) {
      const w = tryAutoWinners(next, activeHoleCards);
      if (w) {
        const awarded = awardPots(next, w.winnersA, { winnersB: w.winnersB, winnersC: w.winnersC, winnersLow: w.winnersLow, holeCards: activeHoleCards });
        recordHand(awarded);
        setHand(awarded);
        advanceAfterAward(awarded);
        return;
      }
    }
    setHand(next);
  };

  const handleRecordOutOfTurn = (playerId, kind, amount) => {
    if (playerId == null || !kind) return;
    pushHistory(hand);
    setHand(recordOutOfTurn(hand, playerId, kind, amount));
  };

  const handleFoldOutOfTurn = (playerId) => {
    if (playerId == null) return;
    const savedTurn = hand.currentPlayer;
    const next = applyAction(hand, playerId, 'fold', undefined, { resolveEffective: isGoMode || !hideAmounts });
    if (next && next.error) { setActionError(next.error); return; }
    if (bettingFrozen(next)) {
      next.currentPlayer = -1;
    } else if (savedTurn >= 0 && next.players[savedTurn] && next.players[savedTurn].status === 'active' && next.players[savedTurn].stack > 0) {
      next.currentPlayer = savedTurn;
    } else {
      next.currentPlayer = next.players.findIndex((p) => p.status === 'active' && p.stack > 0);
    }
    setActionError('');
    pushHistory(hand);
    setHand(next);
  };

  const handleDeal = (cards) => {
    const res = dealNextStreet(hand, cards);
    if (res.error) return res;
    pushHistory(hand);
    setHand(res.hand);
    return {};
  };

  const handleDealHidden = () => {
    const res = dealNextStreet(hand, [], true);
    if (res.error) return res;
    pushHistory(hand);
    setHand(res.hand);
    return {};
  };

  const handleFillBoard = (cards) => {
    const res = fillBoard(hand, cards);
    if (res.error) return res;
    pushHistory(hand);
    setHand(res.hand);
    return {};
  };

  const handleDealBoard = (boardIndex, cards) => {
    setHand((prev) => {
      if (!prev) return prev;
      pushHistory(prev);
      const h = clone(prev);
      const targetLen = (h.variant === 'three_two_one' || h.variant === 'ocean') ? 6 : 5;

      if (boardIndex === 1) {
        const existing = (h.communityCards || []).filter((c) => !c.hidden);
        h.communityCards = [...existing, ...cards];
        if (h.variant === 'three_two_one') {
          if (h.communityCards.length >= 6) h.street = 'river';
          else if (h.communityCards.length >= 5) h.street = 'turn';
          else if (h.communityCards.length >= 3) h.street = 'flop';
        } else if (h.variant === 'ocean') {
          if (h.communityCards.length >= 6) h.street = 'ocean';
          else if (h.communityCards.length >= 5) h.street = 'river';
          else if (h.communityCards.length >= 4) h.street = 'turn';
          else if (h.communityCards.length >= 3) h.street = 'flop';
        } else {
          if (h.communityCards.length >= 5) h.street = 'river';
          else if (h.communityCards.length >= 4) h.street = 'turn';
          else if (h.communityCards.length >= 3) h.street = 'flop';
        }
      } else if (boardIndex === 2) {
        const existing = (h.boardB || []).filter((c) => !c.hidden);
        h.boardB = [...existing, ...cards];
      } else if (boardIndex === 3) {
        const existing = (h.boardC || []).filter((c) => !c.hidden);
        h.boardC = [...existing, ...cards];
      }

      const aLen = (h.communityCards || []).filter((c) => !c.hidden).length;
      const isMultiRun = Number(h.runTimes) >= 2 || h.doubleBoard;
      const bLen = isMultiRun ? (h.boardB || []).filter((c) => !c.hidden).length : targetLen;
      const is3x = (Number(h.runTimes) >= 3) || (Number(h.bombBoards) >= 3);
      const cLen = is3x ? (h.boardC || []).filter((c) => !c.hidden).length : targetLen;

      const lastCard = h.communityCards && h.communityCards.length ? h.communityCards[h.communityCards.length - 1] : null;
      const isRedContinuation = h.variant === 'red_river' && aLen >= 5 && lastCard && !lastCard.hidden && (lastCard.suit === 'd' || lastCard.suit === 'h' || lastCard.suit === '♦' || lastCard.suit === '♥');

      if (aLen >= targetLen && bLen >= targetLen && cLen >= targetLen && !isRedContinuation) {
        h.phase = 'ended';
        h.currentPlayer = -1;
        h.street = h.variant === 'ocean' ? 'ocean' : 'river';
        h.message = 'Hand complete – award the pots to finish.';
      } else if (isRedContinuation) {
        h.phase = 'playing';
        h.currentPlayer = -1;
        h.street = 'river';
        h.message = 'Red River card is RED! Deal next river card.';
      } else {
        h.message = `Board ${boardIndex} updated.`;
      }

      return h;
    });
    return {};
  };

  const handleSetBoardCards = (boardIndex, cards) => {
    setHand((prev) => {
      if (!prev) return prev;
      pushHistory(prev);
      const h = clone(prev);
      const targetLen = (h.variant === 'three_two_one' || h.variant === 'ocean') ? 6 : 5;
      const bettingStillOpen = prev.phase === 'playing' && prev.currentPlayer >= 0 && !bettingFrozen(prev);

      let nextCards = cards;
      if (bettingStillOpen) {
        const s = prev.street || 'preflop';
        const is321 = prev.variant === 'three_two_one';
        const isOcean = prev.variant === 'ocean';
        const isRedRiver = prev.variant === 'red_river';
        const maxForStreet =
          s === 'preflop'
            ? 0
            : s === 'flop'
            ? 3
            : s === 'turn'
            ? (is321 ? 5 : 4)
            : s === 'river'
            ? (isOcean ? 5 : isRedRiver ? Math.max(5, (prev.communityCards || []).length) : targetLen)
            : targetLen;
        if (maxForStreet <= 0) return prev;
        nextCards = (cards || []).slice(0, maxForStreet);
      }

      if (boardIndex === 1) {
        h.communityCards = nextCards;
        if (!bettingStillOpen) {
          if (h.variant === 'three_two_one') {
            if (nextCards.length >= 6) h.street = 'river';
            else if (nextCards.length >= 5) h.street = 'turn';
            else if (nextCards.length >= 3) h.street = 'flop';
          } else if (h.variant === 'ocean') {
            if (nextCards.length >= 6) h.street = 'ocean';
            else if (nextCards.length >= 5) h.street = 'river';
            else if (nextCards.length >= 4) h.street = 'turn';
            else if (nextCards.length >= 3) h.street = 'flop';
          } else {
            if (nextCards.length >= 5) h.street = 'river';
            else if (nextCards.length >= 4) h.street = 'turn';
            else if (nextCards.length >= 3) h.street = 'flop';
          }
        }
      } else if (boardIndex === 2) {
        h.boardB = nextCards;
      } else if (boardIndex === 3) {
        h.boardC = nextCards;
      }

      if (bettingStillOpen) {
        return h;
      }

      const aLen = (h.communityCards || []).filter((c) => !c.hidden).length;
      const bLen = (h.boardB || []).filter((c) => !c.hidden).length;
      const isMultiRun = Number(h.runTimes) >= 2 || h.doubleBoard;
      const is3x = (Number(h.runTimes) >= 3) || (Number(h.bombBoards) >= 3);
      const cLen = is3x ? (h.boardC || []).filter((c) => !c.hidden).length : targetLen;

      const lastCard = h.communityCards && h.communityCards.length ? h.communityCards[h.communityCards.length - 1] : null;
      const isRedContinuation = h.variant === 'red_river' && aLen >= 5 && lastCard && !lastCard.hidden && (lastCard.suit === 'd' || lastCard.suit === 'h' || lastCard.suit === '♦' || lastCard.suit === '♥');

      const allComplete = is3x ? (aLen >= targetLen && bLen >= targetLen && cLen >= targetLen) : isMultiRun ? (aLen >= targetLen && bLen >= targetLen) : (aLen >= targetLen);
      if (allComplete && !isRedContinuation) {
        h.phase = 'ended';
        h.currentPlayer = -1;
        h.street = h.variant === 'ocean' ? 'ocean' : 'river';
        h.message = 'Hand complete – award the pots to finish.';
      } else if (isRedContinuation) {
        h.phase = 'playing';
        h.currentPlayer = -1;
        h.street = 'river';
        h.message = 'Red River card is RED! Deal next river card.';
      }

      return h;
    });
  };

  const handleRunIt = (times) => {
    setHand((prev) => {
      if (!prev) return prev;
      const is3x = Number(times) === 3;
      const bCount = is3x ? 3 : 2;
      const curA = prev.communityCards || [];
      const bB = curA.map((c) => ({ ...c }));
      const bC = is3x ? curA.map((c) => ({ ...c })) : [];
      return {
        ...prev,
        doubleBoard: true,
        bombBoards: bCount,
        runTimes: Number(times),
        runItSelected: Number(times),
        boardB: bB,
        boardC: is3x ? bC : [],
      };
    });
  };

  const sevenTwoModeOf = (h) => h?.sideGames?.sevenTwoMode || (h?.sideGames?.sevenTwo ? 'standard' : 'off');
  const sevenTwoActive = (h) => sevenTwoModeOf(h) !== 'off';

  const sevenTwoQualifyingWinner = (awarded) => {
    if (!sevenTwoActive(awarded)) return null;
    const sg = awarded.sideGames || {};
    const tenBB = (Number(awarded.bigBlind) || 0) * 10;
    const mainWinners = awarded.winners.filter((w) => w.potIndex === 0 && w.board !== 'b');
    if (mainWinners.length !== 1) return null;
    const wid = mainWinners[0].playerId;
    const hole = holeCards[wid];
    if (!hole || hole.length < 2) return null;
    const amt = sevenTwoModeOf(awarded) === 'mixed'
      ? mixedRewardFor(sg.sevenTwoMixed, hole, awarded.bigBlind)
      : rewardFor(sg.sevenTwoRewards, hole, tenBB, tenBB);
    if (amt == null || amt <= 0) return null;
    return { playerId: wid, amount: amt };
  };

  const advanceAfterAward = (awarded) => {
    recordHand(awarded);
    if (awarded?.sideGames && awarded.sideGames.standUp === false && config?.sideGames?.standUp) {
      setConfig((prev) => (prev?.sideGames ? { ...prev, sideGames: { ...prev.sideGames, standUp: false } } : prev));
    }
    if (sevenTwoActive(awarded)) {
      const nonFolded = awarded.players.filter((p) => p.status !== 'folded');
      if (nonFolded.length === 1 && !(holeCards[nonFolded[0].id] && holeCards[nonFolded[0].id].length >= 2)) {
        setSevenTwoFoldWinner(nonFolded[0].id);
        setBonusApplied(false);
        return;
      }
      const q = sevenTwoQualifyingWinner(awarded);
      if (q) {
        pushHistory(awarded);
        const bonusAwarded = awardPots(awarded, {}, { bonuses: [q], holeCards });
        setHand(bonusAwarded);
        setBonusApplied(true);
        setSevenTwoFoldWinner(null);
        return;
      }
      setSevenTwoFoldWinner(null);
      setBonusApplied(false);
    }
  };

  const handleSevenTwoAward = (bonus) => {
    if (hand && bonus) {
      pushHistory(hand);
      const bonusAwarded = awardPots(hand, {}, { bonuses: [bonus], holeCards });
      setHand(bonusAwarded);
    }
    setBonusApplied(true);
  };

  const handleSevenTwoSkip = () => {
    setBonusApplied(true);
  };

  const handleConfirmBombPot = ({ variant: bVariant, boardCount, anteAmount, immediate }) => {
    const patch = {
      bombPot: true,
      bombAmount: anteAmount,
      bombBoards: boardCount,
      doubleBoard: boardCount >= 2,
      variant: bVariant || 'plo6',
      baseVariant: hand?.baseVariant || hand?.variant || config?.variant || 'holdem',
      baseDoubleBoard: hand?.baseDoubleBoard !== undefined ? hand?.baseDoubleBoard : (hand?.doubleBoard ?? false),
    };
    if (immediate && hand) {
      const remaining = hand.players
        .filter((p) => p.status !== 'busted')
        .map((p) => {
          const restoredStack = p.initialStack != null
            ? p.initialStack
            : (Number(p.stack || 0) + Number(p.totalBet || 0));
          return {
            ...p,
            stack: restoredStack,
            currentBet: 0,
            totalBet: 0,
            status: 'active',
            lastAction: null,
            hasActed: false,
          };
        })
        .filter((p) => p.stack > 0);
      const nextButtonSeat = hand.buttonSeat || remaining[0]?.seat || 1;
      const bHand = startHand(
        {
          ...config,
          ...hand,
          players: remaining,
          ...patch,
        },
        nextButtonSeat,
        hand.handNumber || 1
      );
      setHand(bHand);
      setHoleCards({});
      setHistory([]);
      setRunTimesApplied(1);
      setRunTimesInput('2');
    } else {
      setHand((prev) => (prev ? { ...prev, nextHandBombPot: patch } : null));
    }
  };

  const handleApplyRunTimes = () => {
    const times = Math.max(1, Math.min(3, Number(runTimesInput) || 2));
    setRunTimesApplied(times);
    setHand((prev) => {
      if (!prev) return prev;
      const h = clone(prev);
      h.runTimes = times;
      h.doubleBoard = times >= 2;
      if (times >= 2 && (!h.boardB || !h.boardB.length)) {
        h.boardB = [{ hidden: true }, { hidden: true }, { hidden: true }];
      }
      if (times >= 3 && (!h.boardC || !h.boardC.length)) {
        h.boardC = [{ hidden: true }, { hidden: true }, { hidden: true }];
      }
      return h;
    });
  };

  const handleSaveTemporaryPlan = (newPlan) => {
    setHand((prev) => {
      if (!prev) return prev;
      const list = [...(prev.temporaryGames || []).filter((p) => p.id !== newPlan.id), newPlan];
      if (newPlan.scheduleType === 'this_hand') {
        return {
          ...prev,
          baseVariant: prev.baseVariant || prev.variant,
          baseDoubleBoard: prev.baseDoubleBoard !== undefined ? prev.baseDoubleBoard : (prev.doubleBoard ?? false),
          baseGameType: prev.baseGameType || prev.gameType || 'no_limit',
          baseBombPot: prev.baseBombPot !== undefined ? prev.baseBombPot : (prev.bombPot ?? false),
          baseBombBoards: prev.baseBombBoards || (prev.bombBoards || 1),
          baseSmallBlind: prev.baseSmallBlind !== undefined ? prev.baseSmallBlind : prev.smallBlind,
          baseBigBlind: prev.baseBigBlind !== undefined ? prev.baseBigBlind : prev.bigBlind,
          variant: newPlan.variant,
          gameType: newPlan.gameType || prev.gameType,
          smallBlind: newPlan.smallBlind ?? prev.smallBlind,
          bigBlind: newPlan.bigBlind ?? prev.bigBlind,
          doubleBoard: !!newPlan.doubleBoard,
          bombPot: !!newPlan.isBombPot,
          bombBoards: newPlan.bombBoards || (newPlan.doubleBoard ? 2 : 1),
          bombAmount: newPlan.bombAmount || prev.bombAmount || (newPlan.bigBlind ? newPlan.bigBlind * 5 : prev.bigBlind * 5),
          isTemporaryGame: true,
          temporaryGameTitle: newPlan.title,
          temporaryGames: list,
        };
      }
      return { ...prev, temporaryGames: list };
    });
  };

  const handleDeleteTemporaryPlan = (planId) => {
    setHand((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        temporaryGames: (prev.temporaryGames || []).filter((p) => p.id !== planId),
      };
    });
  };

  const handleRevertToBaseGame = () => {
    setHand((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        variant: prev.baseVariant || config?.variant || 'holdem',
        doubleBoard: prev.baseDoubleBoard !== undefined ? prev.baseDoubleBoard : Boolean(config?.doubleBoard),
        gameType: prev.baseGameType || config?.gameType || 'no_limit',
        bombPot: prev.baseBombPot !== undefined ? prev.baseBombPot : Boolean(config?.bombPot),
        bombBoards: prev.baseBombBoards || ((prev.baseDoubleBoard ?? config?.doubleBoard) ? 2 : 1),
        smallBlind: prev.baseSmallBlind !== undefined ? prev.baseSmallBlind : (config?.smallBlind ?? prev.smallBlind),
        bigBlind: prev.baseBigBlind !== undefined ? prev.baseBigBlind : (config?.bigBlind ?? prev.bigBlind),
        isTemporaryGame: false,
        temporaryGameTitle: null,
      };
    });
  };

  // A completed session lives in the Complete tab only, so its hand-history entry is removed.
  const dropArchivedHandHistory = (code) => {
    if (!code) return;
    try { deleteHandHistory(code); } catch {}
  };

  // Ends the tournament: records the completed session and shows the winner screen.
  const endTournament = (winner, currentHand) => {
    setGameOver(winner);
    setHand(null);
      const hands = sessionStore.get().history || [];
      if (hands.length > 0 || currentHand) {
        const compSession = {
          id: 'completed_' + Date.now(),
          shareCode: getShareCode() || ('code_' + Date.now()),
          sessionName: formatSessionName(currentHand || { handNumber: hands.length || 1, variant: config?.variant }),
          mode: (currentHand?.mode || config?.mode || 'tournament') === 'tournament' ? 'tournament' : 'cash',
          variant: currentHand?.variant || config?.variant || 'nlh',
          handCount: hands.length,
          currency: currentHand?.currency || config?.currency || '$',
          smallBlind: currentHand?.smallBlind || config?.smallBlind || 25,
          bigBlind: currentHand?.bigBlind || config?.bigBlind || 50,
          playerNames: (currentHand?.players || config?.players || []).map((p) => p.name || `Player ${p.seat}`),
          winnerName: winner?.name || null,
          hands: hands,
          completedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          isCompleted: true,
        };
        saveCompletedSession(compSession);
        dropArchivedHandHistory(compSession.shareCode);
        discardSavedSession().catch(() => {});
      }
  };

  // Restarts play after a bust when the structure still allows a re-entry or rebuy.
  const handleBustRecovery = (elim, kind, force = false) => {
    const rec = bustRecovery;
    if (!rec?.appliedHand) return;
    const base = rec.baseHand || {};
    const isRebuy = kind === 'rebuy';
    const offer = rec.plan?.offers?.find((o) => o.elim?.seat === elim.seat && o.elim?.name === elim.name);
    if (!offer || !offer.allowed) return;
    const offerChips = Number(offer?.chips) > 0 ? Number(offer.chips) : 0;
    const stack = recoveryChips(base, {
      kind,
      chips: offerChips || (isRebuy ? (base.rebuyChips || base.startingStack) : base.startingStack),
    });
    const pending = {
      name: elim.name,
      seat: elim.seat,
      stack,
      reentries: isRebuy ? (Number(elim.reentries) || 0) : (Number(elim.reentries) || 0) + 1,
      rebuys: isRebuy ? (Number(elim.rebuys) || 0) + 1 : (Number(elim.rebuys) || 0),
    };
    if (base.mode === 'cash' && stack > 0) recordCashBuyIn(Number(elim.seat), elim.name, stack);
    const res = nextHand({ ...rec.appliedHand, pendingAdjust: {}, pendingPlayers: [pending] });
    if (!res?.hand) return;
    if (!res.hand.inBreak && (rec.appliedHand.tLevel !== rec.baseHand?.tLevel || Boolean(rec.baseHand?.inBreak) !== Boolean(res.hand.inBreak))) {
      res.hand.levelCount = Math.max(1, res.hand.players.length);
    }
    setBustRecovery(null);
    setHistory([]);
    const snap = {};
    res.hand.players.forEach((p) => {
      snap[p.seat] = p.initialStack != null ? p.initialStack : p.stack;
    });
    setFrozenStacks(snap);
    setHand(res.hand);
    resetHoleCards();
    setBonusApplied(false);
    setSevenTwoFoldWinner(null);
    setRunTimesApplied(1);
    setShowEnd(false);
  };

  const handleBustEnd = () => {
    const rec = bustRecovery;
    if (!rec) return;
    setBustRecovery(null);
    endTournament(rec.winner, rec.baseHand);
  };

  // Cash All-In or Fold: rebuy adds one starting stack (the stack set at setup);
  // rathole removes chips back down to exactly the starting stack.
  const handleAofHandEndConfirm = ({ rebuyIds, ratholeIds, rebuySeats }) => {
    if (!hand) return;
    const bb = Number(hand.bigBlind) || 0;
    const rebuyChips = Number(hand.startingStack) || (aofDefaultStackBB(hand.variant) || 8) * bb; // one starting stack, as set at setup
    const initialStack = Number(hand.startingStack) || rebuyChips;
    const pendingAdjust = { ...(hand.pendingAdjust || {}) };
    const players = hand.players.map((p) => {
      if (rebuyIds.has(p.id)) {
        recordCashBuyIn(Number(p.seat), p.name, rebuyChips);
        pendingAdjust[p.id] = (pendingAdjust[p.id] || 0) + rebuyChips;
        return { ...p, rebuys: (p.rebuys || 0) + 1 };
      }
      if (ratholeIds.has(p.id)) {
        const removed = (Number(p.stack) || 0) - initialStack;
        if (removed > 0) recordCashOut(Number(p.seat), p.name, removed);
        pendingAdjust[p.id] = (pendingAdjust[p.id] || 0) + (initialStack - (Number(p.stack) || 0));
        return p;
      }
      return p;
    });
    const pendingPlayers = [...(hand.pendingPlayers || [])];
    (hand.eliminatedPlayers || []).forEach((e) => {
      if (rebuySeats.has(Number(e.seat))) {
        recordCashBuyIn(Number(e.seat), e.name, rebuyChips);
        pendingPlayers.push({ name: e.name, seat: Number(e.seat), stack: rebuyChips, rebuys: (e.rebuys || 0) + 1 });
      }
    });
    const adjusted = { ...hand, players, pendingAdjust, pendingPlayers };
    setShowAofHandEnd(false);
    setHand(adjusted);
    proceedToNextHand(adjusted);
  };

  const handleAofHandEndSkip = () => {
    setShowAofHandEnd(false);
    proceedToNextHand();
  };

  const proceedToNextHand = (handOverride) => {
    // Guard: callers wired straight to onClick pass the mouse event here; only
    // a real hand object (with players) counts as an override.
    const hasOverride = !!(handOverride && Array.isArray(handOverride.players));
    const srcHand = hasOverride ? handOverride : hand;
    // Cash All-In or Fold: after every hand, pick rebuys/ratholes first.
    if (!hasOverride && srcHand && srcHand.phase === 'awarded' && srcHand.mode === 'cash' && isAllInOrFoldVariant(srcHand.variant)) {
      setShowAofHandEnd(true);
      return;
    }
    if (srcHand && srcHand.phase === 'awarded') {
      recordHand(srcHand);
    }
    let currentHand = srcHand;
    let nextBombPot = null;
    if (srcHand && srcHand.nextHandBombPot) {
      nextBombPot = srcHand.nextHandBombPot;
    }

    const nextHandNum = (currentHand?.handNumber || 1) + 1;
    const nextPlan = findPlanForHand(nextHandNum, currentHand?.temporaryGames || []);

    if (nextPlan) {
      currentHand = {
        ...currentHand,
        baseVariant: currentHand.baseVariant || currentHand.variant,
        baseDoubleBoard: currentHand.baseDoubleBoard !== undefined ? currentHand.baseDoubleBoard : Boolean(currentHand.doubleBoard),
        baseGameType: currentHand.baseGameType || currentHand.gameType || 'no_limit',
        baseBombPot: currentHand.baseBombPot !== undefined ? currentHand.baseBombPot : Boolean(currentHand.bombPot),
        baseBombBoards: currentHand.baseBombBoards || (currentHand.bombBoards || 1),
        baseSmallBlind: currentHand.baseSmallBlind !== undefined ? currentHand.baseSmallBlind : currentHand.smallBlind,
        baseBigBlind: currentHand.baseBigBlind !== undefined ? currentHand.baseBigBlind : currentHand.bigBlind,
        variant: nextPlan.variant,
        gameType: nextPlan.gameType || currentHand.gameType || 'no_limit',
        smallBlind: nextPlan.isBombPot ? 0 : (nextPlan.smallBlind ?? currentHand.smallBlind),
        bigBlind: nextPlan.isBombPot ? 0 : (nextPlan.bigBlind ?? currentHand.bigBlind),
        anteAmount: nextPlan.variant === 'short_deck' ? (nextPlan.anteAmount || 1) : currentHand.anteAmount,
        doubleBoard: !!nextPlan.doubleBoard,
        bombPot: !!nextPlan.isBombPot,
        bombBoards: nextPlan.bombBoards || (nextPlan.doubleBoard ? 2 : 1),
        bombAmount: nextPlan.bombAmount || currentHand.bombAmount || (nextPlan.bigBlind ? nextPlan.bigBlind * 5 : currentHand.bigBlind * 5),
        isTemporaryGame: true,
        temporaryGameTitle: nextPlan.title,
        temporaryGameId: nextPlan.id,
        runTimes: 1,
        runItSelected: null,
        boardB: [],
        boardC: [],
      };
    } else if (nextBombPot) {
      currentHand = {
        ...currentHand,
        nextHandBombPot: nextBombPot,
        runTimes: 1,
        runItSelected: null,
      };
    } else if (currentHand && (currentHand.bombPot || currentHand.isTemporaryGame)) {
      currentHand = {
        ...currentHand,
        bombPot: currentHand.baseBombPot !== undefined ? currentHand.baseBombPot : Boolean(config?.bombPot),
        doubleBoard: currentHand.baseDoubleBoard !== undefined ? currentHand.baseDoubleBoard : Boolean(config?.doubleBoard),
        boardB: [],
        boardC: [],
        bombBoards: currentHand.baseBombBoards || ((currentHand.baseDoubleBoard ?? config?.doubleBoard) ? 2 : 1),
        variant: currentHand.baseVariant || config?.variant || 'holdem',
        gameType: currentHand.baseGameType || config?.gameType || 'no_limit',
        smallBlind: currentHand.baseSmallBlind !== undefined ? currentHand.baseSmallBlind : (config?.smallBlind ?? currentHand.smallBlind),
        bigBlind: currentHand.baseBigBlind !== undefined ? currentHand.baseBigBlind : (config?.bigBlind ?? currentHand.bigBlind),
        isTemporaryGame: false,
        temporaryGameTitle: null,
        runTimes: 1,
        runItSelected: null,
      };
    } else if (currentHand) {
      currentHand = {
        ...currentHand,
        doubleBoard: currentHand.baseDoubleBoard !== undefined ? currentHand.baseDoubleBoard : Boolean(config?.doubleBoard),
        boardB: [],
        boardC: [],
        bombBoards: (currentHand.baseDoubleBoard ?? config?.doubleBoard) ? 2 : 1,
        runTimes: 1,
        runItSelected: null,
      };
    }
    if (currentHand && isIndianPokerVariant(currentHand.variant)) {
      const activeHolesMap = isGoMode ? goHoleCards : holeCards;
      const seenCards = new Set((currentHand.handFoldedCards || []).filter((c) => c?.rank && c?.suit).map((c) => c.rank + c.suit));
      const mergedDealt = [...(currentHand.handFoldedCards || [])];
      (currentHand.players || []).forEach((p) => {
        const c = activeHolesMap?.[p.id]?.[0];
        if (c && c.rank && c.suit && !seenCards.has(c.rank + c.suit)) {
          seenCards.add(c.rank + c.suit);
          mergedDealt.push(c);
        }
      });
      currentHand = { ...currentHand, handFoldedCards: mergedDealt };
    }
    const res = advanceToNextHand(currentHand);
    setHistory([]);
    if (res.gameOver) {
      const winner = res.remaining[0];
      const elimList = res.eliminatedPlayers || currentHand?.eliminatedPlayers || [];
      const winnerPayload = winner ? { ...winner, eliminatedPlayers: elimList } : winner;
      const busted = (res.eliminatedPlayers || []).filter(Boolean).map((e) => (
        // Cash games buy the busted player back in for their own table buy-in.
        currentHand?.mode === 'cash' ? { ...e, chips: Number(frozenStacks?.[e.seat]) || 0 } : e
      ));
      const format = currentHand?.mode === 'cash'
        ? 'cash'
        : String(currentHand?.tournamentFormat || config?.tournamentFormat || 'freezeout').toLowerCase();
      const isFreezeout = format === 'freezeout' || format === 'bounty' || format === 'mystery bounty';
      const levelHand = { ...(res.appliedHand || currentHand), isGoMode };
      const plan = buildBustRecovery(levelHand, busted);
      const allowBustRecovery = format === 'cash' || (isGoMode ? format === 'reentry' : !isFreezeout);
      if (busted.length > 0 && allowBustRecovery && plan.anyAllowed) {
        setBustRecovery({ winner: winnerPayload, busted, baseHand: currentHand, appliedHand: res.appliedHand, plan });
      } else {
        endTournament(winnerPayload, currentHand);
      }
    } else {
      const snap = {};
      res.hand.players.forEach((p) => {
        snap[p.seat] = p.initialStack != null ? p.initialStack : p.stack;
      });
      setFrozenStacks(snap);
      setHand(res.hand);
    }
    resetHoleCards();
    setBonusApplied(false);
    setSevenTwoFoldWinner(null);
    setRunTimesApplied(1);
    setRunTimesInput('2');
  };

  const handleEndHand = () => {
    if (!hand || hand.phase === 'awarded') return;
    const ended = endHand(hand);
    pushHistory(hand);
    const nf = ended.players.filter((p) => p.status !== 'folded');
    if (nf.length === 1) {
      const pots = computePots(ended.players, bbaPotOpts(ended));
      const winners = {};
      pots.forEach((pot, i) => { winners[i] = nf[0].id; });
      const awarded = awardPots(ended, winners, { holeCards });
      setHand(awarded);
      advanceAfterAward(awarded);
      return;
    }
    const w = tryAutoWinners(ended, holeCards);
    if (w) {
      const awarded = awardPots(ended, w.winnersA, { winnersB: w.winnersB, winnersC: w.winnersC, winnersLow: w.winnersLow, holeCards });
      setHand(awarded);
      advanceAfterAward(awarded);
    } else {
      setHand(ended);
      setShowEnd(true);
    }
  };

  const handleAward = (winners, opts) => {
    pushHistory(hand);
    const awarded = awardPots(hand, winners, opts);
    setHand(awarded);
    setShowEnd(false);
    advanceAfterAward(awarded);
  };

  const handleAwardMysteryBounty = (amount) => {
    if (!hand || !hand.pendingMysteryBounties || !hand.pendingMysteryBounties.length) return;
    const item = hand.pendingMysteryBounties[0];
    const amt = Number(amount) || 0;
    const huntersCount = (item.hunterIds && item.hunterIds.length) || 1;
    const share = amt / huntersCount;

    setHand((prev) => {
      if (!prev) return prev;
      const updatedPlayers = prev.players.map((p) => {
        if (item.hunterIds && item.hunterIds.includes(p.id)) {
          return {
            ...p,
            bountiesCount: (p.bountiesCount || 0) + 1,
            bountyEarnings: (p.bountyEarnings || 0) + share,
          };
        }
        return p;
      });

      const updatedAwards = [
        ...(prev.bountyAwards || []),
        ...item.hunterIds.map((hid, idx) => ({
          victimId: item.victimId,
          victimName: item.victimName,
          hunterId: hid,
          hunterName: item.hunterNames[idx] || `Hunter ${hid}`,
          amount: share,
          isMystery: true,
          potIndex: item.potIndex,
        })),
      ];

      const winnerNames = item.hunterNames.join(' & ');
      const note = `Mystery Bounty: ${winnerNames} drew ${money(amt, prev.currency)} eliminating ${item.victimName}${huntersCount > 1 ? ` (${money(share, prev.currency)} each)` : ''}`;

      return {
        ...prev,
        players: updatedPlayers,
        bountyAwards: updatedAwards,
        pendingMysteryBounties: (prev.pendingMysteryBounties || []).slice(1),
        sideNotes: [...(prev.sideNotes || []), note],
      };
    });
  };

  const handleDismissMysteryBounty = () => {
    setHand((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        pendingMysteryBounties: (prev.pendingMysteryBounties || []).slice(1),
      };
    });
  };

  const handleUndo = () => {
    if (!history.length) return;
    let prev = history[history.length - 1];
    const timerFields = [
      'tLevel', 'inBreak', 'levelStartEpoch', 'levelHandsCompleted',
      'levelCount',
      'pendingLevelIdx', 'pausedMs', 'pauseStart', 'pendingRace',
    ];
    const preserved = {};
    timerFields.forEach((f) => { if (hand && hand[f] !== undefined) preserved[f] = hand[f]; });

    // If undoing from awarded phase to fix a mistyped river card:
    if (hand && hand.phase === 'awarded') {
      const cCards = (prev.communityCards || []).filter((c) => !c.hidden);
      if (cCards.length >= 5) {
        prev = {
          ...prev,
          phase: 'playing',
          street: 'turn',
          communityCards: cCards.slice(0, 4),
          winners: null,
          pots: prev.pots ? prev.pots.map((p) => ({ ...p, winners: [] })) : prev.pots,
        };
      }
    }

    if (hand) {
      setRedoHistory((prevRedo) => [...prevRedo, hand]);
    }
    setHand({ ...prev, ...preserved });
    setHistory(history.slice(0, -1));
    setShowEnd(false);
    setEquity(null);
  };

  const handleRedo = () => {
    if (!redoHistory.length) return;
    const next = redoHistory[redoHistory.length - 1];
    const timerFields = [
      'tLevel', 'inBreak', 'levelStartEpoch', 'levelHandsCompleted',
      'levelCount',
      'pendingLevelIdx', 'pausedMs', 'pauseStart', 'pendingRace',
    ];
    const preserved = {};
    timerFields.forEach((f) => { if (hand && hand[f] !== undefined) preserved[f] = hand[f]; });
    if (hand) {
      setHistory((prev) => [...prev, hand]);
    }
    setRedoHistory((prevRedo) => prevRedo.slice(0, -1));
    setHand({ ...next, ...preserved });
    setShowEnd(false);
    setEquity(null);
  };

  const handleJumpToUndoIndex = (idx) => {
    if (idx < 0 || idx >= history.length) return;
    const target = history[idx];
    const timerFields = [
      'tLevel', 'inBreak', 'levelStartEpoch', 'levelHandsCompleted',
      'levelCount',
      'pendingLevelIdx', 'pausedMs', 'pauseStart', 'pendingRace',
    ];
    const preserved = {};
    timerFields.forEach((f) => { if (hand && hand[f] !== undefined) preserved[f] = hand[f]; });
    const skipped = history.slice(idx + 1);
    const nextRedo = [...redoHistory, ...(hand ? [hand] : []), ...skipped.reverse()];
    setHistory(history.slice(0, idx));
    setRedoHistory(nextRedo);
    setHand({ ...target, ...preserved });
    setShowEnd(false);
    setEquity(null);
  };

  // Global Ctrl+Z / Cmd+Z Undo and Ctrl+Shift+Z / Cmd+Shift+Z / Ctrl+Y Redo Listeners
  useEffect(() => {
    const handleGlobalKeyDown = (e) => {
      const activeEl = document.activeElement;
      const isInput = activeEl?.tagName === 'INPUT' || activeEl?.tagName === 'TEXTAREA' || activeEl?.isContentEditable;
      if (isInput) return;
      if ((e.ctrlKey || e.metaKey) && ((e.shiftKey && (e.key === 'z' || e.key === 'Z')) || e.key === 'y' || e.key === 'Y')) {
        if (redoHistory.length > 0) {
          e.preventDefault();
          handleRedo();
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 'z' || e.key === 'Z')) {
        if (history.length > 0) {
          e.preventDefault();
          handleUndo();
        }
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [history.length, redoHistory.length, hand]);

  const handleHoleChange = (pid, cards) => {
    setHoleCards((prev) => {
      const next = { ...prev };
      if (cards) next[pid] = cards; else delete next[pid];
      return next;
    });

    if (hand && hand.variant === 'deuces_wild' && cards && cards.filter((c) => c && c.rank === '2').length >= 2) {
      const p = hand.players.find((item) => item.id === pid);
      const name = p ? p.name : `Player ${pid}`;
      setRuleNotice(`${name} was dealt 22 in Deuces Wild! Hole cards must be shown immediately, hand is redealt, and ${name} wins the blinds and antes.`);
      const awarded = awardPots(hand, { 0: pid }, { holeCards: { [pid]: cards } });
      setHand(awarded);
      setTimeout(() => proceedToNextHand(), 600);
    }
  };

  const handlePickExpose = (pid, idx) => setPirateExposed((prev) => ({ ...prev, [pid]: idx }));
  const handleConfirmExpose = () => { setPirateDone(true); };
  const handlePickDiscard = (pid, idx) => setDiscards((prev) => ({ ...prev, [pid]: idx }));
  const handleConfirmDiscard = () => {
    const nf = hand.players.filter((p) => p.status !== 'folded');
    setHoleCards((prev) => {
      const next = {};
      nf.forEach((p) => {
        const cards = prev[p.id] || [];
        const di = discards[p.id];
        next[p.id] = di != null ? cards.filter((_, i) => i !== di) : cards;
      });
      return next;
    });
    setHand((prev) => ({ ...prev, cpDiscarded: true }));
    setDiscards({});
  };

  const handleSelectRedRiverColor = (color) => {
    if (!hand) return;
    pushHistory(hand);
    setHand((prev) => {
      if (!prev) return prev;
      const h = clone(prev);
      const isRed = color === 'red';
      const realCards = (h.communityCards || []).filter((c) => !c.hidden);
      const cCount = realCards.length + 1;
      const suit = isRed ? 'h' : 's';
      const rank = isRed ? 'R' : 'B';
      const newCard = { rank, suit, hidden: false, isColorTag: true };

      h.communityCards = [...realCards, newCard];
      h.redRiverPendingChoice = false;

      if (isRed) {
        h.phase = 'playing';
        h.street = 'river';
        h.players.forEach((p) => {
          if (p.status === 'active' && p.stack > 0) {
            p.currentBet = 0;
            p.hasActed = false;
            p.lastAction = null;
          }
        });
        h.currentBet = 0;
        h.lastRaiseAmount = h.bigBlind;
        h.raiseLevel = 0;
        h.currentPlayer = firstActiveAfter(h.players, getButtonIndex(h));
        h.message = `River card #${cCount} was RED! Next round of betting.`;
      } else {
        h.phase = 'ended';
        h.street = 'river';
        h.currentPlayer = -1;
        h.message = `River card #${cCount} was BLACK! Showdown reached – award the pots to finish.`;
      }
      return h;
    });
  };

  useEffect(() => {
    if (!hand || hand.phase === 'awarded') { setEquity(null); return; }
    if (!bettingFrozen(hand) && !isAllInShowdown(hand)) { setEquity(null); return; }
    const nf = hand.players.filter((p) => p.status !== 'folded');
    if (nf.length < 2) { setEquity(null); return; }
    const knownCount = nf.filter((p) => holeCards[p.id] && holeCardsComplete(hand, holeCards[p.id])).length;
    if (knownCount < 2) { setEquity(null); return; }

    const variant = hand.variant || 'nlh';
    const meta = variantMeta(variant);
    const drawSize = effectiveHoleSize(hand);
    const holes = nf.map((p) => (holeCards[p.id] && holeCardsComplete(hand, holeCards[p.id])) ? holeCards[p.id] : null);

    const t = setTimeout(() => {
      try {
        const iters = meta.group === 'omaha' ? (meta.holeSize <= 4 ? 5000 : 3000) : 20000;
        const byId = {};
        const tieById = {};
        let splitPct = 0;
        const isMultiRun = Number(hand.runTimes) >= 2;
        const isTripleRun = Number(hand.runTimes) >= 3;
        const isTripleBomb = (Number(hand.bombBoards) >= 3) || (hand.boardC && hand.boardC.length > 0);

        const ipCfg = variant === 'indian_poker' ? normalizeIndianPokerConfig(hand.indianPokerConfig) : null;
        const ipBurnedDead = [];
        if (isMultiRun) {
          // Multi-run (Run it 2x / 3x): Live equity is for the CURRENT BOARD ONLY!
          const cardsA = (hand.communityCards || []).filter((c) => c && !c.hidden);
          const cardsB = (hand.boardB || []).filter((c) => c && !c.hidden);
          const cardsC = (hand.boardC || []).filter((c) => c && !c.hidden);

          let activeBoard = cardsA;
          let deadCards = [];
          let currentBoardIndex = 1;

          if (cardsA.length < 5) {
            activeBoard = cardsA;
            deadCards = [];
            currentBoardIndex = 1;
          } else if (cardsB.length < 5) {
            activeBoard = cardsB;
            deadCards = cardsA;
            currentBoardIndex = 2;
          } else if (isTripleRun && cardsC.length < 5) {
            activeBoard = cardsC;
            deadCards = [...cardsA, ...cardsB];
            currentBoardIndex = 3;
          } else {
            // All boards complete: Show final board win percentages at the end!
            const boardWinPcts = getMultipleBoardWinPercentages(hand, holeCards);
            if (boardWinPcts) {
              setEquity({ byId: boardWinPcts, tieById: {}, split: 0, currentBoardIndex: 'final', isFinal: true });
              return;
            }
            activeBoard = isTripleRun ? cardsC : cardsB;
          }

          const res = calcEquity(holes, activeBoard, iters, variant, drawSize, [...deadCards, ...ipBurnedDead], ipCfg);
          nf.forEach((p, i) => {
            byId[p.id] = res.results[i].win;
            tieById[p.id] = res.results[i].tie || 0;
          });
          splitPct = res.split;
          setEquity({ byId, tieById, split: splitPct, currentBoardIndex, isFinal: false });
        } else if (isTripleBomb) {
          const resA = calcEquity(holes, hand.communityCards, iters, variant, drawSize, ipBurnedDead, ipCfg);
          const resB = calcEquity(holes, hand.boardB || [], iters, variant, drawSize, ipBurnedDead, ipCfg);
          const resC = calcEquity(holes, hand.boardC || [], iters, variant, drawSize, ipBurnedDead, ipCfg);
          nf.forEach((p, i) => {
            byId[p.id] = (resA.results[i].win + resB.results[i].win + resC.results[i].win) / 3;
            tieById[p.id] = ((resA.results[i].tie || 0) + (resB.results[i].tie || 0) + (resC.results[i].tie || 0)) / 3;
          });
          splitPct = (resA.split + resB.split + resC.split) / 3;
          setEquity({ byId, tieById, split: splitPct });
        } else if (hand.doubleBoard) {
          const resA = calcEquity(holes, hand.communityCards, iters, variant, drawSize, ipBurnedDead, ipCfg);
          const resB = calcEquity(holes, hand.boardB || [], iters, variant, drawSize, ipBurnedDead, ipCfg);
          nf.forEach((p, i) => {
            byId[p.id] = (resA.results[i].win + resB.results[i].win) / 2;
            tieById[p.id] = ((resA.results[i].tie || 0) + (resB.results[i].tie || 0)) / 2;
          });
          splitPct = (resA.split + resB.split) / 2;
          setEquity({ byId, tieById, split: splitPct });
        } else {
          const res = calcEquity(holes, hand.communityCards, iters, variant, drawSize, ipBurnedDead, ipCfg);
          nf.forEach((p, i) => {
            byId[p.id] = res.results[i].win;
            tieById[p.id] = res.results[i].tie || 0;
          });
          splitPct = res.split;
          setEquity({ byId, tieById, split: splitPct });
        }
      } catch (err) {
        console.error('Equity calc error:', err);
      }
    }, 20);
    return () => clearTimeout(t);
  }, [hand, holeCards]);

  useEffect(() => {
    if (!hand || hand.mode !== 'tournament') return;
    if (hand.phase !== 'playing') return;
    if (hand.inBreak) return;
    if (hand.actionHistory && hand.actionHistory.length > 0) return;
    const sched = hand.blindSchedule || [];
    if (!sched.length) return;
    const target = hand.pendingLevelIdx ?? hand.tLevel ?? 0;
    let idx = target;
    while (idx < sched.length && (sched[idx]?.type === 'break' || sched[idx]?.type === 'color_up')) idx++;
    if (idx >= sched.length) return;
    if (idx === (hand.blindLevel || 0)) return;
    const lvl = sched[idx];
    if (!lvl || lvl.type === 'break' || lvl.type === 'color_up') return;
    const isBombVar = isBombPotVariant(hand.variant);
    const isIpVar = isIndianPokerVariant(hand.variant);
    const isAnteOnlyVar = isBombVar || isIpVar;
    const bbVal = parseAmount(lvl.bigBlind) ?? Number(lvl.bigBlind) ?? 0;
    const sbVal = parseAmount(lvl.smallBlind) ?? Number(lvl.smallBlind) ?? 0;
    const lvlAnteVal = parseAmount(lvl.ante) ?? Number(lvl.ante) ?? 0;
    if (!isAnteOnlyVar && (bbVal <= 0 || sbVal <= 0)) return;
    if (isBombVar && lvlAnteVal <= 0) return;
    if (isIpVar && lvlAnteVal < 0) return;
    const targetLvlNum = appliedLevelNumber({ ...hand, blindLevel: idx });
    const ante = isAnteOnlyVar ? lvlAnteVal : anteForLevel(hand, bbVal, lvl.ante, lvl.smallBlind, targetLvlNum);
    const newSB = isAnteOnlyVar ? 0 : sbVal;
    const newBB = isAnteOnlyVar ? 0 : bbVal;
    if (newSB === hand.smallBlind && newBB === hand.bigBlind && ante === hand.anteAmount && (!isBombVar || ante === hand.bombAmount)) return;
    setHand(recomputeBlindsForLevel(hand, newSB, newBB, ante));
  }, [hand]);

  useEffect(() => {
    if (!hand || hand.phase === 'awarded') return;
    if (hand.currentPlayer !== -1) return;
    if (hand._refundsApplied) return;
    const nf = hand.players.filter((p) => p.status !== 'folded');
    if (nf.length < 2) return;
    if (!nf.some((p) => p.status === 'allin')) return;
    setHand(refundUncontestedPots(hand));
  }, [hand]);

  useEffect(() => {
    if (!hand || hand.phase === 'awarded') return;
    if (hand.currentPlayer !== -1) return;
    const nf = hand.players.filter((p) => p.status !== 'folded');
    if (nf.length < 2) return;
    const w = tryAutoWinners(hand, holeCards);
    if (!w) return;
    pushHistory(hand);
    const awarded = awardPots(hand, w.winnersA, { winnersB: w.winnersB, winnersC: w.winnersC, winnersLow: w.winnersLow, holeCards });
    setHand(awarded);
    if (sevenTwoActive(awarded)) {
      const q = sevenTwoQualifyingWinner(awarded);
      if (q) {
        setHand(awardPots(awarded, {}, { bonuses: [q], holeCards }));
        setBonusApplied(true);
      }
    }
  }, [hand, holeCards]);

  useEffect(() => {
    if (!hand || hand.phase !== 'playing') return;
    if (hand.currentPlayer < 0) return;
    const cp = hand.players[hand.currentPlayer];
    if (!cp || cp.status !== 'active') return;
    const oot = Array.isArray(hand.ootActions) && hand.ootActions.find((o) => o.playerId === cp.id && o.street === hand.street);
    if (!oot) return;
    if (oot.kind === 'passive') {
      const toCall = hand.currentBet - cp.currentBet;
      if (toCall === 0 || cp.stack >= toCall) {
        const type = toCall === 0 ? 'check' : 'call';
        const t = setTimeout(() => {
          pushHistory(hand);
          setHand(applyAction(hand, hand.currentPlayer, type, undefined, { resolveEffective: isGoMode || !hideAmounts }));
        }, 350);
        return () => clearTimeout(t);
      }
      return;
    }
    if (oot.kind === 'aggressive' && oot.amount && Number(oot.amount) > 0) {
      const amt = Number(oot.amount);
      const isInd = isIndianPokerVariant(hand.variant);
      const minRaise = hand.currentBet === 0
        ? (hand.bigBlind || hand.bombAmount || hand.anteAmount || 1)
        : (hand.street === 'preflop' && !isInd && (!hand.raiseLevel || hand.raiseLevel <= 1))
        ? Math.max(hand.currentBet * 2, hand.currentBet + (hand.lastRaiseAmount || hand.bigBlind || hand.anteAmount || 1))
        : hand.currentBet + Math.max(hand.lastRaiseAmount || 0, hand.bigBlind || hand.bombAmount || hand.anteAmount || 1);
      if (amt >= minRaise && amt <= cp.currentBet + cp.stack) {
        const t = setTimeout(() => {
          pushHistory(hand);
          setHand(applyAction(hand, hand.currentPlayer, hand.currentBet > 0 ? 'raise' : 'bet', amt, { resolveEffective: isGoMode || !hideAmounts }));
        }, 350);
        return () => clearTimeout(t);
      }
    }
  }, [hand]);

  const handleBlindLevel = (sb, bb, ante) => {
    pushHistory(hand);
    setHand((prev) => {
      const isBombVar = isBombPotVariant(prev.variant);
      const isAnteOnlyVar = isBombVar || isIndianPokerVariant(prev.variant);
      const sched = Array.isArray(prev.blindSchedule) ? prev.blindSchedule.slice() : [];
      const atLast = !sched.length || (prev.blindLevel || 0) >= sched.length - 1;
      if (atLast) {
        const nextLvlNum = appliedLevelNumber(prev) + 1;
        sched.push({
          type: 'level',
          smallBlind: isAnteOnlyVar ? 0 : sb,
          bigBlind: isAnteOnlyVar ? 0 : bb,
          ante: isAnteOnlyVar ? ante : calcAnteForType(prev.anteType, bb, ante, prev.bbaEarlyHalfAnte, prev.bbaEarlyHalfAnteLevel, nextLvlNum),
        });
        return { ...prev, blindSchedule: sched };
      }
      const levelIdx = Math.min((prev.blindLevel || 0) + 1, sched.length - 1);
      return {
        ...prev,
        blindSchedule: sched,
        smallBlind: isAnteOnlyVar ? 0 : sb,
        bigBlind: isAnteOnlyVar ? 0 : bb,
        anteAmount: ante,
        bombAmount: isBombVar ? ante : prev.bombAmount,
        blindLevel: levelIdx,
        tLevel: levelIdx,
        pendingLevelIdx: levelIdx,
        inBreak: false,
        levelStartEpoch: Date.now(),
        levelHandsCompleted: 0,
        levelCount: Math.max(1, prev.players?.length || 1),
      };
    });
  };

  const handleChipRace = (adjustments) => {
    pushHistory(hand);
    setHand((prev) => {
      const players = prev.players.map((p) => ({
        ...p,
        stack: Math.max(0, p.stack + (adjustments[p.id] || 0)),
      }));
      const remaining = (prev.pendingMissedRaces || []).slice(1);
      const schedule = prev.blindSchedule || [];
      let nextIdx = (prev.tLevel || 0) + 1;
      while (nextIdx < schedule.length && (schedule[nextIdx]?.type === 'break' || schedule[nextIdx]?.type === 'color_up')) nextIdx++;
      const nextLevel = schedule[nextIdx];
      const isStandaloneRace = !prev.inBreak;

      const base = {
        ...prev,
        players,
        pendingRace: null,
        pendingMissedRaces: remaining.length > 0 ? remaining : null,
      };

      if (isStandaloneRace) {
        base.pauseStart = null;
        base.tLevel = nextIdx < schedule.length ? nextIdx : prev.tLevel;
        base.pendingLevelIdx = nextIdx < schedule.length ? nextIdx : prev.tLevel;
        base.levelStartEpoch = Date.now();
        base.levelHandsCompleted = 0;
        base.levelCount = Math.max(1, base.players?.length || 1);
        if (nextLevel && nextLevel.type !== 'break' && nextLevel.type !== 'color_up') {
          const isBombVar = isBombPotVariant(prev.variant);
          const isAnteOnlyVar = isBombVar || isIndianPokerVariant(prev.variant);
          const nextBB = isAnteOnlyVar ? 0 : (parseAmount(nextLevel.bigBlind) ?? Number(nextLevel.bigBlind) ?? 0);
          const nextSB = isAnteOnlyVar ? 0 : (parseAmount(nextLevel.smallBlind) ?? Number(nextLevel.smallBlind) ?? 0);
          const targetLvlNum = appliedLevelNumber({ ...prev, blindLevel: nextIdx });
          const ante = isAnteOnlyVar ? (parseAmount(nextLevel.ante) ?? Number(nextLevel.ante) ?? prev.anteAmount) : calcAnteForType(prev.anteType, nextBB, nextLevel.ante, prev.bbaEarlyHalfAnte, prev.bbaEarlyHalfAnteLevel, targetLvlNum);
          base.smallBlind = nextSB;
          base.bigBlind = nextBB;
          base.anteAmount = ante;
          if (isBombVar) base.bombAmount = ante;
          base.blindLevel = nextIdx;
        }
      }
      return base;
    });
    setShowRaceOverride(null);
  };

  const handlePauseTimer = () => {
    setHand((prev) => pauseLevelTimer(prev));
    setNow(Date.now());
  };
  const handleResumeTimer = () => {
    setHand((prev) => resumeLevelTimer(prev ? { ...prev, pausedBySessionSave: false } : prev));
    setNow(Date.now());
  };
  const timerPaused = !!hand?.pauseStart;

  const handleNudgeTimer = (deltaMs) => {
    setHand((prev) => nudgeLevelTimer(prev, deltaMs));
    setNow(Date.now());
  };
  const timerCanNudge = hand?.mode === 'tournament';

  const handleResumeFromBreak = () => {
    setShowBreak(false);
    setHand((prev) => {
      if (!prev.inBreak && (prev.pendingMissedRaces || []).length > 0) {
        return resumeLevelTimer({ ...prev, pendingMissedRaces: null, pendingRace: null });
      }
      const schedule = prev.blindSchedule || [];
      let nextIdx = (prev.tLevel || 0) + 1;
      while (nextIdx < schedule.length && (schedule[nextIdx]?.type === 'break' || schedule[nextIdx]?.type === 'color_up')) nextIdx++;
      const nextLevel = schedule[nextIdx];
      const base = {
        ...prev,
        inBreak: false,
        pauseStart: null,
        tLevel: nextIdx < schedule.length ? nextIdx : (prev.tLevel || 0) + 1,
        pendingLevelIdx: nextIdx < schedule.length ? nextIdx : (prev.tLevel || 0) + 1,
        levelStartEpoch: Date.now(),
        levelHandsCompleted: 0,
        levelCount: Math.max(1, prev.players?.length || 1),
        pendingRace: null,
      };
      if (nextLevel && nextLevel.type !== 'break' && nextLevel.type !== 'color_up') {
        const isBombVar = isBombPotVariant(prev.variant);
        const isAnteOnlyVar = isBombVar || isIndianPokerVariant(prev.variant);
        const nextBB = isAnteOnlyVar ? 0 : (parseAmount(nextLevel.bigBlind) ?? Number(nextLevel.bigBlind) ?? 0);
        const nextSB = isAnteOnlyVar ? 0 : (parseAmount(nextLevel.smallBlind) ?? Number(nextLevel.smallBlind) ?? 0);
        const targetLvlNum = appliedLevelNumber({ ...prev, blindLevel: nextIdx });
        const ante = isAnteOnlyVar ? (parseAmount(nextLevel.ante) ?? Number(nextLevel.ante) ?? prev.anteAmount) : calcAnteForType(prev.anteType, nextBB, nextLevel.ante, prev.bbaEarlyHalfAnte, prev.bbaEarlyHalfAnteLevel, targetLvlNum);
        base.smallBlind = nextSB;
        base.bigBlind = nextBB;
        base.anteAmount = ante;
        if (isBombVar) base.bombAmount = ante;
        base.blindLevel = nextIdx;
      }
      return base.blindsPosted === false ? postBlinds(base) : base;
    });
  };

  const handleNextLevelClick = () => {
    const sched = hand.blindSchedule;
    const atLast = !sched?.length || (hand.blindLevel || 0) >= sched.length - 1;
    const isBombVar = isBombPotVariant(hand.variant);
    const isAnteOnlyVar = isBombVar || isIndianPokerVariant(hand.variant);
    setPreplannerLevel(atLast);
    if (sched?.length && !atLast) {
      const nextIdx = Math.min((hand.blindLevel || 0) + 1, sched.length - 1);
      const lvl = sched[nextIdx];
      const nextLvlNum = appliedLevelNumber({ ...hand, blindLevel: nextIdx });
      setBlindsPrefill({
        smallBlind: isAnteOnlyVar ? 0 : lvl.smallBlind,
        bigBlind: isAnteOnlyVar ? 0 : lvl.bigBlind,
        anteAmount: isAnteOnlyVar ? (parseAmount(lvl.ante) ?? Number(lvl.ante) ?? hand.anteAmount) : calcAnteForType(hand.anteType, lvl.bigBlind, lvl.ante, hand.bbaEarlyHalfAnte, hand.bbaEarlyHalfAnteLevel, nextLvlNum),
      });
    } else if (isAnteOnlyVar) {
      setBlindsPrefill({
        smallBlind: 0,
        bigBlind: 0,
        anteAmount: suggestNextAnte(sched || [], hand.chipDenominations || []),
      });
    } else {
      const suggestion = suggestNextBlinds(sched || [], hand.chipDenominations || []);
      const nextLvlNum = appliedLevelNumber(hand) + 1;
      setBlindsPrefill({
        smallBlind: suggestion.smallBlind,
        bigBlind: suggestion.bigBlind,
        anteAmount: calcAnteForType(hand.anteType, suggestion.bigBlind, 0, hand.bbaEarlyHalfAnte, hand.bbaEarlyHalfAnteLevel, nextLvlNum),
      });
    }
    setShowBlinds(true);
  };

  const handleSetLevel = ({ tLevel, inBreak, isColorUp, levelStartEpoch, levelHandsCompleted, pendingLevelIdx, missedRaces, pendingRace }) => {
    setHand((prev) => {
      const schedule = prev.blindSchedule || [];
      let targetIdx = pendingLevelIdx;
      while (targetIdx < schedule.length && (schedule[targetIdx]?.type === 'break' || schedule[targetIdx]?.type === 'color_up')) targetIdx++;
      const targetLevel = schedule[targetIdx];
      const noAction = !(prev.actionHistory && prev.actionHistory.length > 0);
      const isPaused = (missedRaces && missedRaces.length > 0) || isColorUp;
      const base = {
        ...prev,
        tLevel,
        inBreak,
        isColorUp: !!isColorUp,
        levelStartEpoch,
        levelHandsCompleted: Number(levelHandsCompleted) || 0,
        levelCount: Math.max(1, prev.players?.length || 1),
        pendingLevelIdx: targetIdx,
        pauseStart: isPaused ? Date.now() : null,
        pausedMs: isPaused ? 0 : prev.pausedMs,
      };
      if (pendingRace) {
        base.pendingRace = pendingRace;
      }
      if (missedRaces && missedRaces.length > 0) {
        base.pendingMissedRaces = missedRaces;
      }
      if (inBreak && !base.pendingRace) {
        const brk = schedule[tLevel];
        const rc = brk?.race;
        const retiredNum = parseAmount(rc?.retired) ?? Number(rc?.retired);
        const replacementNum = parseAmount(rc?.replacement) ?? Number(rc?.replacement);
        if (rc && retiredNum > 0 && replacementNum > 0) {
          base.pendingRace = { ...rc, retired: retiredNum, replacement: replacementNum, tLevel };
        }
      }
      if (noAction && !inBreak && targetLevel && targetLevel.type !== 'break' && targetLevel.type !== 'color_up') {
        const isBombVar = isBombPotVariant(prev.variant);
        const isAnteOnlyVar = isBombVar || isIndianPokerVariant(prev.variant);
        const targetBB = isAnteOnlyVar ? 0 : (parseAmount(targetLevel.bigBlind) ?? Number(targetLevel.bigBlind) ?? 0);
        const targetSB = isAnteOnlyVar ? 0 : (parseAmount(targetLevel.smallBlind) ?? Number(targetLevel.smallBlind) ?? 0);
        const targetLvlNum = appliedLevelNumber({ ...prev, blindLevel: targetIdx });
        const ante = isAnteOnlyVar ? (parseAmount(targetLevel.ante) ?? Number(targetLevel.ante) ?? prev.anteAmount) : anteForLevel(prev, targetBB, targetLevel.ante, targetLevel.smallBlind, targetLvlNum);
        base.smallBlind = targetSB;
        base.bigBlind = targetBB;
        base.anteAmount = ante;
        if (isBombVar) base.bombAmount = ante;
        base.blindLevel = targetIdx;
        return recomputeBlindsForLevel(base, targetSB, targetBB, ante);
      }
      return base;
    });
    setNow(Date.now());
  };

  const handleRebuy = (pid, amt, isAddOn = false) => {
    // Busted players are listed with a negative id so they can buy straight back in.
    const isEliminated = pid < 0;
    const target = isEliminated
      ? (hand?.eliminatedPlayers || []).find((e) => Number(e.seat) === Math.abs(pid))
      : (hand?.players || []).find((p) => p.id === pid);
    if (!target) return;
    if (!isAddOn && !isCash && hand?.mode === 'tournament') {
      const lvlIdx = Math.max(0, appliedLevelNumber(hand) - 1);
      const blocked = rebuyBlocker({ ...hand, blindLevel: lvlIdx }, { ...target, stack: isEliminated ? 0 : target.stack }, lvlIdx);
      if (blocked) {
        setRuleNotice(`Rebuy blocked: ${blocked}`);
        return;
      }
    }
    if (isAddOn && (Number(target?.addOns) || 0) >= 1) {
      setRuleNotice('Add-on already taken');
      return;
    }
    if (isEliminated) {
      if (isCash && amt > 0) recordCashBuyIn(Number(target.seat), target.name, amt);
      setHand((prev) => ({
        ...prev,
        pendingPlayers: [
          ...(prev.pendingPlayers || []),
          { name: target.name, seat: target.seat, stack: amt, rebuys: (Number(target.rebuys) || 0) + 1 },
        ],
      }));
      return;
    }
    if (isCash && amt > 0) recordCashBuyIn(Number(target.seat), target.name, amt);
    if (isCash && amt < 0) recordCashOut(Number(target.seat), target.name, -amt);
    setHand((prev) => {
      const updatedPlayers = (prev.players || []).map((p) => {
        if (p.id === pid) {
          return {
            ...p,
            rebuys: isAddOn ? (p.rebuys || 0) : ((p.rebuys || 0) + 1),
            addOns: isAddOn ? ((p.addOns || 0) + 1) : (p.addOns || 0),
          };
        }
        return p;
      });
      return {
        ...prev,
        players: updatedPlayers,
        pendingAdjust: { ...(prev.pendingAdjust || {}), [pid]: ((prev.pendingAdjust || {})[pid] || 0) + amt },
      };
    });
  };

  const handleApplyVerifiedStacks = (stackMap) => {
    if (!hand || !stackMap) return;
    pushHistory(hand);
    setHand((prev) => {
      if (!prev) return prev;
      const updatedPlayers = (prev.players || []).map((p) => {
        if (stackMap[p.id] == null) return p;
        const newStack = Math.max(0, Number(stackMap[p.id]) || 0);
        const nextStatus = newStack > 0 && p.status === 'allin' && prev.phase === 'playing' && (p.totalBet || 0) === 0
          ? 'active'
          : p.status;
        return { ...p, stack: newStack, status: nextStatus };
      });
      return { ...prev, players: updatedPlayers };
    });
  };

  const handleLateEntry = (nm, stk, seat, leftOfPlayerId) => {
    if (hand?.mode === 'cash' && seat && Number(stk) > 0) recordCashBuyIn(Number(seat), nm, Number(stk));
    setHand((prev) => {
      let finalSeat = seat ? Number(seat) : null;
      if (!finalSeat && leftOfPlayerId != null) {
        let targetIdx = prev.players.findIndex((p) => p.id === leftOfPlayerId);
        if (targetIdx < 0) targetIdx = prev.players.findIndex((p) => p.seat === leftOfPlayerId);
        if (targetIdx >= 0) {
          finalSeat = prev.players[targetIdx].seat + 0.5;
        }
      }
      if (!finalSeat) {
        const occupied = new Set(prev.players.map((p) => p.seat));
        for (let s = 1; s <= 20; s++) {
          if (!occupied.has(s)) { finalSeat = s; break; }
        }
      }
      const name = nm || `Player ${Math.floor(finalSeat)}`;
      return { ...prev, pendingPlayers: [...(prev.pendingPlayers || []), { name, seat: finalSeat, stack: stk }] };
    });
    setShowLateEntry(false);
  };

  const handleReentry = (name, seat) => {
    const maxRe = Number(hand?.maxReEntries) || 0;
    if ((hand?.pendingPlayers || []).some((p) => p.name === name)) {
      setShowReentry(false);
      return;
    }
    // GO Mode leaves a busted player in hand.players with a zero stack, so check both lists.
    const findBusted = (h) =>
      (h?.eliminatedPlayers || []).find((e) => e.name === name) ||
      (h?.players || []).find((p) => p.name === name && (p.stack || 0) <= 0);
    const elim = findBusted(hand);
    if (maxRe > 0 && (Number(elim?.reentries) || 0) >= maxRe) {
      setRuleNotice(`Re-entry blocked: max ${maxRe} re-entries used`);
      return;
    }
    if (hand?.mode === 'cash') recordCashBuyIn(Number(seat), name, Number(hand.startingStack || 100 * hand.bigBlind));
    setHand((prev) => {
      const stk = prev.startingStack || 100 * prev.bigBlind;
      const elim = findBusted(prev);
      const newReentries = (elim?.reentries || 0) + 1;
      return {
        ...prev,
        pendingPlayers: [...(prev.pendingPlayers || []), { name, seat, stack: stk, reentries: newReentries }],
      };
    });
    setShowReentry(false);
  };

  // Restore the session's completed hands: the saved copy plus the archived
  // hand-history record, deduplicated by hand number. The `history` state is
  // the in-memory undo stack, so it must not be filled with session hands.
  const restoreSessionHistory = (savedHistory, code) => {
    const archived = findHandHistoryByCode(code)?.hands || [];
    const merged = mergeHandHistories(archived, savedHistory);
    merged.forEach((h) => {
      if (h.handNumber) recordedHandNumbers.current.add(h.handNumber);
    });
    setHistory([]);
    setSessionHandCount(merged.length);
    return merged;
  };

  const handleResume = () => {
    const saved = savedSession;
    if (!saved) return;
    if (saved.director) {
      mttStore.loadTournament(saved.director);
      navigate('/director');
      return;
    }
    if (!saved.hand) return;
    const cfg = saved.config || null;
    setConfig(cfg);
    const restoredIsGo = saved.isGoMode ?? saved.config?.isGoMode ?? saved.hand?.isGoMode ?? false;
    setIsGoMode(restoredIsGo && goModeSupported(saved.hand?.variant ?? saved.config?.variant));
    let restoredHand = saved.hand.levelConfig ? saved.hand : { ...saved.hand, levelConfig: cfg?.levelConfig || undefined, levelStartEpoch: saved.hand.levelStartEpoch || Date.now(), levelHandsCompleted: saved.hand.levelHandsCompleted || 0, levelCount: saved.hand.levelCount || Math.max(1, (saved.hand.players || []).length) };
    if (restoredHand?.pausedBySessionSave) {
      restoredHand = resumeLevelTimer({ ...restoredHand, pausedBySessionSave: false });
    }
    setHand(restoredHand);
    setNow(Date.now());
    setGameOver(saved.gameOver || null);
    setHoleCards(saved.holeCards || {});
    if (saved.sessionToken) setSessionToken(saved.sessionToken);
    const savedHistory = restoreSessionHistory(saved.history || [], saved.shareCode || saved.id || getShareCode());
    const resumeFrozen = {};
    (restoredHand.players || []).forEach((p) => { resumeFrozen[p.seat] = p.initialStack != null ? p.initialStack : p.stack; });
    setFrozenStacks(resumeFrozen);
    sessionStore.set({ config: cfg, hand: restoredHand, gameOver: saved.gameOver || null, history: savedHistory, cashLedger: saved.cashLedger || {}, sessionStartedAt: saved.sessionStartedAt || Date.now() });
    if (restoredHand?.mode === 'cash') seedCashLedgerFromHand(restoredHand);
    setSavedSession(null);
  };

  const handleResumeFromCode = async (code) => {
    if (code && code !== getShareCode()) setShareCode(code);
    const target = code || getShareCode();
    if (!target) return;
    try {
      const res = await loadSavedSession(target);
      if (!res) return;
      if (res.saved?.director) {
        mttStore.loadTournament(res.saved.director);
        navigate(`/director?code=${encodeURIComponent(target)}`);
        return;
      }
      const cfg = res.saved.config || null;
      setConfig(cfg);
      const restoredIsGo = res.saved.isGoMode ?? res.saved.config?.isGoMode ?? res.saved.hand?.isGoMode ?? false;
      setIsGoMode(restoredIsGo && goModeSupported(res.saved.hand?.variant ?? res.saved.config?.variant));
      let restoredHand = res.saved.hand?.levelConfig ? res.saved.hand : { ...res.saved.hand, levelConfig: cfg?.levelConfig || undefined, levelStartEpoch: res.saved.hand?.levelStartEpoch || Date.now(), levelHandsCompleted: res.saved.hand?.levelHandsCompleted || 0, levelCount: res.saved.hand?.levelCount || Math.max(1, (res.saved.hand?.players || []).length) };
      if (restoredHand?.pausedBySessionSave) {
        restoredHand = resumeLevelTimer({ ...restoredHand, pausedBySessionSave: false });
      }
      setHand(restoredHand);
      setNow(Date.now());
      setGameOver(res.saved.gameOver || null);
      setHoleCards(res.saved.holeCards || {});
      if (res.saved?.sessionToken) setSessionToken(res.saved.sessionToken);
      const savedHistory = restoreSessionHistory(res.saved?.history || [], target);
      const resumeFrozen = {};
      (restoredHand.players || []).forEach((p) => { resumeFrozen[p.seat] = p.initialStack != null ? p.initialStack : p.stack; });
      setFrozenStacks(resumeFrozen);
      sessionStore.set({ config: cfg, hand: restoredHand, gameOver: res.saved.gameOver || null, history: savedHistory, cashLedger: res.saved.cashLedger || {}, sessionStartedAt: res.saved.sessionStartedAt || Date.now() });
      if (restoredHand?.mode === 'cash') seedCashLedgerFromHand(restoredHand);
      setSavedSession(null);
      setResumeChecked(true);
    } catch { /* ignored */ }
  };

  const handleSaveSession = () => {
    const hist = sessionStore.get().history || [];
    if (hist.length > 0) {
      saveHandHistory({
        sessionId: getShareCode() || hand?.id || 'session_' + Date.now(),
        shareCode: getShareCode(),
        sessionName: formatSessionName(hand || { variant: config?.variant }),
        mode: hand?.mode || config?.mode || 'cash',
        variant: hand?.variant || config?.variant || 'nlh',
        currency: hand?.currency || config?.currency || '$',
        smallBlind: hand?.smallBlind || config?.smallBlind || 25,
        bigBlind: hand?.bigBlind || config?.bigBlind || 50,
        playerNames: (hand?.players || config?.players || []).map((p) => p.name || `Player ${p.seat}`),
        hideAmounts: Boolean(hideAmounts),
        hands: hist,
      });
    }
    saveNow({ config, hand, gameOver, equity, hideAmounts, holeCards, isGoMode, history: hist });
  };

  const handleDismissSavedGuest = async () => {
    setSavedSession(null);
    setSavedUpdatedAt(null);
    setResumeChecked(true);
    try {
      await discardSavedSession();
    } catch {}
    try {
      localStorage.removeItem('poker-live-state');
      localStorage.removeItem('poker-live-share-code');
    } catch {}
    handleNewSession();
  };

  const handleNewSession = (overrides) => {
    setSavedSession(null);
    setSavedUpdatedAt(null);
    setResumeChecked(true);
    recordedHandNumbers.current.clear();
    sessionStore.reset();
    setShareCode(null);
    setSessionToken(null);
    setSessionHandCount(0);
    setConfig(overrides ? { ...overrides } : null);
    setHand(null);
    setHistory([]);
    setGameOver(null);
    setShowSetup(true);
    resetHoleCards();
    setBonusApplied(false);
    setSevenTwoFoldWinner(null);
    setFrozenStacks({});
    setFreezeStacks(true);
    setShowStacksRow(false);
  };

  const isSessionComplete = () => {
    if (!hand && !config) return false;
    const mode = hand?.mode || config?.mode || 'tournament';
    const players = hand?.players || config?.players || [];
    const activeWithChips = players.filter((p) => p.status !== 'eliminated' && p.status !== 'out' && p.stack > 0);
    return !!gameOver || activeWithChips.length <= 1;
  };

  const handleEndSessionSave = async () => {
    setEndingSession(true);
    try {
      const hands = sessionStore.get().history || [];
      const complete = isSessionComplete();

      if (complete && (hands.length > 0 || hand)) {
        const compSession = {
          id: 'completed_' + Date.now(),
          shareCode: getShareCode() || ('code_' + Date.now()),
          sessionName: formatSessionName(hand || { handNumber: hands.length || 1, variant: config?.variant }),
          mode: (hand?.mode || config?.mode || 'tournament') === 'tournament' ? 'tournament' : 'cash',
          variant: hand?.variant || config?.variant || 'nlh',
          handCount: hands.length,
          currency: hand?.currency || config?.currency || '$',
          smallBlind: hand?.smallBlind || config?.smallBlind || 25,
          bigBlind: hand?.bigBlind || config?.bigBlind || 50,
          playerNames: (hand?.players || config?.players || []).map((p) => p.name || `Player ${p.seat}`),
          hideAmounts: Boolean(hideAmounts),
          hands: hands,
          completedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          isCompleted: true,
        };
        saveCompletedSession(compSession);
        dropArchivedHandHistory(compSession.shareCode);
        await discardSavedSession();
      } else {
        if (hands.length > 0) {
          saveHandHistory({
            sessionId: getShareCode() || hand?.id || 'session_' + Date.now(),
            shareCode: getShareCode(),
            sessionName: formatSessionName(hand || { handNumber: hands.length || 1, variant: config?.variant }),
            mode: (hand?.mode || config?.mode || 'tournament') === 'tournament' ? 'tournament' : 'cash',
            variant: hand?.variant || config?.variant || 'nlh',
            currency: hand?.currency || config?.currency || '$',
            smallBlind: hand?.smallBlind || config?.smallBlind || 25,
            bigBlind: hand?.bigBlind || config?.bigBlind || 50,
            playerNames: (hand?.players || config?.players || []).map((p) => p.name || `Player ${p.seat}`),
            hideAmounts: Boolean(hideAmounts),
            hands: hands,
          });
        }
        let handToSave = hand;
        if (hand && hand.mode === 'tournament') {
          if (hand.pauseStart == null) {
            handToSave = {
              ...pauseLevelTimer(hand, { force: true, includeBreak: true }),
              pausedBySessionSave: true,
            };
          } else {
            handToSave = {
              ...hand,
              pausedBySessionSave: Boolean(hand.pausedBySessionSave),
            };
          }
        }
        await saveNow({ config, hand: handToSave, gameOver, equity, hideAmounts, holeCards, isGoMode, history: sessionStore.get().history, cashLedger: sessionStore.get().cashLedger || {} });
      }
    } finally { setEndingSession(false); }
    setShowEndSession(false);
    resetToStart();
  };

  const handleEndSessionDiscard = async () => {
    setEndingSession(true);
    try {
      await discardSavedSession();
    } finally { setEndingSession(false); }
    setShowEndSession(false);
    resetToStart();
  };

  const resetToStart = () => {
    sessionStore.reset();
    recordedHandNumbers.current.clear();
    setSessionToken(null);
    setSessionHandCount(0);
    setConfig(null);
    setHand(null);
    setHistory([]);
    setGameOver(null);
    resetHoleCards();
    setBonusApplied(false);
    setSevenTwoFoldWinner(null);
    setSavedSession(null);
    setResumeChecked(false);
    setShowSetup(false);
    setFrozenStacks({});
    setFreezeStacks(true);
    setGoPlayerPrefs({});
    setIsFullScreen(false);
    setShowAdvanced(false);
    setShowStacksRow(false);
    navigate('/');
  };

  const variant = hand?.variant || 'nlh';
  const nonFolded = hand ? hand.players.filter((p) => p.status !== 'folded') : [];
  const activeCount = nonFolded.filter((p) => p.status === 'active').length;
  const hasAllInForPots = nonFolded.some((p) => p.status === 'allin' || p.stack <= 0);
  const liveComputedPots = hand && hand.phase !== 'awarded' && hasAllInForPots
    ? computePots(hand.players, bbaPotOpts(hand))
    : [];
  const liveContestedSidePots = liveComputedPots
    .slice(1)
    .filter((pt) => (pt.eligible?.length || 0) >= 2)
    .sort((a, b) => (b.eligible?.length || 0) - (a.eligible?.length || 0));
  const showBreakdown = !hand || hand.phase !== 'playing' || (activeCount <= 1 && hand.currentPlayer === -1) || liveContestedSidePots.length > 0;
  let pots = [];
  let sidePots = [];
  let mainPot = 0;
  if (hand) {
    if (hand.phase === 'awarded' && hand.pots?.length) {
      pots = hand.pots;
      sidePots = pots
        .slice(1)
        .filter((pt) => (pt.eligible?.length || 0) >= 2)
        .sort((a, b) => (b.eligible?.length || 0) - (a.eligible?.length || 0));
      mainPot = pots[0]?.amount ?? 0;
    } else if (showBreakdown) {
      pots = liveComputedPots.length > 0 ? liveComputedPots : computePots(hand.players, bbaPotOpts(hand));
      sidePots = pots
        .slice(1)
        .filter((pt) => (pt.eligible?.length || 0) >= 2)
        .sort((a, b) => (b.eligible?.length || 0) - (a.eligible?.length || 0));
      mainPot = pots[0]?.amount ?? 0;
    } else {
      sidePots = []; mainPot = potTotal(hand);
    }
  }

  const activeWithChips = nonFolded.filter((p) => p.status !== 'allin' && p.stack > 0).length;
  const frozen = hand ? bettingFrozen(hand) : false;
  const isAllInAllPlayers = nonFolded.length >= 2 && frozen;
  const isRedRiverPending = hand?.variant === 'red_river' && hand?.phase !== 'ended';
  const isFinalStreet = hand?.variant === 'ocean' ? hand?.street === 'ocean' : hand?.street === 'river';
  const isRiverEnd = isFinalStreet && (hand.currentPlayer === -1 || frozen) && !isRedRiverPending;
  const isShowtime = hand?.variant === 'showtime';
  const isIndianPoker = isIndianPokerVariant(hand?.variant);
  const showHoleEntry = hand && hand.phase !== 'awarded' && (
    isShowtime ||
    isIndianPoker ||
    (nonFolded.length >= 2 && (
      hand.phase === 'ended' ||
      (hand.currentPlayer === -1 && (isAllInAllPlayers || isRiverEnd)) ||
      (frozen && isAllInAllPlayers)
    ))
  );
  // Pirate Poker: everyone exposes one card before the first preflop action.
  const piratePlayers = hand ? hand.players.filter((p) => p.status !== 'folded') : [];
  const showExposeStep = !!hand
    && hand.variant === 'pirate_poker'
    && !pirateDone
    && hand.phase === 'playing'
    && (hand.street || 'preflop') === 'preflop'
    && piratePlayers.length >= 2;
  const exposedCards = useMemo(() => {
    if (!hand || hand.variant !== 'pirate_poker') return null;
    const out = {};
    Object.entries(pirateExposed).forEach(([pid, idx]) => {
      const cards = holeCards[Number(pid)] || holeCards[pid] || [];
      if (cards[idx]) out[Number(pid)] = cards[idx];
    });
    return out;
  }, [hand, pirateExposed, holeCards]);
  const showDiscardStep = hand && hand.variant === 'crazy_pineapple' && hand.cpNeedsDiscard && !hand.cpDiscarded && hand.currentPlayer === -1 && hand.phase !== 'awarded' && hand.communityCards.length >= 3 && nonFolded.length >= 2 && nonFolded.every((p) => holeCards[p.id] && holeCards[p.id].length === 3);
  const isCash = hand?.mode === 'cash' || config?.mode === 'cash' || gameOver?.mode === 'cash' || (sessionStore.get()?.config?.mode === 'cash');
  const curLvlNum = hand ? appliedLevelNumber(hand) : 1;
  const isLateRegOver = Boolean(!hand?.lateRegEnabled || curLvlNum > (Number(hand?.lateRegLevel) || 0));
  const isReentryOver = Boolean(hand?.tournamentFormat !== 'reentry' || (hand?.lateRegEnabled && curLvlNum > (Number(hand?.lateRegLevel) || 0)));
  const rebuyTimeExpired = Boolean((hand?.rebuyRules?.timeLimitEnabled ?? false) && curLvlNum > (Number(hand?.rebuyRules?.timeCutoffLevel ?? hand?.rebuyRules?.timeCapLevel) || 4));
  const hasAvailableAddOn = Boolean(hand?.allowAddOn && (hand?.players || []).some((p) => (p.addOns || 0) < 1));
  // Busted players disappear from hand.players, so list them again (negative id) for buy-backs.
  const rebuyCandidates = [
    ...(hand?.players || []),
    ...((hand?.eliminatedPlayers || []).map((e) => ({ ...e, id: -Math.abs(Number(e.seat) || 1), stack: 0, eliminated: true }))),
  ];
  const playersWithChipsNow = (hand?.players || []).filter((p) => (p.stack || 0) > 0);
  // Busted players may still be in hand.players in GO Mode, so both lists are merged here.
  const allBustedInclHand = [
    ...(hand?.eliminatedPlayers || []),
    ...(hand?.players || []).filter(
      (p) =>
        (p.stack || 0) <= 0 &&
        ['awarded', 'ended'].includes(hand?.phase) &&
        !(hand?.eliminatedPlayers || []).some((e) => e.name === p.name && e.seat === p.seat)
    ),
  ];

  // A rebuy exists in a rebuy tournament (or a cash game) while someone still passes every
  // rule from structure setup. The button stays visible and explains the rule that blocks it.
  const isRebuyFormat = Boolean(isCash || hand?.tournamentFormat === 'rebuy');
  const rebuyEligibleCount = rebuyCandidates.filter((p) => rebuyBlocker(hand, { ...p, stack: p.stack ?? 0 }, curLvlNum - 1) === null).length;
  const canOfferRebuy = Boolean(isRebuyFormat && (isCash || hasAvailableAddOn || rebuyEligibleCount > 0));
  const rebuyBlockedReason = canOfferRebuy
    ? null
    : !isRebuyFormat
      ? 'Not a rebuy tournament'
      : rebuyTimeExpired
        ? `Rebuys closed after level ${Number(hand?.rebuyRules?.timeCutoffLevel ?? hand?.rebuyRules?.timeCapLevel) || 4}`
        : (hand?.rebuyRules?.maxRebuysEnabled ?? hand?.rebuyRules?.cappedRebuysEnabled)
          ? `All ${Number(hand?.rebuyRules?.maxRebuys) || 0} rebuys used`
          : (hand?.rebuyRules?.stackCapEnabled && Number(hand?.rebuyRules?.stackCapAmount) > 0)
            ? `Stack already above ${Number(hand.rebuyRules.stackCapAmount).toLocaleString()}`
            : 'No player is eligible for a rebuy';

  // Re-entry only exists in a re-entry tournament, before late reg closes, for a player who
  // busted and still has a re-entry left.
  const maxReentries = Number(hand?.maxReEntries) || 0;
  const pendingNames = new Set((hand?.pendingPlayers || []).map((p) => p.name));
  const reentryCandidates = allBustedInclHand.filter(
    (e) => !pendingNames.has(e.name) && (maxReentries === 0 || (Number(e.reentries) || 0) < maxReentries)
  );
  const isReentryFormat = Boolean(!isCash && hand?.tournamentFormat === 'reentry');
  const canOfferReentry = Boolean(isReentryFormat && !isReentryOver && reentryCandidates.length > 0);
  const reentryBlockedReason = canOfferReentry
    ? null
    : !isReentryFormat
      ? 'Not a re-entry tournament'
      : isReentryOver
        ? 'Late registration closed'
        : reentryCandidates.length === 0
          ? 'No busted player to re-enter'
          : `All ${maxReentries} re-entries used`;
  const goTournamentCanReenter = Boolean(isReentryFormat && !isReentryOver && reentryCandidates.length > 0);
  const goTournamentCanRebuy = Boolean(
    isRebuyFormat &&
      hand?.tournamentFormat === 'rebuy' &&
      (hasAvailableAddOn || allBustedInclHand.some((e) => rebuyBlocker(hand, { ...e, stack: 0 }, curLvlNum - 1) === null))
  );
  const isGoTournamentOver = Boolean(
    isGoMode &&
    !isCash &&
    hand?.phase === 'awarded' &&
    playersWithChipsNow.length <= 1 &&
    (hand?.pendingPlayers || []).length === 0 &&
    !goTournamentCanReenter &&
    !goTournamentCanRebuy
  );
  const isActionTournamentOver = Boolean(
    !isGoMode &&
    !isCash &&
    hand?.phase === 'awarded' &&
    playersWithChipsNow.length <= 1 &&
    (hand?.pendingPlayers || []).length === 0 &&
    !(
      (hand?.tournamentFormat === 'reentry' && !isReentryOver && allBustedInclHand.some((e) => maxReentries === 0 || (Number(e.reentries) || 0) < maxReentries)) ||
      (hand?.tournamentFormat === 'rebuy' && allBustedInclHand.some((e) => rebuyBlocker(hand, { ...e, stack: 0 }, curLvlNum - 1) === null))
    )
  );
  const noBoardGame = isNoBoardVariant(variant);

  const { highlightKeys, winningPlayerIds } = useMemo(() => {
    const keys = new Set();
    const winIds = new Set();
    if (!hand) return { highlightKeys: null, winningPlayerIds: winIds };

    if (hand.phase === 'awarded' && hand.winners) {
      hand.winners.forEach((w) => {
        winIds.add(w.playerId);
        const hole = holeCards[w.playerId];
        if (!hole) return;
        const board = w.board === 'b' ? (hand.boardB || []) : hand.communityCards;
        const cards = winningHandCards(hole, board, hand.variant);
        if (cards) cards.forEach((c) => keys.add(c.rank + c.suit));
      });
    } else {
      const auto = tryAutoWinners(hand, holeCards);
      if (auto && auto.winnersA) {
        Object.values(auto.winnersA).flat().forEach((pid) => {
          winIds.add(pid);
          const hole = holeCards[pid];
          if (!hole) return;
          const cards = winningHandCards(hole, hand.communityCards, hand.variant);
          if (cards) cards.forEach((c) => keys.add(c.rank + c.suit));
        });
        if (auto.winnersB) {
          Object.values(auto.winnersB).flat().forEach((pid) => {
            winIds.add(pid);
            const hole = holeCards[pid];
            if (!hole) return;
            const cards = winningHandCards(hole, hand.boardB || [], hand.variant);
            if (cards) cards.forEach((c) => keys.add(c.rank + c.suit));
          });
        }
        if (auto.winnersLow) {
          Object.values(auto.winnersLow).flat().forEach((pid) => winIds.add(pid));
        }
      }
    }
    return {
      highlightKeys: keys.size ? keys : null,
      winningPlayerIds: winIds,
    };
  }, [hand, holeCards]);

  const activeSideGames = (() => {
    if (!hand) return [];
    const out = [];
    const sg = hand.sideGames || {};
    if (hand.mode === 'cash') {
      if (sg.killPot) out.push('Kill');
      if (sg.halfKill) out.push('Half-kill');
      if (hand.bombPot) out.push('Bomb');
      if (sg.sevenTwoMode === 'mixed') out.push('7-2 Mixed'); else if (sg.sevenTwo) out.push('7-2');
      if (sg.standUp) out.push('Stand up');
    } else {
      if (sg.bounty || hand.bountyConfig?.bounty) out.push('Bounty');
      if (sg.mysteryBounty || hand.bountyConfig?.mysteryBounty) out.push('Mystery');
    }
    return out;
  })();

  if (gameOver) {
    return <GameOverScreen gameOver={gameOver} isCash={isCash} onNewSession={resetToStart} />;
  }

  if (!hand) {
    if (!resumeChecked && !isAuthenticated) {
      return (
        <div className="min-h-screen bg-[#121417] flex items-center justify-center p-6">
          <div className="w-8 h-8 border-4 border-[#2a2f37] border-t-slate-400 rounded-full animate-spin" />
        </div>
      );
    }
    if (showSetup) {
      return <SetupDialog initial={config} onSave={handleSave} onClose={() => setShowSetup(false)} />;
    }
    return (
      <StartScreen
        savedGuestSession={isAuthenticated ? null : savedSession}
        savedGuestUpdatedAt={savedUpdatedAt}
        onNewSession={handleNewSession}
        onResumeSession={(code) => (code ? handleResumeFromCode(code) : handleResume())}
        onDismissGuest={handleDismissSavedGuest}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#121417] text-white">
      {isGoMode ? (
        <GoModeView
          hand={hand}
          onAction={handleAction}
          onUndo={handleUndo}
          canUndo={history.length > 0}
          goHoleCards={goHoleCards}
          goDiscards={goDiscards}
          onGoDiscardPick={handleGoDiscardPick}
          goExposed={goExposed}
          goExposeDone={goExposeDone}
          onGoExposePick={handleGoExposePick}
          onGoExposeConfirm={handleGoExposeConfirm}
          stackRounding={stackRounding}
          goPlayerPrefs={goPlayerPrefs}
          onUpdatePlayerPrefs={updateGoPlayerPrefs}
          suitColors={suitColors}
          displayUnit={displayUnit}
          onNextHand={proceedToNextHand}
          isTournamentOver={isGoTournamentOver}
          onEndHand={handleEndHand}
          onDeal={handleDeal}
          onDealBoard={handleDealBoard}
          onFillBoard={handleFillBoard}
          onDealNextStreet={handleDealNextGoStreet}
          onSelectRunTimes={handleGoRunTimes}
          onOpenSettings={() => setShowSettingsModal(true)}
          onOpenStructureSetup={() => setShowSetup(true)}
          onOpenRebuy={isRebuyFormat && !bustRecovery ? () => setShowRebuy(true) : null}
          rebuyBlockedReason={rebuyBlockedReason}
          onOpenReentry={isReentryFormat && !isGoTournamentOver ? () => setShowReentry(true) : null}
          reentryBlockedReason={reentryBlockedReason}
          onEndSession={() => (isCash ? setShowSettleUp(true) : setShowEndSession(true))}
          showPosition={showPosition}
          timerPaused={timerPaused}
          timerCanNudge={timerCanNudge}
          onPauseTimer={handlePauseTimer}
          onResumeTimer={handleResumeTimer}
          onNudgeTimer={handleNudgeTimer}
          onResumeFromBreak={handleResumeFromBreak}
          onRunChipRace={() => {
            const race = hand?.pendingRace || (hand?.blindSchedule || [])[hand?.tLevel]?.race || null;
            setShowRaceOverride(race);
            setShowBreak(true);
          }}
        />
      ) : isCompactMode ? (
        <div className="max-w-2xl mx-auto p-2 sm:p-4">
          <CompactModeView
            hand={hand}
            onAction={handleAction}
            onUndo={handleUndo}
            canUndo={history.length > 0}
            onExitCompact={() => setIsCompactMode(false)}
            hideAmounts={hideAmounts}
            showPosition={showPosition}
            suitColors={suitColors}
            actionDisplayMode={actionDisplayMode}
            onToggleHideAmounts={() => updateHideAmounts((v) => !v)}
            onDeal={handleDeal}
            onDealBoard={handleDealBoard}
            onFillBoard={handleFillBoard}
            onDealHidden={handleDealHidden}
            onRunIt={handleRunIt}
            onNextHand={proceedToNextHand}
            now={now}
            actionClockSecondsLeft={actionClockSecondsLeft}
            actionClockType={actionClockType}
            handleCallClock={handleCallClock}
            onEndHand={handleEndHand}
            holeCards={holeCards}
            onHoleChange={handleHoleChange}
            equity={equity}
            onSetBoardCards={handleSetBoardCards}
          />
        </div>
      ) : (
        <div className={isFullScreen ? 'h-[100dvh] flex flex-col overflow-hidden px-2 py-1.5 lg:block lg:h-auto lg:max-w-7xl lg:mx-auto lg:px-6 lg:pt-2 lg:pb-3 lg:space-y-2' : 'max-w-7xl mx-auto p-4 sm:p-6 space-y-4'}>
          {!isFullScreen && (
            <>
              {/* Header */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <h1 className="text-xl font-semibold">{formatSessionName(hand)}</h1>
                    <span className="text-xs text-slate-500 uppercase">{isPotLimitVariant(hand.variant) ? 'Pot Limit' : (GAME_TYPES[hand.gameType] || 'No Limit')}{hand.doubleBoard ? ' · Double board' : ''}{hand.bombPot ? ' · Bomb pot' : ''}</span>
                    {(() => {
                      const timerSt = hand.mode === 'tournament' ? levelTimerState(hand, now) : { active: false };
                      const lvlNum = scheduledLevelNumber(hand);
                      const blindsText = formatBlinds(hand);
                      if (!timerSt.active) {
                        return hand.blindSchedule?.length > 0 ? (
                          <span className="text-xs text-slate-400 tabular-nums">
                            Level {lvlNum}{blindsText ? ` · ${blindsText}` : ''}{hand.inBreak ? ' · Break' : ''}
                          </span>
                        ) : null;
                      }
                      const phaseText = timerSt.phase === 'color_up'
                        ? `Level ${lvlNum} · Color Up`
                        : (timerSt.phase === 'break' || hand.inBreak)
                        ? `Level ${lvlNum} · Break`
                        : `Level ${lvlNum}`;
                      const timeText = `${formatTimer(timerSt)}${timerSt.phase === 'level' && formatTimerLabel(timerSt) ? ` ${formatTimerLabel(timerSt)}` : ''}`;
                      return (
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-xs font-semibold border tabular-nums ${
                          timerSt.expired
                            ? 'bg-rose-950/60 border-rose-700/60 text-rose-300'
                            : timerSt.paused || (timerSt.method === 'minutes' && (timerSt.remainingMs || 0) <= 60000)
                            ? 'bg-amber-950/50 border-amber-700/50 text-amber-300'
                            : 'bg-emerald-950/50 border-emerald-700/50 text-emerald-300'
                        }`}>
                          <Clock size={12} className="shrink-0" />
                          <span>{phaseText}</span>
                          {blindsText && (
                            <>
                              <span className="opacity-50" aria-hidden="true">·</span>
                              <span className="font-mono">{blindsText}</span>
                            </>
                          )}
                          <span className="opacity-50" aria-hidden="true">·</span>
                          <span className="font-mono font-bold">{timeText}</span>
                          {timerSt.paused && <span className="text-[10px] uppercase tracking-wider font-sans">· Paused</span>}
                        </span>
                      );
                    })()}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button onClick={handleUndo} disabled={!history.length} className="rounded-lg bg-[#2a2f37] hover:bg-[#363c45] text-sm px-3 py-2 disabled:opacity-30 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer">
                      <Undo2 size={16} /> Undo
                    </button>
                    {isCash ? (
                      <button onClick={() => setShowRebuy(true)} className="rounded-lg bg-[#2a2f37] hover:bg-[#363c45] text-sm px-3 py-2 cursor-pointer">
                        Rebuy / Cash out
                      </button>
                    ) : (
                      timerPaused ? (
                        <button onClick={handleResumeTimer} className="rounded-lg bg-[#4a5a4a] hover:bg-[#5a6a5a] text-sm px-3 py-2 cursor-pointer">
                          Resume timer
                        </button>
                      ) : (
                        <button onClick={handlePauseTimer} disabled={hand.levelConfig?.method !== 'minutes'} className="rounded-lg bg-[#2a2f37] hover:bg-[#363c45] text-sm px-3 py-2 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer">
                          Pause timer
                        </button>
                      )
                    )}
                    <Link to="/history" className="rounded-lg bg-[#2a2f37] hover:bg-[#363c45] text-sm px-3 py-2">Hand history</Link>
                    <button
                      type="button"
                      onClick={() => setShowVerifyTotal(true)}
                      className="rounded-lg bg-[#2a2f37] hover:bg-[#363c45] text-sm px-3 py-2 flex items-center gap-1.5 cursor-pointer"
                      title="Verify table chip total against buy-ins, rebuys, and cash-outs"
                    >
                      <Calculator size={15} className="text-emerald-400" />
                      <span>Verify total</span>
                    </button>
                    <button onClick={() => setShowSettingsModal(true)} className="rounded-lg bg-[#2a2f37] hover:bg-[#363c45] text-sm px-3 py-2 flex items-center gap-1.5 cursor-pointer font-semibold text-amber-300 border border-amber-500/40">
                      <Settings size={16} /> Settings
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowAdvanced(false);
                        setIsFullScreen(true);
                      }}
                      className="flex rounded-lg bg-[#2a2f37] hover:bg-[#363c45] text-sm px-3 py-2 items-center gap-1.5 cursor-pointer"
                      title="Full screen view (hides control menu and settings)"
                    >
                      <Maximize2 size={15} />
                      <span>Full screen</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAdvanced((v) => !v)}
                      className={`rounded-lg text-sm px-3 py-2 flex items-center gap-1.5 cursor-pointer border transition-colors ${
                        showAdvanced
                          ? 'bg-[#363c45] border-slate-500 text-white font-semibold'
                          : 'bg-[#2a2f37] hover:bg-[#363c45] border-transparent text-slate-200'
                      }`}
                    >
                      <span>Advanced</span>
                      {showAdvanced ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                    </button>
                  </div>
                </div>

                {showAdvanced && (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-[#2a2f37]">
                    <button
                      onClick={() => setIsCompactMode(true)}
                      className="rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold text-sm px-3 py-2 flex items-center gap-1.5 cursor-pointer shadow-md transition-all active:scale-95"
                      title="Switch to Compact Mode (mobile-optimized, direct action buttons & keyboard shortcuts)"
                    >
                      <Minimize2 size={16} /> Compact Mode
                    </button>
                    <button onClick={() => setShowShare(true)} className="rounded-lg bg-[#4a5a4a] hover:bg-[#5a6a5a] text-sm px-3 py-2 flex items-center gap-1 cursor-pointer">
                      <Share2 size={16} /> Share & TV
                    </button>
                    {isCash && !isAllInOrFoldVariant(hand?.variant) && (
                      <Link to="/variant" className="rounded-lg bg-[#2a2f37] hover:bg-[#363c45] text-sm px-3 py-2">Variant & side games</Link>
                    )}
                    {isCash && (
                      <>
                        <button
                          onClick={() => setShowLateEntry(true)}
                          disabled={(hand?.players?.length || 0) >= 10}
                          title={(hand?.players?.length || 0) >= 10 ? 'Maximum 10 players in cash game' : undefined}
                          className="rounded-lg bg-[#2a2f37] hover:bg-[#363c45] text-sm px-3 py-2 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer flex items-center gap-1.5"
                        >
                          <UserPlus size={15} className="text-emerald-400" />
                          Add player
                        </button>
                        {!isIndianPoker && (
                          <button
                            onClick={() => setShowBombPotModal(true)}
                            className="rounded-lg bg-amber-900/60 hover:bg-amber-800 text-amber-200 border border-amber-700/60 font-semibold text-sm px-3 py-2 cursor-pointer flex items-center gap-1.5 shadow"
                          >
                            💣 Bomb pot
                          </button>
                        )}
                      </>
                    )}
                    {!isCash && !isLateRegOver && (
                      <button
                        onClick={() => setShowLateEntry(true)}
                        className="rounded-lg bg-[#2a2f37] hover:bg-[#363c45] text-sm px-3 py-2 cursor-pointer"
                      >
                        Late reg
                      </button>
                    )}
                    {!isCash && canOfferReentry && (
                      <button onClick={() => setShowReentry(true)} className="rounded-lg bg-[#2a2f37] hover:bg-[#363c45] text-sm px-3 py-2 cursor-pointer">
                        Re-entry
                      </button>
                    )}
                    {!isCash && canOfferRebuy && (
                      <button
                        onClick={() => setShowRebuy(true)}
                        className="rounded-lg bg-[#2a2f37] hover:bg-[#363c45] text-sm px-3 py-2 cursor-pointer"
                      >
                        {rebuyTimeExpired && hasAvailableAddOn ? 'Add-on' : 'Rebuy'}
                      </button>
                    )}
                    <button onClick={() => setShowSetup(true)} className="rounded-lg bg-[#2a2f37] hover:bg-[#363c45] text-sm px-3 py-2 cursor-pointer">
                      Structure setup
                    </button>
                    {/* Clock system control button */}
                    {!isCash && (hand?.clockConfig?.clockSystem === 'time_banks' ? (
                      <button
                        onClick={() => setShotClockEnabled((v) => !v)}
                        className={`rounded-lg text-sm px-3 py-2 cursor-pointer flex items-center gap-1.5 transition-colors ${
                          shotClockEnabled
                            ? 'bg-amber-800 border border-amber-500 text-white shadow-[0_0_8px_rgba(245,158,11,0.25)]'
                            : 'bg-[#2a2f37] hover:bg-[#363c45] text-slate-300'
                        }`}
                        title="Turn on/off shot clock"
                      >
                        <Clock size={15} />
                        Shot clock {shotClockEnabled ? 'ON' : 'OFF'}
                      </button>
                    ) : (
                      <button
                        onClick={handleCallClock}
                        disabled={!hand || hand.phase !== 'playing' || hand.currentPlayer < 0}
                        className={`rounded-lg text-sm px-3 py-2 cursor-pointer flex items-center gap-1.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                          calledClockActive
                            ? 'bg-rose-800 border border-rose-500 text-white animate-pulse'
                            : 'bg-[#2a2f37] hover:bg-[#363c45] text-slate-300'
                        }`}
                        title="Call clock on active player"
                      >
                        <Clock size={15} />
                        {calledClockActive ? `Clock: ${actionClockSecondsLeft}s` : 'Call clock'}
                      </button>
                    ))}
                    {!isCash && (
                      <button
                        onClick={handleNextLevelClick}
                        className="rounded-lg bg-[#2a2f37] hover:bg-[#363c45] text-sm px-3 py-2 cursor-pointer"
                      >
                        {hand?.blindSchedule?.length && (hand.blindLevel || 0) >= hand.blindSchedule.length - 1 ? 'Pre-plan next' : 'Next level'}
                      </button>
                    )}
                    {!isCash && hand?.blindSchedule?.length > 0 && (
                      <button onClick={() => setShowSetLevel(true)} className="rounded-lg bg-[#2a2f37] hover:bg-[#363c45] text-sm px-3 py-2 cursor-pointer">
                        Set level
                      </button>
                    )}
                    {!isCash && (() => {
                      const isHandNudge = !hand?.inBreak && (hand?.levelConfig?.method || 'minutes') !== 'minutes';
                      return (
                        <>
                          <button onClick={() => handleNudgeTimer(60000)} disabled={!timerCanNudge} title={isHandNudge ? 'Rewind 1 hand' : 'Rewind 1m'} className="rounded-lg bg-[#2a2f37] hover:bg-[#363c45] text-sm px-3 py-2 disabled:opacity-40 cursor-pointer flex items-center gap-1">
                            <Rewind size={14} /> {isHandNudge ? '1 hand' : '1m'}
                          </button>
                          <button onClick={() => handleNudgeTimer(-60000)} disabled={!timerCanNudge} title={isHandNudge ? 'Forward 1 hand' : 'Forward 1m'} className="rounded-lg bg-[#2a2f37] hover:bg-[#363c45] text-sm px-3 py-2 disabled:opacity-40 cursor-pointer flex items-center gap-1">
                            <FastForward size={14} /> {isHandNudge ? '1 hand' : '1m'}
                          </button>
                        </>
                      );
                    })()}
                    <button onClick={handleEndHand} className="rounded-lg bg-[#c94c4c] hover:bg-[#d95959] text-sm px-3 py-2 cursor-pointer">
                      End hand
                    </button>
                    <button onClick={() => (isCash ? setShowSettleUp(true) : setShowEndSession(true))} className="rounded-lg bg-[#2a2f37] hover:bg-[#363c45] text-sm px-3 py-2 flex items-center gap-1 cursor-pointer">
                      <Power size={16} /> End session
                    </button>
                  </div>
                )}
              </div>

              {/* Break banner */}
              {hand.inBreak && (() => {
                const brk = (hand.blindSchedule || [])[hand.tLevel];
                const hasRace = !!(brk && brk.race && Number(brk.race.retired) > 0 && Number(brk.race.replacement) > 0);
                return (
                  <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#6b5a2a] bg-[#3a3320] px-4 py-3">
                    <span className="text-sm font-semibold text-amber-200">Break</span>
                    <span className="text-sm font-mono text-amber-300 font-bold">{formatTimer(levelTimerState(hand, now))}</span>
                    <span className="text-xs text-amber-300/70">{hand.blindsPosted === false ? 'Blinds post when play resumes.' : 'Blinds update when the next hand starts.'}</span>
                    {hasRace && (
                      <button
                        onClick={() => setShowBreak(true)}
                        className="ml-auto rounded-lg bg-[#4a5a4a] hover:bg-[#5a6a5a] text-white text-sm px-4 py-2 cursor-pointer"
                      >
                        Run chip race
                      </button>
                    )}
                    <button
                      onClick={handleResumeFromBreak}
                      className="rounded-lg bg-[#2a2f37] hover:bg-[#363c45] text-white text-sm px-4 py-2 cursor-pointer"
                    >
                      Resume play →
                    </button>
                  </div>
                );
              })()}

              {/* Status bar */}
              <div className="flex flex-wrap gap-4 text-sm text-slate-300">
                <span>{(hand.bombPot || isIndianPoker) ? formatBlinds(hand) : `Blinds: ${formatBlinds(hand)}`}</span>
                <span>{isIndianPoker ? 'Round: Forehead Betting' : `Street: ${STREET_LABEL[hand.street]}`}</span>
                <span className={saveStatus.ok === false ? 'text-rose-300' : 'text-emerald-300/80'}>{saveStatus.saving ? 'Saving…' : saveStatus.ok === false ? 'Save failed' : saveStatus.at ? 'Auto-saved' : 'Auto-save on'}</span>
                <span>{nonFolded.length} players in</span>
                {activeSideGames.length > 0 && (
                  <span className="flex flex-wrap gap-1.5">
                    {activeSideGames.map((s) => (
                      <span key={s} className="rounded bg-[#2a2f37] border border-[#3a4a3a] px-2 py-0.5 text-[11px] text-emerald-300/90">{s}</span>
                    ))}
                  </span>
                )}
              </div>
            </>
          )}

          {/* Stacks Bar Header with Chip Count / Big Blinds selector */}
          {showStacksRow && !hideAmounts && (
            <div className={isFullScreen ? 'hidden lg:block' : ''}>
              <div className={`flex items-center justify-between ${isFullScreen ? 'mb-0.5' : 'mb-1'}`}>
                <span className="text-xs text-slate-500 uppercase tracking-wider">Stacks</span>
                {!isFullScreen && !isIndianPoker && Number(hand?.bigBlind) > 0 && (
                  <div className="flex items-center gap-1 bg-[#1a1d22] border border-[#2a2f37] rounded-lg p-0.5">
                    <button
                      type="button"
                      onClick={() => setDisplayUnit('chips')}
                      className={`px-2.5 py-0.5 rounded text-xs font-semibold transition-colors cursor-pointer ${
                        displayUnit === 'chips'
                          ? 'bg-[#363c45] text-white shadow-sm'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Chips
                    </button>
                    <button
                      type="button"
                      onClick={() => setDisplayUnit('bb')}
                      className={`px-2.5 py-0.5 rounded text-xs font-semibold transition-colors cursor-pointer ${
                        displayUnit === 'bb'
                          ? 'bg-amber-600 text-white shadow-sm'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Big Blinds
                    </button>
                  </div>
                )}
              </div>
              <StacksBar
                hand={{ ...hand, displayUnit }}
                players={hand.players}
                positions={positions(hand)}
                currency={hand.currency}
                hideAmounts={hideAmounts}
                showPosition={showPosition}
                tableSize={hand.tableSize}
                freezeStacks={true}
                frozenStacks={frozenStacks}
                displayUnit={displayUnit}
              />
            </div>
          )}

        {/* Desktop: Table/List View on left, Action Entry right beside it; Mobile fullscreen: Table on top, betting on bottom with no scrolling */}
        <div className={isFullScreen ? 'flex-1 min-h-0 flex flex-col gap-1.5 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px] lg:gap-4 lg:items-start' : 'grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px] gap-4 items-start'}>
          <div className={isFullScreen ? 'flex-1 min-h-0 lg:flex-none lg:min-w-0' : 'min-w-0'}>
            <PokerTable
              hand={{ ...hand, displayUnit }}
              positions={positions(hand)}
              pot={mainPot}
              sidePots={sidePots}
              holeCards={holeCards}
              exposedCards={exposedCards}
              equity={equity}
              hideAmounts={hideAmounts}
              showPosition={showPosition}
              suitColors={suitColors}
              actionDisplayMode={actionDisplayMode}
              highlightKeys={highlightKeys}
              winningPlayerIds={winningPlayerIds}
              displayUnit={displayUnit}
              helpMode={helpOn}
              isFullScreen={isFullScreen}
              onExitFullScreen={() => setIsFullScreen(false)}
              clockSecondsLeft={actionClockSecondsLeft}
              clockActive={actionClockSecondsLeft != null}
              clockType={actionClockType}
              onUseTimeBank={handleUseTimeBank}
              onAdjustTimeBanks={handleAdjustTimeBanks}
              tableTheme={tableAppearance.tableTheme}
              deckStyle={tableAppearance.deckStyle}
              tableAnimations={tableAppearance.tableAnimations}
            />
          </div>

          <div className={isFullScreen ? 'shrink-0 max-h-[58dvh] overflow-y-auto lg:max-h-[480px] space-y-1.5 lg:space-y-2 pr-0.5' : 'space-y-3'}>
            {isFullScreen && (
              <div className="hidden lg:flex items-center justify-end pb-1 pt-0.5">
                <button
                  type="button"
                  onClick={() => setIsFullScreen(false)}
                  className="rounded-lg bg-[#2a2f37] hover:bg-[#363c45] border border-slate-700 text-slate-200 text-xs font-semibold px-3 py-1.5 flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Minimize2 size={14} />
                  <span>Exit full screen</span>
                </button>
              </div>
            )}
            {hand.phase !== 'awarded' ? (
              <div className={isFullScreen ? 'space-y-1.5 lg:space-y-2' : 'space-y-3'}>
                {/* Live Chip-Flow Check + Instant Undo/Redo Timeline + One-Hand Quick Controls */}
                <LiveChipUndoBar
                  hand={hand}
                  history={history}
                  redoHistory={redoHistory}
                  onUndo={handleUndo}
                  onRedo={handleRedo}
                  onJumpToUndoIndex={handleJumpToUndoIndex}
                  onOpenVerifyTotal={() => setShowVerifyTotal(true)}
                  onOpenAppearance={() => setShowSettingsModal(true)}
                  displayUnit={displayUnit}
                  onToggleUnit={() => setDisplayUnit((u) => (u === 'bb' ? 'chips' : 'bb'))}
                  compact={isFullScreen}
                />

                {/* 1. Primary Action Buttons right next to Table / List View */}

                <ActionRecorder hand={hand} onAction={handleAction} onUndo={handleUndo} canUndo={history.length > 0} onBatchAction={handleBatchAction} onSelectRedRiverColor={handleSelectRedRiverColor} compact={isFullScreen} now={now} hideAmounts={hideAmounts} helpOn={helpOn} onHelpChange={setHelpOn} />
                {actionError && <div className="text-sm text-rose-400">{actionError}</div>}

                {/* 2. Collapsible Board Entry (between betting layout and Out of Turn; starts open on desktop, collapsed on small screens) */}
                {!noBoardGame && (() => {
                  const realBoardCards = (hand.communityCards || []).filter((c) => c && !c.hidden);
                  const hiddenBoardCount =
                    (hand.communityCards || []).filter((c) => c && c.hidden).length +
                    (hand.doubleBoard ? (hand.boardB || []).filter((c) => c && c.hidden).length : 0) +
                    (((Number(hand.bombBoards) >= 3) || (hand.boardC && hand.boardC.length > 0) || (Number(hand.runTimes) >= 3))
                      ? (hand.boardC || []).filter((c) => c && c.hidden).length
                      : 0);
                  const nextStreetName = { preflop: 'FLOP', flop: 'TURN', turn: 'RIVER', ...(hand.variant === 'ocean' ? { river: 'OCEAN' } : {}) }[hand.street];
                  const readyToDealNext = (hand.currentPlayer === -1 || frozen || hand.phase === 'ended') && hand.phase !== 'awarded' && Boolean(nextStreetName);
                  const preflopLocked = (hand.street || 'preflop') === 'preflop' && !readyToDealNext && hiddenBoardCount === 0;
                  const allInLockOpen = isAllInAllPlayers && hand.phase !== 'awarded' && !preflopLocked;
                  const isBoardOpen = (boardPanelOpen || allInLockOpen) && !preflopLocked;
                  const boardPreview = realBoardCards.map((c) => `${rankDisplay(c.rank)}${SUIT_SYMBOL[c.suit] || c.suit}`).join(' ');
                  return (
                    <div className={`rounded-xl border border-[#2a2f37] bg-[#1a1d22] p-2.5 ${preflopLocked ? 'opacity-70' : ''}`}>
                      <button
                        type="button"
                        disabled={preflopLocked || allInLockOpen}
                        onClick={() => { if (!preflopLocked && !allInLockOpen) setBoardPanelOpen((v) => !v); }}
                        className={`w-full flex items-center justify-between text-left gap-2 min-h-[32px] ${(preflopLocked || allInLockOpen) ? 'cursor-not-allowed' : 'cursor-pointer'}`}
                      >
                        <span className="text-xs text-slate-300 uppercase tracking-wider font-semibold flex items-center gap-2">
                          <span>Board cards</span>
                          {readyToDealNext && (
                            <span className="text-[10px] font-bold text-emerald-300">
                              · Deal {nextStreetName}
                            </span>
                          )}
                          {!readyToDealNext && hiddenBoardCount > 0 && (
                            <span className="text-[10px] font-bold text-amber-300">
                              · {hiddenBoardCount} hidden
                            </span>
                          )}
                          {allInLockOpen && (
                            <span className="text-[10px] font-semibold text-amber-300 normal-case">
                              · Locked open (All-in)
                            </span>
                          )}
                          {preflopLocked && (
                            <span className="text-[10px] font-semibold text-slate-400 normal-case">
                              · Available from flop
                            </span>
                          )}
                        </span>
                        <span className="flex items-center gap-2 text-xs text-slate-400 shrink-0">
                          {boardPreview && (
                            <span className="font-mono text-[11px] text-slate-300 truncate max-w-[130px]">{boardPreview}</span>
                          )}
                          {!preflopLocked && !allInLockOpen && (
                            <span className="text-slate-500">{isBoardOpen ? '– hide' : '+ enter'}</span>
                          )}
                        </span>
                      </button>
                      {isBoardOpen && (
                        <div className="mt-2.5 pt-2.5 border-t border-slate-800/80">
                          <CommunityCardInput
                            hand={hand}
                            onDeal={handleDeal}
                            onDealHidden={handleDealHidden}
                            onFillBoard={handleFillBoard}
                            holeCards={holeCards}
                            onHoleChange={handleHoleChange}
                            onRunIt={handleRunIt}
                            onDealBoard={handleDealBoard}
                            onSetBoardCards={handleSetBoardCards}
                            onEndHand={handleEndHand}
                            embedded={true}
                          />
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Out of Turn directly below Board collapsible (hidden on mobile fullscreen to keep zero-scroll fit) */}
                <div className={isFullScreen ? 'hidden lg:block' : ''}>
                  <OutOfTurnRecorder hand={hand} onFoldOutOfTurn={handleFoldOutOfTurn} onRecordOutOfTurn={handleRecordOutOfTurn} />
                </div>

                {/* 3. Active Clock Banner */}
                {actionClockSecondsLeft != null && hand?.currentPlayer >= 0 && (
                  <div className="rounded-xl border border-slate-700 bg-[#161a22] p-3 shadow-lg flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-sm ${
                        actionClockSecondsLeft > 10
                          ? 'bg-emerald-950/80 border border-emerald-500 text-emerald-300'
                          : actionClockSecondsLeft > 5
                          ? 'bg-amber-950/90 border border-amber-500 text-amber-300 animate-pulse'
                          : 'bg-rose-950 border border-rose-500 text-rose-200 animate-bounce'
                      }`}>
                        <Clock size={16} />
                      </div>
                      <div>
                        <div className="text-xs text-slate-400 font-medium">
                          {actionClockType === 'call_clock' ? 'Clock Called on' : 'Action on'}{' '}
                          <span className="text-white font-bold">{hand.players[hand.currentPlayer]?.name}</span>
                        </div>
                        {hand.clockConfig?.clockSystem === 'time_banks' && (
                          <div className="text-[11px] text-slate-400 flex items-center gap-2">
                            <span>
                              Time banks: {hand.players[hand.currentPlayer]?.timeBanks ?? hand.clockConfig?.initialTimeBanks ?? 3} left
                            </span>
                            {hand.players[hand.currentPlayer]?.usedBanks > 0 && (
                              <span className="text-amber-300 font-semibold">
                                ({hand.players[hand.currentPlayer]?.usedBanks} used)
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className={`text-2xl font-black font-mono tracking-tight ${
                        actionClockSecondsLeft > 10
                          ? 'text-emerald-400'
                          : actionClockSecondsLeft > 5
                          ? 'text-amber-400'
                          : 'text-rose-400'
                      }`}>
                        {actionClockSecondsLeft}s
                      </div>
                      {actionClockType === 'call_clock' ? (
                        <button
                          onClick={handleCallClock}
                          className="text-xs px-2.5 py-1 rounded-md bg-rose-900/60 hover:bg-rose-800 text-rose-200 border border-rose-700 cursor-pointer"
                        >
                          Cancel
                        </button>
                      ) : (
                        <button
                          onClick={() => handleUseTimeBank(hand.players[hand.currentPlayer]?.id)}
                          disabled={(hand.players[hand.currentPlayer]?.timeBanks ?? 3) <= 0}
                          className="text-xs px-2.5 py-1 rounded-md bg-[#2a2f37] hover:bg-[#363c45] text-amber-300 border border-amber-500/40 disabled:opacity-40 cursor-pointer"
                          title="Use a time bank now to extend time"
                        >
                          + Use Bank
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {showDiscardStep && (
                  <DiscardStep players={nonFolded} holeCards={holeCards} discards={discards} onPick={handlePickDiscard} onConfirm={handleConfirmDiscard} />
                )}
                {showExposeStep && (
                  <ExposeStep
                    players={piratePlayers}
                    holeCards={holeCards}
                    exposed={pirateExposed}
                    onCards={(pid, cards) => handleHoleChange(pid, cards)}
                    onPick={handlePickExpose}
                    onConfirm={handleConfirmExpose}
                  />
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-[#4a5a4a] bg-[#1e2227] p-4">
                <div className="text-sm font-semibold text-emerald-300 mb-2">Pots awarded</div>
                {hand.pots.map((pot, i) => {
                  const summary = formatPotOutcome(pot, i, hand.winners, hand.players, hand.currency);
                  if (!summary) return null;
                  return (
                    <div key={i} className="text-sm text-slate-300">
                      {summary}
                    </div>
                  );
                })}
                {hand.sideNotes && hand.sideNotes.length > 0 && (
                  <div className="mt-2 space-y-1 border-t border-[#2a2f37] pt-2">
                    {hand.sideNotes.map((n, i) => (
                      <div key={i} className="text-xs text-amber-300/90">{n}</div>
                    ))}
                  </div>
                )}
                <div className="mt-4 flex flex-wrap items-center gap-3 pt-2 border-t border-[#2a2f37]">
                  <button
                    onClick={() => proceedToNextHand()}
                    className="rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white font-semibold text-base px-5 py-2.5 shadow-lg shadow-emerald-950/40 cursor-pointer flex items-center gap-2 transition-all"
                  >
                    <span>{isActionTournamentOver ? 'End Tournament' : 'Next Hand'}</span>
                    <span className="text-emerald-200">→</span>
                  </button>
                  <button
                    onClick={handleUndo}
                    disabled={!history.length}
                    className="rounded-xl bg-[#2a2f37] hover:bg-[#363c45] text-slate-200 font-semibold text-sm px-4 py-2.5 flex items-center gap-1.5 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                    title="Undo final board card or pot award in case it was mistyped"
                  >
                    <Undo2 size={16} />
                    <span>Undo (Fix Board)</span>
                  </button>
                </div>
                {sevenTwoActive(hand) && !bonusApplied && (() => {
                  const mainWinners = hand.winners.filter((w) => w.potIndex === 0 && w.board !== 'b');
                  const pre = mainWinners.length === 1 && holeCards[mainWinners[0].playerId]?.length >= 2
                    ? mainWinners[0].playerId : null;
                  return (
                    <SevenTwoAward
                      hand={hand}
                      holeCards={holeCards}
                      onAward={handleSevenTwoAward}
                      onSkip={handleSevenTwoSkip}
                      foldWinnerId={sevenTwoFoldWinner}
                      preselectId={pre}
                    />
                  );
                })()}
              </div>
            )}
          </div>
        </div>

        {hand.phase !== 'awarded' && (showHoleEntry || hand?.clockConfig?.clockSystem === 'time_banks') && (
          <div className="space-y-3">
            {/* Hole Cards (All-In / Showdown / Showtime / Indian Poker) */}
            {showHoleEntry && (
              <AllInEquity
                hand={hand}
                nonFolded={nonFolded}
                holeCards={holeCards}
                onHoleChange={handleHoleChange}
                onSetBoardCards={handleSetBoardCards}
              />
            )}

            {/* Dedicated Time Banks Tracker Bar */}
            {hand?.clockConfig?.clockSystem === 'time_banks' && (
              <div className="rounded-xl border border-slate-700/80 bg-[#14181f] p-3 shadow-md">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2 pb-1.5 border-b border-slate-800">
                  <div className="flex items-center gap-2">
                    <Clock size={15} className="text-amber-400" />
                    <span className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                      Player Time Banks
                    </span>
                    <span className="text-[11px] text-slate-400">
                      (+{hand.clockConfig?.timeBankAddSeconds || 30}s per chip)
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-500">
                    Host +/- controls · Use bank during turn
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {hand.players.map((p, idx) => {
                    const isCurrent = hand.phase === 'playing' && hand.currentPlayer === idx;
                    const banksLeft = p.timeBanks ?? hand.clockConfig?.initialTimeBanks ?? 3;
                    const isFolded = p.status === 'folded';
                    return (
                      <div
                        key={p.id}
                        className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs transition-all ${
                          isCurrent
                            ? 'border-emerald-500/80 bg-[#122b1c] shadow-[0_0_12px_rgba(16,185,129,0.3)] ring-1 ring-emerald-400/60'
                            : isFolded
                            ? 'border-slate-800 bg-[#161a22]/60 opacity-60'
                            : 'border-[#2a323f] bg-[#1a202a]'
                        }`}
                      >
                        <span className="font-semibold text-slate-200 truncate max-w-[120px]" title={p.name}>
                          {p.name}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-black/50 text-amber-300 font-mono font-bold text-[11px] border border-amber-500/30">
                          {banksLeft} ⏳
                        </span>
                        {p.usedBanks > 0 && (
                          <span className="text-[9px] text-amber-400/80 font-medium">
                            ({p.usedBanks} used)
                          </span>
                        )}
                        {isCurrent && (
                          <button
                            type="button"
                            onClick={() => handleUseTimeBank(p.id)}
                            disabled={banksLeft <= 0}
                            title={`Use 1 time bank (+${hand.clockConfig?.timeBankAddSeconds || 30}s)`}
                            className="px-2 py-0.5 rounded bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 text-[10px] font-bold text-white shadow cursor-pointer"
                          >
                            Use
                          </button>
                        )}
                        <div className="flex items-center gap-0.5 ml-1 border-l border-slate-700 pl-1.5">
                          <button
                            type="button"
                            onClick={() => handleAdjustTimeBanks(p.id, -1)}
                            disabled={banksLeft <= 0}
                            title="Host: Deduct 1 time bank"
                            className="w-5 h-5 flex items-center justify-center rounded bg-[#252b35] hover:bg-[#333b49] text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer font-bold"
                          >
                            -
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAdjustTimeBanks(p.id, 1)}
                            title="Host: Grant 1 time bank"
                            className="w-5 h-5 flex items-center justify-center rounded bg-[#252b35] hover:bg-[#333b49] text-slate-400 hover:text-white cursor-pointer font-bold"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      )}

      {showSetup && (
        <SetupDialog initial={setupInitial} onSave={handleSave} onClose={() => setShowSetup(false)} />
      )}
      {showBlinds && hand && (
        <NextLevelDialog
          smallBlind={blindsPrefill ? blindsPrefill.smallBlind : hand.smallBlind}
          bigBlind={blindsPrefill ? blindsPrefill.bigBlind : hand.bigBlind}
          anteAmount={blindsPrefill ? blindsPrefill.anteAmount : hand.anteAmount}
          anteType={hand.anteType}
          players={hand.players}
          currency={hand.currency}
          chipDenominations={hand.chipDenominations}
          isPreplanner={preplannerLevel}
          isBombPot={isBombPotVariant(hand.variant)}
          isIndianPoker={isIndianPokerVariant(hand.variant)}
          shortDeck={hand.variant === 'short_deck'}
          onSave={handleBlindLevel}
          onChipRace={handleChipRace}
          onClose={() => { setShowBlinds(false); setBlindsPrefill(null); setPreplannerLevel(false); }}
        />
      )}
      {showEnd && hand && hand.phase === 'ended' && (
        <EndHandDialog
          hand={hand}
          pots={computePots(hand.players, bbaPotOpts(hand))}
          holeCards={holeCards}
          onHoleChange={handleHoleChange}
          onAward={handleAward}
          onClose={() => setShowEnd(false)}
        />
      )}
      {bustRecovery && (
        <BustRecoveryDialog
          recovery={bustRecovery}
          onReenter={(elim) => handleBustRecovery(elim, 'reentry')}
          onRebuy={(elim) => handleBustRecovery(elim, 'rebuy')}
          onEnd={handleBustEnd}
        />
      )}
      {showAofHandEnd && hand && (
        <AofHandEndModal
          hand={hand}
          rebuyChips={(aofDefaultStackBB(hand.variant) || 8) * (Number(hand.bigBlind) || 0)}
          initialStack={Number(hand.startingStack) || ((aofDefaultStackBB(hand.variant) || 8) * (Number(hand.bigBlind) || 0))}
          currency={hand.currency || config?.currency || ''}
          onConfirm={handleAofHandEndConfirm}
          onSkip={handleAofHandEndSkip}
        />
      )}
      {showRebuy && isCash && (
        <RebuyCashoutDialog hand={hand} onApply={handleRebuy} onClose={() => setShowRebuy(false)} />
      )}
      {showRebuy && !isCash && (
        <RebuyDialog
          players={rebuyCandidates}
          hand={hand}
          currentLevel={curLvlNum - 1}
          rebuyRules={hand.rebuyRules}
          rebuyChips={hand.rebuyChips || hand.startingStack || (Number(hand.bigBlind) || 1) * 100}
          rebuyPrice={hand.rebuyPrice}
          allowAddOn={hand.allowAddOn}
          addOnChips={hand.addOnChips}
          addOnPrice={hand.addOnPrice}
          currency={hand.currency}
          onRebuy={handleRebuy}
          onAddOn={handleRebuy}
          onClose={() => setShowRebuy(false)}
        />
      )}
      {ruleNotice && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[70] max-w-sm w-[calc(100%-2rem)]">
          <div className="rounded-xl border border-rose-500/50 bg-[#1a1013] px-4 py-3 shadow-2xl flex items-start gap-3">
            <span className="text-rose-300 text-xs font-bold flex-1">{ruleNotice}</span>
            <button
              type="button"
              onClick={() => setRuleNotice(null)}
              className="text-slate-400 hover:text-white text-xs font-black"
            >
              ✕
            </button>
          </div>
        </div>
      )}
      {showVerifyTotal && hand && (
        <VerifyTableTotalModal
          hand={hand}
          onApplyStacks={handleApplyVerifiedStacks}
          onClose={() => setShowVerifyTotal(false)}
        />
      )}
      {showReentry && (
        <ReentryDialog
          hand={hand}
          eliminatedPlayers={reentryCandidates}
          maxReEntries={hand.maxReEntries || 0}
          tableSize={hand.tableSize}
          players={hand.players}
          startingStack={hand.startingStack}
          currency={hand.currency}
          onReentry={handleReentry}
          onClose={() => setShowReentry(false)}
        />
      )}
      {showBombPotModal && hand && (
        <BombPotDialog
          isOpen={showBombPotModal}
          bigBlind={hand.bigBlind || 2}
          currency={hand.currency || '$'}
          onConfirm={handleConfirmBombPot}
          onClose={() => setShowBombPotModal(false)}
        />
      )}
      {showLateEntry && (
        <LateEntryDialog
          tableSize={hand.tableSize}
          players={hand.players}
          startingStack={hand.startingStack}
          currency={hand.currency}
          currentLevel={curLvlNum - 1}
          lateRegLevel={hand.lateRegLevel}
          isCash={isCash}
          seatingMode={isCash ? 'players' : 'seats'}
          onAdd={handleLateEntry}
          onClose={() => setShowLateEntry(false)}
        />
      )}
      {showSettleUp && isCash && (
        <SettleUpScreen
          activePlayers={hand?.players || []}
          startedAt={sessionStore.get().sessionStartedAt}
          bigBlind={hand?.bigBlind}
          currency={hand?.currency || config?.currency || ''}
          onClose={() => setShowSettleUp(false)}
          onProceed={() => { setShowSettleUp(false); setShowEndSession(true); }}
          proceedLabel="End session…"
        />
      )}
      {showEndSession && (
        <EndSessionDialog
          saving={endingSession}
          onSave={handleEndSessionSave}
          onDiscard={handleEndSessionDiscard}
          onClose={() => setShowEndSession(false)}
        />
      )}
      {showShare && (
        <ShareDialog onClose={() => { setShowShare(false); setShareVersion((v) => v + 1); }} />
      )}
      {showBreak && hand && (
        <BreakDialog
          hand={hand}
          now={now}
          race={showRaceOverride}
          onChipRace={handleChipRace}
          onResume={handleResumeFromBreak}
          dismissOverride={showRaceOverride ? () => {
            setHand((prev) => {
              const remaining = (prev.pendingMissedRaces || []).slice(1);
              const schedule = prev.blindSchedule || [];
              let nextIdx = (prev.tLevel || 0) + 1;
              while (nextIdx < schedule.length && (schedule[nextIdx]?.type === 'break' || schedule[nextIdx]?.type === 'color_up')) nextIdx++;
              const nextLevel = schedule[nextIdx];
              const isStandaloneRace = !prev.inBreak;

              const base = {
                ...prev,
                pendingRace: null,
                pendingMissedRaces: remaining.length > 0 ? remaining : null,
              };

              if (isStandaloneRace) {
                base.pauseStart = null;
                base.tLevel = nextIdx < schedule.length ? nextIdx : prev.tLevel;
                base.pendingLevelIdx = nextIdx < schedule.length ? nextIdx : prev.tLevel;
                base.levelStartEpoch = Date.now();
                base.levelHandsCompleted = 0;
                if (nextLevel && nextLevel.type !== 'break' && nextLevel.type !== 'color_up') {
                  const isBombVar = isBombPotVariant(prev.variant);
                  const isAnteOnlyVar = isBombVar || isIndianPokerVariant(prev.variant);
                  const nextBB = isAnteOnlyVar ? 0 : (parseAmount(nextLevel.bigBlind) ?? Number(nextLevel.bigBlind) ?? 0);
                  const nextSB = isAnteOnlyVar ? 0 : (parseAmount(nextLevel.smallBlind) ?? Number(nextLevel.smallBlind) ?? 0);
                  const targetLvlNum = appliedLevelNumber({ ...prev, blindLevel: nextIdx });
                  const ante = isAnteOnlyVar ? (parseAmount(nextLevel.ante) ?? Number(nextLevel.ante) ?? prev.anteAmount) : calcAnteForType(prev.anteType, nextBB, nextLevel.ante, prev.bbaEarlyHalfAnte, prev.bbaEarlyHalfAnteLevel, targetLvlNum);
                  base.smallBlind = nextSB;
                  base.bigBlind = nextBB;
                  base.anteAmount = ante;
                  if (isBombVar) base.bombAmount = ante;
                  base.blindLevel = nextIdx;
                }
              }
              return base;
            });
            setShowRaceOverride(null);
            setShowBreak(false);
          } : null}
          onClose={() => { setShowBreak(false); setShowRaceOverride(null); }}
        />
      )}
      {showSetLevel && hand && (
        <SetLevelDialog
          hand={hand}
          onApply={handleSetLevel}
          onClose={() => setShowSetLevel(false)}
        />
      )}
      {hand?.pendingMysteryBounties && hand.pendingMysteryBounties.length > 0 && (
        <MysteryBountyDialog
          item={hand.pendingMysteryBounties[0]}
          currency={hand.currency}
          onAward={handleAwardMysteryBounty}
          onDismiss={handleDismissMysteryBounty}
        />
      )}

      {/* Poker Display Settings Modal */}
      <SettingsModal
        isOpen={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
        isGoMode={isGoMode}
        isCompactMode={isCompactMode}
        goPlayerName={goSettingsPlayer?.name || ''}
        goPlayerPrefs={goSettingsPlayer ? (goPlayerPrefs[goSettingsPlayer.id] || {}) : {}}
        onUpdateGoPlayerPrefs={(patch) => updateGoPlayerPrefs(goSettingsPlayer?.id, patch)}
        settings={{
          sessionName: hand?.sessionName || config?.sessionName || '',
          hideAmounts,
          showStacksRow,
          showPosition,
          displayUnit,
          suitColors,
          actionDisplayMode,
          isGoMode,
          stackRounding,
          tableTheme: tableAppearance.tableTheme,
          deckStyle: tableAppearance.deckStyle,
          tableAnimations: tableAppearance.tableAnimations,
        }}
        onUpdateSettings={(newVals) => {
          if (newVals.sessionName !== undefined) {
            const val = newVals.sessionName === '' ? undefined : newVals.sessionName;
            setConfig((prev) => (prev ? { ...prev, sessionName: val } : prev));
            setHand((prev) => (prev ? { ...prev, sessionName: val } : prev));
          }
          if (newVals.hideAmounts !== undefined) updateHideAmounts(newVals.hideAmounts);
          if (newVals.showStacksRow !== undefined) setShowStacksRow(Boolean(newVals.showStacksRow));
          if (newVals.showPosition !== undefined) setShowPosition(newVals.showPosition);
          if (newVals.displayUnit !== undefined) setDisplayUnit(newVals.displayUnit);
          if (newVals.suitColors !== undefined) setSuitColors(newVals.suitColors);
          if (newVals.actionDisplayMode !== undefined) setActionDisplayMode(newVals.actionDisplayMode);
          if (newVals.isGoMode !== undefined) setIsGoMode(newVals.isGoMode);
          if (newVals.stackRounding !== undefined) {
            setStackRounding(newVals.stackRounding);
            setConfig((prev) => (prev ? { ...prev, stackRounding: newVals.stackRounding } : prev));
            setHand((prev) => (prev ? { ...prev, stackRounding: newVals.stackRounding } : prev));
          }
          if (
            newVals.tableTheme !== undefined ||
            newVals.deckStyle !== undefined ||
            newVals.tableAnimations !== undefined
          ) {
            updateTableAppearance({
              ...(newVals.tableTheme !== undefined ? { tableTheme: newVals.tableTheme } : {}),
              ...(newVals.deckStyle !== undefined ? { deckStyle: newVals.deckStyle } : {}),
              ...(newVals.tableAnimations !== undefined ? { tableAnimations: newVals.tableAnimations } : {}),
            });
          }
        }}
      />
      {pendingIpFold && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4" onClick={() => setPendingIpFold(null)}>
          <div
            className="w-full max-w-sm rounded-2xl border border-amber-500/40 bg-[#161a22] p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-amber-300">Top-Card Fold Check</div>
              <h3 className="text-lg font-bold text-white mt-0.5">
                Did {pendingIpFold.playerName} fold the {pendingIpFold.topCardLabel}?
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                {pendingIpFold.ipCfg.foldPenaltyMode === 'fixed'
                  ? `Folding the ${pendingIpFold.topCardLabel} pays a ${money(pendingIpFold.ipCfg.foldPenaltyFixed, hand?.currency)} penalty`
                  : `Folding the ${pendingIpFold.topCardLabel} pays a ${pendingIpFold.ipCfg.foldPenaltyMultiplier}× ante penalty`}
                {(pendingIpFold.ipCfg.headsUpAutoSwitch && (hand?.players?.filter((p) => p.status !== 'folded').length || 0) <= 2) || pendingIpFold.ipCfg.foldPenaltyDestination === 'direct'
                  ? ' directly to the remaining player(s).'
                  : ' rolled over into the next pot.'}
              </p>
            </div>
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => handleConfirmIpFold({ isTopCardFold: true, foldedCard: null })}
                className="w-full rounded-xl bg-rose-700 hover:bg-rose-600 text-white font-semibold text-sm py-2.5 px-4 cursor-pointer"
              >
                Yes, folded {pendingIpFold.topCardLabel} — Apply Penalty
              </button>
              <button
                type="button"
                onClick={() => handleConfirmIpFold({ isTopCardFold: false, foldedCard: null })}
                className="w-full rounded-xl bg-[#2a2f37] hover:bg-[#363c45] text-slate-100 font-semibold text-sm py-2.5 px-4 cursor-pointer"
              >
                Other Card — No Penalty
              </button>
              <button
                type="button"
                onClick={() => setPendingIpFold(null)}
                className="w-full rounded-xl bg-transparent hover:bg-white/5 text-slate-400 text-xs py-1.5 cursor-pointer"
              >
                Cancel fold
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
