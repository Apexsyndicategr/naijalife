/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'fs';
import path from 'path';
import { EconomyEngine } from './economyEngine.ts';
import { realtimeHub } from './realtimeHub.ts';
import { majorToMinor } from '../utils/bigMoney.ts';

export const NAIJA_CHAT_PLUS_WEEKLY_NGN = 10000;

/**
 * Computes the timestamp (ms) of the upcoming Sunday at 00:00:00 WAT (UTC+1).
 */
export function getNextSundayWatTimestamp(nowMs: number = Date.now()): number {
  const watOffsetMs = 3600 * 1000;
  const watDate = new Date(nowMs + watOffsetMs);
  const dayOfWeek = watDate.getUTCDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  const daysUntilSunday = dayOfWeek === 0 ? 7 : 7 - dayOfWeek;
  const targetWatMidnight = Date.UTC(
    watDate.getUTCFullYear(),
    watDate.getUTCMonth(),
    watDate.getUTCDate() + daysUntilSunday,
    0,
    0,
    0,
    0
  );
  return targetWatMidnight - watOffsetMs;
}

export interface ChatAccount {
  usernameLower: string;
  chatUsername: string;
  displayName: string;
  bio: string;
  avatarEmoji: string;
  privacyMessages: 'everyone' | 'friends';
  privacyStories: 'everyone' | 'friends';
  blockedUsers: string[];
  friends: string[];
  incomingRequests: Array<{ from: string; createdAt: number }>;
  outgoingRequests: Array<{ to: string; createdAt: number }>;
  chatScore: number;
  isPlusActive: boolean;
  plusExpiresAt: number;
  plusAutoRenew: boolean;
  plusCancelled: boolean;
  plusNextBillingAt: number;
  plusCustom: {
    profileTheme: 'emerald' | 'gold' | 'obsidian' | 'lagos_jade';
    appIcon: 'classic' | 'emerald_crown' | 'obsidian_gold' | 'neon_jade';
    chatBackground: 'default' | 'lagos_night' | 'toronto_aurora' | 'emerald_grid';
    storyFrame: 'classic' | 'gold_halo' | 'emerald_pulse';
  };
  streaks: Record<string, { days: number; lastInteracted: number }>;
  updatedAt: number;
}

export interface ChatGroup {
  id: string;
  name: string;
  creator: string;
  members: string[];
  createdAt: number;
}

export interface ChatDirectMessage {
  id: string;
  threadType: 'dm' | 'group';
  groupId?: string;
  fromUser: string;
  toUser?: string;
  text: string;
  mediaDataUrl?: string;
  mediaType?: 'image' | 'video' | 'voice';
  durationSecs?: number;
  filterUsed?: string;
  disappearSeconds: 0 | 10 | 60 | 86400;
  expiresAt?: number;
  replyToStoryId?: string;
  reactions: Array<{ user: string; emoji: string }>;
  deliveredTo: string[];
  readBy: string[];
  timestamp: number;
}

export interface ChatStory {
  id: string;
  author: string;
  authorDisplayName: string;
  caption: string;
  mediaDataUrl?: string;
  mediaType?: 'image' | 'video';
  bgGradient: string;
  audience: 'public' | 'friends';
  storyStyle?: string;
  viewers: string[];
  reactions: Array<{ user: string; emoji: string }>;
  createdAt: number;
  expiresAt: number;
}

export interface ChatReport {
  id: string;
  reporter: string;
  targetUser: string;
  reason: string;
  createdAt: number;
}

export interface NaijaChatState {
  accounts: Record<string, ChatAccount>;
  groups: Record<string, ChatGroup>;
  messages: ChatDirectMessage[];
  stories: ChatStory[];
  reports: ChatReport[];
}

export class NaijaChatEngine {
  private filePath: string;
  private legacyFilePath: string;
  public state: NaijaChatState;

