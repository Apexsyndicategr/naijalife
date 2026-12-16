/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Client-safe shared catalogs matching server engines so static exports
 * (GitHub Pages / Vite dist) render complete directories, courses, vehicles, and banks.
 */

export interface BankCatalogItem {
  id: 'apex_ng' | 'unity_ng' | 'crown_ng' | 'maple_ca' | 'northern_ca';
  name: string;
  shortCode: string;
  country: 'Nigeria' | 'Canada';
  currency: 'NGN' | 'CAD';
  routingPrefix: string;
  accentColor: string;
  tagline: string;
}

export const SHARED_BANK_CATALOG: BankCatalogItem[] = [
  {
    id: 'apex_ng',
    name: 'Apex Bank Nigeria',
    shortCode: 'APX',
    country: 'Nigeria',
    currency: 'NGN',
    routingPrefix: '011',
    accentColor: '#10b981',
    tagline: 'Primary National Naira Settlement & Corporate Clearing',
  },
  {
    id: 'unity_ng',
    name: 'Unity Trust Bank',
    shortCode: 'UTB',
    country: 'Nigeria',
    currency: 'NGN',
    routingPrefix: '033',
    accentColor: '#059669',
    tagline: 'Fast Consumer Transfers & Merchant Treasury Vaults',
  },
  {
    id: 'crown_ng',
    name: 'Crown National Bank',
    shortCode: 'CNB',
    country: 'Nigeria',
    currency: 'NGN',
    routingPrefix: '058',
    accentColor: '#0d9488',
    tagline: 'Private Wealth, Diaspora Remittance & Business Banking',
  },
  {
    id: 'maple_ca',
    name: 'Maple Trust Bank',
    shortCode: 'MTB',
    country: 'Canada',
    currency: 'CAD',
    routingPrefix: '804',
    accentColor: '#dc2626',
    tagline: 'Primary Canadian Dollar Chequing, Interac & TFSA Hub',
  },
  {
    id: 'northern_ca',
    name: 'Northern Capital Bank',
    shortCode: 'NCB',
    country: 'Canada',
    currency: 'CAD',
    routingPrefix: '815',
    accentColor: '#e11d48',
    tagline: 'Cross-Border North American FX & Commercial Reserves',
  },
];

export interface SchoolTypeSpec {
  id: 'private_academy' | 'polytechnic' | 'private_university' | 'medical_institute';
  name: string;
  poiType: 'school' | 'university';
  floorsCount: number;
  startupCostNGN: number;
  licenseCostNGN: number;
  startupCostCAD: number;
  licenseCostCAD: number;
  baseCapacity: number;
  description: string;
}

export const SHARED_SCHOOL_TYPES: SchoolTypeSpec[] = [
  {
    id: 'private_academy',
    name: 'Private Academy',
    poiType: 'school',
    floorsCount: 2,
    startupCostNGN: 8_000_000,
    licenseCostNGN: 1_200_000,
    startupCostCAD: 8_500,
    licenseCostCAD: 1_300,
    baseCapacity: 80,
    description: 'Accessible K-12 & foundation academy with modern classrooms and computer labs.',
  },
  {
    id: 'polytechnic',
    name: 'Technical Polytechnic',
    poiType: 'school',
    floorsCount: 3,
    startupCostNGN: 18_000_000,
    licenseCostNGN: 2_500_000,
    startupCostCAD: 19_000,
    licenseCostCAD: 2_600,
    baseCapacity: 180,
    description: 'Applied vocational, engineering, and software engineering institute.',
  },
  {
    id: 'private_university',
    name: 'Private University',
    poiType: 'university',
    floorsCount: 4,
    startupCostNGN: 45_000_000,
    licenseCostNGN: 5_500_000,
    startupCostCAD: 47_000,
    licenseCostCAD: 5_800,
    baseCapacity: 420,
    description: 'Full degree-awarding campus with grand auditoriums and research faculties.',
  },
  {
    id: 'medical_institute',
    name: 'Medical & Executive College',
    poiType: 'university',
    floorsCount: 4,
    startupCostNGN: 68_000_000,
    licenseCostNGN: 8_000_000,
    startupCostCAD: 71_000,
    licenseCostCAD: 8_400,
    baseCapacity: 320,
    description: 'Elite clinical sciences, law, and executive finance university campus.',
  },
];

