/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type StreetEncounterCategory =
  | 'agbero'
  | 'mechanic'
  | 'hawker'
  | 'police'
  | 'social'
  | 'emergency'
  | 'football'
  | 'transport'
  | 'event';

export type MapZoneType =
  | 'bus_stop'
  | 'market_strip'
  | 'residential'
  | 'parking_roadside'
  | 'football_pitch'
  | 'civic_checkpoint'
  | 'entertainment_plaza';

export type TimePeriodOfDay = 'morning' | 'afternoon' | 'evening' | 'night';

export type WeatherTag = 'clear' | 'cloudy' | 'rain' | 'storm' | 'windy' | 'snow' | 'fog';

export type NpcPersonality = 'chill' | 'hustler' | 'strict' | 'friendly' | 'dramatic';

export interface StreetNpcMemory {
  npcId: string;
  name: string;
  role: string;
  personality: NpcPersonality;
  bond: number; // -100 to +100
  metCount: number;
  lastOutcome: string;
  lastMetAt: number;
  isFriend?: boolean;
}

export interface HawkerWare {
  id: string;
  name: string;
  emoji: string;
  priceNGN: number;
  priceCAD: number;
  desc: string;
  hungerBonus: number;
  thirstBonus: number;
  energyBonus: number;
  happinessBonus: number;
  healthBonus: number;
  inventoryItemName: string;
}

export interface EncounterChoice {
  id: string;
  label: string;
  subtitle: string;
  style?: 'primary' | 'bargain' | 'bluff' | 'action' | 'leave';
  costNGN?: number;
  costCAD?: number;
  requiresItem?: string;
  requiresMinEnergy?: number;
  startsMinigame?: 'chase' | 'football';
  opensInspection?: 'hawker' | 'police_docs';
}

export interface ActiveWorldEncounterNode {
  instanceId: string;
  templateId: string;
  category: StreetEncounterCategory;
  zoneType: MapZoneType;
  zoneLabel: string;
  stateId: string;
  isCanada: boolean;
  worldX: number;
  worldZ: number;
  npcId: string;
  npcName: string;
  npcRole: string;
  personality: NpcPersonality;
  npcShirtHex: number;
  npcAccentHex: number;
  title: string;
  shortTag: string;
  greetingLine: string;
  contextLine: string;
  requestedFeeNGN?: number;
  requestedFeeCAD?: number;
  difficulty: 1 | 2 | 3; // 1=Easy, 2=Standard, 3=Tough
  weatherTag: WeatherTag;
  timePeriod: TimePeriodOfDay;
  createdAt: number;
  expiresAt: number;
  isSharedWorldEvent?: boolean;
  sharedParticipantsCount?: number;
  hawkerWares?: HawkerWare[];
  policeReason?: 'routine_id' | 'vehicle_papers' | 'incident_inquiry';
  footballMatchConfig?: {
    opponentTeam: string;
    venueName: string;
    prizeNGN: number;
    prizeCAD: number;
    difficulty: 1 | 2 | 3;
    durationSecs: number;
  };
  choices: EncounterChoice[];
}

export interface StreetProgressionState {
  streetReputation: number; // 0 - 1000
  charisma: number; // 1 - 100
  pidginFluency: number; // 1 - 100
  streetXp: number;
  streetLevel: number;
  encountersCompleted: number;
  footballWins: number;
  chasesEscaped: number;
  npcMemories: Record<string, StreetNpcMemory>;
  lastEncounterAt: number;
  categoryCooldowns: Partial<Record<StreetEncounterCategory, number>>;
  completedRequestIds: string[];
  activeDelayUntil?: number;
  activeDelayReason?: string;
}

export interface EncounterResolutionPayload {
  requestId: string;
  encounterId: string;
  templateId: string;
  category: StreetEncounterCategory;
  npcId: string;
  npcName: string;
  npcRole: string;
  personality: NpcPersonality;
  actionId: string;
  isCanada: boolean;
  currency: 'NGN' | 'CAD';
  moneyDeltaMajor: number; // negative = debit, positive = credit
  title: string;
  narrative: string;
  statEffects: {
    energy?: number;
    hunger?: number;
    thirst?: number;
    health?: number;
    happiness?: number;
  };
  streetEffects: {
    reputationDelta?: number;
    charismaDelta?: number;
    pidginDelta?: number;
    xpDelta?: number;
    bondDelta?: number;
    makeFriend?: boolean;
    footballWin?: boolean;
    chaseEscaped?: boolean;
    delaySeconds?: number;
    delayReason?: string;
  };
  addItemToInventory?: string;
  removeItemFromInventory?: string;
}

export interface SharedWorldStreetEvent {
  eventId: string;
  stateId: string;
  category: 'event' | 'football';
  templateId: string;
  title: string;
  subtitle: string;
  zoneLabel: string;
  worldX: number;
  worldZ: number;
  startsAt: number;
  expiresAt: number;
  participants: string[];
}
