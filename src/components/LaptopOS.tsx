/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Laptop,
  FolderOpen,
  Globe,
  Code2,
  Settings,
  ShieldCheck,
  X,
  Play,
  CheckCircle2,
  Lock,
  Terminal,
  FileText,
  Sparkles,
  Power,
  Briefcase,
  Building2,
  Gamepad2,
  Mail,
  Send,
  Plus,
  Trash2,
  AlertTriangle,
  Download,
  Volume2,
  GraduationCap,
  Car,
} from 'lucide-react';
import { UserProfile } from '../types/game';
import { formatNaira, formatCAD } from '../utils/formatNaira';
import { createRequestId, getAuthBearerHeaders } from '../services/economyService';
import { LAPTOP_CATALOG } from '../data/laptopCatalog';
import {
  safeFetchApiJson,
  staticCompleteCoding,
  staticCompleteFreelance,
  staticGetDealershipsState,
  staticGetSchoolsState,
  staticRunUndergroundOp,
} from '../utils/staticApiFallback';
import {
  fetchWorldDealershipsFromFirestore,
  fetchWorldSchoolsFromFirestore,
  isRealCitizenEntity,
  mergeRealWorldEntities,
} from '../services/worldEntitiesService';

export interface LaptopOSProps {
  isOpen: boolean;
  onClose: () => void;
  userProfile: UserProfile;
  currentStateId?: string;
  onUpdateProfile?: (updatedProfile: UserProfile) => void;
  onUpdateStats?: (effects: { energy?: number; hunger?: number; thirst?: number; health?: number; happiness?: number }) => void;
  onShowToast?: (msg: string) => void;
  triggerSound?: (type: 'coin' | 'stamp' | 'alert' | 'success') => void;
}

interface CodingChallenge {
  id: string;
  title: string;
  levelRequired: number;
  xpReward: number;
  prompt: string;
  starterCode: string;
  testFn: (fn: (...args: any[]) => any) => boolean;
}

const CODING_CHALLENGES: CodingChallenge[] = [
  {
    id: 'ch_hello_function',
    title: 'Lesson 1: Safe Currency Formatter',
    levelRequired: 1,
    xpReward: 120,
    prompt: 'Write `function formatKoboToNaira(kobo)` that returns `Math.floor(kobo / 100)`.',
    starterCode: 'function formatKoboToNaira(kobo) {\n  return Math.floor(kobo / 100);\n}',
    testFn: (fn) => fn(25050) === 250 && fn(100) === 1 && fn(0) === 0,
  },
  {
    id: 'ch_fx_spread',
    title: 'Lesson 2: FX Margin Calculator',
    levelRequired: 2,
    xpReward: 180,
    prompt: 'Write `function calcNet(amount, feePct)` returning `amount - amount * (feePct / 100)`.',
    starterCode: 'function calcNet(amount, feePct) {\n  return amount - amount * (feePct / 100);\n}',
    testFn: (fn) => Math.abs(fn(1000, 1) - 990) < 0.001 && Math.abs(fn(200, 5) - 190) < 0.001,
  },
  {
    id: 'ch_sanitize_handle',
    title: 'Lesson 3: Sanitize Social Handle',
    levelRequired: 3,
    xpReward: 240,
    prompt: 'Write `function cleanHandle(raw)` that strips leading `@`, trims, and lowercases.',
    starterCode: 'function cleanHandle(raw) {\n  return String(raw).trim().replace(/^@/, "").toLowerCase();\n}',
    testFn: (fn) => fn(' @Chiboy_52 ') === 'chiboy_52' && fn('Lagos') === 'lagos',
  },
  {
    id: 'ch_rate_limiter',
    title: 'Lesson 4: Request Burst Check',
    levelRequired: 4,
    xpReward: 320,
    prompt: 'Write `function isAllowed(count, limit)` returning true when count <= limit and count >= 0.',
    starterCode: 'function isAllowed(count, limit) {\n  return count >= 0 && count <= limit;\n}',
    testFn: (fn) => fn(3, 5) === true && fn(6, 5) === false && fn(-1, 5) === false,
  },
  {
    id: 'ch_hash_verify',
    title: 'Lesson 5: HMAC Checksum Guard',
    levelRequired: 5,
    xpReward: 420,
    prompt: 'Write `function matchesToken(a, b)` that compares equal-length strings strictly.',
    starterCode: 'function matchesToken(a, b) {\n  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;\n  let diff = 0;\n  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);\n  return diff === 0;\n}',
    testFn: (fn) => fn('sec_99', 'sec_99') === true && fn('sec_99', 'sec_98') === false,
  },
  {
    id: 'ch_jwt_exp',
    title: 'Lesson 6: Session Token Expiry Gate',
    levelRequired: 6,
    xpReward: 550,
    prompt: 'Write `function isTokenValid(expMs, nowMs)` returning true when expMs > nowMs.',
    starterCode: 'function isTokenValid(expMs, nowMs) {\n  return Number(expMs) > Number(nowMs);\n}',
    testFn: (fn) => fn(2000, 1000) === true && fn(1000, 1000) === false,
  },
];

const CYBER_MISSIONS = [
  {
    id: 'cyber_waf_patch',
    title: 'FinTech API Firewall Audit',
    xpReward: 450,
    payoutNGN: 450000,
    payoutCAD: 480,
    desc: 'Patch SQL injection & idempotency bypass in banking settlement gateway.',
  },
  {
    id: 'cyber_ddos_shield',
    title: 'National Grid Telemetry Hardening',
    xpReward: 620,
    payoutNGN: 720000,
    payoutCAD: 760,
    desc: 'Enforce strict rate limits and TLS pinning across substation nodes.',
  },
  {
    id: 'cyber_zero_trust',
    title: 'Cross-Border Passport HSM Rotation',
    xpReward: 850,
    payoutNGN: 1150000,
    payoutCAD: 1200,
    desc: 'Audit hardware signing keys and revoke compromised service credentials.',
  },
];

interface FreelanceContract {
  id: string;
  title: string;
  client: string;
  payoutNGN: number;
  payoutCAD: number;
  xpGain: number;
  steps: string[];
}

const FREELANCE_CONTRACTS: FreelanceContract[] = [
  {
    id: 'fl_ecommerce_ui',
    title: 'Lagos Boutique Storefront Redesign',
    client: 'Lekki Thread Collective',
    payoutNGN: 165000,
    payoutCAD: 220,
    xpGain: 75,
    steps: ['Audit cart latency', 'Ship responsive checkout layout', 'Verify receipt webhook'],
  },
  {
    id: 'fl_pay_dashboard',
    title: 'Multi-Currency Ledger Analytics',
    client: 'Victoria Island FinLabs',
    payoutNGN: 340000,
    payoutCAD: 430,
    xpGain: 120,
    steps: ['Normalize minor-unit formatting', 'Add FX delta preview', 'Export CSV reconciliation'],
  },
  {
    id: 'fl_school_portal',
    title: 'Campus LMS Exam Module',
    client: 'Abuja STEM Consortium',
    payoutNGN: 480000,
    payoutCAD: 580,
    xpGain: 150,
    steps: ['Configure timed quiz engine', 'Persist transcript PDFs', 'Run accessibility check'],
  },
  {
    id: 'fl_auto_catalog',
    title: 'Dealer Vehicle Comparison Grid',
    client: 'Toronto Maple Motors',
    payoutNGN: 610000,
    payoutCAD: 790,
    xpGain: 190,
    steps: ['Index mileage & specs', 'Wire inventory lock status', 'Deploy showroom preview'],
  },
];

