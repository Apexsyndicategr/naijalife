/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  EncounterChoice,
  HawkerWare,
  MapZoneType,
  NpcPersonality,
  StreetEncounterCategory,
  TimePeriodOfDay,
  WeatherTag,
} from '../types/streetEncounters';

export interface StreetNpcBlueprint {
  npcId: string;
  name: string;
  roleNG: string;
  roleCA: string;
  personality: NpcPersonality;
  shirtHex: number;
  accentHex: number;
  catchphraseNG: string;
  catchphraseCA: string;
}

export interface StreetEncounterTemplate {
  templateId: string;
  category: StreetEncounterCategory;
  allowedZones: MapZoneType[];
  allowedWeather?: WeatherTag[];
  excludedWeather?: WeatherTag[];
  allowedTimes?: TimePeriodOfDay[];
  difficulty: 1 | 2 | 3;
  npcId: string;
  shortTagNG: string;
  shortTagCA: string;
  titleNG: string;
  titleCA: string;
  greetingNG: string[];
  greetingCA: string[];
  contextNG: string;
  contextCA: string;
  requestedFeeNGN?: number;
  requestedFeeCAD?: number;
  policeReason?: 'routine_id' | 'vehicle_papers' | 'incident_inquiry';
  footballConfig?: {
    opponentTeamNG: string;
    opponentTeamCA: string;
    venueNameNG: string;
    venueNameCA: string;
    prizeNGN: number;
    prizeCAD: number;
    durationSecs: number;
  };
  choicesNG: EncounterChoice[];
  choicesCA: EncounterChoice[];
}

export const HAWKER_WARES_NG: HawkerWare[] = [
  {
    id: 'ware_gala_lacasera',
    name: 'Gala & Chilled La Casera Combo',
    emoji: '🌭',
    priceNGN: 950,
    priceCAD: 4,
    desc: 'Classic Nigerian traffic survival pack. Fresh sausage roll with ice-cold apple soda.',
    hungerBonus: 22,
    thirstBonus: 26,
    energyBonus: 12,
    happinessBonus: 8,
    healthBonus: 2,
    inventoryItemName: 'Gala & La Casera Pack',
  },
  {
    id: 'ware_zobo_bottle',
    name: 'Spiced Pineapple Zobo (75cl)',
    emoji: '🧃',
    priceNGN: 700,
    priceCAD: 3,
    desc: 'Hibiscus tea brewed with ginger, cloves, and fresh pineapple peel. Instant cooldown.',
    hungerBonus: 6,
    thirstBonus: 34,
    energyBonus: 10,
    happinessBonus: 9,
    healthBonus: 5,
    inventoryItemName: 'Cold Spiced Zobo',
  },
  {
    id: 'ware_boli_groundnut',
    name: 'Hot Roasted Plantain & Groundnut',
    emoji: '🍌',
    priceNGN: 1200,
    priceCAD: 5,
    desc: 'Charcoal-roasted plantain paired with crunchy roasted peanuts and pepper sauce.',
    hungerBonus: 30,
    thirstBonus: -4,
    energyBonus: 15,
    happinessBonus: 11,
    healthBonus: 4,
    inventoryItemName: 'Boli & Groundnut',
  },
  {
    id: 'ware_plantain_chips',
    name: 'Crispy Ripened Plantain Chips Jar',
    emoji: '🍟',
    priceNGN: 1500,
    priceCAD: 6,
    desc: 'Lightly salted golden chips sealed tight for work commutes or estate relaxation.',
    hungerBonus: 18,
    thirstBonus: -2,
    energyBonus: 9,
    happinessBonus: 10,
    healthBonus: 2,
    inventoryItemName: 'Plantain Chips Jar',
  },
  {
    id: 'ware_power_cable',
    name: 'Braided Fast-Charge USB-C Cable',
    emoji: '🔌',
    priceNGN: 3200,
    priceCAD: 12,
    desc: 'Handy roadside phone accessory tested right in front of you before you pay.',
    hungerBonus: 0,
    thirstBonus: 0,
    energyBonus: 4,
    happinessBonus: 12,
    healthBonus: 0,
    inventoryItemName: 'Braided Fast-Charge Cable',
  },
  {
    id: 'ware_authority_pass',
    name: 'Union VIP Area Emblem Pass',
    emoji: '🪪',
    priceNGN: 4500,
    priceCAD: 15,
    desc: 'A collectible fictional transport-union laminated pass respected at local area corners.',
    hungerBonus: 0,
    thirstBonus: 0,
    energyBonus: 0,
    happinessBonus: 10,
    healthBonus: 0,
    inventoryItemName: 'Union Authority Pass',
  },
];

