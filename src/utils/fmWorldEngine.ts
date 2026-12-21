/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  autoPickClubLineup,
  buildPositionStats,
  calculateMarketValueEur,
  calculateWeeklyWageEur,
  getPositionGroup,
} from '../data/fmPlayerCatalog';
import {
  getActiveVerifiedDataset,
  instantiateClubsAndPlayersFromVerifiedDataset,
} from './fmDatabaseService';
import { computeTeamTacticalProfile } from './fmMatchEngine';
import {
  FMClub,
  FMCompetitionType,
  FMCupCompetition,
  FMFinancialTx,
  FMFixture,
  FMLeague,
  FMManagerProfile,
  FMNewsArticle,
  FMPlayer,
  FMPosition,
  FMSaveState,
  FMSeasonAwards,
  FMTableRow,
  FMTransferOffer,
} from '../types/footballManager';

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function formatMoneyShort(eur: number, sym: '€' | '£' = '€'): string {
  const abs = Math.abs(eur);
  const sign = eur < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}${sym}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}${sym}${Math.round(abs / 1_000)}K`;
  return `${sign}${sym}${Math.round(abs)}`;
}

export function getSeasonDateLabel(seasonYearStart: number, weekIndex: number): string {
  // Week 1 starts mid-August (e.g. 2026-08-15), ~44 weeks to May next year
  const start = new Date(Date.UTC(seasonYearStart, 7, 15));
  start.setUTCDate(start.getUTCDate() + (weekIndex - 1) * 7);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[start.getUTCMonth()]} ${start.getUTCDate()}, ${start.getUTCFullYear()}`;
}

export function isTransferWindowWeek(weekIndex: number): { open: boolean; label: string } {
  if (weekIndex <= 4) return { open: true, label: 'Summer Window Open' };
  if (weekIndex >= 21 && weekIndex <= 24) return { open: true, label: 'January Window Open' };
  return { open: false, label: weekIndex < 21 ? 'Window Closed (Opens Jan)' : 'Window Closed (Opens Summer)' };
}

export function sortTableRows(rows: FMTableRow[], clubs: Record<string, FMClub>): FMTableRow[] {
  return [...rows].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.gd !== a.gd) return b.gd - a.gd;
    if (b.gf !== a.gf) return b.gf - a.gf;
    return (clubs[a.clubId]?.name || '').localeCompare(clubs[b.clubId]?.name || '');
  });
}

function generateRoundRobinFixtures(
  league: FMLeague,
  clubIds: string[],
  seasonYearStart: number
): FMFixture[] {
  const teams = [...clubIds];
  // Shuffle deterministically-ish on career start
  for (let i = teams.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [teams[i], teams[j]] = [teams[j], teams[i]];
  }
  if (teams.length % 2 !== 0) teams.push('BYE');
  const n = teams.length;
  const half = n / 2;
  const roundsFirstHalf: [string, string][][] = [];
  const working = [...teams];

  for (let r = 0; r < n - 1; r++) {
    const roundPairs: [string, string][] = [];
    for (let i = 0; i < half; i++) {
      const t1 = working[i];
      const t2 = working[n - 1 - i];
      if (t1 !== 'BYE' && t2 !== 'BYE') {
        if ((r + i) % 2 === 0) roundPairs.push([t1, t2]);
        else roundPairs.push([t2, t1]);
      }
    }
    roundsFirstHalf.push(roundPairs);
    const fixed = working[0];
    const rotated = [working[n - 1], ...working.slice(1, n - 1)];
    working.splice(0, n, fixed, ...rotated);
  }

  const allRounds = [
    ...roundsFirstHalf,
    ...roundsFirstHalf.map((pairs) => pairs.map(([h, a]) => [a, h] as [string, string])),
  ];

  // Map matchdays cleanly into weeks 1..40 leaving weeks 41..44 for cup finals
  const totalMds = allRounds.length;
  const fixtures: FMFixture[] = [];

  allRounds.forEach((pairs, idx) => {
    const matchday = idx + 1;
    const weekIndex = Math.max(1, Math.min(40, Math.round(1 + (idx / Math.max(1, totalMds - 1)) * 38)));
    const dateStr = getSeasonDateLabel(seasonYearStart, weekIndex);
    pairs.forEach(([homeClubId, awayClubId], pIdx) => {
      fixtures.push({
        id: `fx_${league.id}_md${matchday}_${pIdx}`,
        competitionType: 'league',
        competitionId: league.id,
        competitionName: league.name,
        roundLabel: `Matchday ${matchday}`,
        matchday,
        weekIndex,
        dateStr,
        homeClubId,
        awayClubId,
        played: false,
        homeGoals: 0,
        awayGoals: 0,
        extraTime: false,
        penalties: null,
        events: [],
        stats: null,
        ratings: {},
        motmPlayerId: null,
        homeScorers: [],
        awayScorers: [],
      });
    });
  });

  return fixtures;
}

function buildKnockoutRoundFixtures(
  compId: string,
  compName: string,
  compType: FMCompetitionType,
  roundLabel: string,
  clubIds: string[],
  weekIndex: number,
  seasonYearStart: number
): FMFixture[] {
  const pool = [...clubIds];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const fixtures: FMFixture[] = [];
  const dateStr = getSeasonDateLabel(seasonYearStart, weekIndex);
  for (let i = 0; i + 1 < pool.length; i += 2) {
    fixtures.push({
      id: `fx_${compId}_${roundLabel.replace(/\s+/g, '')}_${i / 2}_${Math.random().toString(36).slice(2, 5)}`,
      competitionType: compType,
      competitionId: compId,
      competitionName: compName,
      roundLabel,
      matchday: weekIndex,
      weekIndex,
      dateStr,
      homeClubId: pool[i],
      awayClubId: pool[i + 1],
      played: false,
      homeGoals: 0,
      awayGoals: 0,
      extraTime: false,
      penalties: null,
      events: [],
      stats: null,
      ratings: {},
      motmPlayerId: null,
      homeScorers: [],
      awayScorers: [],
    });
  }
  return fixtures;
}

function setupSeasonCupsAndEurope(
  leagues: FMLeague[],
  clubs: Record<string, FMClub>,
  seasonYearStart: number,
  prevStandingsByLeague?: Record<string, string[]>
): { cups: Record<string, FMCupCompetition>; cupFixtures: FMFixture[] } {
  const cups: Record<string, FMCupCompetition> = {};
  const cupFixtures: FMFixture[] = [];

  // 1. Domestic Cups per Country
  const countries = Array.from(new Set(leagues.map((l) => l.country)));
  countries.forEach((country) => {
    const countryLeagues = leagues.filter((l) => l.country === country);
    const primary = countryLeagues.find((l) => l.tier === 1) || countryLeagues[0];
    const cupName = primary.domesticCupName;
    const compId = `cup_${country.toLowerCase()}`;
    const countryClubs = Object.values(clubs)
      .filter((c) => c.country === country)
      .sort((a, b) => b.reputation - a.reputation)
      .slice(0, 16)
      .map((c) => c.id);

    // Ensure power of 2 <= 16
    const size = countryClubs.length >= 16 ? 16 : countryClubs.length >= 8 ? 8 : 4;
    const entrants = countryClubs.slice(0, size);
    const roundNames =
      size === 16
        ? ['Round of 16', 'Quarter-Finals', 'Semi-Finals', 'Final']
        : size === 8
        ? ['Quarter-Finals', 'Semi-Finals', 'Final']
        : ['Semi-Finals', 'Final'];

    cups[compId] = {
      id: compId,
      name: cupName,
      country,
      type: 'domestic_cup',
      participantClubIds: entrants,
      remainingClubIds: entrants,
      currentRound: 0,
      roundNames,
      winnerClubId: null,
      finished: false,
    };

    const startWeek = size === 16 ? 10 : size === 8 ? 18 : 26;
    cupFixtures.push(
      ...buildKnockoutRoundFixtures(compId, cupName, 'domestic_cup', roundNames[0], entrants, startWeek, seasonYearStart)
    );
  });

  // 2. UEFA European Competitions (Strictly Qualified Top-Flight Clubs Only!)
  const uclQualified: string[] = [];
  const uelQualified: string[] = [];
  const ueclQualified: string[] = [];

  leagues
    .filter((l) => l.tier === 1)
    .forEach((l) => {
      const ordered = prevStandingsByLeague?.[l.id]
        ? prevStandingsByLeague[l.id]
        : Object.values(clubs)
            .filter((c) => c.leagueId === l.id)
            .sort((a, b) => b.reputation - a.reputation)
            .map((c) => c.id);

      const uclCount = Math.min(l.uclSpots, ordered.length);
      const uelCount = Math.min(l.uelSpots, Math.max(0, ordered.length - uclCount));
      const ueclCount = Math.min(l.ueclSpots, Math.max(0, ordered.length - uclCount - uelCount));

      uclQualified.push(...ordered.slice(0, uclCount));
      uelQualified.push(...ordered.slice(uclCount, uclCount + uelCount));
      ueclQualified.push(...ordered.slice(uclCount + uelCount, uclCount + uelCount + ueclCount));
    });

  const trimPow2 = (arr: string[], target: number) => arr.slice(0, Math.min(arr.length, target));
  const uclEntrants = trimPow2(uclQualified, 16);
  const uelEntrants = trimPow2(uelQualified, 16);
  const ueclEntrants = trimPow2(ueclQualified, 8);

  const euroSpecs: {
    id: string;
    name: string;
    type: FMCompetitionType;
    entrants: string[];
    startWeek: number;
  }[] = [
    { id: 'uefa_ucl', name: 'UEFA Champions League', type: 'ucl', entrants: uclEntrants, startWeek: 7 },
    { id: 'uefa_uel', name: 'UEFA Europa League', type: 'uel', entrants: uelEntrants, startWeek: 8 },
    { id: 'uefa_uecl', name: 'UEFA Conference League', type: 'uecl', entrants: ueclEntrants, startWeek: 9 },
  ];

  euroSpecs.forEach((spec) => {
    if (spec.entrants.length < 4) return;
    const size = spec.entrants.length >= 16 ? 16 : spec.entrants.length >= 8 ? 8 : 4;
    const slice = spec.entrants.slice(0, size);
    const roundNames =
      size === 16
        ? ['Round of 16', 'Quarter-Finals', 'Semi-Finals', 'Final']
        : size === 8
        ? ['Quarter-Finals', 'Semi-Finals', 'Final']
        : ['Semi-Finals', 'Final'];

    cups[spec.id] = {
      id: spec.id,
      name: spec.name,
      country: 'Europe',
      type: spec.type,
      participantClubIds: slice,
      remainingClubIds: slice,
      currentRound: 0,
      roundNames,
      winnerClubId: null,
      finished: false,
    };

    cupFixtures.push(
      ...buildKnockoutRoundFixtures(spec.id, spec.name, spec.type, roundNames[0], slice, spec.startWeek, seasonYearStart)
    );
  });

  return { cups, cupFixtures };
}

