import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Users,
  Copy,
  Check,
  Play,
  Pause,
  ShieldCheck,
  Clock,
  MessageSquare,
  Receipt,
  Coins,
  UserPlus,
  Send,
  LogOut,
  Eye,
  Plus,
  Trophy,
  FastForward,
  Coffee,
  Volume2,
  VolumeX,
  Bomb,
  History,
  Download,
  Activity,
  RefreshCw,
  SlidersHorizontal,
  Flame,
  Gavel,
  Mic,
  MicOff,
  Video,
  VideoOff,
  PhoneOff,
  Headphones,
  Layers,
} from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { ThemeToggleButton, useTheme } from '@/lib/ThemeContext';
import TableThemePicker from '@/components/poker/TableThemePicker';
import { getTableTheme, useTableAppearance } from '@/lib/tableAppearance';
import BetKeypad from '@/components/poker/BetKeypad';
import ChipDenominationPicker from '@/components/poker/ChipDenominationPicker';
import BlindScheduleEditor from '@/components/poker/BlindScheduleEditor';
import HandReplayerModal from '@/components/poker/HandReplayerModal';
import LeakAnalyticsPanel from '@/components/poker/LeakAnalyticsPanel';
import ClubLeaguesPanel from '@/components/poker/ClubLeaguesPanel';
import ClubMttPanel from '@/components/poker/ClubMttPanel';
import { useClubWebRTC } from '@/lib/useClubWebRTC';
import { RtcRemoteAudio, RtcVideoBubble } from '@/components/poker/RtcMediaTile';
import { defaultDenomsFor, defaultScheduleFor, applyAnteTypeToSchedule } from '@/lib/tournamentStructures';
import { defaultMixedRewardBB } from '@/lib/sevenTwoPatterns';
import {
  isClubAudioMuted,
  setClubAudioMuted,
  playDealSound,
  playChipSound,
  playCheckSound,
  playFoldSound,
  playAllInSound,
  playTurnAlert,
  playTimerTickSound,
  playLevelUpSound,
  playWinSound,
  playBombPotSound,
  playEmoteSound,
} from '@/lib/clubAudio';
import { downloadPokerStarsTxt } from '@/lib/pokerStarsExport';
import { exportHandsToCSV, exportHandsToXlsx } from '@/lib/googleSheetsExport';

const SUIT_SYMBOLS = { s: '♠', h: '♥', d: '♦', c: '♣' };
const SUIT_COLORS = {
  s: 'text-slate-900',
  h: 'text-rose-600',
  d: 'text-sky-600',
  c: 'text-emerald-700',
};

const VARIANT_LABELS = {
  nlh: "No-Limit Hold'em",
  plo4: 'PLO4 (Pot-Limit)',
  plo5: 'PLO5 (Pot-Limit)',
  plo6: 'PLO6 (Pot-Limit)',
  plo8: 'PLO8 Hi/Lo (Pot-Limit)',
  pineapple: 'Pineapple',
  crazy_pineapple: 'Crazy Pineapple',
  short_deck: 'Short Deck (6+)',
};

const BOMB_POT_VARIANTS = [
  { value: 'plo4', label: 'PLO4 (4 cards)' },
  { value: 'plo5', label: 'PLO5 (5 cards)' },
  { value: 'plo6', label: 'PLO6 (6 cards)' },
  { value: 'plo8', label: 'PLO8 Hi/Lo' },
  { value: 'nlh', label: "No-Limit Hold'em" },
  { value: 'pineapple', label: 'Pineapple' },
  { value: 'crazy_pineapple', label: 'Crazy Pineapple' },
];

const TOURNAMENT_TYPE_LABELS = {
  freezeout: 'Freezeout',
  reentry: 'Re-entry',
  rebuy: 'Re-buy',
  bounty: 'Bounty / KO',
  mystery_bounty: 'Mystery Bounty',
};

function expectedFaceDownCount(hand, cfg) {
  const v = hand?.variant || cfg?.variant || 'nlh';
  if (v === 'plo6') return 6;
  if (v === 'plo5') return 5;
  if (v === 'plo4' || v === 'plo8') return 4;
  if (v === 'pineapple') {
    return hand?.street === 'preflop' ? 3 : 2;
  }
  if (v === 'crazy_pineapple') {
    if (hand?.street === 'preflop') return 3;
    if (hand?.street === 'flop' && (hand?.discardPendingCount || 0) > 0) return 3;
    return 2;
  }
  return 2;
}

