import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Grid3x3,
  Target,
  Save,
  Plus,
  Trash2,
  Copy,
  Download,
  Upload,
  Sparkles,
  Flame,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RotateCcw,
  ChevronRight,
  Cloud,
  HardDrive,
  Dices,
  Layers,
  Scale,
  BookOpen,
} from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import {
  RANKS,
  ALL_HANDS,
  RANGE_CATEGORIES,
  POSITIONS,
  TABLE_SIZE_OPTIONS,
  STACK_DEPTH_OPTIONS,
  BUILTIN_GTO_CHARTS,
  PLO4_TIER_GUIDES,
  isShortDeckHand,
  getDefaultActionsForCategory,
  getHandIndex,
  getHandCombos,
  normalizeFreqEntry,
  paintCellFreq,
  compactGrid,
  computeRangeStats,
  parseRangeExpression,
  exportRangeExpression,
  fetchUserCustomRanges,
  saveCustomRange,
  deleteCustomRange,
  loadTrainerStats,
  saveTrainerStats,
  generateTrainerSpot,
  gradeTrainerDecision,
  generatePlo4Spot,
  gradePlo4Decision,
} from '@/lib/gtoRanges';
import {
  BOARD_TEXTURE_PRESETS,
  analyzeRangeVsRangeBoard,
  generatePostflopQuizSpot,
  gradePostflopQuizDecision,
} from '@/lib/postflopTrainer';

function buildCellGradient(freq, actions) {
  const ordered = [
    ...actions.filter((a) => a.id !== 'fold'),
    ...actions.filter((a) => a.id === 'fold'),
  ];
  const segments = [];
  let cursor = 0;
  for (const act of ordered) {
    const pct = freq[act.id] || 0;
    if (pct <= 0) continue;
    const end = Math.min(100, cursor + pct);
    segments.push(`${act.color} ${cursor}% ${end}%`);
    cursor = end;
  }
  if (cursor < 100) {
    segments.push(`#1a1d22 ${cursor}% 100%`);
  }
  if (segments.length === 0) return '#1a1d22';
  if (segments.length === 1) return segments[0].split(' ')[0];
  return `linear-gradient(to right, ${segments.join(', ')})`;
}

