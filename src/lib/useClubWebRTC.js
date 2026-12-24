import { useCallback, useEffect, useRef, useState } from 'react';

const RTC_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

/**
 * Real peer-to-peer WebRTC mesh hook for Private Club Tables.
 * Signaling rides over the existing /ws/club WebSocket via sendCommand.
 */
export function useClubWebRTC({ playerId, sendCommand, activeCode }) {
  const [inCall, setInCall] = useState(false);
  const [joining, setJoining] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [videoEnabled, setVideoEnabled] = useState(false);
  const [isDeafened, setIsDeafened] = useState(false);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStreams, setRemoteStreams] = useState({}); // playerId -> MediaStream
  const [peerPresence, setPeerPresence] = useState({}); // playerId -> { playerId, playerName, audioEnabled, videoEnabled }
  const [speakingMap, setSpeakingMap] = useState({}); // playerId -> boolean
  const [rtcError, setRtcError] = useState('');

  const localStreamRef = useRef(null);
  const inCallRef = useRef(false);
  const audioEnabledRef = useRef(false);
  const videoEnabledRef = useRef(false);
  const pcsRef = useRef(new Map()); // remoteId -> RTCPeerConnection
  const pendingIceRef = useRef(new Map()); // remoteId -> RTCIceCandidateInit[]
  const makingOfferRef = useRef(new Map()); // remoteId -> boolean
  const remoteStreamsRef = useRef(new Map()); // remoteId -> MediaStream
  const audioCtxRef = useRef(null);
  const analysersRef = useRef(new Map()); // playerId -> { analyser, data, source }
  const sendCommandRef = useRef(sendCommand);
  sendCommandRef.current = sendCommand;

  useEffect(() => {
    inCallRef.current = inCall;
  }, [inCall]);

  useEffect(() => {
    audioEnabledRef.current = audioEnabled;
  }, [audioEnabled]);

  useEffect(() => {
    videoEnabledRef.current = videoEnabled;
  }, [videoEnabled]);

  const stopAnalyser = useCallback((id) => {
    const entry = analysersRef.current.get(id);
    if (entry) {
      try {
        entry.source.disconnect();
      } catch {}
      analysersRef.current.delete(id);
    }
  }, []);

  const attachAnalyser = useCallback(
    (id, stream) => {
      if (!stream || stream.getAudioTracks().length === 0) return;
      try {
        if (!audioCtxRef.current) {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (!AudioCtx) return;
          audioCtxRef.current = new AudioCtx();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        stopAnalyser(id);
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.5;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        analysersRef.current.set(id, { analyser, data, source });
      } catch {
        // Ignore browsers blocking AudioContext creation
      }
    },
    [stopAnalyser]
  );

  // Poll speaking levels every 140ms while in call
  useEffect(() => {
    if (!inCall) {
      setSpeakingMap({});
      return;
    }
    const timer = setInterval(() => {
      const next = {};
      analysersRef.current.forEach(({ analyser, data }, id) => {
        if (id === playerId && !audioEnabledRef.current) {
          next[id] = false;
          return;
        }
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / (data.length || 1);
        next[id] = avg > 16;
      });
      setSpeakingMap((prev) => {
        const prevKeys = Object.keys(prev);
        const nextKeys = Object.keys(next);
        if (prevKeys.length !== nextKeys.length) return next;
        for (const k of nextKeys) {
          if (Boolean(prev[k]) !== Boolean(next[k])) return next;
        }
        return prev;
      });
    }, 140);
    return () => clearInterval(timer);
  }, [inCall, playerId]);

  const closePeer = useCallback(
    (remoteId) => {
      const pc = pcsRef.current.get(remoteId);
      if (pc) {
        try {
          pc.onicecandidate = null;
          pc.ontrack = null;
          pc.onconnectionstatechange = null;
          pc.close();
        } catch {}
        pcsRef.current.delete(remoteId);
      }
      pendingIceRef.current.delete(remoteId);
      makingOfferRef.current.delete(remoteId);
      remoteStreamsRef.current.delete(remoteId);
      stopAnalyser(remoteId);
      setRemoteStreams((prev) => {
        if (!prev[remoteId]) return prev;
        const copy = { ...prev };
        delete copy[remoteId];
        return copy;
      });
    },
    [stopAnalyser]
  );

  const ensurePeerConnection = useCallback(
    (remoteId) => {
      let pc = pcsRef.current.get(remoteId);
      if (pc) return pc;

      pc = new RTCPeerConnection(RTC_CONFIG);
      pcsRef.current.set(remoteId, pc);

      // Attach any existing local tracks
      const ls = localStreamRef.current;
      if (ls) {
        for (const track of ls.getTracks()) {
          pc.addTrack(track, ls);
        }
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendCommandRef.current?.({
            type: 'rtc_signal',
            targetPlayerId: remoteId,
            signal: { type: 'ice-candidate', candidate: event.candidate.toJSON() },
          });
        }
      };

      pc.ontrack = (event) => {
        let stream = remoteStreamsRef.current.get(remoteId);
        if (!stream) {
          stream = new MediaStream();
          remoteStreamsRef.current.set(remoteId, stream);
        }
        if (event.streams?.[0]) {
          event.streams[0].getTracks().forEach((t) => {
            if (!stream.getTracks().some((existing) => existing.id === t.id)) {
              stream.addTrack(t);
            }
          });
        } else if (event.track && !stream.getTracks().some((existing) => existing.id === event.track.id)) {
          stream.addTrack(event.track);
        }

        // Create a fresh MediaStream wrapper reference so React updates <video>/<audio>
        const cloned = new MediaStream(stream.getTracks());
        remoteStreamsRef.current.set(remoteId, cloned);
        setRemoteStreams((prev) => ({ ...prev, [remoteId]: cloned }));
        if (cloned.getAudioTracks().length > 0) {
          attachAnalyser(remoteId, cloned);
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          closePeer(remoteId);
        }
      };

      return pc;
    },
    [attachAnalyser, closePeer]
  );

  const sendOfferTo = useCallback(
    async (remoteId) => {
      const pc = ensurePeerConnection(remoteId);
      try {
        makingOfferRef.current.set(remoteId, true);
        const offer = await pc.createOffer();
        if (pc.signalingState !== 'stable') return;
        await pc.setLocalDescription(offer);
        sendCommandRef.current?.({
          type: 'rtc_signal',
          targetPlayerId: remoteId,
          signal: { type: 'offer', sdp: pc.localDescription },
        });
      } catch (err) {
        console.error('[useClubWebRTC] Offer error:', err);
      } finally {
        makingOfferRef.current.set(remoteId, false);
      }
    },
    [ensurePeerConnection]
  );

  const flushPendingIce = useCallback(async (remoteId, pc) => {
    const queue = pendingIceRef.current.get(remoteId);
    if (!queue || !queue.length) return;
    pendingIceRef.current.delete(remoteId);
    for (const cand of queue) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {}
    }
  }, []);

  const handleRtcMessage = useCallback(
    async (msg) => {
      if (!msg || typeof msg !== 'object') return false;

      if (msg.type === 'rtc_presence') {
        const next = {};
        for (const p of msg.peers || []) {
          if (p?.playerId) next[p.playerId] = p;
        }
        setPeerPresence(next);
        return true;
      }

      if (msg.type === 'rtc_peers') {
        if (!inCallRef.current) return true;
        const peers = Array.isArray(msg.peers) ? msg.peers : [];
        for (const p of peers) {
          if (p?.playerId && p.playerId !== playerId) {
            await sendOfferTo(p.playerId);
          }
        }
        return true;
      }

      if (msg.type === 'rtc_peer_joined') {
        if (msg.peer?.playerId) {
          setPeerPresence((prev) => ({ ...prev, [msg.peer.playerId]: msg.peer }));
        }
        return true;
      }

      if (msg.type === 'rtc_peer_left') {
        const leftId = msg.playerId;
        if (leftId) {
          closePeer(leftId);
          setPeerPresence((prev) => {
            if (!prev[leftId]) return prev;
            const copy = { ...prev };
            delete copy[leftId];
            return copy;
          });
        }
        return true;
      }

      if (msg.type === 'rtc_media_state') {
        const pid = msg.playerId;
        if (pid) {
          setPeerPresence((prev) => {
            const cur = prev[pid] || { playerId: pid };
            return {
              ...prev,
              [pid]: {
                ...cur,
                audioEnabled: Boolean(msg.audioEnabled),
                videoEnabled: Boolean(msg.videoEnabled),
              },
            };
          });
        }
        return true;
      }

      if (msg.type === 'rtc_signal') {
        if (!inCallRef.current) return true;
        const fromId = msg.fromPlayerId;
        const signal = msg.signal;
        if (!fromId || !signal || fromId === playerId) return true;

        const pc = ensurePeerConnection(fromId);
        try {
          if (signal.type === 'offer' && signal.sdp) {
            const polite = String(playerId) > String(fromId);
            const offerCollision =
              makingOfferRef.current.get(fromId) || pc.signalingState !== 'stable';
            if (offerCollision && !polite) {
              return true;
            }
            if (offerCollision && polite) {
              await pc.setLocalDescription({ type: 'rollback' });
            }
            await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
            await flushPendingIce(fromId, pc);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            sendCommandRef.current?.({
              type: 'rtc_signal',
              targetPlayerId: fromId,
              signal: { type: 'answer', sdp: pc.localDescription },
            });
          } else if (signal.type === 'answer' && signal.sdp) {
            if (pc.signalingState !== 'stable') {
              await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
              await flushPendingIce(fromId, pc);
            }
          } else if (signal.type === 'ice-candidate' && signal.candidate) {
            if (pc.remoteDescription) {
              await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
            } else {
              const q = pendingIceRef.current.get(fromId) || [];
              q.push(signal.candidate);
              pendingIceRef.current.set(fromId, q);
            }
          }
        } catch (err) {
          console.error('[useClubWebRTC] Signal error:', err);
        }
        return true;
      }

      return false;
    },
    [playerId, sendOfferTo, closePeer, ensurePeerConnection, flushPendingIce]
  );

  const cleanupLocalMedia = useCallback(() => {
    pcsRef.current.forEach((_, id) => closePeer(id));
    pcsRef.current.clear();
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      localStreamRef.current = null;
    }
    stopAnalyser(playerId);
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setLocalStream(null);
    setRemoteStreams({});
    setSpeakingMap({});
    setInCall(false);
    inCallRef.current = false;
    setAudioEnabled(false);
    setVideoEnabled(false);
    audioEnabledRef.current = false;
    videoEnabledRef.current = false;
  }, [closePeer, playerId, stopAnalyser]);

  const leaveCall = useCallback(() => {
    if (inCallRef.current) {
      sendCommandRef.current?.({ type: 'rtc_leave' });
    }
    cleanupLocalMedia();
    setRtcError('');
  }, [cleanupLocalMedia]);

  const joinCall = useCallback(
    async ({ video = false } = {}) => {
      if (joining || inCallRef.current) return;
      if (!navigator.mediaDevices?.getUserMedia) {
        setRtcError('Voice & video requires HTTPS and a browser with camera/microphone support.');
        return;
      }
      setJoining(true);
      setRtcError('');
      try {
        let stream;
        let hasVideo = false;
        const acquireAudio = async () => {
          try {
            return await navigator.mediaDevices.getUserMedia({
              audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
            });
          } catch (firstErr) {
            if (firstErr?.name === 'OverconstrainedError' || firstErr?.name === 'NotReadableError') {
              return navigator.mediaDevices.getUserMedia({ audio: true });
            }
            throw firstErr;
          }
        };

        if (video) {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
              video: { width: { ideal: 320 }, height: { ideal: 240 }, facingMode: 'user' },
            });
            hasVideo = stream.getVideoTracks().length > 0;
          } catch {
            // Fall back to voice-only if camera isn't available or denied
            stream = await acquireAudio();
            setRtcError('Camera unavailable — joined with voice only.');
          }
        } else {
          stream = await acquireAudio();
        }

        localStreamRef.current = stream;
        setLocalStream(stream);
        setAudioEnabled(stream.getAudioTracks().length > 0);
        setVideoEnabled(hasVideo);
        audioEnabledRef.current = stream.getAudioTracks().length > 0;
        videoEnabledRef.current = hasVideo;
        setInCall(true);
        inCallRef.current = true;
        attachAnalyser(playerId, stream);

        sendCommandRef.current?.({
          type: 'rtc_join',
          audioEnabled: stream.getAudioTracks().length > 0,
          videoEnabled: hasVideo,
        });
      } catch (err) {
        const msg =
          err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError'
            ? 'Microphone/camera access was blocked by the browser or preview frame. Refresh after enabling permissions, or open the app in a standalone tab.'
            : err?.name === 'NotFoundError'
            ? 'No microphone or camera device was detected.'
            : err?.message || 'Could not access microphone or camera.';
        setRtcError(msg);
      } finally {
        setJoining(false);
      }
    },
    [attachAnalyser, joining, playerId]
  );

  const toggleAudio = useCallback(() => {
    const ls = localStreamRef.current;
    if (!ls) return;
    const tracks = ls.getAudioTracks();
    if (!tracks.length) return;
    const next = !audioEnabledRef.current;
    tracks.forEach((t) => {
      t.enabled = next;
    });
    setAudioEnabled(next);
    audioEnabledRef.current = next;
    sendCommandRef.current?.({
      type: 'rtc_media_state',
      audioEnabled: next,
      videoEnabled: videoEnabledRef.current,
    });
  }, []);

  const toggleVideo = useCallback(async () => {
    const ls = localStreamRef.current;
    if (!ls) return;
    const existingVid = ls.getVideoTracks();
    if (existingVid.length > 0) {
      const next = !videoEnabledRef.current;
      existingVid.forEach((t) => {
        t.enabled = next;
      });
      setVideoEnabled(next);
      videoEnabledRef.current = next;
      sendCommandRef.current?.({
        type: 'rtc_media_state',
        audioEnabled: audioEnabledRef.current,
        videoEnabled: next,
      });
      return;
    }

    // Started voice-only: request camera track now & renegotiate with all connected peers
    try {
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 320 }, height: { ideal: 240 }, facingMode: 'user' },
      });
      const vTrack = camStream.getVideoTracks()[0];
      if (!vTrack) return;
      ls.addTrack(vTrack);
      // Force fresh MediaStream reference so local preview mounts cleanly
      setLocalStream(new MediaStream(ls.getTracks()));
      setVideoEnabled(true);
      videoEnabledRef.current = true;
      setRtcError('');

      for (const [remoteId, pc] of pcsRef.current.entries()) {
        pc.addTrack(vTrack, ls);
        await sendOfferTo(remoteId);
      }

      sendCommandRef.current?.({
        type: 'rtc_media_state',
        audioEnabled: audioEnabledRef.current,
        videoEnabled: true,
      });
    } catch {
      setRtcError('Could not enable camera. Check browser camera permissions.');
    }
  }, [sendOfferTo]);

  const toggleDeafen = useCallback(() => {
    setIsDeafened((v) => !v);
  }, []);

  // Automatically leave call when switching rooms or unmounting
  useEffect(() => {
    return () => {
      cleanupLocalMedia();
    };
  }, [activeCode, cleanupLocalMedia]);

  return {
    inCall,
    joining,
    audioEnabled,
    videoEnabled,
    isDeafened,
    localStream,
    remoteStreams,
    peerPresence,
    speakingMap,
    rtcError,
    setRtcError,
    joinCall,
    leaveCall,
    toggleAudio,
    toggleVideo,
    toggleDeafen,
    handleRtcMessage,
  };
}