function getOrCreatePlayerId(authUser) {
  if (authUser?.id) return `u_${authUser.id}`;
  try {
    let existing = localStorage.getItem('club_guest_player_id');
    if (!existing) {
      existing = `g_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      localStorage.setItem('club_guest_player_id', existing);
    }
    return existing;
  } catch {
    return `g_${Math.random().toString(36).slice(2, 10)}`;
  }
}

function defaultDisplayName(authUser) {
  const full = String(authUser?.full_name || '').trim();
  if (full && full.toLowerCase() !== 'poker player') return full;
  try {
    return localStorage.getItem('club_player_name') || 'Player';
  } catch {
    return 'Player';
  }
}

function fmtMoney(val, cur = '$') {
  const n = Number(val) || 0;
  const abs = Math.abs(n);
  const str = Number.isInteger(abs)
    ? abs.toLocaleString('en-US')
    : abs.toFixed(2).replace(/\.00$/, '');
  return `${n < 0 ? '-' : ''}${cur}${str}`;
}

function fmtClockMs(ms) {
  const totalSec = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function CardBadge({ code, faceDown = false, compact = false, animate = false }) {
  if (faceDown || !code) {
    return (
      <div
        className={`${
          compact ? 'w-6 h-8' : 'w-9 h-12 sm:w-10 sm:h-14'
        } rounded-md bg-gradient-to-br from-[#284237] to-[#172821] border border-[#4a6f5f] shadow-sm flex items-center justify-center`}
      >
        <div className="w-3/5 h-3/5 rounded-sm border border-[#6b9c86]/45 bg-[#1d342b]/80 flex items-center justify-center text-[8px] text-emerald-300/70">
          ♦
        </div>
      </div>
    );
  }
  const rank = code[0];
  const suit = code[1];
  return (
    <div
      style={animate ? { animation: 'lcDealIn 200ms cubic-bezier(0.16, 1, 0.3, 1) both' } : undefined}
      className={`club-card-face ${
        compact ? 'w-7 h-9 text-xs' : 'w-10 h-14 text-sm sm:text-base'
      } rounded-md bg-white border border-slate-300 shadow-md flex flex-col items-center justify-center font-bold leading-none select-none`}
    >
      <span className={SUIT_COLORS[suit] || 'text-slate-900'}>{rank === 'T' ? '10' : rank}</span>
      <span className={`${SUIT_COLORS[suit] || 'text-slate-900'} mt-0.5 text-[0.9em] suit-glyph`}>
        {SUIT_SYMBOLS[suit] || suit}
      </span>
    </div>
  );
}

function OutCardChip({ code, isChop = false }) {
  if (!code) return null;
  const rank = code[0];
  const suit = code[1];
  return (
    <span
      title={isChop ? 'Chop out' : 'Winning out'}
      className={`inline-flex items-center gap-0.5 px-1 h-4 rounded text-[10px] font-bold leading-none border tabular-nums ${
        isChop
          ? 'bg-amber-950/90 border-amber-500/70 text-amber-200'
          : 'club-card-face bg-white border-slate-300'
      }`}
    >
      <span className={isChop ? 'text-amber-200' : SUIT_COLORS[suit] || 'text-slate-900'}>
        {rank === 'T' ? '10' : rank}
      </span>
      <span className={`${isChop ? 'text-amber-300' : SUIT_COLORS[suit] || 'text-slate-900'} suit-glyph`}>
        {SUIT_SYMBOLS[suit] || suit}
      </span>
    </span>
  );
}

// Compute seat positions around an oval table for 2..9 players
function seatCoordinates(seatIndex, maxSeats) {
  const angle = (Math.PI / 2) + (seatIndex / maxSeats) * Math.PI * 2;
  const rx = 43;
  const ry = 38;
  const left = 50 + rx * Math.cos(angle);
  const top = 50 + ry * Math.sin(angle);
  return { left: `${left}%`, top: `${top}%` };
}

export default function ClubMultiplayer() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const { isLight } = useTheme();
  const [tableAppearance, updateTableAppearance] = useTableAppearance();
  const feltTheme = useMemo(() => getTableTheme(tableAppearance.tableTheme, isLight), [tableAppearance.tableTheme, isLight]);

  const playerId = useMemo(() => getOrCreatePlayerId(user), [user]);
  const [playerName, setPlayerName] = useState(() => defaultDisplayName(user));

  // Lobby state
  const initialCode = String(searchParams.get('code') || '').trim().toUpperCase();
  const tabParam = searchParams.get('tab');
  const initialLobbyTab = tabParam === 'leagues' ? 'leagues' : tabParam === 'mtt' ? 'mtt' : 'join';
  const [lobbyTab, setLobbyTab] = useState(initialLobbyTab); // 'join' | 'create' | 'leagues' | 'mtt'
  const [joinCode, setJoinCode] = useState(initialCode);
  const [chipDenoms, setChipDenoms] = useState(() => defaultDenomsFor(25));
  const [buyInAutoSync, setBuyInAutoSync] = useState(true);
  const [createConfig, setCreateConfig] = useState(() => ({
    name: 'Private Club Table',
    mode: 'cash', // 'cash' | 'tournament'
    variant: 'nlh',
    smallBlind: '1',
    bigBlind: '2',
    anteType: 'none', // cash default: 'none' | tournament default: 'bba'
    ante: '0',
    currency: '$',
    maxSeats: 9,
    minBuyIn: '100', // 50 BB default
    maxBuyIn: '500', // 250 BB default
    startingStack: '10000',
    turnTimerEnabled: false,
    turnClockMode: 'fixed', // 'fixed' | 'split'
    turnSeconds: 30,
    preflopTurnSeconds: 20,
    postflopTurnSeconds: 40,
    timebankEnabled: false,
    timebankSeconds: 60,
    allInRunoutMode: 'timed', // 'timed' | 'manual'
    allInRunoutSeconds: 4,
    requireApproval: true,
    allowStraddle: true,
    straddleType: 'utg', // 'none' | 'utg' | 'mississippi'
    allowRestraddle: false,
    allowRunItTwice: true,
    allowSpectators: true,
    baseChip: 25,
    structureType: 'balanced',
    levelUnit: 'minutes', // 'minutes' | 'hands' | 'orbits'
    levelMinutes: 15,
    levelHands: 10,
    levelOrbits: 2,
    blindSchedule: defaultScheduleFor(25, 'balanced'),
    tournamentType: 'freezeout', // 'freezeout' | 'reentry' | 'rebuy' | 'bounty' | 'mystery_bounty'
    buyInAmount: '100',
    reentryCost: '100',
    reentryChips: '10000',
    maxReentries: '2',
    rebuyCost: '100',
    rebuyChips: '10000',
    bountyAmount: '25',
    lateRegEnabled: true,
    lateRegLevel: '4',
    bombPotEnabled: false,
    bombPotTiming: 'manual', // 'manual' (By Choice) | 'interval'
    bombPotVariant: 'plo6',
    bombPotIntervalUnit: 'hands', // 'hands' | 'orbits' | 'minutes'
    bombPotIntervalValue: '9',
    bombPotEveryN: 9,
    bombPotAnte: '10',
    bombPotDoubleBoard: true,
  }));

  const handleModeSwitch = (nextMode) => {
    setCreateConfig((c) => {
      if (nextMode === 'tournament') {
        const base = c.baseChip || 25;
        return {
          ...c,
          mode: 'tournament',
          anteType: 'bba',
          allowStraddle: false,
          straddleType: 'none',
          allowRestraddle: false,
          allowRunItTwice: false,
          turnTimerEnabled: false,
          turnClockMode: 'fixed',
          turnSeconds: 30,
          preflopTurnSeconds: 20,
          postflopTurnSeconds: 40,
          timebankEnabled: false,
          lateRegEnabled: true,
          lateRegLevel: c.lateRegLevel || '4',
          blindSchedule: c.blindSchedule?.length ? c.blindSchedule : defaultScheduleFor(base, c.structureType || 'balanced', 'bba'),
        };
      }
      return {
        ...c,
        mode: 'cash',
        anteType: 'none',
        ante: '0',
        turnTimerEnabled: false,
        timebankEnabled: false,
        allowStraddle: true,
        straddleType: c.straddleType && c.straddleType !== 'none' ? c.straddleType : 'utg',
        allowRunItTwice: true,
      };
    });
  };

  const handleBaseDenomsChange = (newDenoms) => {
    setChipDenoms(newDenoms);
    const valid = (newDenoms || []).map(Number).filter((d) => d > 0);
    const lowest = valid.length ? Math.min(...valid) : 25;
    setCreateConfig((c) => {
      const nextStack = String(lowest * 400);
      return {
        ...c,
        baseChip: lowest,
        startingStack: nextStack,
        reentryChips: nextStack,
        rebuyChips: nextStack,
        blindSchedule: defaultScheduleFor(lowest, c.structureType || 'balanced', c.anteType || 'bba'),
      };
    });
  };

  const handleStructureTypeChange = (nextType) => {
    setCreateConfig((c) => ({
      ...c,
      structureType: nextType,
      blindSchedule: defaultScheduleFor(c.baseChip || 25, nextType, c.anteType || 'bba'),
    }));
  };

  // Active room / WebSocket state
  const [activeCode, setActiveCode] = useState(initialCode);
  const [room, setRoom] = useState(null);
  const [wsStatus, setWsStatus] = useState('idle'); // 'idle' | 'connecting' | 'open' | 'closed'
  const [errorMsg, setErrorMsg] = useState('');
  const wsRef = useRef(null);
  const rtcHandlerRef = useRef(null);

  const sendCommand = (payload) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      if (!String(payload?.type || '').startsWith('rtc_')) {
        setErrorMsg('Not connected to table server.');
      }
      return;
    }
    ws.send(JSON.stringify(payload));
  };

  const rtc = useClubWebRTC({ playerId, sendCommand, activeCode });
  rtcHandlerRef.current = rtc.handleRtcMessage;

  // UI drawers & modals
  const [sideTab, setSideTab] = useState('chat'); // 'chat' | 'hands' | 'ledger' | 'host'
  const [sitModalSeat, setSitModalSeat] = useState(null);
  const [buyInAmount, setBuyInAmount] = useState(200);
  const [rebuyModalOpen, setRebuyModalOpen] = useState(false);
  const [rebuyAmount, setRebuyAmount] = useState(200);
  const [chatText, setChatText] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [raiseInput, setRaiseInput] = useState('');
  const raiseInputRef = useRef(null);
  const [showKeypad, setShowKeypad] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [editStackTarget, setEditStackTarget] = useState(null);
  const [editStackVal, setEditStackVal] = useState('');
  const [muted, setMuted] = useState(() => isClubAudioMuted());
  const [availableRooms, setAvailableRooms] = useState([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [seatEmotes, setSeatEmotes] = useState({});
  const [flyingThrows, setFlyingThrows] = useState([]);
  const [throwTargetId, setThrowTargetId] = useState('');
  const [replayerState, setReplayerState] = useState(null);
  const [leaksModalOpen, setLeaksModalOpen] = useState(false);
  const [bombPotModalOpen, setBombPotModalOpen] = useState(false);
  const [bombModalVariant, setBombModalVariant] = useState('plo6');
  const [bombModalDoubleBoard, setBombModalDoubleBoard] = useState(true);
  const [bombModalAnte, setBombModalAnte] = useState('10');
  const [sideGamesModalOpen, setSideGamesModalOpen] = useState(false);
  const [sgKillType, setSgKillType] = useState('none');
  const [sgSevenTwoMode, setSgSevenTwoMode] = useState('off');
  const [sgSevenTwoAmount, setSgSevenTwoAmount] = useState('20');
  const [sgMixedRows, setSgMixedRows] = useState([{ hand: '72', rewardBB: 10 }, { hand: '', rewardBB: 10 }]);
  const [sgStandUpPenalty, setSgStandUpPenalty] = useState('10');
  const [discardPickIdx, setDiscardPickIdx] = useState(null);
  // Safe pre-action state: { kind: 'check_fold' | 'check' | 'call', amount?: number, handNumber: number, street: string }
  const [preAction, setPreAction] = useState(null);
  const preActionFiredRef = useRef('');
  const prevAudioSnapRef = useRef({ handNum: 0, street: '', boardLen: 0, lastActTs: 0, isMyTurn: false });
  const lastTickSecRef = useRef(null);
  const prevLevelRef = useRef(null);

  const loadLobbyRooms = async () => {
    setLoadingRooms(true);
    try {
      const res = await fetch('/api/club/rooms');
      const data = await res.json();
      if (res.ok && Array.isArray(data.rooms)) {
        setAvailableRooms(data.rooms);
      }
    } catch {}
    setLoadingRooms(false);
  };

  useEffect(() => {
    if (!activeCode || !room) {
      loadLobbyRooms();
    }
  }, [activeCode]);

  useEffect(() => {
    try {
      if (playerName.trim()) localStorage.setItem('club_player_name', playerName.trim());
    } catch {}
  }, [playerName]);

  // Countdown tick for turn clocks & Run-It votes
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 250);
    return () => clearInterval(id);
  }, []);

  // Connect WebSocket whenever activeCode is set
  useEffect(() => {
    if (!activeCode) {
      setWsStatus('idle');
      setRoom(null);
      return;
    }

    let cancelled = false;
    setWsStatus('connecting');
    setErrorMsg('');

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws/club`);
    wsRef.current = ws;

    ws.onopen = () => {
      if (cancelled) return;
      setWsStatus('open');
      ws.send(
        JSON.stringify({
          type: 'join_room',
          code: activeCode,
          playerId,
          playerName: playerName.trim() || 'Player',
        })
      );
    };

    ws.onmessage = (event) => {
      if (cancelled) return;
      try {
        const msg = JSON.parse(event.data);
        if (msg.type?.startsWith('rtc_')) {
          rtcHandlerRef.current?.(msg);
          return;
        }
        if (msg.type === 'state') {
          setRoom(msg.room);
          setErrorMsg('');
        } else if (msg.type === 'emote' && msg.emote) {
          const em = msg.emote;
          playEmoteSound();
          if (em.isThrow && em.targetPlayerId) {
            const throwItem = {
              id: em.id,
              emoji: em.emoji,
              label: em.label,
              fromSeat: em.seat,
              toSeat: em.targetSeat,
              senderName: em.playerName,
              targetName: em.targetPlayerName,
              targetPlayerId: em.targetPlayerId,
            };
            setFlyingThrows((prev) => [...prev.slice(-6), throwItem]);
            setTimeout(() => {
              setSeatEmotes((prev) => ({
                ...prev,
                [em.targetPlayerId]: {
                  id: em.id,
                  emoji: em.emoji,
                  label: `${em.playerName} → ${em.emoji}`,
                  isImpact: true,
                },
              }));
            }, 560);
            setTimeout(() => {
              setFlyingThrows((prev) => prev.filter((t) => t.id !== em.id));
            }, 720);
            setTimeout(() => {
              setSeatEmotes((prev) => {
                if (prev[em.targetPlayerId]?.id !== em.id) return prev;
                const next = { ...prev };
                delete next[em.targetPlayerId];
                return next;
              });
            }, 3100);
          } else {
            setSeatEmotes((prev) => ({ ...prev, [em.playerId]: em }));
            setTimeout(() => {
              setSeatEmotes((prev) => {
                if (prev[em.playerId]?.id !== em.id) return prev;
                const next = { ...prev };
                delete next[em.playerId];
                return next;
              });
            }, 3200);
          }
        } else if (msg.type === 'error') {
          setErrorMsg(msg.message || 'Table error');
        }
      } catch {}
    };

    ws.onclose = () => {
      if (cancelled) return;
      setWsStatus('closed');
    };

    ws.onerror = () => {
      if (cancelled) return;
      setErrorMsg('Connection error. Make sure the server is running.');
    };

    return () => {
      cancelled = true;
      ws.close();
      wsRef.current = null;
    };
  }, [activeCode, playerId]);

  // Sync default raise input & reset discard selection when turn/hand updates
  const legal = room?.hand?.legalActions || null;
  useEffect(() => {
    if (legal?.minRaiseTo != null) {
      setRaiseInput(String(legal.minRaiseTo));
    } else {
      setRaiseInput('');
      setShowKeypad(false);
    }
  }, [room?.hand?.handNumber, room?.hand?.street, room?.hand?.actingSeat, legal?.minRaiseTo]);

  useEffect(() => {
    setDiscardPickIdx(null);
  }, [room?.hand?.handNumber, room?.hand?.needDiscard]);

  // Pre-action lifecycle: clear on hand/street change or raise beyond locked Call amount; auto-fire once when turn arrives
  useEffect(() => {
    const h = room?.hand;
    if (!h || h.street === 'showdown' || h.runoutActive) {
      if (preAction) setPreAction(null);
      preActionFiredRef.current = '';
      return;
    }
    if (!preAction) return;

    const viewerSeat = room?.viewerMember?.seat;
    const myHp = h.players?.find((p) => p.seat === viewerSeat);
    if (!myHp || myHp.folded || myHp.allIn) {
      setPreAction(null);
      return;
    }
    if (preAction.handNumber !== h.handNumber || preAction.street !== h.street) {
      setPreAction(null);
      return;
    }

    const curToCall = Math.round(Math.max(0, (h.currentBet || 0) - (myHp.currentBet || 0)) * 100) / 100;

    // Validate legality while waiting for turn
    if (preAction.kind === 'check_fold') {
      if (h.street !== 'preflop' || viewerSeat !== h.bbSeat) {
        setPreAction(null);
        return;
      }
    } else if (preAction.kind === 'check') {
      if (h.street === 'preflop' || curToCall > 0) {
        setPreAction(null);
        return;
      }
    } else if (preAction.kind === 'call') {
      if (curToCall <= 0 || Math.abs(curToCall - Number(preAction.amount || 0)) > 0.005) {
        // Clear automatically if someone raised (or bet resolved)
        setPreAction(null);
        return;
      }
    }

    const actLegal = h.legalActions;
    if (!actLegal) return;

    const fireKey = `${h.handNumber}_${h.street}_${h.actingSeat}_${preAction.kind}_${h.currentBet}`;
    if (preActionFiredRef.current === fireKey) return;
    preActionFiredRef.current = fireKey;

    if (preAction.kind === 'check_fold') {
      if (actLegal.canCheck) {
        sendCommand({ type: 'player_action', action: 'check' });
      } else if (actLegal.canFold) {
        sendCommand({ type: 'player_action', action: 'fold' });
      }
    } else if (preAction.kind === 'check' && actLegal.canCheck) {
      sendCommand({ type: 'player_action', action: 'check' });
    } else if (
      preAction.kind === 'call' &&
      actLegal.canCall &&
      Math.abs((actLegal.callAmount || 0) - Number(preAction.amount || 0)) <= 0.005
    ) {
      sendCommand({ type: 'player_action', action: 'call' });
    }
    setPreAction(null);
  }, [room?.hand, room?.viewerMember?.seat, preAction]);

  // Play synthesized sound cues on hand lifecycle & turn changes
  useEffect(() => {
    const h = room?.hand;
    if (!h) return;
    const prev = prevAudioSnapRef.current;
    const isMyTurn = Boolean(h.legalActions);
    const boardLen = (h.board || []).length;
    const lastActTs = h.lastAction?.ts || 0;

    if (h.handNumber !== prev.handNum) {
      if (h.isBombPot) playBombPotSound();
      else playDealSound();
    } else {
      if (lastActTs && lastActTs !== prev.lastActTs) {
        const t = h.lastAction?.type;
        if (t === 'fold') playFoldSound();
        else if (t === 'check') playCheckSound();
        else if (t === 'all_in' || t === 'allin') playAllInSound();
        else playChipSound();
      }
      if (boardLen > prev.boardLen) {
        playDealSound();
      }
      if (h.street === 'showdown' && prev.street !== 'showdown') {
        playWinSound();
      }
    }

    if (isMyTurn && !prev.isMyTurn) {
      playTurnAlert();
    }

    prevAudioSnapRef.current = {
      handNum: h.handNumber,
      street: h.street,
      boardLen,
      lastActTs,
      isMyTurn,
    };
  }, [room?.hand]);

  // Countdown urgency ticks in the final 5 seconds of your turn or an active floor clock
  useEffect(() => {
    const h = room?.hand;
    const cfgNow = room?.config;
    if (!h || h.street === 'showdown' || !h.turnDeadline || !(cfgNow?.turnTimerEnabled || h.floorClockActive)) {
      lastTickSecRef.current = null;
      return;
    }
    const sec = Math.max(0, Math.ceil((h.turnDeadline - nowMs) / 1000));
    const shouldTick = Boolean(h.legalActions) || Boolean(h.floorClockActive);
    if (shouldTick && sec >= 1 && sec <= 5 && lastTickSecRef.current !== sec) {
      lastTickSecRef.current = sec;
      playTimerTickSound(sec <= 3);
    } else if (sec > 5 || sec === 0) {
      lastTickSecRef.current = sec;
    }
  }, [nowMs, room?.hand?.turnDeadline, room?.hand?.street, room?.hand?.legalActions, room?.hand?.floorClockActive, room?.config?.turnTimerEnabled]);

  // Tournament level-up chime
  useEffect(() => {
    const idx = room?.tournamentState?.levelIndex;
    if (idx == null) {
      prevLevelRef.current = null;
      return;
    }
    if (prevLevelRef.current != null && idx > prevLevelRef.current) {
      playLevelUpSound();
    }
    prevLevelRef.current = idx;
  }, [room?.tournamentState?.levelIndex]);

  // Multiplayer keyboard shortcuts:
  // F = Fold, C = Check/Call, M = Min bet/raise, S = Straddle, R = Raise (chips box),
  // +/- = +1 BB / -1 BB in chips box, P = Pot (PL games only), Shift+A = All-in (disabled when pot < all-in)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (!room?.hand || e.ctrlKey || e.metaKey || e.altKey) return;
      if (
        sitModalSeat !== null ||
        rebuyModalOpen ||
        bombPotModalOpen ||
        sideGamesModalOpen ||
        replayerState !== null ||
        leaksModalOpen
      ) {
        return;
      }

      const activeEl = document.activeElement;
      const tag = activeEl?.tagName;
      const inChipsBox = activeEl === raiseInputRef.current;
      const inOtherInput =
        !inChipsBox &&
        (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || activeEl?.isContentEditable);

      if (inOtherInput) {
        if (e.key === 'Escape') activeEl.blur();
        return;
      }

      const handNow = room.hand;
      const cfgNow = room.config;
      const curLegal = handNow?.legalActions || null;
      const lower = e.key.toLowerCase();

      if (inChipsBox) {
        if (e.key === 'Escape') {
          activeEl.blur();
          return;
        }
        if (e.key === 'Enter' && curLegal?.canRaise) {
          e.preventDefault();
          const parsed = Number(raiseInput);
          const amt = Number.isFinite(parsed) && parsed > 0
            ? Math.min(curLegal.maxRaiseTo, Math.max(curLegal.minRaiseTo, Math.round(parsed * 100) / 100))
            : curLegal.minRaiseTo;
          sendCommand({ type: 'player_action', action: curLegal.isBet ? 'bet' : 'raise', amount: amt });
          return;
        }
        if ((e.key === '+' || e.key === '=' || e.key === '-' || e.key === '_') && curLegal?.canRaise) {
          e.preventDefault();
          const bbStep = Number(cfgNow?.bigBlind) || 1;
          const parsed = Number(raiseInput);
          const base = Number.isFinite(parsed) && raiseInput !== '' ? parsed : curLegal.minRaiseTo;
          const nextVal = e.key === '-' || e.key === '_' ? base - bbStep : base + bbStep;
          const clamped = Math.round(Math.min(curLegal.maxRaiseTo, Math.max(curLegal.minRaiseTo, nextVal)) * 100) / 100;
          setRaiseInput(String(clamped));
          return;
        }
        const isShortcutKey =
          (e.shiftKey && lower === 'a') ||
          ['f', 'c', 'm', 's', 'r', 'p'].includes(lower);
        if (!isShortcutKey) return;
        activeEl.blur();
      }

      if (e.shiftKey && lower === 'a') {
        if (curLegal?.canRaise && curLegal?.canAllIn) {
          e.preventDefault();
          sendCommand({
            type: 'player_action',
            action: curLegal.isBet ? 'bet' : 'raise',
            amount: curLegal.maxStackTotal ?? curLegal.maxRaiseTo,
          });
        }
        return;
      }

      if (lower === 's') {
        if (handNow?.mississippiWindowEndsAt != null && handNow?.canRequestMississippiStraddle) {
          e.preventDefault();
          sendCommand({ type: 'request_mississippi_straddle' });
        } else if (curLegal?.canStraddle) {
          e.preventDefault();
          sendCommand({ type: 'player_action', action: 'straddle' });
        }
        return;
      }

      if (!curLegal) return;

      if (lower === 'f' && curLegal.canFold) {
        e.preventDefault();
        sendCommand({ type: 'player_action', action: 'fold' });
      } else if (lower === 'c') {
        if (curLegal.canCheck) {
          e.preventDefault();
          sendCommand({ type: 'player_action', action: 'check' });
        } else if (curLegal.canCall) {
          e.preventDefault();
          sendCommand({ type: 'player_action', action: 'call' });
        }
      } else if (lower === 'm' && curLegal.canRaise) {
        e.preventDefault();
        sendCommand({
          type: 'player_action',
          action: curLegal.isBet ? 'bet' : 'raise',
          amount: curLegal.minRaiseTo,
        });
      } else if (lower === 'r' && curLegal.canRaise) {
        e.preventDefault();
        const parsed = Number(raiseInput);
        const target =
          Number.isFinite(parsed) && raiseInput !== '' && parsed > 0
            ? Math.min(curLegal.maxRaiseTo, Math.max(curLegal.minRaiseTo, Math.round(parsed * 100) / 100))
            : curLegal.minRaiseTo;
        sendCommand({
          type: 'player_action',
          action: curLegal.isBet ? 'bet' : 'raise',
          amount: target,
        });
      } else if (lower === 'p' && curLegal.canRaise && handNow.gameType === 'pl') {
        e.preventDefault();
        sendCommand({
          type: 'player_action',
          action: curLegal.isBet ? 'bet' : 'raise',
          amount: curLegal.potRaiseTo ?? curLegal.maxRaiseTo,
        });
      } else if ((e.key === '+' || e.key === '=' || e.key === '-' || e.key === '_') && curLegal.canRaise) {
        e.preventDefault();
        const bbStep = Number(cfgNow?.bigBlind) || 1;
        const parsed = Number(raiseInput);
        const base = Number.isFinite(parsed) && raiseInput !== '' ? parsed : curLegal.minRaiseTo;
        const nextVal = e.key === '-' || e.key === '_' ? base - bbStep : base + bbStep;
        const clamped = Math.round(Math.min(curLegal.maxRaiseTo, Math.max(curLegal.minRaiseTo, nextVal)) * 100) / 100;
        setRaiseInput(String(clamped));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    room,
    raiseInput,
    sitModalSeat,
    rebuyModalOpen,
    bombPotModalOpen,
    sideGamesModalOpen,
    replayerState,
    leaksModalOpen,
  ]);

  const handleCreateRoom = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    const isTourney = createConfig.mode === 'tournament';
    const sbNum = Math.max(0.01, Number(createConfig.smallBlind) || 1);
    const bbNum = Math.max(sbNum, Number(createConfig.bigBlind) || sbNum * 2);
    const minBuyNum = Math.max(bbNum * 10, Number(createConfig.minBuyIn) || bbNum * 50);
    const maxBuyNum = Math.max(minBuyNum, Number(createConfig.maxBuyIn) || bbNum * 250);
    const startStackNum = Math.max(100, Number(createConfig.startingStack) || (createConfig.baseChip || 25) * 400);

    const payloadConfig = {
      ...createConfig,
      smallBlind: sbNum,
      bigBlind: bbNum,
      ante: createConfig.anteType === 'traditional' ? Math.max(0, Number(createConfig.ante) || 0) : 0,
      minBuyIn: isTourney ? startStackNum : minBuyNum,
      maxBuyIn: isTourney ? startStackNum : maxBuyNum,
      startingStack: startStackNum,
      turnTimerEnabled: isTourney ? Boolean(createConfig.turnTimerEnabled) : false,
      turnClockMode: createConfig.turnClockMode === 'split' ? 'split' : 'fixed',
      turnSeconds: Math.max(10, Math.min(180, Number(createConfig.turnSeconds) || 30)),
      preflopTurnSeconds: Math.max(10, Math.min(180, Number(createConfig.preflopTurnSeconds) || 20)),
      postflopTurnSeconds: Math.max(10, Math.min(180, Number(createConfig.postflopTurnSeconds) || 40)),
      timebankEnabled: isTourney ? Boolean(createConfig.timebankEnabled) : false,
      timebankSeconds: Math.max(0, Math.min(300, Number(createConfig.timebankSeconds) ?? 60)),
      allInRunoutMode: createConfig.allInRunoutMode === 'manual' ? 'manual' : 'timed',
      allInRunoutSeconds: Math.max(2, Math.min(15, Math.round(Number(createConfig.allInRunoutSeconds) || 4))),
      straddleType: isTourney ? 'none' : (createConfig.straddleType || 'none'),
      allowStraddle: isTourney ? false : (createConfig.straddleType !== 'none'),
      allowRestraddle: isTourney ? false : (createConfig.straddleType !== 'none' && Boolean(createConfig.allowRestraddle)),
      allowRunItTwice: isTourney ? false : Boolean(createConfig.allowRunItTwice),
      currency: String(createConfig.currency || '$').trim() || '$',
      levelUnit: createConfig.levelUnit || 'minutes',
      levelMinutes: Math.max(1, Number(createConfig.levelMinutes) || 15),
      levelHands: Math.max(1, Number(createConfig.levelHands) || 10),
      levelOrbits: Math.max(1, Number(createConfig.levelOrbits) || 2),
      tournamentType: createConfig.tournamentType || 'freezeout',
      buyInAmount: Math.max(0, Number(createConfig.buyInAmount) || 0),
      reentryCost: Math.max(0, Number(createConfig.reentryCost) || 0),
      reentryChips: Math.max(1, Number(createConfig.reentryChips) || startStackNum),
      maxReentries: Math.max(0, Number(createConfig.maxReentries) || 0),
      rebuyCost: Math.max(0, Number(createConfig.rebuyCost) || 0),
      rebuyChips: Math.max(1, Number(createConfig.rebuyChips) || startStackNum),
      bountyAmount: Math.max(0, Number(createConfig.bountyAmount) || 0),
      lateRegEnabled: isTourney ? Boolean(createConfig.lateRegEnabled) : false,
      lateRegLevel: Math.max(1, Number(createConfig.lateRegLevel) || 4),
      bombPotEnabled: isTourney ? false : Boolean(createConfig.bombPotEnabled),
      bombPotTiming: createConfig.bombPotTiming === 'interval' ? 'interval' : 'manual',
      bombPotVariant: createConfig.bombPotVariant || 'plo6',
      bombPotIntervalUnit: createConfig.bombPotIntervalUnit || 'hands',
      bombPotIntervalValue: Math.max(
        1,
        Math.round(
          Number(createConfig.bombPotIntervalValue) ||
            (createConfig.bombPotIntervalUnit === 'orbits'
              ? 1
              : createConfig.bombPotIntervalUnit === 'minutes'
              ? 15
              : Number(createConfig.maxSeats) || 9)
        )
      ),
      bombPotEveryN: Math.max(
        1,
        Math.round(
          Number(createConfig.bombPotIntervalValue) ||
            (createConfig.bombPotIntervalUnit === 'orbits'
              ? 1
              : createConfig.bombPotIntervalUnit === 'minutes'
              ? 15
              : Number(createConfig.maxSeats) || 9)
        )
      ),
      bombPotAnte: Math.max(0.01, Number(createConfig.bombPotAnte) || bbNum * 5),
      bombPotDoubleBoard: isTourney ? false : Boolean(createConfig.bombPotDoubleBoard),
    };

    try {
      const res = await fetch('/api/club/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hostId: playerId,
          hostName: playerName.trim() || 'Host',
          config: payloadConfig,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.code) {
        setErrorMsg(data.error || 'Could not create room');
        return;
      }
      setSearchParams({ code: data.code });
      setActiveCode(data.code);
      setBuyInAmount(isTourney ? startStackNum : Math.min(maxBuyNum, Math.max(minBuyNum, bbNum * 100)));
    } catch {
      setErrorMsg('Could not reach table server.');
    }
  };

  const handleJoinRoom = async (e) => {
    e.preventDefault();
    const clean = joinCode.trim().toUpperCase();
    if (!clean) {
      setErrorMsg('Enter a room code.');
      return;
    }
    setErrorMsg('');
    try {
      const res = await fetch(`/api/club/rooms/${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Room not found');
        return;
      }
      setSearchParams({ code: clean });
      setActiveCode(clean);
    } catch {
      setErrorMsg('Could not look up room.');
    }
  };

  const handleLeaveRoom = () => {
    setSearchParams({});
    setActiveCode('');
    setRoom(null);
    setErrorMsg('');
  };

  const copyInviteLink = () => {
    if (!room) return;
    const url = `${window.location.origin}/club?code=${encodeURIComponent(room.code)}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  // ------------------- LOBBY VIEW -------------------
  if (!activeCode || !room) {
    return (
      <div className="min-h-screen bg-[#121417] text-slate-100">
        <div className="max-w-3xl mx-auto px-4 py-6 sm:py-10">
          <div className="flex items-center justify-between gap-3 mb-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="p-2 rounded-xl bg-[#1a1d22] hover:bg-[#252a32] border border-[#2a2f37] text-slate-200 cursor-pointer"
                title="Back to Home"
              >
                <ArrowLeft size={18} />
              </button>
              <div>
                <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
                  <Users size={22} className="text-emerald-400" />
                  Private Club Tables
                </h1>
                <p className="text-xs sm:text-sm text-slate-400">
                  Real-time multiplayer poker rooms with private hole cards, buy-in approvals, straddles, run-it-twice, and cashout settlement.
                </p>
              </div>
            </div>
            <ThemeToggleButton showLabel />
          </div>

          {errorMsg && (
            <div className="mb-4 rounded-xl border border-rose-700/60 bg-rose-950/40 px-4 py-3 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          {wsStatus === 'connecting' && activeCode && (
            <div className="mb-4 rounded-xl border border-[#2a2f37] bg-[#1a1d22] px-4 py-6 text-center text-sm text-slate-300">
              Connecting to room <span className="font-mono font-bold text-white">{activeCode}</span>…
            </div>
          )}

          {/* Player display name */}
          <div className="rounded-2xl border border-[#2a2f37] bg-[#1a1d22] p-4 mb-5">
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Your Table Name
            </label>
            <input
              type="text"
              maxLength={28}
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              placeholder="Enter display name"
              className="w-full rounded-xl bg-[#121417] border border-[#2a2f37] px-3.5 py-2.5 text-sm font-semibold text-white focus:outline-none focus:border-emerald-500"
            />
          </div>

          {/* Join vs Create Tabs */}
          <div className="rounded-2xl border border-[#2a2f37] bg-[#1a1d22] p-5 shadow-xl">
            <div className="inline-flex flex-wrap rounded-xl bg-[#121417] p-1 border border-[#2a2f37] gap-1 mb-5">
              <button
                type="button"
                onClick={() => setLobbyTab('join')}
                className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold cursor-pointer transition-colors ${
                  lobbyTab === 'join' ? 'bg-[#2a2f37] text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Join by Code
              </button>
              <button
                type="button"
                onClick={() => setLobbyTab('create')}
                className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold cursor-pointer transition-colors ${
                  lobbyTab === 'create' ? 'bg-[#2a2f37] text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Create Club Table
              </button>
              <button
                type="button"
                onClick={() => setLobbyTab('leagues')}
                className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
                  lobbyTab === 'leagues' ? 'bg-amber-600 text-white' : 'text-amber-300 hover:text-white'
                }`}
              >
                <Trophy size={14} /> Leagues &amp; Elo
              </button>
              <button
                type="button"
                onClick={() => setLobbyTab('mtt')}
                className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
                  lobbyTab === 'mtt' ? 'bg-sky-600 text-white' : 'text-sky-300 hover:text-white'
                }`}
              >
                <Layers size={14} /> MTT
              </button>
            </div>

            {lobbyTab === 'mtt' ? (
              <ClubMttPanel
                playerId={playerId}
                playerName={playerName}
                onOpenTable={(code) => {
                  setActiveCode(code);
                  setSearchParams({ code });
                }}
              />
            ) : lobbyTab === 'leagues' ? (
              <ClubLeaguesPanel
                playerId={playerId}
                playerName={playerName}
                availableRooms={availableRooms}
              />
            ) : lobbyTab === 'join' ? (
              <div className="space-y-5">
                <form onSubmit={handleJoinRoom} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">
                      6-Character Table Code
                    </label>
                    <input
                      type="text"
                      maxLength={8}
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder="e.g. PKR482"
                      className="w-full rounded-xl bg-[#121417] border border-[#2a2f37] px-4 py-3 text-lg font-mono font-bold tracking-widest uppercase text-white placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm cursor-pointer transition-colors"
                  >
                    Enter Club Table
                  </button>
                </form>

                {/* Active / Persisted Rooms List */}
                <div className="pt-4 border-t border-[#2a2f37] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-300">
                      Active &amp; Persisted Tables ({availableRooms.length})
                    </span>
                    <button
                      type="button"
                      onClick={loadLobbyRooms}
                      className="text-xs text-slate-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw size={12} className={loadingRooms ? 'animate-spin' : ''} /> Refresh
                    </button>
                  </div>
                  {availableRooms.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No active club tables found right now. Create one to invite friends.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto">
                      {availableRooms.map((r) => (
                        <button
                          key={r.code}
                          type="button"
                          onClick={() => {
                            setSearchParams({ code: r.code });
                            setActiveCode(r.code);
                          }}
                          className="w-full text-left rounded-xl bg-[#121417] hover:bg-[#191e26] border border-[#2a2f37] hover:border-emerald-500/60 px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-xs font-bold text-white">
                              <span className="truncate">{r.name}</span>
                              <span className="font-mono text-emerald-300">{r.code}</span>
                              {r.bombPotEnabled && (
                                <span className="text-[10px] font-semibold text-amber-300">
                                  · {r.bombPotDoubleBoard ? '2× Bomb' : 'Bomb Pot'}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                              {VARIANT_LABELS[r.variant] || r.variant} ·{' '}
                              {r.mode === 'tournament'
                                ? `Tournament · ${r.smallBlind}/${r.bigBlind}`
                                : `Cash · ${r.currency || '$'}${r.smallBlind}/${r.currency || '$'}${r.bigBlind}`}{' '}
                              · {r.seatedCount}/{r.maxSeats} seated · {r.handCounter} hands
                            </div>
                          </div>
                          <span className="px-2.5 py-1 rounded-lg bg-emerald-600/20 border border-emerald-500/40 text-emerald-200 text-xs font-semibold shrink-0">
                            Rejoin
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreateRoom} className="space-y-4">
                {/* Cash vs Tournament Mode Switch */}
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#121417] border border-[#2a2f37]">
                  <button
                    type="button"
                    onClick={() => handleModeSwitch('cash')}
                    className={`py-2.5 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                      createConfig.mode === 'cash'
                        ? 'bg-emerald-600 text-white shadow'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Coins size={15} /> Cash Game
                  </button>
                  <button
                    type="button"
                    onClick={() => handleModeSwitch('tournament')}
                    className={`py-2.5 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                      createConfig.mode === 'tournament'
                        ? 'bg-amber-600 text-white shadow'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Trophy size={15} /> Tournament
                  </button>
                </div>

                {/* Common Header Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="block sm:col-span-1">
                    <span className="block text-xs text-slate-400 mb-1">Table Name</span>
                    <input
                      type="text"
                      value={createConfig.name}
                      onChange={(e) => setCreateConfig((c) => ({ ...c, name: e.target.value }))}
                      className="w-full rounded-xl bg-[#121417] border border-[#2a2f37] px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                    />
                  </label>
                  <label className="block">
                    <span className="block text-xs text-slate-400 mb-1">Game Variant</span>
                    <select
                      value={createConfig.variant}
                      onChange={(e) => setCreateConfig((c) => ({ ...c, variant: e.target.value }))}
                      className="w-full rounded-xl bg-[#121417] border border-[#2a2f37] px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                    >
                      <option value="nlh">No-Limit Hold&apos;em</option>
                      <option value="plo4">PLO4 (Pot-Limit)</option>
                      <option value="plo5">PLO5 (Pot-Limit)</option>
                      <option value="plo6">PLO6 (Pot-Limit)</option>
                      <option value="plo8">PLO8 Hi/Lo (Pot-Limit)</option>
                      <option value="pineapple">Pineapple</option>
                      <option value="crazy_pineapple">Crazy Pineapple</option>
                      <option value="short_deck">Short Deck (6+)</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="block text-xs text-slate-400 mb-1">Max Seats</span>
                    <select
                      value={createConfig.maxSeats}
                      onChange={(e) => {
                        const nextSeats = Number(e.target.value);
                        setCreateConfig((c) => ({
                          ...c,
                          maxSeats: nextSeats,
                          ...(c.bombPotIntervalUnit === 'hands' &&
                          Number(c.bombPotIntervalValue) === Number(c.maxSeats)
                            ? { bombPotIntervalValue: String(nextSeats), bombPotEveryN: nextSeats }
                            : {}),
                        }));
                      }}
                      className="w-full rounded-xl bg-[#121417] border border-[#2a2f37] px-3 py-2 text-sm font-mono text-white"
                    >
                      {[2, 4, 6, 8, 9].map((n) => (
                        <option key={n} value={n}>{n}-max</option>
                      ))}
                    </select>
                  </label>
                </div>

                {/* CASH MODE SETUP */}
                {createConfig.mode === 'cash' ? (
                  <>
                    {/* Custom Currency */}
                    <div className="rounded-xl bg-[#121417] border border-[#2a2f37] p-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-300">Currency Symbol</span>
                        <div className="flex flex-wrap gap-1">
                          {['$', '€', '£', '¥', '₱', 'CA$'].map((sym) => (
                            <button
                              key={sym}
                              type="button"
                              onClick={() => setCreateConfig((c) => ({ ...c, currency: sym }))}
                              className={`px-2 py-1 rounded-md text-xs font-bold border cursor-pointer ${
                                createConfig.currency === sym
                                  ? 'bg-emerald-600/30 border-emerald-500 text-emerald-200'
                                  : 'bg-[#1a1d22] border-[#2a2f37] text-slate-400 hover:text-white'
                              }`}
                            >
                              {sym}
                            </button>
                          ))}
                        </div>
                      </div>
                      <input
                        type="text"
                        maxLength={6}
                        value={createConfig.currency}
                        onChange={(e) => setCreateConfig((c) => ({ ...c, currency: e.target.value }))}
                        placeholder="$"
                        className="w-28 rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-3 py-1.5 text-sm font-mono text-white focus:outline-none focus:border-emerald-500"
                      />
                    </div>

                    {/* Blinds & Ante */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <label className="block">
                        <span className="block text-xs text-slate-400 mb-1">Small Blind</span>
                        <input
                          type="number"
                          step="any"
                          min="0.01"
                          value={createConfig.smallBlind}
                          onChange={(e) => setCreateConfig((c) => ({ ...c, smallBlind: e.target.value }))}
                          className="w-full rounded-xl bg-[#121417] border border-[#2a2f37] px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-emerald-500"
                        />
                      </label>
                      <label className="block">
                        <span className="block text-xs text-slate-400 mb-1">Big Blind</span>
                        <input
                          type="number"
                          step="any"
                          min="0.01"
                          value={createConfig.bigBlind}
                          onChange={(e) => {
                            const nextBb = e.target.value;
                            const bbVal = Number(nextBb);
                            setCreateConfig((c) => {
                              if (buyInAutoSync && Number.isFinite(bbVal) && bbVal > 0) {
                                return {
                                  ...c,
                                  bigBlind: nextBb,
                                  minBuyIn: String(Math.round(bbVal * 50 * 100) / 100),
                                  maxBuyIn: String(Math.round(bbVal * 250 * 100) / 100),
                                  bombPotAnte: String(Math.round(bbVal * 5 * 100) / 100),
                                };
                              }
                              return { ...c, bigBlind: nextBb };
                            });
                          }}
                          className="w-full rounded-xl bg-[#121417] border border-[#2a2f37] px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-emerald-500"
                        />
                      </label>
                      <label className="block sm:col-span-2">
                        <span className="block text-xs text-slate-400 mb-1">Ante Structure</span>
                        <select
                          value={createConfig.anteType}
                          onChange={(e) => setCreateConfig((c) => ({ ...c, anteType: e.target.value }))}
                          className="w-full rounded-xl bg-[#121417] border border-[#2a2f37] px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                        >
                          <option value="none">No Ante</option>
                          <option value="traditional">Traditional Ante (All Players)</option>
                          <option value="bba">Big Blind Ante (1 BB)</option>
                        </select>
                      </label>
                    </div>

                    {createConfig.anteType === 'traditional' && (
                      <div className="max-w-[200px]">
                        <label className="block">
                          <span className="block text-xs text-slate-400 mb-1">Traditional Ante (per player)</span>
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={createConfig.ante}
                            onChange={(e) => setCreateConfig((c) => ({ ...c, ante: e.target.value }))}
                            className="w-full rounded-xl bg-[#121417] border border-[#2a2f37] px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-emerald-500"
                          />
                        </label>
                      </div>
                    )}

                    {createConfig.anteType === 'bba' && (
                      <p className="text-[11px] text-emerald-300/80">
                        Big blind ante is always 1 BB ({createConfig.currency || '$'}{createConfig.bigBlind || 2}) posted by the Big Blind.
                      </p>
                    )}

                    {/* Cash Buy-In Range (defaults 50 BB – 250 BB) */}
                    <div className="grid grid-cols-2 gap-3">
                      <label className="block">
                        <span className="block text-xs text-slate-400 mb-1">Min Buy-In</span>
                        <input
                          type="number"
                          step="any"
                          min="0.01"
                          value={createConfig.minBuyIn}
                          onChange={(e) => {
                            setBuyInAutoSync(false);
                            setCreateConfig((c) => ({ ...c, minBuyIn: e.target.value }));
                          }}
                          className="w-full rounded-xl bg-[#121417] border border-[#2a2f37] px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-emerald-500"
                        />
                      </label>
                      <label className="block">
                        <span className="block text-xs text-slate-400 mb-1">Max Buy-In</span>
                        <input
                          type="number"
                          step="any"
                          min="0.01"
                          value={createConfig.maxBuyIn}
                          onChange={(e) => {
                            setBuyInAutoSync(false);
                            setCreateConfig((c) => ({ ...c, maxBuyIn: e.target.value }));
                          }}
                          className="w-full rounded-xl bg-[#121417] border border-[#2a2f37] px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-emerald-500"
                        />
                      </label>
                    </div>

                    {/* Cash Straddle Setup (matching Action Tracking) */}
                    <div className="rounded-xl bg-[#121417] border border-[#2a2f37] p-3.5 space-y-2.5">
                      <span className="block text-xs font-semibold text-slate-300">Straddles</span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[
                          { id: 'none', label: 'No straddle' },
                          { id: 'utg', label: 'Straddle (UTG)' },
                          { id: 'mississippi', label: 'Mississippi' },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              setCreateConfig((c) => ({
                                ...c,
                                straddleType: opt.id,
                                allowStraddle: opt.id !== 'none',
                                ...(opt.id === 'none' ? { allowRestraddle: false } : {}),
                              }))
                            }
                            className={`py-2 px-2 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                              createConfig.straddleType === opt.id
                                ? 'bg-emerald-600/25 border-emerald-400 text-emerald-200'
                                : 'bg-[#1a1d22] border-[#2a2f37] text-slate-400 hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      {createConfig.straddleType === 'mississippi' && (
                        <p className="text-[11px] text-purple-300/90">
                          3-second preflop window lets any position opt in — awarded by priority (BTN → CO → HJ → … → BB → SB).
                        </p>
                      )}
                      <label
                        className={`flex items-center gap-2 text-xs text-slate-200 pt-1 ${
                          createConfig.straddleType === 'none' ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={createConfig.straddleType === 'none'}
                          checked={Boolean(createConfig.allowRestraddle)}
                          onChange={(e) => setCreateConfig((c) => ({ ...c, allowRestraddle: e.target.checked }))}
                          className="accent-emerald-500"
                        />
                        <span>Allow re-straddles</span>
                      </label>
                    </div>

                    {/* Cash Table Rules (NO clocks/timebanks) */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                      {[
                        { key: 'requireApproval', label: 'Host approval for buy-ins' },
                        { key: 'allowRunItTwice', label: 'Allow Run It 2× / 3×' },
                        { key: 'allowSpectators', label: 'Allow spectators / railbirds' },
                      ].map((item) => (
                        <label
                          key={item.key}
                          className="flex items-center gap-2.5 rounded-xl bg-[#121417] border border-[#2a2f37] px-3 py-2 text-xs text-slate-200 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(createConfig[item.key])}
                            onChange={(e) =>
                              setCreateConfig((c) => ({
                                ...c,
                                [item.key]: e.target.checked,
                              }))
                            }
                            className="accent-emerald-500"
                          />
                          <span>{item.label}</span>
                        </label>
                      ))}
                    </div>

                    {/* Cash Bomb Pot Setup (defaults to By Choice, PLO6 Double Board) */}
                    <div className="rounded-xl bg-[#121417] border border-[#2a2f37] p-3.5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="flex items-center gap-2 text-xs font-semibold text-amber-200">
                          <Bomb size={14} className="text-amber-400" />
                          <span>Bomb Pots</span>
                        </span>
                        <select
                          value={createConfig.bombPotEnabled && createConfig.bombPotTiming === 'interval' ? 'interval' : 'manual'}
                          onChange={(e) => {
                            const next = e.target.value;
                            setCreateConfig((c) => ({
                              ...c,
                              bombPotTiming: next,
                              bombPotEnabled: next === 'interval',
                              bombPotAnte:
                                !c.bombPotAnte || Number(c.bombPotAnte) <= 0
                                  ? String(Math.max(1, Number(c.bigBlind) || 2) * 5)
                                  : c.bombPotAnte,
                            }));
                          }}
                          className="rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-2.5 py-1.5 text-xs text-white"
                        >
                          <option value="manual">By Choice (Run anytime via table button)</option>
                          <option value="interval">Scheduled</option>
                        </select>
                      </div>

                      {createConfig.bombPotTiming === 'manual' ? (
                        <div className="flex flex-wrap items-center justify-between gap-3 pl-1 pt-2 border-t border-[#2a2f37]">
                          <p className="text-[11px] text-slate-400 flex-1 min-w-[200px]">
                            Use <strong>Run Bomb Pot</strong> at the table anytime — host picks the variant and Single/Double Board every time (defaults to <strong>PLO6 Double Board</strong>).
                          </p>
                          <label className="block w-36">
                            <span className="block text-[11px] text-slate-400 mb-1">Default Bomb Ante</span>
                            <input
                              type="number"
                              step="any"
                              min="0.01"
                              value={createConfig.bombPotAnte}
                              onChange={(e) => setCreateConfig((c) => ({ ...c, bombPotAnte: e.target.value }))}
                              className="w-full rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-2.5 py-1.5 text-xs font-mono text-white"
                            />
                          </label>
                        </div>
                      ) : (
                        <div className="space-y-3 pl-1 pt-2 border-t border-[#2a2f37]">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <label className="block">
                              <span className="block text-[11px] text-slate-400 mb-1">Scheduled Variant</span>
                              <select
                                value={createConfig.bombPotVariant}
                                onChange={(e) => setCreateConfig((c) => ({ ...c, bombPotVariant: e.target.value }))}
                                className="w-full rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-2.5 py-1.5 text-xs text-white"
                              >
                                {BOMB_POT_VARIANTS.map((bv) => (
                                  <option key={bv.value} value={bv.value}>{bv.label}</option>
                                ))}
                              </select>
                            </label>
                            <div className="block">
                              <span className="block text-[11px] text-slate-400 mb-1">Frequency</span>
                              <div className="flex items-center gap-2">
                                <input
                                  type="number"
                                  min="1"
                                  max="240"
                                  step="1"
                                  value={createConfig.bombPotIntervalValue}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setCreateConfig((c) => ({
                                      ...c,
                                      bombPotIntervalValue: val,
                                      bombPotEveryN: Math.max(1, Math.round(Number(val) || 1)),
                                    }));
                                  }}
                                  className="w-20 rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-2.5 py-1.5 text-xs font-mono text-white"
                                />
                                <select
                                  value={createConfig.bombPotIntervalUnit || 'hands'}
                                  onChange={(e) => {
                                    const nextUnit = e.target.value;
                                    setCreateConfig((c) => {
                                      const defVal =
                                        nextUnit === 'orbits'
                                          ? '1'
                                          : nextUnit === 'minutes'
                                          ? '15'
                                          : String(Number(c.maxSeats) || 9);
                                      return {
                                        ...c,
                                        bombPotIntervalUnit: nextUnit,
                                        bombPotIntervalValue: defVal,
                                        bombPotEveryN: Number(defVal),
                                      };
                                    });
                                  }}
                                  className="flex-1 rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-2.5 py-1.5 text-xs text-white"
                                >
                                  <option value="hands">Hands</option>
                                  <option value="orbits">Orbits</option>
                                  <option value="minutes">Minutes</option>
                                </select>
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <label className="block">
                              <span className="block text-[11px] text-slate-400 mb-1">Bomb Ante (each)</span>
                              <input
                                type="number"
                                step="any"
                                min="0.01"
                                value={createConfig.bombPotAnte}
                                onChange={(e) => setCreateConfig((c) => ({ ...c, bombPotAnte: e.target.value }))}
                                className="w-full rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-2.5 py-1.5 text-xs font-mono text-white"
                              />
                            </label>
                            <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer self-end pb-1.5">
                              <input
                                type="checkbox"
                                checked={Boolean(createConfig.bombPotDoubleBoard)}
                                onChange={(e) => setCreateConfig((c) => ({ ...c, bombPotDoubleBoard: e.target.checked }))}
                                className="accent-amber-500"
                              />
                              <span>Double Board</span>
                            </label>
                          </div>
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    {/* Tournament Format, Buy-In & Late Registration */}
                    <div className="rounded-xl border border-[#2a2f37] bg-[#121417] p-3.5 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <label className="block">
                          <span className="block text-xs text-slate-400 mb-1">Tournament Type</span>
                          <select
                            value={createConfig.tournamentType}
                            onChange={(e) => setCreateConfig((c) => ({ ...c, tournamentType: e.target.value }))}
                            className="w-full rounded-xl bg-[#1a1d22] border border-[#2a2f37] px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                          >
                            <option value="freezeout">Freezeout</option>
                            <option value="reentry">Re-entry</option>
                            <option value="rebuy">Re-buy</option>
                            <option value="bounty">Bounty (KO)</option>
                            <option value="mystery_bounty">Mystery Bounty</option>
                          </select>
                        </label>
                        <label className="block">
                          <span className="block text-xs text-slate-400 mb-1">Buy-in Cost</span>
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={createConfig.buyInAmount}
                            onChange={(e) => setCreateConfig((c) => ({ ...c, buyInAmount: e.target.value }))}
                            className="w-full rounded-xl bg-[#1a1d22] border border-[#2a2f37] px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-amber-500"
                          />
                        </label>
                        <label className="block">
                          <span className="block text-xs text-slate-400 mb-1">Starting Stack (Chips)</span>
                          <input
                            type="number"
                            step="any"
                            min="1"
                            value={createConfig.startingStack}
                            onChange={(e) => setCreateConfig((c) => ({ ...c, startingStack: e.target.value }))}
                            className="w-full rounded-xl bg-[#1a1d22] border border-[#2a2f37] px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-amber-500"
                          />
                        </label>
                      </div>

                      {createConfig.tournamentType === 'reentry' && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#2a2f37]">
                          <label className="block">
                            <span className="block text-[11px] text-slate-400 mb-1">Re-entry Cost</span>
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={createConfig.reentryCost}
                              onChange={(e) => setCreateConfig((c) => ({ ...c, reentryCost: e.target.value }))}
                              className="w-full rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-2.5 py-1.5 text-xs font-mono text-white"
                            />
                          </label>
                          <label className="block">
                            <span className="block text-[11px] text-slate-400 mb-1">Re-entry Chips Gained</span>
                            <input
                              type="number"
                              step="1"
                              min="1"
                              value={createConfig.reentryChips}
                              onChange={(e) => setCreateConfig((c) => ({ ...c, reentryChips: e.target.value }))}
                              className="w-full rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-2.5 py-1.5 text-xs font-mono text-white"
                            />
                          </label>
                          <label className="block">
                            <span className="block text-[11px] text-slate-400 mb-1">Max Re-entries (0 = unl.)</span>
                            <input
                              type="number"
                              step="1"
                              min="0"
                              max="50"
                              value={createConfig.maxReentries}
                              onChange={(e) => setCreateConfig((c) => ({ ...c, maxReentries: e.target.value }))}
                              className="w-full rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-2.5 py-1.5 text-xs font-mono text-white"
                            />
                          </label>
                        </div>
                      )}

                      {createConfig.tournamentType === 'rebuy' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#2a2f37]">
                          <label className="block">
                            <span className="block text-[11px] text-slate-400 mb-1">Re-buy Cost</span>
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={createConfig.rebuyCost}
                              onChange={(e) => setCreateConfig((c) => ({ ...c, rebuyCost: e.target.value }))}
                              className="w-full rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-2.5 py-1.5 text-xs font-mono text-white"
                            />
                          </label>
                          <label className="block">
                            <span className="block text-[11px] text-slate-400 mb-1">Re-buy Chips Gained</span>
                            <input
                              type="number"
                              step="1"
                              min="1"
                              value={createConfig.rebuyChips}
                              onChange={(e) => setCreateConfig((c) => ({ ...c, rebuyChips: e.target.value }))}
                              className="w-full rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-2.5 py-1.5 text-xs font-mono text-white"
                            />
                          </label>
                        </div>
                      )}

                      {(createConfig.tournamentType === 'bounty' || createConfig.tournamentType === 'mystery_bounty') && (
                        <div className="pt-2 border-t border-[#2a2f37] max-w-[240px]">
                          <label className="block">
                            <span className="block text-[11px] text-slate-400 mb-1">
                              {createConfig.tournamentType === 'mystery_bounty' ? 'Base Bounty Pool / KO' : 'Bounty Amount per KO'}
                            </span>
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={createConfig.bountyAmount}
                              onChange={(e) => setCreateConfig((c) => ({ ...c, bountyAmount: e.target.value }))}
                              className="w-full rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-2.5 py-1.5 text-xs font-mono text-white"
                            />
                          </label>
                        </div>
                      )}

                      {/* Ante & Late Registration */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#2a2f37]">
                        <label className="block">
                          <span className="block text-xs text-slate-400 mb-1">Ante Structure</span>
                          <select
                            value={createConfig.anteType}
                            onChange={(e) => {
                              const nextAnte = e.target.value;
                              setCreateConfig((c) => ({
                                ...c,
                                anteType: nextAnte,
                                blindSchedule: applyAnteTypeToSchedule(
                                  c.blindSchedule || [],
                                  c.baseChip || 25,
                                  c.structureType || 'balanced',
                                  nextAnte,
                                  1
                                ),
                              }));
                            }}
                            className="w-full rounded-xl bg-[#1a1d22] border border-[#2a2f37] px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                          >
                            <option value="bba">Big Blind Ante (1 BB)</option>
                            <option value="traditional">Traditional Ante (All Players)</option>
                            <option value="none">No Ante</option>
                          </select>
                        </label>

                        <div className="rounded-xl bg-[#1a1d22] border border-[#2a2f37] px-3 py-2 space-y-2">
                          <label className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-200 cursor-pointer">
                            <span>Late Registration</span>
                            <input
                              type="checkbox"
                              checked={Boolean(createConfig.lateRegEnabled)}
                              onChange={(e) => setCreateConfig((c) => ({ ...c, lateRegEnabled: e.target.checked }))}
                              className="accent-amber-500"
                            />
                          </label>
                          {createConfig.lateRegEnabled && (
                            <label className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                              <span>Last Level for Late Reg</span>
                              <input
                                type="number"
                                step="1"
                                min="1"
                                max="50"
                                value={createConfig.lateRegLevel}
                                onChange={(e) => setCreateConfig((c) => ({ ...c, lateRegLevel: e.target.value }))}
                                className="w-16 rounded-md bg-[#121417] border border-[#2a2f37] px-2 py-1 text-xs font-mono text-white text-center"
                              />
                            </label>
                          )}
                        </div>
                      </div>
                    </div>

                    {createConfig.anteType === 'bba' && (
                      <p className="text-[11px] text-amber-300/80">
                        Big blind ante is always 1 BB of the current tournament level.
                      </p>
                    )}

                    {/* Action Tracking-style Blind Structure Setup */}
                    <div className="rounded-xl border border-[#2a2f37] bg-[#121417] p-3.5 space-y-3.5">
                      <ChipDenominationPicker selected={chipDenoms} onChange={handleBaseDenomsChange} />

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2.5 border-t border-[#2a2f37]">
                        <div>
                          <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                            Blind Structure Pace
                          </label>
                          <div className="grid grid-cols-3 gap-1.5">
                            {[
                              { id: 'balanced', label: 'Balanced', sub: '16 lvls' },
                              { id: 'turbo', label: 'Turbo', sub: '12 lvls' },
                              { id: 'deep', label: 'Deep', sub: '20 lvls' },
                            ].map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => handleStructureTypeChange(opt.id)}
                                className={`py-2 px-2 rounded-lg text-xs font-bold border cursor-pointer flex flex-col items-center transition-colors ${
                                  createConfig.structureType === opt.id
                                    ? 'bg-emerald-600/25 border-emerald-400 text-emerald-200'
                                    : 'bg-[#1a1d22] border-[#2a2f37] text-slate-400 hover:text-white'
                                }`}
                              >
                                <span>{opt.label}</span>
                                <span className="text-[10px] font-normal opacity-75">{opt.sub}</span>
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <span className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">
                            Level Progression Unit
                          </span>
                          <div className="grid grid-cols-3 gap-1.5">
                            {[
                              { id: 'minutes', label: 'Minutes' },
                              { id: 'hands', label: 'Hands' },
                              { id: 'orbits', label: 'Orbits' },
                            ].map((u) => (
                              <button
                                key={u.id}
                                type="button"
                                onClick={() => setCreateConfig((c) => ({ ...c, levelUnit: u.id }))}
                                className={`py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                                  createConfig.levelUnit === u.id
                                    ? 'bg-amber-600/25 border-amber-400 text-amber-200'
                                    : 'bg-[#1a1d22] border-[#2a2f37] text-slate-400 hover:text-white'
                                }`}
                              >
                                {u.label}
                              </button>
                            ))}
                          </div>
                          {createConfig.levelUnit === 'minutes' ? (
                            <input
                              type="number"
                              step="any"
                              min="1"
                              max="180"
                              value={createConfig.levelMinutes}
                              onChange={(e) => setCreateConfig((c) => ({ ...c, levelMinutes: e.target.value }))}
                              className="w-full rounded-xl bg-[#1a1d22] border border-[#2a2f37] px-3 py-1.5 text-sm font-mono text-white"
                              placeholder="Minutes per level"
                            />
                          ) : createConfig.levelUnit === 'hands' ? (
                            <input
                              type="number"
                              step="1"
                              min="1"
                              max="200"
                              value={createConfig.levelHands}
                              onChange={(e) => setCreateConfig((c) => ({ ...c, levelHands: e.target.value }))}
                              className="w-full rounded-xl bg-[#1a1d22] border border-[#2a2f37] px-3 py-1.5 text-sm font-mono text-white"
                              placeholder="Hands per level"
                            />
                          ) : (
                            <input
                              type="number"
                              step="1"
                              min="1"
                              max="30"
                              value={createConfig.levelOrbits}
                              onChange={(e) => setCreateConfig((c) => ({ ...c, levelOrbits: e.target.value }))}
                              className="w-full rounded-xl bg-[#1a1d22] border border-[#2a2f37] px-3 py-1.5 text-sm font-mono text-white"
                              placeholder="Orbits per level"
                            />
                          )}
                        </div>
                      </div>

                      <BlindScheduleEditor
                        schedule={createConfig.blindSchedule}
                        onChange={(sched) => setCreateConfig((c) => ({ ...c, blindSchedule: sched }))}
                        anteType={createConfig.anteType}
                        chipDenominations={chipDenoms}
                        allowBreaks
                        shortDeck={createConfig.variant === 'short_deck'}
                      />
                    </div>

                    {/* Tournament Toggles: Turn Clock (Fixed or Split Preflop/Postflop) & Timebank */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div className="rounded-xl bg-[#121417] border border-[#2a2f37] p-3 space-y-2.5">
                        <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(createConfig.turnTimerEnabled)}
                            onChange={(e) => setCreateConfig((c) => ({ ...c, turnTimerEnabled: e.target.checked }))}
                            className="accent-amber-500"
                          />
                          <span>Enable Turn Clock</span>
                        </label>
                        {createConfig.turnTimerEnabled && (
                          <div className="pl-6 space-y-2">
                            <div className="grid grid-cols-2 gap-1.5">
                              <button
                                type="button"
                                onClick={() => setCreateConfig((c) => ({ ...c, turnClockMode: 'fixed' }))}
                                className={`py-1 px-2 rounded-md text-[11px] font-semibold border cursor-pointer ${
                                  createConfig.turnClockMode === 'fixed'
                                    ? 'bg-amber-600/25 border-amber-400 text-amber-200'
                                    : 'bg-[#1a1d22] border-[#2a2f37] text-slate-400'
                                }`}
                              >
                                Fixed Time
                              </button>
                              <button
                                type="button"
                                onClick={() => setCreateConfig((c) => ({ ...c, turnClockMode: 'split' }))}
                                className={`py-1 px-2 rounded-md text-[11px] font-semibold border cursor-pointer ${
                                  createConfig.turnClockMode === 'split'
                                    ? 'bg-amber-600/25 border-amber-400 text-amber-200'
                                    : 'bg-[#1a1d22] border-[#2a2f37] text-slate-400'
                                }`}
                              >
                                Pre / Post Split
                              </button>
                            </div>
                            {createConfig.turnClockMode === 'split' ? (
                              <div className="grid grid-cols-2 gap-2">
                                <label className="block">
                                  <span className="block text-[10px] text-slate-400 mb-0.5">Preflop (s)</span>
                                  <input
                                    type="number"
                                    min="10"
                                    max="180"
                                    value={createConfig.preflopTurnSeconds}
                                    onChange={(e) => setCreateConfig((c) => ({ ...c, preflopTurnSeconds: Number(e.target.value) }))}
                                    className="w-full rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-2.5 py-1 text-xs font-mono text-white"
                                  />
                                </label>
                                <label className="block">
                                  <span className="block text-[10px] text-slate-400 mb-0.5">Postflop (s)</span>
                                  <input
                                    type="number"
                                    min="10"
                                    max="180"
                                    value={createConfig.postflopTurnSeconds}
                                    onChange={(e) => setCreateConfig((c) => ({ ...c, postflopTurnSeconds: Number(e.target.value) }))}
                                    className="w-full rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-2.5 py-1 text-xs font-mono text-white"
                                  />
                                </label>
                              </div>
                            ) : (
                              <label className="block">
                                <span className="block text-[11px] text-slate-400 mb-1">Seconds per turn</span>
                                <input
                                  type="number"
                                  step="1"
                                  min="10"
                                  max="180"
                                  value={createConfig.turnSeconds}
                                  onChange={(e) => setCreateConfig((c) => ({ ...c, turnSeconds: Number(e.target.value) }))}
                                  className="w-28 rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-2.5 py-1.5 text-sm font-mono text-white"
                                />
                              </label>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="rounded-xl bg-[#121417] border border-[#2a2f37] p-3 space-y-2">
                        <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(createConfig.timebankEnabled)}
                            onChange={(e) => setCreateConfig((c) => ({ ...c, timebankEnabled: e.target.checked }))}
                            className="accent-amber-500"
                          />
                          <span>Enable Timebank</span>
                        </label>
                        {createConfig.timebankEnabled && (
                          <label className="block pl-6">
                            <span className="block text-[11px] text-slate-400 mb-1">Total timebank (seconds)</span>
                            <input
                              type="number"
                              step="1"
                              min="0"
                              max="300"
                              value={createConfig.timebankSeconds}
                              onChange={(e) => setCreateConfig((c) => ({ ...c, timebankSeconds: Number(e.target.value) }))}
                              className="w-28 rounded-lg bg-[#1a1d22] border border-[#2a2f37] px-2.5 py-1.5 text-sm font-mono text-white"
                            />
                          </label>
                        )}
                        {!createConfig.turnTimerEnabled && !createConfig.timebankEnabled && (
                          <p className="text-[11px] text-slate-400 pl-6">
                            With both clocks off, players can Call Clock (confirmed by Host as Floor).
                          </p>
                        )}
                      </div>

                      <label className="flex items-center gap-2.5 rounded-xl bg-[#121417] border border-[#2a2f37] px-3 py-2.5 text-xs text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(createConfig.requireApproval)}
                          onChange={(e) => setCreateConfig((c) => ({ ...c, requireApproval: e.target.checked }))}
                          className="accent-amber-500"
                        />
                        <span>Require host approval for seating &amp; re-entries</span>
                      </label>

                      <label className="flex items-center gap-2.5 rounded-xl bg-[#121417] border border-[#2a2f37] px-3 py-2.5 text-xs text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(createConfig.allowSpectators)}
                          onChange={(e) => setCreateConfig((c) => ({ ...c, allowSpectators: e.target.checked }))}
                          className="accent-amber-500"
                        />
                        <span>Allow spectators / railbirds</span>
                      </label>
                    </div>
                  </>
                )}

                {/* All-In Runout Pacing (Timed 2s-15s default 4s, or Manual host deal) */}
                <div className="rounded-xl bg-[#121417] border border-[#2a2f37] p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-200">All-In Street Reveal</span>
                    <div className="inline-flex rounded-lg bg-[#1a1d22] p-0.5 border border-[#2a2f37] gap-0.5">
                      <button
                        type="button"
                        onClick={() => setCreateConfig((c) => ({ ...c, allInRunoutMode: 'timed' }))}
                        className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                          createConfig.allInRunoutMode !== 'manual' ? 'bg-amber-500 text-black' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Timed
                      </button>
                      <button
                        type="button"
                        onClick={() => setCreateConfig((c) => ({ ...c, allInRunoutMode: 'manual' }))}
                        className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                          createConfig.allInRunoutMode === 'manual' ? 'bg-amber-500 text-black' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Manual
                      </button>
                    </div>
                  </div>
                  {createConfig.allInRunoutMode === 'manual' ? (
                    <p className="text-[11px] text-slate-400">
                      Host manually taps <strong>Deal Next Street</strong> for flop, turn, and river during all-ins.
                    </p>
                  ) : (
                    <>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-400">Delay per street</span>
                        <span className="font-mono font-bold text-amber-300 tabular-nums">
                          {Math.max(2, Math.min(15, Number(createConfig.allInRunoutSeconds) || 4))}s / street
                        </span>
                      </div>
                      <input
                        type="range"
                        min="2"
                        max="15"
                        step="1"
                        value={Math.max(2, Math.min(15, Number(createConfig.allInRunoutSeconds) || 4))}
                        onChange={(e) =>
                          setCreateConfig((c) => ({ ...c, allInRunoutSeconds: Number(e.target.value) }))
                        }
                        className="w-full accent-amber-500 cursor-pointer"
                      />
                      <div className="flex justify-between text-[10px] text-slate-500 font-mono tabular-nums">
                        <span>2s (fast)</span>
                        <span>4s (default)</span>
                        <span>15s (dramatic)</span>
                      </div>
                    </>
                  )}
                </div>

                <button
                  type="submit"
                  className={`w-full py-3 rounded-xl text-white font-bold text-sm cursor-pointer transition-colors ${
                    createConfig.mode === 'tournament'
                      ? 'bg-amber-600 hover:bg-amber-500'
                      : 'bg-emerald-600 hover:bg-emerald-500'
                  }`}
                >
                  {createConfig.mode === 'tournament' ? 'Open Tournament Table' : 'Open Cash Table'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ------------------- LIVE TABLE VIEW -------------------
  const cfg = room.config;
  const isTourney = cfg.mode === 'tournament';
  const cur = isTourney ? '' : (cfg.currency || '$');
  const tState = room.tournamentState || null;
  const hand = room.hand;
  const viewerMember = room.viewerMember;
  const seatedMembers = room.members.filter((m) => m.seat !== null);
  const readyMembers = seatedMembers.filter((m) => !m.isSeatedOut && m.stack > 0);
  const handActive = Boolean(hand && hand.street !== 'showdown');

  const canStartHand =
    (!hand || hand.street === 'showdown') &&
    readyMembers.length >= 2 &&
    !room.paused &&
    !tState?.onBreak &&
    (room.isHost || viewerMember?.seat !== null);

  const turnRemainingSec =
    (cfg.turnTimerEnabled || hand?.floorClockActive) && hand?.turnDeadline && hand?.street !== 'showdown'
      ? Math.max(0, Math.ceil((hand.turnDeadline - nowMs) / 1000))
      : null;

  const levelRemainingMs = tState && tState.levelUnit === 'minutes'
    ? room.paused && tState.pausedLevelRemainingMs != null
      ? tState.pausedLevelRemainingMs
      : tState.levelEndsAt
      ? Math.max(0, tState.levelEndsAt - nowMs)
      : null
    : null;

  const anteSummary = cfg.anteType === 'bba'
    ? ` · BBA ${fmtMoney(cfg.bigBlind, cur)}`
    : cfg.anteType === 'traditional' && cfg.ante > 0
    ? ` · ${fmtMoney(cfg.ante, cur)} ante`
    : '';

  const openSideGamesModal = () => {
    const sg = cfg.sideGames || {};
    setSgKillType(sg.halfKill ? 'half' : sg.killPot ? 'full' : 'none');
    setSgSevenTwoMode(sg.sevenTwoMode || (sg.sevenTwo ? 'standard' : 'off'));
    setSgSevenTwoAmount(String(sg.sevenTwoAmount ?? (cfg.bigBlind * 10)));
    setSgMixedRows(
      Array.isArray(sg.sevenTwoMixed) && sg.sevenTwoMixed.length
        ? sg.sevenTwoMixed.map((x) => ({ hand: x.hand || '', rewardBB: x.rewardBB ?? 10 }))
        : [{ hand: '72', rewardBB: 10 }, { hand: '', rewardBB: 10 }]
    );
    setSgStandUpPenalty(String(sg.standUpPenalty ?? (cfg.bigBlind * 5)));
    setSideGamesModalOpen(true);
  };

  const buildSideGamesPayload = (overrideAction) => ({
    killPot: sgKillType === 'full',
    halfKill: sgKillType === 'half',
    sevenTwo: sgSevenTwoMode !== 'off',
    sevenTwoMode: sgSevenTwoMode,
    sevenTwoAmount: Math.max(0, Number(sgSevenTwoAmount) || 0),
    sevenTwoMixed: sgSevenTwoMode === 'mixed'
      ? sgMixedRows.filter((r) => String(r.hand || '').trim()).map((r) => ({ hand: r.hand.trim(), rewardBB: Number(r.rewardBB) || 0 }))
      : (cfg.sideGames?.sevenTwoMixed || []),
    standUpPenalty: Math.max(0, Number(sgStandUpPenalty) || 0),
    ...(overrideAction ? { action: overrideAction } : {}),
  });

  const canTourneyReentry = Boolean(
    isTourney &&
    cfg.tournamentType === 'reentry' &&
    viewerMember &&
    viewerMember.stack === 0 &&
    (tState?.lateRegOpen ?? true) &&
    (cfg.maxReentries === 0 || (viewerMember.reentriesUsed || 0) < cfg.maxReentries)
  );

  const canTourneyRebuy = Boolean(
    isTourney &&
    cfg.tournamentType === 'rebuy' &&
    viewerMember?.seat !== null &&
    viewerMember.stack <= cfg.startingStack &&
    (tState?.lateRegOpen ?? true)
  );

  const submitBetRaise = () => {
    if (!legal) return;
    const val = Number(raiseInput);
    if (!Number.isFinite(val)) return;
    sendCommand({
      type: 'player_action',
      action: legal.isBet ? 'bet' : 'raise',
      amount: val,
    });
  };

  const quickShortcuts = legal
    ? [
        { keyHint: 'M', label: 'Min', amt: legal.minRaiseTo, disabled: false },
        {
          keyHint: '',
          label: '1/3',
          amt: Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, Math.round((hand.currentBet + hand.potTotal / 3) * 100) / 100)),
          disabled: false,
        },
        {
          keyHint: '',
          label: '1/2',
          amt: Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, Math.round((hand.currentBet + hand.potTotal * 0.5) * 100) / 100)),
          disabled: false,
        },
        {
          keyHint: '',
          label: '3/4',
          amt: Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, Math.round((hand.currentBet + hand.potTotal * 0.75) * 100) / 100)),
          disabled: false,
        },
        {
          keyHint: hand?.gameType === 'pl' ? 'P' : '',
          label: 'Pot',
          amt: legal.potRaiseTo ?? Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, Math.round((hand.currentBet + hand.potTotal) * 100) / 100)),
          disabled: false,
        },
        {
          keyHint: '⇧A',
          label: 'All-In',
          amt: legal.maxStackTotal ?? legal.maxRaiseTo,
          disabled: !legal.canAllIn,
        },
      ]
    : [];

  const missRemainingMs = hand?.mississippiWindowEndsAt ? Math.max(0, hand.mississippiWindowEndsAt - nowMs) : 0;
  const missRemainingSec = hand?.mississippiWindowEndsAt ? Math.max(0, Math.ceil(missRemainingMs / 1000)) : 0;

  const runoutRemainingMs = hand?.runoutActive && hand?.nextRunoutAt ? Math.max(0, hand.nextRunoutAt - nowMs) : 0;
  const runoutRemainingSec = hand?.runoutActive && hand?.nextRunoutAt ? Math.max(0, Math.ceil(runoutRemainingMs / 1000)) : 0;
  const runoutTotalMs = Math.max(2, Math.min(15, Number(cfg.allInRunoutSeconds) || 4)) * 1000;
  const isManualRunout = cfg.allInRunoutMode === 'manual';

  const autoDealRemainingMs =
    hand?.street === 'showdown' && !room.paused && room.nextHandAt
      ? Math.max(0, room.nextHandAt - nowMs)
      : 0;
  const autoDealRemainingSec =
    hand?.street === 'showdown' && !room.paused && room.nextHandAt
      ? Math.max(0, Math.ceil(autoDealRemainingMs / 1000))
      : 0;

  // Derived strict pre-action visibility for the viewer when waiting for turn
  const viewerHandPlayer =
    hand && viewerMember?.seat !== null
      ? hand.players?.find((p) => p.seat === viewerMember.seat) || null
      : null;
  const waitingToAct = Boolean(
    hand &&
      hand.street !== 'showdown' &&
      !hand.runoutActive &&
      hand.runItStatus !== 'choosing' &&
      (hand.discardPendingCount || 0) === 0 &&
      hand.mississippiWindowEndsAt == null &&
      !legal &&
      viewerHandPlayer &&
      !viewerHandPlayer.folded &&
      !viewerHandPlayer.allIn
  );
  const viewerToCall = viewerHandPlayer
    ? Math.round(Math.max(0, (hand?.currentBet || 0) - (viewerHandPlayer.currentBet || 0)) * 100) / 100
    : 0;
  const showPreCheckFold = Boolean(waitingToAct && hand?.street === 'preflop' && viewerMember?.seat === hand?.bbSeat);
  const showPreCheck = Boolean(waitingToAct && hand?.street !== 'preflop' && viewerToCall <= 0);
  const showPreCall = Boolean(waitingToAct && viewerToCall > 0);
  const preCallAmount = viewerHandPlayer
    ? Math.round(Math.min(viewerToCall, viewerHandPlayer.stack || viewerToCall) * 100) / 100
    : 0;

  const handSidePots = Array.isArray(hand?.sidePots)
    ? [...hand.sidePots].sort((a, b) => (b.eligibleCount || 0) - (a.eligibleCount || 0))
    : [];
  const headlinePotAmount =
    handSidePots.length > 0 && hand?.mainPot != null ? hand.mainPot : hand?.potTotal || 0;
  const liveEquityByBoard = Array.isArray(hand?.liveEquity) ? hand.liveEquity : [];
  const primaryEquityMap = new Map(
    (liveEquityByBoard[0] || []).map((eq) => [eq.playerId, eq])
  );
  const parsedRaiseBB =
    Number(cfg.bigBlind) > 0 && Number.isFinite(Number(raiseInput))
      ? Math.round((Number(raiseInput) / Number(cfg.bigBlind)) * 10) / 10
      : null;

  return (
    <div className="min-h-screen bg-[#0c0f14] text-slate-100 flex flex-col">
      {/* Header */}
      <header className="border-b border-slate-800 bg-[#12161f] px-3 sm:px-5 py-2.5">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={handleLeaveRoom}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 cursor-pointer"
              title="Leave room view"
            >
              <LogOut size={15} />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold text-white truncate">{cfg.name}</span>
                <button
                  type="button"
                  onClick={copyInviteLink}
                  className="px-2 py-0.5 rounded-md bg-[#0c0f14] border border-slate-700 text-[11px] font-mono font-bold text-emerald-300 flex items-center gap-1 cursor-pointer hover:border-emerald-500"
                  title="Copy invite link"
                >
                  <span>{room.code}</span>
                  {copiedLink ? <Check size={11} /> : <Copy size={11} />}
                </button>
                {!isTourney && cfg.sideGames?.standUp && (
                  <span className="px-2 py-0.5 rounded-md bg-amber-950/60 border border-amber-500/40 text-[10px] font-bold text-amber-300 inline-flex items-center gap-1">
                    <Flame size={10} /> Nit Game Active ({fmtMoney(cfg.sideGames.standUpPenalty, cur)})
                  </span>
                )}
                {!isTourney && room.killActive && (
                  <span className="px-2 py-0.5 rounded-md bg-rose-950/60 border border-rose-500/40 text-[10px] font-bold text-rose-300">
                    Kill Pot Active
                  </span>
                )}
                {room.mttCode && (
                  <button
                    type="button"
                    onClick={() => {
                      handleLeaveRoom();
                      setLobbyTab('mtt');
                      setSearchParams({ tab: 'mtt' });
                    }}
                    className="px-2 py-0.5 rounded-md bg-sky-950/70 border border-sky-500/40 text-[10px] font-bold text-sky-300 inline-flex items-center gap-1 cursor-pointer hover:border-sky-400"
                    title="Back to Multi-Table Tournament overview"
                  >
                    <Layers size={10} /> MTT {room.mttCode} · T{room.mttTableNumber || 1}
                  </button>
                )}
              </div>
              <div className="text-[11px] text-slate-400 flex items-center gap-1.5 flex-wrap">
                <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${isTourney ? 'bg-amber-950/70 text-amber-300 border border-amber-600/40' : 'bg-emerald-950/70 text-emerald-300 border border-emerald-600/40'}`}>
                  {isTourney ? `${TOURNAMENT_TYPE_LABELS[cfg.tournamentType] || 'Tourney'} · Lvl ${tState?.levelNumber || 1}` : 'Cash'}
                </span>
                <span>
                  {VARIANT_LABELS[cfg.variant] || cfg.variant} · {fmtMoney(cfg.smallBlind, cur)}/{fmtMoney(cfg.bigBlind, cur)}
                  {anteSummary} · {seatedMembers.length}/{cfg.maxSeats} seated
                </span>
                {isTourney && levelRemainingMs != null && (
                  <span className="font-mono font-bold text-amber-300 inline-flex items-center gap-1 tabular-nums">
                    <Clock size={11} /> {fmtClockMs(levelRemainingMs)}
                  </span>
                )}
                {isTourney && tState?.levelUnit === 'hands' && (
                  <span className="font-mono font-bold text-amber-300 tabular-nums">
                    · Hands {tState.handsInCurrentLevel}/{tState.levelHands}
                  </span>
                )}
                {isTourney && tState?.levelUnit === 'orbits' && (
                  <span className="font-mono font-bold text-amber-300 tabular-nums">
                    · Orbits {tState.orbitsInCurrentLevel}/{tState.levelOrbits}
                  </span>
                )}
                {isTourney && cfg.lateRegEnabled && (
                  <span className={`text-[10px] font-semibold ${tState?.lateRegOpen ? 'text-emerald-300' : 'text-slate-500'}`}>
                    · {tState?.lateRegOpen ? `Late Reg thru Lvl ${tState.lateRegLevel}` : 'Late Reg Closed'}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <TableThemePicker
              variant="button"
              value={tableAppearance.tableTheme}
              onChange={(id) => updateTableAppearance({ tableTheme: id })}
            />
            <ThemeToggleButton />
            <button
              type="button"
              onClick={() => {
                const next = !muted;
                setMuted(next);
                setClubAudioMuted(next);
              }}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 cursor-pointer"
              title={muted ? 'Unmute table audio' : 'Mute table audio'}
            >
              {muted ? <VolumeX size={14} className="text-slate-400" /> : <Volume2 size={14} className="text-emerald-300" />}
            </button>

            {/* WebRTC Voice & Video Room Controls */}
            {!rtc.inCall ? (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  disabled={rtc.joining || wsStatus !== 'open'}
                  onClick={() => rtc.joinCall({ video: false })}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-emerald-900/60 border border-slate-700 hover:border-emerald-500/60 disabled:opacity-40 text-xs font-semibold text-emerald-300 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  title="Join table voice chat"
                >
                  <Mic size={13} />
                  Voice
                  {Object.keys(rtc.peerPresence).length > 0 && (
                    <span className="font-mono text-[10px] px-1 rounded bg-emerald-600/30 text-emerald-200">
                      {Object.keys(rtc.peerPresence).length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  disabled={rtc.joining || wsStatus !== 'open'}
                  onClick={() => rtc.joinCall({ video: true })}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-sky-900/60 border border-slate-700 hover:border-sky-500/60 disabled:opacity-40 text-xs font-semibold text-sky-300 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  title="Join table voice & video room"
                >
                  <Video size={13} /> Video
                </button>
              </div>
            ) : (
              <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-xl bg-emerald-950/50 border border-emerald-500/40">
                <button
                  type="button"
                  onClick={rtc.toggleAudio}
                  className={`p-1.5 rounded-lg border cursor-pointer transition-colors ${
                    rtc.audioEnabled
                      ? 'bg-emerald-600/30 border-emerald-500/50 text-emerald-200 hover:bg-emerald-600/50'
                      : 'bg-rose-600/80 border-rose-400 text-white hover:bg-rose-500'
                  }`}
                  title={rtc.audioEnabled ? 'Mute mic' : 'Unmute mic'}
                >
                  {rtc.audioEnabled ? <Mic size={13} /> : <MicOff size={13} />}
                </button>
                <button
                  type="button"
                  onClick={rtc.toggleVideo}
                  className={`p-1.5 rounded-lg border cursor-pointer transition-colors ${
                    rtc.videoEnabled
                      ? 'bg-sky-600/30 border-sky-500/50 text-sky-200 hover:bg-sky-600/50'
                      : 'bg-slate-800 border-slate-600 text-slate-300 hover:bg-slate-700'
                  }`}
                  title={rtc.videoEnabled ? 'Turn camera off' : 'Turn camera on'}
                >
                  {rtc.videoEnabled ? <Video size={13} /> : <VideoOff size={13} />}
                </button>
                <button
                  type="button"
                  onClick={rtc.toggleDeafen}
                  className={`p-1.5 rounded-lg border cursor-pointer transition-colors ${
                    rtc.isDeafened
                      ? 'bg-amber-600/80 border-amber-400 text-white'
                      : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                  }`}
                  title={rtc.isDeafened ? 'Unmute incoming voice' : 'Deafen incoming voice'}
                >
                  <Headphones size={13} />
                </button>
                <button
                  type="button"
                  onClick={rtc.leaveCall}
                  className="px-2 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  title="Leave voice/video room"
                >
                  <PhoneOff size={12} /> Leave
                </button>
              </div>
            )}
            {!isTourney && (room.isHost || viewerMember?.seat !== null) && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setBombModalVariant('plo6');
                    setBombModalDoubleBoard(true);
                    setBombModalAnte(String(cfg.bombPotAnte || cfg.bigBlind * 5));
                    setBombPotModalOpen(true);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                    room.nextHandBombPot
                      ? 'bg-amber-600/25 border-amber-400 text-amber-200'
                      : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-amber-300'
                  }`}
                  title="Pick variant & Single/Double Board for a Bomb Pot"
                >
                  <Bomb size={13} />
                  {room.nextHandBombPot
                    ? `${(room.nextHandBombPotConfig?.variant || 'plo6').toUpperCase()} Bomb Queued`
                    : 'Run Bomb Pot'}
                </button>
                <button
                  type="button"
                  onClick={openSideGamesModal}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-purple-300 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  title="Configure Kill Pot, 7-2, and Nit / Stand Up side games"
                >
                  <SlidersHorizontal size={13} /> Side Games
                </button>
              </>
            )}
            {!isTourney && cfg.straddleType && cfg.straddleType !== 'none' && viewerMember?.seat !== null && (
              <button
                type="button"
                onClick={() => sendCommand({ type: 'toggle_auto_straddle' })}
                className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  viewerMember?.autoStraddle
                    ? 'bg-purple-600/30 border-purple-400 text-purple-200'
                    : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-300'
                }`}
                title="Automatically opt into straddles when eligible"
              >
                {viewerMember?.autoStraddle ? 'Auto Straddle: ON' : 'Auto Straddle'}
              </button>
            )}
            {viewerMember?.seat !== null && (
              <>
                {!isTourney && (
                  <button
                    type="button"
                    onClick={() => {
                      setRebuyAmount(Math.min(cfg.maxBuyIn, cfg.bigBlind * 50));
                      setRebuyModalOpen(true);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-emerald-300 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Plus size={13} /> Rebuy
                  </button>
                )}
                {canTourneyReentry && (
                  <button
                    type="button"
                    onClick={() => setRebuyModalOpen(true)}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-xs font-bold text-white flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Plus size={13} /> Re-entry
                  </button>
                )}
                {canTourneyRebuy && (
                  <button
                    type="button"
                    onClick={() => setRebuyModalOpen(true)}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-xs font-bold text-white flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Plus size={13} /> Re-buy
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => sendCommand({ type: 'toggle_sit_out' })}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    viewerMember?.isSeatedOut
                      ? 'bg-amber-600/20 border-amber-500/60 text-amber-300'
                      : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                  }`}
                >
                  {viewerMember?.isSeatedOut ? 'Sit Back In' : 'Sit Out'}
                </button>
                {!isTourney && (
                  <button
                    type="button"
                    onClick={() => sendCommand({ type: 'stand_up' })}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-rose-300 cursor-pointer whitespace-nowrap"
                  >
                    Cash Out
                  </button>
                )}
              </>
            )}

            {room.isHost && (
              <>
                {isTourney && tState?.hasNextLevel && (
                  <button
                    type="button"
                    onClick={() => sendCommand({ type: 'next_level' })}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-sky-300 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    title="Advance to next blind level or break"
                  >
                    <FastForward size={13} /> Next Level
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => sendCommand({ type: 'toggle_pause' })}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                    room.paused
                      ? 'bg-emerald-600 border-emerald-500 text-white'
                      : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-amber-300'
                  }`}
                >
                  {room.paused ? <Play size={13} /> : <Pause size={13} />}
                  {room.paused ? 'Resume' : 'Pause'}
                </button>
                <button
                  type="button"
                  onClick={() => setSideTab('host')}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                    room.pendingCount > 0
                      ? 'bg-amber-600 hover:bg-amber-500 border-amber-400 text-white'
                      : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                  }`}
                >
                  <ShieldCheck size={13} />
                  Host{room.pendingCount > 0 ? ` (${room.pendingCount})` : ''}
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {errorMsg && (
        <div className="bg-rose-950/60 border-b border-rose-800/60 px-4 py-2 text-xs text-rose-200 text-center">
          {errorMsg}
        </div>
      )}

      {rtc.rtcError && (
        <div className="bg-amber-950/60 border-b border-amber-700/50 px-4 py-1.5 text-xs text-amber-200 flex items-center justify-center gap-3">
          <span>{rtc.rtcError}</span>
          <button
            type="button"
            onClick={() => rtc.setRtcError('')}
            className="underline text-amber-300 hover:text-white cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Hidden remote audio tracks so voice-only and standing peers are always audible */}
      {Object.entries(rtc.remoteStreams).map(([peerId, stream]) => (
        <RtcRemoteAudio key={peerId} stream={stream} muted={rtc.isDeafened} />
      ))}

      {/* Main workspace */}
      <div className="flex-1 max-w-7xl w-full mx-auto p-3 sm:p-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left/Main Table + Action Controls */}
        <div className="lg:col-span-8 flex flex-col gap-3">
          {/* Unseated / Spectator Voice & Video Strip */}
          {(() => {
            const seatedIds = new Set(seatedMembers.map((m) => m.id));
            const railPeers = Object.values(rtc.peerPresence).filter((p) => !seatedIds.has(p.playerId));
            if (railPeers.length === 0) return null;
            return (
              <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#12161f] border border-slate-800 px-3 py-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  On the Rail ({railPeers.length})
                </span>
                {railPeers.map((p) => {
                  const isSelf = p.playerId === playerId;
                  const stream = isSelf ? (rtc.inCall && rtc.videoEnabled ? rtc.localStream : null) : (p.videoEnabled ? rtc.remoteStreams[p.playerId] : null);
                  const speaking = Boolean(rtc.speakingMap[p.playerId]);
                  return (
                    <div
                      key={p.playerId}
                      className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[#1a1f27] border text-xs ${
                        speaking ? 'border-emerald-400 ring-1 ring-emerald-400/50' : 'border-slate-700'
                      }`}
                    >
                      {stream ? (
                        <RtcVideoBubble
                          stream={stream}
                          isSelf={isSelf}
                          muted={rtc.isDeafened}
                          audioEnabled={isSelf ? rtc.audioEnabled : Boolean(p.audioEnabled)}
                          speaking={speaking}
                          size="strip"
                        />
                      ) : p.audioEnabled ? (
                        <Mic size={12} className={speaking ? 'text-emerald-400' : 'text-slate-400'} />
                      ) : (
                        <MicOff size={12} className="text-rose-400" />
                      )}
                      <span className="text-white font-semibold truncate max-w-[90px]">{p.playerName}</span>
                    </div>
                  );
                })}
              </div>
            );
          })()}

          {/* Poker Oval Felt */}
          <div className="relative w-full min-h-[430px] sm:min-h-[500px] rounded-3xl bg-[#10161e] border border-slate-800 overflow-hidden shadow-2xl">
            {/* Felt Ring */}
            <div
              className="club-felt-stage absolute inset-10 sm:inset-14 rounded-[999px] border-8 flex flex-col items-center justify-center p-4 text-center transition-all duration-300"
              style={{
                background: feltTheme.outerBg,
                borderColor: feltTheme.railBorder,
                boxShadow: feltTheme.railShadow,
              }}
            >
              <div
                className="pointer-events-none absolute inset-3 rounded-[999px] border"
                style={{
                  background: feltTheme.innerFelt,
                  borderColor: feltTheme.innerBorder,
                }}
              />
              {tState?.onBreak ? (
                <div className="space-y-2.5 max-w-xs">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-950/60 border border-amber-500/40 text-amber-300 text-xs font-bold">
                    <Coffee size={14} /> {tState.breakLabel || 'Break'}
                  </div>
                  {levelRemainingMs != null && (
                    <div className="text-3xl font-mono font-black text-white tabular-nums">
                      {fmtClockMs(levelRemainingMs)}
                    </div>
                  )}
                  {tState.race?.retired && (
                    <div className="text-xs text-purple-300">
                      Color up {tState.race.retired} → {tState.race.replacement}
                    </div>
                  )}
                  {room.isHost && tState.hasNextLevel && (
                    <button
                      type="button"
                      onClick={() => sendCommand({ type: 'next_level' })}
                      className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <FastForward size={13} /> End Break Early
                    </button>
                  )}
                </div>
              ) : !hand ? (
                <div className="space-y-3 max-w-xs">
                  <div className="text-xs uppercase tracking-wider text-emerald-300/80 font-semibold">
                    {seatedMembers.length < 2
                      ? 'Waiting for players to take a seat'
                      : room.paused
                      ? 'Game paused by host'
                      : 'Ready to deal'}
                  </div>
                  {canStartHand && (
                    <button
                      type="button"
                      onClick={() => sendCommand({ type: 'start_hand' })}
                      className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm shadow-lg cursor-pointer inline-flex items-center gap-2"
                    >
                      <Play size={15} /> Deal First Hand
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5 max-w-md w-full">
                  <div className="flex items-center justify-center gap-2 text-xs text-emerald-100/90 font-mono flex-wrap tabular-nums">
                    <span>Hand #{hand.handNumber}</span>
                    {hand.isBombPot && (
                      <span className="text-amber-300 font-bold inline-flex items-center gap-1">
                        · <Bomb size={12} /> {hand.isDoubleBoard ? '2× ' : ''}Bomb ({VARIANT_LABELS[hand.variant] || hand.variant})
                      </span>
                    )}
                    {hand.killActive && (
                      <span className="text-rose-300 font-bold">· Kill</span>
                    )}
                    <span>·</span>
                    <span className="uppercase">{hand.runoutActive ? 'All-In Runout' : hand.street}</span>
                  </div>

                  {/* Hero Main Pot + Side 1 / Side 2 Breakdown (strictly most to fewest eligible players) */}
                  <div className="flex flex-col items-center gap-0.5">
                    <div
                      key={headlinePotAmount}
                      className="club-pot-bump text-sm sm:text-base font-bold text-amber-300 tabular-nums"
                    >
                      {handSidePots.length > 0 ? 'Main Pot' : 'Pot'} {fmtMoney(headlinePotAmount, cur)}
                    </div>
                    {handSidePots.length > 0 && (
                      <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 text-[11px] font-medium text-emerald-100/90 tabular-nums">
                        {handSidePots.map((sp, sIdx) => (
                          <span key={sp.name || sIdx}>
                            {sp.name || `Side ${sIdx + 1}`}: <strong className="text-amber-200">{fmtMoney(sp.amount, cur)}</strong>
                            {sp.eligibleCount ? ` (${sp.eligibleCount})` : ''}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Run-it multiple boards / Double Board / Single board */}
                  {hand.boards?.length > 1 ? (
                    <div className="space-y-1.5">
                      {hand.boards.map((b, bIdx) => {
                        const eqList = liveEquityByBoard[bIdx] || [];
                        return (
                          <div key={bIdx} className="space-y-0.5">
                            <div className="flex items-center justify-center gap-1">
                              <span className="text-[10px] font-mono text-emerald-200/80 mr-1">
                                {hand.isDoubleBoard ? `B${bIdx + 1}` : `R${bIdx + 1}`}
                              </span>
                              {b.map((c, ci) => (
                                <CardBadge key={`${bIdx}-${ci}-${c}`} code={c} compact animate />
                              ))}
                              {b.length < 5 &&
                                Array.from({ length: 5 - b.length }, (_, ei) => (
                                  <div
                                    key={`empty-${bIdx}-${ei}`}
                                    className="w-7 h-9 rounded-md border border-dashed border-emerald-400/35 bg-black/20"
                                  />
                                ))}
                            </div>
                            {(hand.runoutActive || hand.runItStatus === 'choosing') && eqList.length > 0 && (
                              <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 text-[10px] text-emerald-100/90 tabular-nums">
                                {eqList.map((entry) => {
                                  const pName = hand.players.find((p) => p.playerId === entry.playerId)?.name || 'Player';
                                  const isGuaranteedChop = !entry.isDrawingDead && entry.winPct <= 0.05 && entry.tiePct >= 99.9;
                                  return (
                                    <span key={entry.playerId} title={isGuaranteedChop ? 'Guaranteed chop / split' : undefined}>
                                      {pName}{' '}
                                      <strong className="text-amber-300">
                                        {isGuaranteedChop ? 'S' : `${entry.equityPct.toFixed(1)}%`}
                                      </strong>
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="flex items-center justify-center gap-1.5 min-h-[56px]">
                      {hand.board.length === 0 ? (
                        <span className="text-[11px] text-emerald-200/60 italic">Preflop</span>
                      ) : (
                        <>
                          {hand.board.map((c, i) => (
                            <CardBadge key={`${i}-${c}`} code={c} animate />
                          ))}
                          {hand.board.length < 5 &&
                            Array.from({ length: 5 - hand.board.length }, (_, ei) => (
                              <div
                                key={`empty-${ei}`}
                                className="w-10 h-14 rounded-md border border-dashed border-emerald-400/35 bg-black/20"
                              />
                            ))}
                        </>
                      )}
                    </div>
                  )}

                  {/* Paced / Manual All-In Runout Live Progress & Single-Board Outs Strip */}
                  {hand.runoutActive && (
                    <div className="rounded-xl bg-black/45 border border-amber-400/35 px-3 py-2 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-200 font-semibold tabular-nums">
                        <span>
                          {isManualRunout
                            ? 'Waiting for host to reveal next street'
                            : room.paused
                            ? 'Runout paused'
                            : `Next card in ${runoutRemainingSec}s`}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="text-emerald-200/80">
                            {isManualRunout ? 'Manual' : `${cfg.allInRunoutSeconds || 4}s / street`}
                          </span>
                          {room.isHost && (
                            <button
                              type="button"
                              onClick={() => sendCommand({ type: 'advance_runout' })}
                              className="px-2.5 py-0.5 rounded-md bg-amber-500 hover:bg-amber-400 text-black text-[11px] font-bold cursor-pointer"
                            >
                              {(() => {
                                const activeBoardLen = (hand.boards?.[hand.runoutCurrentBoardIdx ?? 0] || hand.board || []).length;
                                if (activeBoardLen < 3) return 'Deal Flop';
                                if (activeBoardLen === 3) return 'Deal Turn';
                                if (activeBoardLen === 4) return 'Deal River';
                                return 'Next Board';
                              })()}
                            </button>
                          )}
                        </div>
                      </div>
                      {!isManualRunout && (
                        <div className="h-1 rounded-full bg-white/15 overflow-hidden">
                          <div
                            className="h-full bg-amber-400 transition-all duration-150"
                            style={{
                              width: `${Math.max(0, Math.min(100, (runoutRemainingMs / runoutTotalMs) * 100))}%`,
                            }}
                          />
                        </div>
                      )}
                      {hand.boards.length === 1 && liveEquityByBoard[0]?.length > 0 && (
                        <div className="space-y-1 pt-0.5 text-left">
                          {[...liveEquityByBoard[0]]
                            .sort((a, b) => b.equityPct - a.equityPct)
                            .map((entry) => {
                              const pName = hand.players.find((p) => p.playerId === entry.playerId)?.name || 'Player';
                              const totalOuts = (entry.cleanOuts?.length || 0) + (entry.chopOuts?.length || 0);
                              return (
                                <div key={entry.playerId} className="space-y-0.5">
                                  <div className="flex items-center justify-between gap-2 text-[10px] tabular-nums">
                                    <span className="font-semibold text-white truncate max-w-[130px]">
                                      {pName}
                                      {entry.handLabel && entry.handLabel !== 'Preflop' && (
                                        <span className="text-emerald-200/75 font-normal"> · {entry.handLabel}</span>
                                      )}
                                    </span>
                                    <span
                                      className="font-bold text-amber-300 shrink-0"
                                      title={!entry.isDrawingDead && entry.winPct <= 0.05 && entry.tiePct >= 99.9 ? 'Guaranteed chop / split' : undefined}
                                    >
                                      {entry.isDrawingDead
                                        ? 'Dead'
                                        : entry.winPct <= 0.05 && entry.tiePct >= 99.9
                                        ? 'S'
                                        : `${entry.equityPct.toFixed(1)}%`}
                                    </span>
                                  </div>
                                  {totalOuts > 0 && (
                                    <div className="flex flex-wrap items-center gap-1">
                                      <span className="text-[9px] text-emerald-200/75 tabular-nums">
                                        {totalOuts} out{totalOuts === 1 ? '' : 's'}:
                                      </span>
                                      {(entry.cleanOuts || []).slice(0, 10).map((c) => (
                                        <OutCardChip key={c} code={c} />
                                      ))}
                                      {(entry.chopOuts || []).slice(0, 5).map((c) => (
                                        <OutCardChip key={`ch-${c}`} code={c} isChop />
                                      ))}
                                      {totalOuts > 15 && (
                                        <span className="text-[9px] text-slate-300">+{totalOuts - 15}</span>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Showdown Outcomes + Synced Auto-Deal Countdown */}
                  {hand.street === 'showdown' && !hand.runoutActive && hand.outcomes?.length > 0 && (
                    <div className="rounded-xl bg-black/50 border border-emerald-500/35 px-3 py-2 text-[11px] text-emerald-100 space-y-1.5">
                      <div className="space-y-0.5">
                        {hand.outcomes.map((o) =>
                          o.potResults.map((pr, idx) => (
                            <div key={`${o.boardIndex}-${idx}`}>
                              {hand.boards.length > 1 ? `Run ${o.boardIndex + 1} ` : ''}
                              <span className="text-slate-300">{pr.potName}: </span>
                              {pr.winners.map((w, wi) => (
                                <span key={w.playerId}>
                                  {wi > 0 ? ' & ' : ''}
                                  <strong className="text-amber-300">{w.name}</strong> ({fmtMoney(w.amount, cur)}, {w.handLabel})
                                </span>
                              ))}
                            </div>
                          ))
                        )}
                      </div>

                      {!room.paused && room.nextHandAt && autoDealRemainingMs > 0 && (
                        <div className="space-y-1 pt-1 border-t border-white/10">
                          <div className="flex items-center justify-between text-[10px] text-emerald-200/90 tabular-nums">
                            <span>Next hand in {autoDealRemainingSec}s</span>
                            {room.isHost && (
                              <button
                                type="button"
                                onClick={() => sendCommand({ type: 'toggle_pause' })}
                                className="text-amber-300 hover:text-amber-200 underline cursor-pointer"
                              >
                                Pause
                              </button>
                            )}
                          </div>
                          <div className="h-1 rounded-full bg-white/15 overflow-hidden">
                            <div
                              className="h-full bg-emerald-400 transition-all duration-150"
                              style={{ width: `${Math.min(100, (autoDealRemainingMs / 5000) * 100)}%` }}
                            />
                          </div>
                        </div>
                      )}

                      {canStartHand && (
                        <button
                          type="button"
                          onClick={() => sendCommand({ type: 'start_hand' })}
                          className="mt-1 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
                        >
                          Deal Now
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Radial Seats */}
            {Array.from({ length: cfg.maxSeats }, (_, seatIdx) => {
              const coords = seatCoordinates(seatIdx, cfg.maxSeats);
              const member = room.members.find((m) => m.seat === seatIdx) || null;
              const hp = hand?.players?.find((p) => p.seat === seatIdx) || null;
              const isMe = member?.id === viewerMember?.id;
              const isTurn = Boolean(handActive && hand?.actingSeat === seatIdx);
              const isDealer = Boolean(hand && hand.dealerSeat === seatIdx);
              const cardsToShow = hp
                ? isMe
                  ? hand?.myCards
                  : hp.revealedCards
                : null;

              return (
                <div
                  key={seatIdx}
                  style={{ left: coords.left, top: coords.top }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 z-10"
                >
                  {!member ? (
                    viewerMember?.seat === null ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSitModalSeat(seatIdx);
                          setBuyInAmount(Math.min(cfg.maxBuyIn, Math.max(cfg.minBuyIn, cfg.bigBlind * 100)));
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-[#181e28]/90 hover:bg-emerald-950/80 border border-slate-700 hover:border-emerald-500 text-[11px] font-semibold text-slate-300 cursor-pointer flex items-center gap-1 shadow whitespace-nowrap"
                      >
                        <UserPlus size={12} className="text-emerald-400" />
                        Seat {seatIdx + 1}
                      </button>
                    ) : (
                      <div className="px-2.5 py-1 rounded-xl bg-[#12161f]/60 border border-slate-800/70 text-[10px] text-slate-600 whitespace-nowrap">
                        Open {seatIdx + 1}
                      </div>
                    )
                  ) : (
                    (() => {
                      const peerRtc = rtc.peerPresence[member.id] || null;
                      const isSpeaking = Boolean(rtc.speakingMap[member.id]);
                      const seatVideoStream = isMe
                        ? rtc.inCall && rtc.videoEnabled
                          ? rtc.localStream
                          : null
                        : peerRtc?.videoEnabled
                        ? rtc.remoteStreams[member.id] || null
                        : null;
                      const seatAudioOn = isMe ? rtc.audioEnabled : Boolean(peerRtc?.audioEnabled);
                      const inVoiceRoom = Boolean(isMe ? rtc.inCall : peerRtc);
                      return (
                    <div
                      className={`relative min-w-[104px] sm:min-w-[122px] rounded-xl px-2.5 py-1.5 border shadow-lg text-center transition-all ${
                        isSpeaking
                          ? 'bg-[#172822] border-emerald-400 ring-2 ring-emerald-400/70'
                          : isTurn && turnRemainingSec !== null && turnRemainingSec <= 5
                          ? 'club-timer-urgent bg-[#2a1920] border-rose-400 ring-2 ring-rose-500/60'
                          : isTurn
                          ? 'bg-[#1a2736] border-amber-400 ring-2 ring-amber-400/40'
                          : hp?.folded
                          ? 'bg-[#11141b]/80 border-slate-800 opacity-55'
                          : isMe
                          ? 'bg-[#16212c] border-emerald-500/60'
                          : 'bg-[#151a24] border-slate-700'
                      }`}
                    >
                      {seatVideoStream && (
                        <div className="flex justify-center -mt-9 mb-1 relative z-20">
                          <RtcVideoBubble
                            stream={seatVideoStream}
                            isSelf={isMe}
                            muted={rtc.isDeafened}
                            audioEnabled={seatAudioOn}
                            speaking={isSpeaking}
                            size="seat"
                          />
                        </div>
                      )}
                      {seatEmotes[member.id] && (
                        seatEmotes[member.id].isImpact ? (
                          <div className="pointer-events-none absolute inset-0 z-30">
                            <span className="club-throw-impact absolute left-1/2 top-1/2 text-4xl drop-shadow-[0_4px_12px_rgba(0,0,0,0.8)]">
                              {seatEmotes[member.id].emoji}
                            </span>
                            <div className="absolute -top-7 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-lg bg-[#0c0f14] border border-amber-400/70 text-[10px] font-bold text-amber-200 whitespace-nowrap shadow-xl">
                              {seatEmotes[member.id].label}
                            </div>
                          </div>
                        ) : (
                          <div className="absolute -top-7 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-lg bg-[#0c0f14] border border-amber-400/60 text-xs font-semibold text-white whitespace-nowrap shadow-xl z-20 animate-bounce">
                            {seatEmotes[member.id].emoji}{' '}
                            {seatEmotes[member.id].label ? <span className="text-[10px] text-amber-200">{seatEmotes[member.id].label}</span> : null}
                          </div>
                        )
                      )}
                      {/* Cards */}
                      {hp && (
                        <div className="flex items-center justify-center gap-0.5 mb-1">
                          {cardsToShow
                            ? cardsToShow.map((c, ci) => <CardBadge key={ci} code={c} compact />)
                            : hp.hasCards && !hp.folded
                            ? Array.from({ length: expectedFaceDownCount(hand, cfg) }, (_, ci) => (
                                <CardBadge key={ci} faceDown compact />
                              ))
                            : null}
                        </div>
                      )}

                      <div className="flex items-center justify-center gap-1 text-[11px] font-bold text-white truncate">
                        {isDealer && (
                          <span className="w-4 h-4 rounded-full bg-amber-400 text-black text-[9px] font-black inline-flex items-center justify-center shrink-0">
                            D
                          </span>
                        )}
                        <span className="truncate max-w-[80px]">{member.name}</span>
                        {inVoiceRoom && !seatVideoStream && (
                          seatAudioOn ? (
                            <Mic size={10} className={isSpeaking ? 'text-emerald-400 shrink-0' : 'text-emerald-300/70 shrink-0'} />
                          ) : (
                            <MicOff size={10} className="text-rose-400 shrink-0" />
                          )
                        )}
                      </div>

                      <div className="text-[11px] font-mono text-emerald-300 font-semibold tabular-nums">
                        {fmtMoney(hp ? hp.stack : member.stack, cur)}
                      </div>

                      {!isTourney && (
                        <div className="flex items-center justify-center gap-1 mt-0.5">
                          {room.killActive && room.killSeat === seatIdx && (
                            <span className="px-1 py-0.2 rounded bg-rose-950/90 border border-rose-500/50 text-[8px] font-bold text-rose-300">
                              KILL
                            </span>
                          )}
                          {cfg.sideGames?.standUp && !(room.wonPotsSeats || []).includes(seatIdx) && member.stack > 0 && (
                            <span className="px-1 py-0.2 rounded bg-amber-950/90 border border-amber-500/50 text-[8px] font-bold text-amber-300">
                              NIT
                            </span>
                          )}
                        </div>
                      )}

                      {hp && hp.currentBet > 0 && (
                        <div className="mt-0.5 text-[10px] font-mono text-amber-300 tabular-nums">
                          Bet {fmtMoney(hp.currentBet, cur)}
                        </div>
                      )}

                      {hp?.allIn && (
                        <div className="text-[9px] font-bold uppercase text-rose-400">All-In</div>
                      )}
                      {(hand?.runoutActive || hand?.runItStatus === 'choosing') &&
                        hp &&
                        !hp.folded &&
                        primaryEquityMap.has(hp.playerId) && (
                          <div
                            className="mt-0.5 text-[10px] font-bold text-amber-300 tabular-nums"
                            title={
                              !primaryEquityMap.get(hp.playerId).isDrawingDead &&
                              primaryEquityMap.get(hp.playerId).winPct <= 0.05 &&
                              primaryEquityMap.get(hp.playerId).tiePct >= 99.9
                                ? 'Guaranteed chop / split'
                                : undefined
                            }
                          >
                            {primaryEquityMap.get(hp.playerId).isDrawingDead
                              ? 'Dead'
                              : primaryEquityMap.get(hp.playerId).winPct <= 0.05 &&
                                primaryEquityMap.get(hp.playerId).tiePct >= 99.9
                              ? 'S'
                              : `${primaryEquityMap.get(hp.playerId).equityPct.toFixed(1)}%`}
                          </div>
                        )}
                      {member.isSeatedOut && (
                        <div className="text-[9px] font-bold uppercase text-slate-400">Sitting Out</div>
                      )}
                      {member.disconnected && (
                        <div className="text-[9px] text-rose-400">Reconnecting…</div>
                      )}
                      {isTurn && turnRemainingSec !== null && (() => {
                        const timerMax = Math.max(1, Number(hand?.floorClockActive ? hand?.floorClockSeconds || cfg.turnTimerSeconds : cfg.turnTimerSeconds) || 30);
                        const pct = Math.max(0, Math.min(100, (turnRemainingSec / timerMax) * 100));
                        const isUrgent = turnRemainingSec <= 5;
                        const isWarn = !isUrgent && pct <= 50;
                        return (
                          <div className="mt-1 space-y-0.5">
                            <div className="h-1 w-full rounded-full bg-slate-800/90 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-200 ${
                                  isUrgent ? 'bg-rose-500' : isWarn ? 'bg-amber-400' : 'bg-emerald-400'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <div
                              className={`text-[10px] font-mono font-bold flex items-center justify-center gap-1 tabular-nums ${
                                isUrgent ? 'text-rose-300' : isWarn ? 'text-amber-300' : 'text-emerald-300'
                              }`}
                            >
                              <Clock size={10} /> {turnRemainingSec}s
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                      );
                    })()
                  )}
                </div>
              );
            })}

            {/* Flying Throwable Projectiles across the felt */}
            {flyingThrows.map((ft) => {
              const fromPos = ft.fromSeat != null ? seatCoordinates(ft.fromSeat, cfg.maxSeats) : { left: '50%', top: '88%' };
              const toPos = ft.toSeat != null ? seatCoordinates(ft.toSeat, cfg.maxSeats) : { left: '50%', top: '20%' };
              return (
                <div
                  key={ft.id}
                  style={{
                    '--from-x': fromPos.left,
                    '--from-y': fromPos.top,
                    '--to-x': toPos.left,
                    '--to-y': toPos.top,
                  }}
                  className="club-throw-trail pointer-events-none absolute z-40 text-3xl drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)]"
                >
                  {ft.emoji}
                </div>
              );
            })}
          </div>

          {/* Action Bar */}
          <div className="rounded-2xl border border-slate-800 bg-[#12161f] p-3.5 space-y-3">
            {/* Pending Floor Clock Confirmation */}
            {room.clockRequest && (
              <div className="rounded-xl bg-amber-950/50 border border-amber-500/50 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-amber-200">
                  <Gavel size={14} className="text-amber-400 shrink-0" />
                  <span>
                    <strong>{room.clockRequest.callerName}</strong> called clock on{' '}
                    <strong>{room.clockRequest.targetName}</strong>
                    {room.isHost ? ' — Floor confirmation required:' : ' — Waiting for Host (Floor) to confirm.'}
                  </span>
                </div>
                {room.isHost && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => sendCommand({ type: 'resolve_call_clock', approve: true, seconds: 30 })}
                      className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold cursor-pointer"
                    >
                      Start 30s Clock
                    </button>
                    <button
                      type="button"
                      onClick={() => sendCommand({ type: 'resolve_call_clock', approve: false })}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold cursor-pointer"
                    >
                      Decline
                    </button>
                  </div>
                )}
              </div>
            )}

            {hand?.mississippiWindowEndsAt != null ? (
              <div className="space-y-2.5 py-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-purple-200 flex items-center gap-2">
                      <span>Mississippi Straddle Window ({fmtMoney(hand.mississippiStraddleAmount, cur)})</span>
                      <span className="px-2 py-0.5 rounded-md bg-purple-950 border border-purple-500/40 font-mono text-[11px] text-purple-200 tabular-nums">
                        {missRemainingSec}s
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      Priority order: BTN → CO → HJ → … → UTG → BB → SB
                      {hand.mississippiPriorityName ? ` · Leading: ${hand.mississippiPriorityName}` : ''}
                    </div>
                  </div>
                  {hand.canRequestMississippiStraddle && (
                    <div className="flex items-center gap-2">
                      {hand.hasRequestedMississippiStraddle ? (
                        <>
                          <span className="px-3 py-1.5 rounded-xl bg-purple-600/25 border border-purple-400 text-purple-200 text-xs font-bold">
                            Straddle Requested ✓
                          </span>
                          <button
                            type="button"
                            onClick={() => sendCommand({ type: 'request_mississippi_straddle', cancel: true })}
                            className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => sendCommand({ type: 'request_mississippi_straddle' })}
                          className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold cursor-pointer"
                        >
                          Straddle {fmtMoney(hand.mississippiStraddleAmount, cur)} [S]
                        </button>
                      )}
                    </div>
                  )}
                </div>
                <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-purple-500 transition-all duration-150"
                    style={{ width: `${Math.min(100, Math.round((missRemainingMs / 3000) * 100))}%` }}
                  />
                </div>
              </div>
            ) : hand?.needDiscard && Array.isArray(hand?.myCards) ? (
              <div className="space-y-2.5 py-1">
                <div className="text-xs font-bold text-amber-300 text-center">
                  {hand.discardStage === 'before_flop' ? 'Pineapple Discard:' : 'Crazy Pineapple Flop Discard:'} Choose 1 hole card to discard
                </div>
                <div className="flex items-center justify-center gap-3">
                  {hand.myCards.map((c, idx) => (
                    <button
                      key={`${c}-${idx}`}
                      type="button"
                      onClick={() => setDiscardPickIdx(idx)}
                      className={`p-1 rounded-xl border-2 transition-all cursor-pointer ${
                        discardPickIdx === idx
                          ? 'border-rose-400 bg-rose-950/50 -translate-y-1'
                          : 'border-transparent hover:border-slate-600'
                      }`}
                    >
                      <CardBadge code={c} />
                    </button>
                  ))}
                </div>
                <div className="flex justify-center">
                  <button
                    type="button"
                    disabled={discardPickIdx === null}
                    onClick={() => {
                      if (discardPickIdx === null) return;
                      sendCommand({ type: 'pineapple_discard', cardIndex: discardPickIdx });
                    }}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white font-bold text-xs cursor-pointer"
                  >
                    Confirm Discard
                  </button>
                </div>
              </div>
            ) : hand?.discardPendingCount > 0 ? (
              <div className="text-xs text-amber-300 text-center py-1 font-semibold">
                Discard phase — waiting for {hand.discardPendingCount} player{hand.discardPendingCount === 1 ? '' : 's'} to discard 1 card…
              </div>
            ) : hand?.needRunItVote ? (
              <div className="flex flex-col items-center gap-2 py-1">
                <div className="text-xs font-bold text-amber-300">
                  All-in before river! Choose how many times to run remaining cards:
                </div>
                <div className="flex gap-2 w-full max-w-sm">
                  {[1, 2, 3].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => sendCommand({ type: 'vote_run_it', count: cnt })}
                      className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm cursor-pointer"
                    >
                      Run {cnt}×
                    </button>
                  ))}
                </div>
              </div>
            ) : hand?.canShowCards ? (
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-slate-400">You won uncontested — optionally reveal your hand:</span>
                <button
                  type="button"
                  onClick={() => sendCommand({ type: 'player_action', action: 'show_cards' })}
                  className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Eye size={14} /> Show Cards
                </button>
              </div>
            ) : legal ? (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-amber-300 flex items-center gap-1.5 tabular-nums">
                    {(cfg.turnTimerEnabled || hand?.floorClockActive) && turnRemainingSec !== null ? (
                      <>
                        <Clock size={13} /> {hand?.floorClockActive ? 'Floor Clock' : 'Your turn'} · {turnRemainingSec}s left
                      </>
                    ) : (
                      <span>Your turn</span>
                    )}
                  </span>
                  <div className="flex items-center gap-2">
                    {cfg.timebankEnabled && legal.canTimebank && (
                      <button
                        type="button"
                        onClick={() => sendCommand({ type: 'use_timebank' })}
                        className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-300 text-xs font-semibold cursor-pointer"
                      >
                        +30s Timebank ({legal.timebankLeft}s left)
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {legal.canFold && (
                    <button
                      type="button"
                      onClick={() => sendCommand({ type: 'player_action', action: 'fold' })}
                      className="py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-rose-300 font-bold text-sm cursor-pointer"
                    >
                      Fold <span className="text-[10px] opacity-60 font-mono">[F]</span>
                    </button>
                  )}
                  {legal.canCheck && (
                    <button
                      type="button"
                      onClick={() => sendCommand({ type: 'player_action', action: 'check' })}
                      className="py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-emerald-300 font-bold text-sm cursor-pointer"
                    >
                      Check <span className="text-[10px] opacity-60 font-mono">[C]</span>
                    </button>
                  )}
                  {legal.canCall && (
                    <button
                      type="button"
                      onClick={() => sendCommand({ type: 'player_action', action: 'call' })}
                      className="py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-sm cursor-pointer"
                    >
                      Call {fmtMoney(legal.callAmount, cur)} <span className="text-[10px] opacity-70 font-mono">[C]</span>
                    </button>
                  )}
                  {legal.canStraddle && (
                    <button
                      type="button"
                      onClick={() => sendCommand({ type: 'player_action', action: 'straddle' })}
                      className="py-2.5 rounded-xl bg-purple-700 hover:bg-purple-600 text-white font-bold text-sm cursor-pointer"
                    >
                      {legal.straddleLabel} {fmtMoney(legal.straddleAmount, cur)} <span className="text-[10px] opacity-70 font-mono">[S]</span>
                    </button>
                  )}
                </div>

                {legal.canRaise && (
                  <div className="space-y-2.5 pt-1.5 border-t border-slate-800">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1.5 flex-1 min-w-[160px]">
                        <input
                          ref={raiseInputRef}
                          type="number"
                          step="any"
                          value={raiseInput}
                          max={legal.maxRaiseTo}
                          onChange={(e) => setRaiseInput(e.target.value)}
                          className="w-full rounded-xl bg-[#0c0f14] border border-slate-700 px-3 py-2.5 text-sm font-mono font-bold text-white tabular-nums"
                        />
                        {parsedRaiseBB != null && (
                          <span className="text-xs font-mono text-slate-400 whitespace-nowrap tabular-nums">
                            {parsedRaiseBB} BB
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => setShowKeypad(true)}
                          className="md:hidden px-2.5 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
                        >
                          123
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={submitBetRaise}
                        className="px-4 py-2.5 min-h-[44px] rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-sm cursor-pointer whitespace-nowrap"
                      >
                        {legal.isBet ? 'Bet' : 'Raise to'} <span className="text-[10px] opacity-75 font-mono">[R]</span>
                      </button>
                    </div>
                    {/* Interactive Bet Sizing Slider (BB-snapped) */}
                    {legal.maxRaiseTo > legal.minRaiseTo && (
                      <input
                        type="range"
                        aria-label={legal.isBet ? 'Bet sizing slider' : 'Raise sizing slider'}
                        min={legal.minRaiseTo}
                        max={legal.maxRaiseTo}
                        step={Math.max(0.01, Number(cfg.bigBlind) || 1)}
                        value={Math.min(
                          legal.maxRaiseTo,
                          Math.max(legal.minRaiseTo, Number(raiseInput) || legal.minRaiseTo)
                        )}
                        onChange={(e) => {
                          const v = Math.round(Number(e.target.value) * 100) / 100;
                          setRaiseInput(String(v));
                        }}
                        className="w-full accent-amber-500 cursor-pointer"
                      />
                    )}
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                      {quickShortcuts.map((sc) => (
                        <button
                          key={sc.label}
                          type="button"
                          disabled={sc.disabled}
                          title={sc.disabled ? 'Disabled: max Pot bet is smaller than your All-In stack' : undefined}
                          onClick={() =>
                            sendCommand({
                              type: 'player_action',
                              action: legal.isBet ? 'bet' : 'raise',
                              amount: sc.amt,
                            })
                          }
                          className="py-2 min-h-[40px] rounded-lg bg-[#1a202c] hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed border border-slate-700 text-[11px] font-semibold text-slate-200 cursor-pointer tabular-nums whitespace-nowrap"
                        >
                          {sc.label}{sc.keyHint ? ` [${sc.keyHint}]` : ''}
                        </button>
                      ))}
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono text-center">
                      F Fold · C Check/Call · M Min · S Straddle · R Raise · +/- 1 BB{hand?.gameType === 'pl' ? ' · P Pot' : ''} · ⇧A All-In
                    </div>
                  </div>
                )}

                {showKeypad && legal.canRaise && (
                  <BetKeypad
                    value={raiseInput}
                    maxAmount={legal.maxRaiseTo}
                    onChange={setRaiseInput}
                    onDone={() => setShowKeypad(false)}
                    label={legal.isBet ? 'Bet amount' : 'Raise to'}
                  />
                )}
              </div>
            ) : (
              <div className="space-y-2 py-0.5">
                {(showPreCheckFold || showPreCheck || showPreCall) && (
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {showPreCheckFold && (
                      <button
                        type="button"
                        onClick={() =>
                          setPreAction((prev) =>
                            prev?.kind === 'check_fold'
                              ? null
                              : { kind: 'check_fold', handNumber: hand.handNumber, street: hand.street }
                          )
                        }
                        className={`px-3.5 py-2 min-h-[44px] rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                          preAction?.kind === 'check_fold'
                            ? 'bg-rose-600/30 border-rose-400 text-rose-200'
                            : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                        }`}
                      >
                        {preAction?.kind === 'check_fold' ? '✓ Check / Fold' : 'Check / Fold'}
                      </button>
                    )}
                    {showPreCheck && (
                      <button
                        type="button"
                        onClick={() =>
                          setPreAction((prev) =>
                            prev?.kind === 'check'
                              ? null
                              : { kind: 'check', handNumber: hand.handNumber, street: hand.street }
                          )
                        }
                        className={`px-3.5 py-2 min-h-[44px] rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                          preAction?.kind === 'check'
                            ? 'bg-emerald-600/30 border-emerald-400 text-emerald-200'
                            : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                        }`}
                      >
                        {preAction?.kind === 'check' ? '✓ Check' : 'Check'}
                      </button>
                    )}
                    {showPreCall && (
                      <button
                        type="button"
                        onClick={() =>
                          setPreAction((prev) =>
                            prev?.kind === 'call' && Math.abs((prev.amount || 0) - viewerToCall) <= 0.005
                              ? null
                              : { kind: 'call', amount: viewerToCall, handNumber: hand.handNumber, street: hand.street }
                          )
                        }
                        className={`px-3.5 py-2 min-h-[44px] rounded-xl border text-xs font-bold cursor-pointer transition-colors tabular-nums ${
                          preAction?.kind === 'call'
                            ? 'bg-emerald-600/30 border-emerald-400 text-emerald-200'
                            : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                        }`}
                      >
                        {preAction?.kind === 'call' ? `✓ Call ${fmtMoney(preCallAmount, cur)}` : `Call ${fmtMoney(preCallAmount, cur)}`}
                      </button>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                  <span className="flex-1 text-center">
                    {viewerMember?.seat === null
                      ? 'Click any open seat on the table to buy in, or watch from the rail.'
                      : hand?.runoutActive
                      ? room.paused
                        ? 'All-in runout paused by host.'
                        : `All-in runout · revealing next card in ${runoutRemainingSec}s…`
                      : handActive
                      ? hand?.floorClockActive && turnRemainingSec !== null
                        ? `Floor Clock running · ${turnRemainingSec}s remaining`
                        : 'Waiting for the current player to act…'
                      : !room.paused && room.nextHandAt && autoDealRemainingMs > 0
                      ? `Next hand dealing in ${autoDealRemainingSec}s…`
                      : 'Between hands — click Deal Now or adjust stacks.'}
                  </span>
                  {hand?.canCallClock && (
                    <button
                      type="button"
                      onClick={() => sendCommand({ type: 'call_clock' })}
                      className="px-3 py-1.5 rounded-lg bg-amber-950/70 hover:bg-amber-900 border border-amber-500/50 text-amber-200 font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Gavel size={12} /> Call Clock
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
          {/* Quick Table Reactions & Throwables */}
          <div className="rounded-xl bg-[#12161f] border border-slate-800 p-2.5 space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mr-1">React</span>
              {[
                { emoji: '👏', label: '' },
                { emoji: '🔥', label: '' },
                { emoji: '😅', label: '' },
                { emoji: '🤯', label: 'Unreal' },
                { emoji: '🧊', label: 'Ice cold' },
                { emoji: '💣', label: 'Boom!' },
                { emoji: '🏆', label: 'Ship it' },
                { emoji: '🤝', label: 'Nice hand' },
                { emoji: '😭', label: 'Cooler' },
                { emoji: '😎', label: 'EZ' },
                { emoji: '🫣', label: 'Sweat' },
                { emoji: '🤡', label: 'Bluff!' },
                { emoji: '🙏', label: 'One time' },
                { emoji: '💀', label: 'Rekt' },
                { emoji: '🎉', label: 'GG' },
              ].map((em, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => sendCommand({ type: 'send_emote', emoji: em.emoji, label: em.label })}
                  className="px-2 py-1 rounded-lg bg-[#1a1f27] hover:bg-slate-700 border border-slate-700/80 text-xs text-slate-200 cursor-pointer flex items-center gap-1 transition-colors"
                >
                  <span>{em.emoji}</span>
                  {em.label && <span className="text-[10px] text-slate-400">{em.label}</span>}
                </button>
              ))}
            </div>

            {(() => {
              const otherPlayers = room.members.filter((m) => m.id !== playerId && m.seat !== null);
              if (otherPlayers.length === 0) return null;
              const activeTarget =
                otherPlayers.find((m) => m.id === throwTargetId) || otherPlayers[0];
              return (
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-800/80">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400 mr-1">
                    Throw at
                  </span>
                  <select
                    value={activeTarget.id}
                    onChange={(e) => setThrowTargetId(e.target.value)}
                    className="rounded-lg bg-[#0c0f14] border border-slate-700 px-2 py-1 text-[11px] font-semibold text-white focus:outline-none focus:border-amber-400"
                  >
                    {otherPlayers.map((op) => (
                      <option key={op.id} value={op.id}>
                        {op.name} (S{op.seat + 1})
                      </option>
                    ))}
                  </select>
                  {[
                    { emoji: '🍅', label: 'Tomato' },
                    { emoji: '🥚', label: 'Egg' },
                    { emoji: '🧻', label: 'TP' },
                    { emoji: '🐟', label: 'Fish' },
                    { emoji: '🫏', label: 'Donk' },
                    { emoji: '🍾', label: 'Champagne' },
                    { emoji: '💸', label: 'Rain' },
                    { emoji: '💐', label: 'Roses' },
                    { emoji: '☕', label: 'Coffee' },
                    { emoji: '🧨', label: 'Boom' },
                  ].map((th) => (
                    <button
                      key={th.label}
                      type="button"
                      onClick={() =>
                        sendCommand({
                          type: 'send_emote',
                          emoji: th.emoji,
                          label: th.label,
                          targetPlayerId: activeTarget.id,
                          isThrow: true,
                        })
                      }
                      title={`Throw ${th.label} at ${activeTarget.name}`}
                      className="px-2 py-1 rounded-lg bg-amber-950/35 hover:bg-amber-900/50 border border-amber-500/35 text-xs text-amber-200 cursor-pointer flex items-center gap-1 transition-colors"
                    >
                      <span>{th.emoji}</span>
                      <span className="text-[10px] hidden sm:inline">{th.label}</span>
                    </button>
                  ))}
                </div>
              );
            })()}
          </div>
        </div>

        {/* Right Sidebar: Chat / Hands / Settlement Ledger / Host Approvals */}
        <div className="lg:col-span-4 rounded-2xl border border-slate-800 bg-[#12161f] flex flex-col max-h-[620px]">
          <div className="p-2 border-b border-slate-800 flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSideTab('chat')}
              className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                sideTab === 'chat' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <MessageSquare size={13} /> Chat
            </button>
            <button
              type="button"
              onClick={() => setSideTab('hands')}
              className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                sideTab === 'hands' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <History size={13} /> Hands{(room.handHistory?.length || 0) > 0 ? ` (${room.handHistory.length})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setSideTab('ledger')}
              className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                sideTab === 'ledger' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Receipt size={13} /> Ledger
            </button>
            {room.isHost && (
              <button
                type="button"
                onClick={() => setSideTab('host')}
                className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                  sideTab === 'host' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <ShieldCheck size={13} /> Host{room.pendingCount > 0 ? ` (${room.pendingCount})` : ''}
              </button>
            )}
          </div>

          {sideTab === 'chat' && (
            <>
              <div className="flex-1 overflow-y-auto p-3 space-y-2 text-xs">
                {room.chat.map((c) => (
                  <div key={c.id} className={c.kind === 'system' ? 'text-slate-400' : 'text-slate-100'}>
                    {c.kind === 'chat' ? (
                      <>
                        <span className="font-bold text-emerald-300">{c.senderName}: </span>
                        <span>{c.text}</span>
                      </>
                    ) : (
                      <span>{c.text}</span>
                    )}
                  </div>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!chatText.trim()) return;
                  sendCommand({ type: 'send_chat', text: chatText });
                  setChatText('');
                }}
                className="p-2.5 border-t border-slate-800 flex items-center gap-2"
              >
                <input
                  type="text"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="Send message…"
                  className="flex-1 rounded-lg bg-[#0c0f14] border border-slate-700 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="submit"
                  className="p-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                >
                  <Send size={13} />
                </button>
              </form>
            </>
          )}

          {sideTab === 'hands' && (
            <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-1.5 pb-2 border-b border-slate-800">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={!room.handHistory?.length}
                    onClick={() => {
                      try {
                        downloadPokerStarsTxt(room.handHistory, {
                          sessionKey: room.code,
                          heroName: viewerMember?.name,
                        });
                      } catch (e) {
                        setErrorMsg(e?.message || 'Export failed');
                      }
                    }}
                    className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 font-semibold inline-flex items-center gap-1 cursor-pointer"
                    title="Export PokerStars .txt"
                  >
                    <Download size={11} /> .txt
                  </button>
                  <button
                    type="button"
                    disabled={!room.handHistory?.length}
                    onClick={() => {
                      try {
                        exportHandsToCSV(room.handHistory, { unit: 'chips' });
                      } catch (e) {
                        setErrorMsg(e?.message || 'CSV export failed');
                      }
                    }}
                    className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 font-semibold cursor-pointer"
                  >
                    CSV
                  </button>
                  <button
                    type="button"
                    disabled={!room.handHistory?.length}
                    onClick={() => {
                      exportHandsToXlsx(room.handHistory, { unit: 'chips' }).catch((e) =>
                        setErrorMsg(e?.message || 'Excel export failed')
                      );
                    }}
                    className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 font-semibold cursor-pointer"
                  >
                    XLSX
                  </button>
                </div>
                <button
                  type="button"
                  disabled={!room.handHistory?.length}
                  onClick={() => setLeaksModalOpen(true)}
                  className="px-2.5 py-1 rounded bg-emerald-600/25 hover:bg-emerald-600/40 disabled:opacity-40 border border-emerald-500/40 text-emerald-200 font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Activity size={11} /> Leak Finder
                </button>
              </div>

              {!room.handHistory?.length ? (
                <p className="text-slate-500 py-4 text-center">
                  Completed hands from this table will appear here for instant replay &amp; export.
                </p>
              ) : (
                <div className="space-y-2">
                  {[...room.handHistory].reverse().map((rec, idx, revList) => {
                    const winnerNames = (rec.winners || []).map((w) => `${w.name} (+${fmtMoney(w.amount, cur)})`).join(', ');
                    return (
                      <div key={rec.id} className="rounded-xl bg-[#0c0f14] border border-slate-800 p-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-white flex items-center gap-1.5">
                            <span>Hand #{rec.handNumber}</span>
                            {rec.bombPot && <Bomb size={11} className="text-amber-400" />}
                            <span className="font-mono text-amber-300 tabular-nums">{fmtMoney(rec.potTotal, cur)}</span>
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {winnerNames || 'Hand complete'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setReplayerState({ hands: revList, initialIndex: idx })}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shrink-0 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Play size={11} /> Replay
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {sideTab === 'ledger' && (
            <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs">
              <div>
                <div className="font-semibold text-slate-300 mb-2">Session Stack Ledger</div>
                {room.settlement.rows.length === 0 ? (
                  <p className="text-slate-500">No buy-ins recorded yet.</p>
                ) : (
                  <table className="w-full text-xs">
                    <thead className="text-slate-500 border-b border-slate-800">
                      <tr>
                        <th className="text-left py-1.5">Player</th>
                        <th className="text-right py-1.5">In</th>
                        <th className="text-right py-1.5">Value</th>
                        <th className="text-right py-1.5">Net</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {room.settlement.rows.map((r) => (
                        <tr key={r.playerId}>
                          <td className="py-1.5 font-medium text-white truncate max-w-[100px]">{r.name}</td>
                          <td className="py-1.5 text-right font-mono text-slate-400 tabular-nums">{fmtMoney(r.buyIn, cur)}</td>
                          <td className="py-1.5 text-right font-mono text-slate-300 tabular-nums">{fmtMoney(r.cashOut, cur)}</td>
                          <td className={`py-1.5 text-right font-mono font-bold tabular-nums ${r.net >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {r.net >= 0 ? '+' : ''}{fmtMoney(r.net, cur)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              <div className="pt-2 border-t border-slate-800">
                <div className="font-semibold text-slate-300 mb-2">Cashout Settlement Transfers</div>
                {room.settlement.transfers.length === 0 ? (
                  <p className="text-slate-500">Everyone is even.</p>
                ) : (
                  <div className="space-y-1.5">
                    {room.settlement.transfers.map((tr, i) => (
                      <div key={i} className="rounded-lg bg-[#0c0f14] border border-slate-800 px-3 py-2 flex items-center justify-between">
                        <span className="text-slate-200">
                          <strong>{tr.fromName}</strong> pays <strong>{tr.toName}</strong>
                        </span>
                        <span className="font-mono font-bold text-emerald-300 tabular-nums">
                          {fmtMoney(tr.amount, cur)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {sideTab === 'host' && room.isHost && (
            <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs">
              <div>
                <div className="font-semibold text-slate-300 mb-2">
                  Pending Buy-In / Rebuy Approvals ({room.pendingRequests.length})
                </div>
                {room.pendingRequests.length === 0 ? (
                  <p className="text-slate-500">No pending requests.</p>
                ) : (
                  <div className="space-y-2">
                    {room.pendingRequests.map((req) => (
                      <div key={req.id} className="rounded-xl bg-[#0c0f14] border border-amber-600/40 p-2.5 flex items-center justify-between gap-2">
                        <div>
                          <div className="font-bold text-white">{req.playerName}</div>
                          <div className="text-slate-400">
                            {req.kind === 'sit'
                              ? `Seat ${(req.seat ?? 0) + 1}`
                              : req.kind === 'reentry'
                              ? 'Re-entry'
                              : 'Re-buy'}{' '}
                            · {fmtMoney(req.amount, cur)}
                            {isTourney && req.cost != null ? ` (cost ${req.cost})` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => sendCommand({ type: 'approve_request', requestId: req.id })}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => sendCommand({ type: 'reject_request', requestId: req.id })}
                            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-rose-900/60 text-rose-300 font-semibold cursor-pointer"
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-slate-800">
                <div className="font-semibold text-slate-300 mb-2">Seated Player Controls</div>
                {seatedMembers.length === 0 ? (
                  <p className="text-slate-500">No seated players yet.</p>
                ) : (
                  <div className="space-y-2">
                    {seatedMembers.map((m) => (
                      <div key={m.id} className="rounded-xl bg-[#0c0f14] border border-slate-800 p-2.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-white">
                            Seat {(m.seat ?? 0) + 1} · {m.name}
                          </span>
                          <span className="font-mono text-emerald-300">{fmtMoney(m.stack, cur)}</span>
                        </div>
                        {editStackTarget === m.id ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              value={editStackVal}
                              onChange={(e) => setEditStackVal(e.target.value)}
                              className="flex-1 rounded-lg bg-[#12161f] border border-slate-700 px-2 py-1 text-xs font-mono text-white"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                sendCommand({ type: 'adjust_stack', targetPlayerId: m.id, amount: Number(editStackVal) });
                                setEditStackTarget(null);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditStackTarget(null)}
                              className="px-2 py-1 rounded-lg bg-slate-800 text-slate-300 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={handActive}
                              onClick={() => {
                                setEditStackTarget(m.id);
                                setEditStackVal(String(m.stack));
                              }}
                              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 cursor-pointer"
                            >
                              Edit Stack
                            </button>
                            {m.id !== playerId && (
                              <button
                                type="button"
                                onClick={() => sendCommand({ type: 'kick_member', targetPlayerId: m.id })}
                                className="px-2.5 py-1 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 text-rose-300 cursor-pointer"
                              >
                                Stand Up
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between font-semibold text-slate-300">
                  <span>All-In Street Reveal</span>
                  <div className="inline-flex rounded-lg bg-[#0c0f14] p-0.5 border border-slate-700 gap-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        sendCommand({
                          type: 'update_runout_timing',
                          mode: 'timed',
                          seconds: Math.max(2, Math.min(15, Number(cfg.allInRunoutSeconds) || 4)),
                        })
                      }
                      className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                        cfg.allInRunoutMode !== 'manual' ? 'bg-amber-500 text-black' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Timed
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        sendCommand({ type: 'update_runout_timing', mode: 'manual' })
                      }
                      className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                        cfg.allInRunoutMode === 'manual' ? 'bg-amber-500 text-black' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Manual
                    </button>
                  </div>
                </div>
                {cfg.allInRunoutMode === 'manual' ? (
                  <p className="text-[11px] text-slate-400">
                    All-in streets pause until you tap <strong>Deal Flop / Turn / River</strong> on the table.
                  </p>
                ) : (
                  <>
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>Delay per street</span>
                      <span className="font-mono text-amber-300 tabular-nums">
                        {Math.max(2, Math.min(15, Number(cfg.allInRunoutSeconds) || 4))}s / street
                      </span>
                    </div>
                    <input
                      type="range"
                      min="2"
                      max="15"
                      step="1"
                      value={Math.max(2, Math.min(15, Number(cfg.allInRunoutSeconds) || 4))}
                      onChange={(e) =>
                        sendCommand({
                          type: 'update_runout_timing',
                          mode: 'timed',
                          seconds: Number(e.target.value),
                        })
                      }
                      className="w-full accent-amber-500 cursor-pointer"
                    />
                    <div className="flex justify-between text-[10px] text-slate-500 font-mono tabular-nums">
                      <span>2s</span>
                      <span>4s</span>
                      <span>15s</span>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Buy-in / Seat Modal */}
      {sitModalSeat !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-[#12161f] border border-slate-800 rounded-2xl w-full max-w-sm p-5 space-y-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Coins size={16} className="text-emerald-400" />
              Take Seat {sitModalSeat + 1}
            </h3>
            <p className="text-xs text-slate-400">
              {isTourney
                ? `Starting stack: ${fmtMoney(cfg.startingStack, cur)} chips`
                : `Buy-in range: ${fmtMoney(cfg.minBuyIn, cur)} – ${fmtMoney(cfg.maxBuyIn, cur)}`}
              {cfg.requireApproval && !room.isHost ? ' · Requires host approval' : ''}
            </p>
            {!isTourney && (
              <input
                type="number"
                step="any"
                min={cfg.minBuyIn}
                max={cfg.maxBuyIn}
                value={buyInAmount}
                onChange={(e) => setBuyInAmount(Number(e.target.value))}
                className="w-full rounded-xl bg-[#0c0f14] border border-slate-700 px-3.5 py-2.5 text-base font-mono font-bold text-white"
              />
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSitModalSeat(null)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 text-xs font-semibold text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  sendCommand({ type: 'request_seat', seat: sitModalSeat, amount: buyInAmount });
                  setSitModalSeat(null);
                }}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white cursor-pointer"
              >
                {cfg.requireApproval && !room.isHost ? 'Request Seat' : 'Sit Down'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rebuy / Re-entry Modal */}
      {rebuyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-[#12161f] border border-slate-800 rounded-2xl w-full max-w-sm p-5 space-y-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Plus size={16} className="text-emerald-400" />
              {isTourney
                ? cfg.tournamentType === 'reentry'
                  ? 'Tournament Re-entry'
                  : 'Tournament Re-buy'
                : 'Rebuy / Add Chips'}
            </h3>
            {isTourney ? (
              <div className="rounded-xl bg-[#0c0f14] border border-slate-800 p-3.5 space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-300">
                  <span>Chips Added</span>
                  <span className="font-mono font-bold text-emerald-300">
                    {fmtMoney(cfg.tournamentType === 'reentry' ? cfg.reentryChips : cfg.rebuyChips, '')}
                  </span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>Entry Cost</span>
                  <span className="font-mono font-bold text-amber-300">
                    {cfg.tournamentType === 'reentry' ? cfg.reentryCost : cfg.rebuyCost}
                  </span>
                </div>
              </div>
            ) : (
              <input
                type="number"
                step="any"
                min={1}
                max={cfg.maxBuyIn}
                value={rebuyAmount}
                onChange={(e) => setRebuyAmount(Number(e.target.value))}
                className="w-full rounded-xl bg-[#0c0f14] border border-slate-700 px-3.5 py-2.5 text-base font-mono font-bold text-white"
              />
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRebuyModalOpen(false)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 text-xs font-semibold text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (isTourney && cfg.tournamentType === 'reentry') {
                    sendCommand({ type: 'request_reentry' });
                  } else {
                    sendCommand({ type: 'request_rebuy', amount: rebuyAmount });
                  }
                  setRebuyModalOpen(false);
                }}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white cursor-pointer"
              >
                {cfg.requireApproval && !room.isHost ? 'Submit Request' : isTourney ? 'Confirm' : 'Add Chips'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Bomb Pot Trigger Modal (Cash Only — choose Variant, Board & Ante every time) */}
      {bombPotModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-[#12161f] border border-slate-800 rounded-2xl w-full max-w-sm p-5 space-y-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Bomb size={16} className="text-amber-400" />
              Run Bomb Pot Hand
            </h3>
            <p className="text-xs text-slate-400">
              Choose the variant, board mode, and ante for this Bomb Pot (defaults to PLO6 Double Board).
            </p>
            <label className="block">
              <span className="block text-xs text-slate-400 mb-1">Bomb Pot Variant</span>
              <select
                value={bombModalVariant}
                onChange={(e) => setBombModalVariant(e.target.value)}
                className="w-full rounded-xl bg-[#0c0f14] border border-slate-700 px-3 py-2 text-sm text-white"
              >
                {BOMB_POT_VARIANTS.map((bv) => (
                  <option key={bv.value} value={bv.value}>{bv.label}</option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setBombModalDoubleBoard(true)}
                className={`py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                  bombModalDoubleBoard
                    ? 'bg-amber-600/25 border-amber-400 text-amber-200'
                    : 'bg-[#0c0f14] border-slate-700 text-slate-400 hover:text-white'
                }`}
              >
                Double Board
              </button>
              <button
                type="button"
                onClick={() => setBombModalDoubleBoard(false)}
                className={`py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                  !bombModalDoubleBoard
                    ? 'bg-amber-600/25 border-amber-400 text-amber-200'
                    : 'bg-[#0c0f14] border-slate-700 text-slate-400 hover:text-white'
                }`}
              >
                Single Board
              </button>
            </div>
            <label className="block">
              <span className="block text-xs text-slate-400 mb-1">Bomb Ante (each player)</span>
              <input
                type="number"
                step="any"
                min="0.01"
                value={bombModalAnte}
                onChange={(e) => setBombModalAnte(e.target.value)}
                className="w-full rounded-xl bg-[#0c0f14] border border-slate-700 px-3 py-2 text-sm font-mono font-bold text-white"
              />
            </label>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setBombPotModalOpen(false)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 text-xs font-semibold text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  sendCommand({
                    type: 'trigger_bomb_pot',
                    immediate: false,
                    variant: bombModalVariant,
                    doubleBoard: bombModalDoubleBoard,
                    ante: Number(bombModalAnte) || cfg.bombPotAnte || cfg.bigBlind * 5,
                  });
                  setBombPotModalOpen(false);
                }}
                className="px-3.5 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-xs font-bold text-amber-300 cursor-pointer"
              >
                Queue Next Hand
              </button>
              {(!hand || hand.street === 'showdown') && readyMembers.length >= 2 && !room.paused && (
                <button
                  type="button"
                  onClick={() => {
                    sendCommand({
                      type: 'trigger_bomb_pot',
                      immediate: true,
                      variant: bombModalVariant,
                      doubleBoard: bombModalDoubleBoard,
                      ante: Number(bombModalAnte) || cfg.bombPotAnte || cfg.bigBlind * 5,
                    });
                    setBombPotModalOpen(false);
                  }}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-xs font-bold text-white cursor-pointer"
                >
                  Deal Bomb Pot Now
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Side Games Setup Modal (Cash Only — matches Action Tracking) */}
      {sideGamesModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/85 backdrop-blur-sm">
          <div className="bg-[#12161f] border border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-5 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <SlidersHorizontal size={16} className="text-purple-400" />
                Side Games Setup
              </h3>
              <button
                type="button"
                onClick={() => setSideGamesModalOpen(false)}
                className="px-2.5 py-1 rounded-lg bg-slate-800 text-xs text-slate-300 cursor-pointer"
              >
                Close
              </button>
            </div>

            {/* Kill Pot / Half-Kill */}
            <div className="rounded-xl border border-slate-800 bg-[#0c0f14] p-4 space-y-2.5">
              <h4 className="text-sm font-semibold text-rose-300">Kill Pot / Half-Kill</h4>
              <p className="text-xs text-slate-400">
                When a player wins consecutive pots, blinds scale up for the next hand and that winner posts the live kill blind.
              </p>
              <div className="flex flex-wrap gap-4 text-xs text-slate-200">
                {[
                  ['none', 'Disabled'],
                  ['full', 'Full Kill (2x BB)'],
                  ['half', 'Half-Kill (1.5x BB)'],
                ].map(([val, lbl]) => (
                  <label key={val} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="clubKill"
                      checked={sgKillType === val}
                      onChange={() => setSgKillType(val)}
                      className="accent-emerald-500"
                    />
                    <span>{lbl}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* The 7-2 Game */}
            <div className="rounded-xl border border-slate-800 bg-[#0c0f14] p-4 space-y-3">
              <h4 className="text-sm font-semibold text-emerald-400">The 7-2 Game</h4>
              <p className="text-xs text-slate-400">
                If a player wins a pot holding 7-2 (or a listed mixed hand), every seated participant pays the bounty.
              </p>
              <div className="flex flex-wrap gap-4 text-xs text-slate-200">
                {[
                  ['off', 'Off'],
                  ['standard', 'Standard (7-2)'],
                  ['mixed', 'Mixed (custom hands)'],
                ].map(([val, lbl]) => (
                  <label key={val} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="club72Mode"
                      checked={sgSevenTwoMode === val}
                      onChange={() => setSgSevenTwoMode(val)}
                      className="accent-emerald-500"
                    />
                    <span>{lbl}</span>
                  </label>
                ))}
              </div>
              {sgSevenTwoMode === 'standard' && (
                <div>
                  <label className="text-xs text-slate-400 block mb-1">7-2 Bounty per Player</label>
                  <input
                    type="number"
                    step="any"
                    value={sgSevenTwoAmount}
                    onChange={(e) => setSgSevenTwoAmount(e.target.value)}
                    className="w-36 rounded-lg bg-[#12161f] border border-slate-700 px-3 py-1.5 text-sm font-mono text-white"
                  />
                </div>
              )}
              {sgSevenTwoMode === 'mixed' && (
                <div className="space-y-2">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-left text-slate-400">
                        <th className="pb-1 pr-2">Hand (e.g. 72, T3s, 5c 4d)</th>
                        <th className="pb-1 pr-2">Reward (BB)</th>
                        <th className="pb-1 w-16" />
                      </tr>
                    </thead>
                    <tbody>
                      {sgMixedRows.map((row, idx) => (
                        <tr key={idx}>
                          <td className="py-1 pr-2">
                            <input
                              type="text"
                              value={row.hand}
                              onChange={(e) =>
                                setSgMixedRows((prev) => prev.map((r, j) => (j === idx ? { ...r, hand: e.target.value } : r)))
                              }
                              onBlur={(e) =>
                                setSgMixedRows((prev) =>
                                  prev.map((r, j) => {
                                    if (j !== idx) return r;
                                    const untouched =
                                      Number(r.rewardBB) === defaultMixedRewardBB(r.hand) || Number(r.rewardBB) === 10;
                                    return untouched ? { ...r, rewardBB: defaultMixedRewardBB(e.target.value) } : r;
                                  })
                                )
                              }
                              placeholder="72"
                              className="w-full rounded-lg bg-[#12161f] border border-slate-700 px-2.5 py-1.5 text-white"
                            />
                          </td>
                          <td className="py-1 pr-2">
                            <input
                              type="number"
                              value={row.rewardBB}
                              onChange={(e) =>
                                setSgMixedRows((prev) => prev.map((r, j) => (j === idx ? { ...r, rewardBB: e.target.value } : r)))
                              }
                              className="w-24 rounded-lg bg-[#12161f] border border-slate-700 px-2.5 py-1.5 text-white font-mono"
                            />
                          </td>
                          <td className="py-1">
                            <button
                              type="button"
                              disabled={sgMixedRows.length <= 1}
                              onClick={() => setSgMixedRows((prev) => prev.filter((_, j) => j !== idx))}
                              className="px-2 py-1 rounded bg-slate-800 text-slate-300 disabled:opacity-40 cursor-pointer"
                            >
                              Remove
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <button
                    type="button"
                    onClick={() => setSgMixedRows((prev) => [...prev, { hand: '', rewardBB: 10 }])}
                    className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs cursor-pointer"
                  >
                    + Add hand
                  </button>
                </div>
              )}
            </div>

            {/* Stand Up / Nit Game with Start Nit Game button */}
            <div className="rounded-xl border border-slate-800 bg-[#0c0f14] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-semibold text-amber-400">Stand Up (Nit Game)</h4>
                  <div className="text-xs text-slate-400 mt-0.5">
                    Status:{' '}
                    <span className={cfg.sideGames?.standUp ? 'text-emerald-400 font-semibold' : 'text-slate-300 font-semibold'}>
                      {cfg.sideGames?.standUp ? 'Active' : 'Not Running'}
                    </span>
                  </div>
                </div>
                {cfg.sideGames?.standUp ? (
                  <button
                    type="button"
                    onClick={() => sendCommand({ type: 'update_side_games', sideGames: buildSideGamesPayload('end_nit') })}
                    className="px-3.5 py-1.5 rounded-lg bg-rose-950/80 hover:bg-rose-900 border border-rose-500/50 text-rose-200 text-xs font-bold cursor-pointer"
                  >
                    End Nit Game
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => sendCommand({ type: 'update_side_games', sideGames: buildSideGamesPayload('start_nit') })}
                    className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer"
                  >
                    Start Nit Game
                  </button>
                )}
              </div>
              <p className="text-xs text-slate-400">
                Players stand until winning a pot. Once one Nit remains and pays everyone else, the Nit Game ends automatically — click Start Nit Game again to run another round.
              </p>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Nit Penalty Amount (per player)</label>
                <input
                  type="number"
                  step="any"
                  value={sgStandUpPenalty}
                  onChange={(e) => setSgStandUpPenalty(e.target.value)}
                  className="w-36 rounded-lg bg-[#12161f] border border-slate-700 px-3 py-1.5 text-sm font-mono text-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSideGamesModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-xs font-semibold text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  sendCommand({ type: 'update_side_games', sideGames: buildSideGamesPayload() });
                  setSideGamesModalOpen(false);
                }}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white cursor-pointer"
              >
                Save Side Games
              </button>
            </div>
          </div>
        </div>
      )}

      {replayerState && (
        <HandReplayerModal
          hands={replayerState.hands}
          initialIndex={replayerState.initialIndex}
          onClose={() => setReplayerState(null)}
        />
      )}

      {leaksModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-sm">
          <div className="w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-800 bg-[#0b0e14] p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-slate-400">Club Table {room.code} Analytics</span>
              <button
                type="button"
                onClick={() => setLeaksModalOpen(false)}
                className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white cursor-pointer"
              >
                Close
              </button>
            </div>
            <LeakAnalyticsPanel
              clubHands={room.handHistory || []}
              defaultHeroName={viewerMember?.name || ''}
              title={`${cfg.name} — Leak Analytics`}
            />
          </div>
        </div>
      )}
    </div>
  );
}