interface AbstractCyberNode {
  id: string;
  name: string;
  riskPct: number;
  rewardNGN: number;
  rewardCAD: number;
  penaltyNGN: number;
  penaltyCAD: number;
  brief: string;
  puzzlePrompt: string;
  options: string[];
  correctIdx: number;
}

// Strictly fictional & abstract logic simulation puzzles (zero real-world exploit/phishing material)
const ABSTRACT_CYBER_NODES: AbstractCyberNode[] = [
  {
    id: 'node_relay_alpha',
    name: 'Relay Node Alpha-07',
    riskPct: 24,
    rewardNGN: 185000,
    rewardCAD: 230,
    penaltyNGN: 45000,
    penaltyCAD: 60,
    brief: 'Decrypt a rotating signal beacon inside the fictional Neo-Grid simulator.',
    puzzlePrompt: 'Sequence Pattern: 0x04, 0x08, 0x10, 0x20 -> Next hex frame?',
    options: ['0x30', '0x40', '0x28'],
    correctIdx: 1,
  },
  {
    id: 'node_vault_matrix',
    name: 'Cipher Matrix Gate-B',
    riskPct: 45,
    rewardNGN: 420000,
    rewardCAD: 510,
    penaltyNGN: 110000,
    penaltyCAD: 140,
    brief: 'Align parity checksum bits across three virtual proxy relays.',
    puzzlePrompt: 'XOR Parity Check: What is (1010 XOR 1100) in binary?',
    options: ['0110', '1001', '1110'],
    correctIdx: 0,
  },
  {
    id: 'node_citadel_core',
    name: 'Sandbox Core Omega-9',
    riskPct: 68,
    rewardNGN: 880000,
    rewardCAD: 980,
    penaltyNGN: 260000,
    penaltyCAD: 310,
    brief: 'High-volatility algorithmic maze with aggressive virtual counter-trace sweeps.',
    puzzlePrompt: 'Window Timing: If RTT is 12ms and Hop Count is 5, minimum round-trip delay is?',
    options: ['48ms', '60ms', '72ms'],
    correctIdx: 1,
  },
];

type WindowId =
  | 'browser'
  | 'freelance'
  | 'business_hub'
  | 'coding'
  | 'docs'
  | 'entertainment'
  | 'email'
  | 'cyber'
  | 'files'
  | 'settings';

