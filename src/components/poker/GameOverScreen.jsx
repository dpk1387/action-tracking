import React, { useState } from 'react';
import { motion } from 'motion/react';
import { FileSpreadsheet, Loader2, ExternalLink, Trophy, Spade } from 'lucide-react';
import { useSession } from '@/lib/sessionStore';
import { exportHandsToGoogleSheet, exportHandsToCSV, exportHandsToXlsx } from '@/lib/googleSheetsExport';
import SettleUpScreen from '@/components/poker/SettleUpScreen';
import { Download } from 'lucide-react';

export default function GameOverScreen({ gameOver, isCash, onNewSession }) {
  const session = useSession();
  const hands = session.history || [];
  const [exporting, setExporting] = useState(false);
  const [exportResult, setExportResult] = useState(null);
  const [error, setError] = useState('');

  const handleExport = async () => {
    if (!hands.length || exporting) return;
    setExporting(true);
    setError('');
    setExportResult(null);
    try {
      const res = await exportHandsToGoogleSheet(hands, { hideAmounts: Boolean(session.hideAmounts) });
      setExportResult(res);
    } catch (e) {
      setError(e?.message || 'Export failed.');
    } finally {
      setExporting(false);
    }
  };

  const handleExportXlsx = async () => {
    try {
      await exportHandsToXlsx(hands, { hideAmounts: Boolean(session.hideAmounts) });
    } catch (e) {
      setError(e?.message || 'Export to Excel failed.');
    }
  };

  const handleExportCSV = () => {
    if (!hands.length) return;
    try {
      exportHandsToCSV(hands, { hideAmounts: Boolean(session.hideAmounts) });
    } catch (e) {
      setError(e?.message || 'Export CSV failed.');
    }
  };

  const title = isCash ? 'Game over' : 'Tournament over';
  const subtitle = isCash
    ? (gameOver?.name ? `${gameOver.name} is the last remaining player!` : 'All players have cashed out.')
    : `${gameOver?.name || 'Player'} wins it all!`;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.6, ease: 'easeOut' }}
      className="min-h-screen bg-[#121417] flex items-center justify-center p-6"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.88, y: 24 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
        className="text-center max-w-md w-full bg-[#1b1f26] border border-[#2a2f37] p-8 rounded-2xl shadow-2xl"
      >
        <div className="w-14 h-14 rounded-2xl bg-emerald-950 border border-emerald-500/40 text-emerald-400 flex items-center justify-center mx-auto mb-4 shadow-lg">
          {isCash ? <Spade size={28} /> : <Trophy size={28} />}
        </div>
        <h1 className="text-2xl font-bold text-white mb-2">{title}</h1>
        <div className="text-emerald-300 font-semibold text-lg mb-5">{subtitle}</div>

        {!isCash && (gameOver?.eliminatedPlayers || []).length > 0 && (() => {
          const elims = [...(gameOver.eliminatedPlayers || [])].sort(
            (a, b) => (a.place ?? 9999) - (b.place ?? 9999)
          );
          return (
            <div className="mb-6 rounded-xl border border-[#2a2f37] bg-[#15181d] p-3 text-left max-h-48 overflow-y-auto space-y-1.5">
              <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold mb-1">
                Final standings
              </div>
              {gameOver?.name && (
                <div className="flex items-center justify-between text-xs py-1 px-2 rounded bg-emerald-950/40 border border-emerald-500/30">
                  <span className="font-mono font-bold text-emerald-300">1st</span>
                  <span className="font-semibold text-white truncate ml-2">{gameOver.name}</span>
                </div>
              )}
              {elims.map((p, idx) => (
                <div
                  key={`${p.seat}-${p.name}-${idx}`}
                  className="flex items-center justify-between text-xs py-1 px-2 rounded bg-[#1b1f26]"
                >
                  <span className="font-mono font-semibold text-slate-300">
                    {p.placeLabel || (p.place ? `${p.place}` : `#${idx + 2}`)}
                  </span>
                  <span className="text-slate-200 truncate ml-2">{p.name}</span>
                </div>
              ))}
            </div>
          );
        })()}

        {isCash && (
          <div className="mb-6 rounded-xl border border-[#2a2f37] bg-[#15181d] p-4">
            <SettleUpScreen
              plain
              activePlayers={gameOver?.remaining || []}
              startedAt={session.sessionStartedAt}
              bigBlind={session.hand?.bigBlind || session.config?.bigBlind}
              currency={session.currency || session.config?.currency || ''}
            />
          </div>
        )}

        {hands.length > 0 && (
          <div className="mb-6 space-y-2.5">
            <div className="flex items-center justify-center gap-2 flex-wrap">
              <button
                onClick={handleExportCSV}
                className="rounded-xl bg-blue-700 hover:bg-blue-600 text-white px-4 py-2 flex items-center gap-1.5 font-semibold text-xs cursor-pointer transition-colors shadow-md"
              >
                <Download size={14} /> Export CSV
              </button>
              <button
                onClick={handleExportXlsx}
                title="Download a formatted .xlsx (open in Google Sheets — no sign-in needed)"
                className="rounded-xl bg-teal-700 hover:bg-teal-600 text-white px-4 py-2 flex items-center gap-1.5 font-semibold text-xs cursor-pointer transition-colors shadow-md"
              >
                <FileSpreadsheet size={14} />
                Export Excel (.xlsx)
              </button>
              <button
                onClick={handleExport}
                disabled={exporting}
                className="rounded-xl bg-[#4a5a4a] hover:bg-[#5a6a5a] text-white px-4 py-2 flex items-center gap-1.5 font-semibold text-xs cursor-pointer transition-colors shadow-md disabled:opacity-60"
              >
                {exporting ? <Loader2 size={14} className="animate-spin" /> : <FileSpreadsheet size={14} />}
                Export to Google Sheet
              </button>
            </div>
            {exportResult?.spreadsheetUrl && (
              <a
                href={exportResult.spreadsheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs text-emerald-300 hover:text-emerald-200 underline font-semibold"
              >
                <ExternalLink size={13} /> Open exported Google Sheet →
              </a>
            )}
            {error && <div className="text-xs text-rose-400 mt-1">{error}</div>}
          </div>
        )}

        <button
          onClick={onNewSession}
          className="w-full rounded-xl bg-[#2a2f37] hover:bg-[#363c45] text-white py-3 text-sm font-semibold cursor-pointer transition-colors shadow"
        >
          Back to Home
        </button>
      </motion.div>
    </motion.div>
  );
}
