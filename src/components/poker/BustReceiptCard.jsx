import React, { useState } from 'react';
import { Check, Copy, Receipt } from 'lucide-react';
import { money } from '@/lib/poker';

function ordinal(n) {
  const num = Math.round(Number(n) || 0);
  if (num <= 0) return '';
  const s = ['th', 'st', 'nd', 'rd'];
  const v = num % 100;
  return `${num}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

export function buildBustReceiptData(hand, player) {
  if (!hand || !player) return null;
  const cur = hand.currency || '$';
  const buyIn = Number(hand.buyIn) || 0;
  const rebuyPrice = Number(hand.rebuyPrice) || buyIn;
  const addOnPrice = Number(hand.addOnPrice) || 0;
  const reentries = Number(player.reentries) || 0;
  const rebuys = Number(player.rebuys) || 0;
  const addOns = Number(player.addOns) || 0;
  const bounties = Number(player.bounties) || Number(player.bountiesWon) || 0;
  const bountyAmount = Number(hand.sideGames?.bountyAmount) || Number(hand.bountyAmount) || 0;
  const bountyCash = Number(player.bountyPayout) || (bounties * bountyAmount);
  const prize = Number(player.payout) || Number(player.prize) || 0;
  const invested = buyIn + reentries * buyIn + rebuys * rebuyPrice + addOns * addOnPrice;
  const returned = prize + bountyCash;
  const net = returned - invested;
  const finishPlace = player.finishPlace || player.place || null;
  return {
    name: player.name || `Seat ${player.seat}`,
    seat: player.seat,
    cur,
    buyIn,
    rebuyPrice,
    addOnPrice,
    reentries,
    rebuys,
    addOns,
    bounties,
    bountyCash,
    prize,
    invested,
    returned,
    net,
    finishPlace,
  };
}

export function formatBustReceiptText(data, sessionName = '') {
  if (!data) return '';
  const fmt = (v) => money(v, data.cur);
  const lines = [];
  lines.push(`${sessionName ? `${sessionName} — ` : ''}Tournament Receipt: ${data.name}`);
  if (data.finishPlace) lines.push(`Finish: ${ordinal(data.finishPlace)} place`);
  if (data.buyIn > 0) lines.push(`Buy-in: ${fmt(data.buyIn)}`);
  if (data.reentries > 0) lines.push(`Re-entries (${data.reentries}): ${fmt(data.reentries * data.buyIn)}`);
  if (data.rebuys > 0) lines.push(`Rebuys (${data.rebuys}): ${fmt(data.rebuys * data.rebuyPrice)}`);
  if (data.addOns > 0) lines.push(`Add-on (${data.addOns}): ${fmt(data.addOns * data.addOnPrice)}`);
  if (data.bounties > 0 || data.bountyCash > 0) {
    lines.push(`Bounties${data.bounties > 0 ? ` (${data.bounties})` : ''}: +${fmt(data.bountyCash)}`);
  }
  if (data.prize > 0) lines.push(`Prize: +${fmt(data.prize)}`);
  if (data.invested > 0 || data.returned > 0) {
    lines.push(`Total invested: ${fmt(data.invested)}`);
    lines.push(`Total returned: ${fmt(data.returned)}`);
    lines.push(`Net: ${data.net >= 0 ? '+' : '-'}${fmt(Math.abs(data.net))}`);
  }
  return lines.join('\n');
}

export default function BustReceiptCard({ hand, player, compact = false }) {
  const [copied, setCopied] = useState(false);
  const data = buildBustReceiptData(hand, player);
  if (!data) return null;
  const fmt = (v) => money(v, data.cur);
  const hasMoney = data.invested > 0 || data.returned > 0;

  const copyReceipt = async () => {
    const text = formatBustReceiptText(data, hand?.sessionName || '');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* clipboard unavailable */ }
  };

  return (
    <div className={`rounded-xl border border-[#2a2f37] bg-[#0e1116] ${compact ? 'p-2.5' : 'p-3.5'} space-y-1.5 text-xs`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-bold text-slate-200 uppercase tracking-wider text-[10px]">
          <Receipt size={12} className="text-amber-400" />
          <span>Receipt{data.finishPlace ? ` · ${ordinal(data.finishPlace)}` : ''}</span>
        </div>
        <button
          type="button"
          onClick={copyReceipt}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#1e232c] hover:bg-[#28303c] text-[10px] font-semibold text-slate-200 border border-[#2a2f37] cursor-pointer"
        >
          {copied ? <Check size={11} className="text-emerald-400" /> : <Copy size={11} />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <div className="space-y-1 text-slate-300">
        {data.buyIn > 0 && (
          <div className="flex justify-between">
            <span>Buy-in</span>
            <span className="font-mono">{fmt(data.buyIn)}</span>
          </div>
        )}
        <div className="flex justify-between">
          <span>Re-entries used</span>
          <span className="font-mono">
            {data.reentries}{data.reentries > 0 && data.buyIn > 0 ? ` (${fmt(data.reentries * data.buyIn)})` : ''}
          </span>
        </div>
        {data.rebuys > 0 && (
          <div className="flex justify-between">
            <span>Rebuys used</span>
            <span className="font-mono">{data.rebuys}{data.rebuyPrice > 0 ? ` (${fmt(data.rebuys * data.rebuyPrice)})` : ''}</span>
          </div>
        )}
        {data.addOns > 0 && (
          <div className="flex justify-between">
            <span>Add-on</span>
            <span className="font-mono">{data.addOns}{data.addOnPrice > 0 ? ` (${fmt(data.addOns * data.addOnPrice)})` : ''}</span>
          </div>
        )}
        {(data.bounties > 0 || data.bountyCash > 0) && (
          <div className="flex justify-between text-emerald-300">
            <span>Bounties earned{data.bounties > 0 ? ` (${data.bounties})` : ''}</span>
            <span className="font-mono">+{fmt(data.bountyCash)}</span>
          </div>
        )}
        {data.prize > 0 && (
          <div className="flex justify-between text-emerald-300">
            <span>Prize</span>
            <span className="font-mono">+{fmt(data.prize)}</span>
          </div>
        )}
        {hasMoney && (
          <div className="flex justify-between pt-1.5 border-t border-[#2a2f37] font-bold">
            <span className="text-slate-200">Total owed / net</span>
            <span className={`font-mono ${data.net >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
              {data.net >= 0 ? `+${fmt(data.net)}` : `-${fmt(Math.abs(data.net))}`}
            </span>
          </div>
        )}
        {!hasMoney && (
          <div className="text-[11px] text-slate-500">
            No buy-in price set — tracking entry counts only.
          </div>
        )}
      </div>
    </div>
  );
}
