import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calculator,
  Wrench,
  Coins,
  Percent,
  Layers,
  Clock,
  ArrowLeftRight,
  Target,
  Split,
  TrendingUp,
  Trophy,
  Spade,
  Grid3x3,
  Receipt,
  Activity,
  Compass,
} from 'lucide-react';
import IcmCalculatorPanel from '@/components/poker/IcmCalculatorPanel';
import StartingStackCalculatorPanel from '@/components/poker/StartingStackCalculatorPanel';
import PotOddsCalculatorPanel from '@/components/poker/PotOddsCalculatorPanel';
import SprSizingCalculatorPanel from '@/components/poker/SprSizingCalculatorPanel';
import BlindStructureCalculatorPanel from '@/components/poker/BlindStructureCalculatorPanel';
import SettlementCalculatorPanel from '@/components/poker/SettlementCalculatorPanel';
import EvMdfCalculatorPanel from '@/components/poker/EvMdfCalculatorPanel';
import SidePotsCalculatorPanel from '@/components/poker/SidePotsCalculatorPanel';
import BankrollCalculatorPanel from '@/components/poker/BankrollCalculatorPanel';
import PayoutsCalculatorPanel from '@/components/poker/PayoutsCalculatorPanel';
import HandEquityToolPanel from '@/components/poker/HandEquityToolPanel';
import PushFoldNashToolPanel from '@/components/poker/PushFoldNashToolPanel';
import RakeTipToolPanel from '@/components/poker/RakeTipToolPanel';
import LeakAnalyticsPanel from '@/components/poker/LeakAnalyticsPanel';
import RangeTrainer from '@/pages/RangeTrainer';

const CALCULATOR_TABS = [
  { id: 'potodds', label: 'Pot Odds', icon: Percent, accent: 'text-sky-400', desc: 'Exact draw equity, required price, call EV, and implied odds.' },
  { id: 'icm', label: 'ICM', icon: Calculator, accent: 'text-emerald-400', desc: 'Malmuth-Harville ICM equity deals and chip chop comparisons.' },
  { id: 'evmdf', label: 'EV & MDF', icon: Target, accent: 'text-cyan-400', desc: 'Bluff break-even fold equity, MDF, and combined play EV.' },
  { id: 'spr', label: 'SPR & Sizing', icon: Layers, accent: 'text-violet-400', desc: 'Stack-to-pot ratio, M-ratio depth, and geometric all-in sizing.' },
  { id: 'sidepots', label: 'Side Pots', icon: Split, accent: 'text-teal-400', desc: 'Multi-way all-in side pots with eligibility and winner splits.' },
  { id: 'bankroll', label: 'Bankroll & RoR', icon: TrendingUp, accent: 'text-lime-400', desc: 'Risk of ruin, hourly EV, variance bands, and buy-in sizing.' },
];

const TOOL_TABS = [
  { id: 'equity', label: 'Hand Equity', icon: Spade, accent: 'text-emerald-400', desc: 'Exact hand vs hand and range equity with board and dead cards.' },
  { id: 'leaks', label: 'Leak Finder & Replay', icon: Activity, accent: 'text-emerald-400', desc: 'Automated leak diagnostics, BB/100 positional stats, and animated hand replayer.' },
  { id: 'raketip', label: 'Rake & Tip', icon: Receipt, accent: 'text-rose-400', desc: 'Hourly and BB/100 impact of pot rake, caps, time rake, and tips.' },
  { id: 'stack', label: 'Starting Stack', icon: Coins, accent: 'text-amber-400', desc: 'Balanced chip distributions by denomination or blank chip colors.' },
  { id: 'settlement', label: 'Settlement', icon: ArrowLeftRight, accent: 'text-pink-400', desc: 'Cash game buy-in ledger with minimum-transfer payouts.' },
  { id: 'payouts', label: 'Payouts', icon: Trophy, accent: 'text-yellow-400', desc: 'Tournament prize pool payouts with a continuous steepness curve.' },
  { id: 'blinds', label: 'Blind Structure', icon: Clock, accent: 'text-orange-400', desc: 'Deep, balanced, or turbo tournament blind schedules with breaks.' },
];

const GTO_TABS = [
  { id: 'trainer', label: 'GTO Range Trainer', icon: Target, accent: 'text-sky-400', desc: 'Build custom charts, analyze Range vs Range textures, and drill preflop/postflop spots.' },
  { id: 'pushfold', label: 'Push/Fold Nash', icon: Grid3x3, accent: 'text-sky-400', desc: '13×13 Nash push and call-vs-jam charts by stack depth and position.' },
];

