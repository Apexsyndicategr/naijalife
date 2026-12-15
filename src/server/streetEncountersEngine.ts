/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'fs';
import path from 'path';
import { EconomyEngine, ServerEconomyAccount } from './economyEngine.ts';
import { realtimeHub } from './realtimeHub.ts';
import { majorToMinor } from '../utils/bigMoney.ts';
import {
  EncounterResolutionPayload,
  SharedWorldStreetEvent,
  StreetProgressionState,
} from '../types/streetEncounters.ts';
import {
  applyProgressionEffects,
  getDefaultStreetProgression,
  normalizeStreetProgression,
} from '../utils/streetEncounterEngine.ts';

interface StreetEncountersStore {
  progressionByUid: Record<string, StreetProgressionState>;
  resolvedRequests: Record<string, { createdAt: number; response: any }>;
  sharedWorldEventsByState: Record<string, SharedWorldStreetEvent>;
}

const WORLD_EVENT_ROTATION_MS = 4 * 60 * 1000;

export class StreetEncountersEngine {
  private filePath: string;
  public store: StreetEncountersStore;

  constructor(dbDir: string) {
    this.filePath = path.resolve(dbDir, 'street_encounters.json');
    this.store = this.load();
  }

  private load(): StreetEncountersStore {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      if (fs.existsSync(this.filePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf-8'));
        const progressionByUid: Record<string, StreetProgressionState> = {};
        if (parsed.progressionByUid && typeof parsed.progressionByUid === 'object') {
          for (const [uid, prog] of Object.entries(parsed.progressionByUid)) {
            progressionByUid[uid] = normalizeStreetProgression(prog as Partial<StreetProgressionState>);
          }
        }
        return {
          progressionByUid,
          resolvedRequests: parsed.resolvedRequests || {},
          sharedWorldEventsByState: parsed.sharedWorldEventsByState || {},
        };
      }
    } catch (err) {
      console.error('Failed to load street_encounters.json:', err);
    }
    return {
      progressionByUid: {},
      resolvedRequests: {},
      sharedWorldEventsByState: {},
    };
  }

