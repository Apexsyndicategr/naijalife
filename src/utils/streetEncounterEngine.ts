/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  HAWKER_WARES_CA,
  HAWKER_WARES_NG,
  NPC_BY_ID,
  STREET_ENCOUNTER_TEMPLATES,
  StreetEncounterTemplate,
} from '../data/streetEncountersData';
import { LocationPOI, UserDocument, UserProfile, VehicleAsset } from '../types/game';
import {
  ActiveWorldEncounterNode,
  EncounterResolutionPayload,
  HawkerWare,
  MapZoneType,
  SharedWorldStreetEvent,
  StreetEncounterCategory,
  StreetNpcMemory,
  StreetProgressionState,
  TimePeriodOfDay,
  WeatherTag,
} from '../types/streetEncounters';
import { LiveWeatherData, getLocationLocalHourDecimal } from './realWeather';

export const GLOBAL_ENCOUNTER_THROTTLE_MS = 18_000;

export const CATEGORY_COOLDOWNS_MS: Record<StreetEncounterCategory, number> = {
  agbero: 75_000,
  mechanic: 65_000,
  hawker: 45_000,
  police: 85_000,
  social: 45_000,
  emergency: 75_000,
  football: 60_000,
  transport: 50_000,
  event: 70_000,
};

export interface ZoneAnchor {
  id: string;
  zoneType: MapZoneType;
  zoneLabel: string;
  worldX: number;
  worldZ: number;
}

export function getDefaultStreetProgression(): StreetProgressionState {
  return {
    streetReputation: 25,
    charisma: 18,
    pidginFluency: 24,
    streetXp: 0,
    streetLevel: 1,
    encountersCompleted: 0,
    footballWins: 0,
    chasesEscaped: 0,
    npcMemories: {},
    lastEncounterAt: 0,
    categoryCooldowns: {},
    completedRequestIds: [],
  };
}

export function normalizeStreetProgression(raw?: Partial<StreetProgressionState> | null): StreetProgressionState {
  const base = getDefaultStreetProgression();
  if (!raw || typeof raw !== 'object') return base;
  return {
    streetReputation: clampNum(raw.streetReputation ?? base.streetReputation, 0, 1000),
    charisma: clampNum(raw.charisma ?? base.charisma, 1, 100),
    pidginFluency: clampNum(raw.pidginFluency ?? base.pidginFluency, 1, 100),
    streetXp: Math.max(0, Number(raw.streetXp ?? 0)),
    streetLevel: Math.max(1, Number(raw.streetLevel ?? 1)),
    encountersCompleted: Math.max(0, Number(raw.encountersCompleted ?? 0)),
    footballWins: Math.max(0, Number(raw.footballWins ?? 0)),
    chasesEscaped: Math.max(0, Number(raw.chasesEscaped ?? 0)),
    npcMemories: raw.npcMemories && typeof raw.npcMemories === 'object' ? { ...raw.npcMemories } : {},
    lastEncounterAt: Number(raw.lastEncounterAt || 0),
    categoryCooldowns:
      raw.categoryCooldowns && typeof raw.categoryCooldowns === 'object' ? { ...raw.categoryCooldowns } : {},
    completedRequestIds: Array.isArray(raw.completedRequestIds) ? raw.completedRequestIds.slice(0, 120) : [],
    activeDelayUntil: raw.activeDelayUntil ? Number(raw.activeDelayUntil) : undefined,
    activeDelayReason: raw.activeDelayReason ? String(raw.activeDelayReason) : undefined,
  };
}

export function clampNum(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, Math.round(val)));
}

export function getStreetRankTitle(rep: number, isCanada = false): string {
  if (rep >= 650) return isCanada ? 'Metro Legend' : 'Street Chairman';
  if (rep >= 400) return isCanada ? 'District Connector' : 'Area Heavyweight';
  if (rep >= 200) return isCanada ? 'Block Regular' : 'Sharp Guy';
  if (rep >= 90) return isCanada ? 'City Walker' : 'Streetwise Hustler';
  return isCanada ? 'Newcomer' : 'JJC / Fresh Face';
}

export function computeWeatherTag(weather: LiveWeatherData | null | undefined): WeatherTag {
  if (!weather) return 'clear';
  switch (weather.weatherType) {
    case 'thunderstorm':
      return 'storm';
    case 'rain':
    case 'heavy_rain':
      return 'rain';
    case 'snow':
      return 'snow';
    case 'windy':
      return 'windy';
    case 'fog':
      return 'fog';
    case 'cloudy':
      return 'cloudy';
    default:
      return 'clear';
  }
}

export function computeTimePeriod(
  weather: LiveWeatherData | null | undefined,
  isCanada: boolean,
  overrideHour?: number
): TimePeriodOfDay {
  const hour =
    typeof overrideHour === 'number' && Number.isFinite(overrideHour)
      ? ((overrideHour % 24) + 24) % 24
      : getLocationLocalHourDecimal(weather?.timezone || (isCanada ? 'America/Toronto' : 'Africa/Lagos'));
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17.5) return 'afternoon';
  if (hour >= 17.5 && hour < 21) return 'evening';
  return 'night';
}

function poiToWorldXZ(xPct: number, yPct: number): { worldX: number; worldZ: number } {
  return {
    worldX: (xPct - 50) * 3.6,
    worldZ: (yPct - 50) * 2.6,
  };
}

/**
 * Builds deterministic typed street zones from the active city's real buildings,
 * road intersections, and public parks so encounters NEVER spawn in invalid locations.
 */