export const HAWKER_WARES_CA: HawkerWare[] = [
  {
    id: 'ware_ca_double_timbits',
    name: 'Maple Coffee & Glazed Doughnut Box',
    emoji: '☕',
    priceNGN: 3500,
    priceCAD: 7,
    desc: 'Warm roast coffee plus six mini doughnuts from a corner street cart.',
    hungerBonus: 20,
    thirstBonus: 24,
    energyBonus: 16,
    happinessBonus: 10,
    healthBonus: 2,
    inventoryItemName: 'Maple Coffee & Doughnut Box',
  },
  {
    id: 'ware_ca_street_dog',
    name: 'Gourmet Grilled Street Sausage & Pop',
    emoji: '🌭',
    priceNGN: 4500,
    priceCAD: 9,
    desc: 'Hot grilled sausage loaded with sautéed onions, mustard, and a chilled soda.',
    hungerBonus: 32,
    thirstBonus: 18,
    energyBonus: 14,
    happinessBonus: 11,
    healthBonus: 3,
    inventoryItemName: 'Street Sausage Combo',
  },
  {
    id: 'ware_ca_hand_warmer',
    name: 'Pocket Thermal Hand Warmer Pair',
    emoji: '🧤',
    priceNGN: 4000,
    priceCAD: 8,
    desc: 'Lifesaver for brisk Lake Ontario breezes or snowy bus-shelter waits.',
    hungerBonus: 0,
    thirstBonus: 0,
    energyBonus: 14,
    happinessBonus: 12,
    healthBonus: 6,
    inventoryItemName: 'Thermal Hand Warmers',
  },
  {
    id: 'ware_ca_power_cable',
    name: 'Braided Fast-Charge USB-C Cable',
    emoji: '🔌',
    priceNGN: 5000,
    priceCAD: 14,
    desc: 'Heavy-duty cold-weather charging cable from a licensed kiosk vendor.',
    hungerBonus: 0,
    thirstBonus: 0,
    energyBonus: 4,
    happinessBonus: 10,
    healthBonus: 0,
    inventoryItemName: 'Braided Fast-Charge Cable',
  },
  {
    id: 'ware_ca_transit_pass',
    name: 'VIP Civic Street Guild Pass',
    emoji: '🪪',
    priceNGN: 6000,
    priceCAD: 16,
    desc: 'A laminated urban guild credential that opens smooth conversations at busy street corners.',
    hungerBonus: 0,
    thirstBonus: 0,
    energyBonus: 0,
    happinessBonus: 10,
    healthBonus: 0,
    inventoryItemName: 'Union Authority Pass',
  },
];

export const STREET_NPCS: StreetNpcBlueprint[] = [
  {
    npcId: 'npc_shina_chairman',
    name: 'Chairman Shina',
    roleNG: 'Motor Park Agbero Leader',
    roleCA: 'Parking Lot Turf Coordinator',
    personality: 'dramatic',
    shirtHex: 0xd97706,
    accentHex: 0xfef08a,
    catchphraseNG: '"Boss man! You enter my zone, drop something for the boys!"',
    catchphraseCA: '"Hey pal, this corner lot has a private street permit check."',
  },
  {
    npcId: 'npc_tunde_spanners',
    name: 'Mechanic Tunde',
    roleNG: 'Roadside Auto Technician',
    roleCA: 'Mobile Roadside Technician',
    personality: 'chill',
    shirtHex: 0x1d4ed8,
    accentHex: 0x93c5fd,
    catchphraseNG: '"No panic, plug and radiator dey show sign. We go run am quick."',
    catchphraseCA: '"Looks like a dead alternator belt—give me two minutes and a wrench."',
  },
  {
    npcId: 'npc_amaka_tray',
    name: 'Sister Amaka',
    roleNG: 'Express Street Hawker',
    roleCA: 'Licensed Street Cart Vendor',
    personality: 'hustler',
    shirtHex: 0xe11d48,
    accentHex: 0xfda4af,
    catchphraseNG: '"Cold Zobo, hot Gala, original chips! Patronize your sister today!"',
    catchphraseCA: '"Fresh hot coffee and street snacks right here—beat the chill!"',
  },
  {
    npcId: 'npc_inspector_bello',
    name: 'Inspector Bello',
    roleNG: 'Traffic & Patrol Officer',
    roleCA: 'Municipal Patrol Constable',
    personality: 'strict',
    shirtHex: 0x1e293b,
    accentHex: 0x38bdf8,
    catchphraseNG: '"Good day, citizen. Routine check—let us keep the road safe and orderly."',
    catchphraseCA: '"Afternoon. Standard community safety and registration verification."',
  },
  {
    npcId: 'npc_chioma_creative',
    name: 'Chioma',
    roleNG: 'Neighbour & Content Designer',
    roleCA: 'Neighbourhood Product Designer',
    personality: 'friendly',
    shirtHex: 0x059669,
    accentHex: 0x6ee7b7,
    catchphraseNG: '"Ehen! You live around this estate too? Love the vibes today!"',
    catchphraseCA: '"Hey! Pretty sure we live on the same block—got a quick second?"',
  },
  {
    npcId: 'npc_coach_ebuka',
    name: 'Coach Ebuka',
    roleNG: 'Neighborhood 5-Aside Captain',
    roleCA: 'Park Turf Pickup Captain',
    personality: 'dramatic',
    shirtHex: 0x16a34a,
    accentHex: 0xfacc15,
    catchphraseNG: '"We need one sharp leg for set! Come show us say you sabi ball!"',
    catchphraseCA: '"Need one more striker for a quick 5-on-5 scrimmage—you in?"',
  },
  {
    npcId: 'npc_kazeem_danfo',
    name: 'Conductor Kazeem',
    roleNG: 'Danfo Bus Conductor',
    roleCA: 'Express Shuttle Coordinator',
    personality: 'hustler',
    shirtHex: 0xeab308,
    accentHex: 0x111827,
    catchphraseNG: '"Oya enter with your change! Hold your ₦1,000, I no get small change oo!"',
    catchphraseCA: '"Express shuttle boarding! Tap pass or cash fare, doors closing!"',
  },
  {
    npcId: 'npc_dj_temi',
    name: 'MC Temi Vibes',
    roleNG: 'Street Pop-Up Host',
    roleCA: 'Community Block Host',
    personality: 'friendly',
    shirtHex: 0x9333ea,
    accentHex: 0xf0abfc,
    catchphraseNG: '"Make everybody gather! Free beat, dance battle and community vibes!"',
    catchphraseCA: '"Live street session kicking off right now on the plaza!"',
  },
  {
    npcId: 'npc_mama_nike',
    name: 'Mama Nike',
    roleNG: 'Local Resident & Commuter',
    roleCA: 'Neighbourhood Commuter',
    personality: 'chill',
    shirtHex: 0xbe185d,
    accentHex: 0xfde68a,
    catchphraseNG: '"Abeg my pikin, my car just cough stop for junction here. Help mama!"',
    catchphraseCA: '"Excuse me, my phone died and I lost my bearings near the avenue!"',
  },
];

