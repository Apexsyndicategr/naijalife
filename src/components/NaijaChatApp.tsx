/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Camera,
  MessageSquare,
  Flame,
  Send,
  Search,
  Check,
  CheckCheck,
  Eye,
  Star,
  UserPlus,
  Users,
  ShieldAlert,
  Ban,
  Crown,
  Clock,
  Image as ImageIcon,
  Film,
  X,
  Palette,
  RefreshCw,
  Mic,
  Square,
  Sparkles,
  CalendarClock,
  ShieldCheck,
} from 'lucide-react';
import { UserProfile } from '../types/game';
import { formatNaira, formatCAD } from '../utils/formatNaira';
import { ECONOMY_CONFIG } from '../config/economyConfig';
import { parseMinorString, majorToMinor } from '../utils/bigMoney';
import { getAuthBearerHeaders } from '../services/economyService';
import { realtimeClient } from '../services/realtimeClient';
import { resolveFirestoreRecipientByUsername } from '../services/firebaseAccountService';
import {
  safeFetchApiJson,
  staticCancelChatPlus,
  staticChatReact,
  staticChatRead,
  staticChatSend,
  staticCreateChatGroup,
  staticFriendRequest,
  staticFriendRespond,
  staticGetChatState,
  staticGetChatUsers,
  staticPostChatStory,
  staticReactChatStory,
  staticSubscribeChatPlus,
  staticToggleBlockChatUser,
  staticUpdateChatProfile,
  staticViewChatStory,
} from '../utils/staticApiFallback';