export function deriveCityZoneAnchors(
  stateId: string,
  locations: LocationPOI[],
  homeLocations: LocationPOI[] = []
): ZoneAnchor[] {
  const isCanada = stateId === 'canada';
  const anchors: ZoneAnchor[] = [];

  // Fixed city road & park landmarks (matches infrastructureFactory.ts layout!)
  anchors.push(
    {
      id: 'anchor_park_central_pitch',
      zoneType: 'football_pitch',
      zoneLabel: isCanada ? 'Central Metro Park Turf' : 'Neighborhood Street Pitch',
      worldX: -16,
      worldZ: -2,
    },
    {
      id: 'anchor_park_east_pitch',
      zoneType: 'football_pitch',
      zoneLabel: isCanada ? 'Lakeside Recreation Field' : 'Community 5-Aside Arena',
      worldX: 88,
      worldZ: 68,
    },
    {
      id: 'anchor_bus_roundabout_nw',
      zoneType: 'bus_stop',
      zoneLabel: isCanada ? 'Northwest Express Bus Bay' : 'Motor Park & Roundabout Stop',
      worldX: -48,
      worldZ: -26,
    },
    {
      id: 'anchor_bus_roundabout_se',
      zoneType: 'bus_stop',
      zoneLabel: isCanada ? 'South Boulevard Shuttle Stop' : 'Express Danfo Junction',
      worldX: 52,
      worldZ: 46,
    },
    {
      id: 'anchor_roadside_main',
      zoneType: 'parking_roadside',
      zoneLabel: isCanada ? 'Avenue Shoulder Parking' : 'Expressway Roadside Shoulder',
      worldX: 12,
      worldZ: -38,
    },
    {
      id: 'anchor_roadside_west',
      zoneType: 'parking_roadside',
      zoneLabel: isCanada ? 'West Collector Parking Lot' : 'Junction Roadside Lay-by',
      worldX: -116,
      worldZ: 34,
    },
    {
      id: 'anchor_plaza_central',
      zoneType: 'entertainment_plaza',
      zoneLabel: isCanada ? 'Downtown Pedestrian Plaza' : 'City Square Entertainment Strip',
      worldX: 24,
      worldZ: 12,
    }
  );

  for (const h of homeLocations.slice(0, 3)) {
    const pos = poiToWorldXZ(h.x, h.y);
    anchors.push({
      id: `anchor_home_${h.id}`,
      zoneType: 'residential',
      zoneLabel: `${h.name} Neighborhood`,
      worldX: pos.worldX + 7.5,
      worldZ: pos.worldZ + 6,
    });
  }

  for (const loc of locations) {
    const pos = poiToWorldXZ(loc.x, loc.y);
    const offsetX = loc.x > 50 ? -7.5 : 7.5;
    const offsetZ = loc.y > 50 ? -6.2 : 6.2;

    if (loc.type === 'market' || loc.type === 'mall' || loc.type === 'restaurant') {
      anchors.push({
        id: `anchor_mkt_${loc.id}`,
        zoneType: 'market_strip',
        zoneLabel: `${loc.name} Strip`,
        worldX: pos.worldX + offsetX,
        worldZ: pos.worldZ + offsetZ,
      });
    } else if (loc.type === 'police' || loc.type === 'gov') {
      anchors.push({
        id: `anchor_chk_${loc.id}`,
        zoneType: 'civic_checkpoint',
        zoneLabel: `${loc.name} Checkpoint`,
        worldX: pos.worldX + offsetX,
        worldZ: pos.worldZ + offsetZ,
      });
    } else if (loc.type === 'stadium') {
      anchors.push({
        id: `anchor_pitch_${loc.id}`,
        zoneType: 'football_pitch',
        zoneLabel: `${loc.name} Pitch`,
        worldX: pos.worldX + offsetX,
        worldZ: pos.worldZ + offsetZ,
      });
    } else if (loc.type === 'club' || loc.type === 'hotel') {
      anchors.push({
        id: `anchor_ent_${loc.id}`,
        zoneType: 'entertainment_plaza',
        zoneLabel: `${loc.name} Frontage`,
        worldX: pos.worldX + offsetX,
        worldZ: pos.worldZ + offsetZ,
      });
    } else if (loc.type === 'estate' || loc.type === 'school' || loc.type === 'university') {
      anchors.push({
        id: `anchor_res_${loc.id}`,
        zoneType: 'residential',
        zoneLabel: `${loc.name} Walkway`,
        worldX: pos.worldX + offsetX,
        worldZ: pos.worldZ + offsetZ,
      });
    }
  }

  return anchors;
}

export function isTemplateEligibleForContext(params: {
  template: StreetEncounterTemplate;
  zoneType: MapZoneType;
  weatherTag: WeatherTag;
  timePeriod: TimePeriodOfDay;
}): boolean {
  const { template, zoneType, weatherTag, timePeriod } = params;
  if (!template.allowedZones.includes(zoneType)) return false;
  if (template.allowedWeather && !template.allowedWeather.includes(weatherTag)) return false;
  if (template.excludedWeather && template.excludedWeather.includes(weatherTag)) return false;
  if (template.allowedTimes && !template.allowedTimes.includes(timePeriod)) return false;
  return true;
}

export function formatZoneContextGreeting(
  baseLine: string,
  stateName: string,
  weatherTag: WeatherTag,
  timePeriod: TimePeriodOfDay,
  npcMemory?: StreetNpcMemory
): string {
  let prefix = '';
  if (npcMemory && npcMemory.metCount > 0) {
    if (npcMemory.bond >= 25) {
      prefix = `[Familiar Friend · ${npcMemory.name} waves warmly] `;
    } else if (npcMemory.bond <= -10) {
      prefix = `[${npcMemory.name} eyes you from last time] `;
    } else {
      prefix = `[Met ${npcMemory.metCount}x in ${stateName}] `;
    }
  }
  const weatherFlavor =
    weatherTag === 'rain' || weatherTag === 'storm'
      ? ' (Through the rain)'
      : weatherTag === 'snow'
      ? ' (In the snowfall)'
      : timePeriod === 'night'
      ? ' (Under streetlights)'
      : '';

  return `${prefix}${baseLine}${weatherFlavor}`.trim();
}

