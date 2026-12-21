/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import rawSnapshot from '../data/verifiedFootballSnapshot2026_27.json';
import {
  FMClub,
  FMPlayer,
  FMVerifiedDatabaseMeta,
  FMVerifiedFootballDataset,
} from '../types/footballManager';
import {
  autoPickClubLineup,
  buildPositionStats,
  calculateMarketValueEur,
  calculateWeeklyWageEur,
} from '../data/fmPlayerCatalog';
import { buildDefaultTactics } from '../data/fmLeaguesAndClubs';
import { validateVerifiedFootballDataset } from './fmDatabaseValidator';

const DB_STORAGE_KEY = 'afm27_verified_db_override_v1';

const BUNDLED_DATASET = rawSnapshot as unknown as FMVerifiedFootballDataset;

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getBundledVerifiedDataset(): FMVerifiedFootballDataset {
  return BUNDLED_DATASET;
}

export function getActiveVerifiedDataset(): FMVerifiedFootballDataset {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const saved = window.localStorage.getItem(DB_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as FMVerifiedFootballDataset;
        if (parsed && parsed.clubs && parsed.players && parsed.leagues) {
          const check = validateVerifiedFootballDataset(parsed);
          if (check.passed) {
            return {
              ...parsed,
              meta: {
                ...parsed.meta,
                validationStatus: 'verified',
                checks: check.checks,
                incompleteClubsCount: check.incompleteClubIds.length,
              },
            };
          }
        }
      }
    } catch {
      // Fallback safely to bundled verified snapshot
    }
  }

  const check = validateVerifiedFootballDataset(BUNDLED_DATASET);
  return {
    ...BUNDLED_DATASET,
    meta: {
      ...BUNDLED_DATASET.meta,
      validationStatus: check.passed ? 'verified' : 'failed',
      checks: check.checks,
      incompleteClubsCount: check.incompleteClubIds.length,
    },
  };
}

export function saveOverrideVerifiedDataset(
  dataset: FMVerifiedFootballDataset
): { ok: boolean; error?: string; meta?: FMVerifiedDatabaseMeta } {
  const check = validateVerifiedFootballDataset(dataset);
  if (!check.passed) {
    return {
      ok: false,
      error: check.summary,
    };
  }

  const normalized: FMVerifiedFootballDataset = {
    ...dataset,
    meta: {
      ...dataset.meta,
      validationStatus: 'verified',
      leaguesCount: dataset.leagues.length,
      clubsCount: dataset.clubs.length,
      playersCount: dataset.players.length,
      incompleteClubsCount: check.incompleteClubIds.length,
      checks: check.checks,
    },
  };

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      return {
        ok: false,
        error: 'Validated dataset is too large for browser storage. Refresh via server to update permanently.',
      };
    }
  }

  return { ok: true, meta: normalized.meta };
}

