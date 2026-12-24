// Free, deterministic, offline GTO coaching engine grounded strictly in a player's real session data and variant rules.

function fmtPct(v) {
  return v == null || !Number.isFinite(Number(v)) ? '—' : `${Math.round(Number(v) * 10) / 10}%`;
}

function fmtSigned(v, suffix = '') {
  const n = Number(v);
  if (!Number.isFinite(n)) return '—';
  const r = Math.round(n * 10) / 10;
  return `${r > 0 ? '+' : ''}${r}${suffix}`;
}

function fmtCard(c) {
  if (!c) return '';
  if (typeof c === 'string') return c;
  return `${c.rank || ''}${c.suit || ''}`;
}

function getVi(report) {
  return report?.variantInfo || {
    family: 'nlh',
    shortLabel: "Hold'em",
    isNlh: true,
    isIndianPoker: false,
    isNoBoard: false,
    isBombPot: false,
    isAoF: false,
    isShortDeck: false,
    isOmahaFamily: false,
    holeSize: 2,
    foldPenaltyEnabled: false,
    topCardLabel: 'Ace',
  };
}

function fmtResultMetric(st, suffix = ' BB') {
  if (st?.bbPer100 != null && Number.isFinite(Number(st.bbPer100))) {
    return `${fmtSigned(st.bbPer100, ' BB/100')}`;
  }
  const chips = Number(st?.netChips);
  if (Number.isFinite(chips)) {
    return `${chips >= 0 ? '+' : ''}${Math.round(chips * 10) / 10} chips`;
  }
  return suffix === ' BB' ? '—' : '0 chips';
}

function computeGrade(report) {
  const st = report?.stats || {};
  const hands = Number(report?.handCount) || 0;
  const leaks = report?.leaks || [];
  const vi = getVi(report);

  let score = 84; // B baseline

  for (const lk of leaks) {
    if (lk.severity === 'critical') score -= 11;
    else if (lk.severity === 'moderate') score -= 6;
    else if (lk.severity === 'watch') score -= 2.5;
    else if (lk.severity === 'solid') score += 3.5;
  }

  // Reward strong fundamentals when enough sample exists (variant & table-size aware)
  const bench = report?.benchmarks || {};
  if (hands >= 10) {
    if (!vi.isIndianPoker && !vi.isBombPot && !vi.isAoF && st.vpipPfrGap != null) {
      const gapTargetHi = bench.gapTargetHi ?? 7;
      const gapHigh = bench.gapHigh ?? 10;
      const gapCrit = bench.gapCrit ?? 16;
      if (st.vpipPfrGap <= gapTargetHi) score += 5;
      else if (st.vpipPfrGap >= gapCrit) score -= 7;
      else if (st.vpipPfrGap >= gapHigh) score -= 3;
    }
    if (vi.isIndianPoker && st.ip) {
      if (st.ip.passiveCallPct != null && st.ip.passiveCallPct <= 25) score += 4;
      if (st.ip.wsd != null && st.ip.wsd >= 55) score += 4;
    }
    if (st.bbPer100 != null) {
      if (st.bbPer100 >= 15) score += 5;
      else if (st.bbPer100 <= -25) score -= 5;
    } else if (Number(st.netChips) > 0) {
      score += 2;
    } else if (Number(st.netChips) < 0) {
      score -= 2;
    }
  }

  // Dampen extremes on tiny samples so variance doesn't over-punish
  if (hands < 15) {
    score = 78 + (score - 78) * 0.65;
  }

  score = Math.max(48, Math.min(97, Math.round(score)));
  if (score >= 95) return 'A+';
  if (score >= 91) return 'A';
  if (score >= 88) return 'A-';
  if (score >= 84) return 'B+';
  if (score >= 80) return 'B';
  if (score >= 76) return 'B-';
  if (score >= 72) return 'C+';
  if (score >= 68) return 'C';
  if (score >= 64) return 'C-';
  if (score >= 58) return 'D';
  return 'F';
}

