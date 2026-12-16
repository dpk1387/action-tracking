// Voice command grammar for the live tracker.
//
// Deliberately strict: a transcript only parses if the WHOLE utterance matches
// a command template (optional leading filler, then a verb, then at most one
// amount). Table talk like "I need to call someone" never matches: it does not
// start with an allowed verb and carries trailing non-amount words.
// Amounts may be digits ("40") or number words ("forty", "a hundred sixty").
// Ambiguous amounts (two different numbers, out-of-range) are rejected, never
// guessed. The recorder re-validates the result against the live game state
// before executing. No confirmation step: mistakes are fixed with "undo".

const ONES = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
  eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
  fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18,
  nineteen: 19,
};
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };

function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[’‘‛`]/g, "'")
    .replace(/\bi'll\b/g, 'i will')
    .replace(/\bi'm\b/g, 'i am')
    .replace(/\bdon't\b/g, 'do not')
    .replace(/\bi've\b/g, 'i have')
    .replace(/\bi m\b/g, 'i am')
    .replace(/\bim\b/g, 'i am')
    .replace(/(\d),(\d)/g, '$1$2')
    .replace(/(\d)\.(\d)/g, '$1$2')
    .replace(/-/g, ' ')
    .replace(/[.,!?;:'"]/g, ' ')
    .replace(//g, '.')
    .replace(/\s+/g, ' ')
    .trim();
}

// Parse an amount phrase ("40", "forty five", "a hundred sixty dollars").
// Returns { value, rest } or null. Consumes at most one number.
export function parseAmountWords(text) {
  const tokens = text.split(' ').filter(Boolean);
  let i = 0;
  let total = 0;
  let current = 0;
  let sawNumber = false;
  let lastScale = 0;

  const SCALES = { hundred: 100, thousand: 1000, million: 1000000, billion: 1000000000 };
  let hundredUsed = false;
  const applyScale = (scale) => {
    if (scale === 100) {
      // "hundred" multiplies the pending group once per group ("five hundred
      // thousand" after "two million" is a new group, so it is allowed again).
      if (hundredUsed) return false;
      current = Math.max(current, 1) * 100;
      hundredUsed = true;
      sawNumber = true;
      return true;
    }
    // Big scale flushes the pending group. A second big scale with nothing
    // pending ("thousand thousand") stops the amount instead of guessing.
    if (current === 0 && total > 0) return false;
    total += Math.max(current, 1) * scale;
    current = 0;
    hundredUsed = false;
    lastScale = scale;
    sawNumber = true;
    return true;
  };

  while (i < tokens.length) {
    const w = tokens[i];
    const dm = w.match(/^(\d+(?:\.\d+)?)(k|m)?$/);
    if (dm) {
      // A bare digit token: valid only as the whole number (no word-number mixing game).
      if (sawNumber) break;
      let digits = dm[1];
      const mult = dm[2] === 'k' ? 1000 : dm[2] === 'm' ? 1000000 : 1;
      // Speech recognition often space-groups thousands: "200 000" is one number.
      if (!digits.includes('.')) {
        while (/^\d{3}$/.test(tokens[i + 1] || '')) { digits += tokens[i + 1]; i += 1; }
      }
      current = Number(digits) * mult;
      sawNumber = true;
      i += 1;
      // Scale word right after digits: "200 thousand" / "2 million".
      if (mult === 1 && tokens[i] in SCALES) {
        if (!applyScale(SCALES[tokens[i]])) break;
        i += 1;
        continue;
      }
      break; // digits terminate the amount
    }
    if (w === 'and') { i += 1; continue; }
    if (w in ONES) {
      current += ONES[w]; sawNumber = true; i += 1; continue;
    }
    if (w in TENS) {
      current += TENS[w]; sawNumber = true; i += 1; continue;
    }
    if (w in SCALES) {
      if (!applyScale(SCALES[w])) break;
      i += 1; continue;
    }
    if (w === 'a' || w === 'an') {
      // "a hundred" / "a thousand" / "a million" — only valid directly before a scale word.
      if (tokens[i + 1] in SCALES) { i += 1; continue; }
      break;
    }
    break;
  }
  if (!sawNumber) return null;
  total += current;
  // Optional trailing currency words.
  let j = i;
  while (tokens[j] === 'dollars' || tokens[j] === 'bucks' || tokens[j] === 'chips') j += 1;
  return { value: total, rest: tokens.slice(j).join(' ') };
}

const FILLER_RE = /^(okay|ok|so|um|uh|well|right|alright)\s+/;
const SELF_PREFIX_RE = /^(i will|i'll|i am|let me|i am going to|i am going|i am gonna)\s+/;

const ALLIN_WORDS = new Set(['all in', 'allin', 'all in now', 'allin now', 'all in it', 'i am all in', 'going all in', 'go all in', 'move all in', 'moving all in', 'shove', 'shove it', 'shove all in', 'shove it all in', 'push it all in', 'jam it all in', 'shoving', 'shoving all in', 'i am shoving', 'push', 'push it', 'push all in', 'push my chips', 'jam', 'jam it', 'jamming', 'jam all in', 'i am jamming', 'all my chips', 'all my chips in', 'all of it', 'all of my chips', 'raise all in', 'bet all in', 'call all in', 'put it all in', 'throw it all in', 'toss it all in', 'stick it all in', 'sticking it all in']);

// All-in matcher: the exact phrase set plus a strict whole-utterance pattern
// covering ASR homophones ("all inn", "all end", "olin") and verb prefixes
// ("pushing all in"). Trailing filler ("now", "please", "guys") is stripped
// first. Still whole-utterance only, so table talk never matches.
const ALLIN_TAIL_RE = /\s+(now|please|guys|thanks|thank you)$/;
const VERB_TAIL_RE = /\s+(now|please|guys|thanks|thank you)$/;
const ALLIN_PHRASE_RE = /^(?:(?:i am|i will|let me|go|going|move|moving|put|throw|toss|stick|sticking|push|pushing|shove|shoving|jam|jamming|raise|bet|call|re raise|reraise)\s+)?(?:it\s+)?(all in|allin|all inn|all end|olin)$/;
const isAllInPhrase = (s) => {
  let t = String(s || '').trim();
  for (let k = 0; k < 2; k += 1) { const u = t.replace(ALLIN_TAIL_RE, ''); if (u === t) break; t = u; }
  return ALLIN_WORDS.has(t) || ALLIN_PHRASE_RE.test(t);
};

const CONFIRM_WORDS = new Set(['confirm', 'confirmed', 'yes', 'yeah', 'yep', 'execute', 'do it', 'go ahead', 'go']);
const CANCEL_WORDS = new Set(['cancel', 'no', 'nope', 'never mind', 'nevermind', 'stop', 'wait', 'abort']);

// Parse a final transcript against the live context.
// ctx: { canCheck, canCall, canRaise, canFold, aofOnly, isBet, minRaiseTo,
//        currentBet, currentBetOfPlayer, stack, maxTotal, potRaiseTo,
//        fixedLimit, fixedRaiseTo, canStraddle, straddlePutsAllIn }
// Returns { type:'action', action, amount?, label } | { type:'confirm'|'cancel'|'undo'|'next' }
//       | { type:'reject', reason }
export function parseVoiceCommand(rawText, ctx = {}) {
  let text = normalize(rawText);
  if (!text) return { type: 'reject', reason: 'Nothing heard' };
  text = text.replace(FILLER_RE, '');

  if (CONFIRM_WORDS.has(text)) return { type: 'confirm' };
  // "never mind" after a recorded action means "undo that" (handled below);
  // it only cancels when there is nothing to undo, which the undo path covers.
  if (CANCEL_WORDS.has(text) && !/^never ?mind$/.test(text)) return { type: 'cancel' };
  // Simple-verb text: drop a bare leading "i" and trailing politeness, so
  // "i fold", "fold please" and "i check guys" match the same as "fold".
  const verbText = (sv) => {
    let t = String(sv || '').trim();
    for (let k = 0; k < 2; k += 1) { const u = t.replace(VERB_TAIL_RE, ''); if (u === t) break; t = u; }
    t = t.replace(/^(i am|i will|let me|i)\s+/, '');
    t = t.replace(VERB_TAIL_RE, '');
    return t.trim();
  };
  if (/^(undo|take (it|that) back|revert)$/.test(verbText(text))) return { type: 'undo' };
  if (/^(next hand|deal|next|deal (it|the next one))$/.test(verbText(text))) return { type: 'next' };

  // Voice corrections: as many ways as possible to say "that was wrong".
  // corrText is the simple-verb-normalized utterance, so every phrase below
  // also works with a leading "i"/"i'll" or trailing "please".
  const corrText = verbText(text);
  const UNDO_RE = /^(undo(\s+(that|it|this|last|the last|last action|the last action|last bet|last raise|last call|last check|last fold|last move|last play|action|one))?|take (it|that|this) back|take back( one)?|revert( that| it| this)?|go back( one)?|previous( action| one)?|back( one)?|scratch (that|it)|never ?mind|forget (that|it|last)|cancel (that|it|last|last action)|wrong( one| player| person)?|that was wrong|not (that|him|her|them)|oops|sorry( undo)?)$/;
  if (UNDO_RE.test(corrText)) return { type: 'undo' };
  // "...and do X instead" / "actually X" / "change it to X": undo, then apply
  // X as a fresh whole-utterance command once the undo has landed.
  const corrMatch = corrText.match(/^(undo and|undo then|take it back and|change it to|change to|correct it to|correct to|actually|instead|no wait|wait|correction|wrong player|wrong person)[ :]+(.+)$/);
  if (corrMatch) {
    const sub = parseVoiceCommand(corrMatch[2], ctx);
    if (sub.type === 'action') return { type: 'undoThen', then: sub, label: sub.label };
    // The replacement may only be legal AFTER the undo (e.g. the player
    // wrongly called, now wants to check: pre-undo a check is impossible).
    // Re-parse against a permissive context; execution re-validates live.
    const relaxed = { ...ctx, canCheck: true, canCall: true, canRaise: true, canFold: true, aofOnly: false, currentBet: 0, minRaiseTo: 0 };
    const sub2 = parseVoiceCommand(corrMatch[2], relaxed);
    if (sub2.type === 'action') return { type: 'undoThen', then: sub2, label: sub2.label };
    return { type: 'reject', reason: 'Heard a correction but not a new action — say e.g. "undo and call"' };
  }

  // Negations and other-directed speech never parse.
  if (/\b(don't|do not|never|not)\b/.test(text) && !/\b(hundred|thousand|million|billion)\b/.test(text)) {
    return { type: 'reject', reason: 'Negated commands are ignored' };
  }

  const body = text.replace(SELF_PREFIX_RE, '');

  const reject = (reason) => ({ type: 'reject', reason });
  const amountAction = (verb, amountText) => {
    if (ctx.aofOnly) return reject('All-in or fold only here — say "fold" or "all in"');
    if (!ctx.canRaise) return reject('Raising is not available right now');
    if (verb === 'pot') {
      if (!ctx.isPL) return reject('"Pot" sizing is only available in pot-limit games — say an amount');
      return act('raise', ctx.potRaiseTo, `Pot`);
    }
    if (verb === 'min') return act('raise', ctx.minRaiseTo, 'Minimum');
    const parsed = parseAmountWords(amountText);
    if (!parsed || parsed.value <= 0) return reject('No amount heard — try "raise to 40"');
    if (parsed.rest) return reject(`Didn't understand "${parsed.rest}" after the amount`);
    // A second number anywhere in the rest means the amount was ambiguous.
    if (/\d/.test(parsed.rest) || /\b(one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand)\b/.test(parsed.rest)) {
      return reject('Ambiguous amount — say one number');
    }
    let to;
    if (verb === 'by') to = (ctx.currentBet || 0) + parsed.value;
    else to = parsed.value;
    if (verb === 'another') to = (ctx.currentBet || 0) + parsed.value;
    if (ctx.fixedLimit) {
      if (to !== ctx.fixedRaiseTo) return reject(`Fixed limit — only ${ctx.fixedRaiseTo} is legal`);
      return act('raise', to, `${ctx.fixedRaiseTo}`);
    }
    if (to <= (ctx.currentBet || 0)) return reject(`${to} does not beat the current bet of ${ctx.currentBet} — say "call" or a higher amount`);
    if (to < (ctx.minRaiseTo || 0)) return reject(`Minimum is ${ctx.minRaiseTo}`);
    if (to > (ctx.maxTotal || Infinity)) return reject(`Over the stack — say "all in"`);
    if (ctx.potCap && to > ctx.potCap) return reject(`Over the pot — max is ${ctx.potCap}, or say "pot"`);
    // Exact call total spoken as a bare amount still counts as a raise template; call word handles calls.
    return act('raise', to, `${to}`);
  };
  const act = (action, amount, label) => ({ type: 'action', action, amount, label });

  // --- Amount openers: bet and raise are interchangeable here — the recorder
  // --- picks bet vs raise from game state, so "bet to 60" facing a bet and
  // --- "raise to 60" into an empty pot both work, as do re-raise / 3-bet forms.
  const POT_PHRASES = new Set(['pot', 'the pot', 'pot sized', 'pot sized bet', 'a pot sized bet', 'full pot', 'full pot bet']);

  const handleRest = (restRaw) => {
    const rest = restRaw.trim();
    if (isAllInPhrase(rest)) return act('allin', undefined, 'All-in');
    if (POT_PHRASES.has(rest)) return amountAction('pot');
    if (rest === 'the minimum' || rest === 'minimum' || rest === 'min') return amountAction('min');
    if (rest.startsWith('by ')) return amountAction('by', rest.slice(3));
    if (rest.startsWith('another ')) return amountAction('another', rest.slice(8));
    if (rest.endsWith(' more') && rest.length > 5) return amountAction('by', rest.slice(0, -5));
    return amountAction('to', rest);
  };

  // All-in phrases first: "go all in" / "raise all in" would otherwise be
  // swallowed by the amount openers below and rejected as missing an amount.
  if (isAllInPhrase(body)) {
    return act('allin', undefined, 'All-in');
  }

  let m;
  if ((m = body.match(/^(?:i\s+)?(re raise|reraise|re raised|raised|raises|raise|bet|bets|betting|raising|three bet|four bet|five bet|3 bet|4 bet|5 bet|3bet|4bet|5bet|bump(?: it)?|open(?: it)?|lead out|lead)(?: it)? (?:to )?(.+)$/))) {
    return handleRest(m[2]);
  }
  if ((m = body.match(/^(?:i\s+)?make it(?: to)? (.+)$/))) {
    return handleRest(m[1]);
  }
  if ((m = body.match(/^(?:do|go|going with|put(?: in)?|throw in|toss in) (.+)$/))) {
    return handleRest(m[1].trim());
  }
  // --- Bare number: e.g. just "40" means bet/raise to 40 ---
  if (/^[\d. ]+$/.test(body) || /^\d/.test(body) || /^(a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion|zero|and|dollars|bucks|chips)[\w ]*$/.test(body)) {
    const parsed = parseAmountWords(body);
    if (parsed && !parsed.rest && parsed.value > 0) return amountAction('to', body);
    // otherwise fall through to non-command handling below
  }

  // --- Simple verbs (whole utterance only) ---
  const whole = verbText(body);
  const FOLD_WORDS = new Set(['fold', 'folding', 'fold it', 'fold my hand', 'muck', 'muck it', 'muck my hand', 'discard', 'discard it', 'discard my hand', 'throw it in', 'toss it in', 'throw my hand in', 'toss my hand in', 'throw in my hand', 'toss in my hand', 'fold my cards', 'muck my cards', 'fold em', 'fold them', 'pulled', 'folded', 'folds', 'lay it down', 'lay down', 'lay this down', 'out', 'i am out', 'give up', 'giving up']);
  if (FOLD_WORDS.has(whole)) {
    if (ctx.aofOnly || ctx.canFold !== false) return act('fold', undefined, 'Fold');
    return reject('Folding is not available right now');
  }
  if (['check', 'checking', 'check it', 'check check', 'checked', 'cheque', 'knock', 'knock knock', 'knocking', 'pass', 'passing', 'no bet'].includes(whole)) {
    if (ctx.aofOnly) return reject('All-in or fold only here');
    if (ctx.canCheck) return act('check', undefined, 'Check');
    return reject('Cannot check facing a bet — say "call" or "fold"');
  }
  const CALL_WORDS = new Set(['call', 'calling', 'called', 'calls', 'i call', 'call it', 'call the bet', 'see', 'see it', 'see the bet', 'see one', 'match', 'match it', 'match the bet']);
  if (CALL_WORDS.has(whole) || whole.startsWith('call ')) {
    if (ctx.aofOnly) return reject('All-in or fold only here — say "all in" to call');
    if (!ctx.canCall) return reject('Nothing to call');
    if (!CALL_WORDS.has(whole)) {
      // "call <amount>" only counts when it is exactly the amount to call.
      const parsed = parseAmountWords(whole.slice(5).trim());
      if (parsed && !parsed.rest && parsed.value === (ctx.toCallAmount || 0)) return act('call', undefined, 'Call');
      return reject(`Call is ${ctx.toCallAmount || 0} — say "call" or a raise amount`);
    }
    return act('call', undefined, 'Call');
  }
  if (['straddle', 'straddling', 'straddled', 'straddle it', 'i straddle', 'mississippi straddle', 'button straddle'].includes(whole)) {
    if (ctx.canStraddle) return act('straddle', undefined, 'Straddle');
    return reject('Straddle is not available right now');
  }
  if (POT_PHRASES.has(whole)) {
    if (ctx.aofOnly) return reject('All-in or fold only here');
    return amountAction('pot');
  }
  if (['minimum', 'the minimum', 'min raise', 'min bet', 'minimum bet', 'minimum raise', 'raise minimum', 'bet minimum'].includes(whole)) {
    return amountAction('min');
  }
  if (['raise', 'raised', 'raises', 'bet', 'bets', 'betting', 'raising', 're raise', 'reraise', 're raised'].includes(whole)) {
    return reject('Say an amount, "minimum", or "pot" (pot-limit games only)');
  }

  return reject('Not a command — try "raise to 40", "call", "check", or "fold"');
}

// No confirmation step: say the action and it executes immediately.
// Mistakes are covered by "undo" (voice) / Ctrl-Z, which is faster than
// confirming every chip-committing action.
export function voiceNeedsConfirm() {
  return false;
}
