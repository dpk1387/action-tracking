import React, { useEffect, useRef } from 'react';
import { MicOff } from 'lucide-react';

/**
 * Hidden audio renderer so voice-only or standing peers are always audible.
 */
export function RtcRemoteAudio({ stream, muted = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream || null;
    }
    if (stream) {
      el.play().catch(() => {});
    }
  }, [stream]);

  return <audio ref={ref} autoPlay playsInline muted={muted} className="hidden" />;
}

/**
 * Compact live video bubble rendered right on a seat card (or spectator strip).
 */
export function RtcVideoBubble({
  stream,
  isSelf = false,
  muted = false,
  audioEnabled = true,
  speaking = false,
  size = 'seat',
}) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream || null;
    }
    if (stream) {
      el.play().catch(() => {});
    }
  }, [stream]);

  const dims =
    size === 'strip'
      ? 'w-14 h-11 rounded-lg'
      : 'w-12 h-12 sm:w-14 sm:h-14 rounded-full';

  return (
    <div
      className={`relative overflow-hidden bg-black border-2 shrink-0 transition-all ${dims} ${
        speaking
          ? 'border-emerald-400 ring-2 ring-emerald-400/60 shadow-[0_0_12px_rgba(52,211,153,0.55)]'
          : 'border-slate-700'
      }`}
    >
      <video
        ref={ref}
        autoPlay
        playsInline
        muted={isSelf || muted}
        className={`w-full h-full object-cover ${isSelf ? 'scale-x-[-1]' : ''}`}
      />
      {!audioEnabled && (
        <span
          className="absolute bottom-0.5 right-0.5 w-4 h-4 rounded-full bg-rose-600 text-white flex items-center justify-center shadow"
          title="Muted"
        >
          <MicOff size={9} />
        </span>
      )}
    </div>
  );
}
