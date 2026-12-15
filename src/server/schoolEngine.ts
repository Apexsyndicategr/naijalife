import fs from 'fs';
import path from 'path';
import {
  EconomyEngine,
  majorToMinor,
  minorToMajorNumber,
} from './economyEngine';

const SCHOOL_DATA_DIR = path.resolve(process.cwd(), 'server_data');
const SCHOOL_DATA_FILE = path.join(SCHOOL_DATA_DIR, 'schools_state.json');

export const SCHOOL_CONSTRUCTION_DURATION_MS = 5 * 60 * 1000; // 5 real minutes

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

export const SCHOOL_TYPES: SchoolTypeSpec[] = [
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

export const SCHOOL_COURSE_CATALOG: SchoolCourseCatalogItem[] = [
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

export interface OfferedCourseRecord {
  courseId: string;
  code: string;
  title: string;
  faculty: string;
  tuitionNGN: number;
  tuitionCAD: number;
  addedAt: string;
}

export interface SchoolEnrollmentRecord {
  enrollmentId: string;
  schoolId: string;
  courseId: string;
  courseTitle: string;
  studentUid: string;
  studentUsername: string;
  tuitionPaidMajor: number;
  currency: 'NGN' | 'CAD';
  lessonsCompleted: number[];
  assignmentSubmitted: boolean;
  assignmentSummary?: string;
  examScore?: number;
  grade?: string;
  status: 'ENROLLED' | 'GRADUATED';
  enrolledAt: string;
  graduatedAt?: string;
  certificateSerial?: string;
}

export interface SchoolLedgerEntry {
  id: string;
  type: 'STARTUP' | 'LICENSE' | 'COURSE_SETUP' | 'UPGRADE' | 'TUITION_REVENUE';
  description: string;
  amountMajor: number;
  currency: 'NGN' | 'CAD';
  direction: 'credit' | 'debit';
  createdAt: string;
}

export interface PlayerSchool {
  id: string;
  ownerUid: string;
  ownerUsername: string;
  name: string;
  motto: string;
  brandColor: string;
  schoolTypeId: SchoolTypeSpec['id'];
  schoolTypeName: string;
  poiType: 'school' | 'university';
  floorsCount: number;
  stateId: string;
  x: number;
  y: number;
  currency: 'NGN' | 'CAD';
  status: 'UNDER_CONSTRUCTION' | 'COMPLETED';
  startedAt: number;
  completesAt: number;
  facilityLevel: number;
  maxStudents: number;
  admissionRules: {
    openEnrollment: boolean;
    minCodingLevel: number;
    admissionNote: string;
  };
  courses: OfferedCourseRecord[];
  enrollments: SchoolEnrollmentRecord[];
  ledger: SchoolLedgerEntry[];
  totalRevenueNGN: number;
  totalRevenueCAD: number;
  totalExpensesNGN: number;
  totalExpensesCAD: number;
}

interface SchoolStoreShape {
  schools: PlayerSchool[];
  processedRequests: Record<string, any>;
}

export class SchoolEngine {
  private store: SchoolStoreShape;

  constructor() {
    this.store = this.loadFromDisk();
    this.reconcileConstruction(Date.now());
  }

  private loadFromDisk(): SchoolStoreShape {
    try {
      if (!fs.existsSync(SCHOOL_DATA_DIR)) {
        fs.mkdirSync(SCHOOL_DATA_DIR, { recursive: true });
      }
      if (fs.existsSync(SCHOOL_DATA_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(SCHOOL_DATA_FILE, 'utf8'));
        return {
          schools: Array.isArray(parsed?.schools) ? parsed.schools : [],
          processedRequests: parsed?.processedRequests && typeof parsed.processedRequests === 'object' ? parsed.processedRequests : {},
        };
      }
    } catch (err) {
      console.error('Failed loading schools store:', err);
    }
    return { schools: [], processedRequests: {} };
  }

  private saveToDisk(): void {
    try {
      if (!fs.existsSync(SCHOOL_DATA_DIR)) {
        fs.mkdirSync(SCHOOL_DATA_DIR, { recursive: true });
      }
      const reqKeys = Object.keys(this.store.processedRequests);
      if (reqKeys.length > 1500) {
        reqKeys.slice(0, reqKeys.length - 1000).forEach((k) => delete this.store.processedRequests[k]);
      }
      const tmp = `${SCHOOL_DATA_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.store, null, 2), 'utf8');
      fs.renameSync(tmp, SCHOOL_DATA_FILE);
    } catch (err) {
      console.error('Failed saving schools store:', err);
    }
  }

  public reconcileConstruction(now = Date.now()): PlayerSchool[] {
    const newlyCompleted: PlayerSchool[] = [];
    let dirty = false;
    for (const sch of this.store.schools) {
      if (sch.status === 'UNDER_CONSTRUCTION' && now >= sch.completesAt) {
        sch.status = 'COMPLETED';
        newlyCompleted.push(sch);
        dirty = true;
      }
    }
    if (dirty) this.saveToDisk();
    return newlyCompleted;
  }

  public getPublicState(uid?: string) {
    this.reconcileConstruction(Date.now());
    const now = Date.now();
    return {
      now,
      schoolTypes: SCHOOL_TYPES,
      courseCatalog: SCHOOL_COURSE_CATALOG,
      schools: this.store.schools,
      mySchools: uid ? this.store.schools.filter((s) => s.ownerUid === uid) : [],
      myEnrollments: uid
        ? this.store.schools.flatMap((s) =>
            s.enrollments
              .filter((e) => e.studentUid === uid)
              .map((e) => ({ ...e, schoolName: s.name, schoolStateId: s.stateId }))
          )
        : [],
    };
  }

  public establishSchool(params: {
    uid: string;
    username: string;
    name: string;
    schoolTypeId: SchoolTypeSpec['id'];
    motto?: string;
    brandColor?: string;
    stateId: string;
    x?: number;
    y?: number;
    currency: 'NGN' | 'CAD';
    economy: EconomyEngine;
    requestId?: string;
    constructionDurationMs?: number;
  }): { ok: boolean; error?: string; school?: PlayerSchool; account?: any; licenseDocument?: any; duplicate?: boolean } {
    const cleanName = String(params.name || '').trim();
    if (cleanName.length < 3 || cleanName.length > 64) {
      return { ok: false, error: 'School name must be between 3 and 64 characters.' };
    }
    const typeSpec = SCHOOL_TYPES.find((t) => t.id === params.schoolTypeId);
    if (!typeSpec) {
      return { ok: false, error: 'Selected school category does not exist.' };
    }

    if (params.requestId && this.store.processedRequests[params.requestId]) {
      return {
        ok: true,
        duplicate: true,
        school: this.store.processedRequests[params.requestId].school,
        account: params.economy.getAccount(params.uid),
      };
    }

    const currency = params.currency === 'CAD' ? 'CAD' : 'NGN';
    const startupMajor = currency === 'CAD' ? typeSpec.startupCostCAD : typeSpec.startupCostNGN;
    const licenseMajor = currency === 'CAD' ? typeSpec.licenseCostCAD : typeSpec.licenseCostNGN;
    const totalMajor = startupMajor + licenseMajor;

    const txRef = params.requestId || `SCH_EST_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const debitRes = params.economy.debit({
      uid: params.uid,
      currency,
      amountMinor: majorToMinor(totalMajor),
      title: `Established ${cleanName} (${typeSpec.name}) + Ministry Charter`,
      category: 'business',
      counterparty: 'Ministry of Education',
      requestId: txRef,
    });
    if (!debitRes.ok) {
      return { ok: false, error: debitRes.error || 'Insufficient funds to establish school.' };
    }

    const now = Date.now();
    const duration = Number.isFinite(params.constructionDurationMs)
      ? Math.max(0, Number(params.constructionDurationMs))
      : SCHOOL_CONSTRUCTION_DURATION_MS;
    const id = `usr_school_${now}_${Math.random().toString(36).slice(2, 7)}`;
    const coordX = Math.max(14, Math.min(86, Number(params.x ?? (30 + (this.store.schools.length * 13) % 48))));
    const coordY = Math.max(14, Math.min(86, Number(params.y ?? (28 + (this.store.schools.length * 17) % 48))));

    // Starter course included with charter
    const starterCatalog = SCHOOL_COURSE_CATALOG[0];
    const school: PlayerSchool = {
      id,
      ownerUid: params.uid,
      ownerUsername: params.username || 'citizen',
      name: cleanName,
      motto: String(params.motto || 'Excellence Through Discipline & Knowledge').trim().slice(0, 90),
      brandColor: String(params.brandColor || '#059669'),
      schoolTypeId: typeSpec.id,
      schoolTypeName: typeSpec.name,
      poiType: typeSpec.poiType,
      floorsCount: typeSpec.floorsCount,
      stateId: String(params.stateId || 'lagos').toLowerCase(),
      x: coordX,
      y: coordY,
      currency,
      status: duration === 0 ? 'COMPLETED' : 'UNDER_CONSTRUCTION',
      startedAt: now,
      completesAt: now + duration,
      facilityLevel: 1,
      maxStudents: typeSpec.baseCapacity,
      admissionRules: {
        openEnrollment: true,
        minCodingLevel: 1,
        admissionNote: 'Open to all verified citizens meeting academic standards.',
      },
      courses: [
        {
          courseId: starterCatalog.id,
          code: starterCatalog.code,
          title: starterCatalog.title,
          faculty: starterCatalog.faculty,
          tuitionNGN: starterCatalog.defaultTuitionNGN,
          tuitionCAD: starterCatalog.defaultTuitionCAD,
          addedAt: new Date(now).toISOString(),
        },
      ],
      enrollments: [],
      ledger: [
        {
          id: `led_st_${now}`,
          type: 'STARTUP',
          description: `Land allocation & 3D campus construction (${typeSpec.name})`,
          amountMajor: startupMajor,
          currency,
          direction: 'debit',
          createdAt: new Date(now).toISOString(),
        },
        {
          id: `led_lic_${now}`,
          type: 'LICENSE',
          description: `Education Charter License (${cleanName})`,
          amountMajor: licenseMajor,
          currency,
          direction: 'debit',
          createdAt: new Date(now).toISOString(),
        },
      ],
      totalRevenueNGN: 0,
      totalRevenueCAD: 0,
      totalExpensesNGN: currency === 'NGN' ? totalMajor : 0,
      totalExpensesCAD: currency === 'CAD' ? totalMajor : 0,
    };

    this.store.schools.unshift(school);
    const licenseDocument = {
      id: `doc_school_charter_${id}`,
      title: `Education Charter License — ${cleanName}`,
      type: 'certificate' as const,
      issuedBy: 'Naija Life Ministry of Education',
      issueDate: new Date(now).toLocaleDateString('en-NG', { year: 'numeric', month: 'short', day: 'numeric' }),
      serialNo: `EDU-${now.toString().slice(-6)}-${Math.floor(100 + Math.random() * 899)}`,
      verified: true,
      details: `${typeSpec.name} accredited in ${school.stateId.toUpperCase()} owned by @${school.ownerUsername}.`,
    };

    if (params.requestId) {
      this.store.processedRequests[params.requestId] = { school };
    }
    this.saveToDisk();

    return { ok: true, school, account: debitRes.account, licenseDocument };
  }

  public customizeSchool(params: {
    uid: string;
    schoolId: string;
    name?: string;
    motto?: string;
    brandColor?: string;
  }): { ok: boolean; error?: string; school?: PlayerSchool } {
    const sch = this.store.schools.find((s) => s.id === params.schoolId);
    if (!sch) return { ok: false, error: 'School not found.' };
    if (sch.ownerUid !== params.uid) return { ok: false, error: 'Only the school owner can update branding.' };
    if (params.name && params.name.trim().length >= 3) sch.name = params.name.trim().slice(0, 64);
    if (typeof params.motto === 'string') sch.motto = params.motto.trim().slice(0, 90);
    if (params.brandColor) sch.brandColor = params.brandColor;
    this.saveToDisk();
    return { ok: true, school: sch };
  }

  public addCourse(params: {
    uid: string;
    schoolId: string;
    courseId: string;
    tuitionNGN?: number;
    tuitionCAD?: number;
    currency: 'NGN' | 'CAD';
    economy: EconomyEngine;
    requestId?: string;
  }): { ok: boolean; error?: string; school?: PlayerSchool; account?: any } {
    const sch = this.store.schools.find((s) => s.id === params.schoolId);
    if (!sch) return { ok: false, error: 'School not found.' };
    if (sch.ownerUid !== params.uid) return { ok: false, error: 'Only the school owner can add programs.' };
    if (sch.courses.some((c) => c.courseId === params.courseId)) {
      return { ok: false, error: 'This program is already offered at your school.' };
    }
    const spec = SCHOOL_COURSE_CATALOG.find((c) => c.id === params.courseId);
    if (!spec) return { ok: false, error: 'Selected academic course not found.' };

    const currency = params.currency === 'CAD' ? 'CAD' : 'NGN';
    const setupFee = currency === 'CAD' ? spec.setupCostCAD : spec.setupCostNGN;
    const txRef = params.requestId || `SCH_CRS_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const debitRes = params.economy.debit({
      uid: params.uid,
      currency,
      amountMinor: majorToMinor(setupFee),
      title: `Curriculum Accreditation: ${spec.title} at ${sch.name}`,
      category: 'business',
      counterparty: 'Curriculum Board',
      requestId: txRef,
    });
    if (!debitRes.ok) {
      return { ok: false, error: debitRes.error || 'Insufficient funds to accredit this department.' };
    }

    const tuitionNGN = Math.max(10_000, Number(params.tuitionNGN ?? spec.defaultTuitionNGN));
    const tuitionCAD = Math.max(25, Number(params.tuitionCAD ?? spec.defaultTuitionCAD));

    sch.courses.push({
      courseId: spec.id,
      code: spec.code,
      title: spec.title,
      faculty: spec.faculty,
      tuitionNGN,
      tuitionCAD,
      addedAt: new Date().toISOString(),
    });
    sch.ledger.unshift({
      id: `led_crs_${Date.now()}`,
      type: 'COURSE_SETUP',
      description: `Accredited department: ${spec.title} (${spec.code})`,
      amountMajor: setupFee,
      currency,
      direction: 'debit',
      createdAt: new Date().toISOString(),
    });
    if (currency === 'NGN') sch.totalExpensesNGN += setupFee;
    else sch.totalExpensesCAD += setupFee;

    this.saveToDisk();
    return { ok: true, school: sch, account: debitRes.account };
  }

  public updateCourseTuition(params: {
    uid: string;
    schoolId: string;
    courseId: string;
    tuitionNGN?: number;
    tuitionCAD?: number;
  }): { ok: boolean; error?: string; school?: PlayerSchool } {
    const sch = this.store.schools.find((s) => s.id === params.schoolId);
    if (!sch) return { ok: false, error: 'School not found.' };
    if (sch.ownerUid !== params.uid) return { ok: false, error: 'Only the owner can set tuition fees.' };
    const course = sch.courses.find((c) => c.courseId === params.courseId);
    if (!course) return { ok: false, error: 'Program not found in this school.' };
    if (Number.isFinite(params.tuitionNGN) && Number(params.tuitionNGN) >= 1_000) {
      course.tuitionNGN = Math.round(Number(params.tuitionNGN));
    }
    if (Number.isFinite(params.tuitionCAD) && Number(params.tuitionCAD) >= 10) {
      course.tuitionCAD = Math.round(Number(params.tuitionCAD));
    }
    this.saveToDisk();
    return { ok: true, school: sch };
  }

  public upgradeFacilities(params: {
    uid: string;
    schoolId: string;
    currency: 'NGN' | 'CAD';
    economy: EconomyEngine;
    requestId?: string;
  }): { ok: boolean; error?: string; school?: PlayerSchool; account?: any } {
    const sch = this.store.schools.find((s) => s.id === params.schoolId);
    if (!sch) return { ok: false, error: 'School not found.' };
    if (sch.ownerUid !== params.uid) return { ok: false, error: 'Only the owner can upgrade campus facilities.' };
    if (sch.facilityLevel >= 5) return { ok: false, error: 'Campus facilities are already at maximum Tier 5.' };

    const currency = params.currency === 'CAD' ? 'CAD' : 'NGN';
    const costMajor = currency === 'CAD' ? sch.facilityLevel * 2_500 : sch.facilityLevel * 2_400_000;
    const debitRes = params.economy.debit({
      uid: params.uid,
      currency,
      amountMinor: majorToMinor(costMajor),
      title: `Facility Expansion Lv.${sch.facilityLevel + 1} (${sch.name})`,
      category: 'business',
      counterparty: 'Campus Engineering Contractors',
      requestId: params.requestId || `SCH_UPG_${Date.now()}`,
    });
    if (!debitRes.ok) return { ok: false, error: debitRes.error };

    sch.facilityLevel += 1;
    sch.maxStudents += 75;
    sch.floorsCount = Math.min(5, sch.floorsCount + 1);
    sch.ledger.unshift({
      id: `led_upg_${Date.now()}`,
      type: 'UPGRADE',
      description: `Campus upgraded to Facility Tier ${sch.facilityLevel} (+75 capacity)`,
      amountMajor: costMajor,
      currency,
      direction: 'debit',
      createdAt: new Date().toISOString(),
    });
    if (currency === 'NGN') sch.totalExpensesNGN += costMajor;
    else sch.totalExpensesCAD += costMajor;

    this.saveToDisk();
    return { ok: true, school: sch, account: debitRes.account };
  }

  public updateAdmissionRules(params: {
    uid: string;
    schoolId: string;
    openEnrollment: boolean;
    minCodingLevel: number;
    admissionNote: string;
  }): { ok: boolean; error?: string; school?: PlayerSchool } {
    const sch = this.store.schools.find((s) => s.id === params.schoolId);
    if (!sch) return { ok: false, error: 'School not found.' };
    if (sch.ownerUid !== params.uid) return { ok: false, error: 'Only the owner can update admission criteria.' };
    sch.admissionRules = {
      openEnrollment: Boolean(params.openEnrollment),
      minCodingLevel: Math.max(1, Math.min(10, Number(params.minCodingLevel) || 1)),
      admissionNote: String(params.admissionNote || '').trim().slice(0, 120),
    };
    this.saveToDisk();
    return { ok: true, school: sch };
  }

  public enrollStudent(params: {
    uid: string;
    username: string;
    codingLevel?: number;
    schoolId: string;
    courseId: string;
    currency: 'NGN' | 'CAD';
    economy: EconomyEngine;
    requestId?: string;
  }): { ok: boolean; error?: string; school?: PlayerSchool; enrollment?: SchoolEnrollmentRecord; account?: any } {
    this.reconcileConstruction(Date.now());
    const sch = this.store.schools.find((s) => s.id === params.schoolId);
    if (!sch) return { ok: false, error: 'School not found.' };
    if (sch.status !== 'COMPLETED') {
      return { ok: false, error: 'This campus is still under construction and not yet open for student enrollment.' };
    }
    if (sch.ownerUid === params.uid) {
      return { ok: false, error: 'You own this institution. Use another citizen account to test student tuition enrollment.' };
    }
    if (!sch.admissionRules.openEnrollment) {
      return { ok: false, error: 'Admissions are currently closed by the school owner.' };
    }
    if ((params.codingLevel || 1) < sch.admissionRules.minCodingLevel) {
      return { ok: false, error: `Requires minimum academic/tech level ${sch.admissionRules.minCodingLevel}.` };
    }
    if (sch.enrollments.length >= sch.maxStudents) {
      return { ok: false, error: 'Campus student capacity reached. Waiting for facility expansion.' };
    }
    const existing = sch.enrollments.find((e) => e.studentUid === params.uid && e.courseId === params.courseId);
    if (existing) {
      return { ok: false, error: `You are already enrolled in ${existing.courseTitle} at this school.` };
    }
    const course = sch.courses.find((c) => c.courseId === params.courseId);
    if (!course) return { ok: false, error: 'Requested course is not offered here.' };

    const currency = params.currency === 'CAD' ? 'CAD' : 'NGN';
    const tuitionMajor = currency === 'CAD' ? course.tuitionCAD : course.tuitionNGN;
    const tuitionMinor = majorToMinor(tuitionMajor);

    // Ensure owner economy account exists so owner always gets credited
    params.economy.ensureAccount({
      uid: sch.ownerUid,
      username: sch.ownerUsername,
    });

    const txRef = params.requestId || `SCH_ENR_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const debitRes = params.economy.debit({
      uid: params.uid,
      currency,
      amountMinor: tuitionMinor,
      title: `Tuition: ${course.title} at ${sch.name}`,
      category: 'education',
      counterparty: sch.name,
      requestId: `${txRef}_deb`,
    });
    if (!debitRes.ok) {
      return { ok: false, error: debitRes.error || 'Insufficient funds to pay school tuition.' };
    }

    const creditRes = params.economy.credit({
      uid: sch.ownerUid,
      currency,
      amountMinor: tuitionMinor,
      title: `Tuition Payment from @${params.username} (${course.title})`,
      category: 'business',
      counterparty: `@${params.username}`,
      requestId: `${txRef}_cred`,
    });
    if (!creditRes.ok) {
      // Atomic rollback of student debit if owner credit failed
      params.economy.credit({
        uid: params.uid,
        currency,
        amountMinor: tuitionMinor,
        title: `Refund: Failed tuition settlement for ${sch.name}`,
        category: 'refund',
        requestId: `${txRef}_rb`,
      });
      return { ok: false, error: 'Unable to credit school owner account. Tuition refunded.' };
    }

    const enrollment: SchoolEnrollmentRecord = {
      enrollmentId: `enr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      schoolId: sch.id,
      courseId: course.courseId,
      courseTitle: course.title,
      studentUid: params.uid,
      studentUsername: params.username,
      tuitionPaidMajor: tuitionMajor,
      currency,
      lessonsCompleted: [],
      assignmentSubmitted: false,
      status: 'ENROLLED',
      enrolledAt: new Date().toISOString(),
    };

    sch.enrollments.unshift(enrollment);
    sch.ledger.unshift({
      id: `led_tuit_${Date.now()}`,
      type: 'TUITION_REVENUE',
      description: `Student @${params.username} enrolled in ${course.title}`,
      amountMajor: tuitionMajor,
      currency,
      direction: 'credit',
      createdAt: new Date().toISOString(),
    });
    if (currency === 'NGN') sch.totalRevenueNGN += tuitionMajor;
    else sch.totalRevenueCAD += tuitionMajor;

    this.saveToDisk();
    return {
      ok: true,
      school: sch,
      enrollment,
      account: params.economy.getAccount(params.uid),
    };
  }

  public advanceLesson(params: {
    uid: string;
    schoolId: string;
    courseId: string;
    lessonIndex: number;
  }): { ok: boolean; error?: string; enrollment?: SchoolEnrollmentRecord } {
    const sch = this.store.schools.find((s) => s.id === params.schoolId);
    if (!sch) return { ok: false, error: 'School not found.' };
    const enr = sch.enrollments.find((e) => e.studentUid === params.uid && e.courseId === params.courseId);
    if (!enr) return { ok: false, error: 'Enrollment not found.' };
    if (!enr.lessonsCompleted.includes(params.lessonIndex)) {
      enr.lessonsCompleted.push(params.lessonIndex);
      this.saveToDisk();
    }
    return { ok: true, enrollment: enr };
  }

  public submitCourseworkAndExam(params: {
    uid: string;
    schoolId: string;
    courseId: string;
    assignmentSummary: string;
    answers: number[];
  }): {
    ok: boolean;
    error?: string;
    passed?: boolean;
    score?: number;
    grade?: string;
    enrollment?: SchoolEnrollmentRecord;
    certificateDocument?: any;
  } {
    const sch = this.store.schools.find((s) => s.id === params.schoolId);
    if (!sch) return { ok: false, error: 'School not found.' };
    const enr = sch.enrollments.find((e) => e.studentUid === params.uid && e.courseId === params.courseId);
    if (!enr) return { ok: false, error: 'You are not enrolled in this program.' };
    const spec = SCHOOL_COURSE_CATALOG.find((c) => c.id === params.courseId);
    if (!spec) return { ok: false, error: 'Course curriculum not found.' };

    const cleanAssignment = String(params.assignmentSummary || '').trim();
    if (cleanAssignment.length < 10) {
      return { ok: false, error: 'Please write at least a brief coursework summary (10+ characters) before submitting.' };
    }

    const ans = Array.isArray(params.answers) ? params.answers : [];
    let correct = 0;
    spec.examQuestions.forEach((q, idx) => {
      if (Number(ans[idx]) === q.correctIndex) correct += 1;
    });
    const score = Math.round((correct / spec.examQuestions.length) * 100);
    const passed = score >= 60;
    const grade = score === 100 ? 'A+' : score >= 75 ? 'A' : score >= 60 ? 'B' : 'RETAKE';

    enr.assignmentSubmitted = true;
    enr.assignmentSummary = cleanAssignment.slice(0, 300);
    enr.examScore = score;
    enr.grade = grade;

    let certificateDocument: any = null;
    if (passed) {
      enr.status = 'GRADUATED';
      enr.graduatedAt = new Date().toISOString();
      const serial = `CERT-${sch.id.slice(-4).toUpperCase()}-${spec.code.replace(/\s+/g, '')}-${Date.now().toString().slice(-5)}`;
      enr.certificateSerial = serial;
      certificateDocument = {
        id: `doc_grad_${sch.id}_${spec.id}`,
        title: `Certificate in ${spec.title} (${grade})`,
        type: 'certificate' as const,
        issuedBy: `${sch.name} (${sch.schoolTypeName})`,
        issueDate: new Date().toLocaleDateString('en-NG', { year: 'numeric', month: 'short', day: 'numeric' }),
        serialNo: serial,
        verified: true,
        details: `Completed coursework & final assessment with ${score}% (${grade}) at ${sch.name}.`,
      };
    }

    this.saveToDisk();
    return { ok: true, passed, score, grade, enrollment: enr, certificateDocument };
  }
}

export const schoolEngine = new SchoolEngine();