  constructor(dbDir: string) {
    this.filePath = path.resolve(dbDir, 'naijachat_ecosystem.json');
    this.legacyFilePath = path.resolve(dbDir, 'snapchat_ecosystem.json');
    this.state = this.load();
  }

  private normalizeAccount(raw: any, cleanKey: string): ChatAccount {
    const plusExpiresAt = Number(raw.plusExpiresAt || raw.snapPlusExpiresAt || 0);
    const isPlusActive = Boolean(raw.isPlusActive ?? raw.isSnapPlus) && plusExpiresAt > Date.now();
    return {
      usernameLower: raw.usernameLower || cleanKey,
      chatUsername: raw.chatUsername || raw.snapUsername || cleanKey,
      displayName: raw.displayName || cleanKey,
      bio: raw.bio || 'Living large in Naija Life',
      avatarEmoji: raw.avatarEmoji === '👻' ? '💬' : raw.avatarEmoji || '😎',
      privacyMessages: raw.privacyMessages === 'friends' ? 'friends' : 'everyone',
      privacyStories: raw.privacyStories === 'friends' ? 'friends' : 'everyone',
      blockedUsers: Array.isArray(raw.blockedUsers) ? raw.blockedUsers : [],
      friends: Array.isArray(raw.friends) ? raw.friends : [],
      incomingRequests: Array.isArray(raw.incomingRequests) ? raw.incomingRequests : [],
      outgoingRequests: Array.isArray(raw.outgoingRequests) ? raw.outgoingRequests : [],
      chatScore: Number(raw.chatScore ?? raw.snapScore ?? 50),
      isPlusActive,
      plusExpiresAt,
      plusAutoRenew: Boolean(raw.plusAutoRenew ?? (isPlusActive && !raw.plusCancelled)),
      plusCancelled: Boolean(raw.plusCancelled ?? false),
      plusNextBillingAt: Number(raw.plusNextBillingAt || plusExpiresAt || 0),
      plusCustom: {
        profileTheme: raw.plusCustom?.profileTheme || 'emerald',
        appIcon: raw.plusCustom?.appIcon || 'classic',
        chatBackground: raw.plusCustom?.chatBackground || 'default',
        storyFrame: raw.plusCustom?.storyFrame || 'classic',
      },
      streaks: raw.streaks || {},
      updatedAt: Number(raw.updatedAt || Date.now()),
    };
  }

