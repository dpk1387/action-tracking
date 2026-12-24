import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogIn, LogOut, Play, Clock, Users, Spade, Trash2, Trophy, FolderOpen, Calendar, Eye, Zap, Flame, ChevronRight, Smartphone, History, Bot, Layers, Calculator, BookOpen, Globe, Activity, Sparkles, Wallet, Award, Crosshair, X } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { money, VARIANTS, formatSessionName } from '@/lib/poker';
import { discardSavedSession, discardAllSavedSessions, getShareCode } from '@/lib/liveSync';
import { db } from '@/api/base44Client';
import { mttStore } from '@/lib/mttStore';
import {
  getCompletedSessions,
  deleteCompletedSession,
  subscribeCompletedSessions,
} from '@/lib/completedSessionsStore';
import {
  getHandHistories,
  deleteHandHistory,
  clearAllHandHistories,
  subscribeHandHistories,
} from '@/lib/handHistoriesStore';
import TournamentManagerModal from '@/components/poker/TournamentManagerModal';
import CompletedSessionModal from '@/components/poker/CompletedSessionModal';
import BotsSessionModal from '@/components/poker/BotsSessionModal';
import { getBotsSessions, deleteBotsSession, subscribeBotsSessions, formatBotsSessionTitle } from '@/lib/botsSessionsStore';