export const LaptopOS: React.FC<LaptopOSProps> = ({
  isOpen,
  onClose,
  userProfile,
  currentStateId = 'lagos',
  onUpdateProfile,
  onUpdateStats,
  onShowToast,
  triggerSound,
}) => {
  const isCanada = currentStateId === 'canada' || userProfile.currentCountry === 'canada';
  const [activeWindow, setActiveWindow] = useState<WindowId>('freelance');
  const [startMenuOpen, setStartMenuOpen] = useState(false);
  const [wallpaper, setWallpaper] = useState<'aurora' | 'matrix' | 'sunset'>('aurora');
  const [catalog, setCatalog] = useState<any[]>(LAPTOP_CATALOG);
  const [busy, setBusy] = useState(false);

  // Code Studio
  const [selectedChallengeId, setSelectedChallengeId] = useState<string>(CODING_CHALLENGES[0].id);
  const [codeDraft, setCodeDraft] = useState<string>(CODING_CHALLENGES[0].starterCode);
  const [consoleOutput, setConsoleOutput] = useState<string>('Ready. Write your function and click Run Tests.');

  // Browser
  const [browserPage, setBrowserPage] = useState<'portal' | 'markets' | 'education' | 'travel' | 'cyber_brief'>('portal');
  const [browserSearch, setBrowserSearch] = useState<string>('');

  // Freelance
  const [activeContractId, setActiveContractId] = useState<string>(FREELANCE_CONTRACTS[0].id);
  const [contractStepsDone, setContractStepsDone] = useState<Record<string, boolean>>({});
  const freelanceLockRef = useRef(false);

  // Business Management Hub (pulls live Schools & Dealerships owned by player)
  const [ownedSchools, setOwnedSchools] = useState<any[]>([]);
  const [ownedDealerships, setOwnedDealerships] = useState<any[]>([]);

  // Documents / Writer
  const [docTitle, setDocTitle] = useState<string>('Q1 Expansion Blueprint');
  const [docBody, setDocBody] = useState<string>('');

  // Entertainment Arcade & Synth
  const [arcadeActive, setArcadeActive] = useState(false);
  const [arcadeScore, setArcadeScore] = useState(0);
  const [arcadeBest, setArcadeBest] = useState(0);
  const [arcadeTargetPos, setArcadeTargetPos] = useState<{ x: number; y: number }>({ x: 45, y: 45 });
  const [arcadeTimeLeft, setArcadeTimeLeft] = useState(15);

  // Email
  const [sentEmails, setSentEmails] = useState<Array<{ id: string; to: string; subject: string; body: string; date: string }>>([]);
  const [composeTo, setComposeTo] = useState('client@lekki-collective.ng');
  const [composeSubj, setComposeSubj] = useState('Sprint Milestone Delivered');
  const [composeBody, setComposeBody] = useState('Hello team, updated deliverables have been uploaded.');

  // Cyber Terminal (Enterprise Defense + Underground Sandbox Ops)
  const [cyberTab, setCyberTab] = useState<'defense' | 'underground'>('defense');
  const [selectedNodeId, setSelectedNodeId] = useState<string>(ABSTRACT_CYBER_NODES[0].id);
  const [selectedPuzzleIdx, setSelectedPuzzleIdx] = useState<number>(0);
  const [cyberCooldownUntil, setCyberCooldownUntil] = useState<number>(0);
  const [cyberOpLog, setCyberOpLog] = useState<string[]>([]);
  const cyberLockRef = useRef(false);

  const loadWorkstationData = useCallback(async () => {
    try {
      const headers = await getAuthBearerHeaders();
      const [lapRes, schRes, dlrRes, fsSchools, fsDealers] = await Promise.all([
        safeFetchApiJson<any>('/api/laptops/state', { headers }),
        safeFetchApiJson<any>('/api/schools/state', { headers }),
        safeFetchApiJson<any>('/api/dealerships/state', { headers }),
        fetchWorldSchoolsFromFirestore(),
        fetchWorldDealershipsFromFirestore(),
      ]);
      if (lapRes.apiAvailable && lapRes.ok && Array.isArray(lapRes.data?.catalog)) {
        setCatalog(lapRes.data.catalog);
      } else {
        setCatalog(LAPTOP_CATALOG);
      }

      const schFallback = staticGetSchoolsState(userProfile);
      const apiSchools = schRes.apiAvailable && schRes.ok ? schRes.data?.schools : null;
      const mergedSchools = mergeRealWorldEntities([apiSchools, schFallback.schools, fsSchools]);
      setOwnedSchools(
        mergedSchools.filter(
          (sc: any) =>
            isRealCitizenEntity(sc) &&
            (sc.ownerUid === userProfile.uid ||
              (userProfile.username && sc.ownerUsername === userProfile.username))
        )
      );

      const dlrFallback = staticGetDealershipsState();
      const apiDealers = dlrRes.apiAvailable && dlrRes.ok ? dlrRes.data?.dealerships : null;
      const mergedDealers = mergeRealWorldEntities([apiDealers, dlrFallback.dealerships, fsDealers]);
      setOwnedDealerships(
        mergedDealers.filter(
          (d: any) =>
            isRealCitizenEntity(d) &&
            (d.ownerUid === userProfile.uid ||
              (userProfile.username && d.ownerUsername === userProfile.username))
        )
      );
    } catch {
      const schFallback = staticGetSchoolsState(userProfile);
      const dlrFallback = staticGetDealershipsState();
      setOwnedSchools(
        mergeRealWorldEntities([schFallback.schools]).filter((sc: any) => sc.ownerUid === userProfile.uid)
      );
      setOwnedDealerships(
        mergeRealWorldEntities([dlrFallback.dealerships]).filter((d: any) => d.ownerUid === userProfile.uid)
      );
    }
  }, [userProfile]);

  useEffect(() => {
    if (isOpen) loadWorkstationData();
  }, [isOpen, loadWorkstationData]);

  // Arcade Timer
  useEffect(() => {
    if (!arcadeActive) return;
    if (arcadeTimeLeft <= 0) {
      setArcadeActive(false);
      setArcadeBest((b) => Math.max(b, arcadeScore));
      onUpdateStats?.({ happiness: Math.min(18, 5 + Math.floor(arcadeScore / 3)) });
      onShowToast?.(`Arcade round finished! Score: ${arcadeScore} (+Joy)`);
      triggerSound?.('success');
      return;
    }
    const timer = setTimeout(() => setArcadeTimeLeft((t) => t - 1), 1000);
    return () => clearTimeout(timer);
  }, [arcadeActive, arcadeTimeLeft, arcadeScore, onUpdateStats, onShowToast, triggerSound]);

  const playSynthChime = (freq = 523.25) => {
    try {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const notes = [freq, freq * 1.25, freq * 1.5, freq * 2];
      notes.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = f;
        gain.gain.setValueAtTime(0.06, ctx.currentTime + idx * 0.09);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.09 + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + idx * 0.09);
        osc.stop(ctx.currentTime + idx * 0.09 + 0.26);
      });
      onUpdateStats?.({ happiness: 4 });
    } catch {}
  };

  const currentChallenge = useMemo(
    () => CODING_CHALLENGES.find((c) => c.id === selectedChallengeId) || CODING_CHALLENGES[0],
    [selectedChallengeId]
  );

  const currentContract = useMemo(
    () => FREELANCE_CONTRACTS.find((c) => c.id === activeContractId) || FREELANCE_CONTRACTS[0],
    [activeContractId]
  );

  const currentCyberNode = useMemo(
    () => ABSTRACT_CYBER_NODES.find((n) => n.id === selectedNodeId) || ABSTRACT_CYBER_NODES[0],
    [selectedNodeId]
  );

  const codingLevel = userProfile.codingLevel || 1;
  const codingXp = userProfile.codingXp || 0;
  const completedChallenges = userProfile.completedCodingChallenges || [];
  const completedMissions = userProfile.completedCyberMissions || [];
  const activeLaptopModel =
    catalog.find((l) => l.id === userProfile.activeLaptopId) ||
    catalog.find((l) => (userProfile.ownedLaptops || []).includes(l.id)) ||
    null;

  if (!isOpen) return null;

  const runChallengeTests = async () => {
    try {
      const match = codeDraft.match(/function\s+([a-zA-Z_$][0-9a-zA-Z_$]*)/);
      const fnName = match?.[1];
      if (!fnName) {
        setConsoleOutput('ERROR: Define a named JavaScript function first.');
        return;
      }
      // eslint-disable-next-line no-new-func
      const runner = new Function(`${codeDraft}\nreturn ${fnName};`);
      const compiledFn = runner();
      if (typeof compiledFn !== 'function') {
        setConsoleOutput('ERROR: Compiled symbol is not a function.');
        return;
      }
      const passed = currentChallenge.testFn(compiledFn);
      if (!passed) {
        setConsoleOutput('FAILED: One or more unit assertions returned false. Adjust your logic and re-run.');
        triggerSound?.('alert');
        return;
      }

      setConsoleOutput(`PASSED! All test cases succeeded. Submitting +${currentChallenge.xpReward} XP...`);
      setBusy(true);
      const headers = await getAuthBearerHeaders();
      const res = await safeFetchApiJson<any>('/api/laptops/coding-complete', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          challengeId: currentChallenge.id,
          xpGain: currentChallenge.xpReward,
          isCyberMission: false,
        }),
      });
      const data = res.apiAvailable
        ? res.data || {}
        : staticCompleteCoding(userProfile, {
            challengeId: currentChallenge.id,
            xpGain: currentChallenge.xpReward,
            isCyberMission: false,
          });
      if ((!res.apiAvailable || res.ok) && data?.account && onUpdateProfile) {
        onUpdateProfile({
          ...userProfile,
          codingXp: data.account.codingXp,
          codingLevel: data.account.codingLevel,
          completedCodingChallenges: data.account.completedCodingChallenges,
        });
        setConsoleOutput(
          `VERIFIED! Level ${data.account.codingLevel} (${data.account.codingXp} XP). ${
            data.account.codingLevel >= 7 ? 'CYBERSECURITY DEFENSE MODULE UNLOCKED!' : ''
          }`
        );
        triggerSound?.('success');
      } else {
        setConsoleOutput(data?.error || 'Challenge completed.');
      }
    } catch (err) {
      setConsoleOutput(`RUNTIME ERROR: ${err instanceof Error ? err.message : 'Syntax error'}`);
      triggerSound?.('alert');
    } finally {
      setBusy(false);
    }
  };

  const submitFreelanceContract = async () => {
    if (freelanceLockRef.current || busy) return;
    const allDone = currentContract.steps.every((_, i) => contractStepsDone[`${currentContract.id}_${i}`]);
    if (!allDone) {
      onShowToast?.('Complete all sprint checklist steps before submitting!');
      triggerSound?.('alert');
      return;
    }
    freelanceLockRef.current = true;
    setBusy(true);
    try {
      const currency: 'NGN' | 'CAD' = isCanada ? 'CAD' : 'NGN';
      const rewardMajor = isCanada ? currentContract.payoutCAD : currentContract.payoutNGN;
      const headers = await getAuthBearerHeaders();
      const res = await safeFetchApiJson<any>('/api/laptops/freelance-complete', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          contractId: currentContract.id,
          contractTitle: currentContract.title,
          clientName: currentContract.client,
          currency,
          rewardMajor,
          xpGain: currentContract.xpGain,
          requestId: createRequestId('fl'),
        }),
      });
      const data = res.apiAvailable
        ? res.data || {}
        : staticCompleteFreelance(userProfile, {
            contractTitle: currentContract.title,
            clientName: currentContract.client,
            currency,
            rewardMajor,
            xpGain: currentContract.xpGain,
          });
      if ((!res.apiAvailable || res.ok) && data?.success && data?.account && onUpdateProfile) {
        onUpdateProfile({
          ...userProfile,
          ngnKobo: data.account.ngnKobo,
          cadCents: data.account.cadCents,
          bankNaira: data.account.bankNaira,
          cashNaira: data.account.cashNaira ?? 0,
          bankCAD: data.account.bankCAD,
          codingXp: data.account.codingXp,
          codingLevel: data.account.codingLevel,
          receipts: data.account.receipts,
        });
        setContractStepsDone((prev) => {
          const next = { ...prev };
          currentContract.steps.forEach((_, i) => delete next[`${currentContract.id}_${i}`]);
          return next;
        });
        onUpdateStats?.({ energy: -8, happiness: 10 });
        onShowToast?.(
          `Freelance invoice settled: +${currency === 'CAD' ? formatCAD(rewardMajor) : formatNaira(rewardMajor)}`
        );
        triggerSound?.('coin');
      } else {
        onShowToast?.(data?.error || 'Could not settle freelance payout.');
        triggerSound?.('alert');
      }
    } finally {
      freelanceLockRef.current = false;
      setBusy(false);
    }
  };

  const runCyberMission = async (mission: (typeof CYBER_MISSIONS)[number]) => {
    if (codingLevel < 7) {
      onShowToast?.('Reach Coding Level 7 first to unlock Cybersecurity Defense Operations!');
      triggerSound?.('alert');
      return;
    }
    setBusy(true);
    try {
      const payout = isCanada ? mission.payoutCAD : mission.payoutNGN;
      const currency: 'NGN' | 'CAD' = isCanada ? 'CAD' : 'NGN';
      const headers = await getAuthBearerHeaders();
      const res = await safeFetchApiJson<any>('/api/laptops/coding-complete', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          challengeId: mission.id,
          xpGain: mission.xpReward,
          isCyberMission: true,
          currency,
          rewardNGN: mission.payoutNGN,
          rewardCAD: mission.payoutCAD,
        }),
      });
      const data = res.apiAvailable
        ? res.data || {}
        : staticCompleteCoding(userProfile, {
            challengeId: mission.id,
            xpGain: mission.xpReward,
            isCyberMission: true,
            currency,
            rewardNGN: mission.payoutNGN,
            rewardCAD: mission.payoutCAD,
          });
      if ((res.apiAvailable && !res.ok) || !data?.success) {
        onShowToast?.(data?.error || 'Mission blocked.');
        triggerSound?.('alert');
        return;
      }
      if (data.account && onUpdateProfile) {
        onUpdateProfile({
          ...userProfile,
          ngnKobo: data.account.ngnKobo,
          cadCents: data.account.cadCents,
          bankNaira: data.account.bankNaira,
          cashNaira: data.account.cashNaira ?? 0,
          bankCAD: data.account.bankCAD,
          codingXp: data.account.codingXp,
          codingLevel: data.account.codingLevel,
          completedCyberMissions: data.account.completedCyberMissions,
          receipts: data.account.receipts,
        });
      }
      onShowToast?.(`Contract Paid: +${currency === 'CAD' ? formatCAD(payout) : formatNaira(payout)} (${mission.title})`);
      triggerSound?.('coin');
    } finally {
      setBusy(false);
    }
  };

  const runAbstractCyberNode = async () => {
    if (cyberLockRef.current || busy) return;
    const now = Date.now();
    if (cyberCooldownUntil > now) {
      const secs = Math.ceil((cyberCooldownUntil - now) / 1000);
      onShowToast?.(`Node firewall cooling down (${secs}s remaining).`);
      return;
    }
    cyberLockRef.current = true;
    setBusy(true);
    try {
      const puzzleCorrect = selectedPuzzleIdx === currentCyberNode.correctIdx;
      const currency: 'NGN' | 'CAD' = isCanada ? 'CAD' : 'NGN';
      const headers = await getAuthBearerHeaders();
      const res = await safeFetchApiJson<any>('/api/laptops/underground-op', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          opId: currentCyberNode.id,
          opName: currentCyberNode.name,
          puzzleCorrect,
          riskPct: currentCyberNode.riskPct,
          rewardNGN: currentCyberNode.rewardNGN,
          rewardCAD: currentCyberNode.rewardCAD,
          penaltyNGN: currentCyberNode.penaltyNGN,
          penaltyCAD: currentCyberNode.penaltyCAD,
          currency,
          requestId: createRequestId('cyop'),
        }),
      });
      const data = res.apiAvailable
        ? res.data || {}
        : staticRunUndergroundOp(userProfile, {
            opName: currentCyberNode.name,
            puzzleCorrect,
            riskPct: currentCyberNode.riskPct,
            rewardNGN: currentCyberNode.rewardNGN,
            rewardCAD: currentCyberNode.rewardCAD,
            penaltyNGN: currentCyberNode.penaltyNGN,
            penaltyCAD: currentCyberNode.penaltyCAD,
            currency,
          });
      if ((res.apiAvailable && !res.ok) || !data?.success) {
        onShowToast?.(data?.error || 'Operation failed.');
        triggerSound?.('alert');
        return;
      }
      if (data.account && onUpdateProfile) {
        onUpdateProfile({
          ...userProfile,
          ngnKobo: data.account.ngnKobo,
          cadCents: data.account.cadCents,
          bankNaira: data.account.bankNaira,
          cashNaira: data.account.cashNaira ?? 0,
          bankCAD: data.account.bankCAD,
          codingXp: data.account.codingXp,
          codingLevel: data.account.codingLevel,
          completedCyberMissions: data.account.completedCyberMissions,
          receipts: data.account.receipts,
        });
      }
      if (typeof data.healthDelta === 'number' || typeof data.happinessDelta === 'number') {
        onUpdateStats?.({
          health: data.healthDelta || 0,
          happiness: data.happinessDelta || 0,
          energy: -6,
        });
      }
      setCyberCooldownUntil(Date.now() + (data.outcome === 'DETECTED' ? 20000 : 8000));
      setCyberOpLog((prev) => [`[${new Date().toLocaleTimeString()}] ${data.message}`, ...prev].slice(0, 8));
      onShowToast?.(data.message);
      triggerSound?.(data.outcome === 'SUCCESS' ? 'coin' : 'alert');
    } finally {
      cyberLockRef.current = false;
      setBusy(false);
    }
  };

  const handleSaveNoteDoc = () => {
    if (!docBody.trim()) {
      onShowToast?.('Write some content before saving your document.');
      return;
    }
    const stamp = new Date().toLocaleDateString('en-GB');
    const entry = `[${stamp}] ${docTitle.trim() || 'Untitled Document'} — ${docBody.trim()}`;
    const nextNotes = [entry, ...(Array.isArray(userProfile.savedNotes) ? userProfile.savedNotes : [])].slice(0, 50);
    onUpdateProfile?.({ ...userProfile, savedNotes: nextNotes });
    onShowToast?.(`Saved "${docTitle || 'Untitled Document'}" to Documents.`);
    triggerSound?.('success');
  };

  const handleExportTxt = () => {
    const blob = new Blob([`${docTitle}\n\n${docBody}`], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(docTitle || 'document').toLowerCase().replace(/[^a-z0-9]+/g, '_')}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const wallpaperClass =
    wallpaper === 'matrix'
      ? 'bg-gradient-to-br from-emerald-950 via-zinc-950 to-black'
      : wallpaper === 'sunset'
      ? 'bg-gradient-to-br from-indigo-950 via-rose-950/60 to-zinc-950'
      : 'bg-gradient-to-br from-slate-950 via-emerald-950/40 to-zinc-950';

  const navApps: Array<{ id: WindowId; label: string; icon: any; color: string }> = [
    { id: 'browser', label: 'Browser', icon: Globe, color: 'text-sky-400' },
    { id: 'freelance', label: 'Freelance', icon: Briefcase, color: 'text-emerald-400' },
    { id: 'business_hub', label: 'Businesses', icon: Building2, color: 'text-amber-400' },
    { id: 'coding', label: 'Education', icon: Code2, color: 'text-teal-300' },
    { id: 'docs', label: 'Docs Studio', icon: FileText, color: 'text-indigo-300' },
    { id: 'entertainment', label: 'Arcade', icon: Gamepad2, color: 'text-pink-400' },
    { id: 'email', label: 'NaijaMail', icon: Mail, color: 'text-cyan-300' },
    { id: 'cyber', label: 'Cyber Ops', icon: ShieldCheck, color: codingLevel >= 7 ? 'text-cyan-400' : 'text-amber-300' },
    { id: 'files', label: 'Files', icon: FolderOpen, color: 'text-zinc-300' },
    { id: 'settings', label: 'Settings', icon: Settings, color: 'text-zinc-400' },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-5 select-none">
      <div className={`w-full max-w-5xl h-[92vh] max-h-[720px] rounded-3xl border-4 border-zinc-700 shadow-[0_30px_90px_rgba(0,0,0,0.9)] flex flex-col overflow-hidden ${wallpaperClass}`}>
        {/* Top OS Status Bar */}
        <div className="px-4 py-2 bg-black/85 border-b border-white/10 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <Laptop className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="font-black text-white truncate">
              {activeLaptopModel?.name || 'NaijaOS Workstation'}
            </span>
            <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono text-[10px] font-bold shrink-0">
              Dev Lv.{codingLevel} ({codingXp} XP)
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline font-mono text-[11px] text-emerald-300 tabular-nums">
              {isCanada
                ? formatCAD(userProfile.bankCAD || 0)
                : formatNaira(userProfile.bankNaira || 0)}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="px-2.5 py-1 rounded-lg bg-rose-600/20 hover:bg-rose-600/40 border border-rose-500/40 text-rose-200 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
            >
              <Power className="w-3.5 h-3.5" /> Close Laptop
            </button>
          </div>
        </div>

        {/* Desktop Body */}
        <div className="flex-1 flex overflow-hidden">
          {/* Desktop Dock Rail */}
          <div className="w-20 sm:w-28 p-2 flex flex-col gap-1.5 border-r border-white/10 bg-black/35 overflow-y-auto shrink-0">
            {navApps.map((item) => {
              const Icon = item.icon;
              const isActive = activeWindow === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveWindow(item.id)}
                  className={`p-2 rounded-xl flex flex-col items-center gap-1 text-center cursor-pointer transition-all ${
                    isActive ? 'bg-white/15 border border-white/25' : 'hover:bg-white/10'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${item.color}`} />
                  <span className="text-[10px] font-bold text-white leading-tight">{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Active Window */}
          <div className="flex-1 overflow-y-auto p-4 bg-zinc-950/80 text-white">
            {/* 1. ONLINE BROWSING */}
            {activeWindow === 'browser' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 bg-zinc-900 p-2 rounded-xl border border-zinc-800">
                  <Globe className="w-4 h-4 text-sky-400 shrink-0" />
                  <input
                    type="text"
                    value={browserSearch}
                    onChange={(e) => setBrowserSearch(e.target.value)}
                    placeholder={`https://portal.naijalife.ng/${browserPage} · Search news or topics...`}
                    className="flex-1 min-w-[160px] bg-transparent text-xs font-mono text-zinc-200 focus:outline-none"
                  />
                  <div className="flex flex-wrap gap-1">
                    {(['portal', 'markets', 'education', 'travel', 'cyber_brief'] as const).map((pg) => (
                      <button
                        key={pg}
                        type="button"
                        onClick={() => setBrowserPage(pg)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer capitalize ${
                          browserPage === pg ? 'bg-sky-500 text-black' : 'bg-zinc-800 text-zinc-300'
                        }`}
                      >
                        {pg.replace('_', ' ')}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-zinc-900/90 border border-zinc-800 space-y-2.5 text-xs text-zinc-300 leading-relaxed">
                  {browserPage === 'portal' && (
                    <>
                      <h4 className="font-black text-white text-sm">Nigeria &amp; Canada Citizen Intranet</h4>
                      <p>Signed in as @{userProfile.username} · Region: {currentStateId?.toUpperCase()} · Verified Network Node.</p>
                      <p>Launch Freelance sprints to boost liquid income, manage your Schools and Dealerships from Businesses, or switch to Education to sharpen engineering rank.</p>
                    </>
                  )}
                  {browserPage === 'markets' && (
                    <>
                      <h4 className="font-black text-amber-300 text-sm">Naija Market Wire &amp; FX Desk</h4>
                      <p>Live Reference FX Pair: <strong>1 CAD = ₦960.54 NGN</strong> (0.8% FX Desk Spread).</p>
                      <p>Player-established Auto Dealerships and Private Schools operate directly inside your city map and phone marketplace.</p>
                    </>
                  )}
                  {browserPage === 'education' && (
                    <>
                      <h4 className="font-black text-emerald-300 text-sm">Naija Academy &amp; Coding Benchmarks</h4>
                      <p>Developer Progress: Level {codingLevel} ({codingXp} XP). Complete coding labs in the Education tab or enroll in player-owned campuses via My School on your phone.</p>
                    </>
                  )}
                  {browserPage === 'travel' && (
                    <>
                      <h4 className="font-black text-sky-300 text-sm">Lagos-Abuja-Toronto Mobility Desk</h4>
                      <p>Your documents archived: {(userProfile.ownedDocuments || []).length} issued certificates, licenses &amp; permits.</p>
                    </>
                  )}
                  {browserPage === 'cyber_brief' && (
                    <>
                      <h4 className="font-black text-cyan-300 text-sm">Security Architecture Bulletin</h4>
                      <p>Defensive engineering includes timing-safe PIN hashes, server-authoritative escrow locks, and strict BigInt minor-unit ledgers.</p>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* 2. FREELANCE WORK */}
            {activeWindow === 'freelance' && (
              <div className="space-y-3">
                <div className="border-b border-zinc-800 pb-2">
                  <h3 className="text-sm font-black text-emerald-300 flex items-center gap-2">
                    <Briefcase className="w-4 h-4" /> Remote Freelance Marketplace
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    Complete client sprint checklists to earn direct server-settled {isCanada ? 'CAD' : 'NGN'} payouts &amp; Developer XP.
                  </p>
                </div>

                <div className="grid sm:grid-cols-2 gap-2">
                  {FREELANCE_CONTRACTS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setActiveContractId(c.id)}
                      className={`p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                        activeContractId === c.id
                          ? 'bg-emerald-500/15 border-emerald-400 text-white'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                      }`}
                    >
                      <div className="text-xs font-black truncate">{c.title}</div>
                      <div className="text-[10px] text-zinc-400">{c.client}</div>
                      <div className="text-[11px] font-mono font-bold text-emerald-300 mt-1 tabular-nums">
                        +{isCanada ? formatCAD(c.payoutCAD) : formatNaira(c.payoutNGN)} · +{c.xpGain} XP
                      </div>
                    </button>
                  ))}
                </div>

                <div className="p-3.5 rounded-2xl bg-zinc-900/90 border border-zinc-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs font-black text-white">{currentContract.title}</div>
                      <div className="text-[10px] text-zinc-400">Client: {currentContract.client}</div>
                    </div>
                    <span className="text-xs font-mono font-black text-emerald-400 tabular-nums">
                      {isCanada ? formatCAD(currentContract.payoutCAD) : formatNaira(currentContract.payoutNGN)}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    {currentContract.steps.map((step, idx) => {
                      const key = `${currentContract.id}_${idx}`;
                      const checked = Boolean(contractStepsDone[key]);
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setContractStepsDone((p) => ({ ...p, [key]: !p[key] }))}
                          className={`w-full px-3 py-2 rounded-xl border text-left text-xs flex items-center justify-between cursor-pointer ${
                            checked
                              ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-200'
                              : 'bg-zinc-950 border-zinc-800 text-zinc-300'
                          }`}
                        >
                          <span>{step}</span>
                          {checked ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          ) : (
                            <span className="text-[10px] font-mono text-zinc-500">Tap to complete</span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={submitFreelanceContract}
                    className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-black text-xs cursor-pointer disabled:opacity-50"
                  >
                    Submit Deliverable &amp; Collect Payout
                  </button>
                </div>
              </div>
            )}

            {/* 3. BUSINESS MANAGEMENT HUB */}
            {activeWindow === 'business_hub' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
                  <h3 className="text-sm font-black text-amber-300 flex items-center gap-2">
                    <Building2 className="w-4 h-4" /> Executive Business &amp; Asset Command
                  </h3>
                  <button
                    type="button"
                    onClick={loadWorkstationData}
                    className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-700 text-[10px] font-bold text-zinc-300 cursor-pointer"
                  >
                    Refresh Ledger
                  </button>
                </div>

                <div className="grid sm:grid-cols-3 gap-2.5">
                  <div className="p-3 rounded-xl bg-zinc-900 border border-zinc-800">
                    <div className="text-[10px] font-mono uppercase text-zinc-400">Empire Ventures</div>
                    <div className="text-lg font-black text-white tabular-nums">{(userProfile.ownedBusinesses || []).length}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-zinc-900 border border-zinc-800">
                    <div className="text-[10px] font-mono uppercase text-zinc-400 flex items-center gap-1">
                      <GraduationCap className="w-3.5 h-3.5 text-emerald-400" /> My Schools
                    </div>
                    <div className="text-lg font-black text-emerald-300 tabular-nums">{ownedSchools.length}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-zinc-900 border border-zinc-800">
                    <div className="text-[10px] font-mono uppercase text-zinc-400 flex items-center gap-1">
                      <Car className="w-3.5 h-3.5 text-sky-400" /> My Dealerships
                    </div>
                    <div className="text-lg font-black text-sky-300 tabular-nums">{ownedDealerships.length}</div>
                  </div>
                </div>

                <div className="space-y-2">
                  {(userProfile.ownedBusinesses || []).map((b) => (
                    <div key={b.id} className="p-3 rounded-xl bg-zinc-900/90 border border-zinc-800 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-black text-white">{b.name}</div>
                        <div className="text-[10px] text-zinc-400">{b.typeName} · Lv.{b.level}</div>
                      </div>
                      <span className="font-mono text-emerald-400 font-bold tabular-nums">
                        {formatNaira(b.dailyRevenueNGN)}/day
                      </span>
                    </div>
                  ))}
                  {ownedSchools.map((s) => {
                    const rev = s.revenueMajor ?? (s.currency === 'CAD' ? s.totalRevenueCAD : s.totalRevenueNGN) ?? 0;
                    return (
                      <div key={s.id} className="p-3 rounded-xl bg-emerald-950/30 border border-emerald-500/30 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-black text-white">{s.name} ({s.typeLabel || s.schoolTypeName})</div>
                          <div className="text-[10px] text-zinc-400">
                            Status: {s.status} · Courses: {s.courses?.length || 0} · Students: {s.enrollmentsCount ?? s.enrollments?.length ?? 0}
                          </div>
                        </div>
                        <span className="font-mono text-emerald-300 font-bold tabular-nums">
                          Rev: {s.currency === 'CAD' ? formatCAD(rev) : formatNaira(rev)}
                        </span>
                      </div>
                    );
                  })}
                  {ownedDealerships.map((d) => {
                    const rev = d.revenueMajor ?? (d.currency === 'CAD' ? d.totalRevenueCAD : d.totalRevenueNGN) ?? 0;
                    return (
                      <div key={d.id} className="p-3 rounded-xl bg-sky-950/30 border border-sky-500/30 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-black text-white">{d.name} ({d.tierLabel || d.tierName})</div>
                          <div className="text-[10px] text-zinc-400">
                            Stocked: {(d.inventory || []).filter((v: any) => v.status === 'AVAILABLE').length} · Sold: {d.totalSoldCount || 0}
                          </div>
                        </div>
                        <span className="font-mono text-sky-300 font-bold tabular-nums">
                          Sales: {d.currency === 'CAD' ? formatCAD(rev) : formatNaira(rev)}
                        </span>
                      </div>
                    );
                  })}
                  {(userProfile.ownedBusinesses || []).length === 0 && ownedSchools.length === 0 && ownedDealerships.length === 0 && (
                    <div className="p-4 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-400 text-center">
                      Establish businesses in Empire Biz, My School, or My Dealership on your phone to track live company performance here.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 4. ONLINE EDUCATION / CODE STUDIO */}
            {activeWindow === 'coding' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-zinc-800">
                  <div>
                    <h3 className="text-sm font-black text-emerald-300 flex items-center gap-2">
                      <Terminal className="w-4 h-4" /> Online Education &amp; Code Studio (Lv.7 Unlocks Defense Ops)
                    </h3>
                    <p className="text-[11px] text-zinc-400">
                      Progress: Level {codingLevel}/10 · {codingXp} XP · {completedChallenges.length}/{CODING_CHALLENGES.length} Labs Solved
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {CODING_CHALLENGES.map((ch) => {
                    const done = completedChallenges.includes(ch.id);
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => {
                          setSelectedChallengeId(ch.id);
                          setCodeDraft(ch.starterCode);
                          setConsoleOutput('Loaded challenge.');
                        }}
                        className={`p-2 rounded-xl border text-left text-[10px] cursor-pointer ${
                          selectedChallengeId === ch.id
                            ? 'bg-emerald-500/20 border-emerald-400 text-white'
                            : 'bg-zinc-900 border-zinc-800 text-zinc-300'
                        }`}
                      >
                        <div className="font-bold flex items-center justify-between">
                          <span>{ch.title.split(':')[0]}</span>
                          {done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                        </div>
                        <div className="text-zinc-400 font-mono">+{ch.xpReward} XP</div>
                      </button>
                    );
                  })}
                </div>

                <div className="p-3 rounded-xl bg-zinc-900/90 border border-zinc-800 text-xs text-zinc-200">
                  <strong className="text-emerald-300 block mb-0.5">{currentChallenge.title}</strong>
                  <span>{currentChallenge.prompt}</span>
                </div>

                <textarea
                  rows={6}
                  value={codeDraft}
                  onChange={(e) => setCodeDraft(e.target.value)}
                  spellCheck={false}
                  className="w-full bg-black border border-zinc-700 rounded-xl p-3 font-mono text-xs text-emerald-300 focus:outline-none focus:border-emerald-500"
                />

                <div className="flex items-center justify-between gap-3">
                  <div className="flex-1 p-2.5 rounded-xl bg-black/90 border border-zinc-800 font-mono text-[11px] text-amber-200">
                    {consoleOutput}
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={runChallengeTests}
                    className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-black text-xs cursor-pointer flex items-center gap-1.5 shrink-0"
                  >
                    <Play className="w-3.5 h-3.5" /> Run &amp; Submit
                  </button>
                </div>
              </div>
            )}

            {/* 5. DOCUMENT CREATION */}
            {activeWindow === 'docs' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
                  <h3 className="text-sm font-black text-indigo-300 flex items-center gap-2">
                    <FileText className="w-4 h-4" /> NaijaDocs Writer
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleExportTxt}
                      className="px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 text-[11px] font-bold text-zinc-200 flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> Export .txt
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveNoteDoc}
                      className="px-3 py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white font-black text-[11px] flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Save to Profile
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="Document Title..."
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-xs font-bold text-white"
                />
                <textarea
                  rows={6}
                  value={docBody}
                  onChange={(e) => setDocBody(e.target.value)}
                  placeholder="Draft business proposals, lecture notes, contracts, or study guides..."
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-xl p-3 text-xs text-zinc-100"
                />
                <div className="space-y-1.5">
                  <span className="text-[10px] font-mono uppercase text-zinc-400 block">
                    Saved Documents ({(userProfile.savedNotes || []).length})
                  </span>
                  {(userProfile.savedNotes || []).slice(0, 6).map((note, idx) => (
                    <div key={idx} className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 text-[11px] flex items-center justify-between gap-2">
                      <span className="truncate text-zinc-200">{note}</span>
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...(userProfile.savedNotes || [])];
                          next.splice(idx, 1);
                          onUpdateProfile?.({ ...userProfile, savedNotes: next });
                        }}
                        className="text-rose-400 hover:text-rose-300 shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 6. ENTERTAINMENT */}
            {activeWindow === 'entertainment' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
                  <h3 className="text-sm font-black text-pink-300 flex items-center gap-2">
                    <Gamepad2 className="w-4 h-4" /> Arcade &amp; Afrobeats Synth Deck
                  </h3>
                  <span className="text-xs font-mono text-zinc-400">Best Score: {arcadeBest}</span>
                </div>

                <div className="p-3 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span>Chime Pad Studio (+Happiness)</span>
                    <div className="flex gap-1.5">
                      {[440, 523.25, 659.25].map((hz, i) => (
                        <button
                          key={hz}
                          type="button"
                          onClick={() => playSynthChime(hz)}
                          className="px-2.5 py-1 rounded-lg bg-pink-500/20 hover:bg-pink-500/30 border border-pink-500/40 text-pink-200 font-bold text-[10px] flex items-center gap-1 cursor-pointer"
                        >
                          <Volume2 className="w-3 h-3" /> Beat {i + 1}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-white">
                      Signal Catcher Mini-Game · Score: {arcadeScore} · Time: {arcadeTimeLeft}s
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setArcadeScore(0);
                        setArcadeTimeLeft(15);
                        setArcadeTargetPos({ x: 50, y: 50 });
                        setArcadeActive(true);
                      }}
                      className="px-3 py-1 rounded-lg bg-emerald-500 text-black font-black text-[11px] cursor-pointer"
                    >
                      {arcadeActive ? 'Restart' : 'Start 15s Round'}
                    </button>
                  </div>
                  <div className="relative h-56 rounded-xl bg-black border border-zinc-800 overflow-hidden">
                    {arcadeActive ? (
                      <button
                        type="button"
                        onClick={() => {
                          setArcadeScore((s) => s + 1);
                          setArcadeTargetPos({
                            x: 10 + Math.floor(Math.random() * 80),
                            y: 12 + Math.floor(Math.random() * 76),
                          });
                        }}
                        style={{ left: `${arcadeTargetPos.x}%`, top: `${arcadeTargetPos.y}%` }}
                        className="absolute -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-emerald-400 hover:bg-emerald-300 text-black font-black text-xs shadow-lg cursor-pointer"
                      >
                        HIT
                      </button>
                    ) : (
                      <div className="h-full flex items-center justify-center text-xs text-zinc-500">
                        Press Start 15s Round to boost player Happiness!
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* 7. EMAIL & MESSAGING */}
            {activeWindow === 'email' && (
              <div className="space-y-3">
                <h3 className="text-sm font-black text-cyan-300 flex items-center gap-2 border-b border-zinc-800 pb-2">
                  <Mail className="w-4 h-4" /> NaijaMail Client ({userProfile.username}@naijalife.ng)
                </h3>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="p-3 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-2">
                    <div className="text-xs font-black text-white">Compose Dispatch</div>
                    <input
                      type="text"
                      value={composeTo}
                      onChange={(e) => setComposeTo(e.target.value)}
                      placeholder="To..."
                      className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                    />
                    <input
                      type="text"
                      value={composeSubj}
                      onChange={(e) => setComposeSubj(e.target.value)}
                      placeholder="Subject..."
                      className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                    />
                    <textarea
                      rows={3}
                      value={composeBody}
                      onChange={(e) => setComposeBody(e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-700 rounded-lg p-2 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!composeTo.trim() || !composeSubj.trim()) return;
                        setSentEmails((p) => [
                          {
                            id: `em_${Date.now()}`,
                            to: composeTo.trim(),
                            subject: composeSubj.trim(),
                            body: composeBody.trim(),
                            date: new Date().toLocaleTimeString(),
                          },
                          ...p,
                        ]);
                        onShowToast?.(`Email sent to ${composeTo.trim()}`);
                        triggerSound?.('success');
                      }}
                      className="w-full py-2 rounded-xl bg-cyan-500 text-black font-black text-xs flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" /> Send Message
                    </button>
                  </div>
                  <div className="p-3 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-2 max-h-80 overflow-y-auto">
                    <div className="text-xs font-black text-white">Inbox &amp; System Notices</div>
                    {sentEmails.map((m) => (
                      <div key={m.id} className="p-2 rounded-xl bg-cyan-950/30 border border-cyan-500/30 text-[11px]">
                        <div className="font-bold text-cyan-200">Sent -&gt; {m.to}: {m.subject}</div>
                        <div className="text-zinc-400">{m.body}</div>
                      </div>
                    ))}
                    {(userProfile.alerts || []).slice(0, 5).map((al) => (
                      <div key={al.id} className="p-2 rounded-xl bg-zinc-950 border border-zinc-800 text-[11px]">
                        <div className="font-bold text-emerald-300">{al.senderOrRecipient} · {al.date}</div>
                        <div className="text-zinc-300">{al.text}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* 8. CYBER DEFENSE & ABSTRACT SANDBOX OPS */}
            {activeWindow === 'cyber' && (
              <div className="space-y-3">
                <div className="flex gap-1.5 bg-zinc-900 p-1 rounded-xl border border-zinc-800 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setCyberTab('defense')}
                    className={`flex-1 py-1.5 rounded-lg cursor-pointer ${
                      cyberTab === 'defense' ? 'bg-cyan-500 text-black font-black' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Enterprise Defense (Lv.7+)
                  </button>
                  <button
                    type="button"
                    onClick={() => setCyberTab('underground')}
                    className={`flex-1 py-1.5 rounded-lg cursor-pointer ${
                      cyberTab === 'underground' ? 'bg-amber-500 text-black font-black' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Zero-Day Signal Sandbox
                  </button>
                </div>

                {cyberTab === 'defense' ? (
                  <>
                    <div className="p-3.5 rounded-2xl bg-gradient-to-r from-cyan-950/90 to-zinc-950 border border-cyan-500/40 flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-black text-cyan-200 flex items-center gap-2">
                          <ShieldCheck className="w-4 h-4 text-cyan-400" /> Level 7 Cybersecurity Defense Operations
                        </h3>
                        <p className="text-[11px] text-zinc-400">
                          {codingLevel >= 7
                            ? 'Clearance Granted! Complete defensive security audits for high-tier NGN/CAD payouts.'
                            : `Locked: Reach Coding Level 7 in Education first (Current Level: ${codingLevel}/7 · ${Math.max(0, 900 - codingXp)} XP needed).`}
                        </p>
                      </div>
                      {codingLevel < 7 && <Lock className="w-6 h-6 text-amber-400" />}
                    </div>

                    <div className="space-y-2.5">
                      {CYBER_MISSIONS.map((m) => {
                        const payoutStr = isCanada ? formatCAD(m.payoutCAD) : formatNaira(m.payoutNGN);
                        const done = completedMissions.includes(m.id);
                        return (
                          <div key={m.id} className="p-3.5 rounded-2xl bg-zinc-900/80 border border-zinc-800 flex items-center justify-between gap-3">
                            <div>
                              <div className="text-xs font-black text-white flex items-center gap-1.5">
                                <span>{m.title}</span>
                                {done && <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[9px]">Completed</span>}
                              </div>
                              <p className="text-[11px] text-zinc-400 mt-0.5">{m.desc}</p>
                              <div className="text-[10px] font-mono text-cyan-300 mt-1">
                                Contract Bounty: {payoutStr} · +{m.xpReward} XP
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={busy || codingLevel < 7}
                              onClick={() => runCyberMission(m)}
                              className={`px-3.5 py-2 rounded-xl text-xs font-black shrink-0 ${
                                codingLevel >= 7
                                  ? 'bg-cyan-500 hover:bg-cyan-400 text-black cursor-pointer'
                                  : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                              }`}
                            >
                              {codingLevel >= 7 ? 'Deploy Patch' : 'Lv.7 Locked'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <div className="space-y-3">
                    <div className="p-3 rounded-2xl bg-amber-950/35 border border-amber-500/40 text-xs text-amber-200 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <span>
                        Fictional Abstract Cyber Simulator: Solve signal puzzles against trace risk meters. Success pays server bounties; failed traces incur hardware cooldown &amp; penalty fines.
                      </span>
                    </div>

                    <div className="grid sm:grid-cols-3 gap-2">
                      {ABSTRACT_CYBER_NODES.map((node) => (
                        <button
                          key={node.id}
                          type="button"
                          onClick={() => {
                            setSelectedNodeId(node.id);
                            setSelectedPuzzleIdx(0);
                          }}
                          className={`p-2.5 rounded-xl border text-left text-xs cursor-pointer ${
                            selectedNodeId === node.id
                              ? 'bg-amber-500/15 border-amber-400 text-white'
                              : 'bg-zinc-900 border-zinc-800 text-zinc-300'
                          }`}
                        >
                          <div className="font-black truncate">{node.name}</div>
                          <div className="text-[10px] font-mono text-rose-400">Trace Risk: {node.riskPct}%</div>
                          <div className="text-[10px] font-mono text-emerald-400">
                            Win: {isCanada ? formatCAD(node.rewardCAD) : formatNaira(node.rewardNGN)}
                          </div>
                        </button>
                      ))}
                    </div>

                    <div className="p-3.5 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <strong className="text-white">{currentCyberNode.name}</strong>
                        <span className="font-mono text-amber-300">
                          Risk Meter: {currentCyberNode.riskPct}%
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-zinc-800 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-emerald-500 via-amber-500 to-rose-500"
                          style={{ width: `${currentCyberNode.riskPct}%` }}
                        />
                      </div>
                      <p className="text-xs text-zinc-200 font-mono">{currentCyberNode.puzzlePrompt}</p>
                      <div className="grid grid-cols-3 gap-2">
                        {currentCyberNode.options.map((opt, idx) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setSelectedPuzzleIdx(idx)}
                            className={`py-2 rounded-xl border font-mono text-xs cursor-pointer ${
                              selectedPuzzleIdx === idx
                                ? 'bg-amber-500 text-black border-amber-300 font-black'
                                : 'bg-zinc-950 border-zinc-700 text-zinc-200'
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={runAbstractCyberNode}
                        className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs cursor-pointer"
                      >
                        Execute Signal Route (Penalty on Trace: {isCanada ? formatCAD(currentCyberNode.penaltyCAD) : formatNaira(currentCyberNode.penaltyNGN)})
                      </button>
                    </div>

                    {cyberOpLog.length > 0 && (
                      <div className="p-2.5 rounded-xl bg-black border border-zinc-800 font-mono text-[10px] text-zinc-300 space-y-1">
                        {cyberOpLog.map((line, i) => (
                          <div key={i}>{line}</div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* FILES */}
            {activeWindow === 'files' && (
              <div className="space-y-3">
                <h3 className="text-sm font-black text-amber-300 flex items-center gap-2">
                  <FolderOpen className="w-4 h-4" /> Citizen Home Directory (/home/{userProfile.username})
                </h3>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  <div className="p-3 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-2">
                    <div className="text-xs font-black text-white">Official Documents ({(userProfile.ownedDocuments || []).length})</div>
                    {(userProfile.ownedDocuments || []).length === 0 ? (
                      <p className="text-[11px] text-zinc-500">No passports, licenses, or diplomas filed yet.</p>
                    ) : (
                      (userProfile.ownedDocuments || []).map((d) => (
                        <div key={d.id} className="p-2 rounded-xl bg-zinc-950 border border-zinc-800 text-[11px] flex items-center gap-2">
                          <FileText className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span className="truncate">{d.title} ({d.status})</span>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="p-3 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-2">
                    <div className="text-xs font-black text-white">Recent Bank Statements ({(userProfile.receipts || []).length})</div>
                    {(userProfile.receipts || []).slice(0, 6).map((r) => (
                      <div key={r.id} className="p-2 rounded-xl bg-zinc-950 border border-zinc-800 text-[11px] flex justify-between">
                        <span className="truncate pr-2">{r.title}</span>
                        <span className="font-mono text-emerald-300 shrink-0">{r.currency || 'NGN'}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* SETTINGS */}
            {activeWindow === 'settings' && (
              <div className="space-y-3">
                <h3 className="text-sm font-black text-white">Workstation Hardware &amp; Theme</h3>
                <div className="p-3 rounded-2xl bg-zinc-900 border border-zinc-800 text-xs space-y-1">
                  <div><strong>Active Device:</strong> {activeLaptopModel?.name || userProfile.activeLaptopId || 'Developer Laptop'}</div>
                  <div><strong>Specs:</strong> {activeLaptopModel?.specs || '16GB RAM · NVMe SSD · NaijaOS 4.2'}</div>
                  <div><strong>Owned Laptops:</strong> {(userProfile.ownedLaptops || []).length}</div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(['aurora', 'matrix', 'sunset'] as const).map((wp) => (
                    <button
                      key={wp}
                      type="button"
                      onClick={() => setWallpaper(wp)}
                      className={`py-2.5 rounded-xl border text-xs font-bold capitalize cursor-pointer ${
                        wallpaper === wp ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200' : 'border-zinc-800 bg-zinc-900 text-zinc-300'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5 inline mr-1" />
                      {wp}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Taskbar */}
        <div className="px-3 py-2 bg-black/90 border-t border-white/10 flex items-center justify-between text-xs relative">
          <button
            type="button"
            onClick={() => setStartMenuOpen((s) => !s)}
            className="px-3 py-1 rounded-lg bg-emerald-500 text-black font-black text-[11px] cursor-pointer"
          >
            Start
          </button>
          <span className="text-[10px] font-mono text-zinc-400">
            @{userProfile.username} · {isCanada ? 'Canada CAD' : 'Nigeria NGN'}
          </span>
          {startMenuOpen && (
            <div className="absolute bottom-11 left-3 w-52 bg-zinc-900 border border-zinc-700 rounded-xl p-2 shadow-2xl space-y-1 z-20 max-h-64 overflow-y-auto">
              {navApps.map((appItem) => (
                <button
                  key={appItem.id}
                  type="button"
                  onClick={() => {
                    setActiveWindow(appItem.id);
                    setStartMenuOpen(false);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-zinc-800 text-xs font-bold text-white cursor-pointer"
                >
                  Open {appItem.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
