import { useApp } from "../context/AppContext";
import { useSocket } from "../context/SocketContext";
import { useEffect, useRef, useState } from "../router";

export default function VoiceChannel({ channel, canConnect = false, onOpenChannels, onOpenMembers }) {
  const { user, setProfileUserId } = useApp();
  const socket = useSocket();
  const [joined, setJoined] = useState(false);
  const [joining, setJoining] = useState(false);
  const [muted, setMuted] = useState(false);
  const [participants, setParticipants] = useState([]);
  const [remoteStreams, setRemoteStreams] = useState([]);
  const [error, setError] = useState("");
  const peerConnections = useRef(new Map());
  const pendingCandidates = useRef(new Map());
  const pendingSignals = useRef([]);
  const handleSignal = useRef(null);
  const createPeerRef = useRef(null);
  const localStream = useRef(null);
  const iceServers = useRef([]);
  const joinedRef = useRef(false);
  const joiningRef = useRef(false);
  const joinAttempt = useRef(0);

  function stopVoice(notifyServer = true, updateUI = true) {
    if (notifyServer) socket.emit("leave_voice");
    joinedRef.current = false;
    joiningRef.current = false;
    for (const connection of peerConnections.current.values()) connection.close();
    peerConnections.current.clear();
    pendingCandidates.current.clear();
    pendingSignals.current = [];
    localStream.current?.getTracks().forEach((track) => track.stop());
    localStream.current = null;
    if (updateUI) {
      setJoining(false);
      setJoined(false);
      setMuted(false);
      setParticipants([]);
      setRemoteStreams([]);
    }
  }

  useEffect(() => {
    function sendSignal(toUserId, signal) {
      socket.emit("voice_signal", { toUserId, signal });
    }

    function createPeerConnection(peer, offer) {
      const existing = peerConnections.current.get(peer.id);
      if (existing) return existing;

      const connection = new RTCPeerConnection({ iceServers: iceServers.current });
      peerConnections.current.set(peer.id, connection);
      for (const track of localStream.current?.getAudioTracks() || []) {
        connection.addTrack(track, localStream.current);
      }
      connection.onicecandidate = ({ candidate }) => {
        if (candidate) sendSignal(peer.id, { candidate: candidate.toJSON() });
      };
      connection.ontrack = (event) => {
        const stream = event.streams[0];
        if (stream) {
          setRemoteStreams((previous) => [
            ...previous.filter((item) => item.userId !== peer.id),
            { userId: peer.id, stream },
          ]);
        }
      };
      connection.onconnectionstatechange = () => {
        if (connection.connectionState === "failed") {
          setError("Could not connect to a voice participant. A TURN server may be needed for this network.");
        }
      };
      if (offer) {
        connection.createOffer()
          .then((description) => connection.setLocalDescription(description))
          .then(() => sendSignal(peer.id, { description: connection.localDescription.toJSON() }))
          .catch((connectionError) => setError(connectionError.message));
      }
      return connection;
    }

    async function applyPendingCandidates(userId, connection) {
      const candidates = pendingCandidates.current.get(userId) || [];
      pendingCandidates.current.delete(userId);
      for (const candidate of candidates) {
        await connection.addIceCandidate(new RTCIceCandidate(candidate));
      }
    }

    async function receiveSignal({ fromUserId, fromDisplayName, signal }) {
      if (!joinedRef.current) {
        pendingSignals.current.push({ fromUserId, fromDisplayName, signal });
        return;
      }
      try {
        const peer = {
          id: fromUserId,
          displayName: fromDisplayName,
          username: fromDisplayName,
        };
        const connection = createPeerConnection(peer, false);
        if (signal.description) {
          await connection.setRemoteDescription(new RTCSessionDescription(signal.description));
          await applyPendingCandidates(fromUserId, connection);
          if (signal.description.type === "offer") {
            const answer = await connection.createAnswer();
            await connection.setLocalDescription(answer);
            sendSignal(fromUserId, { description: connection.localDescription.toJSON() });
          }
        } else if (signal.candidate) {
          if (connection.remoteDescription) {
            await connection.addIceCandidate(new RTCIceCandidate(signal.candidate));
          } else {
            const queued = pendingCandidates.current.get(fromUserId) || [];
            queued.push(signal.candidate);
            pendingCandidates.current.set(fromUserId, queued);
          }
        }
      } catch (connectionError) {
        setError(connectionError.message);
      }
    }

    function peerJoined(peer) {
      setParticipants((previous) => (
        previous.some((participant) => participant.id === peer.id)
          ? previous
          : [...previous, peer]
      ));
      if (joinedRef.current && localStream.current) {
        createPeerConnection(peer, true);
      }
    }

    function peerLeft({ userId }) {
      const connection = peerConnections.current.get(userId);
      connection?.close();
      peerConnections.current.delete(userId);
      pendingCandidates.current.delete(userId);
      setParticipants((previous) => previous.filter((participant) => participant.id !== userId));
      setRemoteStreams((previous) => previous.filter((item) => item.userId !== userId));
    }

    function handleVoiceError(payload) {
      joinAttempt.current += 1;
      stopVoice();
      setError(payload?.error || "Voice connection failed");
    }

    function handleSocketDisconnect() {
      joinAttempt.current += 1;
      if (!joinedRef.current && !joiningRef.current) return;
      stopVoice(false);
      setError("Voice connection lost. Reconnect to continue.");
    }

    socket.on("voice_signal", receiveSignal);
    socket.on("voice_user_joined", peerJoined);
    socket.on("voice_user_left", peerLeft);
    socket.on("voice_error", handleVoiceError);
    socket.on("disconnect", handleSocketDisconnect);
    handleSignal.current = receiveSignal;
    createPeerRef.current = createPeerConnection;
    return () => {
      joinAttempt.current += 1;
      socket.off("voice_signal", receiveSignal);
      socket.off("voice_user_joined", peerJoined);
      socket.off("voice_user_left", peerLeft);
      socket.off("voice_error", handleVoiceError);
      socket.off("disconnect", handleSocketDisconnect);
      stopVoice(true, false);
      handleSignal.current = null;
      createPeerRef.current = null;
    };
  }, [socket, channel.id]);

  async function joinVoice() {
    const attempt = ++joinAttempt.current;
    joiningRef.current = true;
    setJoining(true);
    setError("");
    try {
      if (!socket.connected) throw new Error("Connecting to BeeCord… try again in a moment.");
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Microphone access requires a secure connection (HTTPS or localhost).");
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (attempt !== joinAttempt.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      localStream.current = stream;
      const response = await socket.timeout(10000).emitWithAck("join_voice", channel.id);
      if (attempt !== joinAttempt.current) return;
      if (response?.error) throw new Error(response.error);
      iceServers.current = response.iceServers || [];
      joinedRef.current = true;
      setParticipants([
        { id: user.id, username: user.username, displayName: user.displayName, avatarUrl: user.avatarUrl },
        ...response.participants,
      ]);
      setJoined(true);
      for (const signal of pendingSignals.current.splice(0)) {
        await handleSignal.current?.(signal);
      }
      for (const peer of response.participants) {
        createPeerRef.current?.(peer, false);
      }
    } catch (joinError) {
      if (attempt !== joinAttempt.current) return;
      stopVoice();
      setError(joinError.message);
    } finally {
      if (attempt === joinAttempt.current) {
        joiningRef.current = false;
        setJoining(false);
      }
    }
  }

  function leaveVoice() {
    stopVoice();
  }

  function toggleMute() {
    const nextMuted = !muted;
    for (const track of localStream.current?.getAudioTracks() || []) {
      track.enabled = !nextMuted;
    }
    setMuted(nextMuted);
  }

  return (
    <main className="flex min-h-0 min-w-0 flex-1 flex-col bg-[#202329]">
      <header className="flex h-16 shrink-0 items-center gap-3 border-b border-slate-800/80 bg-[#191c23] px-4 sm:px-6">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-400/10 text-xl text-emerald-300">◖</div>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-semibold text-white">{channel.name}</h1>
          <p className="truncate text-xs text-slate-400">{channel.topic || "Voice channel"}</p>
        </div>
        <span className="rounded-full bg-slate-800 px-3 py-1 text-xs text-slate-400">
          {joined ? "Connected" : "Voice"}
        </span>
        <div className="ml-auto flex gap-2">
          <button type="button" className="rounded-lg px-2 py-1 text-xs text-slate-300 hover:bg-slate-800 md:hidden" onClick={onOpenChannels}>Channels</button>
          <button type="button" className="rounded-lg px-2 py-1 text-xs text-slate-300 hover:bg-slate-800 xl:hidden" onClick={onOpenMembers}>Members</button>
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 overflow-y-auto p-5 sm:p-8">
        <div className="text-center">
          <h2 className="text-xl font-semibold text-white">Voice room</h2>
          <p className="mt-1 text-sm text-slate-400">
            {joined ? "You’re connected to this channel." : "Join the channel to talk with your server."}
          </p>
        </div>
        {error && <p role="alert" className="max-w-lg rounded-xl border border-red-500/20 bg-red-950/50 px-4 py-3 text-center text-sm text-red-200">{error}</p>}
        <div className="grid w-full max-w-3xl grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {participants.map((participant) => (
            <button
              key={participant.id}
              type="button"
              onClick={() => setProfileUserId(participant.id)}
              className="flex flex-col items-center gap-2 rounded-2xl border border-slate-700/70 bg-[#191c23] p-5 text-center transition-colors hover:border-amber-400/50 hover:bg-slate-800"
            >
              <span className="relative flex h-14 w-14 items-center justify-center overflow-hidden rounded-full bg-amber-500 text-lg font-bold text-slate-950">
                {participant.avatarUrl && <img src={participant.avatarUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />}
                {participant.displayName?.charAt(0).toUpperCase() || participant.username?.charAt(0).toUpperCase() || "B"}
              </span>
              <span className="max-w-full truncate text-sm text-slate-200">
                {participant.id === user.id ? "You" : participant.displayName || participant.username}
              </span>
              {participant.id === user.id && joined && (
                <span className="text-[10px] font-medium uppercase tracking-wide text-emerald-300">{muted ? "Muted" : "Mic on"}</span>
              )}
            </button>
          ))}
          {!participants.length && (
            <p className="col-span-full py-8 text-center text-sm text-slate-500">No one is connected yet.</p>
          )}
        </div>
        <div className="flex items-center gap-3">
          {!canConnect ? (
            <p className="text-sm text-slate-500">You do not have permission to join this voice channel.</p>
          ) : !joined ? (
            <button type="button" className="btn-primary min-w-32" disabled={joining} onClick={joinVoice}>
              {joining ? "Connecting…" : "Join voice"}
            </button>
          ) : (
            <>
              <button type="button" className={muted ? "btn-danger" : "btn-ghost"} onClick={toggleMute}>
                {muted ? "Unmute microphone" : "Mute microphone"}
              </button>
              <button type="button" className="btn-danger" onClick={leaveVoice}>Disconnect</button>
            </>
          )}
        </div>
        {remoteStreams.map(({ userId, stream }) => (
          <audio
            key={userId}
            autoPlay
            ref={(element) => {
              if (element && element.srcObject !== stream) element.srcObject = stream;
            }}
          />
        ))}
      </div>
    </main>
  );
}
