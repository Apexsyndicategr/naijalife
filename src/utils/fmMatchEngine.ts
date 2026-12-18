/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { FORMATION_SLOTS, getPositionGroup } from '../data/fmPlayerCatalog';
import {
  FMClub,
  FMFormation,
  FMLiveMatchState,
  FMMatchEvent,
  FMMatchSimMode,
  FMMatchStats,
  FMPitchDot,
  FMPlayer,
  FMTactics,
} from '../types/footballManager';

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function pickWeighted<T>(items: T[], weights: number[]): T {
  const total = weights.reduce((s, w) => s + Math.max(0.01, w), 0);
  let r = Math.random() * total;
  for (let i = 0; i < items.length; i++) {
    r -= Math.max(0.01, weights[i]);
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

export function computeTeamTacticalProfile(
  lineupIds: string[],
  players: Record<string, FMPlayer>,
  tactics: FMTactics,
  energyMap: Record<string, number>,
  redIds: string[],
  isHome: boolean
): {
  attack: number;
  midfield: number;
  defense: number;
  goalkeeping: number;
  setPiece: number;
  pressDrain: number;
  foulRisk: number;
  possessionWeight: number;
} {
  const slots = FORMATION_SLOTS[tactics.formation];
  const activeIds = lineupIds.filter((id) => !redIds.includes(id));
  let attSum = 0;
  let attCnt = 0;
  let midSum = 0;
  let midCnt = 0;
  let defSum = 0;
  let defCnt = 0;
  let gkRating = 65;

  lineupIds.forEach((pid, idx) => {
    if (redIds.includes(pid)) return;
    const p = players[pid];
    if (!p) return;
    const slot = slots[idx] || slots[slots.length - 1];
    const slotGroup = slot?.group || getPositionGroup(p.position);
    const pGroup = getPositionGroup(p.position);
    const posPenalty =
      p.position === slot?.label
        ? 0
        : pGroup === slotGroup
        ? 2
        : pGroup === 'GK' || slotGroup === 'GK'
        ? 26
        : 8;

    const energy = energyMap[pid] ?? p.fitness ?? 90;
    const energyFactor = 0.78 + (clamp(energy, 25, 100) / 100) * 0.22;
    const moraleFactor = 0.94 + (clamp(p.morale, 10, 100) / 100) * 0.08;
    const formBonus =
      p.form === 'Supersonic' ? 3 : p.form === 'Good' ? 1.5 : p.form === 'Poor' ? -2 : 0;

    const effectiveOvr = (p.overall - posPenalty + formBonus) * energyFactor * moraleFactor;

    if (slotGroup === 'GK') {
      gkRating = effectiveOvr * 0.65 + p.gkStats.reflexes * 0.2 + p.gkStats.positioning * 0.15;
    } else if (slotGroup === 'DEF') {
      defSum += effectiveOvr * 0.65 + p.stats.defending * 0.22 + p.stats.physicality * 0.13;
      defCnt++;
    } else if (slotGroup === 'MID') {
      midSum += effectiveOvr * 0.6 + p.stats.passing * 0.25 + p.stats.dribbling * 0.15;
      midCnt++;
    } else {
      attSum += effectiveOvr * 0.58 + p.stats.shooting * 0.25 + p.stats.pace * 0.17;
      attCnt++;
    }
  });

  let attack = attCnt > 0 ? attSum / attCnt : 62;
  let midfield = midCnt > 0 ? midSum / midCnt : 62;
  let defense = defCnt > 0 ? defSum / defCnt : 62;

  // Penalize missing men from red cards
  const missingMen = Math.max(0, 11 - activeIds.length);
  if (missingMen > 0) {
    const redMult = Math.max(0.55, 1 - missingMen * 0.13);
    attack *= redMult;
    midfield *= redMult;
    defense *= redMult;
  }

  // Home advantage
  if (isHome) {
    attack += 2.2;
    midfield += 2.4;
    defense += 1.8;
  }

  // Mentality modifiers
  const mentalityMod: Record<FMTactics['mentality'], [number, number, number]> = {
    'Very Defensive': [-6.5, -1.5, 6.5],
    Defensive: [-3.2, -0.5, 3.5],
    Balanced: [0, 0, 0],
    Attacking: [3.8, 1.0, -2.8],
    'Very Attacking': [6.8, 1.5, -5.8],
  };
  const [mA, mM, mD] = mentalityMod[tactics.mentality];
  attack += mA;
  midfield += mM;
  defense += mD;

  // Playing style & tactical sliders
  let possessionWeight = midfield;
  let pressDrain = 0.42;
  let foulRisk = 1.0;

  if (tactics.playingStyle === 'Possession') {
    possessionWeight += 9;
    midfield += 2.5;
    attack += 1.0;
  } else if (tactics.playingStyle === 'High Press') {
    midfield += 2.2;
    attack += 2.0;
    defense -= 1.4;
    pressDrain += 0.22;
    foulRisk += 0.18;
  } else if (tactics.playingStyle === 'Counter-Attack') {
    defense += 2.8;
    attack += 2.2;
    possessionWeight -= 7;
  } else if (tactics.playingStyle === 'Low Block') {
    defense += 5.2;
    attack -= 3.5;
    possessionWeight -= 10;
    pressDrain -= 0.1;
  } else if (tactics.playingStyle === 'Direct') {
    attack += 1.8;
    possessionWeight -= 4;
  }

  if (tactics.pressingIntensity === 'Gegenpress') {
    midfield += 2.0;
    attack += 1.2;
    pressDrain += 0.2;
    foulRisk += 0.2;
  } else if (tactics.pressingIntensity === 'Low') {
    pressDrain -= 0.08;
    defense += 1.0;
  }

  if (tactics.defensiveLine === 'High') {
    midfield += 1.4;
    defense -= 1.5;
  } else if (tactics.defensiveLine === 'Deep') {
    defense += 2.0;
    attack -= 1.0;
  }

  if (tactics.counterAttack) {
    attack += 1.6;
  }

  if (tactics.defensiveInstructions === 'Aggressive Tackling') {
    defense += 1.5;
    foulRisk += 0.35;
  } else if (tactics.defensiveInstructions === 'Stay On Feet') {
    foulRisk -= 0.25;
  }

  if (tactics.passingStyle === 'Short') {
    possessionWeight += 4.5;
  } else if (tactics.passingStyle === 'Direct') {
    possessionWeight -= 3.5;
    attack += 1.2;
  }

  if (tactics.attackingInstructions === 'Shoot On Sight') {
    attack += 1.4;
  } else if (tactics.attackingInstructions === 'Work Ball Into Box') {
    possessionWeight += 3;
    attack += 1.0;
  } else if (tactics.attackingInstructions === 'Overlap Wings') {
    attack += 1.4;
    defense -= 0.8;
  }

  const setPiece =
    tactics.setPieceStrategy === 'Man-to-Man'
      ? defense * 0.6 + attack * 0.4 + 2
      : tactics.setPieceStrategy === 'Counter Threat'
      ? attack * 0.7 + defense * 0.3 + 2
      : defense * 0.7 + midfield * 0.3 + 1.5;

  return {
    attack,
    midfield,
    defense,
    goalkeeping: gkRating,
    setPiece,
    pressDrain: clamp(pressDrain, 0.22, 0.9),
    foulRisk: clamp(foulRisk, 0.5, 1.8),
    possessionWeight: Math.max(20, possessionWeight),
  };
}

export function buildPitchDots(
  lineupIds: string[],
  players: Record<string, FMPlayer>,
  formation: FMFormation,
  side: 'home' | 'away',
  ballX: number,
  possessionSide: 'home' | 'away',
  redIds: string[]
): FMPitchDot[] {
  const slots = FORMATION_SLOTS[formation];
  const shift = possessionSide === side ? 7 : -7;
  const ballBias = (ballX - 50) * 0.22;

  return lineupIds
    .map((pid, idx) => {
      if (redIds.includes(pid)) return null;
      const p = players[pid];
      const slot = slots[idx] || slots[slots.length - 1];
      const rawX = side === 'home' ? slot.x : 100 - slot.x;
      const isGK = slot.group === 'GK';
      const jitterX = (Math.random() - 0.5) * (isGK ? 1.5 : 4.5);
      const jitterY = (Math.random() - 0.5) * (isGK ? 3 : 5);
      const x = isGK
        ? clamp(rawX + (side === 'home' ? 1 : -1), 4, 96)
        : clamp(rawX + (side === 'home' ? shift : -shift) + ballBias + jitterX, 8, 92);
      const y = clamp(slot.y + jitterY, 8, 92);
      const lastName = p?.name?.split(' ').slice(-1)[0] || slot.label;
      return {
        playerId: pid,
        label: lastName.slice(0, 10),
        side,
        x,
        y,
        isGK,
      } as FMPitchDot;
    })
    .filter(Boolean) as FMPitchDot[];
}

export function initLiveMatchState(
  fixtureId: string,
  homeClub: FMClub,
  awayClub: FMClub,
  players: Record<string, FMPlayer>,
  mode: FMMatchSimMode
): FMLiveMatchState {
  const ensureLineup = (club: FMClub): { xi: string[]; bench: string[] } => {
    const clubPlayers = Object.values(players).filter((p) => p.clubId === club.id && !p.injury);
    const validXI = club.startingXI.filter((id) => players[id] && players[id].clubId === club.id && !players[id].injury);
    const xi = [...validXI];
    for (const p of clubPlayers.sort((a, b) => b.overall - a.overall)) {
      if (xi.length >= 11) break;
      if (!xi.includes(p.id)) xi.push(p.id);
    }
    const bench = club.bench.filter(
      (id) => players[id] && players[id].clubId === club.id && !players[id].injury && !xi.includes(id)
    );
    for (const p of clubPlayers.sort((a, b) => b.overall - a.overall)) {
      if (bench.length >= 7) break;
      if (!xi.includes(p.id) && !bench.includes(p.id)) bench.push(p.id);
    }
    return { xi: xi.slice(0, 11), bench: bench.slice(0, 7) };
  };

  const homeSet = ensureLineup(homeClub);
  const awaySet = ensureLineup(awayClub);
  const playerEnergyMap: Record<string, number> = {};
  const playerPerfScoreMap: Record<string, number> = {};

  [...homeSet.xi, ...homeSet.bench, ...awaySet.xi, ...awaySet.bench].forEach((pid) => {
    const p = players[pid];
    playerEnergyMap[pid] = clamp(p?.fitness ?? 95, 50, 100);
    playerPerfScoreMap[pid] = 6.4;
  });

  const stats: FMMatchStats = {
    homePossession: 50,
    awayPossession: 50,
    homeShots: 0,
    awayShots: 0,
    homeShotsOnTarget: 0,
    awayShotsOnTarget: 0,
    homeCorners: 0,
    awayCorners: 0,
    homeFouls: 0,
    awayFouls: 0,
    homeOffsides: 0,
    awayOffsides: 0,
    homeXG: 0,
    awayXG: 0,
    homeYellows: 0,
    awayYellows: 0,
    homeReds: 0,
    awayReds: 0,
  };

  return {
    fixtureId,
    mode,
    minute: 0,
    isFinished: false,
    isPaused: false,
    halfTimeReached: false,
    speed: mode === 'highlights' ? 2 : 1,
    homeClubId: homeClub.id,
    awayClubId: awayClub.id,
    homeGoals: 0,
    awayGoals: 0,
    homeLineupIds: homeSet.xi,
    awayLineupIds: awaySet.xi,
    homeBenchIds: homeSet.bench,
    awayBenchIds: awaySet.bench,
    homeTactics: { ...homeClub.tactics },
    awayTactics: { ...awayClub.tactics },
    homeYellowIds: [],
    awayYellowIds: [],
    homeRedIds: [],
    awayRedIds: [],
    homeSubsUsed: 0,
    awaySubsUsed: 0,
    homeStoppagesUsed: 0,
    awayStoppagesUsed: 0,
    maxSubs: 5,
    maxStoppages: 3,
    playerEnergyMap,
    playerPerfScoreMap,
    events: [],
    commentary: [`Kick-off approaches at ${homeClub.stadiumName}. ${homeClub.name} host ${awayClub.name}.`],
    stats,
    ballPos: { x: 50, y: 50 },
    possessionSide: 'home',
    phaseText: 'Pre-kickoff tactical shapes set',
    homeDots: buildPitchDots(homeSet.xi, players, homeClub.tactics.formation, 'home', 50, 'home', []),
    awayDots: buildPitchDots(awaySet.xi, players, awayClub.tactics.formation, 'away', 50, 'home', []),
    motmPlayerId: null,
    finalRatings: {},
  };
}

function finalizeMatchRatings(state: FMLiveMatchState, players: Record<string, FMPlayer>): {
  finalRatings: Record<string, number>;
  motmPlayerId: string | null;
} {
  const finalRatings: Record<string, number> = {};
  const homeDiff = state.homeGoals - state.awayGoals;
  const awayDiff = -homeDiff;
  let bestId: string | null = null;
  let bestRating = -1;

  const applyForSide = (ids: string[], sideDiff: number, goalsConceded: number) => {
    ids.forEach((pid) => {
      const p = players[pid];
      let r = state.playerPerfScoreMap[pid] ?? 6.4;
      r += sideDiff > 0 ? Math.min(0.9, 0.35 + sideDiff * 0.15) : sideDiff < 0 ? -Math.min(0.8, 0.25 + Math.abs(sideDiff) * 0.12) : 0.05;
      if (goalsConceded === 0 && p && (p.position === 'GK' || getPositionGroup(p.position) === 'DEF')) {
        r += 0.65;
      } else if (goalsConceded >= 3 && p && (p.position === 'GK' || getPositionGroup(p.position) === 'DEF')) {
        r -= 0.45;
      }
      r += (Math.random() - 0.5) * 0.35;
      const clamped = Number(clamp(r, 4.1, 10.0).toFixed(1));
      finalRatings[pid] = clamped;
      if (clamped > bestRating) {
        bestRating = clamped;
        bestId = pid;
      }
    });
  };

  applyForSide(state.homeLineupIds, homeDiff, state.awayGoals);
  applyForSide(state.awayLineupIds, awayDiff, state.homeGoals);

  // Also preserve ratings for subbed-off players if they played
  for (const pid of Object.keys(state.playerPerfScoreMap)) {
    if (finalRatings[pid] === undefined && state.events.some((e) => e.subOutPlayerId === pid)) {
      finalRatings[pid] = Number(clamp(state.playerPerfScoreMap[pid], 4.2, 9.6).toFixed(1));
    }
  }

  return { finalRatings, motmPlayerId: bestId };
}

export function applyLiveSubstitution(
  state: FMLiveMatchState,
  side: 'home' | 'away',
  outPlayerId: string,
  inPlayerId: string,
  players: Record<string, FMPlayer>,
  clubs: Record<string, FMClub>,
  isHalftimeWindow: boolean
): { nextState: FMLiveMatchState; error?: string } {
  const subsUsed = side === 'home' ? state.homeSubsUsed : state.awaySubsUsed;
  const stoppagesUsed = side === 'home' ? state.homeStoppagesUsed : state.awayStoppagesUsed;
  const lineup = side === 'home' ? [...state.homeLineupIds] : [...state.awayLineupIds];
  const bench = side === 'home' ? [...state.homeBenchIds] : [...state.awayBenchIds];
  const reds = side === 'home' ? state.homeRedIds : state.awayRedIds;

  if (subsUsed >= state.maxSubs) {
    return { nextState: state, error: `Maximum ${state.maxSubs} substitutions already used.` };
  }
  if (!isHalftimeWindow && stoppagesUsed >= state.maxStoppages) {
    return { nextState: state, error: `All ${state.maxStoppages} live substitution windows have been used.` };
  }
  const outIdx = lineup.indexOf(outPlayerId);
  const inIdx = bench.indexOf(inPlayerId);
  if (outIdx < 0 || inIdx < 0) {
    return { nextState: state, error: 'Selected players must be on the pitch and available on the bench.' };
  }
  if (reds.includes(outPlayerId)) {
    return { nextState: state, error: 'A sent-off player cannot be substituted.' };
  }
  if (lineup.includes(inPlayerId)) {
    return { nextState: state, error: 'Player is already on the pitch.' };
  }

  lineup[outIdx] = inPlayerId;
  bench.splice(inIdx, 1);

  const inP = players[inPlayerId];
  const outP = players[outPlayerId];
  const club = clubs[side === 'home' ? state.homeClubId : state.awayClubId];

  const event: FMMatchEvent = {
    id: `ev_sub_${state.minute}_${side}_${inPlayerId}`,
    minute: Math.max(1, state.minute),
    teamSide: side,
    clubId: club?.id || '',
    type: 'substitution',
    playerId: inPlayerId,
    playerName: inP?.name || 'Substitute',
    subOutPlayerId: outPlayerId,
    subOutPlayerName: outP?.name || 'Starter',
    text: `${Math.max(1, state.minute)}' Sub (${club?.shortName}): ${inP?.name} replaces ${outP?.name}.`,
  };

  const nextEnergy = { ...state.playerEnergyMap, [inPlayerId]: clamp(inP?.fitness ?? 96, 75, 100) };
  const nextPerf = { ...state.playerPerfScoreMap, [inPlayerId]: 6.4 };

  const next: FMLiveMatchState = {
    ...state,
    homeLineupIds: side === 'home' ? lineup : state.homeLineupIds,
    awayLineupIds: side === 'away' ? lineup : state.awayLineupIds,
    homeBenchIds: side === 'home' ? bench : state.homeBenchIds,
    awayBenchIds: side === 'away' ? bench : state.awayBenchIds,
    homeSubsUsed: side === 'home' ? subsUsed + 1 : state.homeSubsUsed,
    awaySubsUsed: side === 'away' ? subsUsed + 1 : state.awaySubsUsed,
    homeStoppagesUsed: side === 'home' && !isHalftimeWindow ? stoppagesUsed + 1 : state.homeStoppagesUsed,
    awayStoppagesUsed: side === 'away' && !isHalftimeWindow ? stoppagesUsed + 1 : state.awayStoppagesUsed,
    playerEnergyMap: nextEnergy,
    playerPerfScoreMap: nextPerf,
    events: [...state.events, event],
    commentary: [event.text, ...state.commentary].slice(0, 60),
    homeDots: buildPitchDots(
      side === 'home' ? lineup : state.homeLineupIds,
      players,
      state.homeTactics.formation,
      'home',
      state.ballPos.x,
      state.possessionSide,
      state.homeRedIds
    ),
    awayDots: buildPitchDots(
      side === 'away' ? lineup : state.awayLineupIds,
      players,
      state.awayTactics.formation,
      'away',
      state.ballPos.x,
      state.possessionSide,
      state.awayRedIds
    ),
  };

  return { nextState: next };
}

function maybePerformAISub(
  state: FMLiveMatchState,
  aiSide: 'home' | 'away',
  players: Record<string, FMPlayer>,
  clubs: Record<string, FMClub>
): FMLiveMatchState {
  if (state.minute < 58 || state.minute > 88) return state;
  const subsUsed = aiSide === 'home' ? state.homeSubsUsed : state.awaySubsUsed;
  if (subsUsed >= 4) return state;
  if (Math.random() > 0.14) return state;

  const lineup = aiSide === 'home' ? state.homeLineupIds : state.awayLineupIds;
  const bench = aiSide === 'home' ? state.homeBenchIds : state.awayBenchIds;
  const reds = aiSide === 'home' ? state.homeRedIds : state.awayRedIds;
  if (bench.length === 0) return state;

  // Pick most tired outfield starter
  const tiredOutfield = lineup
    .filter((id) => !reds.includes(id) && players[id]?.position !== 'GK')
    .sort((a, b) => (state.playerEnergyMap[a] ?? 70) - (state.playerEnergyMap[b] ?? 70));

  if (tiredOutfield.length === 0) return state;
  const outId = tiredOutfield[0];
  const outGroup = getPositionGroup(players[outId]?.position || 'CM');
  const candidate =
    bench.find((id) => getPositionGroup(players[id]?.position || 'CM') === outGroup && players[id]?.position !== 'GK') ||
    bench.find((id) => players[id]?.position !== 'GK');

  if (!candidate) return state;
  const res = applyLiveSubstitution(state, aiSide, outId, candidate, players, clubs, state.minute === 45);
  return res.nextState;
}

export function stepMatchMinute(
  prevState: FMLiveMatchState,
  clubs: Record<string, FMClub>,
  players: Record<string, FMPlayer>,
  userClubId?: string
): { nextState: FMLiveMatchState; highlightOccurred: boolean } {
  if (prevState.isFinished) return { nextState: prevState, highlightOccurred: false };

  const nextMinute = prevState.minute + 1;
  const homeClub = clubs[prevState.homeClubId];
  const awayClub = clubs[prevState.awayClubId];

  const homeProf = computeTeamTacticalProfile(
    prevState.homeLineupIds,
    players,
    prevState.homeTactics,
    prevState.playerEnergyMap,
    prevState.homeRedIds,
    true
  );
  const awayProf = computeTeamTacticalProfile(
    prevState.awayLineupIds,
    players,
    prevState.awayTactics,
    prevState.playerEnergyMap,
    prevState.awayRedIds,
    false
  );

  // Update energy slightly each minute
  const nextEnergy = { ...prevState.playerEnergyMap };
  prevState.homeLineupIds.forEach((id) => {
    if (!prevState.homeRedIds.includes(id)) {
      const p = players[id];
      const drain = p?.position === 'GK' ? 0.08 : homeProf.pressDrain;
      nextEnergy[id] = clamp((nextEnergy[id] ?? 90) - drain, 28, 100);
    }
  });
  prevState.awayLineupIds.forEach((id) => {
    if (!prevState.awayRedIds.includes(id)) {
      const p = players[id];
      const drain = p?.position === 'GK' ? 0.08 : awayProf.pressDrain;
      nextEnergy[id] = clamp((nextEnergy[id] ?? 90) - drain, 28, 100);
    }
  });

  const nextPerf = { ...prevState.playerPerfScoreMap };
  const nextEvents = [...prevState.events];
  const nextCommentary = [...prevState.commentary];
  const stats = { ...prevState.stats };
  let homeGoals = prevState.homeGoals;
  let awayGoals = prevState.awayGoals;
  const homeYellowIds = [...prevState.homeYellowIds];
  const awayYellowIds = [...prevState.awayYellowIds];
  const homeRedIds = [...prevState.homeRedIds];
  const awayRedIds = [...prevState.awayRedIds];

  // Calculate running possession
  const totalPossW = homeProf.possessionWeight + awayProf.possessionWeight;
  const homePossShare = clamp((homeProf.possessionWeight / totalPossW) * 100, 26, 74);
  stats.homePossession = Math.round(homePossShare * 0.35 + stats.homePossession * 0.65);
  stats.awayPossession = 100 - stats.homePossession;

  const attackingSide: 'home' | 'away' = Math.random() * 100 < homePossShare ? 'home' : 'away';
  const attClub = attackingSide === 'home' ? homeClub : awayClub;
  const defClub = attackingSide === 'home' ? awayClub : homeClub;
  const attProf = attackingSide === 'home' ? homeProf : awayProf;
  const defProf = attackingSide === 'home' ? awayProf : homeProf;
  const attLineup = (attackingSide === 'home' ? prevState.homeLineupIds : prevState.awayLineupIds).filter(
    (id) => !(attackingSide === 'home' ? homeRedIds : awayRedIds).includes(id)
  );
  const defLineup = (attackingSide === 'home' ? prevState.awayLineupIds : prevState.homeLineupIds).filter(
    (id) => !(attackingSide === 'home' ? awayRedIds : homeRedIds).includes(id)
  );

  let ballX = attackingSide === 'home' ? 54 + Math.random() * 34 : 46 - Math.random() * 34;
  let ballY = 20 + Math.random() * 60;
  let phaseText = `${attClub?.shortName} building through midfield`;
  let highlightOccurred = false;

  const pickAttacker = () => {
    const candidates = attLineup.filter((id) => players[id]?.position !== 'GK');
    const weights = candidates.map((id) => {
      const p = players[id];
      const grp = getPositionGroup(p.position);
      return (grp === 'ATT' ? 4.2 : grp === 'MID' ? 2.1 : 0.45) * (p.stats.shooting / 60);
    });
    return pickWeighted(candidates.length ? candidates : attLineup, weights.length ? weights : [1]);
  };

  const pickCreator = (excludeId: string) => {
    const candidates = attLineup.filter((id) => id !== excludeId && players[id]?.position !== 'GK');
    if (candidates.length === 0) return null;
    const weights = candidates.map((id) => {
      const p = players[id];
      const grp = getPositionGroup(p.position);
      return (grp === 'MID' ? 3.5 : grp === 'ATT' ? 2.4 : 1.0) * (p.stats.passing / 60);
    });
    return pickWeighted(candidates, weights);
  };

  const pickDefender = () => {
    const candidates = defLineup.filter((id) => players[id]?.position !== 'GK');
    const weights = candidates.map((id) => {
      const p = players[id];
      const grp = getPositionGroup(p.position);
      return grp === 'DEF' ? 3.5 : grp === 'MID' ? 2.2 : 0.5;
    });
    return pickWeighted(candidates.length ? candidates : defLineup, weights.length ? weights : [1]);
  };

  const getGK = (lineup: string[]) =>
    lineup.find((id) => players[id]?.position === 'GK') || lineup[0];

  // 1. Shot / Goal Creation (~23% chance per minute adjusted for attack vs defense)
  const attackEdge = clamp((attProf.attack - defProf.defense) * 0.0055, -0.08, 0.11);
  const tempoBoost =
    (attackingSide === 'home' ? prevState.homeTactics.mentality : prevState.awayTactics.mentality) === 'Very Attacking'
      ? 0.04
      : 0;
  const chanceProb = clamp(0.22 + attackEdge + tempoBoost, 0.1, 0.38);

  if (Math.random() < chanceProb && attLineup.length > 0 && defLineup.length > 0) {
    const shooterId = pickAttacker();
    const shooter = players[shooterId];
    const creatorId = Math.random() < 0.72 ? pickCreator(shooterId) : null;
    const creator = creatorId ? players[creatorId] : null;
    const gkId = getGK(defLineup);
    const gk = players[gkId];

    ballX = attackingSide === 'home' ? 86 + Math.random() * 8 : 14 - Math.random() * 8;
    ballY = 34 + Math.random() * 32;

    if (attackingSide === 'home') stats.homeShots++;
    else stats.awayShots++;

    const shotQuality = clamp(
      0.11 +
        ((shooter?.stats.shooting ?? 70) - (defProf.goalkeeping ?? 72)) * 0.0045 +
        (attProf.attack - defProf.defense) * 0.004,
      0.04,
      0.34
    );

    if (attackingSide === 'home') stats.homeXG = Number((stats.homeXG + shotQuality).toFixed(2));
    else stats.awayXG = Number((stats.awayXG + shotQuality).toFixed(2));

    const onTargetProb = clamp(0.42 + ((shooter?.stats.shooting ?? 70) - 70) * 0.006, 0.25, 0.72);
    const isOnTarget = Math.random() < onTargetProb;

    if (isOnTarget) {
      if (attackingSide === 'home') stats.homeShotsOnTarget++;
      else stats.awayShotsOnTarget++;

      const conversionRate = clamp(
        0.24 + ((shooter?.stats.shooting ?? 72) - (gk?.gkStats.reflexes ?? 74)) * 0.0065,
        0.1,
        0.48
      );

      if (Math.random() < conversionRate) {
        // GOAL!
        if (attackingSide === 'home') homeGoals++;
        else awayGoals++;

        nextPerf[shooterId] = (nextPerf[shooterId] ?? 6.4) + 1.15;
        if (creatorId) nextPerf[creatorId] = (nextPerf[creatorId] ?? 6.4) + 0.72;
        if (gkId) nextPerf[gkId] = (nextPerf[gkId] ?? 6.4) - 0.35;

        const assistText = creator ? ` (Assist: ${creator.name})` : '';
        const text = `${nextMinute}' GOAL! ${shooter?.name} finishes for ${attClub?.name}${assistText}! [${homeClub?.shortName} ${homeGoals} - ${awayGoals} ${awayClub?.shortName}]`;
        nextEvents.push({
          id: `ev_goal_${nextMinute}_${shooterId}`,
          minute: nextMinute,
          teamSide: attackingSide,
          clubId: attClub?.id || '',
          type: 'goal',
          playerId: shooterId,
          playerName: shooter?.name || 'Scorer',
          assistPlayerId: creatorId || undefined,
          assistPlayerName: creator?.name,
          text,
        });
        nextCommentary.unshift(text);
        phaseText = `GOAL FOR ${attClub?.shortName.toUpperCase()}! ${shooter?.name} scores!`;
        highlightOccurred = true;
      } else {
        // SAVE / CORNER
        if (gkId) nextPerf[gkId] = (nextPerf[gkId] ?? 6.4) + 0.32;
        if (Math.random() < 0.45) {
          if (attackingSide === 'home') stats.homeCorners++;
          else stats.awayCorners++;
        }
        const saveText = `${nextMinute}' Big save by ${gk?.name || 'the keeper'} to deny ${shooter?.name}!`;
        nextEvents.push({
          id: `ev_save_${nextMinute}_${shooterId}`,
          minute: nextMinute,
          teamSide: attackingSide === 'home' ? 'away' : 'home',
          clubId: defClub?.id || '',
          type: 'save',
          playerId: gkId,
          playerName: gk?.name || 'Goalkeeper',
          text: saveText,
        });
        if (Math.random() < 0.45) nextCommentary.unshift(saveText);
        phaseText = `Sharp stop by ${gk?.name || 'GK'} from ${shooter?.name}`;
      }
    } else {
      // Off target or corner
      if (Math.random() < 0.28) {
        if (attackingSide === 'home') stats.homeCorners++;
        else stats.awayCorners++;
      }
      phaseText = `${shooter?.name} fires wide of ${defClub?.shortName}'s post`;
      if (Math.random() < 0.2) {
        nextCommentary.unshift(`${nextMinute}' ${shooter?.name} drags an effort just wide for ${attClub?.shortName}.`);
      }
    }
  } else if (Math.random() < 0.17 * defProf.foulRisk && defLineup.length > 0) {
    // 2. Foul / Card Check
    const culpritId = pickDefender();
    const culprit = players[culpritId];
    const foulSide: 'home' | 'away' = attackingSide === 'home' ? 'away' : 'home';
    if (foulSide === 'home') stats.homeFouls++;
    else stats.awayFouls++;

    if (Math.random() < 0.16 * defProf.foulRisk) {
      const yellows = foulSide === 'home' ? homeYellowIds : awayYellowIds;
      const reds = foulSide === 'home' ? homeRedIds : awayRedIds;

      if (yellows.includes(culpritId) || Math.random() < 0.04) {
        if (!reds.includes(culpritId)) {
          reds.push(culpritId);
          if (foulSide === 'home') stats.homeReds++;
          else stats.awayReds++;
          nextPerf[culpritId] = (nextPerf[culpritId] ?? 6.4) - 1.35;
          const cardText = `${nextMinute}' RED CARD! ${culprit?.name} (${defClub?.shortName}) is sent off!`;
          nextEvents.push({
            id: `ev_red_${nextMinute}_${culpritId}`,
            minute: nextMinute,
            teamSide: foulSide,
            clubId: defClub?.id || '',
            type: 'red_card',
            playerId: culpritId,
            playerName: culprit?.name || 'Player',
            text: cardText,
          });
          nextCommentary.unshift(cardText);
          phaseText = `RED CARD! ${culprit?.name} dismissed!`;
          highlightOccurred = true;
        }
      } else {
        yellows.push(culpritId);
        if (foulSide === 'home') stats.homeYellows++;
        else stats.awayYellows++;
        nextPerf[culpritId] = (nextPerf[culpritId] ?? 6.4) - 0.35;
        const ycText = `${nextMinute}' Yellow card shown to ${culprit?.name} (${defClub?.shortName}).`;
        nextEvents.push({
          id: `ev_yc_${nextMinute}_${culpritId}`,
          minute: nextMinute,
          teamSide: foulSide,
          clubId: defClub?.id || '',
          type: 'yellow_card',
          playerId: culpritId,
          playerName: culprit?.name || 'Player',
          text: ycText,
        });
        nextCommentary.unshift(ycText);
        phaseText = `Booking for ${culprit?.name}`;
      }
    }
  } else if (Math.random() < 0.05) {
    // 3. Offside
    if (attackingSide === 'home') stats.homeOffsides++;
    else stats.awayOffsides++;
    phaseText = `${attClub?.shortName} caught offside on the break`;
  }

  // Half-time note
  let halfTimeReached = prevState.halfTimeReached;
  let isPaused = prevState.isPaused;
  if (nextMinute === 45 && !prevState.halfTimeReached) {
    halfTimeReached = true;
    nextCommentary.unshift(`45' HALF-TIME: ${homeClub?.name} ${homeGoals} - ${awayGoals} ${awayClub?.name}.`);
    phaseText = `Half-Time Whistle · ${homeClub?.shortName} ${homeGoals}-${awayGoals} ${awayClub?.shortName}`;
    // Pause at half-time only in live watch modes so manager can inspect tactics/subs
    if (prevState.mode !== 'instant') {
      isPaused = true;
      highlightOccurred = true;
    }
  }

  // Build intermediate state
  const stopMin = 92;
  const isFinished = nextMinute >= stopMin;

  let nextState: FMLiveMatchState = {
    ...prevState,
    minute: nextMinute,
    isFinished,
    isPaused: isFinished ? false : isPaused,
    halfTimeReached,
    homeGoals,
    awayGoals,
    homeYellowIds,
    awayYellowIds,
    homeRedIds,
    awayRedIds,
    playerEnergyMap: nextEnergy,
    playerPerfScoreMap: nextPerf,
    events: nextEvents,
    commentary: nextCommentary.slice(0, 60),
    stats,
    ballPos: { x: clamp(ballX, 6, 94), y: clamp(ballY, 10, 90) },
    possessionSide: attackingSide,
    phaseText: isFinished ? `FULL TIME · ${homeClub?.shortName} ${homeGoals}-${awayGoals} ${awayClub?.shortName}` : phaseText,
    homeDots: buildPitchDots(
      prevState.homeLineupIds,
      players,
      prevState.homeTactics.formation,
      'home',
      ballX,
      attackingSide,
      homeRedIds
    ),
    awayDots: buildPitchDots(
      prevState.awayLineupIds,
      players,
      prevState.awayTactics.formation,
      'away',
      ballX,
      attackingSide,
      awayRedIds
    ),
  };

  // Let AI side(s) make realistic second-half substitutions
  if (!isFinished) {
    if (prevState.homeClubId !== userClubId) {
      nextState = maybePerformAISub(nextState, 'home', players, clubs);
    }
    if (prevState.awayClubId !== userClubId) {
      nextState = maybePerformAISub(nextState, 'away', players, clubs);
    }
  } else {
    const { finalRatings, motmPlayerId } = finalizeMatchRatings(nextState, players);
    nextState = {
      ...nextState,
      finalRatings,
      motmPlayerId,
      commentary: [
        `FT! Full-time at ${homeClub?.stadiumName}: ${homeClub?.name} ${homeGoals} - ${awayGoals} ${awayClub?.name}.`,
        ...nextState.commentary,
      ].slice(0, 60),
    };
  }

  return { nextState, highlightOccurred };
}

export function simulateMatchInstant(
  fixtureId: string,
  homeClub: FMClub,
  awayClub: FMClub,
  players: Record<string, FMPlayer>,
  clubs: Record<string, FMClub>,
  userClubId?: string
): FMLiveMatchState {
  let state = initLiveMatchState(fixtureId, homeClub, awayClub, players, 'instant');
  while (!state.isFinished) {
    const res = stepMatchMinute(state, clubs, players, userClubId);
    state = res.nextState;
  }
  return state;
}