function buildStrengths(report) {
  const st = report?.stats || {};
  const leaks = report?.leaks || [];
  const vi = getVi(report);
  const strengths = [];

  for (const lk of leaks) {
    if (lk.severity === 'solid' && lk.headline) {
      strengths.push(`${lk.headline} (${lk.metric} ${lk.actual} vs target ${lk.target}).`);
    }
  }

  const bench = report?.benchmarks || {};
  const sizeLabel = report?.tableSizeInfo?.label ? ` for ${report.tableSizeInfo.label}` : '';

  if (vi.isIndianPoker && st.ip) {
    if (st.ip.passiveCallPct != null && st.ip.passiveCallPct < 30) {
      strengths.push(
        `Low passive call-only frequency (${fmtPct(st.ip.passiveCallPct)})${sizeLabel} — you are decisively betting/raising or folding instead of calling blindly.`
      );
    }
    if (st.ip.aggRaisePct != null && st.ip.aggRaisePct >= (bench.aggRaiseTargetLo ?? 22) && st.ip.aggRaisePct <= (bench.aggRaiseTargetHi ?? 52)) {
      strengths.push(
        `Healthy single-street aggression (${fmtPct(st.ip.aggRaisePct)} bet/raise rate) — strong pressure against opponents who cannot see their own forehead card.`
      );
    }
    if (st.ip.wsd != null && st.ip.wsd >= 52 && st.ip.counts.showdownCount >= 2) {
      strengths.push(`Winning ${fmtPct(st.ip.wsd)} at showdown reflects accurate reads on visible table cards and opponent betting tells.`);
    }
    if (vi.foldPenaltyEnabled && st.ip.penaltyEvents === 0) {
      strengths.push(`Zero ${vi.topCardLabel || 'top-card'} fold penalties incurred across ${report.handCount} hands.`);
    }
  } else if (vi.isBombPot) {
    if (st.wsd != null && st.wsd >= 52 && (report?.handCount || 0) >= 5) {
      strengths.push(`Winning ${fmtPct(st.wsd)} at showdown in multiway ${vi.shortLabel} suggests disciplined nut selection.`);
    }
    if (st.af != null && Number.isFinite(st.af) && st.af >= 1.8 && st.af <= 4.0) {
      strengths.push(`Solid postflop aggression factor (${st.af}) — applying pressure with strong equity instead of passive calling.`);
    }
  } else if (vi.isAoF) {
    if (st.vpip != null && st.vpip >= (bench.shoveTargetLo ?? 22) && st.vpip <= (bench.shoveTargetHi ?? 68)) {
      strengths.push(`Well-calibrated Push/Fold shove frequency (${fmtPct(st.vpip)})${sizeLabel} for ${vi.shortLabel}.`);
    }
  } else {
    if (st.vpipPfrGap != null && st.vpipPfrGap <= (bench.gapTargetHi ?? 7)) {
      strengths.push(
        `Disciplined entry gap${sizeLabel}: VPIP ${fmtPct(st.vpip)} / PFR ${fmtPct(st.pfr)} (gap ${fmtPct(st.vpipPfrGap)}) shows you're entering pots aggressively rather than passively calling.`
      );
    }
    if (vi.isNlh && st.threeBet != null && st.threeBet >= (bench.threeBetTargetLo ?? 7) && st.threeBet <= (bench.threeBetTargetHi ?? 14)) {
      strengths.push(`Balanced 3-bet pressure at ${fmtPct(st.threeBet)}${sizeLabel}, right inside the target range.`);
    }
    if (st.wsd != null && st.wsd >= 52 && (report?.handCount || 0) >= 8) {
      strengths.push(`Winning ${fmtPct(st.wsd)} at showdown indicates strong value selection and hand reading.`);
    }
    if (st.cbet != null && st.cbet >= (bench.cbetTargetLo ?? 52) && st.cbet <= (bench.cbetTargetHi ?? 72)) {
      strengths.push(`Well-calibrated flop c-bet frequency (${fmtPct(st.cbet)})${sizeLabel} without over-bluffing or giving away free turns.`);
    }
  }

  const bestPos = [...(report?.positionalBreakdown || [])]
    .filter((p) => p.hands >= 3 && (p.netBB > 0 || p.netChips > 0))
    .sort((a, b) => (b.netBB || b.netChips) - (a.netBB || a.netChips))[0];
  if (bestPos) {
    const posRes = st.bbPer100 != null
      ? `${fmtSigned(bestPos.netBB, ' BB')} (${fmtSigned(bestPos.bb100, ' BB/100')})`
      : `${bestPos.netChips >= 0 ? '+' : ''}${Math.round(bestPos.netChips * 10) / 10} chips`;
    strengths.push(`Most profitable seat was ${bestPos.position}: ${posRes} over ${bestPos.hands} hands.`);
  }

  if (strengths.length === 0) {
    if (vi.isIndianPoker && st.ip) {
      strengths.push(
        `Completed ${report.handCount} Indian Poker hands (${st.netChips >= 0 ? '+' : ''}${st.netChips} chips) — baseline single-street entry is ${fmtPct(st.ip.entryPct)} with ${fmtPct(st.ip.aggRaisePct)} bet/raise.`
      );
    } else {
      strengths.push(
        `Completed ${report.handCount} tracked ${vi.shortLabel} hands (${fmtResultMetric(st)}) — enough to start isolating key trends.`
      );
      if (st.vpip != null) {
        strengths.push(
          `Baseline profile: ${vi.isAoF ? 'Shove' : 'VPIP'} ${fmtPct(st.vpip)}${vi.isAoF ? '' : `, PFR ${fmtPct(st.pfr)}`}, AF ${st.af === Number.POSITIVE_INFINITY ? '∞' : st.af ?? '—'}.`
        );
      }
    }
  }

  return strengths.slice(0, 4);
}

function buildPriorityLeaks(report) {
  const leaks = report?.leaks || [];
  const vi = getVi(report);
  const st = report?.stats || {};
  const hasBB = st.bbPer100 != null;

  const items = leaks
    .filter((lk) => lk.severity !== 'solid')
    .slice(0, 3)
    .map((lk) => ({
      title: lk.headline,
      severity: lk.severity === 'critical' ? 'high' : lk.severity === 'moderate' ? 'medium' : 'low',
      evidence: `${lk.metric} was ${lk.actual} (target ${lk.target}) across ${lk.sampleCount} spot${lk.sampleCount === 1 ? '' : 's'}. ${lk.explanation}`,
      gtoAdjustment: lk.recommendation,
      estimatedBbImpact: hasBB
        ? (lk.severity === 'critical'
            ? '−4 to −8 BB/100'
            : lk.severity === 'moderate'
            ? '−2 to −4 BB/100'
            : '−0.5 to −2 BB/100')
        : (lk.severity === 'critical'
            ? 'High Impact'
            : lk.severity === 'moderate'
            ? 'Medium Impact'
            : 'Watch'),
    }));

  const worstPos = [...(report?.positionalBreakdown || [])]
    .filter((p) => p.hands >= 3 && (hasBB ? p.netBB < -2 : p.netChips < 0))
    .sort((a, b) => (hasBB ? a.netBB - b.netBB : a.netChips - b.netChips))[0];
  if (worstPos && items.length < 4) {
    const isBlinds = worstPos.position === 'SB' || worstPos.position === 'BB';
    const lossStr = hasBB
      ? `${fmtSigned(worstPos.netBB, ' BB')} (${fmtSigned(worstPos.bb100, ' BB/100')})`
      : `${Math.round(worstPos.netChips * 10) / 10} chips`;
    let posAdj = '';
    if (vi.isIndianPoker) {
      posAdj = `In ${worstPos.position}, pay extra attention to acting order: avoid committing chips into multiple live high forehead cards when opponents still have to act behind you.`;
    } else if (vi.isBombPot) {
      posAdj = `Tighten calling ranges out of position in ${worstPos.position} bomb pots unless you hold nutted equity or strong redraws.`;
    } else if (vi.isOmahaFamily) {
      posAdj = `Trim disconnected or weakly suited ${vi.holeSize || 4}-card hands from ${worstPos.position}; position magnifies equity realization in Pot-Limit play.`;
    } else if (vi.isShortDeck) {
      posAdj = `Adjust ${worstPos.position} ranges in 36-card Short Deck toward suited/connected hands that hold up multiway for dead antes.`;
    } else if (vi.isAoF) {
      posAdj = `Tighten marginal shoves and calls from ${worstPos.position} when opponents behind have strong calling frequencies.`;
    } else {
      posAdj = isBlinds
        ? `Tighten out-of-position calls from ${worstPos.position}. Favor 3-bet-or-fold with suited broadways/connectors vs late raises and give up low-equity boards quickly.`
        : `Avoid marginal flat calls and thin postflop floats from ${worstPos.position}. Tighten the bottom 10–15% of your opening/calling range here.`;
    }
    items.push({
      title: `${worstPos.position} seat bleed`,
      severity: hasBB && worstPos.netBB <= -15 ? 'high' : 'medium',
      evidence: `Lost ${lossStr} in ${worstPos.position} over ${worstPos.hands} hands (${vi.isIndianPoker ? `Entry ${fmtPct(worstPos.vpipPct)} / Raise ${fmtPct(worstPos.pfrPct)}` : `VPIP ${fmtPct(worstPos.vpipPct)} / PFR ${fmtPct(worstPos.pfrPct)}`}).`,
      gtoAdjustment: posAdj,
      estimatedBbImpact: hasBB ? '−2 to −5 BB/100' : 'Medium Impact',
    });
  }

  return items.slice(0, 4);
}