export default function Calculators() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const qSection = searchParams.get('section');
  const qTab = searchParams.get('tab');

  const resolveInitialSection = () => {
    if (GTO_TABS.some((t) => t.id === qTab) || qSection === 'gto') return 'gto';
    if (TOOL_TABS.some((t) => t.id === qTab) || qSection === 'tools') return 'tools';
    return 'calculators';
  };

  const [section, setSection] = useState(resolveInitialSection);
  const [calcTab, setCalcTab] = useState(() =>
    CALCULATOR_TABS.some((t) => t.id === qTab) ? qTab : CALCULATOR_TABS[0].id
  );
  const [toolTab, setToolTab] = useState(() =>
    TOOL_TABS.some((t) => t.id === qTab) ? qTab : TOOL_TABS[0].id
  );
  const [gtoTab, setGtoTab] = useState(() =>
    GTO_TABS.some((t) => t.id === qTab) ? qTab : GTO_TABS[0].id
  );

  useEffect(() => {
    if (qSection === 'tools' || qSection === 'calculators' || qSection === 'gto') {
      setSection(qSection);
    }
    if (qTab) {
      if (GTO_TABS.some((t) => t.id === qTab)) {
        setSection('gto');
        setGtoTab(qTab);
      } else if (TOOL_TABS.some((t) => t.id === qTab)) {
        setSection('tools');
        setToolTab(qTab);
      } else if (CALCULATOR_TABS.some((t) => t.id === qTab)) {
        setSection('calculators');
        setCalcTab(qTab);
      }
    }
  }, [qSection, qTab]);

  const isTools = section === 'tools';
  const isGto = section === 'gto';
  const tabs = isGto ? GTO_TABS : isTools ? TOOL_TABS : CALCULATOR_TABS;
  const activeTab = isGto ? gtoTab : isTools ? toolTab : calcTab;
  const setActiveTab = isGto ? setGtoTab : isTools ? setToolTab : setCalcTab;
  const activeMeta = tabs.find((t) => t.id === activeTab) || tabs[0];

  return (
    <div className="min-h-screen bg-[#121417] text-slate-100">
      <div className="max-w-6xl mx-auto px-4 py-6 sm:py-8">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="p-2 rounded-xl bg-[#1a1d22] hover:bg-[#252a32] border border-[#2a2f37] text-slate-200 cursor-pointer transition-colors"
              title="Back to Home"
            >
              <ArrowLeft size={18} />
            </button>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-2">
                {isGto ? (
                  <Compass size={21} className="text-sky-400" />
                ) : isTools ? (
                  <Wrench size={20} className="text-amber-400" />
                ) : (
                  <Calculator size={22} className="text-emerald-400" />
                )}
                {isGto ? 'GTO Study & Nash' : isTools ? 'Poker Tools' : 'Poker Calculators'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-400">
                {activeMeta.desc}
              </p>
            </div>
          </div>

          {/* Primary section switch: Calculators vs Tools vs GTO */}
          <div className="inline-flex rounded-xl bg-[#1a1d22] p-1 border border-[#2a2f37] gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setSection('calculators')}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                section === 'calculators' ? 'bg-[#2a2f37] text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Calculator size={14} className={section === 'calculators' ? 'text-emerald-400' : ''} />
              Calculators
            </button>
            <button
              type="button"
              onClick={() => setSection('tools')}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                section === 'tools' ? 'bg-[#2a2f37] text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Wrench size={14} className={section === 'tools' ? 'text-amber-400' : ''} />
              Tools
            </button>
            <button
              type="button"
              onClick={() => setSection('gto')}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                section === 'gto' ? 'bg-[#2a2f37] text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Compass size={14} className={section === 'gto' ? 'text-sky-400' : ''} />
              GTO
            </button>
          </div>
        </div>

        {/* Sub-tab selector */}
        <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0 mb-5">
          <div className="inline-flex rounded-xl bg-[#1a1d22] p-1 border border-[#2a2f37] gap-0.5 min-w-max">
            {tabs.map((t) => {
              const Icon = t.icon;
              const isActive = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-[#2a2f37] text-white shadow'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon size={14} className={isActive ? t.accent : ''} />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-[#2a2f37] bg-[#1a1d22] p-4 sm:p-5 shadow-xl">
          {section === 'calculators' && (
            <>
              {calcTab === 'potodds' && <PotOddsCalculatorPanel />}
              {calcTab === 'icm' && <IcmCalculatorPanel />}
              {calcTab === 'evmdf' && <EvMdfCalculatorPanel />}
              {calcTab === 'spr' && <SprSizingCalculatorPanel />}
              {calcTab === 'sidepots' && <SidePotsCalculatorPanel />}
              {calcTab === 'bankroll' && <BankrollCalculatorPanel />}
            </>
          )}
          {section === 'tools' && (
            <>
              {toolTab === 'equity' && <HandEquityToolPanel />}
              {toolTab === 'leaks' && <LeakAnalyticsPanel />}
              {toolTab === 'raketip' && <RakeTipToolPanel />}
              {toolTab === 'stack' && <StartingStackCalculatorPanel />}
              {toolTab === 'settlement' && <SettlementCalculatorPanel />}
              {toolTab === 'payouts' && <PayoutsCalculatorPanel />}
              {toolTab === 'blinds' && <BlindStructureCalculatorPanel />}
            </>
          )}
          {section === 'gto' && (
            <>
              {gtoTab === 'trainer' && <RangeTrainer embedded />}
              {gtoTab === 'pushfold' && <PushFoldNashToolPanel />}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