export function clearOverrideVerifiedDataset(): void {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(DB_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
}

export function instantiateClubsAndPlayersFromVerifiedDataset(
  dataset: FMVerifiedFootballDataset
): {
  clubs: Record<string, FMClub>;
  players: Record<string, FMPlayer>;
} {
  const clubs: Record<string, FMClub> = {};
  const players: Record<string, FMPlayer> = {};
  const playersByClub: Record<string, FMPlayer[]> = {};

  for (const c of dataset.clubs) {
    clubs[c.id] = {
      id: c.id,
      externalTeamId: c.externalId,
      name: c.name,
      shortName: c.shortName,
      leagueId: c.leagueId,
      country: c.country,
      tier: c.tier,
      primaryColor: c.primaryColor,
      secondaryColor: c.secondaryColor,
      stadiumName: c.stadiumName,
      stadiumCapacity: c.stadiumCapacity,
      reputation: c.reputation,
      startingManager: c.startingManager,
      managerIsVerified: c.managerIsVerified,
      objective: c.objective,
      boardConfidence: 74,
      transferBudgetEur: c.transferBudgetEur,
      wageBudgetWeeklyEur: c.wageBudgetWeeklyEur,
      currentWageBillEur: 0,
      clubBalanceEur: Math.round(c.transferBudgetEur * 1.45),
      matchdayRevenueBaseEur: Math.round(c.stadiumCapacity * (c.tier === 1 ? 48 : 24)),
      tactics: buildDefaultTactics(c.formation, c.playingStyle, c.mentality),
      startingXI: [],
      bench: [],
      captainId: null,
      viceCaptainId: null,
      penaltyTakerId: null,
      freeKickTakerId: null,
      cornerTakerId: null,
      incompleteSquadFlag: Boolean(c.incompleteSquadFlag),
      verifiedPlayerCount: 0,
      badgeUrl: c.badgeUrl,
    };
    playersByClub[c.id] = [];
  }

  // Strictly load ONLY verified real-world players — zero random filler generation!
  for (const vp of dataset.players) {
    if (vp.isRetired || vp.isFictional) continue;
    const club = clubs[vp.clubId];
    if (!club) continue;

    const h = hashString(`${vp.id}_${vp.name}`);
    const { stats, gkStats } = buildPositionStats(vp.position, vp.overall, h);
    const contractYears = Math.max(1, Math.min(6, vp.contractYears || 2 + (h % 3)));
    const rw = vp.realWorldStats;

    const player: FMPlayer = {
      id: vp.id,
      name: vp.name,
      age: vp.age,
      dateOfBirth: vp.dateOfBirth,
      nationality: vp.nationality,
      position: vp.position,
      shirtNumber: vp.shirtNumber,
      preferredFoot: vp.preferredFoot || 'Right',
      overall: vp.overall,
      potential: vp.potential,
      stats,
      gkStats,
      clubId: vp.clubId,
      contractYears,
      contractExpiryYear: 2026 + contractYears,
      marketValueEur: calculateMarketValueEur(vp.overall, vp.potential, vp.age),
      weeklyWageEur: calculateWeeklyWageEur(vp.overall, club.tier),
      fitness: 94 + (h % 7),
      sharpness: 90 + (h % 10),
      morale: 76 + (h % 18),
      form: 'Average',
      injury: null,
      loan: vp.isLoaned && (vp.parentClubId || vp.parentClubName)
        ? {
            parentClubId: vp.parentClubId || '',
            parentClubName: vp.parentClubName,
            loanedToClubId: vp.clubId,
            weeksRemaining: 28,
          }
        : null,
      isTransferListed: false,
      isLoanListed: false,
      isFictionalFallback: false,
      isRetired: false,
      dataSource: vp.dataSource || dataset.meta.sourceName,
      ratingEstimated: true,
      realWorldStats: rw
        ? {
            season: rw.season,
            apps: rw.apps,
            subIns: rw.subIns,
            goals: rw.goals,
            assists: rw.assists,
            shotsOnTarget: rw.shotsOnTarget,
            saves: rw.saves,
            yellowCards: rw.yellowCards,
            redCards: rw.redCards,
          }
        : undefined,
      roleStatus: vp.overall >= club.reputation - 2 ? 'Key' : vp.age <= 20 ? 'Prospect' : rw && rw.apps >= 5 ? 'First Team' : 'Rotation',
      seasonStats: {
        apps: 0,
        goals: 0,
        assists: 0,
        cleanSheets: 0,
        yellowCards: 0,
        redCards: 0,
        ratingSum: 0,
        ratedApps: 0,
        motmCount: 0,
      },
      careerStats: {
        apps: rw ? rw.apps : 0,
        goals: rw ? rw.goals : 0,
        assists: rw ? rw.assists : 0,
      },
    };

    players[vp.id] = player;
    playersByClub[vp.clubId].push(player);
  }

  for (const club of Object.values(clubs)) {
    const squad = playersByClub[club.id] || [];
    club.verifiedPlayerCount = squad.length;
    club.incompleteSquadFlag = squad.length < 15 || !squad.some((p) => p.position === 'GK');

    const lineup = autoPickClubLineup(club, squad);
    club.startingXI = lineup.startingXI;
    club.bench = lineup.bench;
    club.captainId = lineup.captainId;
    club.viceCaptainId = lineup.viceCaptainId;
    club.penaltyTakerId = lineup.penaltyTakerId;
    club.freeKickTakerId = lineup.freeKickTakerId;
    club.cornerTakerId = lineup.cornerTakerId;
    club.currentWageBillEur = squad.reduce((sum, p) => sum + p.weeklyWageEur, 0);
  }

  return { clubs, players };
}

export async function fetchServerFootballDbMeta(): Promise<{
  ok: boolean;
  meta?: FMVerifiedDatabaseMeta;
  providerKeyConfigured?: boolean;
  error?: string;
}> {
  try {
    const resp = await fetch('/api/football-db/meta');
    if (!resp.ok) return { ok: false, error: `HTTP ${resp.status}` };
    const json = await resp.json();
    return {
      ok: true,
      meta: json.meta,
      providerKeyConfigured: Boolean(json.providerKeyConfigured),
    };
  } catch {
    return { ok: false, error: 'Offline or static export mode — using bundled verified 2026/27 snapshot.' };
  }
}

export async function refreshFootballDbFromServer(
  idToken?: string | null
): Promise<{
  ok: boolean;
  meta?: FMVerifiedDatabaseMeta;
  dataset?: FMVerifiedFootballDataset;
  error?: string;
}> {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (idToken) headers.Authorization = `Bearer ${idToken}`;
    const resp = await fetch('/api/football-db/refresh', {
      method: 'POST',
      headers,
    });
    const json = await resp.json().catch(() => ({}));
    if (!resp.ok || !json.ok) {
      return {
        ok: false,
        error: json.error || `Refresh failed (HTTP ${resp.status})`,
      };
    }
    const dataset = json.dataset as FMVerifiedFootballDataset;
    const saved = saveOverrideVerifiedDataset(dataset);
    if (!saved.ok) {
      // Even if localStorage quota is tight, server file is refreshed cleanly!
      return { ok: true, meta: dataset.meta, dataset };
    }
    return { ok: true, meta: saved.meta || dataset.meta, dataset };
  } catch {
    return {
      ok: false,
      error: 'Unable to reach live football sync endpoint. Using bundled verified snapshot.',
    };
  }
}