function reviewSingleHand(item, heroName, isLoss, vi) {
  const h = item?.hand || {};
  const players = Array.isArray(h.players) ? h.players : [];
  const hero = players.find((p) => p?.name === heroName);
  const pos = hero?.position || (h.positions && h.positions[heroName]) || 'Unknown';
  const rawHeroCards = h.holeCards?.[hero?.id] || h.holeCards?.[heroName] || hero?.cards || hero?.holeCards || [];
  const cards = (Array.isArray(rawHeroCards) ? rawHeroCards : []).map(fmtCard).filter(Boolean).join(' ');
  const board = (h.communityCards || h.board || []).map(fmtCard).filter(Boolean).join(' ');
  const actions = Array.isArray(h.actions) ? h.actions : [];
  const actWord = (a) => String(a?.action || a?.type || '').toLowerCase();

  const hasBB = Number(h.bigBlind) > 0;
  const netLabel = hasBB ? fmtSigned(item.netBB, ' BB') : `${item.net >= 0 ? '+' : ''}${Math.round(Number(item.net || 0) * 10) / 10} chips`;

  // Dedicated Indian Poker single-street hand review
  if (vi.isIndianPoker) {
    const heroActs = actions.filter((a) => a.player === heroName);
    const heroRaised = heroActs.some((a) => /bet|raise|all/.test(actWord(a)));
    const heroCalled = heroActs.some((a) => /call/.test(actWord(a)));
    const heroFolded = heroActs.some((a) => /fold/.test(actWord(a)));
    const heroCardLabel = cards ? `holding ${cards} (unseen to you)` : 'with your unseen forehead card';

    // Collect opponents' visible cards
    const oppCards = players
      .filter((p) => p.name !== heroName)
      .map((p) => {
        const oc = h.holeCards?.[p.id] || h.holeCards?.[p.name] || p.cards || [];
        const str = (Array.isArray(oc) ? oc : []).map(fmtCard).filter(Boolean).join('');
        return str ? `${p.name}: ${str}` : null;
      })
      .filter(Boolean)
      .join(', ');
    const visibleCtx = oppCards ? ` Visible cards were ${oppCards}.` : '';

    let verdict = isLoss ? 'mistake' : 'strong';
    let analysis = '';
    let betterLine = '';

    if (isLoss) {
      if (heroFolded) {
        verdict = 'mixed';
        analysis = `Dropped ${netLabel} from ${pos} ${heroCardLabel} after folding.${visibleCtx}`;
        betterLine = `Compare how many high cards stayed live before mucking; if multiple opponents showed low cards, pressure or call down more selectively.`;
      } else if (heroCalled && !heroRaised) {
        verdict = 'mistake';
        analysis = `Lost ${netLabel} from ${pos} by calling down ${heroCardLabel}.${visibleCtx}`;
        betterLine = `Flat-calling surrenders fold equity in single-street Indian Poker. Raise when opponents show weak cards, or fold when strong high cards stare back and action heats up.`;
      } else {
        verdict = 'mixed';
        analysis = `Dropped ${netLabel} from ${pos} after betting/raising ${heroCardLabel}.${visibleCtx}`;
        betterLine = `Aggressive pressure prints against low visible cards, but dial back raises when strong high cards are visible and opponents refuse to fold.`;
      }
    } else {
      verdict = 'strong';
      analysis = heroRaised
        ? `Won ${netLabel} from ${pos} by applying bet/raise pressure ${heroCardLabel}.${visibleCtx}`
        : `Won ${netLabel} at showdown from ${pos} ${heroCardLabel}.${visibleCtx}`;
      betterLine = `Keep tying bet frequency directly to the distribution of visible forehead cards and opponent reaction timing.`;
    }

    return {
      handNumber: Number(item.handNumber || h.handNumber || 0),
      title: isLoss ? `Biggest Loss (${netLabel})` : `Biggest Win (${netLabel})`,
      verdict,
      keyStreet: 'Single Street',
      analysis,
      betterLine,
    };
  }

  // Dedicated Bomb Pot hand review (no preflop)
  if (vi.isBombPot) {
    const heroRiver = actions.filter((a) => a.street === 'river' && a.player === heroName);
    const boardDesc = board ? ` on [${board}]` : '';
    const handDesc = cards ? `${cards} from ${pos}` : pos;
    return {
      handNumber: Number(item.handNumber || h.handNumber || 0),
      title: isLoss ? `Biggest Loss (${netLabel})` : `Biggest Win (${netLabel})`,
      verdict: isLoss ? 'mixed' : 'strong',
      keyStreet: heroRiver.length > 0 ? 'River' : 'Postflop',
      analysis: isLoss
        ? `Dropped ${netLabel} in ${vi.shortLabel} with ${handDesc}${boardDesc}. Multiway bomb pot ranges are uncapped, so medium holdings face heavy reverse implied odds.`
        : `Booked ${netLabel} in ${vi.shortLabel} with ${handDesc}${boardDesc} by realizing strong multiway postflop equity.`,
      betterLine: vi.primaryVariant === 'double_board_bomb_pot'
        ? `Re-check scoop potential across both boards before committing deep chips on the turn or river.`
        : `Stay selective with one-pair hands in bloated multiway pots and push edges when holding nutted draws or top two+.`,
    };
  }

  const pre = actions.filter((a) => (a.street || 'preflop') === 'preflop');
  const heroPre = pre.filter((a) => a.player === heroName);
  const heroFlop = actions.filter((a) => a.street === 'flop' && a.player === heroName);
  const heroTurn = actions.filter((a) => a.street === 'turn' && a.player === heroName);
  const heroRiver = actions.filter((a) => a.street === 'river' && a.player === heroName);

  const limped = heroPre.some((a) => actWord(a) === 'call') && !pre.some((a) => /raise|bet|all/.test(actWord(a)));
  const heroRaisedPre = heroPre.some((a) => /raise|bet|all/.test(actWord(a)));
  const heroFoldedRiver = heroRiver.some((a) => actWord(a) === 'fold');
  const heroCalledAllIn = actions.some((a) => a.player === heroName && actWord(a) === 'call' && /all/.test(actions.map(actWord).join(' ')));
  const heroCheckedBackTurn = heroTurn.some((a) => actWord(a) === 'check');
  const heroBetRiver = heroRiver.some((a) => /bet|raise|all/.test(actWord(a)));
  const heroCalledRiver = heroRiver.some((a) => actWord(a) === 'call');
  const reachedRiver = board.split(' ').filter(Boolean).length >= 5 || heroRiver.length > 0;
  const reachedTurn = board.split(' ').filter(Boolean).length >= 4 || heroTurn.length > 0;
  const reachedFlop = board.split(' ').filter(Boolean).length >= 3 || heroFlop.length > 0;

  let keyStreet = 'Preflop';
  if (heroRiver.length > 0 || reachedRiver) keyStreet = 'River';
  else if (heroTurn.length > 0 || reachedTurn) keyStreet = 'Turn';
  else if (heroFlop.length > 0 || reachedFlop) keyStreet = 'Flop';

  const handDesc = cards ? `${cards} from ${pos}` : pos;
  const boardDesc = board ? ` on [${board}]` : '';
  const openSizeTip = vi.isOmahaFamily
    ? 'pot-raise (or fold) with well-connected hands'
    : vi.isShortDeck
    ? 'size up appropriately to capture the dead antes'
    : 'raise to 2.5–3 BB (or fold)';

  let verdict = isLoss ? 'mistake' : 'strong';
  let analysis = '';
  let betterLine = '';

  if (vi.isAoF) {
    verdict = isLoss ? 'mixed' : 'strong';
    analysis = isLoss
      ? `Lost ${netLabel} in ${vi.shortLabel} Push/Fold with ${handDesc}${boardDesc}.`
      : `Won ${netLabel} in ${vi.shortLabel} Push/Fold with ${handDesc}${boardDesc}.`;
    betterLine = isLoss
      ? `Verify the shove/call range from ${pos} at this stack depth; small equity edges dominate in All-In or Fold.`
      : `Keep applying pressure in late seats where fold equity adds immediate chip EV.`;
  } else if (isLoss) {
    if (heroFoldedRiver) {
      verdict = 'mixed';
      analysis = `Dropped ${netLabel} with ${handDesc}${boardDesc} after folding on the river. Check whether your flop/turn calls had enough clean outs or nut redraws to justify continuing.`;
      betterLine = `Re-evaluate the turn call size: facing large turn barrels without strong draws or nut blockers, tighten your continue range so you stop bleeding chips folding rivers.`;
    } else if (heroCalledRiver && Math.abs(item.netBB) >= 20) {
      verdict = Math.abs(item.netBB) >= 45 ? 'blunder' : 'mistake';
      analysis = `Lost ${netLabel} playing ${handDesc}${boardDesc} after calling a river bet. Large river bets are heavily value-weighted against most pools unless obvious draws bricked.`;
      betterLine = vi.isOmahaFamily
        ? `In ${vi.shortLabel}, avoid calling pot-sized river bets without nut blockers or near-nut strength.`
        : `Reserve river bluff-catches for hands blocking opponent value combos while unblocking missed draws; fold weak bluff-catchers facing polarized sizing.`;
    } else if (heroCalledAllIn && Math.abs(item.netBB) >= 25) {
      verdict = 'mixed';
      analysis = `All-in pot swinging ${netLabel} with ${handDesc}${boardDesc}. Big flips can be variance—confirm whether the stack-off met pot-odds equity against villain's range.`;
      betterLine = `Confirm equity vs a strong value/combo-draw shoving range before calling off 25+ BB.`;
    } else if (limped && vi.isNlh) {
      verdict = 'mistake';
      analysis = `Lost ${netLabel} after open-limping ${handDesc}${boardDesc}. Open-limping caps your range, invites multiway squeezes, and surrenders fold equity preflop.`;
      betterLine = `Default to ${openSizeTip} instead of open-limping so you can win blinds uncontested or play with the betting lead.`;
    } else if (heroCheckedBackTurn && reachedRiver) {
      verdict = 'mistake';
      analysis = `Lost ${netLabel} with ${handDesc}${boardDesc} after checking back the turn. Giving a free card on coordinated boards lets villain realize equity cheaply.`;
      betterLine = `Continue barreling on turn cards that favor your range or strengthen your redraws.`;
    } else {
      verdict = Math.abs(item.netBB) >= 40 ? 'mistake' : 'mixed';
      analysis = `Biggest downswing hand (${netLabel}) with ${handDesc}${boardDesc}. Key inflection occurred on the ${keyStreet.toLowerCase()}.`;
      betterLine = heroRaisedPre
        ? `Check pot-control lines OOP on wet textures—medium-strength hands often perform better as check-calls than bloating pots for 3 streets.`
        : `Tighten defending ranges against large raises so you enter fewer dominated spots postflop.`;
    }
  } else {
    if (heroBetRiver) {
      verdict = 'strong';
      analysis = `Booked ${netLabel} with ${handDesc}${boardDesc} by applying river pressure. Extracting thin value or denying showdown equity drives long-term winrate.`;
      betterLine = `Keep pairing your river value bets with disciplined bluffs carrying relevant nut blockers.`;
    } else if (heroRaisedPre && !reachedFlop) {
      verdict = 'strong';
      analysis = `Won ${netLabel} uncontested preflop with ${handDesc}. Applying fold equity avoids rake/variance and protects your positional winrate.`;
      betterLine = `Keep raise sizing consistent (${openSizeTip}) so opponents can't read hand strength.`;
    } else {
      verdict = 'strong';
      analysis = `Top winning pot (${netLabel}) with ${handDesc}${boardDesc}. Solid value realization through the ${keyStreet.toLowerCase()}.`;
      betterLine = `Verify your sizing on ${keyStreet.toLowerCase()}—if villain called comfortably with worse, consider sizing up next time for max value.`;
    }
  }

  return {
    handNumber: Number(item.handNumber || h.handNumber || 0),
    title: isLoss ? `Biggest Loss (${netLabel})` : `Biggest Win (${netLabel})`,
    verdict,
    keyStreet,
    analysis,
    betterLine,
  };
}

