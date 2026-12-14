import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Check,
  FileText,
  Globe,
  Hash,
  Image as ImageIcon,
  Languages,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Paperclip,
  Phone,
  PhoneCall,
  PhoneOff,
  Plus,
  Search,
  Send,
  Settings2,
  ShieldAlert,
  Sparkles,
  Square,
  Users,
  Video,
  VideoOff,
  Volume2,
  X,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  NEXUS_MAX_MEDIA_BYTES,
  NEXUS_SUPPORTED_LANGUAGES,
  buildDirectChannelId,
  getLanguageLabel,
  mergeNexusMessages,
  type NexusMediaType,
} from '../../utils/nexusRules';

type NexusModuleTab =
  | 'connect'
  | 'chat'
  | 'translate'
  | 'calls'
  | 'rooms'
  | 'collaborate'
  | 'communities'
  | 'intelligence';

interface NexusMember {
  uid: string;
  fullName: string;
  username: string;
  role: string;
  country: string;
  preferredLanguage: string;
  spokenLanguages: string[];
  interests: string[];
  bio: string;
  avatarUrl: string | null;
  allowDirectMessages: boolean;
  allowCalls: boolean;
  allowGlobalConnect: boolean;
  isOnline: boolean;
}

interface NexusRoom {
  id: number;
  name: string;
  topic: string;
  country: string;
  language: string;
  roomType: 'global_room' | 'meet_collab' | 'community';
  description: string;
  agenda: string;
  creatorUid: string;
  creatorName: string;
  createdAt: string;
  activeCount: number;
}

interface NexusMessage {
  id: number;
  channelType: 'direct' | 'room';
  channelId: string;
  senderUid: string;
  senderName: string;
  content: string;
  mediaType: NexusMediaType;
  mediaName: string;
  mediaDataUrl: string | null;
  sourceLanguage: string;
  createdAt: string;
}

interface NexusMeetingNote {
  id: number;
  roomId: number | null;
  authorUid: string;
  authorName: string;
  title: string;
  summary: string;
  decisions: string[];
  actionItems: string[];
  createdAt: string;
}

interface NexusCommPrefs {
  userUid: string;
  preferredLanguage: string;
  country: string;
  spokenLanguages: string[];
  allowCalls: boolean;
  allowGlobalConnect: boolean;
}