export const NPC_BY_ID: Record<string, StreetNpcBlueprint> = Object.fromEntries(
  STREET_NPCS.map((n) => [n.npcId, n])
);

export const STREET_ENCOUNTER_TEMPLATES: StreetEncounterTemplate[] = [
  // =========================================================================
  // 1. AGBERO & AREA BOY ENCOUNTERS
  // =========================================================================
  {
    templateId: 'agbero_owo_ile_corner',
    category: 'agbero',
    allowedZones: ['bus_stop', 'parking_roadside'],
    excludedWeather: ['storm'],
    difficulty: 2,
    npcId: 'npc_shina_chairman',
    shortTagNG: 'Owo Ile!',
    shortTagCA: 'Corner Hustle',
    titleNG: 'Area Boys Demand "Owo Ile" at Bus Stop',
    titleCA: 'Unlicensed Parking Turf Fee Confrontation',
    greetingNG: [
      'Oga! You park near our junction without settling the union boys. Drop ₦2,500 Owo Ile make peace reign!',
      'My guy, everywhere stew for your side today! Show love to the boys—₦2,500 matching fee for the street!',
      'Chief! Nobody dey pass this motor park corner free today. Drop small ₦2,500 settle the chairman!',
    ],
    greetingCA: [
      'Hold up there—folks who park along this alley chip in $8 for "street watch". You paying or walking?',
      'Hey boss, quick $8 contribution to keep your mirrors safe on this corner. Easy deal.',
    ],
    contextNG: 'Chairman Shina and two boys block the curb exit beside the painted bus lane. You can pay, yarn smooth Pidgin, flash an Authority Pass, or sprint the alley.',
    contextCA: 'A bold street hustler leans near the side-lot exit demanding an unofficial $8 "watch fee". You can resolve it cleanly, bluff, or dash away.',
    requestedFeeNGN: 2500,
    requestedFeeCAD: 8,
    choicesNG: [
      {
        id: 'pay_fee',
        label: 'Settle Owo Ile (₦2,500)',
        subtitle: 'Pay cleanly via bank/wallet so everybody smiles and lets you pass.',
        style: 'primary',
        costNGN: 2500,
      },
      {
        id: 'sweet_talk',
        label: 'Yarn Pidgin & Sweet-Talk',
        subtitle: 'Use Charisma + Pidgin fluency to hail the chairman and walk free.',
        style: 'bargain',
      },
      {
        id: 'bluff_pass',
        label: 'Flash Authority Pass / Bluff',
        subtitle: 'Show Union Authority Pass (guaranteed) or claim big-man connection.',
        style: 'bluff',
      },
      {
        id: 'chase_run',
        label: 'Dash Away! (Stamina Chase)',
        subtitle: 'Test your stamina in a quick live street dash to evade them.',
        style: 'action',
        requiresMinEnergy: 15,
        startsMinigame: 'chase',
      },
      {
        id: 'leave',
        label: 'Step Back & Take Another Lane',
        subtitle: 'Politely turn back and avoid confrontation cleanly.',
        style: 'leave',
      },
    ],
    choicesCA: [
      {
        id: 'pay_fee',
        label: 'Pay $8 to Move On',
        subtitle: 'Settle quickly without drama.',
        style: 'primary',
        costCAD: 8,
      },
      {
        id: 'sweet_talk',
        label: 'Smooth-Talk & De-escalate',
        subtitle: 'Use Charisma to diffuse the pressure and keep your cash.',
        style: 'bargain',
      },
      {
        id: 'bluff_pass',
        label: 'Show Guild Pass / City Bylaw Bluff',
        subtitle: 'Flash Union Authority Pass or cite municipal patrol cameras.',
        style: 'bluff',
      },
      {
        id: 'chase_run',
        label: 'Sprint Past! (Stamina Chase)',
        subtitle: 'Use your stamina to outrun them down the block.',
        style: 'action',
        requiresMinEnergy: 15,
        startsMinigame: 'chase',
      },
      {
        id: 'leave',
        label: 'Walk Back Calmly',
        subtitle: 'Step away to a lit main street.',
        style: 'leave',
      },
    ],
  },
  {
    templateId: 'agbero_night_park_toll',
    category: 'agbero',
    allowedZones: ['bus_stop', 'parking_roadside'],
    allowedTimes: ['evening', 'night'],
    excludedWeather: ['storm'],
    difficulty: 3,
    npcId: 'npc_shina_chairman',
    shortTagNG: 'Night Park Toll',
    shortTagCA: 'Late Lot Toll',
    titleNG: 'Late-Night Park Boys Matching Fee',
    titleCA: 'Late-Evening Side-Lot Pressure',
    greetingNG: [
      'Night don fall o! Boys dey watch moto till morning—drop ₦4,000 make your bumper remain intact!',
      'Big boss, streetlights don come on, toll rate don double. ₦4,000 sharp-sharp for the boys!',
    ],
    greetingCA: [
      'Late shift out here! $12 watch fee if you are cutting through this side lot tonight.',
    ],
    contextNG: 'Evening shift area boys are tougher than daytime crews. High Charisma or an Authority Pass works best, or put your legs to work.',
    contextCA: 'A tough late-night lot crew tries to pressure passersby. Confidence or quick feet will get you clear.',
    requestedFeeNGN: 4000,
    requestedFeeCAD: 12,
    choicesNG: [
      {
        id: 'pay_fee',
        label: 'Pay Night Fee (₦4,000)',
        subtitle: 'Clear the gate immediately.',
        style: 'primary',
        costNGN: 4000,
      },
      {
        id: 'sweet_talk',
        label: 'Hype Chairman in Deep Pidgin',
        subtitle: 'Tougher night check—needs solid Pidgin + Charisma.',
        style: 'bargain',
      },
      {
        id: 'bluff_pass',
        label: 'Present Authority Pass / Bluff',
        subtitle: 'High respect if holding Union Authority Pass.',
        style: 'bluff',
      },
      {
        id: 'chase_run',
        label: 'Sprint Through Side Alley',
        subtitle: 'Launch stamina dodge chase.',
        style: 'action',
        requiresMinEnergy: 18,
        startsMinigame: 'chase',
      },
      {
        id: 'leave',
        label: 'Reverse & Reroute',
        subtitle: 'Leave this corner untouched.',
        style: 'leave',
      },
    ],
    choicesCA: [
      {
        id: 'pay_fee',
        label: 'Pay $12 Fee',
        subtitle: 'Finish the interaction quickly.',
        style: 'primary',
        costCAD: 12,
      },
      {
        id: 'sweet_talk',
        label: 'Firm Charisma Talk-Down',
        subtitle: 'Talk them down cleanly.',
        style: 'bargain',
      },
      {
        id: 'bluff_pass',
        label: 'Flash Guild Pass / Call Bluff',
        subtitle: 'Cite city cameras or use Union Authority Pass.',
        style: 'bluff',
      },
      {
        id: 'chase_run',
        label: 'Dash to Main Ave',
        subtitle: 'Start stamina chase.',
        style: 'action',
        requiresMinEnergy: 18,
        startsMinigame: 'chase',
      },
      {
        id: 'leave',
        label: 'Walk Away',
        subtitle: 'Take the lit street instead.',
        style: 'leave',
      },
    ],
  },

  // =========================================================================
  // 2. ROADSIDE MECHANIC ENCOUNTERS
  // =========================================================================
  {
    templateId: 'mechanic_overheating_bonnet',
    category: 'mechanic',
    allowedZones: ['parking_roadside'],
    difficulty: 2,
    npcId: 'npc_tunde_spanners',
    shortTagNG: 'Car Breakdown',
    shortTagCA: 'Roadside Repair',
    titleNG: 'Smoking Bonnet & Roadside Mechanic',
    titleCA: 'Overheated Car & Mobile Mechanic',
    greetingNG: [
      'Ah oga, smoke dey comot under bonnet for that junction! Look like top hose don burst.',
      'My guy, you get eye for motor? Somebody car just seize here and mechanic Tunde dey look for extra hands.',
    ],
    greetingCA: [
      'Hey there—this sedan popped a coolant hose by the curb. Need a hand or a quick tune-up check yourself?',
    ],
    contextNG: 'Hazards are blinking beside the road as steam curls up. You can roll up your sleeves, negotiate a helper fee, hire Mechanic Tunde for a preventative service, or carry on.',
    contextCA: 'A vehicle sits on hazards beside the shoulder. Pitch in for pay, inspect your own ride, or keep moving.',
    choicesNG: [
      {
        id: 'help_hands_on',
        label: 'Grab Spanner & Help Fix It (+Rep, +Tip)',
        subtitle: 'Spend some energy helping Tunde bleed the radiator and earn a cash reward.',
        style: 'primary',
        requiresMinEnergy: 12,
      },
      {
        id: 'negotiate_help_fee',
        label: 'Negotiate Helper Pay First',
        subtitle: 'Use Charisma to agree a higher roadside assistance fee before working.',
        style: 'bargain',
        requiresMinEnergy: 12,
      },
      {
        id: 'buy_tuneup',
        label: 'Buy Quick Road Tune-Up (₦4,500)',
        subtitle: 'Let Tunde check plugs, coolants & boost vehicle/travel reliability.',
        style: 'action',
        costNGN: 4500,
      },
      {
        id: 'leave',
        label: 'Wish Them Well & Continue',
        subtitle: 'Keep moving along your route.',
        style: 'leave',
      },
    ],
    choicesCA: [
      {
        id: 'help_hands_on',
        label: 'Lend a Hand with Coolant Fix (+$18)',
        subtitle: 'Help jump and top off the car to earn gratitude & cash.',
        style: 'primary',
        requiresMinEnergy: 12,
      },
      {
        id: 'negotiate_help_fee',
        label: 'Negotiate Assisting Fee ($15–$28)',
        subtitle: 'Agree a fair fee based on Charisma before helping.',
        style: 'bargain',
        requiresMinEnergy: 12,
      },
      {
        id: 'buy_tuneup',
        label: 'Buy Preventive Inspection ($16)',
        subtitle: 'Mechanic checks battery & tire pressure cleanly.',
        style: 'action',
        costCAD: 16,
      },
      {
        id: 'leave',
        label: 'Drive / Walk Past Safely',
        subtitle: 'Continue without stopping.',
        style: 'leave',
      },
    ],
  },

  // =========================================================================
  // 3. STREET HAWKER ENCOUNTERS
  // =========================================================================
  {
    templateId: 'hawker_market_tray',
    category: 'hawker',
    allowedZones: ['market_strip', 'bus_stop', 'residential'],
    excludedWeather: ['storm'],
    difficulty: 1,
    npcId: 'npc_amaka_tray',
    shortTagNG: 'Street Hawker',
    shortTagCA: 'Street Cart',
    titleNG: 'Sister Amaka’s Fresh Street Tray',
    titleCA: 'Curbside Street Snack & Gear Cart',
    greetingNG: [
      'Fine customer! I get cold Zobo, hot Gala, Boli & groundnut, even strong charger cable. Check am!',
      'Rain or sun, Sister Amaka dey deliver! Come inspect my tray, we fit price am well!',
    ],
    greetingCA: [
      'Hot coffee, street sausages, cold-weather warmers & cables right here! Have a look at the menu!',
    ],
    contextNG: 'A bright umbrella stall displays fresh snacks, drinks, and handy street accessories. Inspect each product, bargain with Pidgin/Charisma, or buy into inventory.',
    contextCA: 'A friendly vendor runs a tidy street cart. Inspect items, haggle politely, and stock up.',
    choicesNG: [
      {
        id: 'inspect_hawker',
        label: 'Inspect Wares & Buy / Bargain',
        subtitle: 'Browse prices, nutritional boosts & accessories.',
        style: 'primary',
        opensInspection: 'hawker',
      },
      {
        id: 'friendly_chat',
        label: 'Drop Greeting & Street Gist',
        subtitle: 'Build rapport & boost Pidgin fluency without spending.',
        style: 'bargain',
      },
      {
        id: 'leave',
        label: 'Smile & Pass',
        subtitle: 'Maybe next corner.',
        style: 'leave',
      },
    ],
    choicesCA: [
      {
        id: 'inspect_hawker',
        label: 'Browse Cart Menu & Bargain',
        subtitle: 'See item stats, discounts & buy into inventory.',
        style: 'primary',
        opensInspection: 'hawker',
      },
      {
        id: 'friendly_chat',
        label: 'Chat Briefly with Vendor',
        subtitle: 'Friendly conversation for Charisma & happiness.',
        style: 'bargain',
      },
      {
        id: 'leave',
        label: 'No Thanks, Keep Walking',
        subtitle: 'Continue down the block.',
        style: 'leave',
      },
    ],
  },

  // =========================================================================
  // 4. POLICE ENCOUNTERS (STRICT FAIRNESS!)
  // =========================================================================
  {
    templateId: 'police_routine_check',
    category: 'police',
    allowedZones: ['civic_checkpoint', 'parking_roadside'],
    difficulty: 2,
    npcId: 'npc_inspector_bello',
    shortTagNG: 'Police Check',
    shortTagCA: 'Patrol Check',
    titleNG: 'Routine Police ID & Vehicle Check',
    titleCA: 'Municipal Patrol Document Verification',
    policeReason: 'routine_id',
    greetingNG: [
      'Good day citizen. Routine verification—kindly present any valid government ID or clearance papers you carry.',
      'Hold on there. We are running a standard road and neighborhood safety check. Papers ready?',
    ],
    greetingCA: [
      'Good afternoon. Routine civic safety verification in this sector—may I inspect your permit or ID?',
    ],
    contextNG: 'Inspector Bello checks real documents from your wallet/records. If you carry valid ID (NIN, Passport, Clearance, etc.) and cooperate, you will NEVER be punished unfairly.',
    contextCA: 'Constable Bello checks real permits or ID in your profile. Compliant citizens with valid records always pass cleanly with respect.',
    choicesNG: [
      {
        id: 'inspect_docs',
        label: 'Present Official Documents',
        subtitle: 'Open your live document folder (NIN, Passport, Permits) for fair inspection.',
        style: 'primary',
        opensInspection: 'police_docs',
      },
      {
        id: 'polite_explain',
        label: 'Explain Calmly & Answer Questions',
        subtitle: 'High Charisma or clean record passes routine questioning smoothly.',
        style: 'bargain',
      },
      {
        id: 'leave',
        label: 'Step Aside Politely After Check',
        subtitle: 'Finish cooperation and continue.',
        style: 'leave',
      },
    ],
    choicesCA: [
      {
        id: 'inspect_docs',
        label: 'Show Official ID / Permit',
        subtitle: 'Select a valid document from your citizen wallet.',
        style: 'primary',
        opensInspection: 'police_docs',
      },
      {
        id: 'polite_explain',
        label: 'Answer Officer Professionally',
        subtitle: 'Cooperate politely for incident/safety verification.',
        style: 'bargain',
      },
      {
        id: 'leave',
        label: 'Excuse Yourself Politely',
        subtitle: 'Proceed once cleared.',
        style: 'leave',
      },
    ],
  },
  {
    templateId: 'police_incident_inquiry',
    category: 'police',
    allowedZones: ['civic_checkpoint', 'parking_roadside'],
    allowedTimes: ['evening', 'night', 'afternoon'],
    difficulty: 2,
    npcId: 'npc_inspector_bello',
    shortTagNG: 'Witness Check',
    shortTagCA: 'Safety Inquiry',
    titleNG: 'Police Inquiry About Nearby Incident',
    titleCA: 'Patrol Inquiry on Reported Disturbance',
    policeReason: 'incident_inquiry',
    greetingNG: [
      'Excuse me! Someone reported commotion near the express junction five minutes ago. Did you pass through there?',
    ],
    greetingCA: [
      'Hi—we received a report of a minor altercation a block over. Did you happen to see anything?',
    ],
    contextNG: 'Officers are gathering quick witness info. Sharing helpful details earns civic commendation; valid ID clears you instantly.',
    contextCA: 'Patrol is checking with passersby. Assisting honestly boosts civic standing.',
    choicesNG: [
      {
        id: 'share_helpful_info',
        label: 'Share Helpful Street Direction (+Rep, +XP)',
        subtitle: 'Help the patrol team calmly and earn civic appreciation.',
        style: 'primary',
      },
      {
        id: 'inspect_docs',
        label: 'Verify Identity with Real Document',
        subtitle: 'Show Passport, NIN Slip, or Police Clearance.',
        style: 'bargain',
        opensInspection: 'police_docs',
      },
      {
        id: 'leave',
        label: 'Politely State You Just Arrived',
        subtitle: 'No trouble—move along respectfully.',
        style: 'leave',
      },
    ],
    choicesCA: [
      {
        id: 'share_helpful_info',
        label: 'Assist with Helpful Info (+Rep, +XP)',
        subtitle: 'Give accurate directions and build civic standing.',
        style: 'primary',
      },
      {
        id: 'inspect_docs',
        label: 'Present Permit / ID',
        subtitle: 'Confirm your valid resident credentials.',
        style: 'bargain',
        opensInspection: 'police_docs',
      },
      {
        id: 'leave',
        label: 'Politely Decline & Continue',
        subtitle: 'Continue on your way cleanly.',
        style: 'leave',
      },
    ],
  },

  // =========================================================================
  // 5. RANDOM SOCIAL ENCOUNTERS
  // =========================================================================
  {
    templateId: 'social_estate_neighbor',
    category: 'social',
    allowedZones: ['residential', 'market_strip', 'entertainment_plaza', 'football_pitch'],
    difficulty: 1,
    npcId: 'npc_chioma_creative',
    shortTagNG: 'Street Gist',
    shortTagCA: 'Meet Neighbour',
    titleNG: 'Friendly Neighbour & Street Networking',
    titleCA: 'Friendly Coffee & Block Introduction',
    greetingNG: [
      'Omo, this heat no be small today o! Wait—I don see you for this area before, wetin be your side?',
      'Hey! Sorry to disturb—you sabi the fastest shortcut from here go central plaza without hold-up?',
    ],
    greetingCA: [
      'Hey! Quick question—do you know if the artisan bakery on the corner is still open today?',
      'Nice jacket! Pretty sure we live on the same street—want to grab a quick chat?',
    ],
    contextNG: 'Chioma strikes up genuine neighborhood conversation. Build a lasting street contact, share a small drink, or trade local tips.',
    contextCA: 'Chioma greets you warmly near the sidewalk. Build a persistent friend bond or trade neighbourhood tips.',
    choicesNG: [
      {
        id: 'warm_convo',
        label: 'Vibe & Exchange Contacts (+Friend Bond)',
        subtitle: 'Build friendship, Charisma & Pidgin fluency.',
        style: 'primary',
      },
      {
        id: 'treat_drink',
        label: 'Buy Small Treat Together (₦1,500)',
        subtitle: 'Big bond boost, happiness & networking tip.',
        style: 'bargain',
        costNGN: 1500,
      },
      {
        id: 'quick_directions',
        label: 'Give Quick Directions & Nod',
        subtitle: 'Polite help—quick XP and move on.',
        style: 'action',
      },
      {
        id: 'leave',
        label: 'Wave & Keep Moving',
        subtitle: 'Maybe another day.',
        style: 'leave',
      },
    ],
    choicesCA: [
      {
        id: 'warm_convo',
        label: 'Chat & Connect (+Friend Bond)',
        subtitle: 'Grow your local network & Charisma.',
        style: 'primary',
      },
      {
        id: 'treat_drink',
        label: 'Split a Coffee Chat ($6)',
        subtitle: 'Strong friendship bond + happiness.',
        style: 'bargain',
        costCAD: 6,
      },
      {
        id: 'quick_directions',
        label: 'Point Them the Right Way',
        subtitle: 'Quick kind gesture for XP.',
        style: 'action',
      },
      {
        id: 'leave',
        label: 'Smile & Head Off',
        subtitle: 'Continue along the block.',
        style: 'leave',
      },
    ],
  },

  // =========================================================================
  // 6. ROADSIDE EMERGENCIES
  // =========================================================================
  {
    templateId: 'emergency_stranded_commuter',
    category: 'emergency',
    allowedZones: ['parking_roadside', 'residential', 'bus_stop'],
    difficulty: 2,
    npcId: 'npc_mama_nike',
    shortTagNG: 'Road Emergency',
    shortTagCA: 'Curb Emergency',
    titleNG: 'Stranded Commuter & Blocked Lane',
    titleCA: 'Stranded Driver & Urgent Assist',
    greetingNG: [
      'My pikin abeg! My battery flat completely and traffic don dey pile up behind me! Help push or jump-start!',
      'Thank God you pass! My phone off and my tire lose air near junction—abeg help mama find vulcanizer!',
    ],
    greetingCA: [
      'Excuse me! My battery died in the cold and my phone is at 1%—could you help boost or call roadside help?',
    ],
    contextNG: 'A genuine roadside jam is forming. Pitching in earns strong community appreciation, cash thank-you gifts, and lasting NPC loyalty.',
    contextCA: 'A neighbour is stuck on the shoulder. Helping out rewards cash gratitude, reputation, and friendship.',
    choicesNG: [
      {
        id: 'help_push_rescue',
        label: 'Step In & Clear the Vehicle (+Rep, +Cash Gift)',
        subtitle: 'Use energy to help push/jump-start safely; earns ₦3,500–₦6,500 gratitude.',
        style: 'primary',
        requiresMinEnergy: 15,
      },
      {
        id: 'sponsor_tow_air',
        label: 'Send Emergency Vulcanizer Fee (₦2,000)',
        subtitle: 'Cover the quick roadside fix for massive Street Reputation & Bond.',
        style: 'bargain',
        costNGN: 2000,
      },
      {
        id: 'guide_traffic',
        label: 'Direct Traffic Around Safely',
        subtitle: 'Zero cost, quick civic XP & goodwill.',
        style: 'action',
      },
      {
        id: 'leave',
        label: 'Leave Scene Safely',
        subtitle: 'Others are arriving; continue your trip.',
        style: 'leave',
      },
    ],
    choicesCA: [
      {
        id: 'help_push_rescue',
        label: 'Assist & Clear Hazard (+$22 Gratitude)',
        subtitle: 'Lend physical help; earn reputation, bond & $22 cash thank-you.',
        style: 'primary',
        requiresMinEnergy: 15,
      },
      {
        id: 'sponsor_tow_air',
        label: 'Cover Mobile Air/Boost ($8)',
        subtitle: 'Big goodwill & reputation boost.',
        style: 'bargain',
        costCAD: 8,
      },
      {
        id: 'guide_traffic',
        label: 'Signal Cars Around Safely',
        subtitle: 'Quick civic help for XP.',
        style: 'action',
      },
      {
        id: 'leave',
        label: 'Move Along Carefully',
        subtitle: 'Continue on your route.',
        style: 'leave',
      },
    ],
  },

  // =========================================================================
  // 7. STREET FOOTBALL ENCOUNTERS
  // =========================================================================
  {
    templateId: 'football_five_aside',
    category: 'football',
    allowedZones: ['football_pitch'],
    excludedWeather: ['rain', 'storm', 'snow'],
    allowedTimes: ['morning', 'afternoon', 'evening'],
    difficulty: 2,
    npcId: 'npc_coach_ebuka',
    shortTagNG: '5-Aside Match!',
    shortTagCA: 'Street Soccer!',
    titleNG: 'Live Street 5-Aside Football Challenge',
    titleCA: 'Neighborhood Park Pickup Match',
    greetingNG: [
      'Oya sharp guy! Area Boys All-Stars vs your street squad—winner takes pot & bragging rights! Enter pitch?',
      'Coach Ebuka dey blow whistle now! One spot open for striker—make we settle am on turf!',
    ],
    greetingCA: [
      'Hey! Turf 5-on-5 is kicking off right now—winner takes the community cup pool. Ready to play?',
    ],
    contextNG: 'Cones, mini goalposts, and energetic teammates line the pitch. Play a live interactive match to win cash prizes and Street Rep!',
    contextCA: 'Players gather at the neighbourhood pitch. Step in for an interactive match—win to claim prizes and reputation!',
    footballConfig: {
      opponentTeamNG: 'Gidi Strikers FC',
      opponentTeamCA: 'Lakeshore United',
      venueNameNG: 'Community Street Pitch',
      venueNameCA: 'Metro Park Turf',
      prizeNGN: 12000,
      prizeCAD: 40,
      durationSecs: 38,
    },
    choicesNG: [
      {
        id: 'play_football_easy',
        label: 'Play Friendly Set (Easy · ₦7,000 Prize)',
        subtitle: 'Laid-back 5-aside pickup match on the pitch.',
        style: 'primary',
        requiresMinEnergy: 15,
        startsMinigame: 'football',
      },
      {
        id: 'play_football_std',
        label: 'Play Street Cup (Medium · ₦12,000 Prize)',
        subtitle: 'Balanced neighborhood clash with active keepers & defenders.',
        style: 'action',
        requiresMinEnergy: 18,
        startsMinigame: 'football',
      },
      {
        id: 'play_football_hard',
        label: 'High-Stakes Derby (Hard · ₦22,000 Prize)',
        subtitle: 'Fast defenders & sharp keeper—huge Rep & payout if you win!',
        style: 'bluff',
        requiresMinEnergy: 22,
        startsMinigame: 'football',
      },
      {
        id: 'cheer_sidelines',
        label: 'Watch & Cheer from Sidelines',
        subtitle: 'Zero energy spent—enjoy the match & boost happiness.',
        style: 'bargain',
      },
      {
        id: 'leave',
        label: 'Decline Politely',
        subtitle: 'Save your legs for later.',
        style: 'leave',
      },
    ],
    choicesCA: [
      {
        id: 'play_football_easy',
        label: 'Play Casual Scrimmage (Easy · $25 Prize)',
        subtitle: 'Friendly 5-on-5 pickup match.',
        style: 'primary',
        requiresMinEnergy: 15,
        startsMinigame: 'football',
      },
      {
        id: 'play_football_std',
        label: 'Play Community Cup (Medium · $40 Prize)',
        subtitle: 'Competitive turf match with active defence.',
        style: 'action',
        requiresMinEnergy: 18,
        startsMinigame: 'football',
      },
      {
        id: 'play_football_hard',
        label: 'Pro Turf Derby (Hard · $75 Prize)',
        subtitle: 'Tough defence—biggest cash prize & rep.',
        style: 'bluff',
        requiresMinEnergy: 22,
        startsMinigame: 'football',
      },
      {
        id: 'cheer_sidelines',
        label: 'Cheer from the Touchline',
        subtitle: 'Boost happiness without breaking a sweat.',
        style: 'bargain',
      },
      {
        id: 'leave',
        label: 'Pass on This Match',
        subtitle: 'Continue exploring the city.',
        style: 'leave',
      },
    ],
  },

  // =========================================================================
  // 8. TRANSPORT ENCOUNTERS
  // =========================================================================
  {
    templateId: 'transport_danfo_conductor',
    category: 'transport',
    allowedZones: ['bus_stop'],
    difficulty: 1,
    npcId: 'npc_kazeem_danfo',
    shortTagNG: 'Danfo Fare',
    shortTagCA: 'Transit Hub',
    titleNG: 'Danfo Conductor Change & Fare Haggling',
    titleCA: 'Shuttle Fare & Ride-Share Shuffle',
    greetingNG: [
      'Oya CMS, Ikeja, Lekki—enter with your exact fare oo! Conductor Kazeem no get change for big note!',
      'Rain dey threaten! Fare don shift small, ₦1,200 straight drop—abeg balance me fast!',
    ],
    greetingCA: [
      'Express shuttle holding at the bay! One seat open or split a ride-share down the avenue?',
    ],
    contextNG: 'Yellow bus passengers jostle beside the stop. Haggle fair fare, help break big notes for a tip, or take a breather during boarding.',
    contextCA: 'Commuters negotiate shuttle seats and ride-share splits at the transit bay.',
    choicesNG: [
      {
        id: 'bargain_fare',
        label: 'Haggle Fare in Crisp Pidgin (Save & +XP)',
        subtitle: 'Test Charisma + Pidgin fluency to negotiate a fair ₦600 drop.',
        style: 'bargain',
      },
      {
        id: 'help_change',
        label: 'Swap Change for Passengers (+₦800 Tip)',
        subtitle: 'Help Kazeem settle passenger change & earn a quick conductor dash.',
        style: 'primary',
      },
      {
        id: 'ride_short_hop',
        label: 'Take Quick Express Hop (₦1,200)',
        subtitle: 'Saves walking energy (+10 Energy) with a brief 5s transit stop.',
        style: 'action',
        costNGN: 1200,
      },
      {
        id: 'leave',
        label: 'Wait for Next Bus',
        subtitle: 'Step back onto the pavement.',
        style: 'leave',
      },
    ],
    choicesCA: [
      {
        id: 'bargain_fare',
        label: 'Share Ride-Split with Commuters',
        subtitle: 'Use Charisma to coordinate a fast split & build Street Rep.',
        style: 'bargain',
      },
      {
        id: 'help_change',
        label: 'Help Stranded Rider Tap Zone (+$8)',
        subtitle: 'Help a passenger with transit directions/change for a thank-you.',
        style: 'primary',
      },
      {
        id: 'ride_short_hop',
        label: 'Hop on Express Shuttle ($4)',
        subtitle: 'Rest your legs (+10 Energy) across town.',
        style: 'action',
        costCAD: 4,
      },
      {
        id: 'leave',
        label: 'Skip This Shuttle',
        subtitle: 'Keep strolling.',
        style: 'leave',
      },
    ],
  },

  // =========================================================================
  // 9. STREET EVENTS
  // =========================================================================
  {
    templateId: 'event_street_carnival',
    category: 'event',
    allowedZones: ['entertainment_plaza', 'market_strip', 'football_pitch'],
    excludedWeather: ['storm'],
    difficulty: 1,
    npcId: 'npc_dj_temi',
    shortTagNG: 'Street Jam!',
    shortTagCA: 'Block Event!',
    titleNG: 'Pop-Up Street Music & Community Jam',
    titleCA: 'Live Plaza Street Performance & Pop-Up',
    greetingNG: [
      'Everybody turn up! Live Afrobeats speaker van, dance circle, and community celebration right here!',
      'State vibes live! Step into the circle, spray small love, or watch our rising stars shine!',
    ],
    greetingCA: [
      'Live acoustic street jam & community market on the plaza! Come join the crowd or show off your vibe!',
    ],
    contextNG: 'Speakers thump beside colorful lights and a lively crowd. Participate in the vibe, tip the performers, or soak in the music.',
    contextCA: 'Performers and neighbours gather under plaza lights. Join in, tip artists, or enjoy the atmosphere.',
    choicesNG: [
      {
        id: 'join_showcase',
        label: 'Join the Dance / Mic Showcase (+Rep, +Prize Chance)',
        subtitle: 'Charisma decides if the crowd erupts and tips you back!',
        style: 'primary',
        requiresMinEnergy: 10,
      },
      {
        id: 'tip_performers',
        label: 'Spray / Tip Performers (₦2,000)',
        subtitle: 'Massive Street Rep, Happiness & MC Temi loyalty.',
        style: 'bargain',
        costNGN: 2000,
      },
      {
        id: 'observe_vibe',
        label: 'Watch & Enjoy the Vibes',
        subtitle: 'Free happiness +14 boost and community spirit.',
        style: 'action',
      },
      {
        id: 'leave',
        label: 'Slip Out of the Crowd',
        subtitle: 'Head back to quieter streets.',
        style: 'leave',
      },
    ],
    choicesCA: [
      {
        id: 'join_showcase',
        label: 'Join Open-Mic / Street Showcase',
        subtitle: 'High Charisma can win crowd tips and Street Rep!',
        style: 'primary',
        requiresMinEnergy: 10,
      },
      {
        id: 'tip_performers',
        label: 'Tip Street Artists ($7)',
        subtitle: 'Big Street Rep, Happiness & NPC bond.',
        style: 'bargain',
        costCAD: 7,
      },
      {
        id: 'observe_vibe',
        label: 'Stay & Watch Performance',
        subtitle: 'Relaxed +14 Happiness boost.',
        style: 'action',
      },
      {
        id: 'leave',
        label: 'Head Out',
        subtitle: 'Continue exploring.',
        style: 'leave',
      },
    ],
  },
];