function buildActionPlan(report, priorityLeaks) {
  const vi = getVi(report);
  const st = report?.stats || {};
  const plan = [];

  if (priorityLeaks[0]) {
    plan.push(`Primary focus — ${priorityLeaks[0].title}: ${priorityLeaks[0].gtoAdjustment}`);
  }
  if (priorityLeaks[1]) {
    plan.push(`Secondary focus — ${priorityLeaks[1].title}: ${priorityLeaks[1].gtoAdjustment}`);
  }

  if (vi.isIndianPoker) {
    if (plan.length < 3) {
      plan.push('Before acting, scan every visible opponent forehead card to estimate how likely your unseen card is ahead or behind.');
    }
    if (plan.length < 3) {
      plan.push(
        vi.foldPenaltyEnabled
          ? `Track the ${vi.topCardLabel || 'Ace'} fold-penalty cost before folding facing heavy bets—calling can beat paying the automatic penalty.`
          : 'Replace passive flat-calls with decisive raises against low visible cards and disciplined folds facing heavy strength.'
      );
    }
    if (plan.length < 3) {
      plan.push('Watch reaction timing and betting tells—in single-street Indian Poker, opponents are reading your face just as closely as your bet size.');
    }
    return plan.slice(0, 3);
  }

  if (vi.isBombPot) {
    if (plan.length < 3) {
      plan.push(
        vi.primaryVariant === 'double_board_bomb_pot'
          ? 'In double-board bomb pots, avoid stacking off with one-pair or weak draws—chase scoop equity or locked-up nuts on one board with redraws on the other.'
          : 'Treat bomb pot ranges as completely uncapped: fold vulnerable one-pair hands early against multiway aggression.'
      );
    }
    if (plan.length < 3) {
      plan.push('Fast-play nutted hands and big combo draws to deny cheap equity in bloated multiway pots.');
    }
    if (plan.length < 3) {
      plan.push('Track the largest losing pots in the Hand Replayer and check whether you had nut blockers before calling river bets.');
    }
    return plan.slice(0, 3);
  }

  if (vi.isAoF) {
    if (plan.length < 3) {
      plan.push('Tighten early-seat shoves and widen first-in BTN/SB jams where fold equity drives most of your EV.');
    }
    if (plan.length < 3) {
      plan.push('Compare calling ranges closely against tight vs loose shovers before snapping off stacks.');
    }
    if (plan.length < 3) {
      plan.push('Log 30+ hands so short-stack Push/Fold variance smooths out before making drastic range changes.');
    }
    return plan.slice(0, 3);
  }

  if (vi.isOmahaFamily) {
    if (plan.length < 3) {
      plan.push(`Favor double-suited rundowns and nut-flush Ace-suited ${vi.holeSize || 4}-card hands; muck rainbow danglers from early seats.`);
    }
    if (plan.length < 3) {
      plan.push('Think in terms of nut redraws postflop—calling pot-sized bets with bare straights or low flushes bleeds chips multiway.');
    }
    if (plan.length < 3) {
      plan.push('Use consistent pot-limit sizing IP when holding board coverage and nut advantage.');
    }
    return plan.slice(0, 3);
  }

  if (vi.isShortDeck) {
    if (plan.length < 3) {
      plan.push('Prioritize suited connectors and pairs in 36-card Short Deck—remember flush beats full house when valuing draws.');
    }
    if (plan.length < 3) {
      plan.push('Respect the dead ante money: limping and defending wider IP is far more profitable than in standard 52-card Hold\'em.');
    }
    if (plan.length < 3) {
      plan.push('Check back vulnerable pairs more often on wet flops because equities run tightly together.');
    }
    return plan.slice(0, 3);
  }

  // Standard NLH / special community-board variants
  if (plan.length < 3) {
    if (st.vpipPfrGap != null && st.vpipPfrGap > 9) {
      plan.push('Cut passive flat calls preflop: default to 3-bet-or-fold with playable hands against opens, especially out of position.');
    } else if (st.cbet != null && st.cbet > 75) {
      plan.push('Mix more flop checks on low/connected boards (654, 987, monochrome) to keep your checking range protected.');
    } else if (st.cbet != null && st.cbet < 45) {
      plan.push('Increase range c-bets (25–33% pot) on dry Ace-high and King-high boards where you hold the nut and range advantage.');
    } else {
      plan.push('Track positional winrates across 50+ hands and review the top 3 losing hands after every session in the Hand Replayer.');
    }
  }
  if (plan.length < 3 && vi.isNlh) {
    plan.push('Use consistent preflop raise sizing (2.5 BB BTN/CO, 3 BB EP/MP) and avoid limping first-in.');
  }
  if (plan.length < 3) {
    plan.push('Before calling any turn or river bet over 66% pot, explicitly count which bluffs villain realistically has.');
  }
  return plan.slice(0, 3);
}