export function createNewCareerState(params: {
  accountUid: string;
  accountUsername: string;
  userClubId: string;
  managerName: string;
  managerNationality: string;
  managerAge: number;
  assumeExistingCoach?: boolean;
  allowFictionalPlayers?: boolean;
}): FMSaveState {
  const verifiedDataset = getActiveVerifiedDataset();
  const leagues = verifiedDataset.leagues.map((l) => ({ ...l }));
  const { clubs, players } = instantiateClubsAndPlayersFromVerifiedDataset(verifiedDataset);

  const chosenClub = clubs[params.userClubId] || Object.values(clubs)[0];
  const resolvedManagerName = params.assumeExistingCoach
    ? chosenClub.startingManager
    : params.managerName.trim() || params.accountUsername || 'Manager';

  chosenClub.startingManager = resolvedManagerName;
  chosenClub.managerIsVerified = true;

  const tables: Record<string, FMTableRow[]> = {};
  const fixtures: FMFixture[] = [];

  leagues.forEach((l) => {
    const clubIds = Object.values(clubs)
      .filter((c) => c.leagueId === l.id)
      .map((c) => c.id);
    tables[l.id] = sortTableRows(
      clubIds.map((clubId) => ({
        clubId,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        gf: 0,
        ga: 0,
        gd: 0,
        points: 0,
        form: [],
      })),
      clubs
    );
    fixtures.push(...generateRoundRobinFixtures(l, clubIds, 2026));
  });

  const { cups, cupFixtures } = setupSeasonCupsAndEurope(leagues, clubs, 2026);
  fixtures.push(...cupFixtures);

  const userLeague = leagues.find((l) => l.id === chosenClub.leagueId);
  const manager: FMManagerProfile = {
    name: resolvedManagerName,
    nationality: params.managerNationality || 'Nigeria',
    age: clamp(params.managerAge || 34, 24, 72),
    reputation: Math.max(55, chosenClub.reputation - 8),
    clubId: chosenClub.id,
    contractYearsLeft: 3,
    weeklySalaryEur: Math.max(12_000, Math.round(chosenClub.wageBudgetWeeklyEur * 0.035)),
    wins: 0,
    draws: 0,
    losses: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    trophies: [],
    history: [
      {
        clubId: chosenClub.id,
        clubName: chosenClub.name,
        leagueName: userLeague?.name || 'League',
        startSeason: '2026/27',
        endSeason: null,
        matches: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        trophies: [],
      },
    ],
  };

  const initialNews: FMNewsArticle[] = [
    {
      id: uid('news'),
      dateStr: getSeasonDateLabel(2026, 1),
      weekIndex: 1,
      category: 'Board & Jobs',
      headline: `${chosenClub.name} confirm ${resolvedManagerName} for 2026/27 campaign`,
      body: `The board at ${chosenClub.stadiumName} have backed ${resolvedManagerName} ahead of the ${userLeague?.name || ''} opener. Primary season target: ${chosenClub.objective}.`,
      relatedClubIds: [chosenClub.id],
    },
    {
      id: uid('news'),
      dateStr: getSeasonDateLabel(2026, 1),
      weekIndex: 1,
      category: 'Transfers',
      headline: '2026/27 Summer Transfer Window Open Across Europe',
      body: `Clubs across England, Spain, Italy, Germany, France, Portugal, and the Netherlands are active in the market ahead of opening matchday fixtures.`,
      relatedClubIds: [],
    },
  ];

  const financesLog: FMFinancialTx[] = [
    {
      id: uid('fin'),
      dateStr: getSeasonDateLabel(2026, 1),
      weekIndex: 1,
      category: 'Sponsorship',
      description: '2026/27 Pre-season shirt & broadcast advance',
      amountEur: Math.round(chosenClub.transferBudgetEur * 0.15),
    },
  ];

  return {
    version: 1,
    accountUid: params.accountUid,
    accountUsername: params.accountUsername,
    savedAtIso: new Date().toISOString(),
    seasonYearStart: 2026,
    seasonLabel: '2026/27',
    currentWeek: 1,
    currentDateStr: getSeasonDateLabel(2026, 1),
    isTransferWindowOpen: true,
    transferWindowLabel: 'Summer Window Open',
    seasonEnded: false,
    userClubId: chosenClub.id,
    allowFictionalPlayers: Boolean(params.allowFictionalPlayers),
    databaseMeta: verifiedDataset.meta,
    manager,
    leagues,
    clubs,
    players,
    tables,
    fixtures,
    cups,
    incomingOffers: [],
    outgoingOffers: [],
    transferHistory: [],
    financesLog,
    news: initialNews,
    lastSeasonSummary: null,
    sackedAlert: null,
  };
}