  public save(): void {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const reqKeys = Object.keys(this.store.resolvedRequests);
      if (reqKeys.length > 1800) {
        reqKeys.sort(
          (a, b) =>
            (this.store.resolvedRequests[a]?.createdAt || 0) -
            (this.store.resolvedRequests[b]?.createdAt || 0)
        );
        for (const k of reqKeys.slice(0, reqKeys.length - 1000)) {
          delete this.store.resolvedRequests[k];
        }
      }
      const tmp = `${this.filePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.store, null, 2), 'utf-8');
      fs.renameSync(tmp, this.filePath);
    } catch (err) {
      console.error('Failed to save street_encounters.json:', err);
    }
  }

  public getProgression(uid: string): StreetProgressionState {
    if (!this.store.progressionByUid[uid]) {
      this.store.progressionByUid[uid] = getDefaultStreetProgression();
    }
    return this.store.progressionByUid[uid];
  }

  public ensureSharedWorldEvent(stateId: string, now = Date.now()): SharedWorldStreetEvent {
    const cleanState = String(stateId || 'lagos').toLowerCase().trim();
    const existing = this.store.sharedWorldEventsByState[cleanState];
    if (existing && existing.expiresAt > now) {
      return existing;
    }

    const isCanada = cleanState === 'canada';
    const isFootball = Math.floor(now / WORLD_EVENT_ROTATION_MS) % 2 === 0;
    const evt: SharedWorldStreetEvent = {
      eventId: `wld_${cleanState}_${Math.floor(now / WORLD_EVENT_ROTATION_MS)}`,
      stateId: cleanState,
      category: isFootball ? 'football' : 'event',
      templateId: isFootball ? 'football_five_aside' : 'event_street_carnival',
      title: isFootball
        ? isCanada
          ? 'Metro Park Live Pickup Cup'
          : 'Neighborhood 5-Aside Live Turf Cup'
        : isCanada
        ? 'Downtown Plaza Live Street Showcase'
        : 'City Square Live Street Jam & Cypher',
      subtitle: isFootball
        ? 'Active multiplayer neighborhood football pitch event—step in for prizes & Rep!'
        : 'Synchronized street performance & pop-up celebration happening now across the plaza!',
      zoneLabel: isFootball
        ? isCanada
          ? 'Central Metro Park Turf'
          : 'Community Street Pitch'
        : isCanada
        ? 'Downtown Pedestrian Plaza'
        : 'City Square Entertainment Strip',
      worldX: isFootball ? -16 : 24,
      worldZ: isFootball ? -2 : 12,
      startsAt: now,
      expiresAt: now + WORLD_EVENT_ROTATION_MS,
      participants: [],
    };
    this.store.sharedWorldEventsByState[cleanState] = evt;
    this.save();
    return evt;
  }

  public joinSharedWorldEvent(params: {
    stateId: string;
    username: string;
  }): SharedWorldStreetEvent {
    const evt = this.ensureSharedWorldEvent(params.stateId);
    const uname = String(params.username || 'Citizen').trim();
    if (uname && !evt.participants.includes(uname)) {
      evt.participants = [...evt.participants, uname].slice(0, 50);
      this.save();
      realtimeHub.broadcastAll({
        type: 'street:world_event',
        event: evt,
      });
    }
    return evt;
  }

  public resolveEncounter(params: {
    uid: string;
    economy: EconomyEngine;
    payload: EncounterResolutionPayload;
  }): {
    ok: boolean;
    error?: string;
    duplicate?: boolean;
    progression?: StreetProgressionState;
    account?: ServerEconomyAccount;
    receipt?: any;
  } {
    const { uid, economy, payload } = params;
    const reqId = String(payload?.requestId || '').trim();
    if (!reqId) {
      return { ok: false, error: 'Missing requestId for encounter resolution.' };
    }

    const cached = this.store.resolvedRequests[reqId];
    if (cached) {
      return { ...cached.response, duplicate: true };
    }

    const currency: 'NGN' | 'CAD' = payload.currency === 'CAD' ? 'CAD' : 'NGN';
    const rawDelta = Number(payload.moneyDeltaMajor || 0);
    if (!Number.isFinite(rawDelta)) {
      return { ok: false, error: 'Invalid money delta.' };
    }
    // Sanity bounds per single encounter action
    const maxAllowed = currency === 'CAD' ? 500 : 100_000;
    const clampedDelta = Math.max(-maxAllowed, Math.min(maxAllowed, Math.round(rawDelta)));

    let econResult: {
      ok: boolean;
      error?: string;
      receipt?: any;
      account?: ServerEconomyAccount;
    } = { ok: true, account: economy.store.accountsByUid[uid] };

    if (clampedDelta < 0) {
      econResult = economy.debitMinor({
        uid,
        currency,
        amountMinor: majorToMinor(Math.abs(clampedDelta)),
        title: `Street: ${payload.title || 'Street Interaction'}`,
        category: 'street_encounter',
        recipientOrSender: payload.npcName || 'Street Citizen',
        requestId: reqId,
      });
    } else if (clampedDelta > 0) {
      econResult = economy.creditMinor({
        uid,
        currency,
        amountMinor: majorToMinor(clampedDelta),
        title: `Street: ${payload.title || 'Street Reward'}`,
        category: 'street_encounter',
        recipientOrSender: payload.npcName || 'Street Citizen',
        requestId: reqId,
      });
    }

    if (!econResult.ok) {
      return { ok: false, error: econResult.error || 'Street transaction failed.' };
    }

    const currentProg = this.getProgression(uid);
    const updatedProg = applyProgressionEffects(currentProg, {
      ...payload,
      moneyDeltaMajor: clampedDelta,
    });
    this.store.progressionByUid[uid] = updatedProg;

    const resp = {
      ok: true,
      progression: updatedProg,
      account: econResult.account,
      receipt: econResult.receipt,
    };
    this.store.resolvedRequests[reqId] = { createdAt: Date.now(), response: resp };
    this.save();
    return resp;
  }
}