function buildDrills(report) {
  const st = report?.stats || {};
  const vi = getVi(report);
  const drills = [];
  const leakIds = new Set((report?.leaks || []).map((l) => l.id));

  if (vi.isIndianPoker) {
    drills.push({
      prompt: 'Heads-up Indian Poker (standard 52-card deck, no penalty): You act first and see your opponent holding a 3♣ on their forehead. What is usually the best line?',
      options: ['Fold immediately to avoid variance', 'Always check passively', 'Bet aggressively to put maximum pressure on their weak visible card', 'Tell them what card they have'],
      correctIndex: 2,
      explanation: 'Your unseen card is heavily favored against a 3♣, and your opponent has no idea how weak they are unless you show weakness. Betting claims fold equity and builds value.',
    });
    drills.push({
      prompt: `4-handed Indian Poker${vi.foldPenaltyEnabled ? ` (${vi.topCardLabel || 'Ace'} fold penalty ON)` : ''}: Two opponents show K♠ and Q♥, and the third player bets big. Best approach?`,
      options: ['Auto-call every time', 'Raise huge blind to scare the King', 'Usually fold—multiple high visible cards sharply lower the odds your unseen card is best', 'Always limp-call'],
      correctIndex: 2,
      explanation: 'With two broadway cards visibly live in the pot and an opponent showing real strength, your unseen card is much more likely behind. Save hero-calls for weaker visible textures or penalty-pot math.',
    });
    return drills;
  }

  if (vi.isBombPot) {
    drills.push({
      prompt: `${vi.shortLabel}: 6 players saw the flop for a mandatory ante. You flop top pair weak kicker on K♣ J♠ 9♣ and face a pot-sized bet plus a call. Best play?`,
      options: ['Raise all-in for protection', 'Fold—multiway uncapped ranges crush bare one-pair hands', 'Always call down 3 streets', 'Min-raise to see where you are'],
      correctIndex: 1,
      explanation: 'With uncapped multiway ranges, two pairs, sets, straights, and big combo draws appear frequently. Releasing vulnerable one-pair hands saves huge stacks.',
    });
    drills.push({
      prompt: vi.primaryVariant === 'double_board_bomb_pot'
        ? 'Double Board Bomb Pot: On Board A you hold the nuts (flush), on Board B you have zero pair and zero draw. Facing a huge river shove, what matters most?'
        : 'Bomb Pot: You flop the nut flush draw + straight draw OOP in a 5-way pot. What is your main goal?',
      options: [
        'Assume you are guaranteed to scoop both boards',
        vi.primaryVariant === 'double_board_bomb_pot' ? 'Remember you are likely only playing for half the pot (risking being quartered)' : 'Fold to avoid high variance',
        'Min-bet to induce folds',
        'Ignore pot odds completely',
      ],
      correctIndex: 1,
      explanation: vi.primaryVariant === 'double_board_bomb_pot'
        ? 'Being locked to half the pot (and risking a chop/quarter) makes deep-stack shoves much riskier than when holding realistic scoop equity.'
        : 'Huge combo draws generate massive multiway equity—play aggressively to build the pot or fold out weak pairs.',
    });
    return drills;
  }

  if (vi.isAoF) {
    drills.push({
      prompt: `Short-stack ${vi.shortLabel}: Action folds to you on the BTN. What is the key principle for choosing whether to shove?`,
      options: ['Wait strictly for Aces or Kings', 'Prioritize blockers, connectivity, and fold equity against tight blinds', 'Only shove offsuit low cards', 'Limp to protect your stack'],
      correctIndex: 1,
      explanation: 'In All-In or Fold, every hand is binary push/fold. Late-position fold equity and blocker/suit strength drive massive EV.',
    });
    drills.push({
      prompt: `In ${vi.shortLabel}, when should your calling range against an all-in tighten up the most?`,
      options: ['When a tight early-seat player shoves', 'When the SB shoves into your BB', 'When you already have a dominating pair', 'Never—call identically vs every seat'],
      correctIndex: 0,
      explanation: 'An early-seat shove faces more players behind and holds a far stronger value range than a late-position steal shove.',
    });
    return drills;
  }

  if (vi.isOmahaFamily) {
    drills.push({
      prompt: `In 6-max ${vi.shortLabel} (100 BB deep), action folds to you UTG. Which starting hand performs far better?`,
      options: ['K♣ K♦ 7♠ 2♥ (dry rainbow kings with danglers)', 'J♠ T♠ 9♥ 8♥ (double-suited connected rundown)', 'Q♣ Q♠ 4♦ 2♣ (weak side cards)', 'A♣ 9♦ 5♥ 3♠ (unsuited disconnected)'],
      correctIndex: 1,
      explanation: 'Double-suited rundowns flop huge wraps, nutted flush draws, and clean redraws—outperforming rainbow high pairs with disconnected side cards in multiway Pot-Limit play.',
    });
    drills.push({
      prompt: `In ${vi.shortLabel}, you flop the second-nut straight on a two-tone board facing a pot-sized bet and a pot-sized raise. What should guide your decision?`,
      options: ['Never fold any straight', 'Value redraws and nut blockers—bare made hands get freerolled heavily', 'Call off blindly for pot odds', 'Bluff-raise without blockers'],
      correctIndex: 1,
      explanation: 'In Omaha-family games, non-nut made hands with no redraws frequently get freerolled by the same straight plus a flush/boat draw.',
    });
    return drills;
  }

  if (vi.isShortDeck) {
    drills.push({
      prompt: 'Short Deck (6+, 36-card deck): How does hand ranking compare to standard Hold\'em when evaluating a flush draw vs a full house?',
      options: ['Full house always beats flush', 'Flush beats full house (it is harder to make)', 'Flushes are tied with straights', 'High card beats one pair'],
      correctIndex: 1,
      explanation: 'Because 2–5 are removed, only 9 cards exist per suit, making a flush rarer and stronger than a full house in standard Short Deck rules.',
    });
    drills.push({
      prompt: 'In an ante-heavy Short Deck game, everyone posts an ante before the flop. How does that affect starting-hand selection?',
      options: ['Play strictly tighter than full-ring NLH', 'Play wider with suited connectors and pocket pairs to contest dead ante money', 'Fold everything except Aces', 'Open-raise huge only with offsuit trash'],
      correctIndex: 1,
      explanation: 'Dead ante money creates great pot odds, and missing low cards keep equities running much closer together than in 52-card Hold\'em.',
    });
    return drills;
  }

  // Standard NLH drills (kept intact for Hold'em)
  if (leakIds.has('vpip_pfr_gap') || leakIds.has('limping_high') || (st.vpipPfrGap != null && st.vpipPfrGap >= 10)) {
    drills.push({
      prompt: 'Action folds to you in the Cutoff (CO) with KJo (100 BB deep). What is the standard GTO open?',
      options: ['Limp to see a cheap flop', 'Raise to 2.5 BB', 'Fold', 'Min-raise to 2 BB only against tight blinds'],
      correctIndex: 1,
      explanation: 'Open-raising builds the pot in position and generates fold equity. Open-limping caps your range and invites aggressive squeezes from BTN/blinds.',
    });
  }

  if (leakIds.has('fold_3bet_high') || (st.foldToThreeBet != null && st.foldToThreeBet >= 62)) {
    drills.push({
      prompt: 'You open BTN (2.5 BB) with A5s and SB 3-bets to 10 BB (100 BB deep). Best play?',
      options: ['Fold immediately', 'Always 4-bet all-in', 'Mix 4-bet bluff and call in position', 'Min-click back to 18 BB'],
      correctIndex: 2,
      explanation: 'A5s blocks villain’s AA/AK value range, plays cleanly in position, and has nut-flush + wheel potential—making it a classic GTO 4-bet bluff / call hybrid instead of over-folding.',
    });
  }

  if (leakIds.has('cbet_too_high') || (st.cbet != null && st.cbet > 75)) {
    drills.push({
      prompt: 'You open UTG and BB calls. Flop is 8♠ 7♠ 6♦ (very connected). How should your range approach c-betting?',
      options: ['Range c-bet 33% with 100% of hands', 'Check most of your range — BB has the nut advantage', 'Always jam overpairs', 'Overbet 150% pot with AK high'],
      correctIndex: 1,
      explanation: 'Low, connected boards smash BB’s defending range (sets, two pairs, straights). Range-checking protects your air and prevents getting check-raised off equity.',
    });
  }

  if (leakIds.has('cbet_too_low') || (st.cbet != null && st.cbet < 45)) {
    drills.push({
      prompt: 'You open CO and BB calls. Flop is A♦ 7♣ 2♠ (dry Ace-high). What is the best default c-bet strategy?',
      options: ['Check back 80% of the time', 'High-frequency small c-bet (25–33% pot)', 'Only bet top set or better', 'Always pot-size bet'],
      correctIndex: 1,
      explanation: 'As the preflop raiser, you hold far more strong Aces (AK/AQ/AJ). A small, frequent c-bet denies equity cheaply and forces BB to defend awkward pairs.',
    });
  }

  if (drills.length < 2) {
    drills.push({
      prompt: 'You c-bet flop with K♥ Q♥ on A♥ 9♣ 4♦ and BB calls. Turn is 2♥ (giving you the strong flush draw). Best line?',
      options: ['Give up and check back', 'Barrel 66–75% pot putting pressure on weak pairs', 'Bet 10% pot', 'Fold if checked to'],
      correctIndex: 1,
      explanation: 'Turning the strong flush draw gives high equity against called one-pair hands while maintaining fold equity. Barreling balances your strong Ax value bets.',
    });
  }

  if (drills.length < 2) {
    drills.push({
      prompt: 'Facing a 75% pot river bet on a bricked runout (K♠ 8♦ 3♣ 2♥ 6♠), which hand makes the best bluff-catcher?',
      options: ['A♣ J♣ (ace high, no pair)', 'Q♦ 8♠ blocking some K8/88 without holding busted spades', 'K♦ 7♦ beating bluffs and some worse kings', '7♠ 5♠ missed straight draw'],
      correctIndex: 2,
      explanation: 'Top pair (K7) comfortably beats villain’s entire bluffing range and even some thin value hands, whereas weak pairs/high cards rely purely on villain over-bluffing.',
    });
  }

  return drills.slice(0, 2);
}