// Fast O(1)-style tactical AI match simulator for ~100 other clubs/week
function simulateFastFixtureResult(
  fx: FMFixture,
  clubs: Record<string, FMClub>,
  players: Record<string, FMPlayer>,
  isKnockout: boolean
): {
  homeGoals: number;
  awayGoals: number;
  extraTime: boolean;
  penalties: { home: number; away: number } | null;
  homeScorers: string[];
  awayScorers: string[];
  goalPairs: { side: 'home' | 'away'; scorerId: string; assistId: string | null }[];
  homePossession: number;
  homeShots: number;
  awayShots: number;
  homeXI: string[];
  awayXI: string[];
  ratings: Record<string, number>;
  motmPlayerId: string | null;
} {
  const hc = clubs[fx.homeClubId];
  const ac = clubs[fx.awayClubId];
  const homeXI = hc?.startingXI?.length ? hc.startingXI : [];
  const awayXI = ac?.startingXI?.length ? ac.startingXI : [];

  const hp = computeTeamTacticalProfile(homeXI, players, hc.tactics, {}, [], true);
  const ap = computeTeamTacticalProfile(awayXI, players, ac.tactics, {}, [], false);

  const homeExp = clamp(1.38 + (hp.attack - ap.defense) * 0.042, 0.32, 3.6);
  const awayExp = clamp(1.08 + (ap.attack - hp.defense) * 0.042, 0.25, 3.3);

  const sampleGoals = (lambda: number): number => {
    let L = Math.exp(-lambda);
    let k = 0;
    let p = 1;
    do {
      k++;
      p *= Math.random();
    } while (p > L && k < 8);
    return k - 1;
  };

  let homeGoals = sampleGoals(homeExp);
  let awayGoals = sampleGoals(awayExp);
  let extraTime = false;
  let penalties: { home: number; away: number } | null = null;

  if (isKnockout && homeGoals === awayGoals) {
    extraTime = true;
    if (Math.random() < 0.35) homeGoals++;
    else if (Math.random() < 0.32) awayGoals++;
    if (homeGoals === awayGoals) {
      const hPen = 4 + (Math.random() < 0.45 ? 1 : 0);
      let aPen = 4 + (Math.random() < 0.45 ? 1 : 0);
      if (hPen === aPen) {
        if (Math.random() < 0.52) penalties = { home: hPen + 1, away: aPen };
        else penalties = { home: hPen, away: aPen + 1 };
      } else {
        penalties = { home: hPen, away: aPen };
      }
    }
  }

  const pickScorerFromXI = (xi: string[]): { scorerId: string; assistId: string | null } => {
    const outfield = xi.filter((id) => players[id] && players[id].position !== 'GK');
    const pool = outfield.length ? outfield : xi;
    if (!pool.length) return { scorerId: '', assistId: null };
    const weights = pool.map((id) => {
      const grp = getPositionGroup(players[id].position);
      return grp === 'ATT' ? 5 : grp === 'MID' ? 2.2 : 0.45;
    });
    const tot = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * tot;
    let scorerId = pool[0];
    for (let i = 0; i < pool.length; i++) {
      r -= weights[i];
      if (r <= 0) {
        scorerId = pool[i];
        break;
      }
    }
    const creators = pool.filter((id) => id !== scorerId);
    const assistId = creators.length && Math.random() < 0.72 ? creators[Math.floor(Math.random() * creators.length)] : null;
    return { scorerId, assistId };
  };

  const homeScorers: string[] = [];
  const awayScorers: string[] = [];
  const goalPairs: { side: 'home' | 'away'; scorerId: string; assistId: string | null }[] = [];

  for (let i = 0; i < homeGoals; i++) {
    const res = pickScorerFromXI(homeXI);
    if (res.scorerId) {
      homeScorers.push(players[res.scorerId]?.name || 'Scorer');
      goalPairs.push({ side: 'home', scorerId: res.scorerId, assistId: res.assistId });
    }
  }
  for (let i = 0; i < awayGoals; i++) {
    const res = pickScorerFromXI(awayXI);
    if (res.scorerId) {
      awayScorers.push(players[res.scorerId]?.name || 'Scorer');
      goalPairs.push({ side: 'away', scorerId: res.scorerId, assistId: res.assistId });
    }
  }

  const ratings: Record<string, number> = {};
  let bestId: string | null = null;
  let bestScore = -1;
  const assignR = (xi: string[], diff: number) => {
    xi.forEach((id) => {
      const goalsBy = goalPairs.filter((g) => g.scorerId === id).length;
      const astBy = goalPairs.filter((g) => g.assistId === id).length;
      const r = Number(clamp(6.3 + diff * 0.25 + goalsBy * 1.1 + astBy * 0.65 + (Math.random() - 0.5) * 0.7, 4.5, 9.9).toFixed(1));
      ratings[id] = r;
      if (r > bestScore) {
        bestScore = r;
        bestId = id;
      }
    });
  };
  assignR(homeXI, homeGoals - awayGoals);
  assignR(awayXI, awayGoals - homeGoals);

  const possSum = hp.possessionWeight + ap.possessionWeight;
  const homePossession = Math.round(clamp((hp.possessionWeight / possSum) * 100, 28, 72));
  const homeShots = Math.max(homeGoals + 2, Math.round(7 + homeExp * 4 + Math.random() * 5));
  const awayShots = Math.max(awayGoals + 1, Math.round(6 + awayExp * 4 + Math.random() * 5));

  return {
    homeGoals,
    awayGoals,
    extraTime,
    penalties,
    homeScorers,
    awayScorers,
    goalPairs,
    homePossession,
    homeShots,
    awayShots,
    homeXI,
    awayXI,
    ratings,
    motmPlayerId: bestId,
  };
}

export function applyMatchOutcomeToSave(
  save: FMSaveState,
  fixtureId: string,
  outcome: {
    homeGoals: number;
    awayGoals: number;
    extraTime?: boolean;
    penalties?: { home: number; away: number } | null;
    events?: FMFixture['events'];
    stats?: FMFixture['stats'];
    ratings: Record<string, number>;
    motmPlayerId: string | null;
    homeScorers: string[];
    awayScorers: string[];
    goalPairs?: { side: 'home' | 'away'; scorerId: string; assistId: string | null }[];
    participatingIds: string[];
    yellowIds?: string[];
    redIds?: string[];
  }
): void {
  const fx = save.fixtures.find((f) => f.id === fixtureId);
  if (!fx || fx.played) return;

  fx.played = true;
  fx.homeGoals = outcome.homeGoals;
  fx.awayGoals = outcome.awayGoals;
  fx.extraTime = Boolean(outcome.extraTime);
  fx.penalties = outcome.penalties || null;
  fx.events = outcome.events || [];
  fx.stats = outcome.stats || null;
  fx.ratings = outcome.ratings;
  fx.motmPlayerId = outcome.motmPlayerId;
  fx.homeScorers = outcome.homeScorers;
  fx.awayScorers = outcome.awayScorers;

  // 1. Update league table
  if (fx.competitionType === 'league' && save.tables[fx.competitionId]) {
    const rows = save.tables[fx.competitionId];
    const hRow = rows.find((r) => r.clubId === fx.homeClubId);
    const aRow = rows.find((r) => r.clubId === fx.awayClubId);
    if (hRow && aRow) {
      hRow.played++;
      aRow.played++;
      hRow.gf += fx.homeGoals;
      hRow.ga += fx.awayGoals;
      hRow.gd = hRow.gf - hRow.ga;
      aRow.gf += fx.awayGoals;
      aRow.ga += fx.homeGoals;
      aRow.gd = aRow.gf - aRow.ga;
      if (fx.homeGoals > fx.awayGoals) {
        hRow.won++;
        hRow.points += 3;
        aRow.lost++;
        hRow.form = [...hRow.form, 'W' as const].slice(-5);
        aRow.form = [...aRow.form, 'L' as const].slice(-5);
      } else if (fx.homeGoals < fx.awayGoals) {
        aRow.won++;
        aRow.points += 3;
        hRow.lost++;
        hRow.form = [...hRow.form, 'L' as const].slice(-5);
        aRow.form = [...aRow.form, 'W' as const].slice(-5);
      } else {
        hRow.drawn++;
        aRow.drawn++;
        hRow.points++;
        aRow.points++;
        hRow.form = [...hRow.form, 'D' as const].slice(-5);
        aRow.form = [...aRow.form, 'D' as const].slice(-5);
      }
      save.tables[fx.competitionId] = sortTableRows(rows, save.clubs);
    }
  }

  // 2. Update participating players' season & career stats
  const seen = new Set<string>(outcome.participatingIds);
  seen.forEach((pid) => {
    const p = save.players[pid];
    if (!p) return;
    p.seasonStats.apps++;
    p.careerStats.apps++;
    const r = outcome.ratings[pid];
    if (typeof r === 'number') {
      p.seasonStats.ratingSum += r;
      p.seasonStats.ratedApps++;
      p.form = r >= 8.0 ? 'Supersonic' : r >= 7.0 ? 'Good' : r < 5.9 ? 'Poor' : 'Average';
    }
    const isHomeSide = p.clubId === fx.homeClubId;
    const conceded = isHomeSide ? fx.awayGoals : fx.homeGoals;
    if (conceded === 0 && (p.position === 'GK' || getPositionGroup(p.position) === 'DEF')) {
      p.seasonStats.cleanSheets++;
    }
    if (outcome.motmPlayerId === pid) {
      p.seasonStats.motmCount++;
      p.morale = clamp(p.morale + 6, 10, 100);
    }
    // Drain match fitness slightly
    p.fitness = clamp(p.fitness - 9, 45, 100);
    p.sharpness = clamp(p.sharpness + 3, 50, 100);
  });

  if (outcome.events && outcome.events.length > 0) {
    outcome.events.forEach((ev) => {
      if (ev.type === 'goal') {
        const scorer = save.players[ev.playerId];
        if (scorer) {
          scorer.seasonStats.goals++;
          scorer.careerStats.goals++;
          scorer.morale = clamp(scorer.morale + 4, 10, 100);
        }
        if (ev.assistPlayerId) {
          const assister = save.players[ev.assistPlayerId];
          if (assister) {
            assister.seasonStats.assists++;
            assister.careerStats.assists++;
            assister.morale = clamp(assister.morale + 2, 10, 100);
          }
        }
      } else if (ev.type === 'yellow_card') {
        const p = save.players[ev.playerId];
        if (p) p.seasonStats.yellowCards++;
      } else if (ev.type === 'red_card') {
        const p = save.players[ev.playerId];
        if (p) {
          p.seasonStats.redCards++;
          p.morale = clamp(p.morale - 6, 10, 100);
        }
      }
    });
  } else if (outcome.goalPairs) {
    outcome.goalPairs.forEach((gp) => {
      const scorer = save.players[gp.scorerId];
      if (scorer) {
        scorer.seasonStats.goals++;
        scorer.careerStats.goals++;
      }
      if (gp.assistId) {
        const assister = save.players[gp.assistId];
        if (assister) {
          assister.seasonStats.assists++;
          assister.careerStats.assists++;
        }
      }
    });
  }

  // 3. Update User Manager & Finances if user club played
  const isUserHome = fx.homeClubId === save.userClubId;
  const isUserAway = fx.awayClubId === save.userClubId;
  if (isUserHome || isUserAway) {
    const userClub = save.clubs[save.userClubId];
    const oppClub = save.clubs[isUserHome ? fx.awayClubId : fx.homeClubId];
    const gf = isUserHome ? fx.homeGoals : fx.awayGoals;
    const ga = isUserHome ? fx.awayGoals : fx.homeGoals;
    const won =
      gf > ga ||
      (fx.penalties && ((isUserHome && fx.penalties.home > fx.penalties.away) || (!isUserHome && fx.penalties.away > fx.penalties.home)));
    const drew = gf === ga && !fx.penalties;

    save.manager.goalsFor += gf;
    save.manager.goalsAgainst += ga;
    if (won) {
      save.manager.wins++;
      save.manager.reputation = clamp(save.manager.reputation + 0.6, 20, 99);
      userClub.boardConfidence = clamp(userClub.boardConfidence + 3, 5, 100);
    } else if (drew) {
      save.manager.draws++;
      userClub.boardConfidence = clamp(userClub.boardConfidence + (oppClub.reputation > userClub.reputation ? 1 : -1), 5, 100);
    } else {
      save.manager.losses++;
      save.manager.reputation = clamp(save.manager.reputation - 0.5, 20, 99);
      userClub.boardConfidence = clamp(userClub.boardConfidence - 4, 5, 100);
    }

    const activeHist = save.manager.history[save.manager.history.length - 1];
    if (activeHist && activeHist.clubId === userClub.id) {
      activeHist.matches++;
      if (won) activeHist.wins++;
      else if (drew) activeHist.draws++;
      else activeHist.losses++;
    }

    if (isUserHome) {
      const gate = userClub.matchdayRevenueBaseEur;
      userClub.clubBalanceEur += gate;
      save.financesLog.unshift({
        id: uid('fin'),
        dateStr: fx.dateStr,
        weekIndex: fx.weekIndex,
        category: 'Matchday',
        description: `Gate & hospitality vs ${oppClub?.name} (${fx.competitionName})`,
        amountEur: gate,
      });
    }

    const headline = won
      ? `${userClub.name} ${gf}-${ga} ${oppClub?.name}: ${save.manager.name}'s side claim ${fx.competitionName} victory`
      : drew
      ? `Spoils shared as ${userClub.name} draw ${gf}-${ga} with ${oppClub?.name}`
      : `${oppClub?.name} edge ${userClub.name} ${ga}-${gf} in ${fx.competitionName}`;

    save.news.unshift({
      id: uid('news'),
      dateStr: fx.dateStr,
      weekIndex: fx.weekIndex,
      category: 'Match Report',
      headline,
      body: `${fx.roundLabel} at ${save.clubs[fx.homeClubId]?.stadiumName}. Scorers: ${
        [...fx.homeScorers, ...fx.awayScorers].join(', ') || 'Goalless stalemate'
      }.`,
      relatedClubIds: [fx.homeClubId, fx.awayClubId],
    });
  }
}