  private load(): NaijaChatState {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const sourcePath = fs.existsSync(this.filePath)
        ? this.filePath
        : fs.existsSync(this.legacyFilePath)
        ? this.legacyFilePath
        : null;
      if (sourcePath) {
        const parsed = JSON.parse(fs.readFileSync(sourcePath, 'utf-8'));
        const accounts: Record<string, ChatAccount> = {};
        for (const [k, v] of Object.entries(parsed.accounts || {})) {
          accounts[k] = this.normalizeAccount(v, k);
        }
        return {
          accounts,
          groups: parsed.groups || {},
          messages: Array.isArray(parsed.messages) ? parsed.messages : [],
          stories: Array.isArray(parsed.stories) ? parsed.stories : [],
          reports: Array.isArray(parsed.reports) ? parsed.reports : [],
        };
      }
    } catch (err) {
      console.error('Error loading Naija Chat ecosystem:', err);
    }
    return { accounts: {}, groups: {}, messages: [], stories: [], reports: [] };
  }

  public save(): void {
    try {
      this.purgeExpired();
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const tmp = `${this.filePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf-8');
      fs.renameSync(tmp, this.filePath);
    } catch (err) {
      console.error('Error saving Naija Chat ecosystem:', err);
    }
  }

  public purgeExpired(nowMs: number = Date.now()): boolean {
    const prevMsgLen = this.state.messages.length;
    const prevStoryLen = this.state.stories.length;
    this.state.messages = this.state.messages.filter((m) => !m.expiresAt || m.expiresAt > nowMs);
    this.state.stories = this.state.stories.filter((s) => s.expiresAt > nowMs);
    for (const acc of Object.values(this.state.accounts)) {
      if (acc.isPlusActive && acc.plusExpiresAt > 0 && acc.plusExpiresAt <= nowMs && (!acc.plusAutoRenew || acc.plusCancelled)) {
        acc.isPlusActive = false;
      }
    }
    return this.state.messages.length !== prevMsgLen || this.state.stories.length !== prevStoryLen;
  }

  public ensureAccount(username: string, displayName?: string, isOwner = false): ChatAccount {
    const clean = username.toLowerCase().trim();
    const existing = this.state.accounts[clean];
    if (existing) {
      if (existing.isPlusActive && existing.plusExpiresAt > 0 && existing.plusExpiresAt <= Date.now() && (!existing.plusAutoRenew || existing.plusCancelled)) {
        existing.isPlusActive = false;
      }
      return existing;
    }
    const created: ChatAccount = {
      usernameLower: clean,
      chatUsername: clean,
      displayName: (displayName || username).trim() || clean,
      bio: 'Living large in Naija Life',
      avatarEmoji: '😎',
      privacyMessages: 'everyone',
      privacyStories: 'everyone',
      blockedUsers: [],
      friends: [],
      incomingRequests: [],
      outgoingRequests: [],
      chatScore: isOwner ? 1000 : 50,
      isPlusActive: false,
      plusExpiresAt: 0,
      plusAutoRenew: false,
      plusCancelled: false,
      plusNextBillingAt: 0,
      plusCustom: {
        profileTheme: 'emerald',
        appIcon: 'classic',
        chatBackground: 'default',
        storyFrame: 'classic',
      },
      streaks: {},
      updatedAt: Date.now(),
    };
    this.state.accounts[clean] = created;
    this.save();
    return created;
  }

  /**
   * Checks whether an active Naija Chat Plus membership with Sunday auto-renew
   * has reached its Sunday WAT billing boundary and attempts weekly NGN 10,000 billing.
   */
  public processSundayRenewalIfDue(params: {
    uid: string;
    username: string;
    economy: EconomyEngine;
  }): { renewed: boolean; suspended: boolean; account: ChatAccount; economyAccount?: any } {
    const acc = this.ensureAccount(params.username);
    const now = Date.now();
    if (!acc.plusAutoRenew || acc.plusCancelled || !acc.plusNextBillingAt || now < acc.plusNextBillingAt) {
      if (acc.isPlusActive && acc.plusExpiresAt > 0 && now >= acc.plusExpiresAt) {
        acc.isPlusActive = false;
        this.save();
      }
      return { renewed: false, suspended: false, account: acc };
    }

    const nextSun = getNextSundayWatTimestamp(now);
    const debitRes = params.economy.debitMinor({
      uid: params.uid,
      currency: 'NGN',
      amountMinor: majorToMinor(NAIJA_CHAT_PLUS_WEEKLY_NGN),
      title: 'Naija Chat Plus Weekly Renewal (Sunday WAT)',
      category: 'lifestyle',
      recipientOrSender: 'Naija Chat Plus Weekly Billing',
      requestId: `ncp_sun_${acc.plusNextBillingAt}_${params.uid}`,
    });

    if (!debitRes.ok) {
      // Insufficient balance: suspend Plus cleanly without negative balance
      acc.isPlusActive = false;
      acc.plusAutoRenew = false;
      acc.plusCancelled = true;
      acc.plusNextBillingAt = 0;
      this.save();
      return { renewed: false, suspended: true, account: acc };
    }

    acc.isPlusActive = true;
    acc.plusExpiresAt = nextSun;
    acc.plusNextBillingAt = nextSun;
    acc.plusCancelled = false;
    acc.updatedAt = now;
    if (debitRes.account) {
      this.syncEconomyFlags(debitRes.account, acc);
    }
    this.save();
    return { renewed: true, suspended: false, account: acc, economyAccount: debitRes.account };
  }

  public isBlockedEitherWay(userA: string, userB: string): boolean {
    const a = this.state.accounts[userA.toLowerCase().trim()];
    const b = this.state.accounts[userB.toLowerCase().trim()];
    const cleanA = userA.toLowerCase().trim();
    const cleanB = userB.toLowerCase().trim();
    return Boolean(a?.blockedUsers?.includes(cleanB) || b?.blockedUsers?.includes(cleanA));
  }

  public updateProfile(username: string, updates: Partial<ChatAccount>): ChatAccount {
    const acc = this.ensureAccount(username);
    if (typeof updates.displayName === 'string' && updates.displayName.trim()) {
      acc.displayName = updates.displayName.trim().slice(0, 40);
    }
    if (typeof updates.bio === 'string') {
      acc.bio = updates.bio.trim().slice(0, 140);
    }
    if (typeof updates.avatarEmoji === 'string' && updates.avatarEmoji.trim()) {
      acc.avatarEmoji = updates.avatarEmoji.trim().slice(0, 8);
    }
    if (updates.privacyMessages === 'everyone' || updates.privacyMessages === 'friends') {
      acc.privacyMessages = updates.privacyMessages;
    }
    if (updates.privacyStories === 'everyone' || updates.privacyStories === 'friends') {
      acc.privacyStories = updates.privacyStories;
    }
    if (updates.plusCustom && acc.isPlusActive && acc.plusExpiresAt > Date.now()) {
      acc.plusCustom = { ...acc.plusCustom, ...updates.plusCustom };
    }
    acc.updatedAt = Date.now();
    this.save();
    return acc;
  }

  public sendFriendRequest(fromUser: string, toUser: string): { ok: boolean; error?: string; fromAcc?: ChatAccount } {
    const cleanFrom = fromUser.toLowerCase().trim();
    const cleanTo = toUser.toLowerCase().trim();
    if (!cleanFrom || !cleanTo || cleanFrom === cleanTo) {
      return { ok: false, error: 'Cannot add yourself as a friend.' };
    }
    if (this.isBlockedEitherWay(cleanFrom, cleanTo)) {
      return { ok: false, error: 'Unable to send friend request due to block settings.' };
    }
    const fromAcc = this.ensureAccount(cleanFrom);
    const toAcc = this.ensureAccount(cleanTo);

    if (fromAcc.friends.includes(cleanTo)) {
      return { ok: false, error: `You and @${cleanTo} are already friends.` };
    }

    if (fromAcc.incomingRequests.some((r) => r.from === cleanTo)) {
      return this.respondFriendRequest(cleanFrom, cleanTo, true);
    }

    if (!toAcc.incomingRequests.some((r) => r.from === cleanFrom)) {
      toAcc.incomingRequests.unshift({ from: cleanFrom, createdAt: Date.now() });
    }
    if (!fromAcc.outgoingRequests.some((r) => r.to === cleanTo)) {
      fromAcc.outgoingRequests.unshift({ to: cleanTo, createdAt: Date.now() });
    }
    this.save();
    realtimeHub.sendToUser(cleanTo, {
      type: 'naijachat:friend_request',
      from: cleanFrom,
      displayName: fromAcc.displayName,
    });
    return { ok: true, fromAcc };
  }

  public respondFriendRequest(
    actorUser: string,
    requesterUser: string,
    accept: boolean
  ): { ok: boolean; error?: string; fromAcc?: ChatAccount } {
    const cleanActor = actorUser.toLowerCase().trim();
    const cleanReq = requesterUser.toLowerCase().trim();
    const actorAcc = this.ensureAccount(cleanActor);
    const reqAcc = this.ensureAccount(cleanReq);

    actorAcc.incomingRequests = actorAcc.incomingRequests.filter((r) => r.from !== cleanReq);
    reqAcc.outgoingRequests = reqAcc.outgoingRequests.filter((r) => r.to !== cleanActor);

    if (accept && !this.isBlockedEitherWay(cleanActor, cleanReq)) {
      if (!actorAcc.friends.includes(cleanReq)) actorAcc.friends.push(cleanReq);
      if (!reqAcc.friends.includes(cleanActor)) reqAcc.friends.push(cleanActor);
      realtimeHub.sendToUser(cleanReq, {
        type: 'naijachat:friend_accepted',
        by: cleanActor,
      });
    }
    this.save();
    return { ok: true, fromAcc: actorAcc };
  }

  public toggleBlock(actorUser: string, targetUser: string, block: boolean): ChatAccount {
    const cleanActor = actorUser.toLowerCase().trim();
    const cleanTarget = targetUser.toLowerCase().trim();
    const actorAcc = this.ensureAccount(cleanActor);
    if (block) {
      if (!actorAcc.blockedUsers.includes(cleanTarget)) actorAcc.blockedUsers.push(cleanTarget);
      actorAcc.friends = actorAcc.friends.filter((f) => f !== cleanTarget);
      const targetAcc = this.state.accounts[cleanTarget];
      if (targetAcc) {
        targetAcc.friends = targetAcc.friends.filter((f) => f !== cleanActor);
      }
    } else {
      actorAcc.blockedUsers = actorAcc.blockedUsers.filter((b) => b !== cleanTarget);
    }
    this.save();
    return actorAcc;
  }

  public fileReport(reporter: string, targetUser: string, reason: string): ChatReport {
    const rep: ChatReport = {
      id: `rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      reporter: reporter.toLowerCase().trim(),
      targetUser: targetUser.toLowerCase().trim(),
      reason: reason.trim().slice(0, 300) || 'Inappropriate conduct',
      createdAt: Date.now(),
    };
    this.state.reports.unshift(rep);
    this.state.reports = this.state.reports.slice(0, 300);
    this.save();
    return rep;
  }

  public createGroup(creator: string, name: string, members: string[]): { ok: boolean; error?: string; group?: ChatGroup } {
    const cleanCreator = creator.toLowerCase().trim();
    const cleanName = name.trim().slice(0, 48);
    if (!cleanName) return { ok: false, error: 'Group name is required.' };
    const cleanMembers = Array.from(
      new Set([cleanCreator, ...members.map((m) => m.toLowerCase().trim()).filter(Boolean)])
    );
    if (cleanMembers.length < 2) {
      return { ok: false, error: 'Add at least 1 other citizen to create a group chat.' };
    }
    const group: ChatGroup = {
      id: `grp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      creator: cleanCreator,
      members: cleanMembers,
      createdAt: Date.now(),
    };
    this.state.groups[group.id] = group;
    this.save();
    for (const member of cleanMembers) {
      realtimeHub.sendToUser(member, { type: 'naijachat:group_created', group });
    }
    return { ok: true, group };
  }

  public sendMessage(params: {
    fromUser: string;
    toUser?: string;
    groupId?: string;
    text?: string;
    mediaDataUrl?: string;
    mediaType?: 'image' | 'video' | 'voice';
    durationSecs?: number;
    filterUsed?: string;
    disappearSeconds?: number;
    replyToStoryId?: string;
  }): { ok: boolean; error?: string; message?: ChatDirectMessage } {
    const cleanFrom = params.fromUser.toLowerCase().trim();
    if (!cleanFrom) return { ok: false, error: 'Sender required.' };

    const rawDisappear = Number(params.disappearSeconds || 0);
    const disappearSeconds: 0 | 10 | 60 | 86400 =
      rawDisappear === 10 || rawDisappear === 60 || rawDisappear === 86400 ? rawDisappear : 0;

    if (params.mediaDataUrl && params.mediaDataUrl.length > 2_800_000) {
      return { ok: false, error: 'Media attachment exceeds 2MB limit.' };
    }

    const fromAcc = this.ensureAccount(cleanFrom);
    const deliveredTo: string[] = [];

    if (params.groupId) {
      const group = this.state.groups[params.groupId];
      if (!group || !group.members.includes(cleanFrom)) {
        return { ok: false, error: 'Group not found or you are not a member.' };
      }
      for (const m of group.members) {
        if (m !== cleanFrom && !this.isBlockedEitherWay(cleanFrom, m)) {
          if (realtimeHub.isUserOnline(m)) deliveredTo.push(m);
        }
      }
    } else {
      const cleanTo = String(params.toUser || '').toLowerCase().trim();
      if (!cleanTo) return { ok: false, error: 'Recipient is required.' };
      if (this.isBlockedEitherWay(cleanFrom, cleanTo)) {
        return { ok: false, error: 'Message blocked due to privacy/block settings.' };
      }
      const toAcc = this.ensureAccount(cleanTo);
      if (toAcc.privacyMessages === 'friends' && !toAcc.friends.includes(cleanFrom)) {
        return { ok: false, error: `@${cleanTo} only accepts messages from friends.` };
      }
      if (realtimeHub.isUserOnline(cleanTo)) deliveredTo.push(cleanTo);
      const curStreak = fromAcc.streaks[cleanTo]?.days || 0;
      fromAcc.streaks[cleanTo] = { days: curStreak + 1, lastInteracted: Date.now() };
      const toStreak = toAcc.streaks[cleanFrom]?.days || 0;
      toAcc.streaks[cleanFrom] = { days: toStreak + 1, lastInteracted: Date.now() };
    }

    const now = Date.now();
    const expiresAt = disappearSeconds === 86400 ? now + 86400 * 1000 : undefined;

    const msg: ChatDirectMessage = {
      id: `ncm_${now}_${Math.random().toString(36).slice(2, 7)}`,
      threadType: params.groupId ? 'group' : 'dm',
      groupId: params.groupId,
      fromUser: cleanFrom,
      toUser: params.groupId ? undefined : String(params.toUser).toLowerCase().trim(),
      text: String(params.text || '').trim().slice(0, 1000),
      mediaDataUrl: params.mediaDataUrl,
      mediaType: params.mediaType,
      durationSecs: typeof params.durationSecs === 'number' ? Math.max(1, Math.round(params.durationSecs)) : undefined,
      filterUsed: params.filterUsed,
      disappearSeconds,
      expiresAt,
      replyToStoryId: params.replyToStoryId,
      reactions: [],
      deliveredTo,
      readBy: [cleanFrom],
      timestamp: now,
    };

    fromAcc.chatScore += 10;
    this.state.messages.unshift(msg);
    if (this.state.messages.length > 1500) {
      this.state.messages = this.state.messages.slice(0, 1500);
    }
    this.save();

    if (params.groupId) {
      const group = this.state.groups[params.groupId];
      for (const m of group.members) {
        if (m !== cleanFrom && !this.isBlockedEitherWay(cleanFrom, m)) {
          realtimeHub.sendToUser(m, { type: 'naijachat:new_message', message: msg });
        }
      }
    } else if (msg.toUser) {
      realtimeHub.sendToUser(msg.toUser, { type: 'naijachat:new_message', message: msg });
    }
    return { ok: true, message: msg };
  }

  public markThreadRead(reader: string, peerOrGroupId: string, isGroup = false): ChatDirectMessage[] {
    const cleanReader = reader.toLowerCase().trim();
    const cleanPeer = peerOrGroupId.toLowerCase().trim();
    const now = Date.now();
    let modified = false;

    for (const msg of this.state.messages) {
      const matches = isGroup
        ? msg.threadType === 'group' && msg.groupId === peerOrGroupId
        : msg.threadType === 'dm' && msg.fromUser === cleanPeer && msg.toUser === cleanReader;
      if (matches && !msg.readBy.includes(cleanReader)) {
        msg.readBy.push(cleanReader);
        if (!msg.deliveredTo.includes(cleanReader)) msg.deliveredTo.push(cleanReader);
        if (msg.disappearSeconds > 0 && !msg.expiresAt) {
          msg.expiresAt = now + msg.disappearSeconds * 1000;
        }
        modified = true;
        realtimeHub.sendToUser(msg.fromUser, {
          type: 'naijachat:message_read',
          messageId: msg.id,
          readBy: msg.readBy,
          expiresAt: msg.expiresAt,
        });
      }
    }
    if (modified) this.save();
    return this.getMessagesForUser(cleanReader);
  }

  public reactMessage(actorUser: string, messageId: string, emoji: string): { ok: boolean; message?: ChatDirectMessage } {
    const cleanActor = actorUser.toLowerCase().trim();
    const msg = this.state.messages.find((m) => m.id === messageId);
    if (!msg) return { ok: false };
    msg.reactions = msg.reactions.filter((r) => r.user !== cleanActor);
    msg.reactions.push({ user: cleanActor, emoji: emoji.slice(0, 6) });
    this.save();
    const targets = msg.groupId
      ? this.state.groups[msg.groupId]?.members || []
      : [msg.fromUser, msg.toUser || ''].filter(Boolean);
    for (const t of targets) {
      realtimeHub.sendToUser(t, { type: 'naijachat:message_reaction', message: msg });
    }
    return { ok: true, message: msg };
  }

  public getMessagesForUser(username: string): ChatDirectMessage[] {
    this.purgeExpired();
    const clean = username.toLowerCase().trim();
    const userGroupIds = new Set(
      Object.values(this.state.groups)
        .filter((g) => g.members.includes(clean))
        .map((g) => g.id)
    );
    return this.state.messages.filter((m) => {
      if (this.isBlockedEitherWay(clean, m.fromUser)) return false;
      if (m.threadType === 'group') {
        return Boolean(m.groupId && userGroupIds.has(m.groupId));
      }
      return m.fromUser === clean || m.toUser === clean;
    });
  }

  public postStory(params: {
    author: string;
    caption: string;
    mediaDataUrl?: string;
    mediaType?: 'image' | 'video';
    bgGradient?: string;
    audience?: 'public' | 'friends';
    storyStyle?: string;
  }): { ok: boolean; error?: string; story?: ChatStory } {
    const cleanAuthor = params.author.toLowerCase().trim();
    const acc = this.ensureAccount(cleanAuthor);
    if (params.mediaDataUrl && params.mediaDataUrl.length > 2_800_000) {
      return { ok: false, error: 'Story media exceeds 2MB size limit.' };
    }
    const now = Date.now();
    const story: ChatStory = {
      id: `sty_${now}_${Math.random().toString(36).slice(2, 6)}`,
      author: cleanAuthor,
      authorDisplayName: acc.displayName,
      caption: String(params.caption || '').trim().slice(0, 280),
      mediaDataUrl: params.mediaDataUrl,
      mediaType: params.mediaType,
      bgGradient: params.bgGradient || 'from-emerald-600 via-teal-700 to-zinc-950',
      audience: params.audience === 'friends' ? 'friends' : 'public',
      storyStyle: params.storyStyle || (acc.isPlusActive ? acc.plusCustom.storyFrame : 'classic'),
      viewers: [],
      reactions: [],
      createdAt: now,
      expiresAt: now + 24 * 60 * 60 * 1000,
    };
    this.state.stories.unshift(story);
    acc.chatScore += 15;
    this.save();
    realtimeHub.broadcastAll({ type: 'naijachat:story_posted', author: cleanAuthor, storyId: story.id });
    return { ok: true, story };
  }

  public getVisibleStories(viewer: string): ChatStory[] {
    this.purgeExpired();
    const cleanViewer = viewer.toLowerCase().trim();
    return this.state.stories.filter((s) => {
      if (s.author === cleanViewer) return true;
      if (this.isBlockedEitherWay(cleanViewer, s.author)) return false;
      const authorAcc = this.state.accounts[s.author];
      if (s.audience === 'friends' || authorAcc?.privacyStories === 'friends') {
        return Boolean(authorAcc?.friends?.includes(cleanViewer));
      }
      return true;
    });
  }

  public viewStory(viewer: string, storyId: string): ChatStory | null {
    const cleanViewer = viewer.toLowerCase().trim();
    const story = this.state.stories.find((s) => s.id === storyId);
    if (!story) return null;
    if (story.author !== cleanViewer && !story.viewers.includes(cleanViewer)) {
      story.viewers.push(cleanViewer);
      this.save();
    }
    return story;
  }

  public reactStory(viewer: string, storyId: string, emoji: string): ChatStory | null {
    const cleanViewer = viewer.toLowerCase().trim();
    const story = this.state.stories.find((s) => s.id === storyId);
    if (!story) return null;
    story.reactions = story.reactions.filter((r) => r.user !== cleanViewer);
    story.reactions.push({ user: cleanViewer, emoji: emoji.slice(0, 6) });
    this.save();
    realtimeHub.sendToUser(story.author, {
      type: 'naijachat:story_reaction',
      storyId,
      from: cleanViewer,
      emoji,
    });
    return story;
  }

  public subscribeNaijaChatPlus(params: {
    uid: string;
    username: string;
    economy: EconomyEngine;
    requestId?: string;
    confirmed?: boolean;
  }): { ok: boolean; error?: string; account?: ChatAccount; economyAccount?: any; message?: string } {
    if (!params.confirmed) {
      return { ok: false, error: 'Explicit subscription confirmation is required.' };
    }
    const debitRes = params.economy.debitMinor({
      uid: params.uid,
      currency: 'NGN',
      amountMinor: majorToMinor(NAIJA_CHAT_PLUS_WEEKLY_NGN),
      title: 'Naija Chat Plus Weekly Subscription (₦10,000)',
      category: 'lifestyle',
      recipientOrSender: 'Naija Chat Plus Billing',
      requestId: params.requestId,
    });
    if (!debitRes.ok) {
      return { ok: false, error: debitRes.error };
    }

    const acc = this.ensureAccount(params.username);
    const now = Date.now();
    const nextSun = getNextSundayWatTimestamp(now);
    acc.isPlusActive = true;
    acc.plusExpiresAt = nextSun;
    acc.plusAutoRenew = true;
    acc.plusCancelled = false;
    acc.plusNextBillingAt = nextSun;
    acc.chatScore += 500;
    acc.updatedAt = now;
    if (debitRes.account) {
      this.syncEconomyFlags(debitRes.account, acc);
    }
    this.save();
    return {
      ok: true,
      account: acc,
      economyAccount: debitRes.account,
      message: `Naija Chat Plus activated (₦10,000/week)! Auto-renews every Sunday WAT.`,
    };
  }

  public updatePlusCancellation(username: string, cancelled: boolean): { ok: boolean; account: ChatAccount } {
    const acc = this.ensureAccount(username);
    acc.plusCancelled = cancelled;
    acc.plusAutoRenew = !cancelled && acc.isPlusActive;
    acc.updatedAt = Date.now();
    this.save();
    return { ok: true, account: acc };
  }

  private syncEconomyFlags(econAcc: any, chatAcc: ChatAccount): void {
    econAcc.snapPlusExpiresAt = chatAcc.plusExpiresAt;
    econAcc.naijaChatPlusAutoRenew = chatAcc.plusAutoRenew;
    econAcc.naijaChatPlusCancelled = chatAcc.plusCancelled;
    econAcc.naijaChatPlusNextBillingAt = chatAcc.plusNextBillingAt;
  }
}

export { NaijaChatEngine as SnapchatEngine };