/** Generate a complete structured coaching report instantly with zero API cost. */
export function generateLocalCoachReport(report, heroName = 'You', sessionTitle = 'Game') {
  const st = report?.stats || {};
  const vi = getVi(report);
  const hands = Number(report?.handCount) || 0;
  const grade = computeGrade(report);
  const strengths = buildStrengths(report);
  const priorityLeaks = buildPriorityLeaks(report);

  const handReviews = [
    ...(report?.biggestLosses || []).slice(0, 2).map((item) => reviewSingleHand(item, heroName, true, vi)),
    ...(report?.biggestWins || []).slice(0, 2).map((item) => reviewSingleHand(item, heroName, false, vi)),
  ];

  const actionPlan = buildActionPlan(report, priorityLeaks);
  const drills = buildDrills(report);

  const sampleNote = hands < 20 ? ' (small sample — watch variance)' : '';
  const topFocus = priorityLeaks[0]?.title;
  const variantTag = vi.isNlh ? '' : ` [${vi.shortLabel}]`;
  const resultTag = fmtResultMetric(st);
  const headline = topFocus
    ? `${heroName}${variantTag} graded ${grade} over ${hands} hands (${resultTag})${sampleNote}. Biggest edge: plug "${topFocus}".`
    : `${heroName}${variantTag} graded ${grade} over ${hands} hands (${resultTag})${sampleNote} with balanced fundamentals.`;

  return {
    headline,
    grade,
    strengths,
    priorityLeaks,
    handReviews,
    actionPlan,
    drills,
    engine: 'local',
    sessionTitle,
    variantLabel: vi.shortLabel,
  };
}