export function advanceCupKnockoutRounds(save: FMSaveState): void {
  Object.values(save.cups).forEach((cup) => {
    if (cup.finished) return;
    const roundName = cup.roundNames[cup.currentRound];
    if (!roundName) {
      cup.finished = true;
      return;
    }
    const roundFixtures = save.fixtures.filter(
      (f) => f.competitionId === cup.id && f.roundLabel === roundName
    );
    if (roundFixtures.length === 0 || roundFixtures.some((f) => !f.played)) return;

    const winners: string[] = [];
    roundFixtures.forEach((f) => {
      if (f.homeGoals > f.awayGoals) winners.push(f.homeClubId);
      else if (f.awayGoals > f.homeGoals) winners.push(f.awayClubId);
      else if (f.penalties) {
        winners.push(f.penalties.home > f.penalties.away ? f.homeClubId : f.awayClubId);
      } else {
        winners.push(f.homeClubId);
      }
    });

    cup.remainingClubIds = winners;

    if (winners.length === 1 || cup.currentRound >= cup.roundNames.length - 1) {
      const championId = winners[0];
      cup.winnerClubId = championId;
      cup.finished = true;
      const champ = save.clubs[championId];
      if (champ) {
        const prize = cup.type === 'ucl' ? 28_000_000 : cup.type === 'uel' ? 14_000_000 : 5_000_000;
        champ.clubBalanceEur += prize;
        champ.transferBudgetEur += Math.round(prize * 0.45);
        if (championId === save.userClubId) {
          save.manager.trophies.push({ name: cup.name, season: save.seasonLabel, clubName: champ.name });
          const activeHist = save.manager.history[save.manager.history.length - 1];
          if (activeHist) activeHist.trophies.push(`${cup.name} (${save.seasonLabel})`);
          save.financesLog.unshift({
            id: uid('fin'),
            dateStr: save.currentDateStr,
            weekIndex: save.currentWeek,
            category: 'Prize Money',
            description: `Winners prize for ${cup.name}`,
            amountEur: prize,
          });
        }
        save.news.unshift({
          id: uid('news'),
          dateStr: save.currentDateStr,
          weekIndex: save.currentWeek,
          category: 'Cup',
          headline: `${champ.name} lift the ${cup.name}!`,
          body: `${champ.name} are crowned ${save.seasonLabel} ${cup.name} champions after triumphing in the ${roundName}.`,
          relatedClubIds: [championId],
        });
      }
    } else {
      cup.currentRound++;
      const nextRoundName = cup.roundNames[cup.currentRound];
      const nextWeek = Math.min(43, save.currentWeek + 4);
      const nextFixtures = buildKnockoutRoundFixtures(
        cup.id,
        cup.name,
        cup.type,
        nextRoundName,
        winners,
        nextWeek,
        save.seasonYearStart
      );
      save.fixtures.push(...nextFixtures);
    }
  });
}