interface IncomingCallOffer {
  fromUid: string;
  fromName: string;
  callMode: 'audio' | 'video';
  sdp?: RTCSessionDescriptionInit | null;
}

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export const NexusWorkspace: React.FC = () => {
  const { data, apiFetch, getAuthHeaders } = useWorkspace();
  const isAuthenticated = Boolean(data?.isAuthenticated);
  const myUid = data?.profile?.uid ?? '';
  const myName = data?.profile?.fullName ?? 'OlymGate Member';

  const [activeTab, setActiveTab] = useState<NexusModuleTab>('connect');
  const [loading, setLoading] = useState(true);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Core server-synced state
  const [members, setMembers] = useState<NexusMember[]>([]);
  const [rooms, setRooms] = useState<NexusRoom[]>([]);
  const [meetingNotes, setMeetingNotes] = useState<NexusMeetingNote[]>([]);
  const [blockedUids, setBlockedUids] = useState<string[]>([]);
  const [onlineUids, setOnlineUids] = useState<string[]>([]);
  const [roomCounts, setRoomCounts] = useState<Record<string, number>>({});
  const [wsConnected, setWsConnected] = useState(false);

  // Communication privacy & language preferences
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [prefs, setPrefs] = useState<NexusCommPrefs>({
    userUid: '',
    preferredLanguage: 'en',
    country: 'Global',
    spokenLanguages: ['en'],
    allowCalls: true,
    allowGlobalConnect: true,
  });
  const [savingPrefs, setSavingPrefs] = useState(false);

  // Global Connect filters
  const [memberSearch, setMemberSearch] = useState('');
  const [countryFilter, setCountryFilter] = useState('All');
  const [languageFilter, setLanguageFilter] = useState('all');
  const [onlineOnly, setOnlineOnly] = useState(false);

  // Universal Chat state
  const [activeChannelType, setActiveChannelType] = useState<'room' | 'direct'>('room');
  const [activeChannelId, setActiveChannelId] = useState<string>('');
  const [activeChannelLabel, setActiveChannelLabel] = useState<string>('');
  const [activePeerUid, setActivePeerUid] = useState<string>('');
  const [chatMessages, setChatMessages] = useState<NexusMessage[]>([]);
  const [loadingChat, setLoadingChat] = useState(false);
  const [composerText, setComposerText] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [pendingAttachment, setPendingAttachment] = useState<{
    mediaType: NexusMediaType;
    mediaName: string;
    mediaDataUrl: string;
  } | null>(null);

  // Voice Note MediaRecorder (requests mic ONLY when user clicks Record)
  const [recordingVoice, setRecordingVoice] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);

  // Per-message translations cache
  const [translationsByMsgId, setTranslationsByMsgId] = useState<
    Record<number, { text: string; targetLabel: string; source: string }>
  >({});
  const [translatingMsgId, setTranslatingMsgId] = useState<number | null>(null);
  const [chatTargetLang, setChatTargetLang] = useState('en');

  // Dedicated Live Translate Studio
  const [translateInput, setTranslateInput] = useState('');
  const [translateSourceLang, setTranslateSourceLang] = useState('auto');
  const [translateTargetLang, setTranslateTargetLang] = useState('es');
  const [translateResult, setTranslateResult] = useState<{
    translatedText: string;
    detectedSourceLanguage: string;
    targetLanguageLabel: string;
    provider: string;
  } | null>(null);
  const [translatingStandalone, setTranslatingStandalone] = useState(false);

  // Create Room / Session / Community Form
  const [createModalType, setCreateModalType] = useState<
    null | 'global_room' | 'meet_collab' | 'community'
  >(null);
  const [roomNameDraft, setRoomNameDraft] = useState('');
  const [roomTopicDraft, setRoomTopicDraft] = useState('');
  const [roomCountryDraft, setRoomCountryDraft] = useState('Global');
  const [roomLangDraft, setRoomLangDraft] = useState('en');
  const [roomDescDraft, setRoomDescDraft] = useState('');
  const [roomAgendaDraft, setRoomAgendaDraft] = useState('');
  const [creatingRoom, setCreatingRoom] = useState(false);

  // Meeting Intelligence state
  const [intelRoomId, setIntelRoomId] = useState<string>('');
  const [intelTitle, setIntelTitle] = useState('');
  const [intelTranscript, setIntelTranscript] = useState('');
  const [generatingIntel, setGeneratingIntel] = useState(false);

  // Real WebRTC Voice & Video Call state (requests camera/mic ONLY when call begins/accepted)
  const wsRef = useRef<WebSocket | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const [callState, setCallState] = useState<
    'idle' | 'calling' | 'ringing' | 'connected'
  >('idle');
  const [callMode, setCallMode] = useState<'audio' | 'video'>('video');
  const [callPeer, setCallPeer] = useState<{ uid: string; name: string } | null>(null);
  const [incomingCall, setIncomingCall] = useState<IncomingCallOffer | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [iceStatus, setIceStatus] = useState<string>('Ready');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeChannelIdRef = useRef<string>('');
  activeChannelIdRef.current = activeChannelId;

  const notify = (msg: string) => {
    setErrorBanner(null);
    setStatusBanner(msg);
    window.setTimeout(() => setStatusBanner((prev) => (prev === msg ? null : prev)), 4000);
  };

  const fail = (msg: string) => {
    setStatusBanner(null);
    setErrorBanner(msg);
  };

  const loadOverview = useCallback(async () => {
    try {
      const res = await apiFetch<{
        onlineUids: string[];
        roomCounts: Record<string, number>;
        members: NexusMember[];
        rooms: NexusRoom[];
        meetingNotes: NexusMeetingNote[];
        blockedUids: string[];
        prefs: NexusCommPrefs;
      }>('/api/nexus/overview');
      setOnlineUids(res.onlineUids ?? []);
      setRoomCounts(res.roomCounts ?? {});
      setMembers(res.members ?? []);
      setRooms(res.rooms ?? []);
      setMeetingNotes(res.meetingNotes ?? []);
      setBlockedUids(res.blockedUids ?? []);
      if (res.prefs) {
        setPrefs(res.prefs);
        setChatTargetLang(res.prefs.preferredLanguage || 'en');
      }
    } catch (err) {
      fail(err instanceof Error ? err.message : 'Unable to load NEXUS overview.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  // Cleanup active WebRTC call cleanly
  const cleanupCall = useCallback((notifyRemote = false) => {
    if (notifyRemote && callPeer && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ type: 'webrtc:hangup', targetUid: callPeer.uid, reason: 'ended' })
      );
    }
    if (pcRef.current) {
      try {
        pcRef.current.close();
      } catch {
        // ignore
      }
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    setCallState('idle');
    setCallPeer(null);
    setIncomingCall(null);
    setMicMuted(false);
    setCamOff(false);
    setIceStatus('Ready');
  }, [callPeer]);

  const sendWs = useCallback((payload: Record<string, unknown>) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  // Connect to real NEXUS WebSocket hub (/ws/nexus) for real presence, live chat & WebRTC signaling
  useEffect(() => {
    let closed = false;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws/nexus`);
    wsRef.current = ws;

    ws.onopen = async () => {
      if (closed) return;
      setWsConnected(true);
      if (isAuthenticated) {
        const headers = await getAuthHeaders();
        const bearer = headers.Authorization?.replace(/^Bearer\s+/i, '') || '';
        if (bearer) {
          ws.send(JSON.stringify({ type: 'auth', token: bearer, displayName: myName }));
        }
      }
      if (activeChannelIdRef.current) {
        ws.send(JSON.stringify({ type: 'room:join', channelId: activeChannelIdRef.current }));
      }
    };

    ws.onclose = () => {
      if (!closed) setWsConnected(false);
    };

    ws.onmessage = async (event) => {
      let dataMsg: Record<string, unknown>;
      try {
        dataMsg = JSON.parse(String(event.data)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(dataMsg.type ?? '');
      if (type === 'presence:update' || type === 'auth:ok') {
        if (Array.isArray(dataMsg.onlineUids)) {
          setOnlineUids(dataMsg.onlineUids as string[]);
        }
        if (dataMsg.roomCounts && typeof dataMsg.roomCounts === 'object') {
          setRoomCounts(dataMsg.roomCounts as Record<string, number>);
        }
      } else if (type === 'message:new' && dataMsg.message) {
        const incoming = dataMsg.message as NexusMessage;
        if (incoming.channelId === activeChannelIdRef.current) {
          setChatMessages((prev) => mergeNexusMessages(prev, [incoming]));
        }
      } else if (type === 'webrtc:offer') {
        setIncomingCall({
          fromUid: String(dataMsg.fromUid ?? ''),
          fromName: String(dataMsg.fromName ?? 'OlymGate Member'),
          callMode: dataMsg.callMode === 'audio' ? 'audio' : 'video',
          sdp: dataMsg.sdp as RTCSessionDescriptionInit,
        });
        setCallState('ringing');
        setActiveTab('calls');
      } else if (type === 'webrtc:answer' && pcRef.current && dataMsg.sdp) {
        try {
          await pcRef.current.setRemoteDescription(
            new RTCSessionDescription(dataMsg.sdp as RTCSessionDescriptionInit)
          );
          setCallState('connected');
          setIceStatus('Connected');
        } catch {
          fail('Unable to finalize WebRTC answer.');
        }
      } else if (type === 'webrtc:ice' && pcRef.current && dataMsg.candidate) {
        try {
          await pcRef.current.addIceCandidate(
            new RTCIceCandidate(dataMsg.candidate as RTCIceCandidateInit)
          );
        } catch {
          // ignore late candidates
        }
      } else if (type === 'webrtc:hangup') {
        cleanupCall(false);
        notify('Call ended by remote participant.');
      } else if (type === 'webrtc:unavailable' || type === 'webrtc:blocked') {
        cleanupCall(false);
        fail(String(dataMsg.error || 'Peer is unavailable for calling right now.'));
      }
    };

    return () => {
      closed = true;
      try {
        ws.close();
      } catch {
        // ignore
      }
    };
  }, [isAuthenticated, getAuthHeaders, myName, cleanupCall]);

  // Fetch messages when active channel changes
  const openChannel = useCallback(
    async (
      channelType: 'room' | 'direct',
      channelId: string,
      label: string,
      peerUid = ''
    ) => {
      if (activeChannelIdRef.current && activeChannelIdRef.current !== channelId) {
        sendWs({ type: 'room:leave', channelId: activeChannelIdRef.current });
      }
      setActiveChannelType(channelType);
      setActiveChannelId(channelId);
      setActiveChannelLabel(label);
      setActivePeerUid(peerUid);
      setActiveTab('chat');
      setLoadingChat(true);
      sendWs({ type: 'room:join', channelId });
      try {
        const res = await apiFetch<{ messages: NexusMessage[] }>(
          `/api/nexus/messages?channelType=${encodeURIComponent(channelType)}&channelId=${encodeURIComponent(channelId)}`
        );
        setChatMessages(res.messages ?? []);
      } catch (err) {
        fail(err instanceof Error ? err.message : 'Unable to load conversation.');
        setChatMessages([]);
      } finally {
        setLoadingChat(false);
      }
    },
    [apiFetch, sendWs]
  );

  const openDirectChatWithMember = (member: NexusMember) => {
    if (!isAuthenticated) {
      fail('Sign in with your OlymGate account to start direct messaging.');
      return;
    }
    const chId = buildDirectChannelId(myUid, member.uid);
    void openChannel('direct', chId, member.fullName, member.uid);
  };

  // Start outgoing WebRTC Audio/Video call (requests camera/mic ONLY when user clicks Call)
  const startWebRtcCall = async (target: NexusMember, mode: 'audio' | 'video') => {
    if (!isAuthenticated) {
      fail('Sign in to start Voice & Video calls.');
      return;
    }
    if (!target.allowCalls) {
      fail(`${target.fullName} has disabled incoming calls in privacy settings.`);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      fail('This browser does not support WebRTC microphone/camera capture.');
      return;
    }

    cleanupCall(false);
    setActiveTab('calls');
    setCallMode(mode);
    setCallPeer({ uid: target.uid, name: target.fullName });
    setCallState('calling');
    setIceStatus('Requesting media permissions...');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: mode === 'video',
      });
      localStreamRef.current = stream;
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }

      const pc = new RTCPeerConnection(ICE_SERVERS);
      pcRef.current = pc;

      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      pc.ontrack = (e) => {
        if (remoteVideoRef.current && e.streams[0]) {
          remoteVideoRef.current.srcObject = e.streams[0];
        }
      };
      pc.onicecandidate = (e) => {
        if (e.candidate) {
          sendWs({
            type: 'webrtc:ice',
            targetUid: target.uid,
            candidate: e.candidate.toJSON(),
          });
        }
      };
      pc.oniceconnectionstatechange = () => {
        setIceStatus(`ICE: ${pc.iceConnectionState}`);
        if (pc.iceConnectionState === 'connected') setCallState('connected');
        if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'disconnected') {
          setIceStatus('Connection interrupted (strict NAT may require TURN relay)');
        }
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      setIceStatus('Calling peer over NEXUS signaling...');
      sendWs({
        type: 'webrtc:offer',
        targetUid: target.uid,
        callMode: mode,
        sdp: offer,
      });
    } catch (err) {
      cleanupCall(false);
      fail(
        err instanceof Error
          ? `Call permission or setup failed: ${err.message}`
          : 'Camera/microphone permission was denied.'
      );
    }
  };

  // Accept incoming WebRTC call (requests camera/mic ONLY on user click)
  const acceptIncomingCall = async () => {
    if (!incomingCall || !incomingCall.sdp) return;
    const offer = incomingCall;
    const remoteSdp = incomingCall.sdp;
    setIncomingCall(null);
    setCallPeer({ uid: offer.fromUid, name: offer.fromName });
    setCallMode(offer.callMode);
    setIceStatus('Requesting media permissions...');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: offer.callMode === 'video',
      });
      localStreamRef.current = stream;
      if (localVideoRef.current) localVideoRef.current.srcObject = stream;

      const pc = new RTCPeerConnection(ICE_SERVERS);
      pcRef.current = pc;
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      pc.ontrack = (e) => {
        if (remoteVideoRef.current && e.streams[0]) {
          remoteVideoRef.current.srcObject = e.streams[0];
        }
      };
      pc.onicecandidate = (e) => {
        if (e.candidate) {
          sendWs({
            type: 'webrtc:ice',
            targetUid: offer.fromUid,
            candidate: e.candidate.toJSON(),
          });
        }
      };
      pc.oniceconnectionstatechange = () => {
        setIceStatus(`ICE: ${pc.iceConnectionState}`);
        if (pc.iceConnectionState === 'connected') setCallState('connected');
      };

      await pc.setRemoteDescription(new RTCSessionDescription(remoteSdp));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      sendWs({
        type: 'webrtc:answer',
        targetUid: offer.fromUid,
        callMode: offer.callMode,
        sdp: answer,
      });
      setCallState('connected');
    } catch (err) {
      cleanupCall(false);
      fail(err instanceof Error ? err.message : 'Unable to accept call.');
    }
  };

  const toggleMicMute = () => {
    const tracks = localStreamRef.current?.getAudioTracks() ?? [];
    tracks.forEach((t) => {
      t.enabled = micMuted;
    });
    setMicMuted((m) => !m);
  };

  const toggleCamera = () => {
    const tracks = localStreamRef.current?.getVideoTracks() ?? [];
    tracks.forEach((t) => {
      t.enabled = camOff;
    });
    setCamOff((c) => !c);
  };

  // File attachment selector (Image / Document)
  const handleSelectAttachment = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > NEXUS_MAX_MEDIA_BYTES) {
      fail('Attachment exceeds the 2.5 MB safety cap.');
      return;
    }
    const mediaType: NexusMediaType = file.type.startsWith('image/') ? 'image' : 'document';
    const reader = new FileReader();
    reader.onload = () => {
      setPendingAttachment({
        mediaType,
        mediaName: file.name,
        mediaDataUrl: String(reader.result || ''),
      });
    };
    reader.readAsDataURL(file);
  };

  // Voice Note recording (requests microphone ONLY when user clicks Record Voice Note)
  const toggleVoiceNoteRecording = async () => {
    if (recordingVoice) {
      mediaRecorderRef.current?.stop();
      setRecordingVoice(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      fail('Voice message recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      voiceChunksRef.current = [];
      const mr = new MediaRecorder(stream);
      mediaRecorderRef.current = mr;
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) voiceChunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(voiceChunksRef.current, { type: mr.mimeType || 'audio/webm' });
        if (blob.size > NEXUS_MAX_MEDIA_BYTES) {
          fail('Voice note exceeds 2.5 MB limit. Try a shorter clip.');
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          setPendingAttachment({
            mediaType: 'voice',
            mediaName: `voice-note-${new Date().toLocaleTimeString().replace(/[:\s]/g, '-')}.webm`,
            mediaDataUrl: String(reader.result || ''),
          });
        };
        reader.readAsDataURL(blob);
      };
      mr.start();
      setRecordingVoice(true);
    } catch {
      fail('Microphone permission was denied.');
    }
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!isAuthenticated) {
      fail('Sign in to send messages in NEXUS.');
      return;
    }
    if (!activeChannelId) {
      fail('Select a Global Room or member conversation first.');
      return;
    }
    if (!composerText.trim() && !pendingAttachment) return;

    setSendingMsg(true);
    setErrorBanner(null);
    try {
      const res = await apiFetch<{ message: NexusMessage }>('/api/nexus/messages', {
        method: 'POST',
        body: JSON.stringify({
          channelType: activeChannelType,
          channelId: activeChannelId,
          targetUid: activeChannelType === 'direct' ? activePeerUid : undefined,
          content: composerText.trim(),
          mediaType: pendingAttachment?.mediaType ?? 'text',
          mediaName: pendingAttachment?.mediaName ?? '',
          mediaDataUrl: pendingAttachment?.mediaDataUrl ?? null,
          sourceLanguage: prefs.preferredLanguage || 'auto',
        }),
      });
      setChatMessages((prev) => mergeNexusMessages(prev, [res.message]));
      setComposerText('');
      setPendingAttachment(null);
    } catch (err) {
      fail(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleTranslateChatMessage = async (msg: NexusMessage) => {
    if (!msg.content.trim()) return;
    setTranslatingMsgId(msg.id);
    try {
      const res = await apiFetch<{
        translatedText: string;
        detectedSourceLanguage: string;
        targetLanguageLabel: string;
      }>('/api/nexus/translate', {
        method: 'POST',
        body: JSON.stringify({
          text: msg.content,
          sourceLanguage: 'auto',
          targetLanguage: chatTargetLang,
        }),
      });
      setTranslationsByMsgId((prev) => ({
        ...prev,
        [msg.id]: {
          text: res.translatedText,
          targetLabel: res.targetLanguageLabel,
          source: res.detectedSourceLanguage,
        },
      }));
    } catch (err) {
      fail(err instanceof Error ? err.message : 'Translation failed.');
    } finally {
      setTranslatingMsgId(null);
    }
  };

  const handleRunStandaloneTranslate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!translateInput.trim()) return;
    setTranslatingStandalone(true);
    setErrorBanner(null);
    try {
      const res = await apiFetch<{
        translatedText: string;
        detectedSourceLanguage: string;
        targetLanguageLabel: string;
        provider: string;
      }>('/api/nexus/translate', {
        method: 'POST',
        body: JSON.stringify({
          text: translateInput.trim(),
          sourceLanguage: translateSourceLang,
          targetLanguage: translateTargetLang,
        }),
      });
      setTranslateResult(res);
    } catch (err) {
      fail(err instanceof Error ? err.message : 'Live translation unavailable.');
    } finally {
      setTranslatingStandalone(false);
    }
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      fail('Sign in to create Global Rooms, Collaboration Sessions, or Communities.');
      return;
    }
    if (!createModalType || roomNameDraft.trim().length < 3) return;
    setCreatingRoom(true);
    try {
      const res = await apiFetch<{ room: NexusRoom }>('/api/nexus/rooms', {
        method: 'POST',
        body: JSON.stringify({
          name: roomNameDraft.trim(),
          topic: roomTopicDraft.trim() || 'Global Collaboration',
          country: roomCountryDraft.trim() || 'Global',
          language: roomLangDraft,
          roomType: createModalType,
          description: roomDescDraft.trim(),
          agenda: roomAgendaDraft.trim(),
        }),
      });
      setRooms((prev) => [res.room, ...prev]);
      setCreateModalType(null);
      setRoomNameDraft('');
      setRoomTopicDraft('');
      setRoomDescDraft('');
      setRoomAgendaDraft('');
      notify(`Created "${res.room.name}" successfully.`);
      void openChannel('room', `room:${res.room.id}`, res.room.name);
    } catch (err) {
      fail(err instanceof Error ? err.message : 'Unable to create room.');
    } finally {
      setCreatingRoom(false);
    }
  };

  const handleBlockMember = async (member: NexusMember, alsoReport: boolean) => {
    if (!isAuthenticated) {
      fail('Sign in to manage privacy blocking and reporting.');
      return;
    }
    try {
      await apiFetch('/api/nexus/block', {
        method: 'POST',
        body: JSON.stringify({
          targetUid: member.uid,
          reason: alsoReport ? 'Reported via NEXUS Global Connect' : 'Blocked by user',
          alsoReport,
        }),
      });
      setMembers((prev) => prev.filter((m) => m.uid !== member.uid));
      setBlockedUids((prev) => Array.from(new Set([...prev, member.uid])));
      notify(
        alsoReport
          ? `${member.fullName} was blocked and reported to moderation.`
          : `${member.fullName} has been blocked.`
      );
    } catch (err) {
      fail(err instanceof Error ? err.message : 'Failed to block user.');
    }
  };

  const handleUnblockUid = async (targetUid: string) => {
    try {
      await apiFetch(`/api/nexus/block/${encodeURIComponent(targetUid)}`, {
        method: 'DELETE',
      });
      setBlockedUids((prev) => prev.filter((id) => id !== targetUid));
      notify('User unblocked.');
      void loadOverview();
    } catch (err) {
      fail(err instanceof Error ? err.message : 'Failed to unblock user.');
    }
  };

  const handleSavePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      fail('Sign in to save NEXUS communication preferences.');
      return;
    }
    setSavingPrefs(true);
    try {
      const res = await apiFetch<{ prefs: NexusCommPrefs }>('/api/nexus/prefs', {
        method: 'PUT',
        body: JSON.stringify(prefs),
      });
      setPrefs(res.prefs);
      setChatTargetLang(res.prefs.preferredLanguage || 'en');
      setPrefsOpen(false);
      notify('NEXUS communication & privacy settings saved.');
    } catch (err) {
      fail(err instanceof Error ? err.message : 'Could not save preferences.');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleGenerateMeetingIntelligence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      fail('Sign in to run OMNARIS Meeting Intelligence.');
      return;
    }
    setGeneratingIntel(true);
    setErrorBanner(null);
    try {
      const res = await apiFetch<{ note: NexusMeetingNote }>('/api/nexus/meeting-intelligence', {
        method: 'POST',
        body: JSON.stringify({
          roomId: intelRoomId ? Number(intelRoomId) : null,
          title: intelTitle.trim() || 'NEXUS Meeting Summary',
          transcript: intelTranscript.trim(),
        }),
      });
      setMeetingNotes((prev) => [res.note, ...prev]);
      setIntelTitle('');
      setIntelTranscript('');
      notify('OMNARIS Meeting Intelligence summary saved.');
    } catch (err) {
      fail(err instanceof Error ? err.message : 'Meeting intelligence failed.');
    } finally {
      setGeneratingIntel(false);
    }
  };

  const onlineSet = useMemo(() => new Set(onlineUids), [onlineUids]);

  const enrichedMembers = useMemo(
    () =>
      members
        .filter((m) => m.uid !== myUid)
        .map((m) => ({ ...m, isOnline: onlineSet.has(m.uid) })),
    [members, myUid, onlineSet]
  );

  const availableCountries = useMemo(() => {
    const set = new Set<string>(['Global']);
    enrichedMembers.forEach((m) => {
      if (m.country) set.add(m.country);
    });
    return ['All', ...Array.from(set).sort()];
  }, [enrichedMembers]);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return enrichedMembers.filter((m) => {
      if (onlineOnly && !m.isOnline) return false;
      if (countryFilter !== 'All' && m.country !== countryFilter) return false;
      if (
        languageFilter !== 'all' &&
        m.preferredLanguage !== languageFilter &&
        !m.spokenLanguages.includes(languageFilter)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        m.fullName.toLowerCase().includes(q) ||
        m.username.toLowerCase().includes(q) ||
        m.country.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q) ||
        m.interests.some((i) => i.toLowerCase().includes(q))
      );
    });
  }, [enrichedMembers, memberSearch, countryFilter, languageFilter, onlineOnly]);

  const globalRoomsList = useMemo(
    () => rooms.filter((r) => r.roomType === 'global_room'),
    [rooms]
  );
  const collabRoomsList = useMemo(
    () => rooms.filter((r) => r.roomType === 'meet_collab'),
    [rooms]
  );
  const communityRoomsList = useMemo(
    () => rooms.filter((r) => r.roomType === 'community'),
    [rooms]
  );

  const moduleTabs: Array<{ id: NexusModuleTab; label: string; icon: React.ReactNode }> = [
    { id: 'connect', label: 'Global Connect', icon: <Globe className="w-3.5 h-3.5" /> },
    { id: 'chat', label: 'Universal Chat', icon: <MessageSquare className="w-3.5 h-3.5" /> },
    { id: 'translate', label: 'Live Translate', icon: <Languages className="w-3.5 h-3.5" /> },
    { id: 'calls', label: 'Voice & Video', icon: <Video className="w-3.5 h-3.5" /> },
    { id: 'rooms', label: 'Global Rooms', icon: <Hash className="w-3.5 h-3.5" /> },
    { id: 'collaborate', label: 'Meet & Collaborate', icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'communities', label: 'Global Communities', icon: <Globe className="w-3.5 h-3.5" /> },
    { id: 'intelligence', label: 'Meeting Intelligence', icon: <Sparkles className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
      {/* Premium NEXUS Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--og-border)] pb-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="meta-label">OlymGate · NEXUS Global Communication Network</span>
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full border ${
                wsConnected
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                  : 'border-[var(--og-border)] bg-[var(--og-surface)] text-[var(--og-muted)]'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${wsConnected ? 'bg-emerald-400' : 'bg-amber-400'}`}
              />
              {wsConnected ? `Live · ${onlineUids.length} online` : 'Connecting'}
            </span>
          </div>
          <h1 className="font-display og-text-3d text-2xl sm:text-3xl font-bold tracking-tight text-[var(--og-text-strong)]">
            NEXUS
          </h1>
          <p className="text-sm text-[var(--og-muted)] max-w-2xl">
            Facebook-style global discovery, WhatsApp-style real-time encrypted messaging &amp; translation, and YouTube-style live widescreen collaboration rooms powered by WebRTC and OMNARIS.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPrefsOpen((v) => !v)}
            className="galaxy-btn text-xs py-2 px-3.5"
          >
            <Settings2 className="w-3.5 h-3.5 text-[var(--og-accent)]" />
            <span>Privacy &amp; Language ({prefs.preferredLanguage.toUpperCase()})</span>
          </button>
          <button
            type="button"
            onClick={() => setCreateModalType('global_room')}
            className="galaxy-btn-primary text-xs py-2 px-3.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Global Room</span>
          </button>
        </div>
      </div>

      {/* Incoming WebRTC Call Banner */}
      {incomingCall && (
        <div className="rounded-2xl border border-[var(--og-accent)] bg-[var(--og-surface)] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[var(--og-accent)]/20 flex items-center justify-center text-[var(--og-accent)]">
              <PhoneCall className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-[var(--og-text-strong)]">
                Incoming {incomingCall.callMode === 'video' ? 'Video' : 'Voice'} Call from{' '}
                {incomingCall.fromName}
              </p>
              <p className="text-xs text-[var(--og-muted)]">
                Camera/microphone permissions are requested only if you accept.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                sendWs({
                  type: 'webrtc:hangup',
                  targetUid: incomingCall.fromUid,
                  reason: 'declined',
                });
                setIncomingCall(null);
                setCallState('idle');
              }}
              className="px-3.5 py-2 rounded-xl bg-rose-500/15 text-rose-400 hover:bg-rose-500/25 text-xs font-semibold cursor-pointer"
            >
              Decline
            </button>
            <button
              type="button"
              onClick={() => void acceptIncomingCall()}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
            >
              Accept Call
            </button>
          </div>
        </div>
      )}

      {/* Privacy & Communication Preferences Drawer */}
      {prefsOpen && (
        <form
          onSubmit={handleSavePrefs}
          className="galaxy-card p-5 space-y-4 border-[var(--og-accent)]/40"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--og-text-strong)]">
              NEXUS Privacy, Permissions &amp; Language Settings
            </h2>
            <button
              type="button"
              onClick={() => setPrefsOpen(false)}
              className="text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-[var(--og-muted)]">Preferred Language</span>
              <select
                value={prefs.preferredLanguage}
                onChange={(e) => setPrefs({ ...prefs, preferredLanguage: e.target.value })}
                className="galaxy-input py-2 text-xs"
              >
                {NEXUS_SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name} ({l.nativeName})
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[var(--og-muted)]">Country / Region</span>
              <input
                type="text"
                value={prefs.country}
                onChange={(e) => setPrefs({ ...prefs, country: e.target.value })}
                placeholder="e.g., India, Japan, USA, Germany"
                className="galaxy-input py-2 text-xs"
              />
            </label>
            <div className="space-y-2 pt-2">
              <label className="flex items-center gap-2 text-[var(--og-text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.allowGlobalConnect}
                  onChange={(e) => setPrefs({ ...prefs, allowGlobalConnect: e.target.checked })}
                  className="accent-[var(--og-accent)]"
                />
                <span>Discoverable in Global Connect</span>
              </label>
              <label className="flex items-center gap-2 text-[var(--og-text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.allowCalls}
                  onChange={(e) => setPrefs({ ...prefs, allowCalls: e.target.checked })}
                  className="accent-[var(--og-accent)]"
                />
                <span>Allow incoming Voice &amp; Video calls</span>
              </label>
            </div>
          </div>

          {blockedUids.length > 0 && (
            <div className="pt-2 border-t border-[var(--og-border)] space-y-1.5">
              <p className="text-xs font-medium text-[var(--og-muted)]">
                Blocked Accounts ({blockedUids.length})
              </p>
              <div className="flex flex-wrap gap-2">
                {blockedUids.map((uid) => (
                  <span
                    key={uid}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--og-bg)] border border-[var(--og-border)] text-xs text-[var(--og-text)]"
                  >
                    <span className="font-mono text-[11px]">{uid.slice(0, 14)}...</span>
                    <button
                      type="button"
                      onClick={() => void handleUnblockUid(uid)}
                      className="text-[var(--og-accent)] hover:underline cursor-pointer"
                    >
                      Unblock
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="submit"
              disabled={savingPrefs}
              className="galaxy-btn-primary text-xs py-2 px-4"
            >
              {savingPrefs ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              <span>Save Communication Settings</span>
            </button>
          </div>
        </form>
      )}

      {/* Feedback Banners */}
      {statusBanner && (
        <div role="status" className="rounded-xl px-4 py-2.5 text-xs bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">
          {statusBanner}
        </div>
      )}
      {errorBanner && (
        <div role="alert" className="rounded-xl px-4 py-2.5 text-xs bg-rose-500/10 border border-rose-500/30 text-rose-300">
          {errorBanner}
        </div>
      )}

      {/* 8 NEXUS Module Navigation Tabs */}
      <div
        role="tablist"
        aria-label="NEXUS communication modules"
        className="flex flex-wrap gap-1.5 border-b border-[var(--og-border)] pb-3"
      >
        {moduleTabs.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[var(--og-accent)] text-white'
                  : 'bg-[var(--og-surface)] border border-[var(--og-border)] text-[var(--og-text)] hover:bg-[var(--og-surface-hover)]'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* MODULE 1: GLOBAL CONNECT */}
      {activeTab === 'connect' && (
        <section className="space-y-4">
          <div className="galaxy-card p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className="md:col-span-5 flex items-center gap-2 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] px-3 py-2">
              <Search className="w-4 h-4 text-[var(--og-muted)] shrink-0" />
              <input
                type="text"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Search real members by name, skill, country, or role..."
                className="w-full bg-transparent text-xs text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none"
              />
            </div>
            <select
              value={countryFilter}
              onChange={(e) => setCountryFilter(e.target.value)}
              aria-label="Filter by country"
              className="md:col-span-3 galaxy-input py-2 text-xs"
            >
              {availableCountries.map((c) => (
                <option key={c} value={c}>
                  Country: {c}
                </option>
              ))}
            </select>
            <select
              value={languageFilter}
              onChange={(e) => setLanguageFilter(e.target.value)}
              aria-label="Filter by language"
              className="md:col-span-2 galaxy-input py-2 text-xs"
            >
              <option value="all">All Languages</option>
              {NEXUS_SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.name}
                </option>
              ))}
            </select>
            <label className="md:col-span-2 flex items-center gap-2 text-xs text-[var(--og-text)] cursor-pointer">
              <input
                type="checkbox"
                checked={onlineOnly}
                onChange={(e) => setOnlineOnly(e.target.checked)}
                className="accent-[var(--og-accent)]"
              />
              <span>Online now</span>
            </label>
          </div>

          {loading ? (
            <div className="galaxy-card p-10 text-center text-xs text-[var(--og-muted)]">
              <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[var(--og-accent)]" />
              Loading real NEXUS global directory...
            </div>
          ) : filteredMembers.length === 0 ? (
            <div className="galaxy-card p-10 text-center space-y-2">
              <Globe className="w-7 h-7 text-[var(--og-accent)] mx-auto opacity-80" />
              <h3 className="text-sm font-semibold text-[var(--og-text-strong)]">
                No matching members right now
              </h3>
              <p className="text-xs text-[var(--og-muted)] max-w-md mx-auto">
                NEXUS shows only real authenticated OlymGate accounts — never simulated users or fake online badges. Invite peers or create a Global Room to collaborate live.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredMembers.map((m) => (
                <article
                  key={m.uid}
                  className="galaxy-card p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="relative w-11 h-11 rounded-full p-[2px] og-story-ring-rainbow shrink-0">
                          <span className="w-full h-full rounded-full bg-[var(--og-bg)] flex items-center justify-center font-display text-xs font-bold text-[var(--og-text-strong)]">
                            {m.fullName.slice(0, 2).toUpperCase()}
                          </span>
                          <span
                            className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-[var(--og-surface)] ${
                              m.isOnline ? 'bg-emerald-400' : 'bg-slate-500'
                            }`}
                            title={m.isOnline ? 'Online in NEXUS' : 'Offline'}
                          />
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-[var(--og-text-strong)] truncate">
                            {m.fullName}
                          </h3>
                          <p className="text-xs text-[var(--og-muted)] truncate">
                            @{m.username} · {m.role} · {m.country}
                          </p>
                        </div>
                      </div>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded-lg bg-[var(--og-bg)] border border-[var(--og-border)] text-[var(--og-text)] uppercase shrink-0">
                        {m.preferredLanguage}
                      </span>
                    </div>

                    {m.bio && (
                      <p className="text-xs text-[var(--og-text)] line-clamp-2">{m.bio}</p>
                    )}

                    {m.interests.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {m.interests.slice(0, 4).map((tag) => (
                          <span
                            key={tag}
                            className="text-[10px] px-2 py-0.5 rounded-md bg-[var(--og-bg)] border border-[var(--og-border)] text-[var(--og-muted)]"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-[var(--og-border)] flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openDirectChatWithMember(m)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--og-accent)] text-white text-xs font-medium cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Chat</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void startWebRtcCall(m, 'audio')}
                        title="Start Voice Call"
                        className="p-1.5 rounded-lg bg-[var(--og-bg)] border border-[var(--og-border)] hover:border-[var(--og-accent)] text-[var(--og-text)] cursor-pointer"
                      >
                        <Phone className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void startWebRtcCall(m, 'video')}
                        title="Start Video Call"
                        className="p-1.5 rounded-lg bg-[var(--og-bg)] border border-[var(--og-border)] hover:border-[var(--og-accent)] text-[var(--og-text)] cursor-pointer"
                      >
                        <Video className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleBlockMember(m, false)}
                        title="Block user"
                        className="p-1.5 rounded-lg text-[var(--og-muted)] hover:text-rose-400 cursor-pointer"
                      >
                        <Ban className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleBlockMember(m, true)}
                        title="Report & block user"
                        className="p-1.5 rounded-lg text-[var(--og-muted)] hover:text-amber-400 cursor-pointer"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* MODULE 2: UNIVERSAL CHAT */}
      {activeTab === 'chat' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[540px]">
          {/* Conversations Sidebar */}
          <aside className="lg:col-span-4 galaxy-card p-3.5 flex flex-col gap-3 max-h-[600px] overflow-y-auto">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[var(--og-text-strong)]">Channels &amp; Direct Chats</p>
              <button
                type="button"
                onClick={() => setCreateModalType('global_room')}
                className="text-xs text-[var(--og-accent)] hover:underline cursor-pointer"
              >
                + Room
              </button>
            </div>

            <div className="space-y-1">
              <p className="text-[10px] uppercase tracking-wider text-[var(--og-muted)] px-2">
                Global Rooms ({rooms.length})
              </p>
              {rooms.length === 0 ? (
                <p className="text-xs text-[var(--og-muted)] px-2 py-2">
                  No rooms yet. Create one to start a multilingual room chat.
                </p>
              ) : (
                rooms.map((r) => {
                  const cid = `room:${r.id}`;
                  const active = activeChannelId === cid;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => void openChannel('room', cid, r.name)}
                      className={`w-full text-left px-3 py-2 rounded-xl text-xs transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                        active
                          ? 'bg-[var(--og-accent)]/15 border border-[var(--og-accent)]/50 text-[var(--og-text-strong)] font-semibold'
                          : 'hover:bg-[var(--og-surface-2)] text-[var(--og-text)]'
                      }`}
                    >
                      <span className="truncate"># {r.name}</span>
                      <span className="text-[10px] font-mono text-[var(--og-muted)] shrink-0">
                        {r.language.toUpperCase()} · {roomCounts[cid] ?? 0}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            <div className="space-y-1 pt-2 border-t border-[var(--og-border)]">
              <p className="text-[10px] uppercase tracking-wider text-[var(--og-muted)] px-2">
                Direct Messages ({enrichedMembers.length})
              </p>
              {enrichedMembers.length === 0 ? (
                <p className="text-xs text-[var(--og-muted)] px-2 py-2">
                  Real members appear here once signed in.
                </p>
              ) : (
                enrichedMembers.slice(0, 15).map((m) => {
                  const cid = buildDirectChannelId(myUid, m.uid);
                  const active = activeChannelId === cid;
                  return (
                    <button
                      key={m.uid}
                      type="button"
                      onClick={() => openDirectChatWithMember(m)}
                      className={`w-full text-left px-3 py-2 rounded-xl text-xs transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                        active
                          ? 'bg-[var(--og-accent)]/15 border border-[var(--og-accent)]/50 text-[var(--og-text-strong)] font-semibold'
                          : 'hover:bg-[var(--og-surface-2)] text-[var(--og-text)]'
                      }`}
                    >
                      <span className="truncate">{m.fullName}</span>
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          m.isOnline ? 'bg-emerald-400' : 'bg-[var(--og-border-strong)]'
                        }`}
                      />
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Active WhatsApp-Style Chat Stream */}
          <div className="lg:col-span-8 galaxy-card flex flex-col max-h-[600px] overflow-hidden border-emerald-500/20">
            {/* Chat Header + Quick Call + Live Translate Target Picker */}
            <div className="px-4 py-3 border-b border-[var(--og-border)] bg-[var(--og-surface-2)]/50 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-full og-story-ring-rainbow p-[2px] shrink-0">
                  <span className="w-full h-full rounded-full bg-[var(--og-bg)] flex items-center justify-center text-xs font-bold text-[var(--og-text-strong)]">
                    {(activeChannelLabel || 'NX').slice(0, 2).toUpperCase()}
                  </span>
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-[var(--og-text-strong)] truncate">
                    {activeChannelLabel || 'Select a Room or Direct Chat'}
                  </h2>
                  <p className="text-[11px] text-[var(--og-muted)]">
                    {activeChannelId
                      ? activeChannelType === 'direct'
                        ? 'Direct WhatsApp-style channel · Live WebSocket + Cloud SQL'
                        : `Global Room · ${roomCounts[activeChannelId] ?? 0} live listeners`
                      : 'Choose a channel on the left to message, share files, record voice notes, or translate live.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 text-xs">
                {activeChannelType === 'direct' && activePeerUid && (() => {
                  const targetPeer = enrichedMembers.find((m) => m.uid === activePeerUid);
                  if (!targetPeer) return null;
                  return (
                    <>
                      <button
                        type="button"
                        onClick={() => void startWebRtcCall(targetPeer, 'audio')}
                        title="Start Voice Call"
                        className="p-2 rounded-full bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 cursor-pointer"
                      >
                        <Phone className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void startWebRtcCall(targetPeer, 'video')}
                        title="Start Video Call"
                        className="p-2 rounded-full bg-sky-500/20 hover:bg-sky-500/30 text-sky-400 cursor-pointer"
                      >
                        <Video className="w-3.5 h-3.5" />
                      </button>
                    </>
                  );
                })()}
                <Languages className="w-3.5 h-3.5 text-[var(--og-accent)] ml-1" />
                <select
                  value={chatTargetLang}
                  onChange={(e) => setChatTargetLang(e.target.value)}
                  aria-label="Translate messages into language"
                  className="px-2.5 py-1 rounded-lg bg-[var(--og-bg)] border border-[var(--og-border)] text-xs text-[var(--og-text-strong)]"
                >
                  {NEXUS_SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      Translate to: {l.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* WhatsApp-Style Atmospheric Messages List */}
            <div
              className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[300px]"
              style={{
                backgroundImage:
                  'radial-gradient(circle at 18% 20%, rgba(16, 185, 129, 0.06), transparent 46%), radial-gradient(circle at 84% 78%, rgba(56, 189, 248, 0.06), transparent 48%)',
              }}
            >
              {loadingChat ? (
                <div className="py-12 text-center text-xs text-[var(--og-muted)]">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[var(--og-accent)]" />
                  Loading messages...
                </div>
              ) : !activeChannelId ? (
                <div className="py-12 text-center text-xs text-[var(--og-muted)]">
                  Select any room or member on the left to open Universal Chat.
                </div>
              ) : chatMessages.length === 0 ? (
                <div className="py-12 text-center text-xs text-[var(--og-muted)]">
                  No messages in this channel yet. Send the first text, image, document, or voice message below.
                </div>
              ) : (
                chatMessages.map((msg) => {
                  const mine = msg.senderUid === myUid;
                  const translated = translationsByMsgId[msg.id];
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs space-y-2 border shadow-sm ${
                          mine
                            ? 'rounded-tr-sm bg-emerald-600/20 border-emerald-500/40 text-[var(--og-text-strong)]'
                            : 'rounded-tl-sm bg-[var(--og-bg)] border-[var(--og-border-strong)] text-[var(--og-text)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3 text-[10px] text-[var(--og-muted)]">
                          <span className="font-semibold text-[var(--og-text-strong)]">
                            {msg.senderName}
                          </span>
                          <span>{new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>

                        {msg.mediaType === 'image' && msg.mediaDataUrl && (
                          <img
                            src={msg.mediaDataUrl}
                            alt={msg.mediaName || 'Shared image'}
                            className="max-h-60 rounded-xl border border-[var(--og-border)] object-contain"
                          />
                        )}

                        {msg.mediaType === 'document' && msg.mediaDataUrl && (
                          <a
                            href={msg.mediaDataUrl}
                            download={msg.mediaName || 'nexus-document'}
                            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[var(--og-surface)] border border-[var(--og-border)] text-xs text-[var(--og-accent)] hover:underline"
                          >
                            <FileText className="w-4 h-4 shrink-0" />
                            <span className="truncate">{msg.mediaName || 'Download Document'}</span>
                          </a>
                        )}

                        {msg.mediaType === 'voice' && msg.mediaDataUrl && (
                          <div className="flex items-center gap-2">
                            <Volume2 className="w-4 h-4 text-[var(--og-accent)] shrink-0" />
                            <audio controls src={msg.mediaDataUrl} className="h-8 max-w-[240px]" />
                          </div>
                        )}

                        {msg.content && (
                          <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                        )}

                        {translated && (
                          <div className="pt-2 border-t border-[var(--og-border)] text-[11px] space-y-0.5">
                            <p className="text-[10px] uppercase tracking-wider text-[var(--og-accent)]">
                              Translated ({translated.source} → {translated.targetLabel})
                            </p>
                            <p className="text-[var(--og-text-strong)]">{translated.text}</p>
                          </div>
                        )}

                        {msg.content && (
                          <div className="flex justify-end">
                            <button
                              type="button"
                              disabled={translatingMsgId === msg.id}
                              onClick={() => void handleTranslateChatMessage(msg)}
                              className="inline-flex items-center gap-1 text-[10px] text-[var(--og-muted)] hover:text-[var(--og-accent)] cursor-pointer"
                            >
                              {translatingMsgId === msg.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Languages className="w-3 h-3" />
                              )}
                              <span>Translate</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Attachment Preview Bar */}
            {pendingAttachment && (
              <div className="px-4 py-2 border-t border-[var(--og-border)] bg-[var(--og-bg)] flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-2 text-[var(--og-text-strong)] truncate">
                  {pendingAttachment.mediaType === 'image' ? (
                    <ImageIcon className="w-4 h-4 text-[var(--og-accent)]" />
                  ) : pendingAttachment.mediaType === 'voice' ? (
                    <Mic className="w-4 h-4 text-[var(--og-accent)]" />
                  ) : (
                    <FileText className="w-4 h-4 text-[var(--og-accent)]" />
                  )}
                  <span className="truncate">Ready to send: {pendingAttachment.mediaName}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setPendingAttachment(null)}
                  className="text-[var(--og-muted)] hover:text-rose-400 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Composer */}
            <form
              onSubmit={handleSendMessage}
              className="p-3 border-t border-[var(--og-border)] flex items-center gap-2"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,text/plain,text/csv,application/json"
                onChange={handleSelectAttachment}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Attach Image or Document (max 2.5 MB)"
                className="p-2 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] hover:border-[var(--og-accent)] text-[var(--og-text)] cursor-pointer"
              >
                <Paperclip className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => void toggleVoiceNoteRecording()}
                title={recordingVoice ? 'Stop Recording Voice Note' : 'Record Voice Message'}
                className={`p-2 rounded-xl border cursor-pointer ${
                  recordingVoice
                    ? 'bg-rose-500/20 border-rose-500 text-rose-400 animate-pulse'
                    : 'bg-[var(--og-bg)] border-[var(--og-border)] hover:border-[var(--og-accent)] text-[var(--og-text)]'
                }`}
              >
                {recordingVoice ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
              <input
                type="text"
                value={composerText}
                onChange={(e) => setComposerText(e.target.value)}
                disabled={!activeChannelId}
                placeholder={
                  activeChannelId
                    ? 'Write a message in any language...'
                    : 'Select a room or person first...'
                }
                className="flex-1 px-3.5 py-2 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] text-xs text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)]"
              />
              <button
                type="submit"
                disabled={sendingMsg || !activeChannelId || (!composerText.trim() && !pendingAttachment)}
                className="galaxy-btn-primary text-xs py-2 px-3.5 disabled:opacity-45"
              >
                {sendingMsg ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span>Send</span>
              </button>
            </form>
          </div>
        </section>
      )}

      {/* MODULE 3: LIVE TRANSLATE STUDIO */}
      {activeTab === 'translate' && (
        <section className="galaxy-card p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--og-text-strong)]">
              NEXUS Live Translate
            </h2>
            <p className="text-xs text-[var(--og-muted)]">
              Real multilingual translation powered by OMNARIS across 22 global languages.
            </p>
          </div>
          <form onSubmit={handleRunStandaloneTranslate} className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs text-[var(--og-muted)]">Source Language</label>
                <select
                  value={translateSourceLang}
                  onChange={(e) => setTranslateSourceLang(e.target.value)}
                  className="px-3 py-1.5 rounded-lg bg-[var(--og-bg)] border border-[var(--og-border)] text-xs text-[var(--og-text-strong)]"
                >
                  <option value="auto">Auto-Detect</option>
                  {NEXUS_SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.name} ({l.nativeName})
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                rows={5}
                value={translateInput}
                onChange={(e) => setTranslateInput(e.target.value)}
                placeholder="Type or paste any message, technical research note, or conversation..."
                className="w-full p-3.5 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)] resize-none"
              />
              <button
                type="submit"
                disabled={translatingStandalone || !translateInput.trim()}
                className="galaxy-btn-primary text-xs py-2 px-4 disabled:opacity-50"
              >
                {translatingStandalone ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Languages className="w-4 h-4" />
                )}
                <span>Translate Live</span>
              </button>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs text-[var(--og-muted)]">Target Language</label>
                <select
                  value={translateTargetLang}
                  onChange={(e) => setTranslateTargetLang(e.target.value)}
                  className="px-3 py-1.5 rounded-lg bg-[var(--og-bg)] border border-[var(--og-border)] text-xs text-[var(--og-text-strong)]"
                >
                  {NEXUS_SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.name} ({l.nativeName})
                    </option>
                  ))}
                </select>
              </div>
              <div className="min-h-[132px] p-3.5 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] text-sm text-[var(--og-text-strong)] whitespace-pre-wrap">
                {translateResult ? (
                  <div className="space-y-2">
                    <p className="text-[11px] text-[var(--og-accent)]">
                      Detected: {translateResult.detectedSourceLanguage} → {translateResult.targetLanguageLabel}
                    </p>
                    <p>{translateResult.translatedText}</p>
                  </div>
                ) : (
                  <p className="text-xs text-[var(--og-muted)]">
                    Real translation output appears here.
                  </p>
                )}
              </div>
              {translateResult && activeChannelId && (
                <button
                  type="button"
                  onClick={() => {
                    setComposerText(translateResult.translatedText);
                    setActiveTab('chat');
                  }}
                  className="galaxy-btn text-xs py-1.5 px-3"
                >
                  <Send className="w-3.5 h-3.5 text-[var(--og-accent)]" />
                  <span>Copy to Active Chat</span>
                </button>
              )}
            </div>
          </form>
        </section>
      )}

      {/* MODULE 4: VOICE & VIDEO CALLING (REAL WEBRTC OVER /ws/nexus) */}
      {activeTab === 'calls' && (
        <section className="space-y-4">
          <div className="galaxy-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[var(--og-text-strong)]">
                  NEXUS Peer-to-Peer Voice &amp; Video
                </h2>
                <p className="text-xs text-[var(--og-muted)]">
                  Real WebRTC calling signaled over /ws/nexus. Camera and microphone permissions are requested only when you place or accept a call.
                </p>
              </div>
              <span className="text-xs font-mono px-3 py-1 rounded-full bg-[var(--og-bg)] border border-[var(--og-border)] text-[var(--og-accent)]">
                {callState === 'idle' ? iceStatus : `${callState.toUpperCase()} · ${iceStatus}`}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl bg-[#0a0c12] border border-[var(--og-border)] aspect-video relative overflow-hidden flex items-center justify-center">
                <video
                  ref={localVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-full object-cover"
                />
                <span className="absolute bottom-2.5 left-3 px-2.5 py-0.5 rounded-full bg-black/70 text-[11px] text-white">
                  You ({myName})
                </span>
              </div>
              <div className="rounded-2xl bg-[#0a0c12] border border-[var(--og-border)] aspect-video relative overflow-hidden flex items-center justify-center">
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  playsInline
                  className="w-full h-full object-cover"
                />
                <span className="absolute bottom-2.5 left-3 px-2.5 py-0.5 rounded-full bg-black/70 text-[11px] text-white">
                  {callPeer ? callPeer.name : 'No active remote participant'}
                </span>
              </div>
            </div>

            {callState !== 'idle' && (
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={toggleMicMute}
                  className="galaxy-btn text-xs py-2 px-4"
                >
                  {micMuted ? <MicOff className="w-4 h-4 text-rose-400" /> : <Mic className="w-4 h-4" />}
                  <span>{micMuted ? 'Unmute Mic' : 'Mute Mic'}</span>
                </button>
                {callMode === 'video' && (
                  <button
                    type="button"
                    onClick={toggleCamera}
                    className="galaxy-btn text-xs py-2 px-4"
                  >
                    {camOff ? <VideoOff className="w-4 h-4 text-rose-400" /> : <Video className="w-4 h-4" />}
                    <span>{camOff ? 'Turn Camera On' : 'Turn Camera Off'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => cleanupCall(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer"
                >
                  <PhoneOff className="w-4 h-4" />
                  <span>End Call</span>
                </button>
              </div>
            )}

            {/* Quick Call Online Members */}
            <div className="pt-3 border-t border-[var(--og-border)] space-y-2">
              <p className="text-xs font-semibold text-[var(--og-text-strong)]">
                Online Members Ready to Call ({enrichedMembers.filter((m) => m.isOnline).length})
              </p>
              {enrichedMembers.filter((m) => m.isOnline).length === 0 ? (
                <p className="text-xs text-[var(--og-muted)]">
                  No other signed-in members are currently online in NEXUS. Open NEXUS in a second signed-in account to test a live peer-to-peer call.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {enrichedMembers
                    .filter((m) => m.isOnline)
                    .map((m) => (
                      <div
                        key={m.uid}
                        className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] text-xs"
                      >
                        <span className="w-2 h-2 rounded-full bg-emerald-400" />
                        <span className="font-medium text-[var(--og-text-strong)]">{m.fullName}</span>
                        <button
                          type="button"
                          onClick={() => void startWebRtcCall(m, 'audio')}
                          className="p-1 rounded-lg hover:bg-[var(--og-surface-2)] text-[var(--og-accent)] cursor-pointer"
                          title="Voice call"
                        >
                          <Phone className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void startWebRtcCall(m, 'video')}
                          className="p-1 rounded-lg hover:bg-[var(--og-surface-2)] text-[var(--og-accent)] cursor-pointer"
                          title="Video call"
                        >
                          <Video className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                </div>
              )}
              <p className="text-[11px] text-[var(--og-muted)]">
                Infrastructure note: Direct 1-to-1 WebRTC uses public STUN + NEXUS WebSocket signaling. Global multi-party video calls or restrictive corporate/cellular NAT traversal require an external TURN/SFU media server (e.g., LiveKit or Coturn).
              </p>
            </div>
          </div>
        </section>
      )}

      {/* MODULES 5, 6, 7: GLOBAL ROOMS, MEET & COLLABORATE, GLOBAL COMMUNITIES */}
      {(activeTab === 'rooms' || activeTab === 'collaborate' || activeTab === 'communities') && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[var(--og-text-strong)]">
                {activeTab === 'rooms'
                  ? 'Global Discussion Rooms'
                  : activeTab === 'collaborate'
                    ? 'Meet & Collaborate Sessions'
                    : 'Global Communities'}
              </h2>
              <p className="text-xs text-[var(--og-muted)]">
                {activeTab === 'rooms'
                  ? 'International topic-based rooms persisted in Cloud SQL with live WebSocket chat and instant translation.'
                  : activeTab === 'collaborate'
                    ? 'Structured collaboration workspaces for students, researchers, professionals, and creators with shared agendas.'
                    : 'Discover and launch international communities organized by country, language, and interest.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setCreateModalType(
                  activeTab === 'rooms'
                    ? 'global_room'
                    : activeTab === 'collaborate'
                      ? 'meet_collab'
                      : 'community'
                )
              }
              className="galaxy-btn-primary text-xs py-2 px-3.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                {activeTab === 'rooms'
                  ? 'Create Global Room'
                  : activeTab === 'collaborate'
                    ? 'Start Collab Session'
                    : 'Create Community'}
              </span>
            </button>
          </div>

          {(() => {
            const list =
              activeTab === 'rooms'
                ? globalRoomsList
                : activeTab === 'collaborate'
                  ? collabRoomsList
                  : communityRoomsList;

            if (list.length === 0) {
              return (
                <div className="galaxy-card p-10 text-center space-y-2">
                  <Hash className="w-7 h-7 text-[var(--og-accent)] mx-auto opacity-80" />
                  <h3 className="text-sm font-semibold text-[var(--og-text-strong)]">
                    No {activeTab === 'rooms' ? 'global rooms' : activeTab === 'collaborate' ? 'collaboration sessions' : 'global communities'} yet
                  </h3>
                  <p className="text-xs text-[var(--og-muted)]">
                    Launch the first real international space above — persisted in Cloud SQL for everyone to join.
                  </p>
                </div>
              );
            }

            return (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {list.map((r, idx) => (
                  <article
                    key={r.id}
                    className="galaxy-card overflow-hidden flex flex-col justify-between group hover:border-[var(--og-accent)]/60 transition-colors"
                  >
                    {/* YouTube-Style 16:9 Widescreen Luminous Stage Preview */}
                    <div
                      className="relative aspect-video w-full p-4 flex flex-col justify-between overflow-hidden"
                      style={{
                        background:
                          idx % 3 === 0
                            ? 'radial-gradient(circle at 22% 25%, rgba(56,189,248,0.42), rgba(15,23,42,0.96) 72%), linear-gradient(135deg, #0f172a, #1e1b4b)'
                            : idx % 3 === 1
                              ? 'radial-gradient(circle at 78% 25%, rgba(255,107,0,0.42), rgba(15,23,42,0.96) 72%), linear-gradient(135deg, #18181b, #312e81)'
                              : 'radial-gradient(circle at 50% 25%, rgba(16,185,129,0.38), rgba(15,23,42,0.96) 72%), linear-gradient(135deg, #090d16, #1e293b)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-bold tracking-wider uppercase">
                          <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                          LIVE · {roomCounts[`room:${r.id}`] ?? r.activeCount ?? 0}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-black/60 text-white text-[10px] font-mono uppercase">
                          {getLanguageLabel(r.language)}
                        </span>
                      </div>
                      <div className="space-y-0.5">
                        <p className="text-[11px] font-medium text-sky-300 truncate">{r.topic}</p>
                        <h3 className="font-display og-text-3d text-base font-bold text-white line-clamp-2">
                          {r.name}
                        </h3>
                      </div>
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-1.5">
                        <p className="text-[11px] text-[var(--og-muted)]">
                          {r.country} · Host: {r.creatorName}
                        </p>
                        {r.description && (
                          <p className="text-xs text-[var(--og-text)] leading-relaxed line-clamp-2">
                            {r.description}
                          </p>
                        )}
                        {r.agenda && (
                          <p className="text-[11px] text-[var(--og-muted)] bg-[var(--og-bg)] border border-[var(--og-border)] rounded-lg px-2.5 py-1.5 line-clamp-2">
                            Agenda: {r.agenda}
                          </p>
                        )}
                      </div>

                      <div className="pt-2 border-t border-[var(--og-border)] flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => void openChannel('room', `room:${r.id}`, r.name)}
                          className="flex-1 px-3 py-1.5 rounded-lg bg-[var(--og-accent)] hover:brightness-110 text-white text-xs font-semibold cursor-pointer text-center"
                        >
                          Join Stage &amp; Chat
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIntelRoomId(String(r.id));
                            setIntelTitle(`${r.name} — Summary`);
                            setActiveTab('intelligence');
                          }}
                          title="Summarize room with OMNARIS Meeting Intelligence"
                          className="p-1.5 rounded-lg bg-[var(--og-bg)] border border-[var(--og-border)] hover:border-[var(--og-accent)] text-[var(--og-accent)] cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            );
          })()}
        </section>
      )}

      {/* MODULE 8: MEETING INTELLIGENCE (OMNARIS) */}
      {activeTab === 'intelligence' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleGenerateMeetingIntelligence}
            className="lg:col-span-5 galaxy-card p-5 space-y-3.5"
          >
            <div>
              <h2 className="text-sm font-semibold text-[var(--og-text-strong)] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[var(--og-accent)]" />
                <span>OMNARIS Meeting Intelligence</span>
              </h2>
              <p className="text-xs text-[var(--og-muted)] mt-0.5">
                Optional AI summaries, key decisions, and action items from real room history or pasted meeting notes.
              </p>
            </div>
            <label className="block space-y-1 text-xs">
              <span className="text-[var(--og-muted)]">Source Room (optional)</span>
              <select
                value={intelRoomId}
                onChange={(e) => setIntelRoomId(e.target.value)}
                className="galaxy-input py-2 text-xs"
              >
                <option value="">Use pasted transcript below</option>
                {rooms.map((r) => (
                  <option key={r.id} value={String(r.id)}>
                    {r.name} ({r.topic})
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-xs">
              <span className="text-[var(--og-muted)]">Meeting Title</span>
              <input
                type="text"
                value={intelTitle}
                onChange={(e) => setIntelTitle(e.target.value)}
                placeholder="e.g., Global Robotics Sprint Review"
                className="galaxy-input py-2 text-xs"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="text-[var(--og-muted)]">Meeting Transcript / Notes</span>
              <textarea
                rows={6}
                value={intelTranscript}
                onChange={(e) => setIntelTranscript(e.target.value)}
                placeholder="Leave blank to analyze messages from the selected room, or paste discussion notes here..."
                className="w-full p-3 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] text-xs text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)] resize-none"
              />
            </label>
            <button
              type="submit"
              disabled={generatingIntel}
              className="w-full galaxy-btn-primary text-xs py-2.5 justify-center"
            >
              {generatingIntel ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>Generate Summary &amp; Action Items</span>
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            <h3 className="text-sm font-semibold text-[var(--og-text-strong)]">
              Saved Meeting Intelligence Reports ({meetingNotes.length})
            </h3>
            {meetingNotes.length === 0 ? (
              <div className="galaxy-card p-8 text-center text-xs text-[var(--og-muted)]">
                No meeting intelligence reports generated yet. Run OMNARIS on a room or meeting notes on the left.
              </div>
            ) : (
              meetingNotes.map((n) => (
                <article key={n.id} className="galaxy-card p-4 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-semibold text-[var(--og-text-strong)]">{n.title}</h4>
                    <span className="text-[11px] text-[var(--og-muted)]">
                      {n.authorName} · {new Date(n.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-[var(--og-text)] leading-relaxed">{n.summary}</p>
                  {n.decisions.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-[10px] uppercase tracking-wider text-[var(--og-muted)]">
                        Key Decisions
                      </p>
                      <ul className="list-disc pl-4 space-y-0.5 text-[var(--og-text)]">
                        {n.decisions.map((d, i) => (
                          <li key={i}>{d}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {n.actionItems.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-[10px] uppercase tracking-wider text-[var(--og-accent)]">
                        Action Items
                      </p>
                      <ul className="list-disc pl-4 space-y-0.5 text-[var(--og-text-strong)]">
                        {n.actionItems.map((a, i) => (
                          <li key={i}>{a}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </article>
              ))
            )}
          </div>
        </section>
      )}

      {/* Create Room / Session / Community Modal */}
      {createModalType && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create NEXUS Space"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60"
        >
          <form
            onSubmit={handleCreateRoom}
            className="w-full max-w-lg rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border-strong)] p-5 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--og-text-strong)]">
                {createModalType === 'global_room'
                  ? 'Create Global Discussion Room'
                  : createModalType === 'meet_collab'
                    ? 'Start Meet & Collaborate Session'
                    : 'Create Global Community'}
              </h3>
              <button
                type="button"
                onClick={() => setCreateModalType(null)}
                className="text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1 sm:col-span-2">
                <span className="text-[var(--og-muted)]">Name</span>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={roomNameDraft}
                  onChange={(e) => setRoomNameDraft(e.target.value)}
                  placeholder="e.g., Global Semiconductor & AI Hardware Builders"
                  className="galaxy-input py-2 text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--og-muted)]">Topic / Interest</span>
                <input
                  type="text"
                  value={roomTopicDraft}
                  onChange={(e) => setRoomTopicDraft(e.target.value)}
                  placeholder="e.g., Robotics, Climate, Startups"
                  className="galaxy-input py-2 text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--og-muted)]">Country / Region</span>
                <input
                  type="text"
                  value={roomCountryDraft}
                  onChange={(e) => setRoomCountryDraft(e.target.value)}
                  placeholder="Global, India, EU, Japan..."
                  className="galaxy-input py-2 text-xs"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="text-[var(--og-muted)]">Primary Language</span>
                <select
                  value={roomLangDraft}
                  onChange={(e) => setRoomLangDraft(e.target.value)}
                  className="galaxy-input py-2 text-xs"
                >
                  {NEXUS_SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.name} ({l.nativeName})
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="text-[var(--og-muted)]">Description</span>
                <textarea
                  rows={2}
                  value={roomDescDraft}
                  onChange={(e) => setRoomDescDraft(e.target.value)}
                  placeholder="What will people discuss or build together?"
                  className="w-full p-2.5 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] text-xs text-[var(--og-text-strong)] focus:outline-none resize-none"
                />
              </label>
              {createModalType === 'meet_collab' && (
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-[var(--og-muted)]">Session Agenda</span>
                  <input
                    type="text"
                    value={roomAgendaDraft}
                    onChange={(e) => setRoomAgendaDraft(e.target.value)}
                    placeholder="e.g., 15m intros, 30m prototype review, action items"
                    className="galaxy-input py-2 text-xs"
                  />
                </label>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCreateModalType(null)}
                className="galaxy-btn text-xs py-2 px-3.5"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingRoom || roomNameDraft.trim().length < 3}
                className="galaxy-btn-primary text-xs py-2 px-4"
              >
                {creatingRoom && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Create Space</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