/** Keyword & data-driven Q&A responder using the game's actual variant, stats, and hands. */
export function answerCoachQuestionLocally({ question, heroName = 'You', report }) {
  const q = String(question || '').toLowerCase();
  const st = report?.stats || {};
  const vi = getVi(report);
  const hands = Number(report?.handCount) || 0;
  const posList = report?.positionalBreakdown || [];

  // Specific hand lookup: "hand #3" or "hand 5"
  const handMatch = q.match(/hand\s*#?\s*(\d+)/);
  if (handMatch) {
    const num = Number(handMatch[1]);
    const allNotable = [...(report?.biggestWins || []), ...(report?.biggestLosses || [])];
    const hit = allNotable.find((x) => Number(x.handNumber) === num);
    if (hit) {
      const isLoss = (hit.netBB || hit.net || 0) < 0;
      const rev = reviewSingleHand(hit, heroName, isLoss, vi);
      return `Hand #${rev.handNumber} (${rev.title}, ${rev.keyStreet}): ${rev.analysis} Preferred line: ${rev.betterLine}`;
    }
    return `I didn't find Hand #${num} among your top notable pots in this game. Open it from the Hands tab or Hand Replayer to inspect the exact action.`;
  }

  // Position lookup
  for (const row of posList) {
    const p = String(row.position || '').toLowerCase();
    if (p && new RegExp(`\\b${p}\\b`).test(q)) {
      const resStr = st.bbPer100 != null
        ? `${fmtSigned(row.netBB, ' BB')} (${fmtSigned(row.bb100, ' BB/100')})`
        : `${row.netChips >= 0 ? '+' : ''}${Math.round(row.netChips * 10) / 10} chips`;
      const statLine = vi.isIndianPoker
        ? `Entry ${fmtPct(row.vpipPct)} / Bet-Raise ${fmtPct(row.pfrPct)}`
        : `VPIP ${fmtPct(row.vpipPct)} / PFR ${fmtPct(row.pfrPct)}`;
      return `In ${row.position} (${vi.shortLabel}), ${heroName} played ${row.hands} hand${row.hands === 1 ? '' : 's'} for ${resStr}, ${statLine}. ${
        (st.bbPer100 != null ? row.netBB : row.netChips) < 0
          ? vi.isIndianPoker
            ? `Pay closer attention to visible forehead cards before entering from ${row.position}.`
            : `Try tightening marginal calls and thin plays from ${row.position} until sample size climbs.`
          : `Keep applying disciplined pressure from ${row.position} — it's currently a profitable seat.`
      }`;
    }
  }

  if (vi.isIndianPoker && st.ip) {
    if (/penalty|ace|top|fold penalty/.test(q)) {
      return vi.foldPenaltyEnabled
        ? `With ${vi.topCardLabel || 'Ace'} fold penalty active, you paid ${st.ip.penaltyEvents} penalty event${st.ip.penaltyEvents === 1 ? '' : 's'} (−${st.ip.penaltiesPaid} chips) across ${hands} hands. Compare pot odds against the penalty cost before folding facing aggression.`
        : `Top-card fold penalty is off in these Indian Poker hands. Focus on reading visible opponent forehead cards and opponent bet sizing instead.`;
    }
    if (/agg|raise|bet|call|limp|entry|vpip|pfr|fold/.test(q)) {
      return `Indian Poker single-street stats (${hands} hands): Voluntary Entry ${fmtPct(st.ip.entryPct)}, Bet/Raise ${fmtPct(st.ip.aggRaisePct)}, Call-Only ${fmtPct(st.ip.passiveCallPct)}, Fold ${fmtPct(st.ip.foldPct)}, AF ${st.ip.af === Number.POSITIVE_INFINITY ? '∞' : st.ip.af ?? '—'}. Since there is no board and you cannot see your own card, attack weak visible cards with raises and fold more when high cards stare back at you.`;
    }
    if (/showdown|wtsd|wsd|bluff/.test(q)) {
      return `Indian Poker showdown stats (${hands} hands): WTSD ${fmtPct(st.ip.wtsd)}, W$SD ${fmtPct(st.ip.wsd)}. Because every hand ends on a single betting round, calling down lightly into high visible cards drags W$SD down quickly.`;
    }
  } else if (vi.isBombPot) {
    if (/preflop|vpip|pfr|limp|3.?bet/.test(q)) {
      return `${vi.shortLabel} has no preflop betting round—everyone antes straight to the flop. Focus on postflop stats instead: AF ${st.af === Number.POSITIVE_INFINITY ? '∞' : st.af ?? '—'}, Fold to Flop Bet ${fmtPct(st.foldToCbet)}, WTSD ${fmtPct(st.wtsd)}, W$SD ${fmtPct(st.wsd)}.`;
    }
  } else if (vi.isAoF) {
    if (/c.?bet|flop|turn|river|limp|3.?bet/.test(q)) {
      return `${vi.shortLabel} is All-In or Fold only (no limping, c-betting, or postflop play). Your shove frequency is ${fmtPct(st.vpip)} across ${hands} hands.`;
    }
  } else {
    if (/vpip|pfr|limp|preflop|open|gap/.test(q)) {
      if (vi.isOmahaFamily) {
        return `Your ${vi.shortLabel} preflop stats are VPIP ${fmtPct(st.vpip)}, PFR ${fmtPct(st.pfr)} (gap ${fmtPct(st.vpipPfrGap)}), and 3-Bet ${fmtPct(st.threeBet)}. Pot-Limit ${vi.holeSize || 4}-card games allow slightly more flatting than NLH, but prioritize connected/suited hands with nut potential.`;
      }
      if (vi.isShortDeck) {
        return `Your Short Deck (6+) entry stats are VPIP ${fmtPct(st.vpip)}, PFR ${fmtPct(st.pfr)} (gap ${fmtPct(st.vpipPfrGap)}), and Limp ${fmtPct(st.limp)}. Dead ante money justifies wider limping and suited entries than 52-card Hold'em.`;
      }
      return `Your preflop lines are VPIP ${fmtPct(st.vpip)}, PFR ${fmtPct(st.pfr)} (gap ${fmtPct(st.vpipPfrGap)}), RFI ${fmtPct(st.rfi)}, and 3-Bet ${fmtPct(st.threeBet)}. Aim to keep the VPIP–PFR gap around 4–7% by replacing passive calls and open-limps with raise-or-fold decisions.`;
    }
    if (/3.?bet|three.?bet|squeeze|fold to 3/.test(q)) {
      return `Your 3-Bet is ${fmtPct(st.threeBet)} and Fold-to-3-Bet is ${fmtPct(st.foldToThreeBet)}. ${vi.isOmahaFamily ? 'In Pot-Limit Omaha, keep 3-bets tighter and weighted toward double-suited premiums and top rundowns.' : 'GTO targets roughly 7–12% 3-betting and folding ~50–58% vs 3-bets (defend more suited broadways, Axs blockers, and pocket pairs in position).'}`;
    }
    if (/c.?bet|flop|turn|barrel|aggression|af/.test(q)) {
      return `Your flop C-Bet is ${fmtPct(st.cbet)}, Turn Barrel is ${fmtPct(st.turnBarrel)}, Fold-to-C-Bet is ${fmtPct(st.foldToCbet)}, and AF is ${st.af === Number.POSITIVE_INFINITY ? '∞' : st.af ?? '—'}. ${vi.isOmahaFamily ? 'In multiway Pot-Limit games, check more vulnerable pairs and c-bet around nut redraws.' : vi.isShortDeck ? 'In Short Deck, equities run close and flush beats full house—mix more checks on wet boards.' : 'Lean small and frequent (25–33% pot) on dry Ace/King-high boards, and check more on low connected textures.'}`;
    }
  }

  if (/showdown|wtsd|wsd|bluff.?catch|calling/.test(q)) {
    return `Showdown stats across ${hands} ${vi.shortLabel} hands: WTSD ${fmtPct(st.wtsd)}, W$SD ${fmtPct(st.wsd)}${st.wwsf != null ? `, WWSF ${fmtPct(st.wwsf)}` : ''}. If WTSD runs high alongside low W$SD, tighten your bluff-catching range against large bets.`;
  }

  if (/worst|loss|lose|lost|biggest loss|down/.test(q)) {
    const bl = report?.biggestLosses?.[0];
    if (bl) {
      const rev = reviewSingleHand(bl, heroName, true, vi);
      return `Biggest loss was Hand #${rev.handNumber} (${rev.title}): ${rev.analysis} Fix: ${rev.betterLine}`;
    }
    return `No losing pots were recorded in this game — nicely done.`;
  }

  if (/best|win|won|biggest win|profit/.test(q)) {
    const bw = report?.biggestWins?.[0];
    if (bw) {
      const rev = reviewSingleHand(bw, heroName, false, vi);
      return `Biggest win was Hand #${rev.handNumber} (${rev.title}): ${rev.analysis}`;
    }
    return `No winning pots were recorded yet in this game.`;
  }

  if (/position|seat|btn|button|blind/.test(q)) {
    const metricKey = st.bbPer100 != null ? 'netBB' : 'netChips';
    const best = [...posList].sort((a, b) => (b[metricKey] || 0) - (a[metricKey] || 0))[0];
    const worst = [...posList].sort((a, b) => (a[metricKey] || 0) - (b[metricKey] || 0))[0];
    if (best && worst) {
      const fmtVal = (r) => (st.bbPer100 != null ? fmtSigned(r.netBB, ' BB') : `${r.netChips >= 0 ? '+' : ''}${Math.round(r.netChips * 10) / 10} chips`);
      return `Strongest seat: ${best.position} (${fmtVal(best)} over ${best.hands} hands). Toughest seat: ${worst.position} (${fmtVal(worst)} over ${worst.hands} hands).`;
    }
  }

  const topLeak = (report?.leaks || []).find((l) => l.severity !== 'solid');
  const tipsHint = vi.isIndianPoker
    ? 'Try asking about entry %, bet/raise %, showdown %, fold penalty, or a hand number (e.g., "Hand #2").'
    : vi.isBombPot
    ? 'Try asking about showdown %, aggression, biggest loss, or a hand number.'
    : vi.isAoF
    ? 'Try asking about shove %, biggest loss, seat winrate, or a hand number.'
    : 'Try asking about a specific stat (VPIP, 3-bet, c-bet, showdown), position (BTN, CO, BB), or hand number (e.g., "Hand #4").';
  return `Across ${hands} ${vi.shortLabel} hands (${fmtResultMetric(st)}), ${heroName}'s top priority is ${
    topLeak
      ? `"${topLeak.headline}" (${topLeak.metric} ${topLeak.actual} vs ${topLeak.target}). ${topLeak.recommendation}`
      : 'logging more hands (30+) to expose clearer variant-specific tendencies.'
  } ${tipsHint}`;
}