export interface SchoolCourseCatalogItem {
  id: string;
  code: string;
  title: string;
  faculty: string;
  setupCostNGN: number;
  setupCostCAD: number;
  defaultTuitionNGN: number;
  defaultTuitionCAD: number;
  summary: string;
  lessons: { title: string; content: string }[];
  assignmentPrompt: string;
  examQuestions: {
    question: string;
    options: string[];
    correctIndex: number;
  }[];
}

export const SHARED_SCHOOL_COURSE_CATALOG: SchoolCourseCatalogItem[] = [
  {
    id: 'comp_sci',
    code: 'CSC 201',
    title: 'Computer Science',
    faculty: 'Computing & Systems',
    setupCostNGN: 1_500_000,
    setupCostCAD: 1_600,
    defaultTuitionNGN: 320_000,
    defaultTuitionCAD: 340,
    summary: 'Algorithms, data structures, distributed systems, and reliable software architecture.',
    lessons: [
      {
        title: '1. Time Complexity & Algorithms',
        content: 'Efficient hash maps lookup in O(1) average time, while balanced binary trees and binary search run in O(log n). Choosing the right structure determines application responsiveness under scale.',
      },
      {
        title: '2. Atomic Transactions & Concurrency',
        content: 'Prevent race conditions in financial or marketplace systems by guarding critical state transitions with explicit in-flight locks and validating state invariants before committing.',
      },
      {
        title: '3. Resilient Distributed Storage',
        content: 'Writing changes atomically via temporary files + rename prevents partial-write corruption during unexpected process restarts.',
      },
    ],
    assignmentPrompt: 'Describe why atomic debits and idempotency keys stop double-charging during network retries.',
    examQuestions: [
      {
        question: 'What is the average lookup time complexity of a hash table?',
        options: ['O(n²)', 'O(1)', 'O(n log n)', 'O(2ⁿ)'],
        correctIndex: 1,
      },
      {
        question: 'How do you prevent double-charging on duplicate API requests?',
        options: ['Disable HTTPS', 'Use idempotency request IDs and in-flight locks', 'Increase timeout', 'Store money in floats'],
        correctIndex: 1,
      },
      {
        question: 'Which approach protects persisted JSON files from half-written corruption?',
        options: ['Writing to temp file then renaming atomically', 'Deleting backups first', 'Truncating before computing', 'Disabling disk sync'],
        correctIndex: 0,
      },
    ],
  },
  {
    id: 'bus_admin',
    code: 'BUS 104',
    title: 'Business Administration',
    faculty: 'Management & Strategy',
    setupCostNGN: 1_100_000,
    setupCostCAD: 1_200,
    defaultTuitionNGN: 240_000,
    defaultTuitionCAD: 255,
    summary: 'Operations management, unit economics, market positioning, and sustainable scaling.',
    lessons: [
      {
        title: '1. Unit Economics & Gross Margin',
        content: 'Sustainable ventures track Cost of Goods Sold (COGS) against Customer Acquisition Cost (CAC) and gross profit per transaction rather than top-line revenue alone.',
      },
      {
        title: '2. Cash Flow & Working Capital',
        content: 'Even profitable enterprises fail if inventory ties up cash faster than receivables convert back into liquid operating reserves.',
      },
      {
        title: '3. Service Quality & Retention',
        content: 'Consistent quality, clear pricing, and verified receipts build repeat customer trust across competitive urban markets.',
      },
    ],
    assignmentPrompt: 'Outline how a campus or dealership balances fixed facility upgrades against student/buyer acquisition.',
    examQuestions: [
      {
        question: 'What is Gross Margin equal to?',
        options: ['Revenue minus Cost of Goods Sold', 'Total Debt plus Cash', 'Marketing Spend divided by Rent', 'Employee count times 10'],
        correctIndex: 0,
      },
      {
        question: 'Why does cash flow differ from accounting revenue?',
        options: ['They are always identical', 'Working capital timing affects actual liquid cash on hand', 'Cash flow ignores expenses', 'Revenue only applies to exports'],
        correctIndex: 1,
      },
      {
        question: 'Which metric tracks cost to earn one new paying customer?',
        options: ['CPU clock rate', 'Customer Acquisition Cost (CAC)', 'Bandwidth latency', 'Tax rebate'],
        correctIndex: 1,
      },
    ],
  },
  {
    id: 'accounting',
    code: 'ACC 302',
    title: 'Accounting & Finance',
    faculty: 'Management & Finance',
    setupCostNGN: 1_400_000,
    setupCostCAD: 1_500,
    defaultTuitionNGN: 280_000,
    defaultTuitionCAD: 295,
    summary: 'Double-entry ledgers, integer minor-unit precision, audit trails, and FX valuation.',
    lessons: [
      {
        title: '1. Double-Entry Principle',
        content: 'Every transfer debits one ledger account and credits another by an exact balancing minor-unit value, keeping system-wide supply invariant.',
      },
      {
        title: '2. Integer Arithmetic Over Floats',
        content: 'Financial software stores kobo and cents as integers (BigInt) to eliminate binary floating-point rounding drift.',
      },
      {
        title: '3. Audit Trails & Reconciliation',
        content: 'Immutable reference numbers link payer receipts, recipient credits, and cross-currency FX rates.',
      },
    ],
    assignmentPrompt: 'Explain how floating-point rounding bugs harm financial systems and how integer kobo/cents solve them.',
    examQuestions: [
      {
        question: 'Why store Naira and CAD balances in integer kobo/cents?',
        options: ['To avoid floating-point rounding inaccuracies', 'To display fewer decimals', 'To hide transaction totals', 'Because strings run faster than math'],
        correctIndex: 0,
      },
      {
        question: 'In a double-entry transfer between two accounts, total system money:',
        options: ['Doubles', 'Stays conserved minus disclosed fees', 'Disappears', 'Becomes negative'],
        correctIndex: 1,
      },
      {
        question: 'What links a sender debit receipt to a receiver credit entry?',
        options: ['Screen brightness', 'A unique transaction reference ID', 'Random port number', 'Font family'],
        correctIndex: 1,
      },
    ],
  },
  {
    id: 'engineering',
    code: 'ENG 210',
    title: 'Engineering & Infrastructure',
    faculty: 'Applied Engineering',
    setupCostNGN: 2_100_000,
    setupCostCAD: 2_200,
    defaultTuitionNGN: 390_000,
    defaultTuitionCAD: 410,
    summary: 'Structural design, power grid redundancy, mechanical systems, and safety tolerances.',
    lessons: [
      {
        title: '1. Safety Factors & Load Analysis',
        content: 'Structures and power grids are rated above expected peak stress to withstand weather spikes and continuous load cycles.',
      },
      {
        title: '2. Power Redundancy & Microgrids',
        content: 'Combining utility supply with inverter backup and clean solar arrays prevents costly operational downtime.',
      },
      {
        title: '3. Preventive Maintenance',
        content: 'Scheduled mechanical diagnostics cut catastrophic repair expenses and preserve fleet/building longevity.',
      },
    ],
    assignmentPrompt: 'Recommend a hybrid backup power plan for a busy urban university campus.',
    examQuestions: [
      {
        question: 'Why incorporate a safety factor into structural design?',
        options: ['To handle unexpected peak stresses safely', 'To make blueprints heavier', 'To remove inspections', 'To reduce stability'],
        correctIndex: 0,
      },
      {
        question: 'What cuts emergency breakdown costs most reliably?',
        options: ['Ignoring strange noises', 'Preventive scheduled maintenance', 'Removing tires', 'Skipping coolant'],
        correctIndex: 1,
      },
      {
        question: 'Combining utility grid power with solar/inverter storage achieves:',
        options: ['Energy redundancy and uptime', 'Zero wiring', 'Slower speeds', 'Higher outages'],
        correctIndex: 0,
      },
    ],
  },
  {
    id: 'info_tech',
    code: 'ITC 205',
    title: 'Information Technology',
    faculty: 'Computing & Networks',
    setupCostNGN: 1_300_000,
    setupCostCAD: 1_400,
    defaultTuitionNGN: 260_000,
    defaultTuitionCAD: 275,
    summary: 'Cloud networking, identity management, hashed credential storage, and uptime monitoring.',
    lessons: [
      {
        title: '1. Cryptographic Hashing vs Encryption',
        content: 'Passwords and PINs must be one-way hashed with unique per-record salts (such as scrypt) and verified with constant-time comparisons.',
      },
      {
        title: '2. Least-Privilege Access Control',
        content: 'Only verified account owners should mutate their facilities, banking credentials, or private documents.',
      },
      {
        title: '3. Real-Time Telemetry & Health Checks',
        content: 'Clear health endpoints and WebSocket presence streams let operators diagnose latency without guessing.',
      },
    ],
    assignmentPrompt: 'Explain why server-side scrypt hashing with salts is superior to storing plain PINs in databases.',
    examQuestions: [
      {
        question: 'How should PINs and passwords be persisted on a server?',
        options: ['Plaintext JSON', 'Salted one-way cryptographic hash (e.g., scrypt)', 'Base64 string', 'Browser URL parameter'],
        correctIndex: 1,
      },
      {
        question: 'What does timingSafeEqual protect against?',
        options: ['Side-channel timing leaks during secret checks', 'Slow hard drives', 'Missing CSS fonts', 'Screen glare'],
        correctIndex: 0,
      },
      {
        question: 'Least-privilege access means users can:',
        options: ['Edit any stranger’s profile', 'Access only resources they are authorized for', 'Bypass authentication', 'Disable rules'],
        correctIndex: 1,
      },
    ],
  },
  {
    id: 'medicine',
    code: 'MED 401',
    title: 'Medicine & Clinical Sciences',
    faculty: 'Health & Clinical Practice',
    setupCostNGN: 3_200_000,
    setupCostCAD: 3_400,
    defaultTuitionNGN: 520_000,
    defaultTuitionCAD: 550,
    summary: 'Human physiology, triage protocols, preventive public health, and clinical ethics.',
    lessons: [
      {
        title: '1. Patient Vitals & Triage',
        content: 'Clinicians assess airway, circulation, temperature, and hydration first to prioritize critical interventions rapidly.',
      },
      {
        title: '2. Preventive Community Health',
        content: 'Clean hydration, balanced nutrition, rest cycles, and early screening reduce severe hospitalizations dramatically.',
      },
      {
        title: '3. Diagnostic Accuracy',
        content: 'Evidence-based clinical documentation guarantees continuity of care across emergency and outpatient wards.',
      },
    ],
    assignmentPrompt: 'Summarize the key warning signs checked during primary outpatient triage.',
    examQuestions: [
      {
        question: 'Why is early outpatient triage essential?',
        options: ['To delay care', 'To identify and prioritize urgent clinical cases quickly', 'To remove patient records', 'To increase fever'],
        correctIndex: 1,
      },
      {
        question: 'Which habit most directly prevents heat exhaustion during city commutes?',
        options: ['Consistent hydration and timely rest', 'Skipping water all day', 'Zero sleep', 'Doubling caffeine only'],
        correctIndex: 0,
      },
      {
        question: 'Accurate medical records support:',
        options: ['Safe continuity of patient care', 'Data loss', 'Slower lab results', 'Missed follow-ups'],
        correctIndex: 0,
      },
    ],
  },
];