const NAIJA_TO_USD = 1 / 1450;
const NGN_TO_CAD = 1 / ECONOMY_CONFIG.cadToNgnRate;
const formatUSD = (amt: number) => `$${(amt || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export interface NaijaChatAppProps {
  userProfile?: UserProfile;
  moneyNGN?: number;
  currentStateId?: string;
  onUpdateMoney?: (deltaNGN: number, deltaUSD?: number) => void;
  onUpdateProfile?: (updatedProfile: UserProfile) => void;
  onClose?: () => void;
  triggerSound?: (type: 'coin' | 'stamp' | 'alert' | 'success') => void;
  onShowToast?: (msg: string) => void;
  onUnreadCountChange?: (count: number) => void;
}

interface ChatProfile {
  usernameLower: string;
  chatUsername: string;
  displayName: string;
  bio: string;
  avatarEmoji?: string;
  privacyMessages?: 'friends' | 'everyone';
  privacyStories?: 'friends' | 'everyone';
  isPlusActive?: boolean;
  plusExpiresAt?: number;
  plusAutoRenew?: boolean;
  plusCancelled?: boolean;
  plusNextBillingAt?: number;
  plusCustom?: {
    profileTheme: 'emerald' | 'gold' | 'obsidian' | 'lagos_jade';
    appIcon: 'classic' | 'emerald_crown' | 'obsidian_gold' | 'neon_jade';
    chatBackground: 'default' | 'lagos_night' | 'toronto_aurora' | 'emerald_grid';
    storyFrame: 'classic' | 'gold_halo' | 'emerald_pulse';
  };
  friends: string[];
  blockedUsers: string[];
  incomingRequests?: Array<{ from: string; createdAt: number }>;
  outgoingRequests?: Array<{ to: string; createdAt: number }>;
  streaks: Record<string, { days: number; lastInteracted: number }>;
}

interface DirectoryUser {
  username: string;
  usernameLower: string;
  displayName: string;
  bio: string;
  avatarEmoji?: string;
  isPlusActive?: boolean;
  chatScore?: number;
  online?: boolean;
}

interface ChatMessage {
  id: string;
  threadType: 'dm' | 'group';
  fromUser: string;
  toUser?: string;
  groupId?: string;
  text: string;
  mediaDataUrl?: string;
  mediaType?: 'image' | 'video' | 'voice';
  durationSecs?: number;
  filterUsed?: string;
  disappearSeconds: number;
  expiresAt?: number;
  replyToStoryId?: string;
  reactions: Array<{ user: string; emoji: string }>;
  deliveredTo: string[];
  readBy: string[];
  timestamp: number;
}

interface ChatGroup {
  id: string;
  name: string;
  members: string[];
  creator: string;
  createdAt: number;
}

interface ChatStory {
  id: string;
  author: string;
  authorDisplayName: string;
  caption: string;
  mediaDataUrl?: string;
  mediaType?: 'image' | 'video';
  audience: 'friends' | 'public';
  bgGradient?: string;
  storyStyle?: string;
  viewers: string[];
  reactions: Array<{ user: string; emoji: string }>;
  createdAt: number;
  expiresAt: number;
}

const WEEKLY_PLUS_NGN = 10000;

const CHAT_BG_STYLES: Record<string, { label: string; cls: string }> = {
  default: { label: 'Obsidian', cls: 'bg-zinc-950' },
  lagos_night: { label: 'Lagos Night', cls: 'bg-gradient-to-b from-emerald-950/60 via-zinc-950 to-black' },
  toronto_aurora: { label: 'Toronto Aurora', cls: 'bg-gradient-to-b from-cyan-950/50 via-zinc-950 to-indigo-950/40' },
  emerald_grid: { label: 'Emerald Royal', cls: 'bg-gradient-to-b from-emerald-950/50 via-zinc-950 to-amber-950/40' },
};

const TIMER_OPTIONS = [
  { sec: 0, label: 'Keep' },
  { sec: 10, label: '10s' },
  { sec: 60, label: '1m' },
  { sec: 86400, label: '24h' },
];

const CAMERA_FILTERS = [
  { id: 'None', css: 'none', canvasFilter: 'none' },
  { id: 'Lagos Neon', css: 'saturate(1.6) contrast(1.15)', canvasFilter: 'saturate(1.6) contrast(1.15)' },
  { id: 'Gold Glow', css: 'sepia(0.35) saturate(1.4) brightness(1.05)', canvasFilter: 'sepia(0.35) saturate(1.4) brightness(1.05)' },
  { id: 'Mono Noir', css: 'grayscale(1) contrast(1.25)', canvasFilter: 'grayscale(1) contrast(1.25)' },
];

function getNextSundayWatLabel(fromMs: number = Date.now()): string {
  const watOffset = 3600 * 1000;
  const wat = new Date(fromMs + watOffset);
  const dow = wat.getUTCDay();
  const days = dow === 0 ? 7 : 7 - dow;
  const target = new Date(Date.UTC(wat.getUTCFullYear(), wat.getUTCMonth(), wat.getUTCDate() + days, 0, 0, 0));
  return `${target.toLocaleDateString('en-NG', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })} · 12:00 AM WAT`;
}

export const NaijaChatApp: React.FC<NaijaChatAppProps> = ({
  userProfile,
  moneyNGN = 0,
  onUpdateProfile,
  triggerSound,
  onShowToast,
  onUnreadCountChange,
}) => {
  const myUsername = (userProfile?.username || '').toLowerCase().trim();

  const [tab, setTab] = useState<'chats' | 'stories' | 'friends' | 'profile' | 'plus'>('chats');
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<ChatProfile | null>(null);
  const [directory, setDirectory] = useState<DirectoryUser[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [groups, setGroups] = useState<ChatGroup[]>([]);
  const [stories, setStories] = useState<ChatStory[]>([]);
  const [onlineUsers, setOnlineUsers] = useState<string[]>([]);
  const [typingFrom, setTypingFrom] = useState<Record<string, number>>({});

  // Active thread state
  const [activeDm, setActiveDm] = useState<string | null>(null);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [composerText, setComposerText] = useState('');
  const [disappearSec, setDisappearSec] = useState<number>(0);
  const [mediaDataUrl, setMediaDataUrl] = useState<string>('');
  const [mediaType, setMediaType] = useState<'image' | 'video' | 'voice' | undefined>(undefined);
  const [voiceDurationSecs, setVoiceDurationSecs] = useState<number>(0);
  const [filterUsed, setFilterUsed] = useState<string>('None');

  // Voice Note Recorder state
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [recordingSecs, setRecordingSecs] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recTimerRef = useRef<number | null>(null);
  const recSecsRef = useRef<number>(0);

  // Live Camera Modal state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraTarget, setCameraTarget] = useState<'chat' | 'story'>('chat');
  const [cameraFilter, setCameraFilter] = useState(CAMERA_FILTERS[0]);
  const [cameraFallbackMode, setCameraFallbackMode] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);

  // Friend search & group modal
  const [searchQuery, setSearchQuery] = useState('');
  const [cloudSearchResult, setCloudSearchResult] = useState<DirectoryUser | null>(null);
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [groupNameInput, setGroupNameInput] = useState('');
  const [groupMemberChecks, setGroupMemberChecks] = useState<string[]>([]);

  // Story creation & viewing
  const [storyCaption, setStoryCaption] = useState('');
  const [storyAudience, setStoryAudience] = useState<'friends' | 'public'>('friends');
  const [storyMediaUrl, setStoryMediaUrl] = useState('');
  const [storyMediaType, setStoryMediaType] = useState<'image' | 'video' | undefined>(undefined);
  const [storyStyle, setStoryStyle] = useState<'classic' | 'gold_halo' | 'emerald_pulse'>('classic');
  const [viewingStory, setViewingStory] = useState<ChatStory | null>(null);
  const [storyReplyInput, setStoryReplyInput] = useState('');

  // Profile editor
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editEmoji, setEditEmoji] = useState('😎');
  const [editPrivacyMsg, setEditPrivacyMsg] = useState<'friends' | 'everyone'>('everyone');
  const [editPrivacyStory, setEditPrivacyStory] = useState<'friends' | 'everyone'>('everyone');

  // Naija Chat Plus Confirm Modal
  const [plusConfirmOpen, setPlusConfirmOpen] = useState(false);

  // Report modal
  const [reportTarget, setReportTarget] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [busyAction, setBusyAction] = useState(false);
  const typingCooldownRef = useRef<number>(0);

  const actorUsername = myUsername || 'citizen';

  const loadState = useCallback(
    async (quiet = false) => {
      if (!quiet) setLoading(true);
      try {
        const headers = await getAuthBearerHeaders();
        const [stateRes, usersRes] = await Promise.all([
          safeFetchApiJson<any>(`/api/naijachat/state?username=${encodeURIComponent(actorUsername)}`, { headers }),
          safeFetchApiJson<any>('/api/naijachat/users', { headers }),
        ]);

        const stateData = stateRes.apiAvailable
          ? stateRes.data
          : staticGetChatState(actorUsername, userProfile);
        const usersData = usersRes.apiAvailable
          ? usersRes.data
          : staticGetChatUsers(actorUsername, userProfile);

        if ((!stateRes.apiAvailable || stateRes.ok) && stateData?.success) {
          setProfile(stateData.profile || null);
          setMessages(Array.isArray(stateData.messages) ? stateData.messages : []);
          setStories(Array.isArray(stateData.stories) ? stateData.stories : []);
          setGroups(Array.isArray(stateData.groups) ? stateData.groups : []);
          setOnlineUsers(Array.isArray(stateData.onlineUsers) ? stateData.onlineUsers : []);

          if (stateData.renewalNotice) {
            onShowToast?.(stateData.renewalNotice);
          }

          if (stateData.account && userProfile && onUpdateProfile) {
            onUpdateProfile({
              ...userProfile,
              ngnKobo: stateData.account.ngnKobo,
              cadCents: stateData.account.cadCents,
              bankNaira: stateData.account.bankNaira,
              cashNaira: stateData.account.cashNaira ?? 0,
              bankCAD: stateData.account.bankCAD,
              isSnapPlus: Boolean(stateData.profile?.isPlusActive),
              snapPlusExpiresAt: stateData.profile?.plusExpiresAt || stateData.account.snapPlusExpiresAt,
              naijaChatPlusAutoRenew: stateData.profile?.plusAutoRenew,
              naijaChatPlusCancelled: stateData.profile?.plusCancelled,
              naijaChatPlusNextBillingAt: stateData.profile?.plusNextBillingAt,
              receipts: stateData.account.receipts || userProfile.receipts,
            });
          }

          if (stateData.profile && !editDisplayName) {
            setEditDisplayName(stateData.profile.displayName || actorUsername);
            setEditBio(stateData.profile.bio || '');
            setEditEmoji(stateData.profile.avatarEmoji || '😎');
            setEditPrivacyMsg(stateData.profile.privacyMessages || 'everyone');
            setEditPrivacyStory(stateData.profile.privacyStories === 'friends' ? 'friends' : 'everyone');
          }

          const unread = (stateData.messages || []).filter(
            (m: ChatMessage) => m.fromUser !== actorUsername && !(m.readBy || []).includes(actorUsername)
          ).length;
          onUnreadCountChange?.(unread);
        }

        if ((!usersRes.apiAvailable || usersRes.ok) && Array.isArray(usersData?.users)) {
          setDirectory(usersData.users);
        }
      } catch {
        const stateFallback = staticGetChatState(actorUsername, userProfile);
        const usersFallback = staticGetChatUsers(actorUsername, userProfile);
        setProfile(stateFallback.profile || null);
        setMessages(stateFallback.messages || []);
        setStories(stateFallback.stories || []);
        setGroups(stateFallback.groups || []);
        setOnlineUsers(stateFallback.onlineUsers || []);
        setDirectory(usersFallback.users || []);
      } finally {
        if (!quiet) setLoading(false);
      }
    },
    [editDisplayName, actorUsername, onUnreadCountChange, onShowToast, onUpdateProfile, userProfile]
  );

  useEffect(() => {
    loadState(false);
    const timer = window.setInterval(() => loadState(true), 8000);
    return () => window.clearInterval(timer);
  }, [loadState]);

  useEffect(() => {
    const unsub = realtimeClient.subscribe((evt) => {
      if (evt.type?.startsWith('naijachat:') || evt.type?.startsWith('snap:')) {
        loadState(true);
      } else if (evt.type === 'typing:start' && evt.fromUsername) {
        setTypingFrom((prev) => ({ ...prev, [String(evt.fromUsername).toLowerCase()]: Date.now() }));
      } else if (evt.type === 'typing:stop' && evt.fromUsername) {
        setTypingFrom((prev) => {
          const next = { ...prev };
          delete next[String(evt.fromUsername).toLowerCase()];
          return next;
        });
      } else if (evt.type === 'presence:update' && Array.isArray(evt.onlineUsers)) {
        setOnlineUsers(evt.onlineUsers);
      }
    });
    return () => unsub();
  }, [loadState]);

  // Mark active thread messages as read
  useEffect(() => {
    if (!activeDm && !activeGroupId) return;
    const peerOrGroupId = activeGroupId || activeDm || '';
    const isGroup = Boolean(activeGroupId);
    const markRead = async () => {
      try {
        const headers = await getAuthBearerHeaders();
        const res = await safeFetchApiJson<any>('/api/naijachat/read', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            username: actorUsername,
            peerOrGroupId,
            isGroup,
          }),
        });
        if (!res.apiAvailable) {
          staticChatRead(actorUsername, peerOrGroupId, isGroup);
        }
        loadState(true);
      } catch {
        // ignore
      }
    };
    markRead();
  }, [activeDm, activeGroupId, messages.length, actorUsername, loadState]);

  // Firestore handle fallback search if handle not yet in local directory
  useEffect(() => {
    const clean = searchQuery.trim().toLowerCase().replace(/^@/, '');
    if (!clean || clean === myUsername || directory.some((u) => u.usernameLower === clean)) {
      setCloudSearchResult(null);
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        const found = await resolveFirestoreRecipientByUsername(clean);
        if (found) {
          setCloudSearchResult({
            username: found.username,
            usernameLower: found.username.toLowerCase(),
            displayName: found.username,
            bio: 'Naija Life Citizen',
            avatarEmoji: '💬',
          });
        } else {
          setCloudSearchResult(null);
        }
      } catch {
        setCloudSearchResult(null);
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [searchQuery, directory, myUsername]);

  // Clean up camera/recorder on unmount
  useEffect(() => {
    return () => {
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (recTimerRef.current) window.clearInterval(recTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const stopCameraStream = () => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current = null;
    }
  };

  const openCamera = async (target: 'chat' | 'story') => {
    setCameraTarget(target);
    setCameraFallbackMode(false);
    setCameraOpen(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      cameraStreamRef.current = stream;
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setCameraFallbackMode(true);
    }
  };

  const captureCameraFrame = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 360;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!cameraFallbackMode && videoRef.current && videoRef.current.readyState >= 2) {
      ctx.filter = cameraFilter.canvasFilter;
      ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
    } else {
      // Stylized Emerald & Gold Naija Chat Studio Snap Card fallback
      const grad = ctx.createLinearGradient(0, 0, 480, 360);
      grad.addColorStop(0, '#064e3b');
      grad.addColorStop(0.55, '#0f172a');
      grad.addColorStop(1, '#78350f');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 480, 360);
      ctx.fillStyle = '#34d399';
      ctx.font = 'bold 24px monospace';
      ctx.fillText('NAIJA CHAT LIVE SNAP', 90, 155);
      ctx.fillStyle = '#fde047';
      ctx.font = '16px sans-serif';
      ctx.fillText(`@${myUsername} · ${cameraFilter.id} · ${new Date().toLocaleTimeString()}`, 85, 195);
    }

    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    if (cameraTarget === 'chat') {
      setMediaDataUrl(dataUrl);
      setMediaType('image');
      setFilterUsed(cameraFilter.id);
    } else {
      setStoryMediaUrl(dataUrl);
      setStoryMediaType('image');
    }
    stopCameraStream();
    setCameraOpen(false);
    triggerSound?.('stamp');
    onShowToast?.('Photo captured! Ready to send.');
  };

  const toggleVoiceRecording = async () => {
    if (isRecordingVoice) {
      if (recTimerRef.current) {
        window.clearInterval(recTimerRef.current);
        recTimerRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        mediaRecorderRef.current.stop();
      }
      setIsRecordingVoice(false);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      onShowToast?.('Voice recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recSecsRef.current = 0;
      setRecordingSecs(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size > 2 * 1024 * 1024) {
          onShowToast?.('Voice note too long (max 2MB).');
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            setMediaDataUrl(reader.result);
            setMediaType('voice');
            setVoiceDurationSecs(Math.max(1, recSecsRef.current));
            onShowToast?.(`Voice note recorded (${Math.max(1, recSecsRef.current)}s). Tap Send!`);
          }
        };
        reader.readAsDataURL(blob);
      };

      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecordingVoice(true);
      recTimerRef.current = window.setInterval(() => {
        recSecsRef.current += 1;
        setRecordingSecs(recSecsRef.current);
        if (recSecsRef.current >= 60 && mediaRecorderRef.current?.state === 'recording') {
          mediaRecorderRef.current.stop();
          setIsRecordingVoice(false);
          if (recTimerRef.current) window.clearInterval(recTimerRef.current);
        }
      }, 1000);
    } catch {
      onShowToast?.('Microphone permission denied. Allow mic access to send voice notes.');
      triggerSound?.('alert');
    }
  };

  const handleFilePick = (
    e: React.ChangeEvent<HTMLInputElement>,
    onDone: (dataUrl: string, kind: 'image' | 'video') => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      onShowToast?.('Media must be under 2 MB.');
      triggerSound?.('alert');
      return;
    }
    const kind: 'image' | 'video' = file.type.startsWith('video/') ? 'video' : 'image';
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onDone(reader.result, kind);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSendMessage = async () => {
    if (!composerText.trim() && !mediaDataUrl) return;
    if (!activeDm && !activeGroupId) return;
    setBusyAction(true);
    try {
      const headers = await getAuthBearerHeaders();
      const payload = {
        fromUsername: actorUsername,
        toUsername: activeDm || undefined,
        groupId: activeGroupId || undefined,
        text: composerText.trim(),
        mediaDataUrl: mediaDataUrl || undefined,
        mediaType,
        durationSecs: mediaType === 'voice' ? voiceDurationSecs : undefined,
        filterUsed,
        disappearSeconds: disappearSec,
      };
      const res = await safeFetchApiJson<any>('/api/naijachat/send', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      const data = res.apiAvailable ? res.data : staticChatSend(actorUsername, payload);
      if ((res.apiAvailable && !res.ok) || !data?.success) {
        onShowToast?.(data?.error || 'Could not send message.');
        triggerSound?.('alert');
        return;
      }
      setComposerText('');
      setMediaDataUrl('');
      setMediaType(undefined);
      setVoiceDurationSecs(0);
      setFilterUsed('None');
      if (activeDm) realtimeClient.sendTyping(activeDm, false);
      triggerSound?.('coin');
      loadState(true);
    } catch {
      onShowToast?.('Network error sending message.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleReactMessage = async (messageId: string, emoji: string) => {
    try {
      const headers = await getAuthBearerHeaders();
      const res = await safeFetchApiJson<any>('/api/naijachat/react', {
        method: 'POST',
        headers,
        body: JSON.stringify({ username: actorUsername, messageId, emoji }),
      });
      if (!res.apiAvailable) {
        staticChatReact(actorUsername, messageId, emoji);
      }
      loadState(true);
    } catch {
      // ignore
    }
  };

  const handleFriendRequest = async (toUsername: string) => {
    setBusyAction(true);
    try {
      const headers = await getAuthBearerHeaders();
      const res = await safeFetchApiJson<any>('/api/naijachat/friend-request', {
        method: 'POST',
        headers,
        body: JSON.stringify({ fromUsername: actorUsername, toUsername }),
      });
      const data = res.apiAvailable ? res.data : staticFriendRequest(actorUsername, toUsername);
      if ((res.apiAvailable && !res.ok) || !data?.success) {
        onShowToast?.(data?.error || 'Request failed.');
        triggerSound?.('alert');
        return;
      }
      onShowToast?.(`Friend request sent to @${toUsername}`);
      triggerSound?.('success');
      loadState(true);
    } finally {
      setBusyAction(false);
    }
  };

  const handleRespondRequest = async (requesterUsername: string, accept: boolean) => {
    setBusyAction(true);
    try {
      const headers = await getAuthBearerHeaders();
      const res = await safeFetchApiJson<any>('/api/naijachat/friend-respond', {
        method: 'POST',
        headers,
        body: JSON.stringify({ username: actorUsername, requesterUsername, accept }),
      });
      const data = res.apiAvailable ? res.data : staticFriendRespond(actorUsername, requesterUsername, accept);
      if ((!res.apiAvailable || res.ok) && data?.success) {
        onShowToast?.(accept ? 'Friend added!' : 'Request declined.');
        triggerSound?.(accept ? 'success' : 'coin');
        loadState(true);
      } else {
        onShowToast?.(data?.error || 'Failed to update request.');
      }
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreateGroup = async () => {
    if (!groupNameInput.trim() || groupMemberChecks.length === 0) {
      onShowToast?.('Enter a group name and select at least 1 friend.');
      return;
    }
    setBusyAction(true);
    try {
      const headers = await getAuthBearerHeaders();
      const res = await safeFetchApiJson<any>('/api/naijachat/groups', {
        method: 'POST',
        headers,
        body: JSON.stringify({ creator: actorUsername, name: groupNameInput.trim(), members: groupMemberChecks }),
      });
      const data = res.apiAvailable
        ? res.data
        : staticCreateChatGroup(actorUsername, groupNameInput.trim(), groupMemberChecks);
      if ((res.apiAvailable && !res.ok) || !data?.success) {
        onShowToast?.(data?.error || 'Group creation failed.');
        return;
      }
      setCreatingGroup(false);
      setGroupNameInput('');
      setGroupMemberChecks([]);
      setActiveDm(null);
      setActiveGroupId(data.group.id);
      triggerSound?.('success');
      loadState(true);
    } finally {
      setBusyAction(false);
    }
  };

  const handlePostStory = async () => {
    if (!storyCaption.trim() && !storyMediaUrl) {
      onShowToast?.('Add text or a photo/video for your 24h story.');
      return;
    }
    setBusyAction(true);
    try {
      const headers = await getAuthBearerHeaders();
      const payload = {
        username: actorUsername,
        caption: storyCaption.trim(),
        mediaDataUrl: storyMediaUrl || undefined,
        mediaType: storyMediaType,
        audience: (storyAudience === 'public' ? 'public' : 'friends') as 'friends' | 'public',
        storyStyle: isPlusActive ? storyStyle : 'classic',
      };
      const res = await safeFetchApiJson<any>('/api/naijachat/stories', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      const data = res.apiAvailable ? res.data : staticPostChatStory(actorUsername, payload);
      if ((res.apiAvailable && !res.ok) || !data?.success) {
        onShowToast?.(data?.error || 'Could not post story.');
        return;
      }
      setStoryCaption('');
      setStoryMediaUrl('');
      setStoryMediaType(undefined);
      onShowToast?.('24-hour Story posted!');
      triggerSound?.('success');
      loadState(true);
    } finally {
      setBusyAction(false);
    }
  };

  const handleOpenStory = async (st: ChatStory) => {
    setViewingStory(st);
    try {
      const headers = await getAuthBearerHeaders();
      const res = await safeFetchApiJson<any>('/api/naijachat/stories/view', {
        method: 'POST',
        headers,
        body: JSON.stringify({ username: actorUsername, storyId: st.id }),
      });
      if (!res.apiAvailable) {
        staticViewChatStory(actorUsername, st.id);
      }
      loadState(true);
    } catch {
      // ignore
    }
  };

  const handleReplyStory = async () => {
    if (!viewingStory || !storyReplyInput.trim()) return;
    setBusyAction(true);
    try {
      const headers = await getAuthBearerHeaders();
      const payload = {
        fromUsername: actorUsername,
        toUsername: viewingStory.author,
        text: `[Story Reply: "${viewingStory.caption.slice(0, 40)}"] ${storyReplyInput.trim()}`,
        replyToStoryId: viewingStory.id,
        disappearSeconds: 0,
      };
      const res = await safeFetchApiJson<any>('/api/naijachat/send', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      if (!res.apiAvailable) {
        staticChatSend(actorUsername, payload);
      }
      if (!res.apiAvailable || res.ok) {
        onShowToast?.(`Reply delivered to @${viewingStory.author}`);
        setStoryReplyInput('');
        triggerSound?.('coin');
        loadState(true);
      }
    } finally {
      setBusyAction(false);
    }
  };

  const handleSaveProfile = async () => {
    setBusyAction(true);
    try {
      const headers = await getAuthBearerHeaders();
      const patch = {
        username: actorUsername,
        displayName: editDisplayName.trim(),
        bio: editBio.trim(),
        avatarEmoji: editEmoji,
        privacyMessages: editPrivacyMsg,
        privacyStories: editPrivacyStory,
      };
      const res = await safeFetchApiJson<any>('/api/naijachat/profile', {
        method: 'POST',
        headers,
        body: JSON.stringify(patch),
      });
      const data = res.apiAvailable ? res.data : staticUpdateChatProfile(actorUsername, patch);
      if ((!res.apiAvailable || res.ok) && data?.profile) {
        setProfile(data.profile);
        onShowToast?.('Naija Chat profile updated!');
        triggerSound?.('success');
        loadState(true);
      } else {
        onShowToast?.(data?.error || 'Update failed.');
      }
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmPlusSubscription = async () => {
    const bal = parseMinorString(userProfile?.ngnKobo, moneyNGN);
    if (bal < majorToMinor(WEEKLY_PLUS_NGN)) {
      onShowToast?.(`Insufficient NGN balance. Need ${formatNaira(WEEKLY_PLUS_NGN)}.`);
      triggerSound?.('alert');
      setPlusConfirmOpen(false);
      return;
    }

    setBusyAction(true);
    try {
      const headers = await getAuthBearerHeaders();
      const res = await safeFetchApiJson<any>('/api/naijachat/plus', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          confirmed: true,
          requestId: `ncp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        }),
      });
      const data = res.apiAvailable ? res.data : staticSubscribeChatPlus(actorUsername, userProfile);
      if ((res.apiAvailable && !res.ok) || !data?.success) {
        onShowToast?.(data?.error || 'Subscription failed.');
        triggerSound?.('alert');
        return;
      }
      if (data.account && userProfile && onUpdateProfile) {
        onUpdateProfile({
          ...userProfile,
          ngnKobo: data.account.ngnKobo,
          cadCents: data.account.cadCents,
          bankNaira: data.account.bankNaira,
          cashNaira: data.account.cashNaira ?? 0,
          bankCAD: data.account.bankCAD,
          isSnapPlus: true,
          snapPlusExpiresAt: data.profile?.plusExpiresAt || data.account.snapPlusExpiresAt,
          naijaChatPlusAutoRenew: data.profile?.plusAutoRenew ?? true,
          naijaChatPlusCancelled: false,
          naijaChatPlusNextBillingAt: data.profile?.plusNextBillingAt,
          receipts: data.account.receipts || userProfile.receipts,
        });
      }
      setPlusConfirmOpen(false);
      onShowToast?.(data.message || 'Naija Chat Plus activated (₦10,000/week billed Sundays WAT)!');
      triggerSound?.('success');
      loadState(true);
    } finally {
      setBusyAction(false);
    }
  };

  const handleToggleCancelPlus = async (cancel: boolean) => {
    setBusyAction(true);
    try {
      const headers = await getAuthBearerHeaders();
      const res = await safeFetchApiJson<any>('/api/naijachat/plus/cancel', {
        method: 'POST',
        headers,
        body: JSON.stringify({ cancelled: cancel }),
      });
      const data = res.apiAvailable ? res.data : staticCancelChatPlus(actorUsername, cancel);
      if ((!res.apiAvailable || res.ok) && data?.success) {
        if (userProfile && onUpdateProfile) {
          onUpdateProfile({
            ...userProfile,
            naijaChatPlusAutoRenew: !cancel,
            naijaChatPlusCancelled: cancel,
          });
        }
        onShowToast?.(data.message || (cancel ? 'Auto-renewal cancelled.' : 'Sunday auto-renewal resumed.'));
        triggerSound?.('stamp');
        loadState(true);
      } else {
        onShowToast?.(data?.error || 'Could not update subscription preference.');
      }
    } finally {
      setBusyAction(false);
    }
  };

  const handleToggleBlock = async (targetUsername: string, currentlyBlocked: boolean) => {
    const headers = await getAuthBearerHeaders();
    const res = await safeFetchApiJson<any>('/api/naijachat/block', {
      method: 'POST',
      headers,
      body: JSON.stringify({ username: actorUsername, targetUsername, block: !currentlyBlocked }),
    });
    if (!res.apiAvailable) {
      staticToggleBlockChatUser(actorUsername, targetUsername, !currentlyBlocked);
    }
    if (!res.apiAvailable || res.ok) {
      onShowToast?.(!currentlyBlocked ? `Blocked @${targetUsername}` : `Unblocked @${targetUsername}`);
      if (!currentlyBlocked && activeDm === targetUsername) setActiveDm(null);
      loadState(true);
    }
  };

  const handleSubmitReport = async () => {
    if (!reportTarget || !reportReason.trim()) return;
    const headers = await getAuthBearerHeaders();
    const res = await safeFetchApiJson<any>('/api/naijachat/report', {
      method: 'POST',
      headers,
      body: JSON.stringify({ username: actorUsername, targetUsername: reportTarget, reason: reportReason.trim() }),
    });
    if (!res.apiAvailable || res.ok) {
      onShowToast?.(`Report submitted against @${reportTarget} to moderation.`);
      setReportTarget(null);
      setReportReason('');
    }
  };

  const incomingRequests = profile?.incomingRequests || [];
  const outgoingRequests = profile?.outgoingRequests || [];
  const isPlusActive = Boolean(profile?.isPlusActive && profile?.plusExpiresAt && profile.plusExpiresAt > Date.now());
  const nextSundayText = getNextSundayWatLabel();
  const weeklyUsdEq = Number((WEEKLY_PLUS_NGN * NAIJA_TO_USD).toFixed(2));
  const weeklyCadEq = Number((WEEKLY_PLUS_NGN * NGN_TO_CAD).toFixed(2));

  const threadMessages = useMemo(() => {
    if (activeGroupId) {
      return [...messages].filter((m) => m.groupId === activeGroupId).sort((a, b) => a.timestamp - b.timestamp);
    }
    if (activeDm) {
      return [...messages]
        .filter(
          (m) =>
            m.threadType !== 'group' &&
            ((m.fromUser === myUsername && m.toUser === activeDm) ||
              (m.fromUser === activeDm && m.toUser === myUsername))
        )
        .sort((a, b) => a.timestamp - b.timestamp);
    }
    return [];
  }, [messages, activeDm, activeGroupId, myUsername]);

  const filteredDirectory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase().replace(/^@/, '');
    const list = directory.filter((u) => {
      if (u.usernameLower === myUsername) return false;
      if (!q) return true;
      return u.usernameLower.includes(q) || (u.displayName || '').toLowerCase().includes(q);
    });
    if (cloudSearchResult && !list.some((u) => u.usernameLower === cloudSearchResult.usernameLower)) {
      return [cloudSearchResult, ...list];
    }
    return list;
  }, [directory, searchQuery, myUsername, cloudSearchResult]);

  const isPeerTyping = activeDm && typingFrom[activeDm] && Date.now() - typingFrom[activeDm] < 5000;
  const activeBgKey = profile?.plusCustom?.chatBackground || 'default';
  const chatBgClass = (CHAT_BG_STYLES[activeBgKey] || CHAT_BG_STYLES.default).cls;

  if (loading && !profile) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-zinc-400 gap-2">
        <RefreshCw className="w-6 h-6 animate-spin text-emerald-400" />
        <span className="text-xs font-mono">Loading Naija Chat Social Network...</span>
      </div>
    );
  }

  // Active Chat / Group Thread View
  if (activeDm || activeGroupId) {
    const activeGroup = groups.find((g) => g.id === activeGroupId);
    const peerProfile = directory.find((u) => u.usernameLower === activeDm);
    const peerOnline = activeDm ? onlineUsers.includes(activeDm) : false;
    const streakCount = activeDm ? profile?.streaks?.[activeDm]?.days || 0 : 0;
    const isPeerBlocked = activeDm ? (profile?.blockedUsers || []).includes(activeDm) : false;

    return (
      <div className={`flex flex-col h-[525px] -mx-1 rounded-2xl border border-emerald-500/30 overflow-hidden ${chatBgClass}`}>
        <div className="p-3 bg-zinc-900/95 border-b border-zinc-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                setActiveDm(null);
                setActiveGroupId(null);
              }}
              className="px-2 py-1 rounded-lg bg-zinc-800 text-zinc-200 text-xs font-bold cursor-pointer"
            >
              Back
            </button>
            <div className="min-w-0">
              <div className="text-xs font-black text-white flex items-center gap-1.5 truncate">
                <span>{activeGroup ? activeGroup.name : peerProfile?.displayName || `@${activeDm}`}</span>
                {activeDm && peerOnline && <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />}
                {streakCount > 0 && (
                  <span className="text-[10px] text-amber-400 font-mono flex items-center gap-0.5">
                    <Flame className="w-3 h-3" /> {streakCount}
                  </span>
                )}
              </div>
              <div className="text-[10px] text-zinc-400 font-mono">
                {activeGroup
                  ? `${activeGroup.members.length} members`
                  : isPeerTyping
                  ? 'typing...'
                  : peerOnline
                  ? 'Online now'
                  : `@${activeDm}`}
              </div>
            </div>
          </div>

          {activeDm && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleToggleBlock(activeDm, isPeerBlocked)}
                className="p-1.5 rounded-lg bg-zinc-800 hover:bg-rose-900/60 text-zinc-300 hover:text-rose-300 cursor-pointer"
                title={isPeerBlocked ? 'Unblock User' : 'Block User'}
              >
                <Ban className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setReportTarget(activeDm)}
                className="p-1.5 rounded-lg bg-zinc-800 hover:bg-amber-900/60 text-zinc-300 hover:text-amber-300 cursor-pointer"
                title="Report User"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Messages stream */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5 scrollbar-none">
          {threadMessages.length === 0 ? (
            <div className="text-center py-12 text-xs text-zinc-500">
              No messages yet. Say hello, capture a live photo, or send a voice note!
            </div>
          ) : (
            threadMessages.map((m) => {
              const isMe = m.fromUser === myUsername;
              const isReadByPeer = activeDm ? (m.readBy || []).includes(activeDm) : (m.readBy || []).length > 1;
              return (
                <div key={m.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                  {!isMe && activeGroupId && (
                    <span className="text-[9px] text-emerald-300 font-mono mb-0.5">@{m.fromUser}</span>
                  )}
                  <div
                    className={`max-w-[82%] rounded-2xl p-2.5 text-xs space-y-1.5 ${
                      isMe
                        ? 'bg-emerald-600 text-white rounded-br-sm'
                        : 'bg-zinc-800 text-zinc-100 rounded-bl-sm border border-zinc-700'
                    }`}
                  >
                    {m.mediaDataUrl && m.mediaType === 'image' && (
                      <div className="space-y-1">
                        <img src={m.mediaDataUrl} alt="Chat media" className="rounded-xl max-h-44 object-cover w-full" />
                        {m.filterUsed && m.filterUsed !== 'None' && (
                          <span className="text-[9px] font-mono text-amber-200 block">Filter: {m.filterUsed}</span>
                        )}
                      </div>
                    )}
                    {m.mediaDataUrl && m.mediaType === 'video' && (
                      <video src={m.mediaDataUrl} controls className="rounded-xl max-h-44 w-full" />
                    )}
                    {m.mediaDataUrl && m.mediaType === 'voice' && (
                      <div className="space-y-1">
                        <div className="text-[10px] font-mono text-emerald-200 flex items-center gap-1">
                          <Mic className="w-3 h-3" /> Voice Note ({m.durationSecs || 1}s)
                        </div>
                        <audio src={m.mediaDataUrl} controls className="w-48 h-8" />
                      </div>
                    )}
                    {m.text && <p className="leading-relaxed break-words">{m.text}</p>}
                    <div className="flex items-center justify-between gap-2 text-[9px] opacity-80 font-mono">
                      <span className="flex items-center gap-1">
                        {m.disappearSeconds > 0 && (
                          <span className="inline-flex items-center gap-0.5 text-amber-200">
                            <Clock className="w-2.5 h-2.5" />
                            {m.disappearSeconds}s
                          </span>
                        )}
                      </span>
                      <span className="flex items-center gap-1">
                        {new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        {isMe && (isReadByPeer ? <CheckCheck className="w-3 h-3 text-sky-200" /> : <Check className="w-3 h-3" />)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 mt-0.5">
                    {['🔥', '❤️', '😂'].map((em) => {
                      const count = (m.reactions || []).filter((r) => r.emoji === em).length;
                      return (
                        <button
                          key={em}
                          type="button"
                          onClick={() => handleReactMessage(m.id, em)}
                          className={`px-1.5 py-0.5 rounded-full text-[9px] cursor-pointer transition-all ${
                            count > 0
                              ? 'bg-zinc-800 border border-emerald-400/50 text-white'
                              : 'opacity-40 hover:opacity-100 text-zinc-400'
                          }`}
                        >
                          {em} {count > 0 ? count : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Media attachment preview & Disappear timer picker */}
        <div className="px-2.5 py-1.5 bg-zinc-900/90 border-t border-zinc-800 flex items-center justify-between gap-2 text-[10px]">
          <div className="flex items-center gap-1">
            <Clock className="w-3 h-3 text-emerald-400" />
            {TIMER_OPTIONS.map((opt) => (
              <button
                key={opt.sec}
                type="button"
                onClick={() => setDisappearSec(opt.sec)}
                className={`px-1.5 py-0.5 rounded-md font-bold cursor-pointer ${
                  disappearSec === opt.sec ? 'bg-emerald-500 text-black' : 'bg-zinc-800 text-zinc-400'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {isRecordingVoice && (
            <span className="text-rose-400 font-mono font-bold animate-pulse">REC {recordingSecs}s...</span>
          )}
          {mediaDataUrl && !isRecordingVoice && (
            <button
              type="button"
              onClick={() => {
                setMediaDataUrl('');
                setMediaType(undefined);
              }}
              className="text-rose-400 font-bold flex items-center gap-0.5 cursor-pointer"
            >
              <X className="w-3 h-3" /> Remove {mediaType}
            </button>
          )}
        </div>

        {/* Composer */}
        <div className="p-2 bg-zinc-950 border-t border-zinc-800 flex items-center gap-1">
          <button
            type="button"
            onClick={() => openCamera('chat')}
            title="Live Camera Snap"
            className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-emerald-300 cursor-pointer"
          >
            <Camera className="w-4 h-4" />
          </button>
          <label className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 cursor-pointer" title="Upload Photo or Video">
            <ImageIcon className="w-4 h-4" />
            <input
              type="file"
              accept="image/*,video/*"
              className="hidden"
              onChange={(e) =>
                handleFilePick(e, (url, kind) => {
                  setMediaDataUrl(url);
                  setMediaType(kind);
                })
              }
            />
          </label>
          <button
            type="button"
            onClick={toggleVoiceRecording}
            title={isRecordingVoice ? 'Stop Recording' : 'Record Voice Note'}
            className={`p-2 rounded-xl border cursor-pointer ${
              isRecordingVoice
                ? 'bg-rose-600 border-rose-400 text-white animate-pulse'
                : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-700 text-amber-300'
            }`}
          >
            {isRecordingVoice ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
          <input
            type="text"
            value={composerText}
            onChange={(e) => {
              setComposerText(e.target.value);
              if (activeDm && Date.now() - typingCooldownRef.current > 2000) {
                typingCooldownRef.current = Date.now();
                realtimeClient.sendTyping(activeDm, true);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSendMessage();
            }}
            placeholder={disappearSec > 0 ? `Disappearing (${disappearSec}s)...` : 'Message Naija Chat...'}
            className="flex-1 bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-2 text-xs text-white min-w-0"
          />
          <button
            type="button"
            disabled={busyAction}
            onClick={handleSendMessage}
            className="px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-black text-xs cursor-pointer"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>

        {/* Live Camera Modal */}
        {cameraOpen && (
          <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4">
            <div className="w-full max-w-xs bg-zinc-950 border border-emerald-500/40 rounded-2xl p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-emerald-300 flex items-center gap-1.5">
                  <Camera className="w-4 h-4" /> Naija Chat Camera
                </span>
                <button
                  type="button"
                  onClick={() => {
                    stopCameraStream();
                    setCameraOpen(false);
                  }}
                  className="p-1 rounded-lg bg-zinc-900 text-zinc-400 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="rounded-xl overflow-hidden bg-zinc-900 border border-zinc-800 h-48 flex items-center justify-center">
                {cameraFallbackMode ? (
                  <div className="text-center p-4 space-y-1">
                    <Sparkles className="w-7 h-7 text-emerald-400 mx-auto" />
                    <div className="text-xs font-bold text-white">Studio Snapshot Mode</div>
                    <div className="text-[10px] text-zinc-400">Live camera unavailable; capture stylized card with filter.</div>
                  </div>
                ) : (
                  <video ref={videoRef} autoPlay playsInline muted style={{ filter: cameraFilter.css }} className="w-full h-full object-cover" />
                )}
              </div>
              <div className="flex gap-1 overflow-x-auto pb-1">
                {CAMERA_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setCameraFilter(f)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold shrink-0 cursor-pointer ${
                      cameraFilter.id === f.id ? 'bg-emerald-500 text-black' : 'bg-zinc-900 text-zinc-300'
                    }`}
                  >
                    {f.id}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={captureCameraFrame}
                className="w-full py-2.5 rounded-xl bg-emerald-500 text-black font-black text-xs cursor-pointer"
              >
                Capture Photo
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Naija Chat Top Banner */}
      <div className="p-3 rounded-2xl bg-gradient-to-r from-emerald-950/90 via-zinc-900 to-zinc-950 border border-emerald-500/40 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-700 border border-emerald-300/60 flex items-center justify-center text-xl shadow">
            {profile?.avatarEmoji || '💬'}
          </div>
          <div>
            <div className="text-xs font-black text-white flex items-center gap-1.5">
              <span>{profile?.displayName || `@${myUsername}`}</span>
              {isPlusActive && (
                <span className="px-1.5 py-0.5 rounded bg-gradient-to-r from-emerald-400 to-amber-300 text-black text-[9px] font-black">
                  PLUS
                </span>
              )}
            </div>
            <div className="text-[10px] text-zinc-400 font-mono">
              @{myUsername} · {(profile?.friends || []).length} Friends
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setTab('plus')}
          className={`px-2.5 py-1.5 rounded-xl text-[10px] font-black cursor-pointer flex items-center gap-1 ${
            isPlusActive
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50'
              : 'bg-gradient-to-r from-emerald-400 to-amber-400 text-black'
          }`}
        >
          <Crown className="w-3.5 h-3.5" />
          <span>{isPlusActive ? 'Plus Active' : 'Chat Plus'}</span>
        </button>
      </div>

      {/* Navigation Tabs */}
      <div className="grid grid-cols-5 gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800 text-[10px] font-bold">
        {[
          { id: 'chats', label: 'Chats' },
          { id: 'stories', label: 'Stories' },
          { id: 'friends', label: `Friends${incomingRequests.length ? ` (${incomingRequests.length})` : ''}` },
          { id: 'profile', label: 'Profile' },
          { id: 'plus', label: 'Plus' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as any)}
            className={`py-1.5 rounded-lg cursor-pointer transition-all ${
              tab === t.id ? 'bg-emerald-500 text-black font-black' : 'text-zinc-400 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: CHATS & GROUPS */}
      {tab === 'chats' && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase text-zinc-400 font-bold">Direct &amp; Group Chats</span>
            <button
              type="button"
              onClick={() => setCreatingGroup((v) => !v)}
              className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-700 text-emerald-300 text-[10px] font-bold cursor-pointer flex items-center gap-1"
            >
              <Users className="w-3 h-3" />
              <span>New Group</span>
            </button>
          </div>

          {creatingGroup && (
            <div className="p-3 rounded-2xl bg-zinc-950 border border-emerald-500/40 space-y-2">
              <input
                type="text"
                value={groupNameInput}
                onChange={(e) => setGroupNameInput(e.target.value)}
                placeholder="Group Chat Name..."
                className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-1.5 text-xs text-white"
              />
              <div className="flex flex-wrap gap-1.5">
                {directory
                  .filter((u) => u.usernameLower !== myUsername)
                  .map((u) => {
                    const selected = groupMemberChecks.includes(u.usernameLower);
                    return (
                      <button
                        key={u.usernameLower}
                        type="button"
                        onClick={() =>
                          setGroupMemberChecks((prev) =>
                            prev.includes(u.usernameLower)
                              ? prev.filter((x) => x !== u.usernameLower)
                              : [...prev, u.usernameLower]
                          )
                        }
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer border ${
                          selected ? 'bg-emerald-500 text-black border-emerald-400' : 'bg-zinc-900 text-zinc-300 border-zinc-700'
                        }`}
                      >
                        @{u.usernameLower}
                      </button>
                    );
                  })}
              </div>
              <button
                type="button"
                onClick={handleCreateGroup}
                className="w-full py-2 rounded-xl bg-emerald-500 text-black font-black text-xs cursor-pointer"
              >
                Create Group Chat
              </button>
            </div>
          )}

          {groups.map((g) => (
            <div
              key={g.id}
              onClick={() => {
                setActiveDm(null);
                setActiveGroupId(g.id);
              }}
              className="p-3 rounded-2xl bg-zinc-950/90 border border-zinc-800 hover:border-emerald-400/50 flex items-center justify-between cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-emerald-600/25 border border-emerald-400/40 flex items-center justify-center">
                  <Users className="w-4 h-4 text-emerald-300" />
                </div>
                <div>
                  <div className="text-xs font-black text-white">{g.name}</div>
                  <div className="text-[10px] text-zinc-400 font-mono">{g.members.length} members</div>
                </div>
              </div>
              <MessageSquare className="w-4 h-4 text-emerald-400" />
            </div>
          ))}

          {directory
            .filter((u) => u.usernameLower !== myUsername && !(profile?.blockedUsers || []).includes(u.usernameLower))
            .filter(
              (u) =>
                (profile?.friends || []).includes(u.usernameLower) ||
                messages.some((m) => m.fromUser === u.usernameLower || m.toUser === u.usernameLower) ||
                directory.length <= 8
            )
            .map((u) => {
              const unread = messages.filter(
                (m) => m.fromUser === u.usernameLower && m.toUser === myUsername && !(m.readBy || []).includes(myUsername)
              ).length;
              const lastMsg = messages.find(
                (m) =>
                  m.threadType !== 'group' &&
                  ((m.fromUser === u.usernameLower && m.toUser === myUsername) ||
                    (m.fromUser === myUsername && m.toUser === u.usernameLower))
              );
              const isOnline = onlineUsers.includes(u.usernameLower);
              const streakDays = profile?.streaks?.[u.usernameLower]?.days || 0;
              return (
                <div
                  key={u.usernameLower}
                  onClick={() => {
                    setActiveGroupId(null);
                    setActiveDm(u.usernameLower);
                  }}
                  className="p-3 rounded-2xl bg-zinc-950/90 border border-zinc-800 hover:border-emerald-400/50 flex items-center justify-between cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="relative w-10 h-10 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center text-lg shrink-0">
                      {u.avatarEmoji || '😎'}
                      {isOnline && (
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-zinc-950 absolute bottom-0 right-0" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-black text-white flex items-center gap-1.5">
                        <span className="truncate">{u.displayName || u.username}</span>
                        {u.isPlusActive && <Star className="w-3 h-3 text-amber-400 fill-amber-400 shrink-0" />}
                        {streakDays > 0 && <span className="text-[10px] text-amber-400 font-mono">🔥{streakDays}</span>}
                      </div>
                      <div className="text-[10px] text-zinc-400 truncate">
                        {lastMsg
                          ? lastMsg.mediaType === 'voice'
                            ? 'Sent a voice note'
                            : lastMsg.mediaType
                            ? `Sent a ${lastMsg.mediaType}`
                            : lastMsg.text
                          : `@${u.usernameLower} · Tap to chat`}
                      </div>
                    </div>
                  </div>
                  {unread > 0 ? (
                    <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black">{unread}</span>
                  ) : (
                    <Camera className="w-4 h-4 text-emerald-400/70" />
                  )}
                </div>
              );
            })}
        </div>
      )}

      {/* TAB 2: 24H STORIES */}
      {tab === 'stories' && (
        <div className="space-y-3">
          <div className="p-3 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-emerald-300">Post 24-Hour Story</span>
              <select
                value={storyAudience}
                onChange={(e) => setStoryAudience(e.target.value as 'friends' | 'public')}
                className="bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1 text-[10px] text-white"
              >
                <option value="friends">Friends Only</option>
                <option value="public">Public Story</option>
              </select>
            </div>
            <input
              type="text"
              value={storyCaption}
              onChange={(e) => setStoryCaption(e.target.value)}
              placeholder="Share what's happening in Nigeria or Canada..."
              className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white"
            />
            <div className="flex items-center justify-between gap-1.5 flex-wrap">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openCamera('story')}
                  className="px-2.5 py-1.5 rounded-xl bg-zinc-900 border border-zinc-700 text-[10px] font-bold text-emerald-300 cursor-pointer flex items-center gap-1"
                >
                  <Camera className="w-3.5 h-3.5" /> Camera
                </button>
                <label className="px-2.5 py-1.5 rounded-xl bg-zinc-900 border border-zinc-700 text-[10px] font-bold text-zinc-300 cursor-pointer flex items-center gap-1">
                  <Film className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{storyMediaUrl ? `Attached (${storyMediaType})` : 'Upload'}</span>
                  <input
                    type="file"
                    accept="image/*,video/*"
                    className="hidden"
                    onChange={(e) =>
                      handleFilePick(e, (url, kind) => {
                        setStoryMediaUrl(url);
                        setStoryMediaType(kind);
                      })
                    }
                  />
                </label>
              </div>
              {isPlusActive && (
                <select
                  value={storyStyle}
                  onChange={(e) => setStoryStyle(e.target.value as any)}
                  className="bg-zinc-900 border border-amber-500/40 rounded-lg px-2 py-1 text-[10px] text-amber-300"
                >
                  <option value="classic">Standard Frame</option>
                  <option value="gold_halo">Plus Gold Frame</option>
                  <option value="emerald_pulse">Plus Emerald Frame</option>
                </select>
              )}
              <button
                type="button"
                disabled={busyAction}
                onClick={handlePostStory}
                className="px-3.5 py-1.5 rounded-xl bg-emerald-500 text-black font-black text-xs cursor-pointer"
              >
                Post Story
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {stories.length === 0 ? (
              <div className="p-6 text-center text-xs text-zinc-500 rounded-2xl bg-zinc-950 border border-zinc-800">
                No active stories right now. Post the first 24h story!
              </div>
            ) : (
              stories.map((st) => (
                <div
                  key={st.id}
                  onClick={() => handleOpenStory(st)}
                  className={`p-3 rounded-2xl bg-zinc-950 border cursor-pointer transition-all flex items-center justify-between ${
                    st.storyStyle === 'gold_halo'
                      ? 'border-amber-400 shadow-[0_0_15px_rgba(251,191,36,0.2)]'
                      : st.storyStyle === 'emerald_pulse'
                      ? 'border-emerald-400 shadow-[0_0_15px_rgba(52,211,153,0.18)]'
                      : 'border-zinc-800 hover:border-emerald-400/50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-black text-white flex items-center gap-1.5">
                      <span>{st.authorDisplayName}</span>
                      <span className="text-[9px] text-zinc-400 font-mono uppercase px-1.5 py-0.5 rounded bg-zinc-900">
                        {st.audience}
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-300 truncate mt-0.5">
                      {st.caption || `(${st.mediaType} story)`}
                    </div>
                  </div>
                  <div className="text-right shrink-0 text-[10px] text-zinc-400 font-mono flex items-center gap-1">
                    <Eye className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{st.viewers.length}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: FRIENDS & DIRECTORY */}
      {tab === 'friends' && (
        <div className="space-y-3">
          {incomingRequests.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-[10px] font-mono uppercase text-amber-300 font-bold">Pending Friend Requests</span>
              {incomingRequests.map((req) => (
                <div key={req.from} className="p-2.5 rounded-xl bg-zinc-950 border border-amber-500/40 flex items-center justify-between">
                  <span className="text-xs font-bold text-white">@{req.from}</span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleRespondRequest(req.from, true)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-500 text-black font-black text-[10px] cursor-pointer"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRespondRequest(req.from, false)}
                      className="px-2.5 py-1 rounded-lg bg-zinc-800 text-zinc-300 font-bold text-[10px] cursor-pointer"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search citizens by @username or display name..."
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl pl-8 pr-3 py-2 text-xs text-white"
            />
          </div>

          <div className="space-y-2 max-h-72 overflow-y-auto scrollbar-none">
            {filteredDirectory.map((u) => {
              const isFriend = (profile?.friends || []).includes(u.usernameLower);
              const isBlocked = (profile?.blockedUsers || []).includes(u.usernameLower);
              const hasOutgoing = outgoingRequests.some((r) => r.to === u.usernameLower);
              return (
                <div key={u.usernameLower} className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-lg">{u.avatarEmoji || '😎'}</span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{u.displayName}</div>
                      <div className="text-[10px] text-zinc-400 font-mono">@{u.usernameLower}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {isFriend ? (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveDm(u.usernameLower);
                          setTab('chats');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-bold cursor-pointer"
                      >
                        Message
                      </button>
                    ) : hasOutgoing ? (
                      <span className="px-2 py-1 rounded-lg bg-zinc-900 text-zinc-400 text-[10px]">Requested</span>
                    ) : !isBlocked ? (
                      <button
                        type="button"
                        onClick={() => handleFriendRequest(u.usernameLower)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500 text-black font-black text-[10px] cursor-pointer flex items-center gap-1"
                      >
                        <UserPlus className="w-3 h-3" /> Add
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => handleToggleBlock(u.usernameLower, isBlocked)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                        isBlocked ? 'bg-rose-600 text-white' : 'bg-zinc-900 text-zinc-400'
                      }`}
                    >
                      {isBlocked ? 'Unblock' : 'Block'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: PROFILE & PRIVACY */}
      {tab === 'profile' && (
        <div className="p-3.5 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-3">
          <h4 className="text-xs font-black text-white">Naija Chat Profile &amp; Privacy Settings</h4>
          <div className="space-y-1">
            <label className="text-[10px] font-mono text-zinc-400 uppercase">Display Name</label>
            <input
              type="text"
              value={editDisplayName}
              onChange={(e) => setEditDisplayName(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-1.5 text-xs text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-mono text-zinc-400 uppercase">Bio</label>
            <input
              type="text"
              value={editBio}
              onChange={(e) => setEditBio(e.target.value)}
              placeholder="Write your bio..."
              className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-1.5 text-xs text-white"
            />
          </div>
          <div className="flex items-center gap-2">
            {['😎', '🦁', '👑', '🚀', '💎', '💬'].map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => setEditEmoji(em)}
                className={`w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer border ${
                  editEmoji === em ? 'bg-emerald-500/20 border-emerald-400' : 'bg-zinc-900 border-zinc-700'
                }`}
              >
                {em}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2 text-[10px]">
            <div>
              <label className="text-zinc-400 block mb-1">Who can message me</label>
              <select
                value={editPrivacyMsg}
                onChange={(e) => setEditPrivacyMsg(e.target.value as 'friends' | 'everyone')}
                className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1.5 text-white"
              >
                <option value="everyone">Everyone</option>
                <option value="friends">Friends Only</option>
              </select>
            </div>
            <div>
              <label className="text-zinc-400 block mb-1">Story Visibility</label>
              <select
                value={editPrivacyStory}
                onChange={(e) => setEditPrivacyStory(e.target.value as 'friends' | 'everyone')}
                className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1.5 text-white"
              >
                <option value="everyone">Everyone</option>
                <option value="friends">Friends Only</option>
              </select>
            </div>
          </div>
          <button
            type="button"
            disabled={busyAction}
            onClick={handleSaveProfile}
            className="w-full py-2.5 rounded-xl bg-emerald-500 text-black font-black text-xs cursor-pointer"
          >
            Save Profile &amp; Privacy
          </button>
        </div>
      )}

      {/* TAB 5: NAIJA CHAT PLUS (₦10,000 / WEEK BILLED EVERY SUNDAY WAT) */}
      {tab === 'plus' && (
        <div className="space-y-3">
          <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-500/20 via-zinc-950 to-black border border-emerald-400/50 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Crown className="w-5 h-5 text-amber-400" />
                <h4 className="text-sm font-black text-emerald-200">Naija Chat Plus</h4>
              </div>
              {isPlusActive && profile?.plusExpiresAt && (
                <span className="text-[10px] font-mono text-emerald-300">
                  Active until {new Date(profile.plusExpiresAt).toLocaleDateString()}
                </span>
              )}
            </div>
            <p className="text-[11px] text-zinc-300 leading-relaxed">
              Unlock custom Emerald &amp; Gold chat themes, exclusive Gold &amp; Emerald story halo frames, VIP Plus badge, and bonus chat styling.
            </p>
            <div className="p-2.5 rounded-xl bg-black/50 border border-emerald-500/30 flex items-center justify-between text-[10px]">
              <span className="text-zinc-300 flex items-center gap-1.5">
                <CalendarClock className="w-3.5 h-3.5 text-amber-400" />
                Billed weekly every <strong>Sunday (WAT)</strong>
              </span>
              <span className="font-mono font-black text-emerald-300">
                {formatNaira(WEEKLY_PLUS_NGN)}/wk
              </span>
            </div>
            <div className="text-[9px] font-mono text-zinc-400">
              Dynamic conversion reference: ~{formatUSD(weeklyUsdEq)} USD · ~{formatCAD(weeklyCadEq)} CAD per week
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              {Object.entries(CHAT_BG_STYLES).map(([bgKey, info]) => (
                <button
                  key={bgKey}
                  type="button"
                  disabled={!isPlusActive}
                  onClick={async () => {
                    const headers = await getAuthBearerHeaders();
                    const patch = {
                      username: actorUsername,
                      plusCustom: { ...(profile?.plusCustom || {}), chatBackground: bgKey },
                    };
                    const res = await safeFetchApiJson<any>('/api/naijachat/profile', {
                      method: 'POST',
                      headers,
                      body: JSON.stringify(patch),
                    });
                    if (!res.apiAvailable) {
                      staticUpdateChatProfile(actorUsername, patch);
                    }
                    onShowToast?.(`Applied ${info.label} chat theme!`);
                    loadState(true);
                  }}
                  className={`p-2 rounded-xl border text-[10px] font-bold flex items-center gap-1.5 cursor-pointer ${
                    activeBgKey === bgKey
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                      : 'border-zinc-800 bg-zinc-900 text-zinc-400'
                  } ${!isPlusActive ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  <Palette className="w-3.5 h-3.5" />
                  <span>{info.label}</span>
                </button>
              ))}
            </div>
          </div>

          {!isPlusActive ? (
            <div className="p-3 rounded-2xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-black text-white">Weekly Sunday Plan</div>
                <div className="text-[10px] text-emerald-300 font-mono">
                  {formatNaira(WEEKLY_PLUS_NGN)} every Sunday WAT
                </div>
              </div>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => setPlusConfirmOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-400 to-amber-400 text-black font-black text-[11px] cursor-pointer"
              >
                Subscribe
              </button>
            </div>
          ) : (
            <div className="p-3 rounded-2xl bg-zinc-950 border border-emerald-500/30 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  {profile?.plusCancelled ? 'Auto-Renewal Cancelled' : 'Auto-Renew Active'}
                </span>
                <span className="text-[10px] font-mono text-zinc-400">
                  {profile?.plusCancelled ? 'Ends Sunday WAT' : `Next bill: ${nextSundayText}`}
                </span>
              </div>
              {profile?.plusCancelled ? (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => handleToggleCancelPlus(false)}
                  className="w-full py-2 rounded-xl bg-emerald-500 text-black font-black text-xs cursor-pointer"
                >
                  Resume Sunday Auto-Renewal ({formatNaira(WEEKLY_PLUS_NGN)}/wk)
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => handleToggleCancelPlus(true)}
                  className="w-full py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-300 font-black text-xs cursor-pointer"
                >
                  Cancel Subscription Auto-Renewal
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* NAIJA CHAT PLUS SUBSCRIPTION CONFIRMATION MODAL */}
      {plusConfirmOpen && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="w-full max-w-xs bg-zinc-950 border border-emerald-500/50 rounded-2xl p-4 space-y-3">
            <div className="flex items-center gap-2 text-emerald-300">
              <Crown className="w-5 h-5 text-amber-400" />
              <h4 className="text-sm font-black text-white">Confirm Naija Chat Plus</h4>
            </div>
            <div className="space-y-1.5 text-[11px] text-zinc-300 leading-relaxed">
              <p>
                Membership Fee: <strong className="text-emerald-300">{formatNaira(WEEKLY_PLUS_NGN)} / week</strong> (~{formatUSD(weeklyUsdEq)} USD / ~{formatCAD(weeklyCadEq)} CAD).
              </p>
              <p>
                Automatic Billing Schedule: Charges <strong className="text-white">{formatNaira(WEEKLY_PLUS_NGN)}</strong> now and automatically renews every <strong>Sunday WAT</strong> (next billing: <span className="text-amber-300 font-mono">{nextSundayText}</span>).
              </p>
              <p className="text-[10px] text-zinc-400">
                You may cancel auto-renewal at any time under the Plus tab. If balance is below {formatNaira(WEEKLY_PLUS_NGN)} on Sunday, membership pauses cleanly without debt.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPlusConfirmOpen(false)}
                className="flex-1 py-2 rounded-xl bg-zinc-900 text-zinc-300 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={handleConfirmPlusSubscription}
                className="flex-1 py-2 rounded-xl bg-emerald-500 text-black text-xs font-black cursor-pointer"
              >
                {busyAction ? 'Processing...' : `Pay ${formatNaira(WEEKLY_PLUS_NGN)}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LIVE CAMERA MODAL (WHEN LAUNCHED FROM STORIES TAB) */}
      {cameraOpen && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4">
          <div className="w-full max-w-xs bg-zinc-950 border border-emerald-500/40 rounded-2xl p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-emerald-300 flex items-center gap-1.5">
                <Camera className="w-4 h-4" /> Naija Chat Story Camera
              </span>
              <button
                type="button"
                onClick={() => {
                  stopCameraStream();
                  setCameraOpen(false);
                }}
                className="p-1 rounded-lg bg-zinc-900 text-zinc-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-xl overflow-hidden bg-zinc-900 border border-zinc-800 h-48 flex items-center justify-center">
              {cameraFallbackMode ? (
                <div className="text-center p-4 space-y-1">
                  <Sparkles className="w-7 h-7 text-emerald-400 mx-auto" />
                  <div className="text-xs font-bold text-white">Studio Snapshot Mode</div>
                  <div className="text-[10px] text-zinc-400">Live camera unavailable; capture stylized card with filter.</div>
                </div>
              ) : (
                <video ref={videoRef} autoPlay playsInline muted style={{ filter: cameraFilter.css }} className="w-full h-full object-cover" />
              )}
            </div>
            <div className="flex gap-1 overflow-x-auto pb-1">
              {CAMERA_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setCameraFilter(f)}
                  className={`px-2 py-1 rounded-lg text-[10px] font-bold shrink-0 cursor-pointer ${
                    cameraFilter.id === f.id ? 'bg-emerald-500 text-black' : 'bg-zinc-900 text-zinc-300'
                  }`}
                >
                  {f.id}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={captureCameraFrame}
              className="w-full py-2.5 rounded-xl bg-emerald-500 text-black font-black text-xs cursor-pointer"
            >
              Capture Story Photo
            </button>
          </div>
        </div>
      )}

      {/* STORY VIEWER MODAL */}
      {viewingStory && (
        <div className="fixed inset-0 z-50 bg-black/95 flex flex-col justify-between p-4 max-w-md mx-auto">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-black text-white">{viewingStory.authorDisplayName}</div>
              <div className="text-[10px] text-zinc-400 font-mono">
                @{viewingStory.author} · {viewingStory.viewers.length} views
              </div>
            </div>
            <button
              type="button"
              onClick={() => setViewingStory(null)}
              className="p-2 rounded-full bg-zinc-900 text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div
            className={`my-4 flex-1 rounded-3xl bg-gradient-to-br ${viewingStory.bgGradient || 'from-emerald-700 to-zinc-950'} p-5 flex flex-col items-center justify-center text-center gap-3 overflow-hidden`}
          >
            {viewingStory.mediaDataUrl && viewingStory.mediaType === 'image' && (
              <img src={viewingStory.mediaDataUrl} alt="Story" className="max-h-72 rounded-2xl object-contain" />
            )}
            {viewingStory.mediaDataUrl && viewingStory.mediaType === 'video' && (
              <video src={viewingStory.mediaDataUrl} controls autoPlay className="max-h-72 rounded-2xl" />
            )}
            {viewingStory.caption && <p className="text-base font-black text-white drop-shadow-md">{viewingStory.caption}</p>}
          </div>

          <div className="space-y-2">
            <div className="flex justify-center gap-2">
              {['🔥', '❤️', '😂', '👏'].map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={async () => {
                    const headers = await getAuthBearerHeaders();
                    const res = await safeFetchApiJson<any>('/api/naijachat/stories/react', {
                      method: 'POST',
                      headers,
                      body: JSON.stringify({ username: actorUsername, storyId: viewingStory.id, emoji: em }),
                    });
                    if (!res.apiAvailable) {
                      staticReactChatStory(actorUsername, viewingStory.id, em);
                    }
                    onShowToast?.(`Reacted ${em} to story!`);
                  }}
                  className="px-3 py-1.5 rounded-full bg-zinc-900 border border-zinc-700 text-sm cursor-pointer"
                >
                  {em}
                </button>
              ))}
            </div>
            {viewingStory.author !== myUsername && (
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={storyReplyInput}
                  onChange={(e) => setStoryReplyInput(e.target.value)}
                  placeholder={`Reply to @${viewingStory.author}'s story...`}
                  className="flex-1 bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={handleReplyStory}
                  className="px-3 py-2 rounded-xl bg-emerald-500 text-black font-black text-xs cursor-pointer"
                >
                  Reply
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* REPORT USER MODAL */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="w-full max-w-xs bg-zinc-950 border border-rose-500/40 rounded-2xl p-4 space-y-3">
            <h4 className="text-xs font-black text-rose-300">Report @{reportTarget}</h4>
            <textarea
              rows={3}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Describe why you are reporting this user..."
              className="w-full bg-zinc-900 border border-zinc-700 rounded-xl p-2 text-xs text-white"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="flex-1 py-2 rounded-xl bg-zinc-900 text-zinc-400 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSubmitReport}
                className="flex-1 py-2 rounded-xl bg-rose-600 text-white text-xs font-black cursor-pointer"
              >
                Submit Report
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
