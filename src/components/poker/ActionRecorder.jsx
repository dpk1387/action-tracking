import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Mic, MicOff, Undo2, ArrowRight, Sparkles, HelpCircle } from 'lucide-react';
import { parseVoiceCommand } from '@/lib/voiceCommands';
import { bettingFrozen, potTotal, getDisplayStreetBet } from '@/lib/poker';

export default function ActionRecorder({
  hand,
  onAction,
  onUndo,
  canUndo,
  onNextHand,
  onBatchAction,
  hideAmounts = false,
  activeUnit = 'chips',
  currency = '$',
}) {
  const [voiceOn, setVoiceOn] = useState(false);
  const [voiceMsg, setVoiceMsg] = useState('');
  const [voiceInterim, setVoiceInterim] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);

  const voiceOnRef = useRef(voiceOn);
  voiceOnRef.current = voiceOn;
  const recognitionRef = useRef(null);
  const voiceFragmentRef = useRef(null);

  const cp = useMemo(() => {
    if (!hand || !hand.players || hand.currentPlayer < 0) return null;
    return hand.players[hand.currentPlayer] || null;
  }, [hand]);

  const showVoiceMsg = (m) => {
    setVoiceMsg(m);
    if (m) {
      setTimeout(() => setVoiceMsg((cur) => (cur === m ? '' : cur)), 4000);
    }
  };

  const buildVoiceCtx = (actorPlayer = cp) => {
    if (!actorPlayer || !hand) return {};
    const currentBet = hand.currentBet || 0;
    const actorBet = getDisplayStreetBet(hand, actorPlayer);
    const toCallAmount = Math.max(0, currentBet - actorBet);
    const stack = actorPlayer.stack || 0;
    const canCheck = toCallAmount === 0;
    const canCall = toCallAmount > 0 && stack > 0;
    const minRaiseTo = hand.minRaiseTo || (currentBet > 0 ? currentBet * 2 : (hand.bigBlind || hand.smallBlind || 20));
    const maxTotal = actorBet + stack;

    return {
      canCheck,
      canCall,
      canRaise: stack > toCallAmount,
      canFold: true,
      toCallAmount,
      currentBet,
      stack,
      minRaiseTo,
      maxTotal,
      isPL: hand.gameType === 'pl',
      potRaiseTo: potTotal(hand) + currentBet * 2,
    };
  };

  // Helper to parse target player descriptor (seat number, position string like "BTN", "BB", or player name)
  const resolveTargetPlayer = (targetStr) => {
    if (!hand || !Array.isArray(hand.players)) return null;
    const clean = String(targetStr || '').trim().toLowerCase();
    if (!clean) return null;

    // 1. By seat number: "seat 3", "3"
    const seatMatch = clean.match(/(?:seat\s*)?(\d+)/);
    if (seatMatch) {
      const sNum = Number(seatMatch[1]);
      const found = hand.players.find((p) => Number(p.seat) === sNum && p.status !== 'folded');
      if (found) return found;
    }

    // 2. By position / role name: "btn", "button", "sb", "bb", "utg", "co", "hj", "mp"
    const posMap = {
      btn: hand.buttonSeat,
      button: hand.buttonSeat,
    };
    if (posMap[clean] != null) {
      const found = hand.players.find((p) => Number(p.seat) === Number(posMap[clean]) && p.status !== 'folded');
      if (found) return found;
    }

    // 3. By exact or partial player name
    const byName = hand.players.find((p) => p.name && p.name.toLowerCase().includes(clean) && p.status !== 'folded');
    if (byName) return byName;

    return null;
  };

  const executeVoiceParsed = (res) => {
    if (!res || res.type === 'reject') {
      showVoiceMsg(res?.reason || 'Could not understand command');
      return;
    }
    if (res.type === 'undoThen') {
      if (canUndo && onUndo) onUndo();
      if (res.then && cp) {
        onAction(cp.id, res.then.action, res.then.amount);
        showVoiceMsg(`Undone & ${res.then.label || res.then.action}`);
      }
      return;
    }
    if (res.type === 'action' && cp) {
      onAction(cp.id, res.action, res.amount);
      showVoiceMsg(res.label || res.action);
    }
  };

  const processBatchCommand = (text) => {
    const lower = text.toLowerCase().trim();

    // Pattern 1: "folds to [target]" (e.g. "folds to seat 5", "folds to button", "folds to alice")
    const foldsToMatch = lower.match(/^folds?\s+to\s+(?:seat\s*)?(.+)$/);
    if (foldsToMatch) {
      const targetStr = foldsToMatch[1].trim();
      const targetPlayer = resolveTargetPlayer(targetStr);
      if (!targetPlayer) {
        showVoiceMsg(`Could not find active player matching "${targetStr}"`);
        return;
      }
      if (onBatchAction) {
        const count = onBatchAction('fold_to', targetPlayer.id);
        showVoiceMsg(`Folded ${count} player(s) up to ${targetPlayer.name}`);
      }
      return;
    }

    // Pattern 2: "limps to [target]" or "checks to [target]"
    const limpsToMatch = lower.match(/^(?:limps?|checks?)\s+to\s+(?:seat\s*)?(.+)$/);
    if (limpsToMatch) {
      const targetStr = limpsToMatch[1].trim();
      const targetPlayer = resolveTargetPlayer(targetStr);
      if (!targetPlayer) {
        showVoiceMsg(`Could not find active player matching "${targetStr}"`);
        return;
      }
      if (onBatchAction) {
        const count = onBatchAction('limp_to', targetPlayer.id);
        showVoiceMsg(`Checked / limped ${count} player(s) up to ${targetPlayer.name}`);
      }
      return;
    }

    // Pattern 3: "check around" (everyone checks to the end / option)
    if (/^check\s+around$|^check\s+it\s+around$/i.test(lower)) {
      if (onBatchAction) {
        const count = onBatchAction('check_around');
        showVoiceMsg(`Checked around (${count} players)`);
      }
      return;
    }

    // Pattern 4: "fold around" (everyone folds to the big blind / last player)
    if (/^fold\s+around$/i.test(lower)) {
      if (onBatchAction) {
        const count = onBatchAction('fold_around');
        showVoiceMsg(`Folded around (${count} players)`);
      }
      return;
    }

    // Fall back to regular single-player command parser
    if (!cp) {
      showVoiceMsg('No player to act right now');
      return;
    }
    const r = parseVoiceCommand(text, buildVoiceCtx());
    if (r.type === 'undoThen') {
      executeVoiceParsed(r);
      return;
    }
    if (r.type === 'undo') {
      if (canUndo && onUndo) {
        onUndo();
        showVoiceMsg('Undone');
      } else showVoiceMsg('Nothing to undo');
      return;
    }
    if (r.type === 'next') {
      showVoiceMsg('Use the Next Hand button');
      return;
    }
    if (r.type === 'confirm' || r.type === 'cancel') return;
    if (r.type === 'reject') {
      voiceFragmentRef.current = { text, at: Date.now() };
      showVoiceMsg(r.reason);
      return;
    }
    executeVoiceParsed(r);
  };

  const processVoiceTranscript = (transcript) => {
    const frag = voiceFragmentRef.current;
    if (frag && Date.now() - frag.at < 3000) {
      const combined = `${frag.text} ${transcript}`;
      voiceFragmentRef.current = null;
      processBatchCommand(combined);
      return;
    }
    voiceFragmentRef.current = null;
    processBatchCommand(transcript);
  };

  const processVoiceRef = useRef(processVoiceTranscript);
  processVoiceRef.current = processVoiceTranscript;

  useEffect(() => {
    voiceOnRef.current = voiceOn;
    if (!voiceOn) {
      try {
        recognitionRef.current?.stop();
      } catch {
        /* already stopped */
      }
      recognitionRef.current = null;
      voiceFragmentRef.current = null;
      setVoiceInterim('');
      return;
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      showVoiceMsg('Voice recognition not supported in this browser (try Chrome)');
      setVoiceOn(false);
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
        if (res.isFinal && txt.trim()) {
          setVoiceInterim('');
          processVoiceRef.current?.(txt.trim());
        } else if (txt.trim()) {
          setVoiceInterim(txt.trim());
        }
      }
    };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        showVoiceMsg('Microphone permission denied');
        setVoiceOn(false);
      }
    };
    rec.onend = () => {
      if (voiceOnRef.current) {
        try {
          rec.start();
        } catch {
          /* restart race */
        }
      }
    };
    recognitionRef.current = rec;
    try {
      rec.start();
    } catch {
      /* already started */
    }
    showVoiceMsg('Voice recording active — say "folds to seat 5", "raise to 40", "check around", or "fold"');
    return () => {
      try {
        rec.stop();
      } catch {
        /* noop */
      }
      if (recognitionRef.current === rec) recognitionRef.current = null;
    };
  }, [voiceOn]);

  return (
    <div className="rounded-2xl border border-slate-700 bg-[#161a22] p-3.5 shadow-xl space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setVoiceOn((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold text-xs cursor-pointer border transition-all ${
              voiceOn
                ? 'bg-rose-950 text-rose-300 border-rose-500 shadow-[0_0_12px_rgba(244,63,94,0.35)] animate-pulse'
                : 'bg-[#1e232f] hover:bg-[#252c3c] text-slate-200 border-slate-600'
            }`}
          >
            {voiceOn ? <Mic size={15} /> : <MicOff size={15} />}
            <span>Voice {voiceOn ? 'ON' : 'OFF'}</span>
          </button>
          <button
            type="button"
            onClick={() => setHelpOpen((h) => !h)}
            className="p-1.5 rounded-xl bg-[#1e232f] hover:bg-[#252c3c] text-slate-300 border border-slate-600 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            title="Voice Command Help"
          >
            <HelpCircle size={14} />
            <span className="hidden sm:inline">Commands</span>
          </button>
        </div>

        {canUndo && (
          <button
            type="button"
            onClick={onUndo}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#1e232f] hover:bg-[#252c3c] text-slate-200 border border-slate-600 text-xs font-semibold cursor-pointer transition-colors"
          >
            <Undo2 size={13} />
            <span>Undo</span>
          </button>
        )}
      </div>

      {(voiceMsg || voiceInterim) && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-950/30 px-3 py-1.5 text-xs flex items-center gap-2">
          <Sparkles size={14} className="text-amber-400 shrink-0" />
          <div className="truncate text-amber-200">
            {voiceMsg && <span>{voiceMsg}</span>}
            {voiceInterim && <span className="text-slate-400 ml-1.5">…{voiceInterim}</span>}
          </div>
        </div>
      )}

      {helpOpen && (
        <div className="rounded-xl border border-slate-700 bg-[#11141a] p-3 text-xs space-y-2 text-slate-300">
          <div className="font-bold text-amber-300 uppercase tracking-wider text-[10px]">Time-Saving Batch Commands</div>
          <ul className="space-y-1 pl-4 list-disc text-slate-200">
            <li><strong className="text-white">Folds to Seat 5 / Folds to Button / Folds to Alice:</strong> Automatically folds all players in turn up to that player.</li>
            <li><strong className="text-white">Limps to / Checks to [Seat/Position/Name]:</strong> Checks or calls down the line until action reaches that player.</li>
            <li><strong className="text-white">Check Around:</strong> Checks through all remaining active players to the end of the street.</li>
            <li><strong className="text-white">Fold Around:</strong> Folds all remaining players around to the big blind.</li>
          </ul>
          <div className="font-bold text-amber-300 uppercase tracking-wider text-[10px] pt-1">Standard Action Commands</div>
          <p className="text-[11px] text-slate-400">
            &ldquo;Raise to 40&rdquo;, &ldquo;Call&rdquo;, &ldquo;Check&rdquo;, &ldquo;Fold&rdquo;, &ldquo;All in&rdquo;, &ldquo;Undo&rdquo;.
          </p>
        </div>
      )}

      {cp && !bettingFrozen(hand) && (
        <div className="flex items-center justify-between text-xs text-slate-400 px-1">
          <span>Action on: <strong className="text-white">{cp.name}</strong> (Seat {cp.seat})</span>
          <span className="text-[11px] text-amber-400 font-mono">
            {cp.currentBet > 0 ? `Bet ${cp.currentBet}` : 'First to act'}
          </span>
        </div>
      )}
    </div>
  );
}