export function importVerifiedDatasetFromJsonString(
  rawJson: string
): { ok: boolean; meta?: FMVerifiedDatabaseMeta; error?: string } {
  try {
    const parsed = JSON.parse(rawJson) as Partial<FMVerifiedFootballDataset>;
    if (!parsed || !Array.isArray(parsed.leagues) || !Array.isArray(parsed.clubs) || !Array.isArray(parsed.players)) {
      return {
        ok: false,
        error: 'Invalid format. Expected JSON containing leagues[], clubs[], and players[] arrays.',
      };
    }
    const dataset: FMVerifiedFootballDataset = {
      meta: {
        seasonLabel: parsed.meta?.seasonLabel || '2026/27',
        lastVerifiedIso: parsed.meta?.lastVerifiedIso || new Date().toISOString(),
        sourceName: parsed.meta?.sourceName || 'User-Imported Verified Squad Data',
        providerConfigured: Boolean(parsed.meta?.providerConfigured),
        providerName: parsed.meta?.providerName || 'Manual Verified Import',
        validationStatus: 'verified',
        leaguesCount: parsed.leagues.length,
        clubsCount: parsed.clubs.length,
        playersCount: parsed.players.length,
        incompleteClubsCount: 0,
        checks: [],
      },
      leagues: parsed.leagues,
      clubs: parsed.clubs,
      players: parsed.players,
    };

    return saveOverrideVerifiedDataset(dataset);
  } catch {
    return { ok: false, error: 'JSON parsing failed. Please upload a valid UTF-8 JSON file.' };
  }
}