export default function StartScreen({ onNewSession, onResumeSession, savedGuestSession, savedGuestUpdatedAt, onDismissGuest }) {
  const { user, isAuthenticated, isLoadingAuth, logout } = useAuth();
  const navigate = useNavigate();
  const [sessions, setSessions] = useState([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [listError, setListError] = useState('');
  const [deletingCode, setDeletingCode] = useState(null);
  const [showDegenModal, setShowDegenModal] = useState(false);
  const [showMultiplayerModal, setShowMultiplayerModal] = useState(false);
  const [showGoModal, setShowGoModal] = useState(false);
  const [degenCategory, setDegenCategory] = useState(null);
  const [showDirectorTournamentsModal, setShowDirectorTournamentsModal] = useState(false);
  const [activeTournaments, setActiveTournaments] = useState(() => mttStore.getTournaments().filter((t) => t.active));

  // Tabs for Saved Sessions section: 'in_progress' | 'completed' | 'bots'
  const [sessionTab, setSessionTab] = useState('in_progress');
  const [completedList, setCompletedList] = useState(() => getCompletedSessions());
  const [viewingCompleted, setViewingCompleted] = useState(null);
  const [handHistoriesList, setHandHistoriesList] = useState(() => getHandHistories());
  const [botsSessions, setBotsSessions] = useState(() => getBotsSessions());
  const [viewingBotsSession, setViewingBotsSession] = useState(null);
  const [viewingHandHistory, setViewingHandHistory] = useState(null);
  // One shared in-app confirmation for destructive actions (window.confirm is blocked in some shells)
  const [pendingConfirm, setPendingConfirm] = useState(null);

  const degenVariants = [
    { key: 'second_best', title: '2nd Best', desc: '2nd best hand AT SHOWDOWN wins the pot.' },
    { key: 'win_button', title: 'Win the Button', desc: 'The winner of each hand takes the Button position for the next hand.' },
    { key: 'deuces_wild', title: 'Deuces Wild', desc: 'All 2s are wild! Dealt 22 forces instant reveal, redeal, and collects blinds/antes.' },
    { key: 'indian_poker', title: 'Indian Poker', desc: '1 card held to the forehead facing outward, single betting round, highest card wins.' },
  ];

  // Variants that share a theme live behind one card with its own submenu.
  const degenCategories = [
    {
      key: 'more_cards',
      title: 'More Cards',
      desc: 'Variants that deal more than 5 community cards.',
      variants: [
        { key: 'three_two_one', title: '3-2-1', desc: '3 flop cards, 2 turn cards, 1 river card.' },
        { key: 'ocean', title: 'Ocean', desc: 'After river betting, 6th street (Ocean) is dealt with one more betting round.' },
        { key: 'red_river', title: 'Red River', desc: 'If river card is red (♦/♥), deal another river card after betting until a black card (♠/♣) lands.' },
      ],
    },
    {
      key: 'bomb_pots',
      title: 'Bomb Pots',
      desc: 'Every hand is a bomb pot — everyone pays an ante and sees the flop right away.',
      variants: [
        { key: 'bomb_pot', title: 'Bomb Pot', desc: 'Every hand is a bomb pot. Fixed ante in cash; increasing antes in tournaments.' },
        { key: 'double_board_bomb_pot', title: 'Double Board Bomb Pot', desc: 'Every hand is a double-board bomb pot with two community boards.' },
      ],
    },
    {
      key: 'extra_info',
      title: 'Extra Information',
      desc: "Games that put cards on the table you would not normally see.",
      variants: [
        { key: 'showtime', title: "Naked Hold 'Em", desc: 'All folded cards are shown face up and factored into equity.' },
        { key: 'pirate_poker', title: 'Pirate Poker', desc: 'When you are dealt your hole cards you must expose one of them to the table.' },
      ],
    },
    {
      key: 'mandatory_action',
      title: 'Mandatory Action',
      desc: 'Calling and limping are banned until enough aggression has happened.',
      variants: [
        { key: 'mandatory_3bet', title: 'Mandatory 3-Bet', desc: 'Preflop flat calling/limping is prohibited until a 3-bet occurs.' },
        { key: 'mandatory_raise', title: 'Mandatory Raise', desc: 'On every street you must raise rather than call or limp until a raise has occurred.' },
      ],
    },
    {
      key: 'all_in_or_fold',
      title: 'All-In or Fold',
      desc: 'Tiny stacks. Preflop you can only all-in or fold — no postflop play once you are in.',
      variants: [
        { key: 'nlh_aof', title: 'NLH AoF', desc: 'Everyone starts with a tiny stack. Preflop: all-in or fold only, then the board is dealt out.' },
        { key: 'plo_aof', title: 'PLO AoF', desc: 'Everyone starts with a tiny stack. Preflop: all-in or fold only, then the board is dealt out.' },
      ],
    },
  ];
  const degenVariantCount = degenVariants.length + degenCategories.reduce((n, c) => n + c.variants.length, 0);

  useEffect(() => {
    setActiveTournaments(mttStore.getTournaments().filter((t) => t.active));
    const unsub = mttStore.subscribe(() => {
      setActiveTournaments(mttStore.getTournaments().filter((t) => t.active));
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    setCompletedList(getCompletedSessions());
    const unsub = subscribeCompletedSessions(() => {
      setCompletedList(getCompletedSessions());
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    setHandHistoriesList(getHandHistories());
    const unsub = subscribeHandHistories(() => {
      setHandHistoriesList(getHandHistories());
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    setBotsSessions(getBotsSessions());
    const unsub = subscribeBotsSessions(() => {
      setBotsSessions(getBotsSessions());
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    setLoadingSessions(true);
    setListError('');
    db.functions.invoke('listSavedSessions', {})
      .then((res) => {
        const data = res?.data || res || {};
        setSessions(data.sessions || []);
      })
      .catch(() => setListError('Could not load saved sessions.'))
      .finally(() => setLoadingSessions(false));
  }, [isAuthenticated, savedGuestSession]);

  const handleDeleteSaved = async (shareCode, e) => {
    e.stopPropagation();
    if (deletingCode) return;
    setDeletingCode(shareCode);
    try {
      await discardSavedSession(shareCode);
      setSessions((prev) => prev.filter((s) => s.shareCode !== shareCode && s.id !== shareCode));
    } catch {
      setListError('Could not delete session.');
    } finally {
      setDeletingCode(null);
    }
  };

  const handleDeleteCompleted = (id, e) => {
    if (e) e.stopPropagation();
    const target = completedList.find((cs) => cs.id === id);
    setPendingConfirm({
      title: 'Delete completed game?',
      message: `"${target?.sessionName || 'This game'}" and its hand history will be permanently deleted.`,
      confirmLabel: 'Delete game',
      onConfirm: () => deleteCompletedSession(id),
    });
  };

  const handleDeleteHandHistory = (id, e) => {
    if (e) e.stopPropagation();
    deleteHandHistory(id);
  };

  const handleClearAllHandHistories = () => {
    setPendingConfirm({
      title: 'Clear all hand histories?',
      message: `All ${handHistoriesList.length} saved hand histor${handHistoriesList.length === 1 ? 'y' : 'ies'} will be permanently deleted.`,
      confirmLabel: 'Clear all',
      onConfirm: () => clearAllHandHistories(),
    });
  };

  const handleClearAllActive = () => {
    setPendingConfirm({
      title: 'Clear all in-progress sessions?',
      message: `All ${sessions.length} in-progress saved session${sessions.length === 1 ? '' : 's'} will be deleted. Complete games, bot games, and hand histories are untouched.`,
      confirmLabel: 'Clear all',
      onConfirm: async () => {
        setLoadingSessions(true);
        try {
          await discardAllSavedSessions();
          setSessions([]);
        } catch {
          setListError('Could not clear active sessions.');
        } finally {
          setLoadingSessions(false);
        }
      },
    });
  };

  const handleClearAllBots = () => {
    setPendingConfirm({
      title: 'Clear all bot games?',
      message: `All ${botsSessions.length} saved Play Bots game${botsSessions.length === 1 ? '' : 's'} and their hand histories will be permanently deleted.`,
      confirmLabel: 'Clear all',
      onConfirm: () => {
        botsSessions.forEach((b) => deleteBotsSession(b.id));
        setBotsSessions(getBotsSessions());
      },
    });
  };

  const login = () => { db.auth.redirectToLogin(window.location.href); };

  // Every variant the GO engine can deal (see goModeSupported in poker.js).
  const goVariants = [
    { key: 'nlh', title: 'No-Limit Hold\u2019em', gameType: 'nl', desc: 'The standard game. 2 hole cards.' },
    { key: 'plo', title: 'PLO4', gameType: 'pl', desc: '4 hole cards, must use exactly 2.' },
    { key: 'plo5', title: 'PLO5', gameType: 'pl', desc: '5 hole cards. More draws, more action.' },
    { key: 'plo6', title: 'PLO6', gameType: 'pl', desc: '6 hole cards. Maximum wrap chaos.' },
    { key: 'plo8', title: 'PLO8 (Hi/Lo)', gameType: 'pl', desc: 'Pot split between the best high and the best qualifying low.' },
    { key: 'short_deck', title: 'Short Deck (6+)', gameType: 'nl', desc: '36-card deck, 2s\u20135s removed. Low straight beats trips.' },
    { key: 'pineapple', title: 'Pineapple', gameType: 'nl', desc: '3 hole cards, discard 1 before the flop.' },
    { key: 'crazy_pineapple', title: 'Crazy Pineapple', gameType: 'nl', desc: '3 hole cards, discard 1 after the flop betting round.' },
    { key: 'lazy_pineapple', title: 'Lazy Pineapple', gameType: 'nl', desc: '3 hole cards, discard 1 on the river.' },
    { key: 'super_holdem', title: "Super Hold\u2019em", gameType: 'nl', desc: '3 hole cards; may use any two, one or all three.' },
  ];

  const handleLaunchTracker = () => {
    setShowDegenModal(false);
    setShowMultiplayerModal(false);
    setShowGoModal(false);
    setDegenCategory(null);
    onNewSession();
  };

  const handleLaunchGoVariant = (v) => {
    setShowGoModal(false);
    setShowMultiplayerModal(false);
    onNewSession({ isGoMode: true, variant: v.key, gameType: v.gameType });
  };

  const handleLaunchDegen = (variantKey) => {
    setShowDegenModal(false);
    setDegenCategory(null);
    onNewSession({ variant: variantKey });
  };

  const firstName = useMemo(() => {
    const full = String(user?.first_name || user?.firstName || user?.displayName || user?.full_name || user?.name || '').trim();
    if (!full || full.toLowerCase() === 'poker player') return 'Poker Player';
    const token = full.split(/\s+/)[0];
    return token ? token.charAt(0).toUpperCase() + token.slice(1) : 'Poker Player';
  }, [user]);

  if (isLoadingAuth) {
    return (
      <div className="min-h-screen bg-[#121417] flex items-center justify-center p-6">
        <div className="w-8 h-8 border-4 border-[#2a2f37] border-t-slate-400 rounded-full animate-spin" />
      </div>
    );
  }

  const hasGuestSaved = Boolean(savedGuestSession?.hand);
  const currentShareCode = getShareCode();
  const visibleSessions = hasGuestSaved && currentShareCode
    ? sessions.filter((s) => s.shareCode !== currentShareCode)
    : sessions;
  const botsInProgress = botsSessions.filter((s) => s.status === 'in_progress');
  const botsCompleted = botsSessions.filter((s) => s.status === 'complete');
  const totalInProgressCount = visibleSessions.length + activeTournaments.length + (hasGuestSaved ? 1 : 0);

  return (
    <div className="min-h-screen bg-[#121417] flex items-center justify-center p-4 sm:p-6 relative">
      <div className="w-full max-w-4xl">
        {/* Header with Brand, Bankroll/Sync, Docs, and Sign Out */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6 pb-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center shrink-0">
              <Spade size={22} className="text-emerald-400" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-white leading-tight">
                {isAuthenticated ? `Welcome back, ${firstName}` : 'Poker Command Center'}
              </h1>
              <p className="text-xs text-slate-400 mt-0.5">
                Pick your lane — live table hosting, multiplayer &amp; GO Mode, solo practice, or bankroll tracking.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => navigate('/bankroll')}
              className="px-3 py-1.5 rounded-xl bg-emerald-950/60 hover:bg-emerald-900/70 border border-emerald-500/40 text-emerald-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
              title="Open unified Bankroll & ROI Profile"
            >
              <Wallet size={13} className="text-emerald-400" /> Bankroll
            </button>
            <a
              href="https://poker.mintlify.site"
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              title="Open documentation"
            >
              <BookOpen size={13} className="text-sky-400" /> Docs
            </a>

            {isAuthenticated ? (
              <button
                type="button"
                onClick={() => logout()}
                className="px-3 py-1.5 rounded-xl bg-rose-950/60 hover:bg-rose-900/80 border border-rose-800/50 text-rose-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 shadow whitespace-nowrap"
                title="Sign out of your account"
              >
                <LogOut size={13} /> Sign out
              </button>
            ) : (
              <button
                type="button"
                onClick={login}
                className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
              >
                <LogIn size={13} /> Sign in
              </button>
            )}
          </div>
        </div>

        {/* Four Clear Mode Lanes */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 mb-6">
          {/* Lane 1: Live Home-Game Host */}
          <div className="rounded-2xl border border-emerald-500/30 bg-[#161c1a] p-4 flex flex-col gap-2.5 shadow-lg">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] uppercase tracking-wider font-black text-emerald-400">Live Table Host</div>
                <div className="text-xs text-slate-400">Run a physical table, broadcast TV &amp; clock</div>
              </div>
              <Spade size={16} className="text-emerald-400/70" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={handleLaunchTracker}
                className="rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/45 text-white py-2.5 px-3 flex items-center justify-between gap-1.5 cursor-pointer transition-colors text-left"
              >
                <span>
                  <span className="block text-xs font-bold">Action Tracker</span>
                  <span className="block text-[10px] text-emerald-200/75">Cash &amp; Tourney</span>
                </span>
                <Spade size={14} className="text-emerald-300 shrink-0" />
              </button>
              <button
                type="button"
                onClick={() => { setShowDegenModal(true); setDegenCategory(null); }}
                className="rounded-xl bg-amber-950/35 hover:bg-amber-900/45 border border-amber-500/45 text-white py-2.5 px-3 flex items-center justify-between gap-1.5 cursor-pointer transition-colors text-left"
              >
                <span>
                  <span className="block text-xs font-bold text-amber-100">Degen Variants</span>
                  <span className="block text-[10px] text-amber-300/80">{degenVariantCount} NLH Rules</span>
                </span>
                <Flame size={14} className="text-amber-400 shrink-0" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const list = mttStore.getTournaments().filter((t) => t.active);
                  if (list.length > 0) setShowDirectorTournamentsModal(true);
                  else navigate('/director');
                }}
                className="rounded-xl bg-[#1a1d22] hover:bg-slate-800 border border-[#2a2f37] text-white py-2.5 px-3 flex items-center justify-between gap-1.5 cursor-pointer transition-colors text-left"
              >
                <span>
                  <span className="block text-xs font-bold">Director</span>
                  <span className="block text-[10px] text-amber-300/80">Clock &amp; Payouts</span>
                </span>
                <Trophy size={14} className="text-amber-400 shrink-0" />
              </button>
            </div>
          </div>

          {/* Lane 2: Multiplayer & GO Mode */}
          <div className="rounded-2xl border border-sky-500/30 bg-[#141a24] p-4 flex flex-col gap-2.5 shadow-lg">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] uppercase tracking-wider font-black text-sky-400">Multiplayer</div>
                <div className="text-xs text-slate-400">Online club rooms, MTTs, leagues &amp; 1-device GO Mode</div>
              </div>
              <Globe size={16} className="text-sky-400/70" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setShowMultiplayerModal(true)}
                className="rounded-xl bg-sky-600/20 hover:bg-sky-600/30 border border-sky-500/45 text-white py-2.5 px-3 flex items-center justify-between gap-1.5 cursor-pointer transition-colors text-left"
              >
                <span>
                  <span className="block text-xs font-bold">Multiplayer</span>
                  <span className="block text-[10px] text-sky-200/75">Tables, MTTs &amp; Leagues</span>
                </span>
                <Globe size={14} className="text-sky-300 shrink-0" />
              </button>
              <button
                type="button"
                onClick={() => setShowGoModal(true)}
                className="rounded-xl bg-amber-950/35 hover:bg-amber-900/45 border border-amber-500/45 text-white py-2.5 px-3 flex items-center justify-between gap-1.5 cursor-pointer transition-colors text-left"
              >
                <span>
                  <span className="block text-xs font-bold text-amber-100">GO Mode</span>
                  <span className="block text-[10px] text-amber-300/80">1-Device Pass &amp; Play</span>
                </span>
                <Smartphone size={14} className="text-amber-400 shrink-0" />
              </button>
            </div>
          </div>

          {/* Lane 3: Solo Practice & Study */}
          <div className="rounded-2xl border border-indigo-500/30 bg-[#181722] p-4 flex flex-col gap-2.5 shadow-lg">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] uppercase tracking-wider font-black text-indigo-300">Solo &amp; Study</div>
                <div className="text-xs text-slate-400">Practice spots, custom bots &amp; preflop ranges</div>
              </div>
              <Bot size={16} className="text-indigo-300/70" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => navigate('/bots')}
                className="rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/45 text-white py-2.5 px-3 flex items-center justify-between gap-1.5 cursor-pointer transition-colors text-left"
              >
                <span>
                  <span className="block text-xs font-bold">Play Bots</span>
                  <span className="block text-[10px] text-indigo-200/75">Custom Profiles &amp; Leaks</span>
                </span>
                <Bot size={14} className="text-indigo-300 shrink-0" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/trainer')}
                className="rounded-xl bg-[#1a1d22] hover:bg-slate-800 border border-[#2a2f37] text-white py-2.5 px-3 flex items-center justify-between gap-1.5 cursor-pointer transition-colors text-left"
              >
                <span>
                  <span className="block text-xs font-bold">Range Trainer</span>
                  <span className="block text-[10px] text-slate-400">GTO Charts &amp; Drills</span>
                </span>
                <Crosshair size={14} className="text-sky-300 shrink-0" />
              </button>
            </div>
          </div>

          {/* Lane 4: Bankroll & Tools */}
          <div className="rounded-2xl border border-amber-500/30 bg-[#1b1915] p-4 flex flex-col gap-2.5 shadow-lg">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] uppercase tracking-wider font-black text-amber-300">Bankroll &amp; Tools</div>
                <div className="text-xs text-slate-400">Cross-device profit curve, ROI &amp; poker math</div>
              </div>
              <Wallet size={16} className="text-amber-300/70" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => navigate('/bankroll')}
                className="rounded-xl bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/45 text-white py-2.5 px-3 flex items-center justify-between gap-1.5 cursor-pointer transition-colors text-left"
              >
                <span>
                  <span className="block text-xs font-bold">Bankroll &amp; ROI</span>
                  <span className="block text-[10px] text-amber-200/75">Profit Curve &amp; Sync</span>
                </span>
                <Wallet size={14} className="text-amber-300 shrink-0" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/calculators')}
                className="rounded-xl bg-[#1a1d22] hover:bg-slate-800 border border-[#2a2f37] text-white py-2.5 px-3 flex items-center justify-between gap-1.5 cursor-pointer transition-colors text-left"
              >
                <span>
                  <span className="block text-xs font-bold">Calculators</span>
                  <span className="block text-[10px] text-slate-400">ICM, Equity &amp; Odds</span>
                </span>
                <Calculator size={14} className="text-emerald-400 shrink-0" />
              </button>
            </div>
          </div>
        </div>

        {/* Saved Sessions Section with Tabs */}
        <div className="rounded-xl border border-[#2a2f37] bg-[#1a1d22] p-4 shadow-xl">
          {/* Segmented Control Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-[#2a2f37]">
            <div className="flex flex-wrap items-center gap-1 bg-[#121417] p-1 rounded-lg border border-[#2a2f37]">
              <button
                type="button"
                onClick={() => setSessionTab('in_progress')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
                  sessionTab === 'in_progress'
                    ? 'bg-[#2a2f37] text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Clock size={13} /> In Progress {totalInProgressCount > 0 ? `(${totalInProgressCount})` : ''}
              </button>
              <button
                type="button"
                onClick={() => setSessionTab('completed')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
                  sessionTab === 'completed'
                    ? 'bg-[#2a2f37] text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <FolderOpen size={13} /> Complete Games {completedList.length > 0 ? `(${completedList.length})` : ''}
              </button>
              <button
                type="button"
                onClick={() => setSessionTab('bots')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
                  sessionTab === 'bots'
                    ? 'bg-[#2a2f37] text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Bot size={13} /> Bot Games {botsSessions.length > 0 ? `(${botsSessions.length})` : ''}
              </button>
            </div>

            {sessionTab === 'in_progress' && sessions.length > 0 && (
              <button
                type="button"
                onClick={handleClearAllActive}
                className="text-[11px] text-rose-400 hover:text-rose-300 flex items-center gap-1 cursor-pointer"
                title="Delete all in-progress saved sessions"
              >
                <Trash2 size={12} /> Clear all
              </button>
            )}

            {sessionTab === 'bots' && botsSessions.length > 0 && (
              <button
                type="button"
                onClick={handleClearAllBots}
                className="text-[11px] text-rose-400 hover:text-rose-300 flex items-center gap-1 cursor-pointer"
                title="Delete all saved bot games"
              >
                <Trash2 size={12} /> Clear all
              </button>
            )}

          </div>

          {/* TAB 1: IN PROGRESS SESSIONS */}
          {sessionTab === 'in_progress' && (
            <div className="space-y-2.5">
              {/* Active Tournament Director Sessions listed cleanly down here */}
              {activeTournaments.map((t) => (
                <div
                  key={`mtt_${t.id}`}
                  className="rounded-lg border border-amber-500/40 bg-[#1e2227] hover:bg-[#242a30] p-3.5 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <Trophy size={15} className="text-amber-400 shrink-0" />
                      <span className="text-sm font-bold text-white truncate">{t.name}</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-950 border border-amber-500/40 text-amber-300 uppercase">
                        Tournament Director
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 flex items-center gap-3 flex-wrap">
                      <span>{t.remainingPlayers} / {t.totalPlayers} Players</span>
                      <span>Level {t.levelNumber || (t.level + 1)} {t.blindsText ? `(${t.blindsText})` : ''}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        mttStore.switchTournament(t.id);
                        navigate('/director');
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold cursor-pointer transition-colors shadow"
                    >
                      Resume
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        mttStore.deleteTournament(t.id);
                        setActiveTournaments(mttStore.getTournaments().filter((item) => item.active));
                      }}
                      title="Delete tournament session"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}

              {/* Local Saved Guest / In-Progress Tracker Session */}
              {hasGuestSaved && (
                <div className="rounded-lg border border-emerald-500/40 bg-[#1e2227] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <Spade size={15} className="text-emerald-400 shrink-0" />
                      <span className="text-sm font-bold text-white truncate">
                        {formatSessionName(savedGuestSession.hand)}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-950 border border-emerald-500/40 text-emerald-300 uppercase">
                        {savedGuestSession.hand?.mode === 'tournament' ? 'Tournament Tracker' : 'Cash Tracker'}
                      </span>
                    </div>
                    {savedGuestUpdatedAt && (
                      <div className="text-xs text-slate-400">
                        Last saved: {new Date(savedGuestUpdatedAt).toLocaleString()}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onResumeSession(null)}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer transition-colors shadow"
                    >
                      Resume
                    </button>
                    <button
                      type="button"
                      onClick={onDismissGuest}
                      title="Discard session"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              )}

              {/* Cloud / Local Saved Sessions */}
              {loadingSessions ? (
                <div className="text-sm text-slate-400 py-6 text-center">Loading sessions...</div>
              ) : listError ? (
                <div className="text-sm text-rose-400 py-4">{listError}</div>
              ) : (visibleSessions.length === 0 && !hasGuestSaved && activeTournaments.length === 0) ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  {isAuthenticated
                    ? 'No in-progress sessions saved.'
                    : 'No local in-progress sessions. Sign in to sync cloud sessions across devices.'}
                </div>
              ) : (
                visibleSessions.map((s) => (
                  <div
                    key={s.shareCode || s.id}
                    className="group relative rounded-lg border border-[#2a2f37] bg-[#1e2227] hover:bg-[#242a30] hover:border-[#4a5a4a] p-3.5 transition-colors"
                  >
                    <button
                      onClick={() => {
                        if (s.isDirector) {
                          navigate(`/director?code=${encodeURIComponent(s.shareCode || s.id)}`);
                        } else {
                          onResumeSession(s.shareCode);
                        }
                      }}
                      className="w-full text-left cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0 pr-8">
                          <div className="text-sm font-semibold text-white truncate flex items-center gap-1.5 mb-0.5">
                            {s.isDirector ? <Trophy size={14} className="text-amber-400 shrink-0" /> : <Spade size={14} className="text-emerald-400 shrink-0" />}
                            <span>{s.isDirector ? (s.tournamentName || 'Tournament Director') : (s.bombPot ? `${s.variant === 'plo6' ? 'PLO6' : (VARIANTS[s.variant]?.label || "Hold'em")} Bomb Pot - Hand #${s.handNumber}` : `${VARIANTS[s.variant]?.label || "Hold'em"} - Hand #${s.handNumber}`)}</span>
                          </div>
                          <div className="text-xs text-slate-400">
                            {s.isDirector
                              ? `Tournament Director – Level ${s.currentLevel || 1} (${s.remainingPlayers ?? 0} / ${s.totalPlayers ?? 0} players)`
                              : `${s.mode === 'cash' ? 'Cash' : 'Tournament'} – Blinds ${s.mode === 'tournament' ? `${s.smallBlind} / ${s.bigBlind}` : `${money(s.smallBlind, s.currency)} / ${money(s.bigBlind, s.currency)}`}`}
                          </div>
                          <div className="flex items-center gap-1.5 mt-1 text-xs text-slate-500">
                            <Users size={12} />
                            <span className="truncate">{s.isDirector ? ((s.playerNames?.length > 10 || s.totalPlayers > 10) ? `${s.playerNames?.length || s.totalPlayers} players` : (s.playerNames?.join(', ') || `${s.totalPlayers || 0} players`)) : (s.playerNames?.join(', ') || 'No players')}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-slate-500 shrink-0 text-right">
                          <Clock size={12} />
                          <span>{s.updatedAt ? new Date(s.updatedAt).toLocaleDateString() : ''}</span>
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteSaved(s.shareCode || s.id, e)}
                      disabled={deletingCode === (s.shareCode || s.id)}
                      title="Delete session"
                      className="absolute top-3 right-3 p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-[#2a2f37] transition-colors disabled:opacity-40 cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 2: COMPLETE GAMES */}
          {sessionTab === 'completed' && (
            <div className="space-y-2.5">
              {completedList.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  No completed games saved yet. When you end a game, save it to view its history, leak finder, and AI coach report here.
                </div>
              ) : (
                completedList.map((cs) => (
                  <div
                    key={cs.id}
                    onClick={() => setViewingCompleted({ session: cs, initialView: 'hands' })}
                    className="group relative rounded-lg border border-[#2a2f37] bg-[#1e2227] hover:bg-[#242a30] hover:border-emerald-500/50 p-3.5 transition-colors cursor-pointer"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 pr-10">
                        <div className="text-sm font-bold text-white truncate flex items-center gap-2 mb-1">
                          {cs.mode === 'tournament' ? (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-950 border border-amber-500/40 text-amber-300 uppercase">
                              Tournament
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-950 border border-emerald-500/40 text-emerald-300 uppercase">
                              Cash
                            </span>
                          )}
                          <span className="truncate">{cs.sessionName || 'Completed Game'}</span>
                        </div>

                        <div className="text-xs text-slate-400 flex items-center gap-3 flex-wrap">
                          <span className="flex items-center gap-1 text-slate-300 font-semibold">
                            <FolderOpen size={12} className="text-emerald-400" />
                            {cs.hands?.length || cs.handCount || 0} Hands Recorded
                          </span>
                          {cs.completedAt && (
                            <span className="flex items-center gap-1 text-slate-500">
                              <Calendar size={12} /> {new Date(cs.completedAt).toLocaleDateString()}
                            </span>
                          )}
                        </div>

                        {cs.playerNames && cs.playerNames.length > 0 && (
                          <div className="flex items-center gap-1.5 mt-1.5 text-xs text-slate-500 truncate">
                            <Users size={12} className="shrink-0" />
                            <span className="truncate">{cs.playerNames.join(', ')}</span>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap shrink-0 sm:pr-7">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setViewingCompleted({ session: cs, initialView: 'leaks' });
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-[#151b23] hover:bg-[#1f2937] border border-slate-700 text-emerald-300 text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Activity size={13} /> Leaks
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setViewingCompleted({ session: cs, initialView: 'coach' });
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-indigo-950/80 hover:bg-indigo-900 border border-indigo-500/50 text-indigo-200 text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Sparkles size={13} /> AI Coach
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setViewingCompleted({ session: cs, initialView: 'hands' });
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-600/50 text-emerald-300 text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Eye size={13} /> History
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => handleDeleteCompleted(cs.id, e)}
                      title="Delete completed game"
                      className="absolute top-3 right-3 p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-[#2a2f37] transition-colors cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 3: BOT GAMES */}
          {sessionTab === 'bots' && (
            <div className="space-y-2.5">
              {botsSessions.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  No bot games saved yet. Start a Play Bots game to track your stats, leak finder, and AI coach reports here.
                </div>
              ) : (
                <>
                  {botsInProgress.map((b) => (
                    <div
                      key={b.id}
                      className="rounded-lg border border-sky-500/40 bg-[#1e2227] hover:bg-[#242a30] p-3.5 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow"
                    >
                      <button
                        type="button"
                        onClick={() => navigate(`/bots?s=${encodeURIComponent(b.id)}`)}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <Bot size={15} className="text-sky-400 shrink-0" />
                          <span className="text-sm font-bold text-white truncate">
                            {b.sessionName ? `${b.sessionName} — ` : ''}Play Bots — {b.setup?.seats === 2 ? 'Heads-up' : `${b.setup?.seats || '—'}-max`} {b.setup?.difficulty ? b.setup.difficulty[0].toUpperCase() + b.setup.difficulty.slice(1) : ''}
                          </span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-950 border border-sky-500/40 text-sky-300 uppercase">
                            In Progress
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 flex items-center gap-3 flex-wrap">
                          <span>Hand #{b.handNumber || 1}</span>
                          {b.levelLabel && <span>Blinds {b.levelLabel}</span>}
                          <span>{b.handCount || 0} hands played</span>
                          {b.updatedAt && (
                            <span className="flex items-center gap-1 text-slate-500">
                              <Calendar size={12} /> {new Date(b.updatedAt).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                      </button>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => navigate(`/bots?s=${encodeURIComponent(b.id)}`)}
                          className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer transition-colors shadow"
                        >
                          Resume
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPendingConfirm({
                              title: 'Delete bot game?',
                              message: 'This saved Play Bots game and its recorded hands will be permanently deleted.',
                              confirmLabel: 'Delete',
                              onConfirm: () => {
                                deleteBotsSession(b.id);
                                setBotsSessions(getBotsSessions());
                              },
                            });
                          }}
                          title="Delete session"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                  {botsCompleted.map((b) => (
                    <div
                      key={b.id}
                      onClick={() => setViewingBotsSession({ session: b, initialView: 'stats' })}
                      className="group relative rounded-lg border border-[#2a2f37] bg-[#1e2227] hover:bg-[#242a30] hover:border-sky-500/50 p-3.5 transition-colors cursor-pointer"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0 pr-10">
                          <div className="text-sm font-bold text-white truncate flex items-center gap-2 mb-1">
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-950 border border-emerald-500/40 text-emerald-300 uppercase">Complete</span>
                            <span className="truncate">
                              {formatBotsSessionTitle(b)}
                            </span>
                          </div>
                          <div className="text-xs text-slate-400 flex items-center gap-3 flex-wrap">
                            <span className="flex items-center gap-1 text-slate-300 font-semibold">
                              <FolderOpen size={12} className="text-sky-400" />
                              {b.handCount || b.handRecords?.length || 0} Hands Recorded
                            </span>
                            {b.updatedAt && (
                              <span className="flex items-center gap-1 text-slate-500">
                                <Calendar size={12} /> {new Date(b.updatedAt).toLocaleDateString()}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap shrink-0 sm:pr-7">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setViewingBotsSession({ session: b, initialView: 'leaks' });
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-[#151b23] hover:bg-[#1f2937] border border-slate-700 text-emerald-300 text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <Activity size={13} /> Leaks
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setViewingBotsSession({ session: b, initialView: 'coach' });
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-indigo-950/80 hover:bg-indigo-900 border border-indigo-500/50 text-indigo-200 text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <Sparkles size={13} /> AI Coach
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setViewingBotsSession({ session: b, initialView: 'stats' });
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-sky-950/80 hover:bg-sky-900 border border-sky-600/50 text-sky-300 text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <Eye size={13} /> Stats
                          </button>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPendingConfirm({
                            title: 'Delete bot game',
                            message: 'This completed Play Bots game, its stats, and its hand history will be permanently deleted.',
                            confirmLabel: 'Delete',
                            onConfirm: () => {
                              deleteBotsSession(b.id);
                              setBotsSessions(getBotsSessions());
                            },
                          });
                        }}
                        title="Delete bot game"
                        className="absolute top-3 right-3 p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-[#2a2f37] transition-colors cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </>
              )}
            </div>
          )}

        </div>
      </div>

      {/* Multiplayer Hub Modal (Tables, MTTs, Leagues) */}
      {showMultiplayerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-[#12161f] border border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl p-6 text-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800 mb-5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-500/40 flex items-center justify-center text-sky-300 shrink-0">
                  <Globe size={18} />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-white">Multiplayer</h2>
                  <p className="text-xs text-slate-400">
                    Choose Club Tables, Multi-Table Tournaments, or Elo Leagues
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowMultiplayerModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3" data-testid="multiplayer-submenu">
              <div
                onClick={() => { setShowMultiplayerModal(false); navigate('/club'); }}
                className="p-4 rounded-xl bg-sky-950/40 hover:bg-sky-900/50 border border-sky-500/50 hover:border-sky-400 transition-all cursor-pointer group shadow-lg"
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-sky-500/20 border border-sky-500/40 flex items-center justify-center text-sky-300 group-hover:scale-105 transition-transform shrink-0">
                    <Globe size={20} />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-sky-100 group-hover:text-white transition-colors">
                        Club Tables
                      </span>
                      <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-500/30 flex items-center gap-1">
                        Online <ChevronRight size={12} />
                      </span>
                    </div>
                    <p className="text-xs text-sky-200/75 mt-1 leading-relaxed">
                      Host or join real-time cash and tournament tables with a 6-character code, voice/video chat, felt themes, reactions, and cashout settlement.
                    </p>
                  </div>
                </div>
              </div>

              <div
                onClick={() => { setShowMultiplayerModal(false); navigate('/club?tab=mtt'); }}
                className="p-4 rounded-xl bg-amber-950/35 hover:bg-amber-900/45 border border-amber-500/45 hover:border-amber-400 transition-all cursor-pointer group shadow-lg"
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-300 group-hover:scale-105 transition-transform shrink-0">
                    <Layers size={20} />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-amber-100 group-hover:text-white transition-colors">
                        MTTs
                      </span>
                      <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                        Club Events <ChevronRight size={12} />
                      </span>
                    </div>
                    <p className="text-xs text-amber-200/75 mt-1 leading-relaxed">
                      Run multi-table club tournaments with shared blind clocks, auto-balancing, custom payout ladders, and final-table ICM deals.
                    </p>
                  </div>
                </div>
              </div>

              <div
                onClick={() => { setShowMultiplayerModal(false); navigate('/club?tab=leagues'); }}
                className="p-4 rounded-xl bg-indigo-950/40 hover:bg-indigo-900/50 border border-indigo-500/45 hover:border-indigo-400 transition-all cursor-pointer group shadow-lg"
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center text-indigo-300 group-hover:scale-105 transition-transform shrink-0">
                    <Award size={20} />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-indigo-100 group-hover:text-white transition-colors">
                        Leagues
                      </span>
                      <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 flex items-center gap-1">
                        Elo &amp; Standings <ChevronRight size={12} />
                      </span>
                    </div>
                    <p className="text-xs text-indigo-200/75 mt-1 leading-relaxed">
                      Track club seasons, Elo ratings, leaderboard points, and results across tournaments and cash games.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-5 pt-4 border-t border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => setShowMultiplayerModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Standalone GO Mode Variant Modal */}
      {showGoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-[#12161f] border border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl p-6 text-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800 mb-5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-300 shrink-0">
                  <Smartphone size={18} />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-white">GO Mode (Deckless Pass &amp; Play)</h2>
                  <p className="text-xs text-slate-400">
                    Pick a variant to play together on one shared device
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGoModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-2.5" data-testid="go-variant-list">
              {goVariants.map((v) => (
                <div
                  key={v.key}
                  data-testid={`go-variant-${v.key}`}
                  onClick={() => handleLaunchGoVariant(v)}
                  className="p-3.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-700/80 hover:border-amber-500/60 transition-all cursor-pointer group"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-white group-hover:text-amber-300 flex items-center gap-2">
                      <Smartphone size={14} className="text-amber-400" />
                      {v.title}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-950 border border-amber-500/40 text-amber-300 uppercase">
                      GO
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">{v.desc}</p>
                </div>
              ))}
            </div>

            <div className="mt-5 pt-4 border-t border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGoModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Standalone Degen Variants Modal */}
      {showDegenModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-[#12161f] border border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl p-6 text-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800 mb-5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-300 shrink-0">
                  <Flame size={18} />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-white">
                    {degenCategory
                      ? degenCategories.find((c) => c.key === degenCategory)?.title || 'Degen Variants'
                      : 'Degen Variants (NLH)'}
                  </h2>
                  <p className="text-xs text-slate-400">
                    {degenCategory
                      ? degenCategories.find((c) => c.key === degenCategory)?.desc || "Pick a variant rule"
                      : "Pick a standalone No-Limit Hold'em variant rule"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => { setShowDegenModal(false); setDegenCategory(null); }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-2.5">
              {degenCategory && (
                <button
                  type="button"
                  onClick={() => setDegenCategory(null)}
                  className="text-xs text-amber-400 hover:text-amber-300 mb-2 font-semibold flex items-center gap-1 cursor-pointer"
                >
                  ← Back to Degen Variants
                </button>
              )}
              {degenCategory ? (
                degenCategories.filter((c) => c.key === degenCategory).map((cat) => cat.variants.map((v) => (
                  <div
                    key={v.key}
                    onClick={() => handleLaunchDegen(v.key)}
                    className="p-3.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-700/80 hover:border-amber-500/60 transition-all cursor-pointer group"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-white group-hover:text-amber-300 flex items-center gap-2">
                        <Zap size={14} className="text-amber-400" />
                        {v.title}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-950 border border-amber-500/40 text-amber-300 uppercase">
                        {cat.title}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">{v.desc}</p>
                  </div>
                )))
              ) : (
                <>
                  {degenVariants.map((v) => (
                    <div
                      key={v.key}
                      onClick={() => handleLaunchDegen(v.key)}
                      className="p-3.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-700/80 hover:border-amber-500/60 transition-all cursor-pointer group"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-white group-hover:text-amber-300 flex items-center gap-2">
                          <Zap size={14} className="text-amber-400" />
                          {v.title}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-950 border border-amber-500/40 text-amber-300 uppercase">
                          NLH Variant
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                        {v.desc}
                      </p>
                    </div>
                  ))}
                  {degenCategories.map((cat) => (
                    <div
                      key={cat.key}
                      data-testid={`degen-cat-${cat.key}`}
                      onClick={() => setDegenCategory(cat.key)}
                      className="p-3.5 rounded-xl bg-amber-950/40 hover:bg-amber-900/50 border border-amber-600/50 hover:border-amber-400 transition-all cursor-pointer group"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-amber-200 group-hover:text-amber-100 flex items-center gap-2">
                          <Layers size={14} className="text-amber-300" />
                          {cat.title}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-200 uppercase flex items-center gap-1">
                          {cat.variants.length} Games <ChevronRight size={10} />
                        </span>
                      </div>
                      <p className="text-xs text-amber-200/70 mt-1 leading-relaxed">{cat.desc}</p>
                    </div>
                  ))}
                </>
              )}
            </div>

            <div className="mt-5 pt-4 border-t border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => { setShowDegenModal(false); setDegenCategory(null); }}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tournament Director Multi-Tournament Manager Modal */}
      <TournamentManagerModal
        isOpen={showDirectorTournamentsModal}
        onClose={() => setShowDirectorTournamentsModal(false)}
        onSelectTournament={() => navigate('/director')}
        onStartNewTournament={() => navigate('/director?new=true')}
      />

      {/* Completed Game View Modal */}
      {viewingCompleted && (
        <CompletedSessionModal
          session={viewingCompleted.session || viewingCompleted}
          initialView={viewingCompleted.initialView || 'hands'}
          onClose={() => setViewingCompleted(null)}
          onDelete={(id) => {
            const target = viewingCompleted.session || viewingCompleted;
            setPendingConfirm({
              title: 'Delete completed game?',
              message: `"${target?.sessionName || 'This game'}" and its hand history will be permanently deleted.`,
              confirmLabel: 'Delete game',
              onConfirm: () => deleteCompletedSession(id),
            });
            setViewingCompleted(null);
          }}
        />
      )}

      {/* Hand History View Modal */}
      {viewingHandHistory && (
        <CompletedSessionModal
          session={viewingHandHistory}
          onClose={() => setViewingHandHistory(null)}
          onDelete={(id) => {
            deleteHandHistory(id);
            setViewingHandHistory(null);
          }}
        />
      )}

      {viewingBotsSession && (
        <BotsSessionModal
          session={viewingBotsSession.session || viewingBotsSession}
          initialView={viewingBotsSession.initialView || 'stats'}
          onClose={() => setViewingBotsSession(null)}
        />
      )}

      {/* Shared confirmation for destructive actions */}
      {pendingConfirm && (
        <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#1a1d22] border border-[#2a2f37] rounded-2xl p-5 max-w-sm w-full space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Trash2 size={16} className="text-rose-400" />
              {pendingConfirm.title}
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">{pendingConfirm.message}</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="px-3 py-1.5 rounded-lg bg-[#2a2f37] hover:bg-[#363c45] text-slate-200 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const action = pendingConfirm.onConfirm;
                  setPendingConfirm(null);
                  action?.();
                }}
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
              >
                {pendingConfirm.confirmLabel || 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