export function instantiateEncounterNode(params: {
  template: StreetEncounterTemplate;
  anchor: ZoneAnchor;
  stateId: string;
  stateName: string;
  weatherTag: WeatherTag;
  timePeriod: TimePeriodOfDay;
  progression: StreetProgressionState;
  now?: number;
  sharedEvent?: SharedWorldStreetEvent | null;
}): ActiveWorldEncounterNode {
  const {
    template,
    anchor,
    stateId,
    stateName,
    weatherTag,
    timePeriod,
    progression,
    now = Date.now(),
    sharedEvent,
  } = params;
  const isCanada = stateId === 'canada';
  const npc = NPC_BY_ID[template.npcId] || NPC_BY_ID.npc_chioma_creative;
  const memory = progression.npcMemories[npc.npcId];
  const greetings = isCanada ? template.greetingCA : template.greetingNG;
  const rawGreeting = greetings[Math.floor(Math.random() * greetings.length)] || greetings[0];

  const baseChoices = isCanada ? template.choicesCA : template.choicesNG;
  const choices = baseChoices.map((c) => ({ ...c }));

  return {
    instanceId: sharedEvent ? `shared_${sharedEvent.eventId}` : `enc_${template.templateId}_${now}_${Math.random().toString(36).slice(2, 6)}`,
    templateId: template.templateId,
    category: template.category,
    zoneType: anchor.zoneType,
    zoneLabel: sharedEvent?.zoneLabel || anchor.zoneLabel,
    stateId,
    isCanada,
    worldX: sharedEvent ? sharedEvent.worldX : anchor.worldX,
    worldZ: sharedEvent ? sharedEvent.worldZ : anchor.worldZ,
    npcId: npc.npcId,
    npcName: npc.name,
    npcRole: isCanada ? npc.roleCA : npc.roleNG,
    personality: npc.personality,
    npcShirtHex: npc.shirtHex,
    npcAccentHex: npc.accentHex,
    title: sharedEvent ? sharedEvent.title : isCanada ? template.titleCA : template.titleNG,
    shortTag: sharedEvent ? 'World Event' : isCanada ? template.shortTagCA : template.shortTagNG,
    greetingLine: formatZoneContextGreeting(rawGreeting, stateName, weatherTag, timePeriod, memory),
    contextLine: sharedEvent ? sharedEvent.subtitle : isCanada ? template.contextCA : template.contextNG,
    requestedFeeNGN: template.requestedFeeNGN,
    requestedFeeCAD: template.requestedFeeCAD,
    difficulty: template.difficulty,
    weatherTag,
    timePeriod,
    createdAt: now,
    expiresAt: sharedEvent ? sharedEvent.expiresAt : now + 150_000,
    isSharedWorldEvent: Boolean(sharedEvent),
    sharedParticipantsCount: sharedEvent?.participants.length || 0,
    hawkerWares:
      template.category === 'hawker'
        ? (isCanada ? HAWKER_WARES_CA : HAWKER_WARES_NG).map((w) => ({ ...w }))
        : undefined,
    policeReason: template.policeReason,
    footballMatchConfig: template.footballConfig
      ? {
          opponentTeam: isCanada
            ? template.footballConfig.opponentTeamCA
            : template.footballConfig.opponentTeamNG,
          venueName: isCanada
            ? template.footballConfig.venueNameCA
            : template.footballConfig.venueNameNG,
          prizeNGN: template.footballConfig.prizeNGN,
          prizeCAD: template.footballConfig.prizeCAD,
          difficulty: template.difficulty,
          durationSecs: template.footballConfig.durationSecs,
        }
      : undefined,
    choices,
  };
}

export function generateWorldEncounterNodes(params: {
  existingNodes: ActiveWorldEncounterNode[];
  stateId: string;
  stateName: string;
  locations: LocationPOI[];
  homeLocations?: LocationPOI[];
  weather: LiveWeatherData | null;
  progression: StreetProgressionState;
  sharedEvent?: SharedWorldStreetEvent | null;
  maxNodes?: number;
  now?: number;
  forceImmediate?: boolean;
  overrideHour?: number;
}): ActiveWorldEncounterNode[] {
  const {
    existingNodes,
    stateId,
    stateName,
    locations,
    homeLocations = [],
    weather,
    progression,
    sharedEvent,
    maxNodes = 4,
    now = Date.now(),
    forceImmediate = false,
    overrideHour,
  } = params;
  const isCanada = stateId === 'canada';
  const weatherTag = computeWeatherTag(weather);
  const timePeriod = computeTimePeriod(weather, isCanada, overrideHour);

  // Filter out expired nodes, wrong-state nodes, or weather-invalid outdoor nodes (e.g. rain pauses football!)
  const active = existingNodes.filter((n) => {
    if (n.stateId !== stateId) return false;
    if (n.expiresAt <= now) return false;
    const tpl = STREET_ENCOUNTER_TEMPLATES.find((t) => t.templateId === n.templateId);
    if (!tpl) return false;
    return isTemplateEligibleForContext({
      template: tpl,
      zoneType: n.zoneType,
      weatherTag,
      timePeriod,
    });
  });

  const anchors = deriveCityZoneAnchors(stateId, locations, homeLocations);

  // Ensure Shared World Event from server is visible on the map if matching state & weather
  if (sharedEvent && sharedEvent.stateId === stateId && sharedEvent.expiresAt > now) {
    const sharedTpl =
      STREET_ENCOUNTER_TEMPLATES.find((t) => t.templateId === sharedEvent.templateId) ||
      STREET_ENCOUNTER_TEMPLATES.find((t) => t.category === sharedEvent.category);
    if (
      sharedTpl &&
      !active.some((n) => n.isSharedWorldEvent) &&
      !(sharedTpl.excludedWeather && sharedTpl.excludedWeather.includes(weatherTag))
    ) {
      active.unshift(
        instantiateEncounterNode({
          template: sharedTpl,
          anchor: {
            id: sharedEvent.eventId,
            zoneType: sharedTpl.allowedZones[0],
            zoneLabel: sharedEvent.zoneLabel,
            worldX: sharedEvent.worldX,
            worldZ: sharedEvent.worldZ,
          },
          stateId,
          stateName,
          weatherTag,
          timePeriod,
          progression,
          now,
          sharedEvent,
        })
      );
    }
  }

  if (active.length >= maxNodes) {
    return active.slice(0, maxNodes);
  }

  // Respect global throttle unless world currently has fewer than 2 nodes
  if (
    !forceImmediate &&
    active.length >= 2 &&
    progression.lastEncounterAt > 0 &&
    now - progression.lastEncounterAt < GLOBAL_ENCOUNTER_THROTTLE_MS
  ) {
    return active;
  }

  const usedCategories = new Set<StreetEncounterCategory>(active.map((n) => n.category));
  const candidatePairs: { template: StreetEncounterTemplate; anchor: ZoneAnchor }[] = [];

  for (const tpl of STREET_ENCOUNTER_TEMPLATES) {
    if (usedCategories.has(tpl.category)) continue;
    const lastCatAt = progression.categoryCooldowns[tpl.category] || 0;
    const cd = CATEGORY_COOLDOWNS_MS[tpl.category] || 60_000;
    if (!forceImmediate && lastCatAt > 0 && now - lastCatAt < cd) continue;

    for (const anc of anchors) {
      if (
        !isTemplateEligibleForContext({
          template: tpl,
          zoneType: anc.zoneType,
          weatherTag,
          timePeriod,
        })
      ) {
        continue;
      }
      const tooClose = active.some(
        (existing) => Math.hypot(existing.worldX - anc.worldX, existing.worldZ - anc.worldZ) < 28
      );
      if (!tooClose) {
        candidatePairs.push({ template: tpl, anchor: anc });
      }
    }
  }

  // Shuffle deterministically-enough via Math.random while prioritizing distinct categories
  candidatePairs.sort(() => Math.random() - 0.5);

  const result = [...active];
  for (const pair of candidatePairs) {
    if (result.length >= maxNodes) break;
    if (usedCategories.has(pair.template.category)) continue;
    const tooClose = result.some(
      (existing) => Math.hypot(existing.worldX - pair.anchor.worldX, existing.worldZ - pair.anchor.worldZ) < 28
    );
    if (tooClose) continue;

    usedCategories.add(pair.template.category);
    result.push(
      instantiateEncounterNode({
        template: pair.template,
        anchor: pair.anchor,
        stateId,
        stateName,
        weatherTag,
        timePeriod,
        progression,
        now,
      })
    );
  }

  return result;
}