export interface DealershipTierSpec {
  id: 'boutique_lot' | 'flagship_gallery' | 'continental_megamall';
  name: string;
  floorsCount: number;
  startupCostNGN: number;
  licenseCostNGN: number;
  startupCostCAD: number;
  licenseCostCAD: number;
  baseSlots: number;
  description: string;
}

export const SHARED_DEALERSHIP_TIERS: DealershipTierSpec[] = [
  {
    id: 'boutique_lot',
    name: 'Boutique Motor Lot',
    floorsCount: 1,
    startupCostNGN: 9_500_000,
    licenseCostNGN: 1_500_000,
    startupCostCAD: 10_000,
    licenseCostCAD: 1_600,
    baseSlots: 8,
    description: 'Clean corner showroom lot ideal for dependable sedans and fast-moving pre-owned rides.',
  },
  {
    id: 'flagship_gallery',
    name: 'Flagship Auto Gallery',
    floorsCount: 2,
    startupCostNGN: 24_000_000,
    licenseCostNGN: 3_000_000,
    startupCostCAD: 25_000,
    licenseCostCAD: 3_200,
    baseSlots: 20,
    description: 'Glass-walled multi-bay dealership with executive lounge and SUV display turntable.',
  },
  {
    id: 'continental_megamall',
    name: 'Continental Auto Megamall',
    floorsCount: 3,
    startupCostNGN: 58_000_000,
    licenseCostNGN: 6_000_000,
    startupCostCAD: 61_000,
    licenseCostCAD: 6_400,
    baseSlots: 50,
    description: 'Premier high-volume exotic, luxury SUV, and superbike emporium across Nigeria & Canada.',
  },
];

