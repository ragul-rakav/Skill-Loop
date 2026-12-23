import { useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, Mic, MicOff, Monitor, PhoneOff } from 'lucide-react';
import { initials } from '../types';

export interface RoomPeer {
  userId: string;
  name: string;
  avatarUrl?: string | null;
  role: 'teacher' | 'learner';
}

interface VideoCallPaneProps {
  myUserId: string;
  myName: string;
  myRole: 'teacher' | 'learner';
  peers: RoomPeer[]; // all OTHER peers currently in the WebSocket room (up to 10 students + teacher!)
  wsRef: React.MutableRefObject<WebSocket | null>;
  signalBusRef: React.MutableRefObject<((msg: Record<string, unknown>) => void) | null>;
  onLeave: () => void;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    ...(import.meta.env.VITE_TURN_URL
      ? [{
          urls: import.meta.env.VITE_TURN_URL as string,
          username: (import.meta.env.VITE_TURN_USERNAME as string) || undefined,
          credential: (import.meta.env.VITE_TURN_CREDENTIAL as string) || undefined,
        }]
      : []),
  ],
};

function RemoteVideoTile({
  peer,
  stream,
  connState,
}: {
  peer: RoomPeer;
  stream: MediaStream | undefined;
  connState: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (ref.current && stream) {
      ref.current.srcObject = stream;
    }
  }, [stream]);

  const hasVideo = Boolean(stream && stream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled));

  return (
    <div className="relative flex aspect-[16/10] items-center justify-center overflow-hidden rounded-xl bg-[#171614]">
      <video
        ref={ref}
        autoPlay
        playsInline
        className={`h-full w-full object-cover ${stream ? 'block' : 'hidden'}`}
      />
      {(!stream || !hasVideo) && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-[#171614]/90 text-white">
          {peer.avatarUrl ? (
            <img src={peer.avatarUrl} alt={peer.name} className="h-12 w-12 rounded-full object-cover" />
          ) : (
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/15 font-display text-[16px] font-bold">
              {initials(peer.name)}
            </div>
          )}
          <span className="text-[13px] font-semibold">{peer.name}</span>
          <span className="text-[11px] text-white/65">{connState}</span>
        </div>
      )}
      <div className="absolute bottom-2 left-2 rounded-md bg-black/70 px-2 py-0.5 text-[11px] font-medium text-white">
        {peer.name} · {peer.role === 'teacher' ? 'Teacher' : 'Student'}
      </div>
    </div>
  );
}

/**
 * Multi-peer WebRTC mesh video conferencing (supports 1 teacher + up to 10 students).
 * Fixes dropped ICE candidates & missing mid-call renegotiation via imperative signalBusRef.
 */