export function calculateActionSuccessChance(params: {
  mode: 'sweet_talk' | 'bluff' | 'bargain' | 'negotiate' | 'showcase';
  progression: StreetProgressionState;
  difficulty: 1 | 2 | 3;
  hasAuthorityPass?: boolean;
  isCanada?: boolean;
}): number {
  const { mode, progression, difficulty, hasAuthorityPass = false, isCanada = false } = params;
  if (mode === 'bluff' && hasAuthorityPass) return 96;

  const repBonus = Math.min(20, Math.floor(progression.streetReputation / 25));
  const charismaPart = progression.charisma * 0.55;
  const pidginPart = isCanada ? progression.charisma * 0.25 : progression.pidginFluency * 0.4;
  const difficultyPenalty = difficulty === 3 ? 24 : difficulty === 2 ? 12 : 4;

  let raw = 38 + charismaPart + pidginPart + repBonus - difficultyPenalty;
  if (mode === 'bluff') raw -= 10;
  if (mode === 'bargain') raw += 8;
  return clampNum(raw, 20, 95);
}

export function checkPlayerPoliceCompliance(params: {
  userProfile: UserProfile;
  ownedVehicles: VehicleAsset[];
  selectedDoc?: UserDocument | null;
}): {
  isCompliant: boolean;
  validDocs: UserDocument[];
  summary: string;
} {
  const docs = Array.isArray(params.userProfile.ownedDocuments) ? params.userProfile.ownedDocuments : [];
  const validDocs = docs.filter(
    (d) =>
      !d.isExpired &&
      d.status !== 'Expired' &&
      [
        'nin_slip',
        'passport',
        'police_clearance',
        'work_permit',
        'study_permit',
        'residence_permit',
        'pr_card',
        'citizenship',
        'visa',
      ].includes(d.type)
  );
  const chosen = params.selectedDoc && !params.selectedDoc.isExpired ? params.selectedDoc : validDocs[0] || null;

  if (chosen) {
    return {
      isCompliant: true,
      validDocs,
      summary: `${chosen.title} (${chosen.documentNumber}) verified clean on patrol terminal.`,
    };
  }

  // Fallback check: citizen is in home country Nigeria or holds active legal resident status
  const hasLegalImmStatus =
    params.userProfile.immigrationStatus === 'NIGERIA_RESIDENT' ||
    params.userProfile.immigrationStatus === 'CANADA_RESIDENT' ||
    params.userProfile.immigrationStatus === 'CANADA_VISA_APPROVED';

  if (hasLegalImmStatus && params.ownedVehicles.length === 0) {
    return {
      isCompliant: true,
      validDocs,
      summary: 'Citizen identity verified through state civil registry with no infractions.',
    };
  }

  return {
    isCompliant: false,
    validDocs,
    summary:
      docs.length === 0
        ? 'No valid ID slip (NIN, Passport, or Permit) found in wallet for routine inspection.'
        : 'Only expired or non-ID papers were presented during patrol verification.',
  };
}