export interface WholesaleVehicleSpec {
  catalogId: string;
  name: string;
  brand: string;
  modelYear: number;
  condition: 'New' | 'Used';
  category: 'sedan' | 'suv' | 'truck' | 'superbike' | 'sports';
  icon: string;
  wholesaleNGN: number;
  suggestedNGN: number;
  wholesaleCAD: number;
  suggestedCAD: number;
  mileageKm: number;
  speedBonus: number;
  fuelCapacity: number;
  description: string;
}

export const SHARED_WHOLESALE_CATALOG: WholesaleVehicleSpec[] = [
  {
    catalogId: 'corolla_tokunbo',
    name: 'Toyota Corolla LE (Clean Title)',
    brand: 'Toyota',
    modelYear: 2021,
    condition: 'Used',
    category: 'sedan',
    icon: '🚗',
    wholesaleNGN: 9_200_000,
    suggestedNGN: 11_500_000,
    wholesaleCAD: 12_500,
    suggestedCAD: 15_400,
    mileageKm: 42000,
    speedBonus: 22,
    fuelCapacity: 100,
    description: 'Dependable daily commuter with icy AC and verified maintenance history.',
  },
  {
    catalogId: 'camry_xse_new',
    name: 'Toyota Camry XSE',
    brand: 'Toyota',
    modelYear: 2025,
    condition: 'New',
    category: 'sedan',
    icon: '🚘',
    wholesaleNGN: 24_000_000,
    suggestedNGN: 29_500_000,
    wholesaleCAD: 28_000,
    suggestedCAD: 34_200,
    mileageKm: 0,
    speedBonus: 32,
    fuelCapacity: 100,
    description: 'Brand-new zero-mileage sport sedan with panoramic roof and leather cockpit.',
  },
  {
    catalogId: 'accord_used',
    name: 'Honda Accord Touring',
    brand: 'Honda',
    modelYear: 2022,
    condition: 'Used',
    category: 'sedan',
    icon: '🚙',
    wholesaleNGN: 14_500_000,
    suggestedNGN: 17_800_000,
    wholesaleCAD: 18_000,
    suggestedCAD: 22_000,
    mileageKm: 28500,
    speedBonus: 28,
    fuelCapacity: 100,
    description: 'Low-mileage executive sedan prized for turbo responsiveness and highway comfort.',
  },
  {
    catalogId: 'lexus_rx350',
    name: 'Lexus RX 350 Luxury',
    brand: 'Lexus',
    modelYear: 2024,
    condition: 'New',
    category: 'suv',
    icon: '🚙',
    wholesaleNGN: 42_000_000,
    suggestedNGN: 51_000_000,
    wholesaleCAD: 46_000,
    suggestedCAD: 55_500,
    mileageKm: 0,
    speedBonus: 36,
    fuelCapacity: 120,
    description: 'Plush luxury midsize SUV built for smooth Victoria Island & downtown cruises.',
  },
  {
    catalogId: 'hilux_adventure',
    name: 'Toyota Hilux Adventure 4x4',
    brand: 'Toyota',
    modelYear: 2025,
    condition: 'New',
    category: 'truck',
    icon: '🛻',
    wholesaleNGN: 38_500_000,
    suggestedNGN: 46_000_000,
    wholesaleCAD: 41_000,
    suggestedCAD: 49_500,
    mileageKm: 0,
    speedBonus: 30,
    fuelCapacity: 140,
    description: 'Heavy-duty all-terrain double-cab pickup conquering city floodways and expressways.',
  },
  {
    catalogId: 'c300_amg',
    name: 'Mercedes-Benz C300 AMG Line',
    brand: 'Mercedes-Benz',
    modelYear: 2023,
    condition: 'Used',
    category: 'sedan',
    icon: '🏎️',
    wholesaleNGN: 34_000_000,
    suggestedNGN: 41_500_000,
    wholesaleCAD: 35_000,
    suggestedCAD: 43_000,
    mileageKm: 14200,
    speedBonus: 42,
    fuelCapacity: 100,
    description: 'Lightly driven executive coupe-styled sedan with Burmester audio & digital cluster.',
  },
  {
    catalogId: 'range_velar',
    name: 'Range Rover Velar Dynamic',
    brand: 'Land Rover',
    modelYear: 2025,
    condition: 'New',
    category: 'suv',
    icon: '🚙',
    wholesaleNGN: 74_000_000,
    suggestedNGN: 88_000_000,
    wholesaleCAD: 76_000,
    suggestedCAD: 90_000,
    mileageKm: 0,
    speedBonus: 45,
    fuelCapacity: 130,
    description: 'Commanding flagship British luxury SUV with flush door handles and air suspension.',
  },
  {
    catalogId: 'suzuki_gsxr',
    name: 'Suzuki GSX-R1000R Superbike',
    brand: 'Suzuki',
    modelYear: 2025,
    condition: 'New',
    category: 'superbike',
    icon: '🏍️',
    wholesaleNGN: 16_000_000,
    suggestedNGN: 20_500_000,
    wholesaleCAD: 17_500,
    suggestedCAD: 22_200,
    mileageKm: 0,
    speedBonus: 55,
    fuelCapacity: 70,
    description: 'Track-bred inline-four superbike engineered to slice past peak city congestion.',
  },
  {
    catalogId: 'gwagon_g63',
    name: 'Mercedes-AMG G63 V8',
    brand: 'Mercedes-Benz',
    modelYear: 2025,
    condition: 'New',
    category: 'suv',
    icon: '🚙',
    wholesaleNGN: 185_000_000,
    suggestedNGN: 220_000_000,
    wholesaleCAD: 192_000,
    suggestedCAD: 228_000,
    mileageKm: 0,
    speedBonus: 52,
    fuelCapacity: 150,
    description: 'Iconic hand-built twin-turbo V8 flagship — ultimate prestige across Lagos & Toronto.',
  },
];
