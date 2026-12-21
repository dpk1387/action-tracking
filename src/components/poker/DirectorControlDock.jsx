import React, { useState } from 'react';
import {
  Play,
  Pause,
  FastForward,
  Rewind,
  Layers,
  AlertTriangle,
  UserMinus,
  UserPlus,
  Minus,
  CalendarPlus,
  RefreshCw,
  Sliders,
  ChevronDown,
  ChevronUp,
  Calculator,
  Users,
} from 'lucide-react';
import { getLevelNumber } from '@/components/poker/TournamentClockView';
import { getBalanceStatus } from '@/lib/tdSeating';

export default function DirectorControlDock({
  directorState,
  onToggleTimer,
  onAdjustMinutes,
  onNextLevel,
  onOpenSetLevel,
  onOpenPreplanLevel,
  onToggleHandForHand,
  onOpenRecordBust,
  onOpenLateReg,
  onOpenReEntry,
  onOpenRebuy,
  onAdjustPlayerCount,
  onOpenStructureSetup,
  onOpenIcm,
  onOpenSeating,
}) {
  const [showAdvanced, setShowAdvanced] = useState(false);

  const clock = directorState?.clock || {};
  const isRunning = clock.isRunning;
  const isHandForHand = !!directorState?.isHandForHand;
  const tournamentType = directorState?.tournamentType || 'freezeout';
  const lateRegEnabled = !!directorState?.lateRegEnabled;
  const currentLevelIdx = clock.level || 0;
  const schedule = clock.blindSchedule || [];
  const hasSchedule = Array.isArray(schedule) && schedule.length > 0;
  const isLastLevelReached = hasSchedule && currentLevelIdx >= schedule.length - 1;
  const remainingPlayers = directorState?.remainingPlayers ?? directorState?.totalPlayers ?? 2;

  const currentLevelNum = getLevelNumber(schedule, currentLevelIdx);
  const isLateRegOpen = lateRegEnabled && currentLevelNum <= (directorState?.lateRegLevel || 4);

  const nameEntryMode = directorState?.nameEntryMode || 'now';
  const totalPaidSpots = (directorState?.payouts || []).length;
  const isMoneyBubbleBurst = totalPaidSpots > 0 && remainingPlayers <= totalPaidSpots;

  // Determine whether Field - or Record Bust should be shown
  const showFieldMinus = nameEntryMode === 'itm' && !isMoneyBubbleBurst;
  const showRecordBust = nameEntryMode === 'now' || isMoneyBubbleBurst;

  // Re-Entry / Rebuy only shown when applicable to tournamentType and currently open
  const isRebuyOpen =
    tournamentType === 'rebuy' &&
    (!directorState?.rebuyRules?.timeCapEnabled ||
      currentLevelNum <= (directorState?.rebuyRules?.timeCapLevel || 4));
  const isReEntryOpen = tournamentType === 'reentry' && isLateRegOpen;
  const showReAction = isRebuyOpen || isReEntryOpen;

  const seatingStatus = getBalanceStatus(
    directorState?.players || [],
    directorState?.seating?.assignments || {},
    directorState?.seating?.seatsPerTable || 9
  );
  const seatingNeedsAttention = seatingStatus.hasSeating && seatingStatus.needsBalance;

  return (
    <div className="w-full bg-[#131720] border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl mt-6 space-y-4">
      {/* Top Header of Control Menu */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800/80">
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
          <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
            Tournament Control Menu
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleHandForHand}
            title="Toggle Hand for Hand play"
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-all cursor-pointer ${
              isHandForHand
                ? 'bg-amber-500/20 border-amber-500/60 text-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.25)]'
                : 'bg-slate-800/60 border-slate-700/60 text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
          >
            <AlertTriangle size={13} className={isHandForHand ? 'animate-bounce' : ''} />
            Hand for Hand {isHandForHand ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            onClick={onOpenSeating}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              seatingNeedsAttention
                ? 'bg-amber-950/50 hover:bg-amber-900/60 text-amber-200 border-amber-600/60'
                : 'bg-sky-950/40 hover:bg-sky-900/60 text-sky-200 border-sky-700/50'
            }`}
          >
            <Users size={13} className={seatingNeedsAttention ? 'text-amber-400' : 'text-sky-400'} />
            <span>{seatingNeedsAttention ? 'Seating · Rebalance' : 'Seating'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenIcm}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-950/50 hover:bg-emerald-900/60 text-emerald-200 border border-emerald-700/50 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Calculator size={13} className="text-emerald-400" />
            ICM / Chop
          </button>

          <button
            type="button"
            onClick={onOpenStructureSetup}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-800/80 hover:bg-slate-700 text-slate-200 border border-slate-700/80 flex items-center gap-1.5 cursor-pointer"
          >
            <Sliders size={13} className="text-emerald-400" />
            Structure Setup
          </button>

          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-colors cursor-pointer ${
              showAdvanced
                ? 'bg-slate-700 text-white border-slate-500'
                : 'bg-slate-800/80 hover:bg-slate-700 text-slate-300 border-slate-700/80'
            }`}
          >
            <span>Advanced</span>
            {showAdvanced ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
        </div>
      </div>

      {/* Main Control Action Buttons */}
      <div className={`grid grid-cols-2 ${showReAction ? 'sm:grid-cols-4' : 'sm:grid-cols-3'} gap-3`}>
        {/* 1. Pause / Resume Timer */}
        <button
          type="button"
          onClick={onToggleTimer}
          className={`py-3 px-3 rounded-xl font-bold text-xs flex flex-col items-center justify-center gap-1.5 border transition-all cursor-pointer ${
            isRunning
              ? 'bg-amber-950/40 border-amber-800/50 hover:bg-amber-900/50 text-amber-200'
              : 'bg-emerald-600 border-emerald-500 hover:bg-emerald-500 text-white shadow-lg'
          }`}
        >
          {isRunning ? <Pause size={18} /> : <Play size={18} />}
          <span>{isRunning ? 'Pause Timer' : 'Resume Timer'}</span>
        </button>

        {/* 2. Late Reg Button */}
        <button
          type="button"
          disabled={!isLateRegOpen}
          onClick={isLateRegOpen ? onOpenLateReg : undefined}
          title={isLateRegOpen ? 'Register late player' : 'Late registration is closed'}
          className={`py-3 px-3 rounded-xl font-bold text-xs flex flex-col items-center justify-center gap-1.5 border transition-all ${
            isLateRegOpen
              ? 'bg-emerald-950/40 border-emerald-700/50 hover:bg-emerald-900/50 text-emerald-200 cursor-pointer'
              : 'bg-slate-900/40 border-slate-800/60 text-slate-500 opacity-30 cursor-not-allowed pointer-events-none'
          }`}
        >
          <UserPlus size={18} className={isLateRegOpen ? 'text-emerald-400' : 'text-slate-600'} />
          <div className="text-center">
            <span>Late Reg</span>
            <span className="block text-[10px] font-normal text-slate-400">
              {isLateRegOpen ? 'Open' : 'Closed'}
            </span>
          </div>
        </button>

        {/* 3. Field - OR Record Bust */}
        {showFieldMinus && (
          <button
            type="button"
            disabled={remainingPlayers <= 2}
            onClick={() => onAdjustPlayerCount(-1)}
            title={
              remainingPlayers <= 2
                ? '2 players left (heads-up). Record bust to end tournament.'
                : 'Decrease remaining field count by 1'
            }
            className={`py-3 px-3 rounded-xl font-bold text-xs border transition-all flex flex-col items-center justify-center gap-1.5 ${
              remainingPlayers <= 2
                ? 'bg-slate-900/30 border-slate-800 text-slate-600 cursor-not-allowed opacity-30 pointer-events-none'
                : 'bg-rose-950/40 border-rose-800/50 hover:bg-rose-900/60 text-rose-200 cursor-pointer'
            }`}
          >
            <Minus size={18} className={remainingPlayers <= 2 ? 'text-slate-600' : 'text-rose-400'} />
            <span>Field -</span>
          </button>
        )}

        {showRecordBust && (
          <button
            type="button"
            onClick={onOpenRecordBust}
            className="py-3 px-3 rounded-xl font-bold text-xs bg-rose-950/40 border border-rose-800/50 hover:bg-rose-900/50 text-rose-200 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-all"
          >
            <UserMinus size={18} className="text-rose-400" />
            <span>Record Bust</span>
          </button>
        )}

        {/* 4. Conditional Re-Entry / Rebuy Button (hidden when closed or not applicable) */}
        {isRebuyOpen && (
          <button
            type="button"
            onClick={onOpenRebuy}
            className="py-3 px-3 rounded-xl font-bold text-xs bg-purple-950/40 border border-purple-800/50 hover:bg-purple-900/50 text-purple-200 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-all"
          >
            <RefreshCw size={18} className="text-purple-400" />
            <span>Rebuy</span>
          </button>
        )}

        {isReEntryOpen && (
          <button
            type="button"
            onClick={onOpenReEntry}
            className="py-3 px-3 rounded-xl font-bold text-xs bg-blue-950/40 border border-blue-800/50 hover:bg-blue-900/50 text-blue-200 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-all"
          >
            <RefreshCw size={18} className="text-blue-400" />
            <span>Re-Entry</span>
          </button>
        )}
      </div>

      {/* Collapsible Advanced Clock & Level Controls */}
      {showAdvanced && (
        <div className="pt-3 border-t border-slate-800/80 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <button
            type="button"
            onClick={() => onAdjustMinutes(1)}
            title="Rewind 1 min (adds 1 min to clock)"
            className="py-2.5 px-3 rounded-xl bg-slate-800/70 hover:bg-slate-700 text-slate-200 border border-slate-700/70 flex items-center justify-center gap-2 text-xs font-bold cursor-pointer transition-colors"
          >
            <Rewind size={15} />
            <span>Rewind 1m</span>
          </button>

          <button
            type="button"
            onClick={() => onAdjustMinutes(-1)}
            title="Forward 1 min (subtracts 1 min from clock)"
            className="py-2.5 px-3 rounded-xl bg-slate-800/70 hover:bg-slate-700 text-slate-200 border border-slate-700/70 flex items-center justify-center gap-2 text-xs font-bold cursor-pointer transition-colors"
          >
            <FastForward size={15} />
            <span>Forward 1m</span>
          </button>

          <button
            type="button"
            onClick={onOpenSetLevel}
            title="Jump directly to any level"
            className="py-2.5 px-3 rounded-xl bg-slate-800/70 hover:bg-slate-700 text-slate-200 border border-slate-700/70 flex items-center justify-center gap-2 text-xs font-bold cursor-pointer transition-colors"
          >
            <Layers size={15} className="text-cyan-400" />
            <span>Set Level</span>
          </button>

          {isLastLevelReached ? (
            <button
              type="button"
              onClick={onOpenPreplanLevel}
              title="Last planned level reached - plan upcoming level"
              className="py-2.5 px-3 rounded-xl bg-purple-950/70 border border-purple-700/70 hover:bg-purple-900/70 text-purple-200 flex items-center justify-center gap-2 text-xs font-bold cursor-pointer transition-colors"
            >
              <CalendarPlus size={15} className="text-purple-300" />
              <span>Pre-Plan Lvl</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onNextLevel}
              title="Advance immediately to next level"
              className="py-2.5 px-3 rounded-xl bg-emerald-950/60 border border-emerald-800/60 hover:bg-emerald-900/60 text-emerald-300 flex items-center justify-center gap-2 text-xs font-bold cursor-pointer transition-colors"
            >
              <FastForward size={15} />
              <span>Next Level</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