export function evaluateEncounterAction(params: {
  encounter: ActiveWorldEncounterNode;
  actionId: string;
  progression: StreetProgressionState;
  userProfile: UserProfile;
  ownedVehicles: VehicleAsset[];
  energy: number;
  selectedWare?: HawkerWare;
  bargainDiscountPct?: number;
  selectedDoc?: UserDocument | null;
  minigameResult?: {
    type: 'chase' | 'football';
    won: boolean;
    playerScore?: number;
    opponentScore?: number;
    difficulty?: 1 | 2 | 3;
  };
  requestId: string;
}): EncounterResolutionPayload {
  const {
    encounter,
    actionId,
    progression,
    userProfile,
    ownedVehicles,
    energy,
    selectedWare,
    bargainDiscountPct = 0,
    selectedDoc,
    minigameResult,
    requestId,
  } = params;

  const isCanada = encounter.isCanada;
  const currency: 'NGN' | 'CAD' = isCanada ? 'CAD' : 'NGN';
  const inventory = Array.isArray(userProfile.inventory) ? userProfile.inventory : [];
  const hasAuthorityPass = inventory.some((i) => /authority pass|guild pass/i.test(i));

  const basePayload = {
    requestId,
    encounterId: encounter.instanceId,
    templateId: encounter.templateId,
    category: encounter.category,
    npcId: encounter.npcId,
    npcName: encounter.npcName,
    npcRole: encounter.npcRole,
    personality: encounter.personality,
    actionId,
    isCanada,
    currency,
  };

  // Universal Walk Away / Leave (NEVER traps player)
  if (actionId === 'leave') {
    return {
      ...basePayload,
      moneyDeltaMajor: 0,
      title: 'Stepped Away Cleanly',
      narrative: `You excused yourself from ${encounter.npcName} and continued freely down the street.`,
      statEffects: {},
      streetEffects: { xpDelta: 5, bondDelta: 0 },
    };
  }

  // -------------------------------------------------------------------------
  // 1. AGBERO / AREA BOY
  // -------------------------------------------------------------------------
  if (encounter.category === 'agbero') {
    const feeMajor = isCanada ? encounter.requestedFeeCAD || 8 : encounter.requestedFeeNGN || 2500;
    if (actionId === 'pay_fee') {
      return {
        ...basePayload,
        moneyDeltaMajor: -feeMajor,
        title: isCanada ? 'Street Watch Fee Paid' : 'Owo Ile Settled',
        narrative: isCanada
          ? `You paid $${feeMajor} cleanly to clear the corner without a scene.`
          : `Chairman Shina hails you: "Better citizen! Road clear for you anytime!"`,
        statEffects: { happiness: -2 },
        streetEffects: { reputationDelta: 6, xpDelta: 15, bondDelta: 8 },
      };
    }

    if (actionId === 'sweet_talk') {
      const chance = calculateActionSuccessChance({
        mode: 'sweet_talk',
        progression,
        difficulty: encounter.difficulty,
        isCanada,
      });
      const roll = Math.random() * 100;
      if (roll <= chance) {
        return {
          ...basePayload,
          moneyDeltaMajor: 0,
          title: isCanada ? 'Smooth De-escalation Worked!' : 'Pidgin Sweet-Talk Cleared You Free!',
          narrative: isCanada
            ? `Your calm confidence charmed the corner crew—they waved you right through with zero fee.`
            : `"Omo, your Pidgin sharp pass razor!" ${encounter.npcName} laughs and waves you through for free!`,
          statEffects: { happiness: 8 },
          streetEffects: { reputationDelta: 16, charismaDelta: 3, pidginDelta: 3, xpDelta: 35, bondDelta: 10 },
        };
      }
      const reducedFee = Math.round(feeMajor * 0.6);
      return {
        ...basePayload,
        moneyDeltaMajor: -reducedFee,
        title: 'Partial Discount Only',
        narrative: `${encounter.npcName} wasn't fully convinced, though your talk cut the fee down to ${
          isCanada ? `$${reducedFee}` : `₦${reducedFee.toLocaleString()}`
        }.`,
        statEffects: { happiness: -3 },
        streetEffects: { charismaDelta: 1, pidginDelta: 2, xpDelta: 18, bondDelta: 2 },
      };
    }

    if (actionId === 'bluff_pass') {
      const chance = calculateActionSuccessChance({
        mode: 'bluff',
        progression,
        difficulty: encounter.difficulty,
        hasAuthorityPass,
        isCanada,
      });
      const roll = Math.random() * 100;
      if (hasAuthorityPass || roll <= chance) {
        return {
          ...basePayload,
          moneyDeltaMajor: 0,
          title: hasAuthorityPass ? 'Union Authority Pass Respected!' : 'Bold Bluff Succeeded!',
          narrative: hasAuthorityPass
            ? `You flashed your Union Authority Pass—${encounter.npcName} immediately saluted and stepped aside!`
            : `Your confident executive posture rattled the boys—they backed off apologizing!`,
          statEffects: { happiness: 10 },
          streetEffects: { reputationDelta: 20, charismaDelta: 2, xpDelta: 40, bondDelta: 5 },
        };
      }
      const penalty = Math.round(feeMajor * 1.15);
      return {
        ...basePayload,
        moneyDeltaMajor: -penalty,
        title: 'Bluff Called Out!',
        narrative: `${encounter.npcName} saw through the bluff! You settled ${
          isCanada ? `$${penalty}` : `₦${penalty.toLocaleString()}`
        } and experienced a brief delay.`,
        statEffects: { happiness: -6, energy: -4 },
        streetEffects: { charismaDelta: 1, xpDelta: 14, bondDelta: -6, delaySeconds: 6, delayReason: 'Corner dispute delay' },
      };
    }

    if (actionId === 'chase_run' && minigameResult?.type === 'chase') {
      if (minigameResult.won) {
        return {
          ...basePayload,
          moneyDeltaMajor: 0,
          title: 'Clean Street Escape!',
          narrative: `You wove through alleys and left ${encounter.npcName}'s crew completely out of breath—zero naira spent!`,
          statEffects: { energy: -Math.min(18, Math.max(8, Math.round(energy * 0.14))), happiness: 12 },
          streetEffects: { reputationDelta: 18, xpDelta: 45, chaseEscaped: true, bondDelta: -4 },
        };
      }
      const catchFee = Math.round(feeMajor * 0.8);
      return {
        ...basePayload,
        moneyDeltaMajor: -catchFee,
        title: 'Ran Out of Breath!',
        narrative: `Your stamina dipped near the corner! You dropped ${
          isCanada ? `$${catchFee}` : `₦${catchFee.toLocaleString()}`
        } and caught your breath.`,
        statEffects: { energy: -14, health: -2, happiness: -5 },
        streetEffects: { xpDelta: 16, delaySeconds: 6, delayReason: 'Catching breath after dash' },
      };
    }
  }

  // -------------------------------------------------------------------------
  // 2. ROADSIDE MECHANIC
  // -------------------------------------------------------------------------
  if (encounter.category === 'mechanic') {
    if (actionId === 'help_hands_on') {
      const reward = isCanada ? 18 : 4200;
      return {
        ...basePayload,
        moneyDeltaMajor: reward,
        title: 'Roadside Fix Completed!',
        narrative: `You helped ${encounter.npcName} tighten the hose and bleed the airlock. The driver pressed ${
          isCanada ? `$${reward}` : `₦${reward.toLocaleString()}`
        } into your palm in gratitude!`,
        statEffects: { energy: -10, happiness: 9 },
        streetEffects: { reputationDelta: 15, charismaDelta: 1, xpDelta: 34, bondDelta: 14, makeFriend: true },
      };
    }
    if (actionId === 'negotiate_help_fee') {
      const chance = calculateActionSuccessChance({
        mode: 'negotiate',
        progression,
        difficulty: encounter.difficulty,
        isCanada,
      });
      const won = Math.random() * 100 <= chance;
      const reward = won ? (isCanada ? 28 : 6800) : isCanada ? 14 : 3200;
      return {
        ...basePayload,
        moneyDeltaMajor: reward,
        title: won ? 'Top Helper Fee Negotiated!' : 'Standard Helper Pay Agreed',
        narrative: won
          ? `Your sharp negotiation locked in ${isCanada ? `$${reward}` : `₦${reward.toLocaleString()}`} before lifting a spanner!`
          : `You settled on ${isCanada ? `$${reward}` : `₦${reward.toLocaleString()}`} and got the car rolling again.`,
        statEffects: { energy: -10, happiness: 6 },
        streetEffects: { reputationDelta: 12, charismaDelta: 2, xpDelta: 30, bondDelta: 9 },
      };
    }
    if (actionId === 'buy_tuneup') {
      const cost = isCanada ? 16 : 4500;
      return {
        ...basePayload,
        moneyDeltaMajor: -cost,
        title: 'Preventative Road Tune-Up Done',
        narrative: `${encounter.npcName} topped your coolant, checked plugs, and tightened battery terminals cleanly.`,
        statEffects: { energy: 4, happiness: 8, health: 2 },
        streetEffects: { reputationDelta: 8, xpDelta: 22, bondDelta: 12 },
      };
    }
  }

  // -------------------------------------------------------------------------
  // 3. STREET HAWKER
  // -------------------------------------------------------------------------
  if (encounter.category === 'hawker') {
    if (actionId === 'friendly_chat') {
      return {
        ...basePayload,
        moneyDeltaMajor: 0,
        title: 'Warm Hawker Banter',
        narrative: `You traded street news with ${encounter.npcName}. She smiled and promised you a discount next time!`,
        statEffects: { happiness: 7 },
        streetEffects: { charismaDelta: 2, pidginDelta: isCanada ? 0 : 2, xpDelta: 16, bondDelta: 10 },
      };
    }
    if ((actionId === 'buy_ware' || actionId === 'buy_consume_ware') && selectedWare) {
      const basePrice = isCanada ? selectedWare.priceCAD : selectedWare.priceNGN;
      const discount = clampNum(bargainDiscountPct, 0, 35);
      const finalPrice = Math.max(1, Math.round(basePrice * (1 - discount / 100)));
      const consumeNow = actionId === 'buy_consume_ware';
      return {
        ...basePayload,
        moneyDeltaMajor: -finalPrice,
        title: `${consumeNow ? 'Bought & Enjoyed' : 'Purchased'}: ${selectedWare.name}`,
        narrative: consumeNow
          ? `Paid ${isCanada ? `$${finalPrice}` : `₦${finalPrice.toLocaleString()}`} (${
              discount > 0 ? `${discount}% bargained off!` : 'fresh off the tray'
            }) and enjoyed it immediately.`
          : `Paid ${isCanada ? `$${finalPrice}` : `₦${finalPrice.toLocaleString()}`} and packed ${selectedWare.inventoryItemName} into your inventory.`,
        statEffects: consumeNow
          ? {
              hunger: selectedWare.hungerBonus,
              thirst: selectedWare.thirstBonus,
              energy: selectedWare.energyBonus,
              happiness: selectedWare.happinessBonus,
              health: selectedWare.healthBonus,
            }
          : { happiness: 5 },
        streetEffects: {
          reputationDelta: 4,
          pidginDelta: !isCanada && discount > 0 ? 2 : 0,
          charismaDelta: discount > 0 ? 1 : 0,
          xpDelta: 20,
          bondDelta: 8,
        },
        addItemToInventory: consumeNow ? undefined : selectedWare.inventoryItemName,
      };
    }
  }

  // -------------------------------------------------------------------------
  // 4. POLICE ENCOUNTERS (STRICT FAIRNESS)
  // -------------------------------------------------------------------------
  if (encounter.category === 'police') {
    if (actionId === 'share_helpful_info') {
      return {
        ...basePayload,
        moneyDeltaMajor: 0,
        title: 'Civic Commendation Logged',
        narrative: `${encounter.npcName} thanked you for clear witness directions: "More citizens like you keep this city safe."`,
        statEffects: { happiness: 8 },
        streetEffects: { reputationDelta: 18, charismaDelta: 2, xpDelta: 30, bondDelta: 14 },
      };
    }

    const compliance = checkPlayerPoliceCompliance({
      userProfile,
      ownedVehicles,
      selectedDoc,
    });

    if (actionId === 'present_doc' || actionId === 'polite_explain') {
      if (compliance.isCompliant || actionId === 'polite_explain') {
        return {
          ...basePayload,
          moneyDeltaMajor: 0,
          title: 'Cleared Cleanly by Patrol',
          narrative: compliance.isCompliant
            ? `${compliance.summary} ${encounter.npcName} saluted: "Thank you for keeping proper records. Safe journey!"`
            : `${encounter.npcName} appreciated your calm, respectful cooperation during routine inquiry and waved you along with a polite reminder to carry valid ID.`,
          statEffects: { happiness: 6 },
          streetEffects: { reputationDelta: 12, charismaDelta: 1, xpDelta: 24, bondDelta: 10 },
        };
      }
      const adminFine = isCanada ? 15 : 3000;
      return {
        ...basePayload,
        moneyDeltaMajor: -adminFine,
        title: 'Unregistered Documentation Citation',
        narrative: `${compliance.summary} Officer issued a standard ${
          isCanada ? `$${adminFine}` : `₦${adminFine.toLocaleString()}`
        } municipal ID verification ticket. Tip: keep an active NIN Slip, Passport, or Permit in Government Services!`,
        statEffects: { happiness: -5 },
        streetEffects: { xpDelta: 12, bondDelta: -4 },
      };
    }
  }

  // -------------------------------------------------------------------------
  // 5. RANDOM SOCIAL
  // -------------------------------------------------------------------------
  if (encounter.category === 'social') {
    if (actionId === 'warm_convo') {
      return {
        ...basePayload,
        moneyDeltaMajor: 0,
        title: `New Street Contact: ${encounter.npcName}`,
        narrative: `You and ${encounter.npcName} swapped city stories and contact numbers. They now remember you around ${encounter.zoneLabel}!`,
        statEffects: { happiness: 10 },
        streetEffects: { reputationDelta: 10, charismaDelta: 3, pidginDelta: isCanada ? 0 : 2, xpDelta: 25, bondDelta: 18, makeFriend: true },
      };
    }
    if (actionId === 'treat_drink') {
      const cost = isCanada ? 6 : 1500;
      return {
        ...basePayload,
        moneyDeltaMajor: -cost,
        title: 'Great Hangout & Local Insider Tip',
        narrative: `Sharing cold drinks with ${encounter.npcName} forged a real bond—they shared high-paying side tips and cheered you right up!`,
        statEffects: { thirst: 18, energy: 8, happiness: 16 },
        streetEffects: { reputationDelta: 18, charismaDelta: 4, xpDelta: 36, bondDelta: 28, makeFriend: true },
      };
    }
    if (actionId === 'quick_directions') {
      return {
        ...basePayload,
        moneyDeltaMajor: 0,
        title: 'Helpful Neighbour Gesture',
        narrative: `You pointed ${encounter.npcName} to the shortest route cleanly.`,
        statEffects: { happiness: 5 },
        streetEffects: { reputationDelta: 6, xpDelta: 14, bondDelta: 8 },
      };
    }
  }

  // -------------------------------------------------------------------------
  // 6. ROADSIDE EMERGENCY
  // -------------------------------------------------------------------------
  if (encounter.category === 'emergency') {
    if (actionId === 'help_push_rescue') {
      const reward = isCanada ? 22 : 5200;
      return {
        ...basePayload,
        moneyDeltaMajor: reward,
        title: 'Roadside Emergency Resolved!',
        narrative: `You stepped in cleanly to help ${encounter.npcName} restart and clear the lane. Grateful onlookers applauded and pressed ${
          isCanada ? `$${reward}` : `₦${reward.toLocaleString()}`
        } into your hand!`,
        statEffects: { energy: -12, happiness: 14 },
        streetEffects: { reputationDelta: 24, charismaDelta: 2, xpDelta: 42, bondDelta: 24, makeFriend: true },
      };
    }
    if (actionId === 'sponsor_tow_air') {
      const cost = isCanada ? 8 : 2000;
      return {
        ...basePayload,
        moneyDeltaMajor: -cost,
        title: 'Paid Emergency Road Rescue!',
        narrative: `${encounter.npcName} beamed with relief: "Bless your heart!" Everyone nearby noted your generosity.`,
        statEffects: { happiness: 18 },
        streetEffects: { reputationDelta: 30, charismaDelta: 3, xpDelta: 40, bondDelta: 32, makeFriend: true },
      };
    }
    if (actionId === 'guide_traffic') {
      return {
        ...basePayload,
        moneyDeltaMajor: 0,
        title: 'Kept Traffic Moving Safely',
        narrative: `You directed two lanes safely around the stalled bumper until recovery arrived.`,
        statEffects: { energy: -5, happiness: 7 },
        streetEffects: { reputationDelta: 12, xpDelta: 22, bondDelta: 10 },
      };
    }
  }

  // -------------------------------------------------------------------------
  // 7. STREET FOOTBALL
  // -------------------------------------------------------------------------
  if (encounter.category === 'football') {
    if (actionId === 'cheer_sidelines') {
      return {
        ...basePayload,
        moneyDeltaMajor: 0,
        title: 'Great Sideline Match Vibes',
        narrative: `You cheered a stoppage-time nutmeg at ${encounter.zoneLabel} and caught up with local ballers.`,
        statEffects: { happiness: 12 },
        streetEffects: { reputationDelta: 6, xpDelta: 16, bondDelta: 10 },
      };
    }

    if (minigameResult?.type === 'football') {
      const diff = minigameResult.difficulty || 2;
      const basePrize = isCanada
        ? diff === 3
          ? 75
          : diff === 2
          ? 40
          : 25
        : diff === 3
        ? 22000
        : diff === 2
        ? 12000
        : 7000;
      const pScore = minigameResult.playerScore ?? 0;
      const oScore = minigameResult.opponentScore ?? 0;
      const energyCost = diff === 3 ? -18 : diff === 2 ? -14 : -10;

      if (minigameResult.won) {
        return {
          ...basePayload,
          moneyDeltaMajor: basePrize,
          title: `Match Victory (${pScore} – ${oScore})!`,
          narrative: `What a performance! Coach Ebuka handed over the ${
            isCanada ? `$${basePrize}` : `₦${basePrize.toLocaleString()}`
          } winning pot as the pitch erupted!`,
          statEffects: { energy: energyCost, thirst: -10, happiness: 22, health: 3 },
          streetEffects: {
            reputationDelta: diff * 12 + 10,
            charismaDelta: 2,
            xpDelta: diff * 20 + 25,
            bondDelta: 18,
            footballWin: true,
            makeFriend: true,
          },
        };
      }
      const runnerUp = Math.round(basePrize * 0.25);
      return {
        ...basePayload,
        moneyDeltaMajor: runnerUp,
        title: `Full-Time (${pScore} – ${oScore})`,
        narrative: `Tough match on the turf! Your team earned a ${
          isCanada ? `$${runnerUp}` : `₦${runnerUp.toLocaleString()}`
        } sportsmanship spirit share and pitch respect.`,
        statEffects: { energy: energyCost, thirst: -8, happiness: 6, health: 2 },
        streetEffects: { reputationDelta: 10, xpDelta: 24, bondDelta: 8 },
      };
    }
  }

  // -------------------------------------------------------------------------
  // 8. TRANSPORT ENCOUNTERS
  // -------------------------------------------------------------------------
  if (encounter.category === 'transport') {
    if (actionId === 'bargain_fare') {
      const chance = calculateActionSuccessChance({
        mode: 'bargain',
        progression,
        difficulty: encounter.difficulty,
        isCanada,
      });
      const won = Math.random() * 100 <= chance;
      if (won) {
        return {
          ...basePayload,
          moneyDeltaMajor: isCanada ? -2 : -600,
          title: isCanada ? 'Smooth Ride-Split Secured!' : 'Conductor Agreed Your Bargain Price!',
          narrative: isCanada
            ? `You coordinated a smooth $2 avenue split with fellow riders.`
            : `"Oya enter with your ₦600!" Your Pidgin negotiation saved half the normal fare!`,
          statEffects: { energy: 6, happiness: 8 },
          streetEffects: { reputationDelta: 8, pidginDelta: isCanada ? 0 : 3, charismaDelta: 2, xpDelta: 22, bondDelta: 8 },
        };
      }
      const normalFare = isCanada ? 4 : 1200;
      return {
        ...basePayload,
        moneyDeltaMajor: -normalFare,
        title: 'Standard Fare Paid',
        narrative: `Transit was packed—you paid the regular ${isCanada ? `$${normalFare}` : `₦${normalFare.toLocaleString()}`} and had a short 5s boarding wait.`,
        statEffects: { energy: 5 },
        streetEffects: { pidginDelta: isCanada ? 0 : 1, xpDelta: 14, delaySeconds: 5, delayReason: 'Danfo/Shuttle boarding wait' },
      };
    }
    if (actionId === 'help_change') {
      const tip = isCanada ? 8 : 800;
      return {
        ...basePayload,
        moneyDeltaMajor: tip,
        title: 'Saved Commuters from Change Chaos!',
        narrative: `${encounter.npcName} grinned wide: "Lifesaver!" You pocketed a quick ${
          isCanada ? `$${tip}` : `₦${tip.toLocaleString()}`
        } thank-you tip.`,
        statEffects: { happiness: 8 },
        streetEffects: { reputationDelta: 10, xpDelta: 20, bondDelta: 12 },
      };
    }
    if (actionId === 'ride_short_hop') {
      const cost = isCanada ? 4 : 1200;
      return {
        ...basePayload,
        moneyDeltaMajor: -cost,
        title: 'Quick Express Hop',
        narrative: `You rested your feet along the boulevard during a quick hop.`,
        statEffects: { energy: 12, happiness: 5 },
        streetEffects: { xpDelta: 15, bondDelta: 5 },
      };
    }
  }

  // -------------------------------------------------------------------------
  // 9. STREET EVENTS
  // -------------------------------------------------------------------------
  if (encounter.category === 'event') {
    if (actionId === 'join_showcase') {
      const chance = calculateActionSuccessChance({
        mode: 'showcase',
        progression,
        difficulty: encounter.difficulty,
        isCanada,
      });
      const won = Math.random() * 100 <= chance;
      if (won) {
        const prize = isCanada ? 25 : 6500;
        return {
          ...basePayload,
          moneyDeltaMajor: prize,
          title: 'Crowd Favorite Winner!',
          narrative: `The plaza went wild for your energy! ${encounter.npcName} handed over ${
            isCanada ? `$${prize}` : `₦${prize.toLocaleString()}`
          } in crowd spray & prize cash!`,
          statEffects: { energy: -8, happiness: 22 },
          streetEffects: { reputationDelta: 26, charismaDelta: 4, xpDelta: 45, bondDelta: 20, makeFriend: true },
        };
      }
      return {
        ...basePayload,
        moneyDeltaMajor: 0,
        title: 'Fun Crowd Participation!',
        narrative: `The audience clapped loudly—you didn't win top cash, but your confidence and street fame grew!`,
        statEffects: { energy: -6, happiness: 14 },
        streetEffects: { reputationDelta: 12, charismaDelta: 2, xpDelta: 25, bondDelta: 10 },
      };
    }
    if (actionId === 'tip_performers') {
      const cost = isCanada ? 7 : 2000;
      return {
        ...basePayload,
        moneyDeltaMajor: -cost,
        title: 'Sprayed Love at the Street Jam!',
        narrative: `${encounter.npcName} shouted your name over the speakers! Instant neighborhood legend energy.`,
        statEffects: { happiness: 18 },
        streetEffects: { reputationDelta: 24, charismaDelta: 3, xpDelta: 32, bondDelta: 24, makeFriend: true },
      };
    }
    if (actionId === 'observe_vibe') {
      return {
        ...basePayload,
        moneyDeltaMajor: 0,
        title: 'Enjoyed Live Street Performance',
        narrative: `Great music and joyful crowd vibes refreshed your mood.`,
        statEffects: { happiness: 14, energy: 4 },
        streetEffects: { reputationDelta: 6, xpDelta: 16, bondDelta: 8 },
      };
    }
  }

  return {
    ...basePayload,
    moneyDeltaMajor: 0,
    title: 'Encounter Completed',
    narrative: `You wrapped up your interaction with ${encounter.npcName}.`,
    statEffects: {},
    streetEffects: { xpDelta: 10 },
  };
}

