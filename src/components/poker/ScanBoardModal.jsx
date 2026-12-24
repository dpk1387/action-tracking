import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { Camera, Upload, X, Loader2, Check, AlertTriangle, Trash2, RotateCcw, SwitchCamera } from 'lucide-react';
import {
  effectiveHoleSize,
  isIndianPokerVariant,
  normalizeIndianPokerConfig,
  indianPokerRankDisplay,
  SUIT_SYMBOL,
  parseCards,
  variantRanks,
  INDIAN_POKER_SHORT_20_SUITS,
} from '@/lib/poker';

const MAX_DIMENSION = 1280;
const JPEG_QUALITY = 0.82;

function compressImageToJpeg(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
      img.onload = () => {
        try {
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (!w || !h) {
            reject(new Error('Could not determine image dimensions.'));
            return;
          }
          if (w > MAX_DIMENSION || h > MAX_DIMENSION) {
            const scale = MAX_DIMENSION / Math.max(w, h);
            w = Math.max(1, Math.round(w * scale));
            h = Math.max(1, Math.round(h * scale));
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas is unavailable in this browser.'));
            return;
          }
          ctx.fillStyle = '#000000';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
          const base64 = dataUrl.split(',')[1] || '';
          resolve({ dataUrl, base64, mimeType: 'image/jpeg' });
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Image compression failed.'));
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function cardSuitColor(suit) {
  if (suit === 'h') return 'text-rose-600';
  if (suit === 'd') return 'text-blue-600';
  if (suit === 'c') return 'text-emerald-700';
  if (suit === 'r') return 'text-rose-600';
  return 'text-slate-900';
}

function CardPill({ card, ipCfg, isIndianPoker, isRankOnly, onRemove }) {
  const isJoker = card.rank === 'JK';
  const rankText = isJoker
    ? 'JK'
    : isIndianPoker
      ? indianPokerRankDisplay(card.rank, ipCfg)
      : card.rank === 'T'
        ? '10'
        : card.rank;
  const suitGlyph = isRankOnly ? '' : isJoker ? (card.suit === 'r' ? '★' : '☆') : (SUIT_SYMBOL[card.suit] || '');
  return (
    <span className="relative inline-flex items-center justify-center min-w-[2.25rem] h-11 px-1.5 rounded-lg bg-slate-100 border border-slate-300 shadow-sm font-black text-sm select-none">
      <span className={`leading-none ${cardSuitColor(card.suit)}`}>
        {rankText}
        {suitGlyph && <span className="ml-0.5 text-xs">{suitGlyph}</span>}
      </span>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-[10px] leading-none flex items-center justify-center cursor-pointer shadow"
          title="Remove card"
          aria-label="Remove card"
        >
          ×
        </button>
      )}
    </span>
  );
}

export default function ScanBoardModal({
  open,
  onClose,
  hand,
  nonFolded = [],
  onApplyBoard,
  onApplyHoleCards,
  defaultBoardIndex = 1,
}) {
  const cameraInputRef = useRef(null);
  const uploadInputRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const isOpenRef = useRef(open);
  isOpenRef.current = open;

  const variant = hand?.variant || 'nlh';
  const isIndianPoker = isIndianPokerVariant(variant);
  const ipCfg = useMemo(
    () => (isIndianPoker ? normalizeIndianPokerConfig(hand?.indianPokerConfig) : null),
    [isIndianPoker, hand?.indianPokerConfig]
  );
  const hasSuitTiebreaker = isIndianPoker && ipCfg?.deckType === 'standard_52' && ipCfg?.tieBreaker === 'suit_rank';
  const isRankOnly = isIndianPoker && !hasSuitTiebreaker;
  const holeSize = effectiveHoleSize(hand || {});
  const isDouble = Boolean(hand?.doubleBoard) || Number(hand?.runTimes) >= 2;
  const isTriple = Number(hand?.bombBoards) >= 3 || Number(hand?.runTimes) >= 3;
  const expectedBoardLen = (variant === 'three_two_one' || variant === 'ocean') ? 6 : 5;

  const activePlayers = useMemo(() => {
    if (Array.isArray(nonFolded) && nonFolded.length > 0) return nonFolded;
    return (hand?.players || []).filter((p) => p.status !== 'folded');
  }, [nonFolded, hand?.players]);

  const otherPlayers = useMemo(() => {
    const activeIds = new Set(activePlayers.map((p) => p.id));
    return (hand?.players || []).filter((p) => !activeIds.has(p.id));
  }, [activePlayers, hand?.players]);

  const [previewUrl, setPreviewUrl] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [facingMode, setFacingMode] = useState('environment');
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState('');
  const [warnings, setWarnings] = useState('');
  const [hasResult, setHasResult] = useState(false);

  const [boardCards, setBoardCards] = useState([]);
  const [boardTarget, setBoardTarget] = useState(defaultBoardIndex || 1);
  const [boardAddText, setBoardAddText] = useState('');

  const [holeGroups, setHoleGroups] = useState([]);
  const [assignments, setAssignments] = useState({}); // groupId -> playerId | ''
  const [groupAddTexts, setGroupAddTexts] = useState({});

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try { t.stop(); } catch { /* noop */ }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setCameraStarting(false);
  }, []);

  useEffect(() => {
    if (open) {
      setBoardTarget(defaultBoardIndex || 1);
    } else {
      stopCamera();
      setPreviewUrl('');
      setScanning(false);
      setError('');
      setWarnings('');
      setHasResult(false);
      setBoardCards([]);
      setBoardAddText('');
      setHoleGroups([]);
      setAssignments({});
      setGroupAddTexts({});
    }
  }, [open, defaultBoardIndex, stopCamera]);

  useEffect(() => () => {
    stopCamera();
  }, [stopCamera]);

  useEffect(() => {
    if (!cameraActive || !videoRef.current || !streamRef.current) return;
    const videoEl = videoRef.current;
    if (videoEl.srcObject !== streamRef.current) {
      videoEl.srcObject = streamRef.current;
    }
    videoEl.play().catch(() => {});
  }, [cameraActive]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const duplicatePlayerIds = useMemo(() => {
    const counts = {};
    Object.values(assignments).forEach((pid) => {
      if (!pid) return;
      counts[pid] = (counts[pid] || 0) + 1;
    });
    return new Set(Object.entries(counts).filter(([, c]) => c > 1).map(([pid]) => pid));
  }, [assignments]);

  const scanImagePayload = async ({ dataUrl, base64, mimeType }) => {
    setError('');
    setWarnings('');
    setHasResult(false);
    setPreviewUrl(dataUrl);
    setScanning(true);

    try {
      const res = await fetch('/api/scan-board', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: base64,
          mimeType,
          variant,
          holeSize,
          expectedBoardLen,
          isIndianPoker,
          isRankOnly,
          ipDeckType: ipCfg?.deckType || 'standard_52',
          allowJokers: Boolean(isIndianPoker && ipCfg?.jokers !== 'off'),
          playerCount: (hand?.players || []).length,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || `Scan failed (${res.status}).`);
      }

      const nextBoard = Array.isArray(data.board) ? data.board : [];
      const nextGroups = (Array.isArray(data.holeGroups) ? data.holeGroups : []).map((g, idx) => ({
        id: `grp_${Date.now()}_${idx}`,
        label: g.label || `Hand ${idx + 1}`,
        positionHint: g.positionHint || '',
        cards: Array.isArray(g.cards) ? g.cards : [],
      }));

      setBoardCards(nextBoard);
      setHoleGroups(nextGroups);
      setWarnings(data.warnings || '');
      setHasResult(true);

      const initAssign = {};
      nextGroups.forEach((g) => {
        initAssign[g.id] = '';
      });
      setAssignments(initAssign);
      setGroupAddTexts({});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not scan photo.');
    } finally {
      setScanning(false);
    }
  };

  const startCamera = async (requestedFacing = facingMode) => {
    if (!navigator.mediaDevices?.getUserMedia) {
      cameraInputRef.current?.click();
      return;
    }
    stopCamera();
    setError('');
    setWarnings('');
    setHasResult(false);
    setPreviewUrl('');
    setCameraStarting(true);

    try {
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: requestedFacing },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
      } catch (firstErr) {
        if (firstErr?.name === 'OverconstrainedError' || firstErr?.name === 'ConstraintNotSatisfiedError') {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        } else {
          throw firstErr;
        }
      }

      if (!isOpenRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;
      setFacingMode(requestedFacing);
      setCameraActive(true);
      setCameraStarting(false);
    } catch (err) {
      stopCamera();
      const name = err?.name || '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setError('Camera access was blocked. Allow camera permission in your browser/app settings, or use Upload Photo.');
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setError('No camera was found on this device. Use Upload Photo instead.');
      } else {
        setError(err?.message || 'Could not open camera. Try Upload Photo instead.');
      }
    }
  };

  const captureFromCamera = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setError('Camera is still warming up—wait a moment and tap Snap Photo again.');
      return;
    }
    let w = video.videoWidth;
    let h = video.videoHeight;
    if (w > MAX_DIMENSION || h > MAX_DIMENSION) {
      const scale = MAX_DIMENSION / Math.max(w, h);
      w = Math.max(1, Math.round(w * scale));
      h = Math.max(1, Math.round(h * scale));
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setError('Canvas capture is unavailable in this browser.');
      return;
    }
    ctx.drawImage(video, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    const base64 = dataUrl.split(',')[1] || '';
    stopCamera();
    await scanImagePayload({ dataUrl, base64, mimeType: 'image/jpeg' });
  };

  const handleFilePicked = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    stopCamera();

    setError('');
    setWarnings('');
    setHasResult(false);
    setScanning(true);

    try {
      const payload = await compressImageToJpeg(file);
      await scanImagePayload(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not scan photo.');
      setScanning(false);
    }
  };

  const parseOpts = useMemo(() => {
    if (isIndianPoker && ipCfg) {
      return {
        allowJokers: ipCfg.jokers !== 'off',
        oneAsAce: ipCfg.deckType === 'short_20',
        allowRankOnly: isRankOnly,
        allowedSuits: (!isRankOnly && ipCfg.deckType === 'short_20') ? INDIAN_POKER_SHORT_20_SUITS : undefined,
      };
    }
    return undefined;
  }, [isIndianPoker, ipCfg, isRankOnly]);

  const handleAddBoardCards = () => {
    if (!boardAddText.trim()) return;
    const { cards, error: perr } = parseCards(boardAddText, variantRanks(variant, ipCfg), parseOpts);
    if (perr || !cards.length) {
      setError(perr || 'Enter valid card(s), e.g. As Kd 7c.');
      return;
    }
    setError('');
    setBoardCards((prev) => [...prev, ...cards].slice(0, expectedBoardLen));
    setBoardAddText('');
  };

  const handleAddGroupCards = (groupId) => {
    const raw = (groupAddTexts[groupId] || '').trim();
    if (!raw) return;
    const { cards, error: perr } = parseCards(raw, variantRanks(variant, ipCfg), parseOpts);
    if (perr || !cards.length) {
      setError(perr || (isRankOnly ? 'Enter a valid rank.' : 'Enter valid card(s), e.g. As Kd.'));
      return;
    }
    setError('');
    setHoleGroups((prev) =>
      prev.map((g) => (g.id === groupId ? { ...g, cards: [...g.cards, ...cards].slice(0, holeSize) } : g))
    );
    setGroupAddTexts((prev) => ({ ...prev, [groupId]: '' }));
  };

  const handleRemoveGroup = (groupId) => {
    setHoleGroups((prev) => prev.filter((g) => g.id !== groupId));
    setAssignments((prev) => {
      const next = { ...prev };
      delete next[groupId];
      return next;
    });
  };

  const assignedGroupCount = useMemo(
    () => holeGroups.filter((g) => g.cards.length > 0 && assignments[g.id]).length,
    [holeGroups, assignments]
  );

  const canApply =
    hasResult &&
    !scanning &&
    duplicatePlayerIds.size === 0 &&
    ((!isIndianPoker && boardCards.length > 0 && Boolean(onApplyBoard)) ||
      (assignedGroupCount > 0 && Boolean(onApplyHoleCards)));

  const handleApply = () => {
    if (duplicatePlayerIds.size > 0) {
      setError('Each player can only be assigned to one hand. Fix duplicate selections before applying.');
      return;
    }
    if (!isIndianPoker && boardCards.length > 0 && onApplyBoard) {
      onApplyBoard(boardTarget, boardCards);
    }
    if (onApplyHoleCards) {
      holeGroups.forEach((g) => {
        const pid = assignments[g.id];
        if (!pid || g.cards.length === 0) return;
        onApplyHoleCards(pid, g.cards);
      });
    }
    onClose?.();
  };

  const resetToPicker = () => {
    stopCamera();
    setPreviewUrl('');
    setHasResult(false);
    setError('');
    setWarnings('');
    setBoardCards([]);
    setHoleGroups([]);
    setAssignments({});
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-700 bg-[#151921] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-[#12161d] shrink-0">
          <div className="flex items-center gap-2">
            <Camera size={17} className="text-amber-400" />
            <div>
              <h3 className="text-sm font-bold text-white leading-tight">
                {isIndianPoker ? 'Scan Forehead Cards' : 'Scan Board & Hands'}
              </h3>
              <p className="text-[11px] text-slate-400 leading-tight">
                Snap the table — assign any visible hole cards to the right player
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Hidden file inputs */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={handleFilePicked}
        />
        <input
          ref={uploadInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/*"
          className="hidden"
          onChange={handleFilePicked}
        />

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {(cameraActive || cameraStarting) && (
            <div className="space-y-3">
              <div className="relative rounded-xl overflow-hidden border border-slate-700 bg-black aspect-[4/3] max-h-72 mx-auto flex items-center justify-center">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                {cameraStarting && (
                  <div className="absolute inset-0 bg-black/75 flex flex-col items-center justify-center gap-2">
                    <Loader2 size={24} className="text-amber-400 animate-spin" />
                    <span className="text-xs font-semibold text-slate-200">Opening camera...</span>
                  </div>
                )}
                {cameraActive && !cameraStarting && (
                  <div className="pointer-events-none absolute inset-4 border-2 border-dashed border-amber-400/50 rounded-lg" />
                )}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={!cameraActive || cameraStarting}
                  onClick={captureFromCamera}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold text-sm cursor-pointer transition-colors"
                >
                  <Camera size={16} />
                  Snap Photo
                </button>
                <button
                  type="button"
                  disabled={cameraStarting}
                  onClick={() => startCamera(facingMode === 'environment' ? 'user' : 'environment')}
                  className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#1d232e] hover:bg-[#262e3d] border border-slate-600 text-slate-200 font-semibold text-xs cursor-pointer"
                  title="Switch between front and rear cameras"
                >
                  <SwitchCamera size={15} />
                  Flip
                </button>
                <button
                  type="button"
                  onClick={stopCamera}
                  className="px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs cursor-pointer border border-slate-700"
                >
                  Back
                </button>
              </div>
            </div>
          )}

          {!previewUrl && !scanning && !cameraActive && !cameraStarting && (
            <div className="rounded-xl border border-dashed border-slate-700 bg-[#101319] p-6 text-center space-y-4">
              <div className="mx-auto w-12 h-12 rounded-full bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
                <Camera size={24} className="text-amber-400" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-white">
                  Hold your camera flat above the table
                </p>
                <p className="text-xs text-slate-400 max-w-sm mx-auto">
                  {isIndianPoker
                    ? 'Capture the face-up cards in one shot. You will pick which player owns each card.'
                    : 'Capture the board cards (and any face-up player hands in frame). You can review and edit everything before applying.'}
                </p>
              </div>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => startCamera('environment')}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer transition-colors"
                >
                  <Camera size={16} />
                  Take Photo
                </button>
                <button
                  type="button"
                  onClick={() => uploadInputRef.current?.click()}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1d232e] hover:bg-[#262e3d] border border-slate-600 text-slate-100 font-semibold text-sm cursor-pointer transition-colors"
                >
                  <Upload size={16} />
                  Upload Photo
                </button>
              </div>
            </div>
          )}

          {previewUrl && !cameraActive && !cameraStarting && (
            <div className="space-y-3">
              <div className="relative rounded-xl overflow-hidden border border-slate-800 bg-black">
                <img
                  src={previewUrl}
                  alt="Scanned table"
                  className="w-full max-h-52 object-contain mx-auto"
                />
                {scanning && (
                  <div className="absolute inset-0 bg-black/65 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2">
                    <Loader2 size={24} className="text-amber-400 animate-spin" />
                    <span className="text-xs font-semibold text-slate-200">Reading cards from photo...</span>
                  </div>
                )}
              </div>

              {!scanning && (
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={resetToPicker}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                  >
                    <RotateCcw size={13} />
                    Retake / choose another photo
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => startCamera('environment')}
                      className="text-[11px] font-semibold text-amber-300 hover:text-amber-200 cursor-pointer"
                    >
                      New camera shot
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-700/70 bg-rose-950/60 px-3 py-2 text-xs text-rose-200">
              <AlertTriangle size={14} className="shrink-0 mt-0.5 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {warnings && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-700/60 bg-amber-950/50 px-3 py-2 text-xs text-amber-200">
              <AlertTriangle size={14} className="shrink-0 mt-0.5 text-amber-400" />
              <span>{warnings}</span>
            </div>
          )}

          {hasResult && !scanning && (
            <div className="space-y-4">
              {/* Board cards section */}
              {!isIndianPoker && (
                <div className="rounded-xl border border-slate-800 bg-[#10141b] p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
                      Board Cards ({boardCards.length}/{expectedBoardLen})
                    </span>
                    {(isDouble || isTriple) && (
                      <div className="flex items-center gap-1">
                        {[1, 2, ...(isTriple ? [3] : [])].map((bi) => (
                          <button
                            key={bi}
                            type="button"
                            onClick={() => setBoardTarget(bi)}
                            className={`px-2 py-0.5 rounded text-[11px] font-bold cursor-pointer border ${
                              boardTarget === bi
                                ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                                : 'bg-[#171b24] border-slate-700 text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            Board {bi}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {boardCards.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {boardCards.map((c, idx) => (
                        <CardPill
                          key={`${c.rank}${c.suit}_${idx}`}
                          card={c}
                          ipCfg={ipCfg}
                          isIndianPoker={isIndianPoker}
                          isRankOnly={isRankOnly}
                          onRemove={() => setBoardCards((prev) => prev.filter((_, i) => i !== idx))}
                        />
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">No board cards detected in this photo. You can type them below or leave empty.</p>
                  )}

                  <div className="flex items-center gap-2 pt-1">
                    <input
                      value={boardAddText}
                      onChange={(e) => setBoardAddText(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleAddBoardCards()}
                      placeholder="Add card(s), e.g. As Kd 7c"
                      className="flex-1 rounded-lg bg-[#161a23] border border-slate-700 focus:border-amber-500 px-2.5 py-1.5 text-xs text-white font-mono focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddBoardCards}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-100 cursor-pointer border border-slate-600"
                    >
                      Add
                    </button>
                  </div>
                </div>
              )}

              {/* Hole cards assignment section */}
              <div className="rounded-xl border border-slate-800 bg-[#10141b] p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
                    {isIndianPoker ? 'Detected Forehead Cards' : 'Player Hole Cards in Frame'} ({holeGroups.length})
                  </span>
                </div>

                {holeGroups.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    No player hole cards were detected in frame. You can still apply the board cards above.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {holeGroups.map((g, gIdx) => {
                      const assignedPid = assignments[g.id] || '';
                      const isDup = assignedPid && duplicatePlayerIds.has(assignedPid);
                      return (
                        <div
                          key={g.id}
                          className={`rounded-lg border p-2.5 space-y-2 ${
                            isDup
                              ? 'border-rose-600/80 bg-rose-950/25'
                              : assignedPid
                                ? 'border-emerald-700/60 bg-emerald-950/15'
                                : 'border-slate-700/80 bg-[#151a23]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-200 truncate">
                                {g.label || `Hand ${gIdx + 1}`}
                              </div>
                              {g.positionHint && (
                                <div className="text-[11px] text-slate-400 truncate">{g.positionHint}</div>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveGroup(g.id)}
                              className="p-1 rounded text-slate-400 hover:text-rose-400 hover:bg-slate-800/80 cursor-pointer shrink-0"
                              title="Ignore this hand"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {g.cards.map((c, cIdx) => (
                              <CardPill
                                key={`${g.id}_${c.rank}${c.suit}_${cIdx}`}
                                card={c}
                                ipCfg={ipCfg}
                                isIndianPoker={isIndianPoker}
                                isRankOnly={isRankOnly}
                                onRemove={() =>
                                  setHoleGroups((prev) =>
                                    prev.map((item) =>
                                      item.id === g.id
                                        ? { ...item, cards: item.cards.filter((_, i) => i !== cIdx) }
                                        : item
                                    )
                                  )
                                }
                              />
                            ))}
                          </div>

                          <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-0.5">
                            <select
                              value={assignedPid}
                              onChange={(e) => {
                                const val = e.target.value;
                                setAssignments((prev) => ({ ...prev, [g.id]: val }));
                                setError('');
                              }}
                              className={`flex-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold focus:outline-none ${
                                isDup
                                  ? 'bg-rose-950/60 border-rose-500 text-rose-100'
                                  : 'bg-[#0e1218] border-slate-600 text-white focus:border-amber-500'
                              }`}
                            >
                              <option value="">Assign to player... (skip)</option>
                              {activePlayers.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name} (Seat {p.seat})
                                </option>
                              ))}
                              {otherPlayers.length > 0 && (
                                <optgroup label="Folded">
                                  {otherPlayers.map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.name} (Seat {p.seat}) — folded
                                    </option>
                                  ))}
                                </optgroup>
                              )}
                            </select>
                            <div className="flex items-center gap-1.5 sm:w-40">
                              <input
                                value={groupAddTexts[g.id] || ''}
                                onChange={(e) =>
                                  setGroupAddTexts((prev) => ({ ...prev, [g.id]: e.target.value }))
                                }
                                onKeyDown={(e) => e.key === 'Enter' && handleAddGroupCards(g.id)}
                                placeholder={isRankOnly ? 'Add rank' : 'Add card'}
                                className="w-full rounded-lg bg-[#0e1218] border border-slate-700 focus:border-amber-500 px-2 py-1.5 text-xs text-white font-mono focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => handleAddGroupCards(g.id)}
                                className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-100 cursor-pointer border border-slate-600 shrink-0"
                              >
                                +
                              </button>
                            </div>
                          </div>
                          {isDup && (
                            <p className="text-[11px] text-rose-300">
                              This player is assigned to more than one hand. Pick a different player or skip one.
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-slate-800 bg-[#12161d] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer border border-slate-700"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canApply}
            onClick={handleApply}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-xs font-bold cursor-pointer transition-colors"
          >
            <Check size={14} />
            Apply Scanned Cards
          </button>
        </div>
      </div>
    </div>
  );
}