function buildSeasonEndAwards(save: FMSaveState): FMSeasonAwards {
  const leagueChampions: Record<string, string> = {};
  save.leagues.forEach((l) => {
    const top = save.tables[l.id]?.[0];
    if (top) {
      const champ = save.clubs[top.clubId];
      leagueChampions[l.name] = champ?.name || top.clubId;
      if (top.clubId === save.userClubId) {
        save.manager.trophies.push({ name: l.name, season: save.seasonLabel, clubName: champ.name });
        const activeHist = save.manager.history[save.manager.history.length - 1];
        if (activeHist) activeHist.trophies.push(`${l.name} (${save.seasonLabel})`);
      }
    }
  });

  const cupWinners: Record<string, string> = {};
  Object.values(save.cups).forEach((c) => {
    if (c.winnerClubId) {
      cupWinners[c.name] = save.clubs[c.winnerClubId]?.name || c.winnerClubId;
    }
  });

  const allPlayers = Object.values(save.players);
  const topScorerPlayer = [...allPlayers].sort((a, b) => b.seasonStats.goals - a.seasonStats.goals)[0];
  const topAssistPlayer = [...allPlayers].sort((a, b) => b.seasonStats.assists - a.seasonStats.assists)[0];
  const topRatedPlayer = [...allPlayers]
    .filter((p) => p.seasonStats.ratedApps >= 8)
    .sort((a, b) => b.seasonStats.ratingSum / b.seasonStats.ratedApps - a.seasonStats.ratingSum / a.seasonStats.ratedApps)[0];

  const userClub = save.clubs[save.userClubId];
  const userLeague = save.leagues.find((l) => l.id === userClub?.leagueId);
  const topChampClub = save.tables[userLeague?.id || 'eng_pl']?.[0];
  const motmChamp = topChampClub ? save.clubs[topChampClub.clubId] : userClub;

  return {
    seasonLabel: save.seasonLabel,
    leagueChampions,
    cupWinners,
    topScorer: topScorerPlayer
      ? {
          playerName: topScorerPlayer.name,
          clubName: save.clubs[topScorerPlayer.clubId]?.name || '',
          goals: topScorerPlayer.seasonStats.goals,
          leagueName: save.leagues.find((l) => l.id === save.clubs[topScorerPlayer.clubId]?.leagueId)?.name || '',
        }
      : null,
    topAssister: topAssistPlayer
      ? {
          playerName: topAssistPlayer.name,
          clubName: save.clubs[topAssistPlayer.clubId]?.name || '',
          assists: topAssistPlayer.seasonStats.assists,
          leagueName: save.leagues.find((l) => l.id === save.clubs[topAssistPlayer.clubId]?.leagueId)?.name || '',
        }
      : null,
    playerOfTheSeason: topRatedPlayer
      ? {
          playerName: topRatedPlayer.name,
          clubName: save.clubs[topRatedPlayer.clubId]?.name || '',
          rating: Number((topRatedPlayer.seasonStats.ratingSum / topRatedPlayer.seasonStats.ratedApps).toFixed(2)),
        }
      : null,
    managerOfTheSeason: motmChamp
      ? {
          managerName: motmChamp.startingManager,
          clubName: motmChamp.name,
          leagueName: save.leagues.find((l) => l.id === motmChamp.leagueId)?.name || '',
        }
      : null,
    promotions: [],
    relegations: [],
    retiredPlayersCount: 0,
    regensAddedCount: 0,
  };
}

export function simulateWeekInWorld(prev: FMSaveState): FMSaveState {
  const save: FMSaveState = JSON.parse(JSON.stringify(prev));
  if (save.seasonEnded) return save;

  const week = save.currentWeek;

  // 1. Simulate all remaining fixtures for this week (including user's if manager clicked Advance Week cleanly)
  const weekFixtures = save.fixtures.filter((f) => f.weekIndex === week && !f.played);
  weekFixtures.forEach((fx) => {
    const isKnockout = fx.competitionType !== 'league';
    const sim = simulateFastFixtureResult(fx, save.clubs, save.players, isKnockout);
    applyMatchOutcomeToSave(save, fx.id, {
      homeGoals: sim.homeGoals,
      awayGoals: sim.awayGoals,
      extraTime: sim.extraTime,
      penalties: sim.penalties,
      stats: {
        homePossession: sim.homePossession,
        awayPossession: 100 - sim.homePossession,
        homeShots: sim.homeShots,
        awayShots: sim.awayShots,
        homeShotsOnTarget: Math.max(sim.homeGoals, Math.round(sim.homeShots * 0.44)),
        awayShotsOnTarget: Math.max(sim.awayGoals, Math.round(sim.awayShots * 0.44)),
        homeCorners: Math.round(sim.homeShots * 0.35),
        awayCorners: Math.round(sim.awayShots * 0.35),
        homeFouls: 9 + Math.floor(Math.random() * 6),
        awayFouls: 9 + Math.floor(Math.random() * 6),
        homeOffsides: Math.floor(Math.random() * 4),
        awayOffsides: Math.floor(Math.random() * 4),
        homeXG: Number((sim.homeShots * 0.11 + sim.homeGoals * 0.2).toFixed(2)),
        awayXG: Number((sim.awayShots * 0.11 + sim.awayGoals * 0.2).toFixed(2)),
        homeYellows: Math.floor(Math.random() * 3),
        awayYellows: Math.floor(Math.random() * 3),
        homeReds: 0,
        awayReds: 0,
      },
      ratings: sim.ratings,
      motmPlayerId: sim.motmPlayerId,
      homeScorers: sim.homeScorers,
      awayScorers: sim.awayScorers,
      goalPairs: sim.goalPairs,
      participatingIds: [...sim.homeXI, ...sim.awayXI],
    });
  });

  // 2. Progress knockout rounds
  advanceCupKnockoutRounds(save);

  // 3. Weekly Finances for User Club (wages & TV/sponsor trickle)
  const userClub = save.clubs[save.userClubId];
  if (userClub) {
    const squad = Object.values(save.players).filter((p) => p.clubId === userClub.id);
    const weeklyWages = squad.reduce((s, p) => s + p.weeklyWageEur, 0);
    userClub.currentWageBillEur = weeklyWages;
    const weeklyTV = Math.round(userClub.reputation * (userClub.tier === 1 ? 19_000 : 6_500));
    userClub.clubBalanceEur = userClub.clubBalanceEur - weeklyWages + weeklyTV;

    save.financesLog.unshift(
      {
        id: uid('fin_w'),
        dateStr: save.currentDateStr,
        weekIndex: week,
        category: 'Wages',
        description: `Squad weekly payroll (${squad.length} players)`,
        amountEur: -weeklyWages,
      },
      {
        id: uid('fin_tv'),
        dateStr: save.currentDateStr,
        weekIndex: week,
        category: 'TV Rights',
        description: 'Weekly broadcast & commercial distribution',
        amountEur: weeklyTV,
      }
    );
    save.financesLog = save.financesLog.slice(0, 120);
  }

  // 4. Fitness recovery, Injuries healing/new, Youth development
  Object.values(save.players).forEach((p) => {
    if (p.injury) {
      p.injury.weeksRemaining--;
      if (p.injury.weeksRemaining <= 0) p.injury = null;
    } else {
      p.fitness = clamp(p.fitness + 11, 55, 100);
    }

    // Small seasonal attribute growth for high-potential U23s
    if (p.age <= 23 && p.overall < p.potential && Math.random() < 0.045) {
      p.overall = Math.min(p.potential, p.overall + 1);
      p.marketValueEur = calculateMarketValueEur(p.overall, p.potential, p.age);
    }

    // Small random injury check (~0.5% per player per week)
    if (!p.injury && Math.random() < 0.004) {
      const types = ['Hamstring Strain', 'Ankle Sprain', 'Groin Tightness', 'Knee Bruise'];
      const wks = 1 + Math.floor(Math.random() * 4);
      p.injury = { type: types[Math.floor(Math.random() * types.length)], weeksRemaining: wks };
      if (p.clubId === save.userClubId) {
        save.news.unshift({
          id: uid('news_inj'),
          dateStr: save.currentDateStr,
          weekIndex: week,
          category: 'Injuries',
          headline: `Injury setback: ${p.name} ruled out for ${wks} week${wks > 1 ? 's' : ''}`,
          body: `Medical staff at ${userClub?.name} report ${p.name} sustained a ${p.injury.type} and will miss upcoming fixtures.`,
          relatedClubIds: [userClub?.id || ''],
        });
      }
    }

    // Decrement active loans
    if (p.loan) {
      p.loan.weeksRemaining--;
      if (p.loan.weeksRemaining <= 0) {
        p.clubId = p.loan.parentClubId;
        p.loan = null;
      }
    }
  });

  // Keep user club lineup healthy if a starter got injured
  if (userClub) {
    userClub.startingXI = userClub.startingXI.filter((id) => save.players[id] && !save.players[id].injury);
    if (userClub.startingXI.length < 11) {
      const repaired = autoPickClubLineup(
        userClub,
        Object.values(save.players).filter((p) => p.clubId === userClub.id)
      );
      userClub.startingXI = repaired.startingXI;
      userClub.bench = repaired.bench;
    }
  }

  // 5. AI-to-AI Transfers & Incoming Bids on Transfer-Listed User Players when window is open
  const nextWeek = week + 1;
  const winState = isTransferWindowWeek(nextWeek);
  save.isTransferWindowOpen = winState.open;
  save.transferWindowLabel = winState.label;

  if (save.isTransferWindowOpen) {
    const clubList = Object.values(save.clubs);
    // 1-2 AI-to-AI deals per open week for realism
    for (let k = 0; k < 2; k++) {
      const buyer = clubList[Math.floor(Math.random() * clubList.length)];
      const candidates = Object.values(save.players).filter(
        (p) =>
          p.clubId !== save.userClubId &&
          p.clubId !== buyer.id &&
          !p.loan &&
          p.overall >= buyer.reputation - 5 &&
          p.overall <= buyer.reputation + 2 &&
          p.marketValueEur <= buyer.transferBudgetEur * 0.7
      );
      if (candidates.length > 0) {
        const target = candidates[Math.floor(Math.random() * candidates.length)];
        const seller = save.clubs[target.clubId];
        if (seller && seller.startingXI.includes(target.id) && Math.random() < 0.4) {
          const fee = Math.round(target.marketValueEur * (0.95 + Math.random() * 0.2));
          buyer.transferBudgetEur = Math.max(0, buyer.transferBudgetEur - fee);
          seller.transferBudgetEur += Math.round(fee * 0.75);
          target.clubId = buyer.id;
          const bAuto = autoPickClubLineup(
            buyer,
            Object.values(save.players).filter((p) => p.clubId === buyer.id)
          );
          buyer.startingXI = bAuto.startingXI;
          buyer.bench = bAuto.bench;
          const sAuto = autoPickClubLineup(
            seller,
            Object.values(save.players).filter((p) => p.clubId === seller.id)
          );
          seller.startingXI = sAuto.startingXI;
          seller.bench = sAuto.bench;
          save.transferHistory.unshift({
            id: uid('tr'),
            playerId: target.id,
            playerName: target.name,
            fromClubId: seller.id,
            fromClubName: seller.name,
            toClubId: buyer.id,
            toClubName: buyer.name,
            feeEur: fee,
            type: 'permanent',
            weekIndex: week,
            dateStr: save.currentDateStr,
            seasonLabel: save.seasonLabel,
          });
          if (fee >= 25_000_000) {
            save.news.unshift({
              id: uid('news_tr'),
              dateStr: save.currentDateStr,
              weekIndex: week,
              category: 'Transfers',
              headline: `CONFIRMED: ${buyer.name} sign ${target.name} for ${formatMoneyShort(fee)}`,
              body: `${buyer.name} have completed the permanent signing of ${target.name} (${target.overall} OVR) from ${seller.name}.`,
              relatedClubIds: [buyer.id, seller.id],
            });
          }
        }
      }
    }

    // Generate occasional incoming AI offers for transfer-listed or standout user players
    if (userClub && save.incomingOffers.filter((o) => o.status === 'pending').length < 4 && Math.random() < 0.6) {
      const userSquad = Object.values(save.players).filter((p) => p.clubId === userClub.id && !p.loan);
      const targets = userSquad.filter((p) => p.isTransferListed || p.overall >= userClub.reputation - 2);
      if (targets.length > 0) {
        const picked = targets[Math.floor(Math.random() * targets.length)];
        const richBuyers = clubList.filter(
          (c) => c.id !== userClub.id && c.transferBudgetEur >= picked.marketValueEur * 0.85
        );
        if (richBuyers.length > 0) {
          const bidder = richBuyers[Math.floor(Math.random() * richBuyers.length)];
          const bidFee = Math.round(picked.marketValueEur * (picked.isTransferListed ? 0.92 : 1.12));
          save.incomingOffers.unshift({
            id: uid('offer_in'),
            playerId: picked.id,
            playerName: picked.name,
            fromClubId: bidder.id,
            toClubId: userClub.id,
            direction: 'incoming',
            offerType: 'permanent',
            feeEur: bidFee,
            status: 'pending',
            createdWeek: week,
            message: `${bidder.name} have submitted an official transfer bid of ${formatMoneyShort(bidFee)} for ${picked.name}.`,
          });
        }
      }
    }
  }

  // 6. Check Job Security / Sacking risk after Week 14 if boardConfidence critically low
  if (userClub && week >= 14 && userClub.boardConfidence <= 16) {
    save.sackedAlert = `The board at ${userClub.name} have terminated your contract due to poor results (Confidence: ${userClub.boardConfidence}%). Use the Job Market to take charge of a new club!`;
    save.news.unshift({
      id: uid('news_sack'),
      dateStr: save.currentDateStr,
      weekIndex: week,
      category: 'Board & Jobs',
      headline: `BREAKING: ${userClub.name} part ways with ${save.manager.name}`,
      body: `After a difficult run dropped board confidence to ${userClub.boardConfidence}%, ${userClub.name} have relieved ${save.manager.name} of managerial duties.`,
      relatedClubIds: [userClub.id],
    });
  }

  // 7. Advance Week or Detect End of Season
  const anyUnplayed = save.fixtures.some((f) => !f.played);
  if (!anyUnplayed || week >= 44) {
    // Force finish any stray unplayed fixture cleanly
    save.fixtures
      .filter((f) => !f.played)
      .forEach((fx) => {
        const sim = simulateFastFixtureResult(fx, save.clubs, save.players, fx.competitionType !== 'league');
        applyMatchOutcomeToSave(save, fx.id, {
          homeGoals: sim.homeGoals,
          awayGoals: sim.awayGoals,
          extraTime: sim.extraTime,
          penalties: sim.penalties,
          ratings: sim.ratings,
          motmPlayerId: sim.motmPlayerId,
          homeScorers: sim.homeScorers,
          awayScorers: sim.awayScorers,
          goalPairs: sim.goalPairs,
          participatingIds: [...sim.homeXI, ...sim.awayXI],
        });
      });
    advanceCupKnockoutRounds(save);
    save.seasonEnded = true;
    save.lastSeasonSummary = buildSeasonEndAwards(save);
  } else {
    save.currentWeek = nextWeek;
    save.currentDateStr = getSeasonDateLabel(save.seasonYearStart, nextWeek);
  }

  save.news = save.news.slice(0, 80);
  save.transferHistory = save.transferHistory.slice(0, 120);
  save.savedAtIso = new Date().toISOString();
  return save;
}