export function applyProgressionEffects(
  prev: StreetProgressionState,
  payload: EncounterResolutionPayload,
  now = Date.now()
): StreetProgressionState {
  const next = normalizeStreetProgression(prev);
  if (next.completedRequestIds.includes(payload.requestId)) {
    return next;
  }

  next.completedRequestIds = [payload.requestId, ...next.completedRequestIds].slice(0, 120);
  next.lastEncounterAt = now;
  next.categoryCooldowns[payload.category] = now;
  if (payload.actionId !== 'leave') {
    next.encountersCompleted += 1;
  }

  const se = payload.streetEffects || {};
  next.streetReputation = clampNum(next.streetReputation + (se.reputationDelta || 0), 0, 1000);
  next.charisma = clampNum(next.charisma + (se.charismaDelta || 0), 1, 100);
  next.pidginFluency = clampNum(next.pidginFluency + (se.pidginDelta || 0), 1, 100);
  next.streetXp = Math.max(0, next.streetXp + (se.xpDelta || 0));
  next.streetLevel = Math.max(1, 1 + Math.floor(next.streetXp / 120));
  if (se.footballWin) next.footballWins += 1;
  if (se.chaseEscaped) next.chasesEscaped += 1;

  if (se.delaySeconds && se.delaySeconds > 0) {
    next.activeDelayUntil = now + se.delaySeconds * 1000;
    next.activeDelayReason = se.delayReason || 'Brief street transit delay';
  }

  const existingNpc = next.npcMemories[payload.npcId];
  const prevBond = existingNpc ? existingNpc.bond : 0;
  const newBond = clampNum(prevBond + (se.bondDelta || 0), -100, 100);
  next.npcMemories[payload.npcId] = {
    npcId: payload.npcId,
    name: payload.npcName,
    role: payload.npcRole,
    personality: payload.personality,
    bond: newBond,
    metCount: (existingNpc?.metCount || 0) + 1,
    lastOutcome: payload.title,
    lastMetAt: now,
    isFriend: Boolean(existingNpc?.isFriend || se.makeFriend || newBond >= 25),
  };

  return next;
}