export function VideoCallPane({
  myUserId,
  myName,
  myRole,
  peers,
  wsRef,
  signalBusRef,
  onLeave,
}: VideoCallPaneProps) {
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenTrackRef = useRef<MediaStreamTrack | null>(null);
  const pcsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());

  const [camOn, setCamOn] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [mediaNotice, setMediaNotice] = useState('');
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [connStates, setConnStates] = useState<Record<string, string>>({});

  const sendSignal = (payload: Record<string, unknown>) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  };

  const attachLocalTracks = (pc: RTCPeerConnection) => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const senders = pc.getSenders();
    for (const track of stream.getTracks()) {
      const existing = senders.find((s) => s.track?.kind === track.kind);
      if (existing) {
        existing.replaceTrack(track).catch(() => {});
      } else {
        pc.addTrack(track, stream);
      }
    }
    if (screenTrackRef.current) {
      const vidSender = pc.getSenders().find((s) => s.track?.kind === 'video');
      if (vidSender) vidSender.replaceTrack(screenTrackRef.current).catch(() => {});
      else pc.addTrack(screenTrackRef.current, new MediaStream([screenTrackRef.current]));
    }
  };

  const flushPendingIce = async (peerId: string, pc: RTCPeerConnection) => {
    const queued = pendingIceRef.current.get(peerId) || [];
    pendingIceRef.current.delete(peerId);
    for (const cand of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {
        // ignore stale candidate
      }
    }
  };

  const createOfferTo = async (peerId: string, pc: RTCPeerConnection) => {
    try {
      const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
      await pc.setLocalDescription(offer);
      sendSignal({ type: 'webrtc:offer', toUserId: peerId, sdp: offer });
    } catch {
      // ignore if closed mid-flight
    }
  };

  const getOrCreatePC = (peerId: string): RTCPeerConnection => {
    const existing = pcsRef.current.get(peerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection(RTC_CONFIG);
    pcsRef.current.set(peerId, pc);
    setConnStates((prev) => ({ ...prev, [peerId]: 'Connecting...' }));

    attachLocalTracks(pc);

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        sendSignal({ type: 'webrtc:ice', toUserId: peerId, candidate: e.candidate });
      }
    };

    pc.ontrack = (e) => {
      const stream = e.streams[0] || new MediaStream([e.track]);
      setRemoteStreams((prev) => ({ ...prev, [peerId]: stream }));
    };

    pc.onconnectionstatechange = () => {
      const st = pc.connectionState;
      setConnStates((prev) => ({
        ...prev,
        [peerId]:
          st === 'connected'
            ? 'Connected'
            : st === 'connecting'
              ? 'Connecting...'
              : st === 'failed'
                ? 'Connection lost'
                : st,
      }));
    };

    // Renegotiate automatically when tracks are added mid-call!
    pc.onnegotiationneeded = () => {
      if (myUserId < peerId) {
        createOfferTo(peerId, pc);
      } else {
        sendSignal({ type: 'webrtc:ready', toUserId: peerId });
      }
    };

    return pc;
  };

  // Register imperative signal handler (NO dropped rapid ICE candidates!)
  useEffect(() => {
    signalBusRef.current = async (msg: Record<string, unknown>) => {
      const type = String(msg.type || '');
      const fromId = typeof msg.fromUserId === 'string' ? msg.fromUserId : '';
      if (!fromId || fromId === myUserId) return;

      if (type === 'peer:joined') {
        const pc = getOrCreatePC(fromId);
        if (myUserId < fromId) {
          await createOfferTo(fromId, pc);
        } else {
          sendSignal({ type: 'webrtc:ready', toUserId: fromId });
        }
      } else if (type === 'peer:left') {
        const pc = pcsRef.current.get(fromId);
        if (pc) {
          pc.close();
          pcsRef.current.delete(fromId);
        }
        setRemoteStreams((prev) => {
          const next = { ...prev };
          delete next[fromId];
          return next;
        });
      } else if (type === 'webrtc:ready') {
        const pc = getOrCreatePC(fromId);
        await createOfferTo(fromId, pc);
      } else if (type === 'webrtc:offer' && msg.sdp) {
        const pc = getOrCreatePC(fromId);
        // Handle offer glare safely (polite peer rolls back)
        if (pc.signalingState !== 'stable') {
          await pc.setLocalDescription({ type: 'rollback' } as RTCSessionDescriptionInit).catch(() => {});
        }
        await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp as RTCSessionDescriptionInit));
        await flushPendingIce(fromId, pc);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        sendSignal({ type: 'webrtc:answer', toUserId: fromId, sdp: answer });
      } else if (type === 'webrtc:answer' && msg.sdp) {
        const pc = pcsRef.current.get(fromId);
        if (pc && pc.signalingState === 'have-local-offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp as RTCSessionDescriptionInit));
          await flushPendingIce(fromId, pc);
        }
      } else if (type === 'webrtc:ice' && msg.candidate) {
        const pc = pcsRef.current.get(fromId);
        if (pc && pc.remoteDescription) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(msg.candidate as RTCIceCandidateInit));
          } catch {
            // ignore
          }
        } else {
          const q = pendingIceRef.current.get(fromId) || [];
          q.push(msg.candidate as RTCIceCandidateInit);
          pendingIceRef.current.set(fromId, q);
        }
      }
    };

    return () => {
      signalBusRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myUserId]);

  // Ensure connections exist for every peer already present on mount
  useEffect(() => {
    for (const p of peers) {
      if (!pcsRef.current.has(p.userId)) {
        const pc = getOrCreatePC(p.userId);
        if (myUserId < p.userId) {
          createOfferTo(p.userId, pc);
        } else {
          sendSignal({ type: 'webrtc:ready', toUserId: p.userId });
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [peers.map((p) => p.userId).join(',')]);

  const renegotiateAll = () => {
    for (const [peerId, pc] of pcsRef.current.entries()) {
      attachLocalTracks(pc);
      if (myUserId < peerId) {
        createOfferTo(peerId, pc);
      } else {
        sendSignal({ type: 'webrtc:ready', toUserId: peerId });
      }
    }
  };

  const ensureMedia = async (wantVideo: boolean, wantAudio: boolean) => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setMediaNotice('Camera/mic requires HTTPS or localhost.');
      return null;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: wantVideo, audio: wantAudio });
      if (!localStreamRef.current) {
        localStreamRef.current = stream;
      } else {
        for (const t of stream.getTracks()) {
          localStreamRef.current.getTracks().filter((old) => old.kind === t.kind).forEach((old) => {
            old.stop();
            localStreamRef.current!.removeTrack(old);
          });
          localStreamRef.current.addTrack(t);
        }
      }
      if (localVideoRef.current) localVideoRef.current.srcObject = localStreamRef.current;
      setCamOn(localStreamRef.current.getVideoTracks().some((t) => t.enabled));
      setMicOn(localStreamRef.current.getAudioTracks().some((t) => t.enabled));
      setMediaNotice('');
      renegotiateAll();
      return localStreamRef.current;
    } catch {
      setMediaNotice('Camera or mic permission was declined/unavailable. Whiteboard stays live.');
      return null;
    }
  };

  const toggleCam = async () => {
    const vTracks = localStreamRef.current?.getVideoTracks() || [];
    if (vTracks.length === 0) {
      await ensureMedia(true, micOn);
      return;
    }
    const next = !camOn;
    vTracks.forEach((t) => (t.enabled = next));
    setCamOn(next);
  };

  const toggleMic = async () => {
    const aTracks = localStreamRef.current?.getAudioTracks() || [];
    if (aTracks.length === 0) {
      await ensureMedia(camOn, true);
      return;
    }
    const next = !micOn;
    aTracks.forEach((t) => (t.enabled = next));
    setMicOn(next);
  };

  const toggleShare = async () => {
    if (sharing) {
      screenTrackRef.current?.stop();
      screenTrackRef.current = null;
      setSharing(false);
      if (localVideoRef.current && localStreamRef.current) localVideoRef.current.srcObject = localStreamRef.current;
      renegotiateAll();
      return;
    }
    try {
      const ds = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const track = ds.getVideoTracks()[0];
      if (!track) return;
      screenTrackRef.current = track;
      setSharing(true);
      if (localVideoRef.current) localVideoRef.current.srcObject = ds;
      renegotiateAll();
      track.onended = () => {
        screenTrackRef.current = null;
        setSharing(false);
        if (localVideoRef.current && localStreamRef.current) localVideoRef.current.srcObject = localStreamRef.current;
        renegotiateAll();
      };
    } catch {
      setMediaNotice('Screen share cancelled.');
    }
  };

  useEffect(() => {
    return () => {
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenTrackRef.current?.stop();
      for (const pc of pcsRef.current.values()) pc.close();
      pcsRef.current.clear();
    };
  }, []);

  const totalTiles = peers.length + 1;
  const gridCols =
    totalTiles === 1
      ? 'grid-cols-1 max-w-[540px]'
      : totalTiles === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : totalTiles <= 4
          ? 'grid-cols-2'
          : 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4';

  return (
    <div className="edu-card p-3">
      <div className={`grid gap-2.5 ${gridCols}`}>
        {/* Local User Tile */}
        <div className="relative flex aspect-[16/10] items-center justify-center overflow-hidden rounded-xl bg-[#272421]">
          <video
            ref={localVideoRef}
            autoPlay
            muted
            playsInline
            className={`h-full w-full object-cover ${camOn || sharing ? 'block' : 'hidden'}`}
          />
          {!camOn && !sharing && (
            <div className="flex flex-col items-center gap-1.5 text-white">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/15 font-display text-[16px] font-bold">
                {initials(myName)}
              </div>
              <span className="text-[12px] text-white/75">Camera off</span>
            </div>
          )}
          <div className="absolute bottom-2 left-2 rounded-md bg-black/70 px-2 py-0.5 text-[11px] font-medium text-white">
            You ({myRole === 'teacher' ? 'Teacher' : 'Student'}){sharing ? ' · Sharing' : ''}
          </div>
        </div>

        {/* All Remote Peer Tiles (up to 10 students + teacher!) */}
        {peers.map((p) => (
          <RemoteVideoTile
            key={p.userId}
            peer={p}
            stream={remoteStreams[p.userId]}
            connState={connStates[p.userId] || 'Joining...'}
          />
        ))}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={toggleMic} className="edu-btn-secondary min-h-[36px] px-3 text-[13px]">
            {micOn ? <Mic size={14} /> : <MicOff size={14} className="text-[var(--brand)]" />}
            {micOn ? 'Mic on' : 'Unmute'}
          </button>
          <button type="button" onClick={toggleCam} className="edu-btn-secondary min-h-[36px] px-3 text-[13px]">
            {camOn ? <Camera size={14} /> : <CameraOff size={14} className="text-[var(--brand)]" />}
            {camOn ? 'Camera on' : 'Start camera'}
          </button>
          <button type="button" onClick={toggleShare} className="edu-btn-secondary min-h-[36px] px-3 text-[13px]">
            <Monitor size={14} />
            {sharing ? 'Stop share' : 'Share screen'}
          </button>
        </div>

        <div className="flex items-center gap-3">
          <span className="font-mono-num text-[12px] text-[var(--muted)]">
            {totalTiles}/11 in call
          </span>
          <button type="button" onClick={onLeave} className="edu-btn-secondary min-h-[36px] border-[var(--danger)]/40 px-3 text-[13px] text-[var(--danger)] hover:bg-[var(--danger-soft)]">
            <PhoneOff size={14} /> Leave
          </button>
        </div>
      </div>

      {mediaNotice && <p className="mt-2 px-1 text-[12px] text-[var(--muted)]">{mediaNotice}</p>}
    </div>
  );
}