function RangeMatrix({
  grid,
  actions,
  interactive = false,
  shortDeck = false,
  highlightedHand = null,
  selectedHand = null,
  onPaintHand,
  onHoverHand,
  onSelectHand,
  compact = false,
}) {
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    if (!interactive) return undefined;
    const onUp = () => setIsDragging(false);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('touchend', onUp);
    return () => {
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('touchend', onUp);
    };
  }, [interactive]);

  return (
    <div
      className="select-none rounded-xl border border-[#2a2f37] bg-[#121417] p-1 sm:p-1.5"
      onMouseLeave={() => onHoverHand?.(null)}
    >
      <div
        className="grid gap-[2px]"
        style={{ gridTemplateColumns: 'repeat(13, minmax(0, 1fr))' }}
      >
        {Array.from({ length: 13 }).map((_, r) =>
          Array.from({ length: 13 }).map((__, c) => {
            const hand = getHandIndex(r, c);
            const disabledSD = shortDeck && !isShortDeckHand(hand);
            const freq = normalizeFreqEntry(disabledSD ? {} : grid?.[hand]);
            const bg = disabledSD ? '#0d1015' : buildCellGradient(freq, actions);
            const isHighlighted = !disabledSD && highlightedHand === hand;
            const isSelected = !disabledSD && selectedHand === hand;
            const isFoldOnly = freq.fold >= 100;

            return (
              <button
                key={hand}
                type="button"
                disabled={disabledSD}
                onMouseDown={(e) => {
                  if (disabledSD) return;
                  e.preventDefault();
                  onSelectHand?.(hand);
                  if (interactive) {
                    setIsDragging(true);
                    onPaintHand?.(hand);
                  }
                }}
                onMouseEnter={() => {
                  if (disabledSD) return;
                  onHoverHand?.(hand);
                  if (interactive && isDragging) {
                    onPaintHand?.(hand);
                  }
                }}
                onClick={() => {
                  if (!disabledSD) onSelectHand?.(hand);
                }}
                style={{ background: bg }}
                className={`relative aspect-square rounded-[3px] flex items-center justify-center font-bold tabular-nums transition-transform ${
                  compact ? 'text-[8px] sm:text-[10px]' : 'text-[9px] sm:text-[11px]'
                } ${
                  disabledSD
                    ? 'text-slate-700/40 border border-[#191d24] opacity-30 cursor-not-allowed'
                    : isHighlighted
                    ? 'ring-2 ring-amber-300 text-white z-10 scale-105 shadow-lg cursor-pointer'
                    : isSelected
                    ? 'ring-2 ring-white/80 text-white z-10 cursor-pointer'
                    : isFoldOnly
                    ? 'text-slate-500 hover:text-slate-200 border border-[#232830] cursor-pointer'
                    : 'text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.85)] cursor-pointer'
                }`}
                title={disabledSD ? `${hand} (Removed in Short Deck 6+)` : `${hand}`}
              >
                <span className="leading-none tracking-tight">{hand}</span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

function CardTile({ card }) {
  return (
    <div className="w-16 h-24 sm:w-20 sm:h-28 rounded-xl bg-slate-900 border-2 border-slate-600/80 shadow-xl flex flex-col items-center justify-center select-none">
      <span className={`text-2xl sm:text-3xl font-black leading-none ${card.suit.color}`}>
        {card.rank}
      </span>
      <span className={`text-2xl sm:text-3xl leading-none mt-1 ${card.suit.color}`}>
        {card.suit.symbol}
      </span>
    </div>
  );
}

export default function RangeTrainer({ embedded = false }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { isAuthenticated } = useAuth();

  const qMode = searchParams.get('mode');
  const qPool = searchParams.get('pool');
  const qSub = searchParams.get('sub');
  const qStreet = searchParams.get('street');
  const initialMode = qMode === 'trainer' ? 'trainer' : qMode === 'postflop' ? 'postflop' : 'builder';
  const [mode, setMode] = useState(initialMode); // 'builder' | 'trainer' | 'postflop'
  const [showPloGuide, setShowPloGuide] = useState(false);

  // Built-in GTO Library filters
  const [libTableSize, setLibTableSize] = useState('all'); // 'all' | 'hu' | '6max' | '9max'
  const [libScenario, setLibScenario] = useState('all'); // 'all' | category id
  const [libStack, setLibStack] = useState('all'); // 'all' | 100 | 50 | 25

  // Library state
  const [customCharts, setCustomCharts] = useState([]);
  const [loadingCloud, setLoadingCloud] = useState(false);
  const [toastMsg, setToastMsg] = useState(null);

  const showToast = useCallback((text, tone = 'emerald') => {
    setToastMsg({ text, tone });
    setTimeout(() => {
      setToastMsg((prev) => (prev?.text === text ? null : prev));
    }, 3200);
  }, []);

  useEffect(() => {
    let active = true;
    setLoadingCloud(true);
    fetchUserCustomRanges()
      .then((list) => {
        if (active) setCustomCharts(list || []);
      })
      .catch(() => {
        // fallback already saved locally if cloud failed
      })
      .finally(() => {
        if (active) setLoadingCloud(false);
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  const allCharts = useMemo(() => [...customCharts, ...BUILTIN_GTO_CHARTS], [customCharts]);

  const filteredBuiltinCharts = useMemo(() => {
    return BUILTIN_GTO_CHARTS.filter((c) => {
      if (libTableSize !== 'all' && (c.tableSize || '6max') !== libTableSize) return false;
      if (libScenario !== 'all' && c.category !== libScenario) return false;
      if (libStack !== 'all' && Number(c.stackDepth) !== Number(libStack)) return false;
      return true;
    });
  }, [libTableSize, libScenario, libStack]);

  // --- BUILDER STATE ---
  const [draftChart, setDraftChart] = useState(() => ({
    ...BUILTIN_GTO_CHARTS[0],
    grid: { ...BUILTIN_GTO_CHARTS[0].grid },
  }));
  const [brushActionId, setBrushActionId] = useState('raise');
  const [brushPct, setBrushPct] = useState(100);
  const [hoveredHand, setHoveredHand] = useState(null);
  const [inspectedHand, setInspectedHand] = useState('AA');
  const [notationInput, setNotationInput] = useState('');
  const [showImportBox, setShowImportBox] = useState(false);
  const [savingRange, setSavingRange] = useState(false);

  const builderActions = useMemo(() => {
    const acts = draftChart.actions && draftChart.actions.length >= 2
      ? draftChart.actions
      : getDefaultActionsForCategory(draftChart.category);
    return acts;
  }, [draftChart.actions, draftChart.category]);

  useEffect(() => {
    if (!builderActions.some((a) => a.id === brushActionId)) {
      setBrushActionId(builderActions[0]?.id || 'raise');
    }
  }, [builderActions, brushActionId]);

  const loadChartIntoBuilder = (chart) => {
    const cloned = {
      ...chart,
      actions: chart.actions ? chart.actions.map((a) => ({ ...a })) : getDefaultActionsForCategory(chart.category),
      grid: { ...(chart.grid || {}) },
    };
    setDraftChart(cloned);
    setBrushActionId(cloned.actions[0]?.id || 'raise');
  };

  const handleCreateBlankChart = () => {
    const actions = getDefaultActionsForCategory('rfi');
    setDraftChart({
      id: `custom_${Date.now()}`,
      isBuiltin: false,
      name: 'My New Custom Range',
      category: 'rfi',
      position: 'BTN',
      stackDepth: 100,
      spotLabel: 'Custom 100 BB Spot',
      actions,
      grid: {},
    });
    setBrushActionId(actions[0].id);
  };

  const handleCloneAsNew = (source) => {
    const copy = {
      ...source,
      id: `custom_${Date.now()}`,
      isBuiltin: false,
      name: `${source.name.replace(/ \(Copy\)$/, '')} (Copy)`.slice(0, 80),
      actions: (source.actions || getDefaultActionsForCategory(source.category)).map((a) => ({ ...a })),
      grid: { ...(source.grid || {}) },
    };
    setDraftChart(copy);
    showToast('Cloned preset into a customizable chart');
  };

  const handleCategoryChange = (newCategory) => {
    const nextActions = getDefaultActionsForCategory(newCategory);
    setDraftChart((prev) => ({
      ...prev,
      category: newCategory,
      shortDeck: newCategory === 'short_deck',
      actions: nextActions,
    }));
    setBrushActionId(nextActions[0]?.id || 'raise');
  };

  const handlePaintHand = useCallback(
    (hand) => {
      setDraftChart((prev) => ({
        ...prev,
        grid: paintCellFreq(
          prev.grid,
          hand,
          brushActionId,
          brushPct,
          builderActions.map((a) => a.id)
        ),
      }));
      setInspectedHand(hand);
    },
    [brushActionId, brushPct, builderActions]
  );

  const handleQuickPaintGroup = (groupKey) => {
    let targetHands = [];
    if (groupKey === 'clear') {
      setDraftChart((prev) => ({ ...prev, grid: {} }));
      return;
    }
    if (groupKey === 'pairs') {
      targetHands = RANKS.map((r) => `${r}${r}`);
    } else if (groupKey === 'broadways') {
      targetHands = ['AKs', 'AQs', 'AJs', 'ATs', 'KQs', 'KJs', 'KTs', 'QJs', 'QTs', 'JTs'];
    } else if (groupKey === 'suited_ax') {
      targetHands = RANKS.slice(1).map((r) => `A${r}s`);
    } else if (groupKey === 'suited_conn') {
      targetHands = ['JTs', 'T9s', '98s', '87s', '76s', '65s', '54s'];
    }
    setDraftChart((prev) => {
      let nextGrid = { ...prev.grid };
      const actionIds = builderActions.map((a) => a.id);
      for (const h of targetHands) {
        nextGrid = paintCellFreq(nextGrid, h, brushActionId, brushPct, actionIds);
      }
      return { ...prev, grid: nextGrid };
    });
  };

  const handleApplyNotation = () => {
    if (!notationInput.trim()) return;
    setDraftChart((prev) => ({
      ...prev,
      grid: parseRangeExpression(notationInput, brushActionId, prev.grid),
    }));
    showToast('Applied range notation to grid');
    setNotationInput('');
  };

  const handleSaveChart = async (saveAsNew = false) => {
    if (savingRange) return;
    setSavingRange(true);
    try {
      const targetId = saveAsNew || draftChart.isBuiltin ? `range_${Date.now()}` : draftChart.id;
      const saved = await saveCustomRange({
        ...draftChart,
        id: targetId,
        name: saveAsNew && !draftChart.isBuiltin ? `${draftChart.name} (Copy)` : draftChart.name,
        grid: compactGrid(draftChart.grid),
      });
      setCustomCharts((prev) => [saved, ...prev.filter((c) => c.id !== saved.id)]);
      setDraftChart(saved);
      showToast(isAuthenticated ? 'Saved to cloud & device' : 'Saved on this device');
    } catch {
      showToast('Saved locally (cloud sync unavailable)', 'amber');
    } finally {
      setSavingRange(false);
    }
  };

  const handleDeleteCustom = async (chartId, e) => {
    e?.stopPropagation();
    try {
      await deleteCustomRange(chartId);
      setCustomCharts((prev) => prev.filter((c) => c.id !== chartId));
      if (draftChart.id === chartId) {
        loadChartIntoBuilder(BUILTIN_GTO_CHARTS[0]);
      }
      showToast('Deleted custom chart', 'slate');
    } catch {
      showToast('Deleted locally', 'slate');
    }
  };

  const isDraftShortDeck = Boolean(draftChart.shortDeck || draftChart.category === 'short_deck');
  const builderStats = useMemo(() => computeRangeStats(draftChart.grid, isDraftShortDeck), [draftChart.grid, isDraftShortDeck]);
  const activeInspectHand = hoveredHand || inspectedHand || 'AA';
  const inspectFreq = normalizeFreqEntry(draftChart.grid?.[activeInspectHand]);

  // --- POSTFLOP & RANGE VS RANGE STATE ---
  const holdemCharts = useMemo(
    () => allCharts.filter((c) => !c.shortDeck && c.category !== 'short_deck'),
    [allCharts]
  );
  const [postflopSubTab, setPostflopSubTab] = useState(qSub === 'quiz' ? 'quiz' : 'texture'); // 'texture' | 'quiz'
  const [ipChartId, setIpChartId] = useState('gto_6max_btn_rfi');
  const [oopChartId, setOopChartId] = useState('gto_6max_bb_vs_btn');
  const [boardInput, setBoardInput] = useState(BOARD_TEXTURE_PRESETS[0].board);
  const [textureAnalysis, setTextureAnalysis] = useState(null);
  const validInitialStreet = ['all', 'flop', 'turn', 'river'].includes(qStreet) ? qStreet : 'all';
  const [pfStreetFilter, setPfStreetFilter] = useState(validInitialStreet); // 'all' | 'flop' | 'turn' | 'river'
  const [pfSpot, setPfSpot] = useState(() => generatePostflopQuizSpot(validInitialStreet));
  const [pfAnswer, setPfAnswer] = useState(null);
  const [pfScore, setPfScore] = useState({ played: 0, correct: 0, streak: 0 });

  const runTextureAnalysis = useCallback(
    (overrideBoard = null) => {
      const ipC = holdemCharts.find((c) => c.id === ipChartId) || holdemCharts[0];
      const oopC = holdemCharts.find((c) => c.id === oopChartId) || holdemCharts[1] || holdemCharts[0];
      if (!ipC || !oopC) return;
      const res = analyzeRangeVsRangeBoard({
        ipGrid: ipC.grid,
        oopGrid: oopC.grid,
        boardText: overrideBoard ?? boardInput,
      });
      setTextureAnalysis(res);
    },
    [holdemCharts, ipChartId, oopChartId, boardInput]
  );

  useEffect(() => {
    if (mode === 'postflop' && postflopSubTab === 'texture' && !textureAnalysis) {
      runTextureAnalysis();
    }
  }, [mode, postflopSubTab, textureAnalysis, runTextureAnalysis]);

  // --- TRAINER STATE ---
  const validPools = ['all', 'rfi', 'defend', 'icm', 'short_deck', 'plo4', 'custom'];
  const [poolFilter, setPoolFilter] = useState(validPools.includes(qPool) ? qPool : 'all'); // 'all' | 'rfi' | 'defend' | 'icm' | 'custom' | `chart:${id}`
  const [trainerTableSize, setTrainerTableSize] = useState('all'); // 'all' | 'hu' | '6max' | '9max'
  const [trainerStack, setTrainerStack] = useState('all'); // 'all' | 100 | 50 | 25
  const [focusMode, setFocusMode] = useState('playable'); // 'playable' | 'all'
  const [useRngRoll, setUseRngRoll] = useState(true);
  const [drillMissedOnly, setDrillMissedOnly] = useState(false);
  const [trainerStats, setTrainerStats] = useState(() => loadTrainerStats());
  const [currentSpot, setCurrentSpot] = useState(null);
  const [answerResult, setAnswerResult] = useState(null);

  // Sync deep-link URL params when navigating from Leak Analytics or Tools
  useEffect(() => {
    if (qMode === 'trainer' || qMode === 'postflop' || qMode === 'builder') {
      setMode(qMode);
    }
    if (qPool && validPools.includes(qPool)) {
      setPoolFilter(qPool);
      setDrillMissedOnly(false);
      setCurrentSpot(null);
      setAnswerResult(null);
    }
    if (qSub === 'quiz' || qSub === 'texture') {
      setPostflopSubTab(qSub);
    }
    if (qStreet && ['all', 'flop', 'turn', 'river'].includes(qStreet)) {
      setPfStreetFilter(qStreet);
      setPfSpot(generatePostflopQuizSpot(qStreet));
      setPfAnswer(null);
    }
  }, [qMode, qPool, qSub, qStreet]); // eslint-disable-line react-hooks/exhaustive-deps

  const filteredTrainerCharts = useMemo(() => {
    if (poolFilter.startsWith('chart:')) {
      const targetId = poolFilter.slice(6);
      const found = allCharts.find((c) => c.id === targetId);
      return found ? [found] : allCharts;
    }
    let list;
    if (poolFilter === 'rfi') list = allCharts.filter((c) => c.category === 'rfi');
    else if (poolFilter === 'defend') {
      list = allCharts.filter((c) => ['vs_open', 'bb_defense', 'vs_3bet'].includes(c.category));
    } else if (poolFilter === 'icm') list = allCharts.filter((c) => c.category === 'icm');
    else if (poolFilter === 'short_deck') list = allCharts.filter((c) => c.shortDeck || c.category === 'short_deck');
    else if (poolFilter === 'custom') list = customCharts.length > 0 ? customCharts : allCharts;
    else list = allCharts.filter((c) => !c.shortDeck && c.category !== 'short_deck');

    if (trainerTableSize !== 'all') {
      list = list.filter((c) => (c.tableSize || '6max') === trainerTableSize);
    }
    if (trainerStack !== 'all') {
      list = list.filter((c) => Number(c.stackDepth) === Number(trainerStack));
    }
    return list;
  }, [poolFilter, trainerTableSize, trainerStack, allCharts, customCharts]);

  const spawnNextSpot = useCallback(
    (forceMissedOverride) => {
      if (poolFilter === 'plo4') {
        setCurrentSpot(generatePlo4Spot());
        setAnswerResult(null);
        return;
      }
      const useMissed =
        forceMissedOverride !== undefined
          ? forceMissedOverride
          : drillMissedOnly && trainerStats.missed.length > 0;
      const next = generateTrainerSpot(filteredTrainerCharts, {
        focus: focusMode,
        missedQueue: trainerStats.missed,
        forceMissed: useMissed,
      });
      setCurrentSpot(next);
      setAnswerResult(null);
    },
    [poolFilter, filteredTrainerCharts, focusMode, drillMissedOnly, trainerStats.missed]
  );

  // Initialize first spot when entering Trainer mode
  useEffect(() => {
    if (mode === 'trainer' && !currentSpot) {
      spawnNextSpot(false);
    }
  }, [mode, currentSpot, spawnNextSpot]);

  const handleAnswerTrainer = useCallback(
    (actionId) => {
      if (!currentSpot || answerResult) return;
      const grade = currentSpot.isPlo4
        ? gradePlo4Decision(currentSpot, actionId)
        : gradeTrainerDecision(currentSpot, actionId, useRngRoll);
      setAnswerResult(grade);

      const isGood = grade.verdict === 'optimal' || grade.verdict === 'acceptable';
      setTrainerStats((prev) => {
        const nextStreak = isGood ? prev.streak + 1 : 0;
        let nextMissed = [...prev.missed];
        if (!currentSpot.isPlo4) {
          const key = `${currentSpot.chart.id}::${currentSpot.hand}`;
          if (!isGood) {
            nextMissed = [
              { chartId: currentSpot.chart.id, hand: currentSpot.hand, at: Date.now() },
              ...nextMissed.filter((m) => `${m.chartId}::${m.hand}` !== key),
            ].slice(0, 40);
          } else if (currentSpot.fromMissedQueue) {
            nextMissed = nextMissed.filter((m) => `${m.chartId}::${m.hand}` !== key);
          }
        }

        const updated = {
          played: prev.played + 1,
          correct: prev.correct + (isGood ? 1 : 0),
          streak: nextStreak,
          bestStreak: Math.max(prev.bestStreak, nextStreak),
          missed: nextMissed,
        };
        saveTrainerStats(updated);
        return updated;
      });
    },
    [currentSpot, answerResult, useRngRoll]
  );

  // Keyboard shortcuts in Trainer mode (1-4 answer, Space/Enter next)
  const trainerActionsRef = useRef([]);
  trainerActionsRef.current = currentSpot
    ? currentSpot.chart.actions || getDefaultActionsForCategory(currentSpot.chart.category)
    : [];

  useEffect(() => {
    if (mode !== 'trainer') return undefined;
    const onKeyDown = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (answerResult) {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          spawnNextSpot();
        }
        return;
      }
      const num = Number(e.key);
      if (num >= 1 && num <= trainerActionsRef.current.length) {
        e.preventDefault();
        handleAnswerTrainer(trainerActionsRef.current[num - 1].id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, answerResult, spawnNextSpot, handleAnswerTrainer]);

  const handleTrainSpecificChart = (chart) => {
    setPoolFilter(`chart:${chart.id}`);
    setDrillMissedOnly(false);
    setMode('trainer');
    const spot = generateTrainerSpot([chart], { focus: focusMode });
    setCurrentSpot(spot);
    setAnswerResult(null);
  };

  const accuracyPct = trainerStats.played > 0
    ? Math.round((trainerStats.correct / trainerStats.played) * 100)
    : 0;

  return (
    <div className={embedded ? 'text-slate-100' : 'min-h-screen bg-[#121417] text-slate-100'}>
      <div className={embedded ? '' : 'max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6'}>
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-4 border-b border-[#2a2f37]">
          <div className="flex items-center gap-3">
            {!embedded && (
              <button
                type="button"
                onClick={() => navigate('/')}
                className="p-2 rounded-xl bg-[#1a1d22] hover:bg-[#252a32] border border-[#2a2f37] text-slate-200 cursor-pointer transition-colors"
                title="Back to Home"
              >
                <ArrowLeft size={18} />
              </button>
            )}
            <div>
              <h1 className={`${embedded ? 'text-base sm:text-lg' : 'text-lg sm:text-2xl'} font-bold tracking-tight text-white flex items-center gap-2`}>
                <Grid3x3 size={embedded ? 18 : 20} className="text-emerald-400 shrink-0" />
                GTO Range Builder & Preflop Trainer
              </h1>
              <p className="text-xs text-slate-400">
                Build mixed-frequency 13×13 preflop charts and drill solver spots with RNG grading.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {toastMsg && (
              <span
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                  toastMsg.tone === 'amber'
                    ? 'bg-amber-950/60 border-amber-500/40 text-amber-200'
                    : toastMsg.tone === 'slate'
                    ? 'bg-slate-800 border-slate-700 text-slate-200'
                    : 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
                }`}
              >
                {toastMsg.text}
              </span>
            )}
            <div className="inline-flex rounded-xl bg-[#1a1d22] p-1 border border-[#2a2f37] gap-1 flex-wrap">
              <button
                type="button"
                onClick={() => setMode('builder')}
                className={`px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  mode === 'builder'
                    ? 'bg-[#2a2f37] text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Grid3x3 size={14} className={mode === 'builder' ? 'text-emerald-400' : ''} />
                Range Builder
              </button>
              <button
                type="button"
                onClick={() => setMode('trainer')}
                className={`px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  mode === 'trainer'
                    ? 'bg-[#2a2f37] text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Target size={14} className={mode === 'trainer' ? 'text-sky-400' : ''} />
                Preflop Trainer
              </button>
              <button
                type="button"
                onClick={() => setMode('postflop')}
                className={`px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  mode === 'postflop'
                    ? 'bg-[#2a2f37] text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Layers size={14} className={mode === 'postflop' ? 'text-amber-400' : ''} />
                Postflop &amp; Board Lab
              </button>
            </div>
          </div>
        </div>

        {/* MODE 1: RANGE BUILDER */}
        {mode === 'builder' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left Sidebar: Chart Library & Metadata */}
            <div className="lg:col-span-4 space-y-4">
              {/* Chart Settings & Save */}
              <div className="rounded-xl border border-[#2a2f37] bg-[#1a1d22] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-white">Chart Details</h2>
                  <button
                    type="button"
                    onClick={handleCreateBlankChart}
                    className="px-2.5 py-1 rounded-lg bg-[#2a2f37] hover:bg-[#353b45] text-xs font-semibold text-slate-200 flex items-center gap-1 cursor-pointer"
                  >
                    <Plus size={13} /> New Blank
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">Chart Name</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={draftChart.name}
                    onChange={(e) => setDraftChart((p) => ({ ...p, name: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg bg-[#121417] border border-[#2a2f37] text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-1">
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">Position</label>
                    <select
                      value={draftChart.position}
                      onChange={(e) => setDraftChart((p) => ({ ...p, position: e.target.value }))}
                      className="w-full px-2 py-2 rounded-lg bg-[#121417] border border-[#2a2f37] text-xs text-white focus:outline-none focus:border-emerald-500"
                    >
                      {POSITIONS.map((pos) => (
                        <option key={pos} value={pos}>{pos}</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-span-1">
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">Stack (BB)</label>
                    <input
                      type="number"
                      min={1}
                      max={5000}
                      value={draftChart.stackDepth}
                      onChange={(e) =>
                        setDraftChart((p) => ({ ...p, stackDepth: Math.max(1, Number(e.target.value) || 100) }))
                      }
                      className="w-full px-2 py-2 rounded-lg bg-[#121417] border border-[#2a2f37] text-xs text-white tabular-nums focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div className="col-span-1">
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">Spot Type</label>
                    <select
                      value={draftChart.category}
                      onChange={(e) => handleCategoryChange(e.target.value)}
                      className="w-full px-2 py-2 rounded-lg bg-[#121417] border border-[#2a2f37] text-xs text-white focus:outline-none focus:border-emerald-500"
                    >
                      {RANGE_CATEGORIES.map((cat) => (
                        <option key={cat.id} value={cat.id}>{cat.label}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">Table Scenario Note</label>
                  <input
                    type="text"
                    maxLength={120}
                    placeholder="e.g. CO opens 2.3 BB → Hero on BTN"
                    value={draftChart.spotLabel || ''}
                    onChange={(e) => setDraftChart((p) => ({ ...p, spotLabel: e.target.value }))}
                    className="w-full px-3 py-1.5 rounded-lg bg-[#121417] border border-[#2a2f37] text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={savingRange}
                    onClick={() => handleSaveChart(false)}
                    className="flex-1 py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Save size={14} />
                    {draftChart.isBuiltin ? 'Save Copy to My Ranges' : 'Save Changes'}
                  </button>
                  {!draftChart.isBuiltin && (
                    <button
                      type="button"
                      disabled={savingRange}
                      onClick={() => handleSaveChart(true)}
                      className="py-2 px-3 rounded-lg bg-[#2a2f37] hover:bg-[#353b45] text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      title="Save as a separate copy"
                    >
                      <Copy size={13} /> Duplicate
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                  <span className="flex items-center gap-1">
                    {isAuthenticated ? (
                      <>
                        <Cloud size={12} className="text-emerald-400" /> Cloud synced
                      </>
                    ) : (
                      <>
                        <HardDrive size={12} className="text-slate-400" /> Local device storage
                      </>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleTrainSpecificChart(draftChart)}
                    className="text-sky-400 hover:text-sky-300 font-semibold flex items-center gap-0.5 cursor-pointer"
                  >
                    Drill this chart <ChevronRight size={13} />
                  </button>
                </div>
              </div>

              {/* Custom Saved Charts */}
              <div className="rounded-xl border border-[#2a2f37] bg-[#1a1d22] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    My Saved Charts ({customCharts.length})
                  </h3>
                  {loadingCloud && <span className="text-[11px] text-slate-500">Syncing...</span>}
                </div>
                {customCharts.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">
                    No custom charts saved yet. Paint a chart or clone a GTO preset below to save it.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                    {customCharts.map((c) => {
                      const stats = computeRangeStats(c.grid, Boolean(c.shortDeck || c.category === 'short_deck'));
                      const active = draftChart.id === c.id;
                      return (
                        <div
                          key={c.id}
                          onClick={() => loadChartIntoBuilder(c)}
                          className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                            active
                              ? 'bg-emerald-950/40 border-emerald-500/60'
                              : 'bg-[#121417] border-[#2a2f37] hover:border-slate-600'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">{c.name}</div>
                            <div className="text-[11px] text-slate-400 tabular-nums">
                              {c.position} • {c.stackDepth} BB • VPIP {stats.vpipPct.toFixed(1)}%
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => handleDeleteCustom(c.id, e)}
                            className="p-1.5 rounded-md text-slate-500 hover:text-rose-400 hover:bg-slate-800 cursor-pointer shrink-0"
                            title="Delete chart"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Built-in GTO Library */}
              <div className="rounded-xl border border-[#2a2f37] bg-[#1a1d22] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                    <Sparkles size={13} className="text-amber-400" /> Built-in GTO Library
                  </h3>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {filteredBuiltinCharts.length}/{BUILTIN_GTO_CHARTS.length}
                    </span>
                    {(libTableSize !== 'all' || libScenario !== 'all' || libStack !== 'all') && (
                      <button
                        type="button"
                        onClick={() => {
                          setLibTableSize('all');
                          setLibScenario('all');
                          setLibStack('all');
                        }}
                        className="text-[11px] font-semibold text-sky-400 hover:text-sky-300 cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>

                {/* Library Filter Controls: Table Size, Scenario, Stack Depth */}
                <div className="space-y-2 rounded-lg bg-[#121417] border border-[#2a2f37] p-2.5">
                  <div>
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                      Table Size
                    </span>
                    <div className="grid grid-cols-4 gap-1">
                      <button
                        type="button"
                        onClick={() => setLibTableSize('all')}
                        className={`py-1 px-1.5 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                          libTableSize === 'all'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-[#1a1d22] text-slate-400 hover:text-white'
                        }`}
                      >
                        All
                      </button>
                      {TABLE_SIZE_OPTIONS.map((ts) => (
                        <button
                          key={ts.id}
                          type="button"
                          onClick={() => setLibTableSize(ts.id)}
                          className={`py-1 px-1.5 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                            libTableSize === ts.id
                              ? 'bg-emerald-600 text-white'
                              : 'bg-[#1a1d22] text-slate-400 hover:text-white'
                          }`}
                        >
                          {ts.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                        Scenario
                      </span>
                      <select
                        value={libScenario}
                        onChange={(e) => setLibScenario(e.target.value)}
                        className="w-full px-2 py-1 rounded bg-[#1a1d22] border border-[#2a2f37] text-[11px] font-semibold text-white focus:outline-none focus:border-emerald-500"
                      >
                        <option value="all">All Scenarios</option>
                        {RANGE_CATEGORIES.filter((cat) => cat.id !== 'custom').map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                        Stack Depth
                      </span>
                      <div className="grid grid-cols-4 gap-1">
                        <button
                          type="button"
                          onClick={() => setLibStack('all')}
                          className={`py-1 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                            libStack === 'all'
                              ? 'bg-sky-600 text-white'
                              : 'bg-[#1a1d22] text-slate-400 hover:text-white'
                          }`}
                        >
                          All
                        </button>
                        {STACK_DEPTH_OPTIONS.map((bb) => (
                          <button
                            key={bb}
                            type="button"
                            onClick={() => setLibStack(bb)}
                            className={`py-1 rounded text-[11px] font-semibold tabular-nums cursor-pointer transition-colors ${
                              libStack === bb
                                ? 'bg-sky-600 text-white'
                                : 'bg-[#1a1d22] text-slate-400 hover:text-white'
                            }`}
                          >
                            {bb}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {filteredBuiltinCharts.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[#2a2f37] bg-[#121417] p-4 text-center space-y-2">
                    <p className="text-xs text-slate-400">
                      No built-in charts match this Table Size + Scenario + Stack Depth filter.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setLibTableSize('all');
                        setLibScenario('all');
                        setLibStack('all');
                      }}
                      className="px-3 py-1 rounded-md bg-[#2a2f37] hover:bg-[#353b45] text-xs font-semibold text-white cursor-pointer"
                    >
                      Show All Charts
                    </button>
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                    {filteredBuiltinCharts.map((c) => {
                      const stats = computeRangeStats(c.grid, Boolean(c.shortDeck || c.category === 'short_deck'));
                      const active = draftChart.id === c.id;
                      const sizeBadge =
                        c.tableSize === 'hu' ? 'HU' : c.tableSize === '9max' ? '9-Max' : '6-Max';
                      return (
                        <div
                          key={c.id}
                          onClick={() => loadChartIntoBuilder(c)}
                          className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                            active
                              ? 'bg-sky-950/40 border-sky-500/60'
                              : 'bg-[#121417] border-[#2a2f37] hover:border-slate-600'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">{c.name}</div>
                            <div className="text-[11px] text-slate-400 tabular-nums">
                              {sizeBadge} • {c.position} • {c.stackDepth} {c.shortDeck ? 'Ante' : 'BB'} • Play {stats.vpipPct.toFixed(1)}%
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCloneAsNew(c);
                            }}
                            className="p-1.5 rounded-md text-slate-400 hover:text-emerald-300 hover:bg-slate-800 cursor-pointer shrink-0"
                            title="Clone & customize"
                          >
                            <Copy size={13} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* PLO4 Tier Guide Quick Reference */}
              <div className="rounded-xl border border-[#2a2f37] bg-[#1a1d22] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                    <BookOpen size={13} className="text-emerald-400" /> PLO4 Starting Tiers
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowPloGuide((v) => !v)}
                    className="text-xs text-emerald-400 hover:text-emerald-300 font-semibold cursor-pointer"
                  >
                    {showPloGuide ? 'Hide' : 'Show'}
                  </button>
                </div>
                {showPloGuide && (
                  <div className="space-y-2 text-[11px]">
                    {PLO4_TIER_GUIDES.map((g) => (
                      <div key={g.id} className="rounded-lg bg-[#121417] border border-[#2a2f37] p-2.5 space-y-1">
                        <div className="font-bold text-white">{g.tier}</div>
                        <div className="font-mono text-emerald-300">{g.examples}</div>
                        <div className="text-slate-400">
                          UTG: <strong className="text-slate-200">{g.utgPct}</strong> · BTN: <strong className="text-slate-200">{g.btnPct}</strong>
                        </div>
                        <div className="text-slate-500">{g.notes}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Right Main Panel: Paint Controls & 13x13 Matrix */}
            <div className="lg:col-span-8 space-y-4">
              {/* Brush & Frequency Toolbar */}
              <div className="rounded-xl border border-[#2a2f37] bg-[#1a1d22] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-slate-400 mr-1">Brush:</span>
                    {builderActions.map((act) => {
                      const active = brushActionId === act.id;
                      return (
                        <button
                          key={act.id}
                          type="button"
                          onClick={() => setBrushActionId(act.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer border transition-all ${
                            active
                              ? 'border-white text-white shadow'
                              : 'border-[#2a2f37] bg-[#121417] text-slate-300 hover:border-slate-500'
                          }`}
                          style={active ? { backgroundColor: act.color } : undefined}
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-white/30"
                            style={{ backgroundColor: act.color }}
                          />
                          {act.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Frequency Weight Picker */}
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-400">Weight:</span>
                    <div className="inline-flex rounded-lg bg-[#121417] p-0.5 border border-[#2a2f37]">
                      {[25, 50, 75, 100].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => setBrushPct(pct)}
                          className={`px-2 py-1 rounded-md text-xs font-bold tabular-nums cursor-pointer ${
                            brushPct === pct
                              ? 'bg-[#2a2f37] text-white'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {pct}%
                        </button>
                      ))}
                    </div>
                    <input
                      type="range"
                      min={5}
                      max={100}
                      step={5}
                      value={brushPct}
                      onChange={(e) => setBrushPct(Number(e.target.value))}
                      className="w-20 accent-emerald-400 hidden sm:block"
                    />
                  </div>
                </div>

                {/* Quick Group Brushes + Import Toggle */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#2a2f37]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-slate-500 mr-1">Quick Paint:</span>
                    {[
                      ['pairs', 'Pairs'],
                      ['broadways', 'Suited Broadways'],
                      ['suited_ax', 'Suited Ax'],
                      ['suited_conn', 'Suited Conn.'],
                      ['clear', 'Clear Grid'],
                    ].map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => handleQuickPaintGroup(key)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer transition-colors ${
                          key === 'clear'
                            ? 'bg-rose-950/30 border-rose-800/50 text-rose-300 hover:bg-rose-900/40'
                            : 'bg-[#121417] border-[#2a2f37] text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowImportBox((v) => !v)}
                    className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-[#121417] border border-[#2a2f37] text-slate-300 hover:border-slate-500 flex items-center gap-1 cursor-pointer"
                  >
                    <Upload size={12} /> Notation Import/Export
                  </button>
                </div>

                {showImportBox && (
                  <div className="p-3 rounded-lg bg-[#121417] border border-[#2a2f37] space-y-2">
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={notationInput}
                        onChange={(e) => setNotationInput(e.target.value)}
                        placeholder="e.g. AA-TT, AKs, A5s-A2s:50, KQo:75"
                        className="flex-1 px-3 py-1.5 rounded-lg bg-[#1a1d22] border border-[#2a2f37] text-xs text-white focus:outline-none focus:border-emerald-500"
                      />
                      <button
                        type="button"
                        onClick={handleApplyNotation}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                      >
                        Apply to {builderActions.find((a) => a.id === brushActionId)?.short || 'Brush'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const txt = exportRangeExpression(draftChart.grid, brushActionId === 'fold' ? 'raise' : brushActionId);
                          navigator.clipboard?.writeText(txt);
                          showToast('Copied range string to clipboard');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#2a2f37] hover:bg-[#353b45] text-xs font-semibold text-slate-200 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Download size={12} /> Copy Text
                      </button>
                    </div>
                  </div>
                )}

                {/* Combo Breakdown Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  <div className="rounded-lg bg-[#121417] border border-[#2a2f37] px-3 py-2">
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">Total VPIP</div>
                    <div className="text-sm font-bold text-white tabular-nums">
                      {builderStats.vpipPct.toFixed(1)}%{' '}
                      <span className="text-[11px] font-normal text-slate-400">
                        ({builderStats.vpipCombos.toFixed(0)} combos)
                      </span>
                    </div>
                  </div>
                  {builderActions.slice(0, 3).map((act) => {
                    const st = builderStats.byAction[act.id] || { combos: 0, pct: 0 };
                    return (
                      <div key={act.id} className="rounded-lg bg-[#121417] border border-[#2a2f37] px-3 py-2">
                        <div className="text-[10px] uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: act.color }} />
                          {act.short}
                        </div>
                        <div className="text-sm font-bold text-white tabular-nums">
                          {st.pct.toFixed(1)}%{' '}
                          <span className="text-[11px] font-normal text-slate-400">
                            ({st.combos.toFixed(0)})
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 13x13 Interactive Grid + Cell Inspector */}
              <div className="space-y-2">
                <RangeMatrix
                  grid={draftChart.grid}
                  actions={builderActions}
                  interactive
                  shortDeck={isDraftShortDeck}
                  selectedHand={inspectedHand}
                  onPaintHand={handlePaintHand}
                  onHoverHand={setHoveredHand}
                  onSelectHand={setInspectedHand}
                />

                <div className="rounded-xl border border-[#2a2f37] bg-[#1a1d22] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2.5">
                    <span className="px-2 py-0.5 rounded bg-[#121417] border border-[#2a2f37] font-bold text-white tabular-nums">
                      {activeInspectHand}
                    </span>
                    <span className="text-slate-400 tabular-nums">
                      {getHandCombos(activeInspectHand)} combos
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 tabular-nums">
                    {builderActions.map((act) => (
                      <span key={act.id} className="flex items-center gap-1.5 text-slate-200 font-semibold">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: act.color }} />
                        {act.short}: {inspectFreq[act.id] || 0}%
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MODE 2: PREFLOP TRAINER */}
        {mode === 'trainer' && (
          <div className="space-y-5">
            {/* Trainer Controls & KPI Strip */}
            <div className="rounded-xl border border-[#2a2f37] bg-[#1a1d22] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={poolFilter}
                  onChange={(e) => {
                    const val = e.target.value;
                    setPoolFilter(val);
                    setDrillMissedOnly(false);
                    setCurrentSpot(null);
                    setAnswerResult(null);
                  }}
                  className="px-3 py-2 rounded-lg bg-[#121417] border border-[#2a2f37] text-xs font-semibold text-white focus:outline-none focus:border-sky-500"
                >
                  <option value="all">Hold&apos;em GTO + Custom Spots ({holdemCharts.length})</option>
                  <option value="rfi">Open Raise (RFI) Spots</option>
                  <option value="defend">Facing Open / 3-Bet Defense</option>
                  <option value="icm">MTT / ICM Stack Depths</option>
                  <option value="short_deck">Short Deck (6+) Charts</option>
                  <option value="plo4">PLO4 (4-Card Preflop Quiz)</option>
                  {customCharts.length > 0 && (
                    <option value="custom">My Custom Charts Only ({customCharts.length})</option>
                  )}
                  <optgroup label="Single Chart">
                    {allCharts.map((c) => (
                      <option key={c.id} value={`chart:${c.id}`}>
                        {c.name}
                      </option>
                    ))}
                  </optgroup>
                </select>

                {!poolFilter.startsWith('chart:') && poolFilter !== 'plo4' && (
                  <>
                    <select
                      value={trainerTableSize}
                      onChange={(e) => {
                        setTrainerTableSize(e.target.value);
                        setCurrentSpot(null);
                        setAnswerResult(null);
                      }}
                      className="px-2.5 py-2 rounded-lg bg-[#121417] border border-[#2a2f37] text-xs font-semibold text-white focus:outline-none focus:border-sky-500"
                      title="Filter trainer by table size"
                    >
                      <option value="all">All Sizes</option>
                      {TABLE_SIZE_OPTIONS.map((ts) => (
                        <option key={ts.id} value={ts.id}>
                          {ts.label}
                        </option>
                      ))}
                    </select>

                    <select
                      value={trainerStack}
                      onChange={(e) => {
                        const v = e.target.value;
                        setTrainerStack(v === 'all' ? 'all' : Number(v));
                        setCurrentSpot(null);
                        setAnswerResult(null);
                      }}
                      className="px-2.5 py-2 rounded-lg bg-[#121417] border border-[#2a2f37] text-xs font-semibold text-white focus:outline-none focus:border-sky-500"
                      title="Filter trainer by stack depth"
                    >
                      <option value="all">All Stacks</option>
                      {STACK_DEPTH_OPTIONS.map((bb) => (
                        <option key={bb} value={bb}>
                          {bb} BB
                        </option>
                      ))}
                    </select>
                  </>
                )}

                <div className="inline-flex rounded-lg bg-[#121417] p-0.5 border border-[#2a2f37]">
                  <button
                    type="button"
                    onClick={() => setFocusMode('playable')}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                      focusMode === 'playable' ? 'bg-[#2a2f37] text-white' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Borderline Focus
                  </button>
                  <button
                    type="button"
                    onClick={() => setFocusMode('all')}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                      focusMode === 'all' ? 'bg-[#2a2f37] text-white' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    All 169 Hands
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setUseRngRoll((v) => !v)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 cursor-pointer transition-colors ${
                    useRngRoll
                      ? 'bg-violet-950/60 border-violet-500/50 text-violet-200'
                      : 'bg-[#121417] border-[#2a2f37] text-slate-400'
                  }`}
                  title="Use 0-99 randomizer to grade mixed-frequency plays"
                >
                  <Dices size={14} /> RNG {useRngRoll ? 'On' : 'Off'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3 tabular-nums">
                <div className="px-3 py-1.5 rounded-lg bg-[#121417] border border-[#2a2f37] text-xs">
                  <span className="text-slate-400 mr-1.5">Accuracy:</span>
                  <span className="font-bold text-emerald-400">{accuracyPct}%</span>
                  <span className="text-slate-500 ml-1">({trainerStats.correct}/{trainerStats.played})</span>
                </div>
                <div className="px-3 py-1.5 rounded-lg bg-[#121417] border border-[#2a2f37] text-xs flex items-center gap-1">
                  <Flame size={13} className="text-amber-400" />
                  <span className="font-bold text-white">{trainerStats.streak}</span>
                  <span className="text-slate-500">(Best {trainerStats.bestStreak})</span>
                </div>
                {trainerStats.missed.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextDrill = !drillMissedOnly;
                      setDrillMissedOnly(nextDrill);
                      spawnNextSpot(nextDrill);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer transition-colors ${
                      drillMissedOnly
                        ? 'bg-rose-600 border-rose-500 text-white'
                        : 'bg-rose-950/50 border-rose-500/40 text-rose-300 hover:bg-rose-900/60'
                    }`}
                  >
                    Drill Missed ({trainerStats.missed.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const fresh = { played: 0, correct: 0, streak: 0, bestStreak: 0, missed: [] };
                    setTrainerStats(fresh);
                    saveTrainerStats(fresh);
                    setDrillMissedOnly(false);
                  }}
                  className="p-2 rounded-lg bg-[#121417] border border-[#2a2f37] text-slate-400 hover:text-white cursor-pointer"
                  title="Reset trainer stats"
                >
                  <RotateCcw size={14} />
                </button>
              </div>
            </div>

            {/* Active Quiz Grid */}
            {!currentSpot && poolFilter !== 'plo4' && filteredTrainerCharts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#2a2f37] bg-[#1a1d22] p-8 text-center space-y-3">
                <p className="text-sm text-slate-300 font-semibold">
                  No charts match the selected trainer filters.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setPoolFilter('all');
                    setTrainerTableSize('all');
                    setTrainerStack('all');
                    setCurrentSpot(null);
                    setAnswerResult(null);
                  }}
                  className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white cursor-pointer"
                >
                  Reset Trainer Filters
                </button>
              </div>
            ) : currentSpot && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Left / Main Decision Card */}
                <div className="lg:col-span-7 rounded-2xl border border-[#2a2f37] bg-[#1a1d22] p-5 sm:p-6 flex flex-col justify-between space-y-6">
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-[11px] uppercase tracking-wider font-bold text-sky-400">
                          {currentSpot.chart.name}
                        </span>
                        <h2 className="text-base sm:text-lg font-bold text-white mt-0.5">
                          {currentSpot.context.actionLine}
                        </h2>
                      </div>
                      {currentSpot.fromMissedQueue && (
                        <span className="px-2.5 py-1 rounded-md bg-rose-950/60 border border-rose-500/40 text-[11px] font-bold text-rose-300">
                          Reviewing Missed Spot
                        </span>
                      )}
                    </div>

                    {/* Seat & Stack Chips */}
                    <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                      <span className="px-3 py-1 rounded-lg bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 font-bold">
                        Hero: {currentSpot.context.heroPos}
                      </span>
                      <span className="px-3 py-1 rounded-lg bg-[#121417] border border-[#2a2f37] text-slate-200 font-semibold">
                        Eff. Stack: {currentSpot.context.stackBb} BB
                      </span>
                      <span className="px-3 py-1 rounded-lg bg-[#121417] border border-[#2a2f37] text-amber-300 font-semibold">
                        Pot: {currentSpot.context.potBb} BB
                      </span>
                      {useRngRoll && (
                        <span className="px-3 py-1 rounded-lg bg-violet-950/60 border border-violet-500/40 text-violet-200 font-bold flex items-center gap-1.5">
                          <Dices size={13} /> RNG Roll: {currentSpot.rngRoll}
                        </span>
                      )}
                    </div>

                    {/* Hero Hole Cards */}
                    <div className="py-6 rounded-xl bg-[#121417] border border-[#2a2f37] flex flex-col items-center justify-center gap-3">
                      <div className="flex items-center gap-2.5 sm:gap-3 flex-wrap justify-center">
                        {(currentSpot.cards || []).map((crd, idx) => (
                          <CardTile key={idx} card={crd} />
                        ))}
                      </div>
                      <div className="text-sm font-bold text-slate-300 tracking-wide text-center px-3">
                        Hand: <span className="text-white">{currentSpot.hand}</span>
                      </div>
                    </div>
                  </div>

                  {/* Decision Buttons OR Result Banner */}
                  {!answerResult ? (
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        {(currentSpot.chart.actions || getDefaultActionsForCategory(currentSpot.chart.category)).map(
                          (act, idx) => (
                            <button
                              key={act.id}
                              type="button"
                              onClick={() => handleAnswerTrainer(act.id)}
                              style={act.id === 'fold' ? undefined : { backgroundColor: act.color }}
                              className={`py-3.5 px-4 rounded-xl font-bold text-sm shadow-lg hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer flex items-center justify-between ${act.id === 'fold' ? 'trainer-fold-btn bg-[#242933] text-white' : 'text-white'}`}
                            >
                              <span>{act.label}</span>
                              <span className="text-[11px] opacity-70 bg-black/25 px-1.5 py-0.5 rounded">
                                {idx + 1}
                              </span>
                            </button>
                          )
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 text-center">
                        Tip: Use keys 1–{(currentSpot.chart.actions || []).length || 3} to answer quickly.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div
                        className={`p-4 rounded-xl border flex items-start gap-3 ${
                          answerResult.verdict === 'optimal'
                            ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-100'
                            : answerResult.verdict === 'acceptable'
                            ? 'bg-amber-950/40 border-amber-500/50 text-amber-100'
                            : 'bg-rose-950/40 border-rose-500/50 text-rose-100'
                        }`}
                      >
                        {answerResult.verdict === 'optimal' ? (
                          <CheckCircle2 size={20} className="text-emerald-400 shrink-0 mt-0.5" />
                        ) : answerResult.verdict === 'acceptable' ? (
                          <AlertTriangle size={20} className="text-amber-400 shrink-0 mt-0.5" />
                        ) : (
                          <XCircle size={20} className="text-rose-400 shrink-0 mt-0.5" />
                        )}
                        <div className="flex-1 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-sm">
                              {answerResult.verdict === 'optimal'
                                ? 'Optimal GTO Play'
                                : answerResult.verdict === 'acceptable'
                                ? `Playable Mixed Line (${answerResult.chosenPct}% freq)`
                                : `Mistake — Expected ${
                                    (currentSpot.chart.actions || []).find((a) => a.id === answerResult.targetActionId)?.label ||
                                    answerResult.targetActionId
                                  }`}
                            </span>
                            {useRngRoll && (
                              <span className="text-[11px] opacity-80 tabular-nums">
                                RNG Roll {answerResult.rngRoll}
                              </span>
                            )}
                          </div>

                          {/* Exact GTO Breakdown Bar */}
                          <div className="flex flex-wrap gap-3 text-xs tabular-nums">
                            {(currentSpot.chart.actions || getDefaultActionsForCategory(currentSpot.chart.category)).map(
                              (act) => (
                                <span key={act.id} className="flex items-center gap-1.5">
                                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: act.color }} />
                                  {act.short}: <strong>{answerResult.freq[act.id] || 0}%</strong>
                                </span>
                              )
                            )}
                          </div>
                          {answerResult.explanation && (
                            <p className="text-xs text-slate-200/90 pt-1">{answerResult.explanation}</p>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => spawnNextSpot()}
                        className="w-full py-3.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-lg"
                      >
                        Next Hand <span className="text-xs opacity-75">(Space)</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Right Panel: Chart Preview (or PLO4 Tier Guide) */}
                <div className="lg:col-span-5 rounded-2xl border border-[#2a2f37] bg-[#1a1d22] p-4 flex flex-col justify-between space-y-3">
                  {currentSpot.isPlo4 ? (
                    <div className="space-y-2.5">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                        PLO4 Starting Hand Tier Guide
                      </h3>
                      {PLO4_TIER_GUIDES.map((g) => (
                        <div key={g.id} className="rounded-xl bg-[#121417] border border-[#2a2f37] p-2.5 text-xs space-y-1">
                          <div className="font-bold text-white">{g.tier}</div>
                          <div className="font-mono text-[11px] text-emerald-300">{g.examples}</div>
                          <div className="text-[11px] text-slate-400">{g.notes}</div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                          {answerResult ? `Solution Grid (${currentSpot.hand} Highlighted)` : 'Solution Grid (Hidden Until Answer)'}
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            loadChartIntoBuilder(currentSpot.chart);
                            setMode('builder');
                          }}
                          className="text-xs text-emerald-400 hover:text-emerald-300 font-semibold cursor-pointer"
                        >
                          Edit Chart
                        </button>
                      </div>

                      {answerResult ? (
                        <RangeMatrix
                          grid={currentSpot.chart.grid}
                          actions={currentSpot.chart.actions || getDefaultActionsForCategory(currentSpot.chart.category)}
                          shortDeck={Boolean(currentSpot.chart.shortDeck || currentSpot.chart.category === 'short_deck')}
                          highlightedHand={currentSpot.hand}
                          compact
                        />
                      ) : (
                        <div className="aspect-square rounded-xl border border-dashed border-[#2a2f37] bg-[#121417] flex flex-col items-center justify-center text-center p-6 text-slate-500 space-y-2">
                          <Grid3x3 size={28} className="opacity-40" />
                          <p className="text-xs max-w-xs">
                            Choose an action to reveal the full range matrix and exact mixed frequencies for{' '}
                            <span className="text-slate-300 font-bold">{currentSpot.hand}</span>.
                          </p>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400 pt-1">
                        {(currentSpot.chart.actions || getDefaultActionsForCategory(currentSpot.chart.category)).map((act) => (
                          <span key={act.id} className="flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: act.color }} />
                            {act.short}
                          </span>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* MODE 3: POSTFLOP & RANGE VS RANGE LAB */}
        {mode === 'postflop' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-xl bg-[#1a1d22] p-1 border border-[#2a2f37] gap-1">
                <button
                  type="button"
                  onClick={() => setPostflopSubTab('texture')}
                  className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                    postflopSubTab === 'texture' ? 'bg-amber-600 text-white shadow' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Scale size={14} /> Range vs Range Board Texture
                </button>
                <button
                  type="button"
                  onClick={() => setPostflopSubTab('quiz')}
                  className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                    postflopSubTab === 'quiz' ? 'bg-sky-600 text-white shadow' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Target size={14} /> Flop/Turn/River C-Bet &amp; Defense Quiz
                </button>
              </div>
            </div>

            {postflopSubTab === 'texture' ? (
              <div className="space-y-4">
                {/* Range & Board Selector */}
                <div className="rounded-xl border border-[#2a2f37] bg-[#1a1d22] p-4 space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <label className="block">
                      <span className="block text-[11px] font-semibold text-slate-400 mb-1">In-Position (IP) Range</span>
                      <select
                        value={ipChartId}
                        onChange={(e) => setIpChartId(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-[#121417] border border-[#2a2f37] text-xs font-semibold text-white"
                      >
                        {holdemCharts.map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                    </label>
                    <label className="block">
                      <span className="block text-[11px] font-semibold text-slate-400 mb-1">Out-of-Position (OOP) Range</span>
                      <select
                        value={oopChartId}
                        onChange={(e) => setOopChartId(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-[#121417] border border-[#2a2f37] text-xs font-semibold text-white"
                      >
                        {holdemCharts.map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                    </label>
                    <div className="flex items-end gap-2">
                      <label className="flex-1 block">
                        <span className="block text-[11px] font-semibold text-slate-400 mb-1">Board Cards (3–5)</span>
                        <input
                          type="text"
                          value={boardInput}
                          onChange={(e) => setBoardInput(e.target.value)}
                          placeholder="e.g. As 7d 2c"
                          className="w-full px-3 py-2 rounded-lg bg-[#121417] border border-[#2a2f37] text-xs font-mono font-bold text-white"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => runTextureAnalysis()}
                        className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                      >
                        Analyze Texture
                      </button>
                    </div>
                  </div>

                  {/* Presets */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#2a2f37]">
                    <span className="text-[11px] text-slate-500 mr-1">Textures:</span>
                    {BOARD_TEXTURE_PRESETS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setBoardInput(p.board);
                          runTextureAnalysis(p.board);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                          boardInput.trim().toLowerCase() === p.board.toLowerCase()
                            ? 'bg-amber-600/25 border-amber-400 text-amber-200'
                            : 'bg-[#121417] border-[#2a2f37] text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                {textureAnalysis?.error ? (
                  <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 text-xs text-rose-200">
                    {textureAnalysis.error}
                  </div>
                ) : textureAnalysis ? (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                    {/* Equity & C-Bet Guidance */}
                    <div className="lg:col-span-5 space-y-4">
                      <div className="rounded-xl border border-[#2a2f37] bg-[#1a1d22] p-4 space-y-3">
                        <div className="flex items-center justify-between text-xs text-slate-400">
                          <span>Board: <strong className="text-white font-mono">{textureAnalysis.boardCodes.join(' ')}</strong></span>
                          <span className="font-mono tabular-nums">
                            {textureAnalysis.ipComboCount} vs {textureAnalysis.oopComboCount} combos
                          </span>
                        </div>

                        {/* Equity Bar */}
                        <div className="space-y-1.5">
                          <div className="flex justify-between text-xs font-bold tabular-nums">
                            <span className="text-emerald-400">IP Equity {textureAnalysis.ipEquity.toFixed(1)}%</span>
                            <span className="text-sky-400">OOP Equity {textureAnalysis.oopEquity.toFixed(1)}%</span>
                          </div>
                          <div className="h-3 w-full rounded-full overflow-hidden bg-sky-600/50 flex">
                            <div
                              className="bg-emerald-500 h-full transition-all"
                              style={{ width: `${textureAnalysis.ipEquity}%` }}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <div className="rounded-lg bg-[#121417] border border-[#2a2f37] p-2.5">
                            <div className="text-[11px] text-slate-400">Range Equity Edge</div>
                            <div className={`text-sm font-bold font-mono tabular-nums ${textureAnalysis.equityDelta >= 0 ? 'text-emerald-400' : 'text-sky-400'}`}>
                              {textureAnalysis.equityDelta >= 0 ? 'IP +' : 'OOP +'}{Math.abs(textureAnalysis.equityDelta).toFixed(1)}%
                            </div>
                          </div>
                          <div className="rounded-lg bg-[#121417] border border-[#2a2f37] p-2.5">
                            <div className="text-[11px] text-slate-400">Nut Share (Two Pair+)</div>
                            <div className="text-sm font-bold font-mono text-white tabular-nums">
                              {textureAnalysis.ipNutPct.toFixed(1)}% vs {textureAnalysis.oopNutPct.toFixed(1)}%
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="rounded-xl border border-amber-500/35 bg-amber-950/15 p-4 space-y-2">
                        <div className="text-xs font-bold text-amber-300 uppercase tracking-wider">
                          Solver Strategy Guidance
                        </div>
                        <div className="text-sm font-bold text-white">{textureAnalysis.cbetGuidance.headline}</div>
                        <div className="flex flex-wrap gap-3 text-xs font-mono tabular-nums">
                          <span>Freq: <strong className="text-emerald-300">{textureAnalysis.cbetGuidance.recommendedFreq}</strong></span>
                          <span>Sizing: <strong className="text-amber-300">{textureAnalysis.cbetGuidance.preferredSizing}</strong></span>
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed">{textureAnalysis.cbetGuidance.reason}</p>
                      </div>
                    </div>

                    {/* 12-Bucket Distribution */}
                    <div className="lg:col-span-7 rounded-xl border border-[#2a2f37] bg-[#1a1d22] p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                          Made Hand &amp; Draw Distribution (% of Range)
                        </h3>
                        <div className="flex items-center gap-3 text-[11px]">
                          <span className="flex items-center gap-1 text-emerald-300">
                            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> IP
                          </span>
                          <span className="flex items-center gap-1 text-sky-300">
                            <span className="w-2.5 h-2.5 rounded-sm bg-sky-500" /> OOP
                          </span>
                        </div>
                      </div>
                      <div className="space-y-2">
                        {textureAnalysis.categories.map((cat) => (
                          <div key={cat.id} className="space-y-1">
                            <div className="flex items-center justify-between text-[11px] tabular-nums">
                              <span className="text-slate-200 font-medium">{cat.label}</span>
                              <span className="font-mono text-slate-400">
                                <span className="text-emerald-300">{cat.ipPct.toFixed(1)}%</span>
                                {' vs '}
                                <span className="text-sky-300">{cat.oopPct.toFixed(1)}%</span>
                              </span>
                            </div>
                            <div className="grid grid-cols-2 gap-1.5">
                              <div className="h-2 rounded-full bg-[#121417] overflow-hidden">
                                <div
                                  className="h-full bg-emerald-500 rounded-full"
                                  style={{ width: `${Math.min(100, cat.ipPct * 2)}%` }}
                                />
                              </div>
                              <div className="h-2 rounded-full bg-[#121417] overflow-hidden">
                                <div
                                  className="h-full bg-sky-500 rounded-full"
                                  style={{ width: `${Math.min(100, cat.oopPct * 2)}%` }}
                                />
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              /* Postflop C-Bet & Defense Quiz */
              <div className="space-y-4">
                <div className="rounded-xl border border-[#2a2f37] bg-[#1a1d22] p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { id: 'all', label: 'All Streets' },
                      { id: 'flop', label: 'Flop' },
                      { id: 'turn', label: 'Turn' },
                      { id: 'river', label: 'River' },
                    ].map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          setPfStreetFilter(st.id);
                          setPfSpot(generatePostflopQuizSpot(st.id));
                          setPfAnswer(null);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                          pfStreetFilter === st.id
                            ? 'bg-sky-600 text-white'
                            : 'bg-[#121417] border border-[#2a2f37] text-slate-400 hover:text-white'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-3 text-xs tabular-nums">
                    <span>
                      Accuracy:{' '}
                      <strong className="text-emerald-400">
                        {pfScore.played > 0 ? Math.round((pfScore.correct / pfScore.played) * 100) : 0}%
                      </strong>{' '}
                      <span className="text-slate-500">({pfScore.correct}/{pfScore.played})</span>
                    </span>
                    <span className="flex items-center gap-1">
                      <Flame size={13} className="text-amber-400" />
                      <strong>{pfScore.streak}</strong>
                    </span>
                  </div>
                </div>

                {pfSpot && (
                  <div className="rounded-2xl border border-[#2a2f37] bg-[#1a1d22] p-5 sm:p-6 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-[11px] uppercase tracking-wider font-bold text-amber-400">
                          {pfSpot.spotType}
                        </span>
                        <h3 className="text-base sm:text-lg font-bold text-white mt-0.5">{pfSpot.title}</h3>
                        <p className="text-xs text-slate-400 mt-0.5">{pfSpot.contextLine}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums">
                        <span className="px-2.5 py-1 rounded-lg bg-[#121417] border border-[#2a2f37] text-emerald-300 font-bold">
                          Hero: {pfSpot.heroPos}
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-[#121417] border border-[#2a2f37] text-amber-300 font-bold">
                          Pot: {pfSpot.potBb} BB
                        </span>
                        {pfSpot.mdfPct != null && (
                          <span className="px-2.5 py-1 rounded-lg bg-[#121417] border border-[#2a2f37] text-sky-300 font-bold">
                            MDF: {pfSpot.mdfPct}%
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Board & Hero Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="rounded-xl bg-[#10261d] border border-emerald-700/40 p-4 flex flex-col items-center justify-center gap-2">
                        <span className="text-[11px] uppercase tracking-wider font-bold text-emerald-300/80">
                          Community Board
                        </span>
                        <div className="flex flex-wrap items-center justify-center gap-2">
                          {pfSpot.boardUi.map((crd, idx) => (
                            <CardTile key={idx} card={crd} />
                          ))}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#121417] border border-[#2a2f37] p-4 flex flex-col items-center justify-center gap-2">
                        <span className="text-[11px] uppercase tracking-wider font-bold text-slate-400">
                          Your Hand ({pfSpot.heroPos})
                        </span>
                        <div className="flex items-center justify-center gap-2">
                          {pfSpot.heroUi.map((crd, idx) => (
                            <CardTile key={idx} card={crd} />
                          ))}
                        </div>
                      </div>
                    </div>

                    {!pfAnswer ? (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {pfSpot.actions.map((act) => (
                          <button
                            key={act.id}
                            type="button"
                            onClick={() => {
                              const res = gradePostflopQuizDecision(pfSpot, act.id);
                              setPfAnswer(res);
                              const ok = res.isOptimal || res.isAcceptable;
                              setPfScore((prev) => ({
                                played: prev.played + 1,
                                correct: prev.correct + (ok ? 1 : 0),
                                streak: ok ? prev.streak + 1 : 0,
                              }));
                            }}
                            style={{ backgroundColor: act.color }}
                            className="py-3.5 px-4 rounded-xl text-white font-bold text-sm hover:brightness-110 cursor-pointer shadow-lg transition-all"
                          >
                            {act.label}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div
                          className={`p-4 rounded-xl border space-y-2 ${
                            pfAnswer.isOptimal
                              ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-100'
                              : pfAnswer.isAcceptable
                              ? 'bg-amber-950/40 border-amber-500/50 text-amber-100'
                              : 'bg-rose-950/40 border-rose-500/50 text-rose-100'
                          }`}
                        >
                          <div className="font-bold text-sm flex items-center gap-2">
                            {pfAnswer.isOptimal ? (
                              <CheckCircle2 size={18} className="text-emerald-400" />
                            ) : pfAnswer.isAcceptable ? (
                              <AlertTriangle size={18} className="text-amber-400" />
                            ) : (
                              <XCircle size={18} className="text-rose-400" />
                            )}
                            <span>{pfAnswer.verdictLabel}</span>
                          </div>
                          {pfAnswer.equityNote && (
                            <div className="text-xs font-mono text-slate-200/90">{pfAnswer.equityNote}</div>
                          )}
                          <p className="text-xs leading-relaxed text-slate-200">{pfAnswer.explanation}</p>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setPfSpot(generatePostflopQuizSpot(pfStreetFilter));
                            setPfAnswer(null);
                          }}
                          className="w-full py-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-sm cursor-pointer transition-colors"
                        >
                          Next Postflop Spot
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