export function startNextSeason(prev: FMSaveState): FMSaveState {
  const save: FMSaveState = JSON.parse(JSON.stringify(prev));
  const summary = save.lastSeasonSummary || buildSeasonEndAwards(save);
  const promotions: { clubName: string; toLeague: string }[] = [];
  const relegations: { clubName: string; toLeague: string }[] = [];

  // 1. Capture sorted league finishes before swapping
  const prevStandingsByLeague: Record<string, string[]> = {};
  save.leagues.forEach((l) => {
    prevStandingsByLeague[l.id] = (save.tables[l.id] || []).map((r) => r.clubId);
  });

  // 2. Promotion & Relegation across paired countries
  const pairs: [string, string][] = [
    ['eng_pl', 'eng_champ'],
    ['esp_laliga', 'esp_segunda'],
    ['ita_seriea', 'ita_serieb'],
    ['ger_bundesliga', 'ger_2bundesliga'],
    ['fra_ligue1', 'fra_ligue2'],
  ];

  pairs.forEach(([t1Id, t2Id]) => {
    const l1 = save.leagues.find((l) => l.id === t1Id);
    const l2 = save.leagues.find((l) => l.id === t2Id);
    if (!l1 || !l2) return;
    const t1Order = prevStandingsByLeague[t1Id] || [];
    const t2Order = prevStandingsByLeague[t2Id] || [];
    const swapCount = Math.min(l1.relegationSpots || 2, l2.promotionSpots + (l2.playoffSpots > 0 ? 1 : 0), 3);

    const relegatedIds = t1Order.slice(-swapCount);
    const promotedIds = t2Order.slice(0, swapCount);

    relegatedIds.forEach((cid) => {
      const c = save.clubs[cid];
      if (c) {
        c.leagueId = t2Id;
        c.tier = 2;
        relegations.push({ clubName: c.name, toLeague: l2.name });
      }
    });
    promotedIds.forEach((cid) => {
      const c = save.clubs[cid];
      if (c) {
        c.leagueId = t1Id;
        c.tier = 1;
        c.transferBudgetEur += 12_000_000;
        promotions.push({ clubName: c.name, toLeague: l1.name });
      }
    });
  });

  // 3. Aging, Development, Decline, Retirements & Academy Regens
  let retiredPlayersCount = 0;
  let regensAddedCount = 0;
  const retiredClubs: string[] = [];

  Object.values(save.players).forEach((p) => {
    p.age++;
    p.contractYears = Math.max(0, p.contractYears - 1);
    p.seasonStats = {
      apps: 0,
      goals: 0,
      assists: 0,
      cleanSheets: 0,
      yellowCards: 0,
      redCards: 0,
      ratingSum: 0,
      ratedApps: 0,
      motmCount: 0,
    };
    p.fitness = 96;
    p.sharpness = 85;
    p.injury = null;

    if (p.age <= 24 && p.overall < p.potential) {
      const gain = Math.min(p.potential - p.overall, 1 + Math.floor(Math.random() * 2));
      p.overall += gain;
    } else if (p.age >= 32) {
      const drop = p.age >= 35 ? 2 : 1;
      p.overall = Math.max(54, p.overall - drop);
    }

    if (p.contractYears === 0) {
      // Auto renew key players cleanly
      p.contractYears = 2;
      p.contractExpiryYear = save.seasonYearStart + 3;
    }

    p.marketValueEur = calculateMarketValueEur(p.overall, p.potential, p.age);

    if (p.age >= 38 || (p.age >= 35 && Math.random() < 0.45)) {
      retiredClubs.push(p.clubId);
      delete save.players[p.id];
      retiredPlayersCount++;
    }
  });

  // Generate clearly-labeled fictional 17yo Academy Regens ONLY if enabled by user preference
  if (save.allowFictionalPlayers) {
  const regenTargetClubs = Array.from(new Set([...retiredClubs, save.userClubId]));
  const regenPositions: FMPosition[] = ['GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'RW', 'ST'];
  regenTargetClubs.forEach((cid, idx) => {
    const club = save.clubs[cid];
    if (!club) return;
    const pos = regenPositions[idx % regenPositions.length];
    const ovr = clamp(club.reputation - 14 + Math.floor(Math.random() * 6), 60, 76);
    const pot = clamp(ovr + 10 + Math.floor(Math.random() * 10), ovr + 4, 93);
    const { stats, gkStats } = buildPositionStats(pos, ovr, idx + Date.now());
    const id = uid('pl_regen');
    save.players[id] = {
      id,
      name: `Academy Prospect ${String.fromCharCode(65 + (idx % 26))}. Silva`,
      age: 17,
      nationality: club.country,
      position: pos,
      preferredFoot: idx % 4 === 0 ? 'Left' : 'Right',
      overall: ovr,
      potential: pot,
      stats,
      gkStats,
      clubId: cid,
      contractYears: 3,
      contractExpiryYear: save.seasonYearStart + 4,
      marketValueEur: calculateMarketValueEur(ovr, pot, 17),
      weeklyWageEur: calculateWeeklyWageEur(ovr, club.tier),
      fitness: 98,
      sharpness: 88,
      morale: 85,
      form: 'Average',
      injury: null,
      loan: null,
      isTransferListed: false,
      isLoanListed: false,
      isFictionalFallback: true,
      isAcademyRegen: true,
      roleStatus: 'Prospect',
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
      careerStats: { apps: 0, goals: 0, assists: 0 },
    };
    regensAddedCount++;
  });
  }

  // 4. Refresh Season Calendar & Budgets
  const nextYearStart = save.seasonYearStart + 1;
  const nextLabel = `${nextYearStart}/${String(nextYearStart + 1).slice(-2)}`;
  save.seasonYearStart = nextYearStart;
  save.seasonLabel = nextLabel;
  save.currentWeek = 1;
  save.currentDateStr = getSeasonDateLabel(nextYearStart, 1);
  save.isTransferWindowOpen = true;
  save.transferWindowLabel = 'Summer Window Open';
  save.seasonEnded = false;
  save.incomingOffers = [];
  save.outgoingOffers = [];
  save.lastSeasonSummary = {
    ...summary,
    promotions,
    relegations,
    retiredPlayersCount,
    regensAddedCount,
  };

  save.tables = {};
  save.fixtures = [];
  save.leagues.forEach((l) => {
    const clubIds = Object.values(save.clubs)
      .filter((c) => c.leagueId === l.id)
      .map((c) => c.id);
    save.tables[l.id] = sortTableRows(
      clubIds.map((clubId) => ({
        clubId,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        gf: 0,
        ga: 0,
        gd: 0,
        points: 0,
        form: [],
      })),
      save.clubs
    );
    save.fixtures.push(...generateRoundRobinFixtures(l, clubIds, nextYearStart));
  });

  // Reset all club budgets & rebuild lineups cleanly
  Object.values(save.clubs).forEach((c) => {
    const squad = Object.values(save.players).filter((p) => p.clubId === c.id);
    const lineup = autoPickClubLineup(c, squad);
    c.startingXI = lineup.startingXI;
    c.bench = lineup.bench;
    c.captainId = lineup.captainId;
    c.currentWageBillEur = squad.reduce((s, p) => s + p.weeklyWageEur, 0);
    if (c.id === save.userClubId) {
      c.transferBudgetEur += Math.round(c.reputation * 350_000);
      c.boardConfidence = 75;
    }
  });

  const { cups, cupFixtures } = setupSeasonCupsAndEurope(
    save.leagues,
    save.clubs,
    nextYearStart,
    prevStandingsByLeague
  );
  save.cups = cups;
  save.fixtures.push(...cupFixtures);
  save.manager.age++;
  save.manager.contractYearsLeft = Math.max(1, save.manager.contractYearsLeft - 1);

  save.news.unshift({
    id: uid('news_newseason'),
    dateStr: save.currentDateStr,
    weekIndex: 1,
    category: 'Board & Jobs',
    headline: `Welcome to the ${nextLabel} Football Season!`,
    body: `${promotions.length} clubs earned promotion and ${regensAddedCount} youth academy graduates joined senior squads across Europe.`,
    relatedClubIds: [save.userClubId],
  });

  save.savedAtIso = new Date().toISOString();
  return save;
}

// =========================================================================
// TRANSFER MARKET, CONTRACT NEGOTIATION, LOANS & JOB MARKET
// =========================================================================

export function submitTransferBid(
  prev: FMSaveState,
  playerId: string,
  offerFeeEur: number
): { nextSave: FMSaveState; status: FMTransferOffer['status']; message: string; counterFeeEur?: number } {
  const save: FMSaveState = JSON.parse(JSON.stringify(prev));
  const userClub = save.clubs[save.userClubId];
  const player = save.players[playerId];
  if (!userClub || !player) {
    return { nextSave: prev, status: 'rejected', message: 'Club or player not found.' };
  }
  if (!save.isTransferWindowOpen) {
    return { nextSave: prev, status: 'rejected', message: 'Transfer window is currently closed. Wait for January or Summer.' };
  }
  if (player.clubId === userClub.id) {
    return { nextSave: prev, status: 'rejected', message: 'This player is already in your squad.' };
  }
  if (offerFeeEur <= 0 || offerFeeEur > userClub.transferBudgetEur) {
    return {
      nextSave: prev,
      status: 'rejected',
      message: `Insufficient transfer budget (Available: ${formatMoneyShort(userClub.transferBudgetEur)}). Budget was not deducted.`,
    };
  }

  const seller = save.clubs[player.clubId];
  const fairValue = player.marketValueEur * (player.roleStatus === 'Key' ? 1.18 : 1.0) * (player.isTransferListed ? 0.85 : 1.0);
  const ratio = offerFeeEur / Math.max(100_000, fairValue);

  let status: FMTransferOffer['status'] = 'rejected';
  let counterFeeEur: number | undefined;
  let message = '';

  if (ratio >= 0.96) {
    status = 'negotiating_contract';
    message = `${seller?.name} accepted your ${formatMoneyShort(offerFeeEur)} offer! Proceed to contract negotiations with ${player.name}.`;
  } else if (ratio >= 0.72) {
    status = 'countered';
    counterFeeEur = Math.round(fairValue * 1.03);
    message = `${seller?.name} rejected ${formatMoneyShort(offerFeeEur)} and countered at ${formatMoneyShort(counterFeeEur)}.`;
  } else {
    status = 'rejected';
    message = `${seller?.name} flatly rejected ${formatMoneyShort(offerFeeEur)} as far below their valuation of ${player.name}.`;
  }

  const offer: FMTransferOffer = {
    id: uid('bid'),
    playerId,
    playerName: player.name,
    fromClubId: userClub.id,
    toClubId: player.clubId,
    direction: 'outgoing',
    offerType: 'permanent',
    feeEur: offerFeeEur,
    status,
    counterFeeEur,
    createdWeek: save.currentWeek,
    message,
  };

  save.outgoingOffers = [offer, ...save.outgoingOffers.filter((o) => o.playerId !== playerId)].slice(0, 30);
  save.savedAtIso = new Date().toISOString();
  return { nextSave: save, status, message, counterFeeEur };
}

export function finalizePlayerTransferContract(
  prev: FMSaveState,
  offerId: string,
  offeredWageEur: number,
  years: number,
  roleStatus: FMPlayer['roleStatus']
): { nextSave: FMSaveState; accepted: boolean; message: string } {
  const save: FMSaveState = JSON.parse(JSON.stringify(prev));
  const offer = save.outgoingOffers.find((o) => o.id === offerId);
  const userClub = save.clubs[save.userClubId];
  if (!offer || !userClub) return { nextSave: prev, accepted: false, message: 'Offer expired.' };

  const player = save.players[offer.playerId];
  if (!player) return { nextSave: prev, accepted: false, message: 'Player unavailable.' };

  if (offer.feeEur > userClub.transferBudgetEur) {
    return {
      nextSave: prev,
      accepted: false,
      message: 'Transfer fee exceeds remaining transfer budget.',
    };
  }

  const expectedWage = Math.round(
    Math.max(player.weeklyWageEur * 1.05, calculateWeeklyWageEur(player.overall, userClub.tier))
  );

  if (offeredWageEur < expectedWage * 0.85) {
    return {
      nextSave: prev,
      accepted: false,
      message: `${player.name} declined ${formatMoneyShort(offeredWageEur)}/wk. Agent expects around ${formatMoneyShort(expectedWage)}/wk.`,
    };
  }

  const sellerClub = save.clubs[player.clubId];
  // Deduct budget ONLY now upon completed contract
  userClub.transferBudgetEur -= offer.feeEur;
  userClub.clubBalanceEur -= offer.feeEur;
  if (sellerClub) {
    sellerClub.transferBudgetEur += Math.round(offer.feeEur * 0.8);
    sellerClub.clubBalanceEur += offer.feeEur;
  }

  player.clubId = userClub.id;
  player.weeklyWageEur = offeredWageEur;
  player.contractYears = years;
  player.contractExpiryYear = save.seasonYearStart + years;
  player.roleStatus = roleStatus;
  player.isTransferListed = false;
  player.isLoanListed = false;
  player.loan = null;

  offer.status = 'accepted';

  if (sellerClub) {
    sellerClub.startingXI = sellerClub.startingXI.filter((id) => id !== player.id);
    sellerClub.bench = sellerClub.bench.filter((id) => id !== player.id);
    const repaired = autoPickClubLineup(
      sellerClub,
      Object.values(save.players).filter((p) => p.clubId === sellerClub.id)
    );
    sellerClub.startingXI = repaired.startingXI;
    sellerClub.bench = repaired.bench;
  }

  userClub.currentWageBillEur = Object.values(save.players)
    .filter((p) => p.clubId === userClub.id)
    .reduce((s, p) => s + p.weeklyWageEur, 0);

  save.transferHistory.unshift({
    id: uid('tr'),
    playerId: player.id,
    playerName: player.name,
    fromClubId: sellerClub?.id || '',
    fromClubName: sellerClub?.name || 'Previous Club',
    toClubId: userClub.id,
    toClubName: userClub.name,
    feeEur: offer.feeEur,
    type: 'permanent',
    weekIndex: save.currentWeek,
    dateStr: save.currentDateStr,
    seasonLabel: save.seasonLabel,
  });

  save.financesLog.unshift({
    id: uid('fin_buy'),
    dateStr: save.currentDateStr,
    weekIndex: save.currentWeek,
    category: 'Player Purchases',
    description: `Signed ${player.name} from ${sellerClub?.name || 'Club'}`,
    amountEur: -offer.feeEur,
  });

  save.news.unshift({
    id: uid('news_buy'),
    dateStr: save.currentDateStr,
    weekIndex: save.currentWeek,
    category: 'Transfers',
    headline: `OFFICIAL: ${userClub.name} sign ${player.name} for ${formatMoneyShort(offer.feeEur)}`,
    body: `${player.name} has agreed a ${years}-year contract worth ${formatMoneyShort(offeredWageEur)}/wk at ${userClub.stadiumName}.`,
    relatedClubIds: [userClub.id, sellerClub?.id || ''],
  });

  save.savedAtIso = new Date().toISOString();
  return {
    nextSave: save,
    accepted: true,
    message: `Deal completed! ${player.name} has joined ${userClub.name}.`,
  };
}

export function respondToIncomingOffer(
  prev: FMSaveState,
  offerId: string,
  action: 'accept' | 'reject'
): { nextSave: FMSaveState; message: string } {
  const save: FMSaveState = JSON.parse(JSON.stringify(prev));
  const offer = save.incomingOffers.find((o) => o.id === offerId);
  const userClub = save.clubs[save.userClubId];
  if (!offer || !userClub || offer.status !== 'pending') {
    return { nextSave: prev, message: 'Offer is no longer active.' };
  }

  if (action === 'reject') {
    offer.status = 'rejected';
    return { nextSave: save, message: `Rejected offer for ${offer.playerName}.` };
  }

  const player = save.players[offer.playerId];
  const buyer = save.clubs[offer.fromClubId];
  if (!player || !buyer || player.clubId !== userClub.id) {
    offer.status = 'expired';
    return { nextSave: save, message: 'Player is no longer available.' };
  }

  userClub.transferBudgetEur += Math.round(offer.feeEur * 0.85);
  userClub.clubBalanceEur += offer.feeEur;
  buyer.transferBudgetEur = Math.max(0, buyer.transferBudgetEur - offer.feeEur);

  player.clubId = buyer.id;
  player.isTransferListed = false;
  offer.status = 'accepted';

  userClub.startingXI = userClub.startingXI.filter((id) => id !== player.id);
  userClub.bench = userClub.bench.filter((id) => id !== player.id);

  save.transferHistory.unshift({
    id: uid('tr'),
    playerId: player.id,
    playerName: player.name,
    fromClubId: userClub.id,
    fromClubName: userClub.name,
    toClubId: buyer.id,
    toClubName: buyer.name,
    feeEur: offer.feeEur,
    type: 'permanent',
    weekIndex: save.currentWeek,
    dateStr: save.currentDateStr,
    seasonLabel: save.seasonLabel,
  });

  save.financesLog.unshift({
    id: uid('fin_sell'),
    dateStr: save.currentDateStr,
    weekIndex: save.currentWeek,
    category: 'Player Sales',
    description: `Sold ${player.name} to ${buyer.name}`,
    amountEur: offer.feeEur,
  });

  save.news.unshift({
    id: uid('news_sell'),
    dateStr: save.currentDateStr,
    weekIndex: save.currentWeek,
    category: 'Transfers',
    headline: `${player.name} completes ${formatMoneyShort(offer.feeEur)} move to ${buyer.name}`,
    body: `${userClub.name} agreed to sell ${player.name} to ${buyer.name}, boosting club funds.`,
    relatedClubIds: [userClub.id, buyer.id],
  });

  save.savedAtIso = new Date().toISOString();
  return { nextSave: save, message: `Sold ${player.name} to ${buyer.name} for ${formatMoneyShort(offer.feeEur)}!` };
}

export function switchManagerClub(
  prev: FMSaveState,
  targetClubId: string
): { nextSave: FMSaveState; accepted: boolean; message: string } {
  const save: FMSaveState = JSON.parse(JSON.stringify(prev));
  const target = save.clubs[targetClubId];
  if (!target) return { nextSave: prev, accepted: false, message: 'Club not found.' };
  if (target.id === save.userClubId && !save.sackedAlert) {
    return { nextSave: prev, accepted: false, message: 'You already manage this club.' };
  }

  // Reputation check unless sacked & taking lower-rep rescue job
  if (!save.sackedAlert && target.reputation > save.manager.reputation + 14) {
    return {
      nextSave: prev,
      accepted: false,
      message: `${target.name} board require higher managerial reputation (${target.reputation - 8}+ needed; your rep: ${Math.round(save.manager.reputation)}).`,
    };
  }

  const prevHist = save.manager.history[save.manager.history.length - 1];
  if (prevHist && !prevHist.endSeason) prevHist.endSeason = save.seasonLabel;

  save.userClubId = target.id;
  save.sackedAlert = null;
  target.startingManager = save.manager.name;
  target.managerIsVerified = true;
  target.boardConfidence = 75;
  save.manager.clubId = target.id;
  save.manager.contractYearsLeft = 3;
  save.manager.weeklySalaryEur = Math.max(10_000, Math.round(target.wageBudgetWeeklyEur * 0.035));

  const targetLeague = save.leagues.find((l) => l.id === target.leagueId);
  save.manager.history.push({
    clubId: target.id,
    clubName: target.name,
    leagueName: targetLeague?.name || 'League',
    startSeason: save.seasonLabel,
    endSeason: null,
    matches: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    trophies: [],
  });

  save.news.unshift({
    id: uid('news_job'),
    dateStr: save.currentDateStr,
    weekIndex: save.currentWeek,
    category: 'Board & Jobs',
    headline: `${target.name} appoint ${save.manager.name} as new manager`,
    body: `${save.manager.name} takes over at ${target.stadiumName} with immediate effect.`,
    relatedClubIds: [target.id],
  });

  save.savedAtIso = new Date().toISOString();
  return { nextSave: save, accepted: true, message: `Welcome to ${target.name}!` };
}
