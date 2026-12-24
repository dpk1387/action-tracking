import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Save, Check, Shield } from 'lucide-react';
import { useSession, sessionStore } from '@/lib/sessionStore';
import { VARIANTS, GAME_TYPES, isAllInOrFoldVariant, isPotLimitVariant } from '@/lib/poker';
import { defaultMixedRewardBB } from '@/lib/sevenTwoPatterns';

function Toggle({ checked, onChange, label, description }) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-[#2a2f37]/60">
      <div>
        <div className="text-sm font-medium text-white">{label}</div>
        {description && <div className="text-xs text-slate-400">{description}</div>}
      </div>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        className={`w-10 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors ${
          checked ? 'bg-[#4a5a4a]' : 'bg-[#2a2f37]'
        }`}
      >
        <div
          className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
            checked ? 'translate-x-4' : ''
          }`}
        />
      </button>
    </div>
  );
}

export default function VariantSetup() {
  const session = useSession();
  const navigate = useNavigate();
  const hand = session.hand;
  const config = session.config || {};
  const isTournament = (hand?.mode || config?.mode) === 'tournament';
  const [variant, setVariant] = useState(hand?.variant || config?.variant || 'nlh');
  const [gameType, setGameType] = useState(hand?.gameType || config?.gameType || 'nl');

  const sg = hand?.sideGames || config?.sideGames || {};
  const [killType, setKillType] = useState(sg.halfKill ? 'half' : sg.killPot ? 'full' : 'none');
  const [sevenTwoMode, setSevenTwoMode] = useState(sg.sevenTwoMode || (sg.sevenTwo ? 'standard' : 'off'));
  const [sevenTwoAmount, setSevenTwoAmount] = useState(sg.sevenTwoRewards?.amount ?? (hand?.bigBlind ? hand.bigBlind * 10 : 20));
  const [mixedRows, setMixedRows] = useState(() => {
    const r = sg.sevenTwoMixed;
    return Array.isArray(r) && r.length
      ? r.map((x) => ({ hand: x.hand || '', rewardBB: x.rewardBB ?? 10 }))
      : [{ hand: '72', rewardBB: 10 }, { hand: '', rewardBB: 10 }];
  });
  const [standUp, setStandUp] = useState(!!sg.standUp);
  const [standUpPenalty, setStandUpPenalty] = useState(sg.standUpPenalty ?? (hand?.bigBlind ? hand.bigBlind * 5 : 50));

  const [savedSuccess, setSavedSuccess] = useState(false);

  const handleSave = () => {
    const updatedSideGames = {
      ...sg,
      killPot: killType === 'full',
      halfKill: killType === 'half',
      sevenTwo: sevenTwoMode !== 'off',
      sevenTwoMode,
      sevenTwoRewards: sevenTwoMode === 'standard'
        ? { amount: Number(sevenTwoAmount) || 0 }
        : sg.sevenTwoRewards,
      sevenTwoMixed: sevenTwoMode === 'mixed'
        ? mixedRows.filter((r) => r.hand.trim()).map((r) => ({ hand: r.hand.trim(), rewardBB: Number(r.rewardBB) || 0 }))
        : sg.sevenTwoMixed,
      bounty: sg.bounty,
      bountyAmount: sg.bountyAmount,
      mysteryBounty: sg.mysteryBounty,
      mysteryAmount: sg.mysteryAmount,
      standUp,
      standUpPenalty: Number(standUpPenalty) || 0,
    };

    const resolvedGameType = isPotLimitVariant(variant) ? 'pl' : gameType;
    const patch = {
      variant,
      gameType: resolvedGameType,
      doubleBoard: false,
      sideGames: updatedSideGames,
      killActive: killType !== 'none',
      killType: killType === 'half' ? 'half' : 'kill',
    };

    const freshNitStart = standUp && !sg.standUp;
    sessionStore.set((prev) => ({
      ...prev,
      config: { ...prev.config, ...patch },
      hand: prev.hand
        ? {
            ...prev.hand,
            ...patch,
            ...(freshNitStart ? { wonPots: [] } : {}),
          }
        : null,
    }));

    setSavedSuccess(true);
    setTimeout(() => {
      navigate('/');
    }, 600);
  };

  if (isTournament) {
    return (
      <div className="min-h-screen bg-[#121417] text-white p-4 sm:p-6 flex items-center justify-center">
        <div className="max-w-md w-full bg-[#1e2227] border border-[#2a2f37] rounded-xl p-6 text-center space-y-4">
          <h2 className="text-lg font-bold text-slate-200">Tournaments Are Texas Hold'em Only</h2>
          <p className="text-sm text-slate-400">Variant poker games and side games are not available in tournament mode.</p>
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#4a5a4a] hover:bg-[#5a6a5a] text-white font-medium cursor-pointer"
          >
            <ArrowLeft size={16} /> Return to Table
          </Link>
        </div>
      </div>
    );
  }


  if (isAllInOrFoldVariant(hand?.variant || config?.variant)) {
    return (
      <div className="min-h-screen bg-[#121417] text-white p-4 sm:p-6 flex items-center justify-center">
        <div className="max-w-md w-full bg-[#1e2227] border border-[#2a2f37] rounded-xl p-6 text-center space-y-4">
          <h2 className="text-lg font-bold text-slate-200">Variant &amp; Side Games Disabled</h2>
          <p className="text-sm text-slate-400">Variant and side games (kill pot, 7-2, stand-up) are not available in All-In or Fold.</p>
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#4a5a4a] hover:bg-[#5a6a5a] text-white font-medium cursor-pointer"
          >
            <ArrowLeft size={16} /> Return to Table
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#121417] text-white p-4 sm:p-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="p-2 rounded-lg bg-[#2a2f37] hover:bg-[#363c45] text-slate-300 transition-colors"
            >
              <ArrowLeft size={18} />
            </Link>
            <h1 className="text-xl font-bold">Variant & Side Games Setup</h1>
          </div>
          <button
            onClick={handleSave}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#4a5a4a] hover:bg-[#5a6a5a] text-white font-medium cursor-pointer transition-colors"
          >
            {savedSuccess ? <Check size={16} /> : <Save size={16} />}
            {savedSuccess ? 'Saved!' : 'Save changes'}
          </button>
        </div>

        {/* Game Variant & Limits */}
        <div className="rounded-xl border border-[#2a2f37] bg-[#1e2227] p-5 space-y-4">
          <h2 className="text-base font-semibold text-emerald-300">Poker Game Variant & Limit</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-slate-400 block mb-1">Game Variant</label>
              <select
                value={variant}
                onChange={(e) => {
                  const v = e.target.value;
                  setVariant(v);
                  if (isPotLimitVariant(v)) setGameType('pl');
                }}
                className="w-full rounded-md bg-[#15181d] border border-[#2a2f37] px-3 py-2 text-white text-sm"
              >
                {Object.entries(VARIANTS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label} ({v.holeSize} hole {v.holeSize === 1 ? 'card' : 'cards'})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Betting Structure</label>
              <select
                value={isPotLimitVariant(variant) ? 'pl' : gameType}
                onChange={(e) => setGameType(e.target.value)}
                disabled={isPotLimitVariant(variant)}
                className="w-full rounded-md bg-[#15181d] border border-[#2a2f37] px-3 py-2 text-white text-sm disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {Object.entries(GAME_TYPES).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Kill Pot */}
        <div className="rounded-xl border border-[#2a2f37] bg-[#1e2227] p-5 space-y-3">
          <h2 className="text-base font-semibold text-rose-300">Kill Pot / Half-Kill</h2>
          <p className="text-xs text-slate-400">
            When a player wins consecutive pots, the blinds are increased for the next hand and that player posts a forced live kill blind.
          </p>
          <div className="flex gap-4">
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="radio"
                name="kill"
                checked={killType === 'none'}
                onChange={() => setKillType('none')}
                className="accent-[#4a5a4a]"
              />
              Disabled
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="radio"
                name="kill"
                checked={killType === 'full'}
                onChange={() => setKillType('full')}
                className="accent-[#4a5a4a]"
              />
              Full Kill (2x BB)
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="radio"
                name="kill"
                checked={killType === 'half'}
                onChange={() => setKillType('half')}
                className="accent-[#4a5a4a]"
              />
              Half-Kill (1.5x BB)
            </label>
          </div>
        </div>

        {/* 7-2 Game */}
        <div className="rounded-xl border border-[#2a2f37] bg-[#1e2227] p-5 space-y-3">
          <h2 className="text-base font-semibold text-emerald-400">The 7-2 Game</h2>
          <p className="text-xs text-slate-400">
            If a player wins a hand holding a listed hand, every active table participant pays them the bonus!
          </p>
          <div className="flex flex-wrap gap-4">
            {[
              ['off', 'Off'],
              ['standard', 'Standard (7-2)'],
              ['mixed', 'Mixed (custom hands)'],
            ].map(([value, label]) => (
              <label key={value} className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="radio"
                  name="sevenTwoMode"
                  checked={sevenTwoMode === value}
                  onChange={() => setSevenTwoMode(value)}
                  className="accent-[#4a5a4a]"
                />
                {label}
              </label>
            ))}
          </div>
          {sevenTwoMode === 'standard' && (
            <div className="pt-2">
              <label className="text-xs text-slate-400 block mb-1">7-2 Bounty per Player</label>
              <input
                type="number"
                value={sevenTwoAmount}
                onChange={(e) => setSevenTwoAmount(e.target.value)}
                placeholder="10 BB"
                className="w-36 rounded-md bg-[#15181d] border border-[#2a2f37] px-3 py-2 text-white text-sm"
              />
            </div>
          )}
          {sevenTwoMode === 'mixed' && (
            <div className="pt-2 space-y-2">
              <p className="text-xs text-slate-400">
                Hand notation: <span className="text-slate-200">T3s</span> suited, <span className="text-slate-200">83o</span> offsuit,{' '}
                <span className="text-slate-200">74</span> any suits, or specific suits like{' '}
                <span className="text-slate-200">5c 4d</span>. Rewards are in big blinds, collected from every other player.
                Defaults by hand type: any <span className="text-slate-200">10 BB</span>, offsuit only <span className="text-slate-200">15 BB</span>, suited only <span className="text-slate-200">25 BB</span>, specific suits <span className="text-slate-200">50 BB</span> (the reward updates when you leave the Hand field unless you changed it yourself).
              </p>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-400">
                    <th className="pb-1 pr-2 font-medium">Hand</th>
                    <th className="pb-1 pr-2 font-medium">Reward (BB)</th>
                    <th className="pb-1 font-medium w-10" />
                  </tr>
                </thead>
                <tbody>
                  {mixedRows.map((row, i) => (
                    <tr key={i}>
                      <td className="py-1 pr-2">
                        <input
                          type="text"
                          value={row.hand}
                          onChange={(e) => setMixedRows((prev) => prev.map((r, j) => (j === i ? { ...r, hand: e.target.value } : r)))}
                          onBlur={(e) => setMixedRows((prev) => prev.map((r, j) => {
                            if (j !== i) return r;
                            const untouched = Number(r.rewardBB) === defaultMixedRewardBB(r.hand) || Number(r.rewardBB) === 10;
                            return untouched ? { ...r, rewardBB: defaultMixedRewardBB(e.target.value) } : r;
                          }))}
                          placeholder="e.g. 72, T3s, 5c 4d"
                          className="w-full rounded-md bg-[#15181d] border border-[#2a2f37] px-3 py-2 text-white text-sm"
                        />
                      </td>
                      <td className="py-1 pr-2">
                        <input
                          type="number"
                          value={row.rewardBB}
                          onChange={(e) => setMixedRows((prev) => prev.map((r, j) => (j === i ? { ...r, rewardBB: e.target.value } : r)))}
                          placeholder="10"
                          className="w-28 rounded-md bg-[#15181d] border border-[#2a2f37] px-3 py-2 text-white text-sm"
                        />
                      </td>
                      <td className="py-1">
                        <button
                          type="button"
                          onClick={() => setMixedRows((prev) => prev.filter((_, j) => j !== i))}
                          disabled={mixedRows.length <= 1}
                          className="px-2 py-1.5 rounded-lg bg-[#2a2f37] hover:bg-[#363c45] text-slate-300 text-xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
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
                onClick={() => setMixedRows((prev) => [...prev, { hand: '', rewardBB: 10 }])}
                className="px-3 py-1.5 rounded-lg bg-[#2a2f37] hover:bg-[#363c45] text-slate-200 text-sm cursor-pointer"
              >
                + Add hand
              </button>
            </div>
          )}
        </div>

        {/* Stand Up / Nit Game */}
        <div className="rounded-xl border border-[#2a2f37] bg-[#1e2227] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-amber-400">Stand Up (Nit Game)</h2>
              <div className="text-xs text-slate-400 mt-0.5">
                Status:{' '}
                <span className={standUp ? 'text-emerald-400 font-semibold' : 'text-slate-300 font-semibold'}>
                  {standUp ? 'Active' : 'Not Running'}
                </span>
              </div>
            </div>
            {standUp ? (
              <button
                type="button"
                onClick={() => setStandUp(false)}
                className="px-3.5 py-2 rounded-lg bg-rose-950/70 hover:bg-rose-900 border border-rose-600/50 text-rose-200 text-xs font-bold cursor-pointer transition-colors"
              >
                End Nit Game
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStandUp(true)}
                className="px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer transition-colors shadow"
              >
                Start Nit Game
              </button>
            )}
          </div>
          <p className="text-xs text-slate-400">
            All players stand up. When a player wins a pot, they sit down. Once one remaining Nit pays everyone else, the Nit game ends automatically — click Start Nit Game whenever you want to run it again.
          </p>
          <div className="pt-1">
            <label className="text-xs text-slate-400 block mb-1">Nit Penalty Amount (per player)</label>
            <input
              type="number"
              value={standUpPenalty}
              onChange={(e) => setStandUpPenalty(e.target.value)}
              className="w-36 rounded-md bg-[#15181d] border border-[#2a2f37] px-3 py-2 text-white text-sm"
            />
          </div>
        </div>

        <div className="flex justify-end pt-2 pb-8">
          <button
            onClick={handleSave}
            className="w-full sm:w-auto px-6 py-3 rounded-lg bg-[#4a5a4a] hover:bg-[#5a6a5a] text-white font-medium cursor-pointer"
          >
            Save & Return to Table
          </button>
        </div>
      </div>
    </div>
  );
}
