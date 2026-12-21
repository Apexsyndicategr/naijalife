import express from 'express';
import http from 'http';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import {
  CANADA_VISA_FEE_NGN,
  EconomyEngine,
  ServerEconomyAccount,
  ensureAccountMinorUnits,
  syncNumericMirrors,
} from './src/server/economyEngine.ts';
import { NaijaChatEngine } from './src/server/snapchatEngine.ts';
import { FamilyEngine } from './src/server/familyEngine.ts';
import {
  CANADA_PROVINCES_TERRITORIES_GOV,
  CivicAndMarketEngine,
  NIGERIA_STATES_GOV,
} from './src/server/civicAndMarketEngine.ts';
import {
  INSURANCE_PLANS,
  LAPTOP_CATALOG,
  LifestyleEngine,
  PET_CATALOG,
  RIDE_COMPANIES,
} from './src/server/lifestyleEngine.ts';
import { StreetEncountersEngine } from './src/server/streetEncountersEngine.ts';
import { realtimeHub } from './src/server/realtimeHub.ts';
import { getWatClock } from './src/server/watTime.ts';
import { schoolEngine } from './src/server/schoolEngine.ts';
import { dealershipEngine } from './src/server/dealershipEngine.ts';
import { BANK_CATALOG, bankingEngine } from './src/server/bankingEngine.ts';
import { hotelEngine } from './src/server/hotelEngine.ts';
import { airlineEngine } from './src/server/airlineEngine.ts';
import { ElectricityEngine } from './src/server/electricityEngine.ts';
import { TopUpEngine } from './src/server/topUpEngine.ts';
import { syncVerified2026_27Database } from './src/server/footballDataSync.ts';
import { validateVerifiedFootballDataset } from './src/utils/fmDatabaseValidator.ts';
import {
  OWNER_INITIAL_CAD_CENTS,
  OWNER_INITIAL_NGN_KOBO,
  majorToMinor,
  minorToMajorNumber,
} from './src/utils/bigMoney.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(
  express.json({
    limit: '100mb',
    verify: (req: any, _res, buf) => {
      if (req.originalUrl && String(req.originalUrl).startsWith('/api/topup/webhook/')) {
        req.rawBody = Buffer.from(buf);
      }
    },
  })
);
app.use(express.urlencoded({ limit: '100mb', extended: true }));

// Enable CORS and popup opener compatibility for cross-origin and multi-device access
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
  res.header('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

// =========================================================================
// FIREBASE CRYPTOGRAPHIC ID TOKEN & APEX SYNDICATE OWNER VERIFICATION
// =========================================================================
const OWNER_EMAIL = 'kchiboy50@gmail.com';
const OWNER_USERNAME = 'chiboy_52';

interface FirebaseAppletConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId: string;
}

function loadFirebaseAppletConfig(): FirebaseAppletConfig {
  try {
    const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
      return {
        projectId: String(parsed.projectId || ''),
        apiKey: String(parsed.apiKey || ''),
        firestoreDatabaseId: String(parsed.firestoreDatabaseId || '(default)'),
      };
    }
  } catch (err) {
    console.error('Failed to load firebase-applet-config.json:', err);
  }
  return { projectId: '', apiKey: '', firestoreDatabaseId: '(default)' };
}

const FIREBASE_CONFIG = loadFirebaseAppletConfig();

let cachedGoogleCerts: { certs: Record<string, string>; expiresAtMs: number } = {
  certs: {},
  expiresAtMs: 0,
};

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < cachedGoogleCerts.expiresAtMs && Object.keys(cachedGoogleCerts.certs).length > 0) {
    return cachedGoogleCerts.certs;
  }

  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error(`Failed to fetch Google x509 certs: ${resp.status}`);
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  const certs = (await resp.json()) as Record<string, string>;
  cachedGoogleCerts = {
    certs,
    expiresAtMs: now + Math.max(60, maxAgeSec - 30) * 1000,
  };
  return certs;
}

function base64UrlDecodeToBuffer(str: string): Buffer {
  const normalized = str.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64');
}

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  idToken: string;
}

async function verifyFirebaseIdToken(req: express.Request): Promise<{
  ok: boolean;
  user?: VerifiedFirebaseUser;
  status?: number;
  error?: string;
}> {
  const authHeader = String(req.headers.authorization || '');
  if (!authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Missing Bearer authentication token.' };
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.split('.').length !== 3) {
    return { ok: false, status: 401, error: 'Malformed authentication token.' };
  }

  if (!FIREBASE_CONFIG.projectId) {
    return { ok: false, status: 500, error: 'Firebase project configuration is unavailable.' };
  }

  try {
    const [headerB64, payloadB64, sigB64] = idToken.split('.');
    const header = JSON.parse(base64UrlDecodeToBuffer(headerB64).toString('utf-8'));
    const payload = JSON.parse(base64UrlDecodeToBuffer(payloadB64).toString('utf-8'));

    if (header.alg !== 'RS256' || !header.kid) {
      return { ok: false, status: 401, error: 'Invalid JWT signature algorithm or key ID.' };
    }

    const certs = await getFirebasePublicCerts();
    const pemCert = certs[header.kid];
    if (!pemCert) {
      return { ok: false, status: 401, error: 'Unknown Firebase signing certificate.' };
    }

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const signatureBuf = base64UrlDecodeToBuffer(sigB64);
    const sigValid = verifier.verify(pemCert, signatureBuf);
    if (!sigValid) {
      return { ok: false, status: 401, error: 'Invalid Firebase ID token signature.' };
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const expectedIssuer = `https://securetoken.google.com/${FIREBASE_CONFIG.projectId}`;
    if (
      payload.aud !== FIREBASE_CONFIG.projectId ||
      payload.iss !== expectedIssuer ||
      typeof payload.sub !== 'string' ||
      payload.sub.length === 0 ||
      typeof payload.exp !== 'number' ||
      payload.exp <= nowSec ||
      typeof payload.iat !== 'number' ||
      payload.iat > nowSec + 60
    ) {
      return { ok: false, status: 401, error: 'Firebase ID token claims failed validation or token expired.' };
    }

    // Confirm live account state (disabled / live emailVerified) via Firebase Identity Toolkit
    let liveEmail = String(payload.email || '').toLowerCase().trim();
    let liveVerified = payload.email_verified === true;
    if (FIREBASE_CONFIG.apiKey) {
      const lookupResp = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_CONFIG.apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
        }
      );
      if (!lookupResp.ok) {
        return { ok: false, status: 401, error: 'Firebase session could not be verified.' };
      }
      const lookupData = (await lookupResp.json()) as {
        users?: Array<{ localId?: string; email?: string; emailVerified?: boolean; disabled?: boolean }>;
      };
      const account = lookupData.users?.[0];
      if (!account || account.localId !== payload.sub) {
        return { ok: false, status: 401, error: 'Firebase user record not found.' };
      }
      if (account.disabled) {
        return { ok: false, status: 403, error: 'This account has been disabled.' };
      }
      liveEmail = String(account.email || liveEmail).toLowerCase().trim();
      liveVerified = account.emailVerified === true;
    }

    return {
      ok: true,
      user: {
        uid: payload.sub,
        email: liveEmail,
        emailVerified: liveVerified,
        idToken,
      },
    };
  } catch (err) {
    console.error('Firebase token verification error:', err);
    return { ok: false, status: 401, error: 'Failed to verify Firebase authentication token.' };
  }
}

async function fetchFirestoreUserFields(
  uid: string,
  idToken: string
): Promise<{ usernameLower?: string; role?: string; accountStatus?: string } | null> {
  if (!FIREBASE_CONFIG.projectId) return null;
  const dbId = encodeURIComponent(FIREBASE_CONFIG.firestoreDatabaseId || '(default)');
  const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_CONFIG.projectId}/databases/${dbId}/documents/users/${encodeURIComponent(uid)}`;
  try {
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!resp.ok) return null;
    const docData = (await resp.json()) as {
      fields?: Record<string, { stringValue?: string }>;
    };
    return {
      usernameLower: docData.fields?.usernameLower?.stringValue?.toLowerCase().trim(),
      role: docData.fields?.role?.stringValue?.toLowerCase().trim(),
      accountStatus: docData.fields?.accountStatus?.stringValue?.toLowerCase().trim(),
    };
  } catch {
    return null;
  }
}

async function verifyStrictOwnerToken(req: express.Request): Promise<{
  ok: boolean;
  uid?: string;
  email?: string;
  usernameLower?: string;
  status?: number;
  error?: string;
}> {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) {
    return { ok: false, status: tokenRes.status || 401, error: tokenRes.error || 'Authentication required.' };
  }

  const { uid, email, emailVerified, idToken } = tokenRes.user;
  if (!emailVerified) {
    return { ok: false, status: 403, error: 'Verified email address required for Owner privileges.' };
  }
  if (email !== OWNER_EMAIL) {
    return { ok: false, status: 403, error: 'Unauthorized: Account email does not match Apex Syndicate Owner.' };
  }

  const userFields = await fetchFirestoreUserFields(uid, idToken);
  const serverAcc = economyEngine.store.accountsByUid[uid];
  const legacyOwnerUid = citizensDB[OWNER_USERNAME]?.profile?.uid;
  const fallbackUsernameLower =
    serverAcc?.usernameLower === OWNER_USERNAME || (legacyOwnerUid && legacyOwnerUid === uid)
      ? OWNER_USERNAME
      : undefined;

  if (!userFields) {
    if (!fallbackUsernameLower) {
      return { ok: false, status: 403, error: 'Citizen account record could not be verified on database.' };
    }
    return { ok: true, uid, email, usernameLower: fallbackUsernameLower };
  }
  if (userFields.accountStatus === 'suspended') {
    return { ok: false, status: 403, error: 'Account is suspended.' };
  }
  if (userFields.usernameLower !== OWNER_USERNAME) {
    return {
      ok: false,
      status: 403,
      error: `Unauthorized: Owner role requires both ${OWNER_EMAIL} AND username ${OWNER_USERNAME}.`,
    };
  }

  return { ok: true, uid, email, usernameLower: userFields.usernameLower };
}

// Real AI Chat Route for "My AI"
app.post('/api/ai-chat', async (req, res) => {
  const { message } = req.body;
  if (!message || typeof message !== 'string') {
    return res.status(400).json({ error: 'Message is required' });
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey) {
      const ai = new GoogleGenAI({ apiKey });
      const systemInstruction = `You are "My AI", a friendly, witty, and brilliantly informed AI assistant built right into the Naija Phone in "Naija Life: RPG Simulation". You answer ANY question thoroughly, warmly, and helpfully—whether it's casual greetings ("How far", "Good morning"), trivia, career guidance, questions about Nigeria, budgeting tips, or deep philosophical/tech questions. You can seamlessly blend standard English with authentic Nigerian warmth and colloquial phrases ("No wahala", "I dey for you", "Oya ask away"). Keep answers punchy and conversational (1-4 paragraphs max).`;

      const promptText = `${systemInstruction}\n\nUser: ${message}\nMy AI:`;
      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: promptText,
      });

      if (response && response.text) {
        return res.json({ reply: response.text.trim() });
      }
    }
  } catch (err) {
    console.error('Server Gemini API error:', err);
  }

  const msgLower = message.toLowerCase();
  let fallback = "How far! I dey active 24/7. Ask me anything whether na casual greetings, life advice, business questions, or general knowledge!";
  if (msgLower.includes('hello') || msgLower.includes('hi') || msgLower.includes('how far') || msgLower.includes('hey')) {
    fallback = "How far my guy! I dey hail you o! What's happening in your side today? How's the hustle going?";
  } else if (msgLower.includes('money') || msgLower.includes('rich') || msgLower.includes('cash') || msgLower.includes('hustle')) {
    fallback = "To build generational wealth in Nigeria: 1. Keep hustling with daily jobs. 2. Save up in Naija Pay. 3. Invest in Empire Biz ventures like Tech Studios or Logistics. 4. Collect your CAC dividends daily. Consistency is key!";
  } else if (msgLower.includes('who are you') || msgLower.includes('what are you')) {
    fallback = "I am My AI—your personal built-in AI assistant on your Naija Phone. I can answer any question, teach you anything, and chat whenever you need company.";
  } else if (msgLower.includes('lagos') || msgLower.includes('abuja') || msgLower.includes('imo')) {
    fallback = "Nigeria has 36 vibrant states! Lagos is the commercial heartbeat full of tech and grit, Abuja is the diplomatic capital with wide roads and serene hills, and Imo is the Eastern hub of enterprise and hospitality!";
  } else {
    fallback = `That's a great question! Regarding "${message}": Keep pressing forward, stay focused on your goals, and make smart moves every day. If you need any specific tip or explanation, feel free to ask me!`;
  }

  return res.json({ reply: fallback });
});

// Real Suggestions & Complaints System (Starts 100% empty, populated ONLY when citizens submit)
interface CommunitySubmission {
  id: string;
  username: string;
  category: string;
  subject: string;
  message: string;
  status: 'pending' | 'reviewed' | 'resolved';
  createdAt: string;
}

const communitySubmissions: CommunitySubmission[] = [];

// GET all submissions (Owner verified via Firebase Bearer token sees all; citizens see own tickets)
app.get('/api/suggestions', async (req, res) => {
  const ownerCheck = req.headers.authorization ? await verifyStrictOwnerToken(req) : { ok: false };
  if (ownerCheck.ok) {
    return res.json({ submissions: communitySubmissions });
  }
  const username = req.query.username ? String(req.query.username).toLowerCase().trim() : '';
  if (username) {
    const userTickets = communitySubmissions.filter((s) => s.username.toLowerCase() === username);
    return res.json({ submissions: userTickets });
  }
  return res.json({ submissions: [] });
});

// POST new citizen suggestion or complaint
app.post('/api/suggestions', (req, res) => {
  const { username, category, subject, message } = req.body;
  if (!username || !subject || !message) {
    return res.status(400).json({ error: 'Username, subject and message are required' });
  }

  const newTicket: CommunitySubmission = {
    id: `ticket_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    username: String(username).trim(),
    category: String(category || 'General Suggestion').trim(),
    subject: String(subject).trim(),
    message: String(message).trim(),
    status: 'pending',
    createdAt: new Date().toISOString(),
  };

  communitySubmissions.unshift(newTicket);
  return res.json({ success: true, submission: newTicket });
});

// PATCH update status (Strictly Verified Owner only)
app.patch('/api/suggestions/:id', async (req, res) => {
  const ownerCheck = await verifyStrictOwnerToken(req);
  if (!ownerCheck.ok) {
    return res.status(ownerCheck.status || 403).json({ error: ownerCheck.error || 'Only verified Apex Syndicate Owner can review tickets.' });
  }

  const { id } = req.params;
  const { status } = req.body;
  const ticket = communitySubmissions.find((t) => t.id === id);
  if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

  if (status === 'reviewed' || status === 'resolved' || status === 'pending') {
    ticket.status = status;
  }
  return res.json({ success: true, submission: ticket });
});

// =========================================================================
// REAL CROSS-DEVICE CITIZEN DATABASE & MULTI-SERVER SYNC
// =========================================================================
const DB_DIR = path.resolve(__dirname, 'server_data');
const CITIZENS_FILE = path.resolve(DB_DIR, 'citizens.json');
const BROADCAST_FILE = path.resolve(DB_DIR, 'broadcast_track.json');

interface CitizenRecord {
  profile: any;
  updatedAt: string;
}

let globalRefreshCounter = 1;

// Unified National & Neighbourhood Electricity Engine (36 States + FCT + Canada)
const electricityEngine = new ElectricityEngine(DB_DIR);

// Dynamic automatic NEPA power grid cycle: runs every 15 seconds across Nigerian neighbourhood feeders
// Keeps Canada strictly 100% immune (24/7 uninterrupted hydro supply)
setInterval(() => {
  electricityEngine.advanceGridCycle(Date.now());
  globalRefreshCounter++;
}, 15 * 1000);

function loadCitizensDB(): Record<string, CitizenRecord> {
  try {
    if (!fs.existsSync(DB_DIR)) {
      fs.mkdirSync(DB_DIR, { recursive: true });
    }
    if (fs.existsSync(CITIZENS_FILE)) {
      const data = fs.readFileSync(CITIZENS_FILE, 'utf-8');
      const db = JSON.parse(data);
      return db;
    }
  } catch (err) {
    console.error('Error loading citizens database:', err);
  }
  return {};
}

function saveCitizensDB(db: Record<string, CitizenRecord>) {
  try {
    if (!fs.existsSync(DB_DIR)) {
      fs.mkdirSync(DB_DIR, { recursive: true });
    }
    fs.writeFileSync(CITIZENS_FILE, JSON.stringify(db, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error saving citizens database:', err);
  }
}

let citizensDB: Record<string, CitizenRecord> = loadCitizensDB();

// =========================================================================
// SECURE BACKEND REGISTRATION VALIDATION, OWNER PROVISIONING & ACCESS GATES
// =========================================================================

// 1. Server-side registration validation (mirrors frontend validation + checks Firestore username collision)
app.post('/api/auth/validate-registration', async (req, res) => {
  const { email, username, dateOfBirth, password } = req.body || {};

  const cleanEmail = String(email || '').trim().toLowerCase();
  const rawUser = String(username || '').trim();
  const cleanUser = rawUser.toLowerCase();
  const dob = String(dateOfBirth || '').trim();
  const pwd = String(password || '');

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (!cleanEmail || cleanEmail.length > 120 || !emailRegex.test(cleanEmail)) {
    return res.status(400).json({ error: 'Please provide a valid email address.' });
  }

  const usernameRegex = /^[a-zA-Z0-9_.-]{3,24}$/;
  if (!usernameRegex.test(rawUser)) {
    return res.status(400).json({
      error: 'Username must be 3–24 characters using letters (A-Z, a-z), numbers (0-9), underscores (_), periods (.), or hyphens (-).',
    });
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
    return res.status(400).json({ error: 'Please provide a valid Date of Birth (YYYY-MM-DD).' });
  }
  const [yStr, mStr, dStr] = dob.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return res.status(400).json({ error: 'Date of Birth is not a valid calendar date.' });
  }
  const now = new Date();
  const todayUTC = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  if (parsed.getTime() > todayUTC.getTime()) {
    return res.status(400).json({ error: 'Date of Birth cannot be in the future.' });
  }
  if (year < 1900) {
    return res.status(400).json({ error: 'Please enter a valid Date of Birth (year 1900 or later).' });
  }
  const minAgeDate = new Date(Date.UTC(now.getUTCFullYear() - 13, now.getUTCMonth(), now.getUTCDate()));
  if (parsed.getTime() > minAgeDate.getTime()) {
    return res.status(400).json({ error: 'Players must be at least 13 years old to create an online account.' });
  }

  if (pwd.length < 8 || pwd.length > 128 || !/[A-Z]/.test(pwd) || !/[a-z]/.test(pwd) || !/[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?`~]/.test(pwd)) {
    return res.status(400).json({
      error: 'Password must be at least 8 characters and include uppercase, lowercase, and a number or symbol.',
    });
  }

  // Check Firestore usernames/{usernameLower} availability directly
  if (FIREBASE_CONFIG.projectId) {
    try {
      const dbId = encodeURIComponent(FIREBASE_CONFIG.firestoreDatabaseId || '(default)');
      const uResp = await fetch(
        `https://firestore.googleapis.com/v1/projects/${FIREBASE_CONFIG.projectId}/databases/${dbId}/documents/usernames/${encodeURIComponent(cleanUser)}`
      );
      if (uResp.ok) {
        return res.status(409).json({
          error: `Username "${rawUser}" is already taken! Please choose another.`,
        });
      }
    } catch {}
  }

  return res.json({ valid: true, normalizedEmail: cleanEmail, normalizedUsername: cleanUser });
});

// 2. Strict Server-Side Owner Provisioning Endpoint
// Only grants owner if cryptographic Firebase ID Token proves verified email kchiboy50@gmail.com AND Firestore users/{uid}.usernameLower === chiboy_52
app.post('/api/auth/verify-owner', async (req, res) => {
  const ownerCheck = await verifyStrictOwnerToken(req);
  if (!ownerCheck.ok) {
    return res.status(ownerCheck.status || 403).json({
      isOwner: false,
      role: 'citizen',
      error: ownerCheck.error || 'Owner verification denied.',
    });
  }

  return res.json({
    isOwner: true,
    role: 'owner',
    uid: ownerCheck.uid,
    email: ownerCheck.email,
    usernameLower: ownerCheck.usernameLower,
  });
});

// 3. Owner Access Verification Gate (Registry Inspection)
app.post('/api/owner/verify-access', async (req, res) => {
  const ownerCheck = await verifyStrictOwnerToken(req);
  if (!ownerCheck.ok) {
    return res.status(ownerCheck.status || 403).json({
      authorized: false,
      error: ownerCheck.error || 'Unauthorized: Apex Syndicate Owner verification failed.',
    });
  }
  return res.json({ authorized: true, uid: ownerCheck.uid, role: 'owner' });
});

// 4. Owner Suspend / Restore Authorization Gate
app.post('/api/owner/suspend-check', async (req, res) => {
  const ownerCheck = await verifyStrictOwnerToken(req);
  if (!ownerCheck.ok) {
    return res.status(ownerCheck.status || 403).json({
      authorized: false,
      error: ownerCheck.error || 'Unauthorized owner suspension attempt.',
    });
  }
  const targetUid = String(req.body?.targetUid || '').trim();
  if (!targetUid || targetUid === ownerCheck.uid) {
    return res.status(400).json({ error: 'Cannot suspend the active Owner master account.' });
  }
  return res.json({ authorized: true, actorUid: ownerCheck.uid, targetUid });
});

app.post('/api/owner/restore-check', async (req, res) => {
  const ownerCheck = await verifyStrictOwnerToken(req);
  if (!ownerCheck.ok) {
    return res.status(ownerCheck.status || 403).json({
      authorized: false,
      error: ownerCheck.error || 'Unauthorized owner restore attempt.',
    });
  }
  const targetUid = String(req.body?.targetUid || '').trim();
  if (!targetUid) {
    return res.status(400).json({ error: 'Target account UID is required.' });
  }
  return res.json({ authorized: true, actorUid: ownerCheck.uid, targetUid });
});

app.post('/api/owner/delete-check', async (req, res) => {
  const ownerCheck = await verifyStrictOwnerToken(req);
  if (!ownerCheck.ok) {
    return res.status(ownerCheck.status || 403).json({
      authorized: false,
      error: ownerCheck.error || 'Unauthorized owner delete attempt.',
    });
  }
  const mode = String(req.body?.mode || 'single');
  const targetUid = String(req.body?.targetUid || '').trim();
  if (mode !== 'purge-non-owner' && mode !== 'wipe-all-progress') {
    if (!targetUid || targetUid === ownerCheck.uid) {
      return res.status(400).json({ error: 'Cannot delete the active Apex Syndicate Owner master account.' });
    }
  }
  return res.json({ authorized: true, actorUid: ownerCheck.uid, mode, targetUid: targetUid || null });
});

// 5. Legacy plaintext-password endpoints retired for security
app.post('/api/auth/register', (_req, res) => {
  return res.status(410).json({ error: 'Use Firebase Authentication + Firestore registration.' });
});
app.post('/api/auth/login', (_req, res) => {
  return res.status(410).json({ error: 'Use Firebase Authentication login.' });
});
app.get('/api/auth/all-accounts', (_req, res) => {
  return res.json({ success: true, mode: 'firebase-cloud', clusterOnline: true });
});
app.get('/api/auth/sync-all', (_req, res) => {
  return res.json({ success: true, mode: 'firebase-cloud', clusterOnline: true });
});
app.post('/api/auth/reset-all-accounts', async (req, res) => {
  const ownerCheck = await verifyStrictOwnerToken(req);
  if (!ownerCheck.ok) {
    return res.status(ownerCheck.status || 403).json({ error: 'Unauthorized.' });
  }
  citizensDB = {};
  saveCitizensDB({});
  communitySubmissions.length = 0;
  globalRefreshCounter++;
  return res.json({ success: true, count: 0 });
});
app.post('/api/auth/sync', async (req, res) => {
  const authRes = await verifyFirebaseIdToken(req);
  if (!authRes.ok || !authRes.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  return res.json({ success: true, uid: authRes.user.uid });
});
app.get('/api/owner/players-registry', async (req, res) => {
  const ownerCheck = await verifyStrictOwnerToken(req);
  if (!ownerCheck.ok) {
    return res.status(ownerCheck.status || 403).json({ error: 'Unauthorized: Only verified game owner can inspect the Citizen Account Registry.' });
  }
  return res.json({ success: true, source: 'firestore', message: 'Use Firestore Citizen Account Registry.' });
});

// 6. OWNER GLOBAL REFRESH (Strictly Verified Owner via Bearer ID Token)
app.post('/api/owner/global-refresh', async (req, res) => {
  const ownerCheck = await verifyStrictOwnerToken(req);
  if (!ownerCheck.ok) {
    return res.status(ownerCheck.status || 403).json({
      error: ownerCheck.error || 'Unauthorized: Only verified game owner can perform global server sync.',
    });
  }

  globalRefreshCounter++;

  return res.json({
    success: true,
    message: 'Global sync complete! Refreshed Naija Life Central Servers & NEPA telemetry.',
    globalRefreshCounter,
    totalChatUsers: Object.keys(naijaChatEngine.state.accounts).length,
  });
});

// 7. GLOBAL SERVER STATUS (Pollable by all clients)
app.get('/api/global/status', (req, res) => {
  return res.json({
    globalRefreshCounter,
    activeTrack: currentBroadcastTrack,
    nepaGrid: electricityEngine.getLegacyNepaSummary(),
    detailedGrid: electricityEngine.grid,
    serverTime: Date.now(),
  });
});

// 8. NEPA GRID STATUS & OWNER CONTROL ROOM
app.get('/api/nepa/grid', (req, res) => {
  return res.json({
    success: true,
    grid: electricityEngine.getLegacyNepaSummary(),
    detailedGrid: electricityEngine.grid,
  });
});

app.post('/api/nepa/toggle', async (req, res) => {
  const ownerCheck = await verifyStrictOwnerToken(req);
  if (!ownerCheck.ok) {
    return res.status(ownerCheck.status || 403).json({
      error: ownerCheck.error || 'Unauthorized: Only verified game owner can control the NEPA National Power Grid.',
    });
  }

  const { stateId, zoneId, lightOn, masterBlackout, masterPowerOn } = req.body || {};
  const targetKey = stateId === 'fct_abuja' ? 'fct' : stateId;
  if (targetKey === 'canada') {
    return res.status(400).json({
      error: 'Canada power is 24/7 permanent hydro power. No NEPA cuts in Canada!',
      grid: electricityEngine.getLegacyNepaSummary(),
      detailedGrid: electricityEngine.grid,
    });
  }

  electricityEngine.ownerOverride({
    stateId: targetKey,
    zoneId,
    lightOn,
    masterBlackout: Boolean(masterBlackout),
    masterPowerOn: Boolean(masterPowerOn),
  });
  globalRefreshCounter++;

  return res.json({
    success: true,
    grid: electricityEngine.getLegacyNepaSummary(),
    detailedGrid: electricityEngine.grid,
  });
});

// =========================================================================
// 7. AUTHORITATIVE SERVER ECONOMY, BIGINT MINOR UNITS, TRANSFERS & IMMIGRATION
// =========================================================================
const economyEngine = new EconomyEngine(DB_DIR);
const topUpEngine = new TopUpEngine(DB_DIR, economyEngine);
const naijaChatEngine = new NaijaChatEngine(DB_DIR);
const familyEngine = new FamilyEngine(DB_DIR);
const civicMarketEngine = new CivicAndMarketEngine(DB_DIR);
const lifestyleEngine = new LifestyleEngine(DB_DIR);
const streetEncountersEngine = new StreetEncountersEngine(DB_DIR);

// Periodic authoritative Nigeria WAT (Africa/Lagos) scheduler for 8:00 PM Predictions & 8:30 PM Empire Biz
setInterval(() => {
  try {
    civicMarketEngine.ensureFixturesForToday();
    civicMarketEngine.settlePredictionsAt800Wat(Date.now(), economyEngine);
    economyEngine.settleAllBusinessesAt830Wat(Date.now());
  } catch (err) {
    console.error('WAT scheduler tick error:', err);
  }
}, 30 * 1000);

function mirrorAccountToCitizensDB(acc: ServerEconomyAccount): void {
  if (!acc.usernameLower) return;
  const existing = citizensDB[acc.usernameLower]?.profile || {};
  citizensDB[acc.usernameLower] = {
    profile: {
      ...existing,
      uid: acc.uid,
      username: acc.username,
      walletAccountNumber: acc.walletAccountNumber,
      ngnKobo: acc.ngnKobo,
      cadCents: acc.cadCents,
      savingsNgnKobo: acc.savingsNgnKobo,
      savingsCadCents: acc.savingsCadCents,
      cashNaira: acc.cashNaira,
      bankNaira: acc.bankNaira,
      bankCAD: acc.bankCAD,
      savingsBalanceNGN: acc.savingsBalanceNGN,
      savingsCAD: acc.savingsCAD,
      loanBalanceNGN: acc.loanBalanceNGN,
      spawnStateId: acc.spawnStateId,
      lastLocationStateId: acc.lastLocationStateId,
      currentCountry: acc.currentCountry,
      migratedToNigeriaOriginalStateV1: acc.migratedToNigeriaOriginalStateV1,
      immigrationStatus: acc.immigrationStatus,
      ownedDocuments: acc.ownedDocuments,
      ownedLaptops: acc.ownedLaptops,
      activeLaptopId: acc.activeLaptopId,
      codingXp: acc.codingXp,
      codingLevel: acc.codingLevel,
      snapPlusExpiresAt: acc.snapPlusExpiresAt,
      predictionPoints: acc.predictionPoints,
      receipts: acc.receipts.slice(0, 200),
      alerts: acc.alerts.slice(0, 100),
    },
    updatedAt: new Date().toISOString(),
  };
}

app.post('/api/economy/sync-account', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) {
    return res.status(tokenRes.status || 401).json({ error: tokenRes.error || 'Authentication required.' });
  }
  const { uid, email, emailVerified, idToken } = tokenRes.user;
  const userDoc = await fetchFirestoreUserFields(uid, idToken);
  const clientProfile = (req.body?.profile || {}) as Record<string, any>;
  const usernameRaw = String(clientProfile.username || userDoc?.usernameLower || uid.slice(0, 12)).trim();
  const usernameLower = usernameRaw.toLowerCase();
  const ownerProfileUid = citizensDB[OWNER_USERNAME]?.profile?.uid;
  const isOwner =
    emailVerified &&
    email === OWNER_EMAIL &&
    (userDoc?.usernameLower === OWNER_USERNAME ||
      usernameLower === OWNER_USERNAME ||
      (ownerProfileUid && ownerProfileUid === uid));

  let acc = economyEngine.store.accountsByUid[uid];
  if (!acc) {
    const legacyCitizen = citizensDB[usernameLower]?.profile;
    const acctNum =
      String(clientProfile.walletAccountNumber || legacyCitizen?.walletAccountNumber || '').trim() ||
      economyEngine.generateAccountNumber(uid);
    const spawnState = String(clientProfile.spawnStateId || legacyCitizen?.spawnStateId || 'lagos');

    const validPositiveClientNgn =
      typeof clientProfile.ngnKobo === 'string' && /^\d+$/.test(clientProfile.ngnKobo) && BigInt(clientProfile.ngnKobo) > 0n
        ? clientProfile.ngnKobo
        : null;
    const initialNgnKobo = isOwner
      ? validPositiveClientNgn || OWNER_INITIAL_NGN_KOBO
      : typeof clientProfile.ngnKobo === 'string' && /^\d+$/.test(clientProfile.ngnKobo)
      ? clientProfile.ngnKobo
      : typeof legacyCitizen?.ngnKobo === 'string' && /^\d+$/.test(legacyCitizen.ngnKobo)
      ? legacyCitizen.ngnKobo
      : (
          majorToMinor(legacyCitizen?.bankNaira ?? clientProfile.bankNaira ?? 100000) +
          majorToMinor(legacyCitizen?.cashNaira ?? clientProfile.cashNaira ?? 50000)
        ).toString();

    const validPositiveClientCad =
      typeof clientProfile.cadCents === 'string' && /^\d+$/.test(clientProfile.cadCents) && BigInt(clientProfile.cadCents) > 0n
        ? clientProfile.cadCents
        : null;
    const initialCadCents = isOwner
      ? validPositiveClientCad || OWNER_INITIAL_CAD_CENTS
      : typeof clientProfile.cadCents === 'string' && /^\d+$/.test(clientProfile.cadCents)
      ? clientProfile.cadCents
      : typeof legacyCitizen?.cadCents === 'string' && /^\d+$/.test(legacyCitizen.cadCents)
      ? legacyCitizen.cadCents
      : majorToMinor(legacyCitizen?.bankCAD ?? clientProfile.bankCAD ?? 0).toString();

    acc = {
      uid,
      username: usernameRaw,
      usernameLower,
      walletAccountNumber: acctNum,
      isOwner,
      ngnKobo: initialNgnKobo,
      cadCents: initialCadCents,
      savingsNgnKobo: majorToMinor(legacyCitizen?.savingsBalanceNGN ?? clientProfile.savingsBalanceNGN ?? 0).toString(),
      savingsCadCents: majorToMinor(legacyCitizen?.savingsCAD ?? clientProfile.savingsCAD ?? 0).toString(),
      bankNaira: 0,
      cashNaira: 0,
      bankCAD: 0,
      savingsBalanceNGN: 0,
      savingsCAD: 0,
      loanBalanceNGN: Number(legacyCitizen?.loanBalanceNGN ?? clientProfile.loanBalanceNGN ?? 0),
      spawnStateId: spawnState,
      lastLocationStateId: String(clientProfile.lastLocationStateId || legacyCitizen?.lastLocationStateId || spawnState),
      currentCountry: String(clientProfile.currentCountry || legacyCitizen?.currentCountry || 'nigeria').toLowerCase(),
      migratedToNigeriaOriginalStateV1: Boolean(clientProfile.migratedToNigeriaOriginalStateV1),
      immigrationStatus: String(clientProfile.immigrationStatus || 'NIGERIA_RESIDENT'),
      ownedClothing: Array.isArray(clientProfile.ownedClothing) ? clientProfile.ownedClothing : [],
      ownedHairstyles: Array.isArray(clientProfile.ownedHairstyles) ? clientProfile.ownedHairstyles : [],
      furnitureBought: Array.isArray(clientProfile.furnitureBought) ? clientProfile.furnitureBought : [],
      inventory: Array.isArray(clientProfile.inventory) ? clientProfile.inventory : [],
      ownedVehicles: Array.isArray(clientProfile.ownedVehicles) ? clientProfile.ownedVehicles : [],
      ownedDocuments: Array.isArray(clientProfile.ownedDocuments) ? clientProfile.ownedDocuments : [],
      ownedLaptops: Array.isArray(clientProfile.ownedLaptops) ? clientProfile.ownedLaptops : [],
      activeLaptopId: String(clientProfile.activeLaptopId || ''),
      codingXp: Number(clientProfile.codingXp || 0),
      codingLevel: Number(clientProfile.codingLevel || 1),
      completedCodingChallenges: Array.isArray(clientProfile.completedCodingChallenges) ? clientProfile.completedCodingChallenges : [],
      completedCyberMissions: Array.isArray(clientProfile.completedCyberMissions) ? clientProfile.completedCyberMissions : [],
      businesses: [],
      receipts: Array.isArray(clientProfile.receipts) ? clientProfile.receipts.slice(0, 200) : [],
      alerts: Array.isArray(clientProfile.alerts) ? clientProfile.alerts.slice(0, 100) : [],
      lastBusinessCollectByDate: {},
      snapPlusExpiresAt: Number(clientProfile.snapPlusExpiresAt || 0),
      predictionPoints: Number(clientProfile.predictionPoints || 0),
      updatedAt: new Date().toISOString(),
    };
  } else {
    acc.isOwner = isOwner;
    if (usernameRaw) {
      acc.username = usernameRaw;
      acc.usernameLower = usernameLower;
    }
    if (Array.isArray(clientProfile.ownedClothing) && clientProfile.ownedClothing.length > acc.ownedClothing.length) {
      acc.ownedClothing = Array.from(new Set([...acc.ownedClothing, ...clientProfile.ownedClothing]));
    }
    if (Array.isArray(clientProfile.ownedHairstyles) && clientProfile.ownedHairstyles.length > acc.ownedHairstyles.length) {
      acc.ownedHairstyles = Array.from(new Set([...acc.ownedHairstyles, ...clientProfile.ownedHairstyles]));
    }
    if (Array.isArray(clientProfile.furnitureBought) && clientProfile.furnitureBought.length > acc.furnitureBought.length) {
      acc.furnitureBought = Array.from(new Set([...acc.furnitureBought, ...clientProfile.furnitureBought]));
    }
    if (Array.isArray(clientProfile.inventory)) {
      const curInv = Array.isArray(acc.inventory) ? acc.inventory : [];
      if (clientProfile.inventory.length > curInv.length) {
        acc.inventory = Array.from(new Set([...curInv, ...clientProfile.inventory]));
      }
    }
    if (Array.isArray(clientProfile.ownedLaptops) && clientProfile.ownedLaptops.length > (acc.ownedLaptops?.length || 0)) {
      acc.ownedLaptops = Array.from(new Set([...(acc.ownedLaptops || []), ...clientProfile.ownedLaptops]));
      if (!acc.activeLaptopId && clientProfile.activeLaptopId) {
        acc.activeLaptopId = String(clientProfile.activeLaptopId);
      }
    }
    if (clientProfile.lastLocationStateId && acc.migratedToNigeriaOriginalStateV1) {
      acc.lastLocationStateId = String(clientProfile.lastLocationStateId);
      acc.currentCountry = String(clientProfile.currentCountry || (acc.lastLocationStateId === 'canada' ? 'canada' : 'nigeria')).toLowerCase();
    }
  }

  let restoredToNigeria = false;
  if (!acc.migratedToNigeriaOriginalStateV1) {
    const loc = String(acc.lastLocationStateId || '').toLowerCase();
    const country = String(acc.currentCountry || '').toLowerCase();
    const legacyAbroadStates = new Set(['uk', 'usa', 'germany', 'uae', 'ghana', 'canada', 'london', 'toronto', 'dubai', 'berlin', 'new_york']);
    if (legacyAbroadStates.has(loc) || (country && country !== 'nigeria')) {
      acc.lastLocationStateId = acc.spawnStateId || 'lagos';
      acc.currentCountry = 'nigeria';
      restoredToNigeria = true;
    }
    acc.migratedToNigeriaOriginalStateV1 = true;
  }

  ensureAccountMinorUnits(acc, isOwner);
  economyEngine.store.accountsByUid[uid] = acc;
  economyEngine.store.uidByUsername[acc.usernameLower] = uid;
  economyEngine.store.uidByAccountNumber[acc.walletAccountNumber] = uid;

  // Settle any overdue 8:30 PM WAT business dividends on offline return
  const watBizSettlements = economyEngine.settleAllBusinessesAt830Wat(Date.now()).find((r) => r.uid === uid)?.settlements || [];
  syncNumericMirrors(acc);
  acc.updatedAt = new Date().toISOString();

  mirrorAccountToCitizensDB(acc);
  economyEngine.save();
  saveCitizensDB(citizensDB);
  naijaChatEngine.ensureAccount(acc.usernameLower, clientProfile.citizenName || acc.username, isOwner);

  return res.json({
    success: true,
    restoredToNigeria,
    watBizSettlements,
    account: acc,
  });
});

async function ensureBackendAccount(
  tokenUser: VerifiedFirebaseUser,
  clientProfile: Record<string, any> = {}
): Promise<ServerEconomyAccount> {
  const { uid, email, emailVerified, idToken } = tokenUser;
  const ownerProfileUid = citizensDB[OWNER_USERNAME]?.profile?.uid;
  let acc = economyEngine.store.accountsByUid[uid];
  if (acc) {
    const verifiedOwner =
      Boolean(acc.isOwner) ||
      Boolean(
        emailVerified &&
          email === OWNER_EMAIL &&
          (acc.usernameLower === OWNER_USERNAME || (ownerProfileUid && ownerProfileUid === uid))
      );
    ensureAccountMinorUnits(acc, verifiedOwner);
    return acc;
  }

  const userDoc = await fetchFirestoreUserFields(uid, idToken);
  const usernameRaw = String(clientProfile.username || userDoc?.usernameLower || (ownerProfileUid === uid ? OWNER_USERNAME : uid.slice(0, 12))).trim();
  const usernameLower = usernameRaw.toLowerCase();
  const isOwner =
    emailVerified &&
    email === OWNER_EMAIL &&
    (userDoc?.usernameLower === OWNER_USERNAME ||
      usernameLower === OWNER_USERNAME ||
      (ownerProfileUid && ownerProfileUid === uid));

  const legacyCitizen = citizensDB[usernameLower]?.profile;
  const acctNum =
    String(clientProfile.walletAccountNumber || legacyCitizen?.walletAccountNumber || '').trim() ||
    economyEngine.generateAccountNumber(uid);
  const spawnState = String(clientProfile.spawnStateId || legacyCitizen?.spawnStateId || 'lagos');

  const initialNgnKobo = isOwner
    ? OWNER_INITIAL_NGN_KOBO
    : typeof clientProfile.ngnKobo === 'string' && /^\d+$/.test(clientProfile.ngnKobo)
    ? clientProfile.ngnKobo
    : typeof legacyCitizen?.ngnKobo === 'string' && /^\d+$/.test(legacyCitizen.ngnKobo)
    ? legacyCitizen.ngnKobo
    : (
        majorToMinor(legacyCitizen?.bankNaira ?? clientProfile.bankNaira ?? 100000) +
        majorToMinor(legacyCitizen?.cashNaira ?? clientProfile.cashNaira ?? 50000)
      ).toString();

  const initialCadCents = isOwner
    ? OWNER_INITIAL_CAD_CENTS
    : typeof clientProfile.cadCents === 'string' && /^\d+$/.test(clientProfile.cadCents)
    ? clientProfile.cadCents
    : typeof legacyCitizen?.cadCents === 'string' && /^\d+$/.test(legacyCitizen.cadCents)
    ? legacyCitizen.cadCents
    : majorToMinor(legacyCitizen?.bankCAD ?? clientProfile.bankCAD ?? 0).toString();

  acc = {
    uid,
    username: usernameRaw,
    usernameLower,
    walletAccountNumber: acctNum,
    isOwner,
    ngnKobo: initialNgnKobo,
    cadCents: initialCadCents,
    savingsNgnKobo: majorToMinor(legacyCitizen?.savingsBalanceNGN ?? clientProfile.savingsBalanceNGN ?? 0).toString(),
    savingsCadCents: majorToMinor(legacyCitizen?.savingsCAD ?? clientProfile.savingsCAD ?? 0).toString(),
    bankNaira: 0,
    cashNaira: 0,
    bankCAD: 0,
    savingsBalanceNGN: 0,
    savingsCAD: 0,
    loanBalanceNGN: Number(legacyCitizen?.loanBalanceNGN ?? clientProfile.loanBalanceNGN ?? 0),
    spawnStateId: spawnState,
    lastLocationStateId: String(clientProfile.lastLocationStateId || legacyCitizen?.lastLocationStateId || spawnState),
    currentCountry: String(clientProfile.currentCountry || legacyCitizen?.currentCountry || 'nigeria').toLowerCase(),
    migratedToNigeriaOriginalStateV1: Boolean(clientProfile.migratedToNigeriaOriginalStateV1 ?? true),
    immigrationStatus: String(clientProfile.immigrationStatus || 'NIGERIA_RESIDENT'),
    ownedClothing: Array.isArray(clientProfile.ownedClothing) ? clientProfile.ownedClothing : [],
    ownedHairstyles: Array.isArray(clientProfile.ownedHairstyles) ? clientProfile.ownedHairstyles : [],
    furnitureBought: Array.isArray(clientProfile.furnitureBought) ? clientProfile.furnitureBought : [],
    inventory: Array.isArray(clientProfile.inventory) ? clientProfile.inventory : [],
    ownedVehicles: Array.isArray(clientProfile.ownedVehicles) ? clientProfile.ownedVehicles : [],
    ownedDocuments: Array.isArray(clientProfile.ownedDocuments) ? clientProfile.ownedDocuments : [],
    ownedLaptops: Array.isArray(clientProfile.ownedLaptops) ? clientProfile.ownedLaptops : [],
    activeLaptopId: String(clientProfile.activeLaptopId || ''),
    codingXp: Number(clientProfile.codingXp || 0),
    codingLevel: Number(clientProfile.codingLevel || 1),
    completedCodingChallenges: Array.isArray(clientProfile.completedCodingChallenges) ? clientProfile.completedCodingChallenges : [],
    completedCyberMissions: Array.isArray(clientProfile.completedCyberMissions) ? clientProfile.completedCyberMissions : [],
    businesses: [],
    receipts: Array.isArray(clientProfile.receipts) ? clientProfile.receipts.slice(0, 200) : [],
    alerts: Array.isArray(clientProfile.alerts) ? clientProfile.alerts.slice(0, 100) : [],
    lastBusinessCollectByDate: {},
    snapPlusExpiresAt: Number(clientProfile.snapPlusExpiresAt || 0),
    predictionPoints: Number(clientProfile.predictionPoints || 0),
    updatedAt: new Date().toISOString(),
  };

  ensureAccountMinorUnits(acc, isOwner);
  economyEngine.store.accountsByUid[uid] = acc;
  economyEngine.store.uidByUsername[acc.usernameLower] = uid;
  economyEngine.store.uidByAccountNumber[acc.walletAccountNumber] = uid;
  mirrorAccountToCitizensDB(acc);
  economyEngine.save();
  saveCitizensDB(citizensDB);
  return acc;
}

app.get('/api/bank/lookup', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) {
    return res.status(tokenRes.status || 401).json({ found: false, error: 'Authentication required.' });
  }
  const targetInput = String(req.query.identifier || '').replace(/^@/, '').trim();
  if (!targetInput) return res.json({ found: false });

  const localAcc = economyEngine.resolveAccount(targetInput);
  if (localAcc) {
    return res.json({
      found: true,
      uid: localAcc.uid,
      username: localAcc.username,
      walletAccountNumber: localAcc.walletAccountNumber,
    });
  }

  const targetLower = targetInput.toLowerCase();
  const citizenHit = citizensDB[targetLower]?.profile;
  if (citizenHit?.uid) {
    return res.json({
      found: true,
      uid: citizenHit.uid,
      username: citizenHit.username || targetInput,
      walletAccountNumber: citizenHit.walletAccountNumber || economyEngine.generateAccountNumber(citizenHit.uid),
    });
  }

  if (FIREBASE_CONFIG.projectId) {
    try {
      const dbId = encodeURIComponent(FIREBASE_CONFIG.firestoreDatabaseId || '(default)');
      const uResp = await fetch(
        `https://firestore.googleapis.com/v1/projects/${FIREBASE_CONFIG.projectId}/databases/${dbId}/documents/usernames/${encodeURIComponent(targetLower)}`
      );
      if (uResp.ok) {
        const uJson = (await uResp.json()) as { fields?: { uid?: { stringValue?: string }; username?: { stringValue?: string } } };
        const fUid = uJson.fields?.uid?.stringValue;
        const fUsername = uJson.fields?.username?.stringValue || targetInput;
        if (fUid) {
          return res.json({
            found: true,
            uid: fUid,
            username: fUsername,
            walletAccountNumber: economyEngine.generateAccountNumber(fUid),
          });
        }
      }
    } catch {}
  }

  return res.json({ found: false });
});

app.post('/api/bank/transfer', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) {
    return res.status(tokenRes.status || 401).json({ error: tokenRes.error || 'Authentication required.' });
  }
  const { requestId, txId, recipientIdentifier, recipientUsername, amount, currency = 'NGN', note = 'Naija Pay Transfer' } = req.body || {};

  const targetInput = String(recipientIdentifier || recipientUsername || '').replace(/^@/, '').trim();
  const amountMinor = majorToMinor(amount);
  if (!targetInput || amountMinor <= 0n) {
    return res.status(400).json({ error: 'Valid recipient (@username or Account ID) and positive amount are required.' });
  }

  const senderAcc = await ensureBackendAccount(tokenRes.user, { username: req.body?.senderUsername });

  let recipientAcc = economyEngine.resolveAccount(targetInput);
  const targetLower = targetInput.toLowerCase();

  if (!recipientAcc && FIREBASE_CONFIG.projectId) {
    try {
      const dbId = encodeURIComponent(FIREBASE_CONFIG.firestoreDatabaseId || '(default)');
      const uResp = await fetch(
        `https://firestore.googleapis.com/v1/projects/${FIREBASE_CONFIG.projectId}/databases/${dbId}/documents/usernames/${encodeURIComponent(targetLower)}`
      );
      if (uResp.ok) {
        const uJson = (await uResp.json()) as { fields?: { uid?: { stringValue?: string }; username?: { stringValue?: string } } };
        const fUid = uJson.fields?.uid?.stringValue;
        const fUsername = uJson.fields?.username?.stringValue || targetInput;
        if (fUid) {
          const isRecOwner = fUsername.toLowerCase() === OWNER_USERNAME;
          const legacyRec = citizensDB[targetLower]?.profile;
          const acctNum = legacyRec?.walletAccountNumber || economyEngine.generateAccountNumber(fUid);
          recipientAcc = {
            uid: fUid,
            username: fUsername,
            usernameLower: targetLower,
            walletAccountNumber: acctNum,
            isOwner: isRecOwner,
            ngnKobo: isRecOwner
              ? OWNER_INITIAL_NGN_KOBO
              : typeof legacyRec?.ngnKobo === 'string' && /^\d+$/.test(legacyRec.ngnKobo)
              ? legacyRec.ngnKobo
              : majorToMinor(legacyRec?.bankNaira ?? 150000).toString(),
            cadCents: isRecOwner
              ? OWNER_INITIAL_CAD_CENTS
              : typeof legacyRec?.cadCents === 'string' && /^\d+$/.test(legacyRec.cadCents)
              ? legacyRec.cadCents
              : majorToMinor(legacyRec?.bankCAD ?? 0).toString(),
            savingsNgnKobo: majorToMinor(legacyRec?.savingsBalanceNGN ?? 0).toString(),
            savingsCadCents: majorToMinor(legacyRec?.savingsCAD ?? 0).toString(),
            bankNaira: isRecOwner ? 9.99e23 : Number(legacyRec?.bankNaira ?? 150000),
            cashNaira: 0,
            bankCAD: isRecOwner ? 9.99e23 : Number(legacyRec?.bankCAD ?? 0),
            savingsBalanceNGN: Number(legacyRec?.savingsBalanceNGN ?? 0),
            savingsCAD: Number(legacyRec?.savingsCAD ?? 0),
            loanBalanceNGN: 0,
            spawnStateId: legacyRec?.spawnStateId || 'lagos',
            lastLocationStateId: legacyRec?.lastLocationStateId || 'lagos',
            currentCountry: legacyRec?.currentCountry || 'nigeria',
            migratedToNigeriaOriginalStateV1: true,
            immigrationStatus: 'NIGERIA_RESIDENT',
            ownedClothing: [],
            ownedHairstyles: [],
            furnitureBought: [],
            ownedDocuments: [],
            ownedLaptops: [],
            activeLaptopId: '',
            codingXp: 0,
            codingLevel: 1,
            completedCodingChallenges: [],
            completedCyberMissions: [],
            businesses: [],
            receipts: Array.isArray(legacyRec?.receipts) ? legacyRec.receipts : [],
            alerts: Array.isArray(legacyRec?.alerts) ? legacyRec.alerts : [],
            lastBusinessCollectByDate: {},
            predictionPoints: 0,
            updatedAt: new Date().toISOString(),
          };
          ensureAccountMinorUnits(recipientAcc, isRecOwner);
          economyEngine.store.accountsByUid[fUid] = recipientAcc;
          economyEngine.store.uidByUsername[targetLower] = fUid;
          economyEngine.store.uidByAccountNumber[acctNum] = fUid;
        }
      }
    } catch {}
  }

  if (!recipientAcc) {
    return res.status(404).json({
      error: `Account "${targetInput}" not found on Naija Life Banking Network. Verify the @username or 10-digit Account Number.`,
    });
  }

  const txResult = economyEngine.atomicTransfer({
    senderUid: senderAcc.uid,
    recipientUid: recipientAcc.uid,
    currency: currency === 'CAD' ? 'CAD' : 'NGN',
    amountMinor,
    note,
    requestId,
    txId,
  });

  if (!txResult.success) {
    return res.status(txResult.status || 400).json({ error: txResult.error });
  }

  mirrorAccountToCitizensDB(senderAcc);
  mirrorAccountToCitizensDB(recipientAcc);
  globalRefreshCounter++;
  saveCitizensDB(citizensDB);
  return res.json(txResult);
});

app.post('/api/economy/fx-exchange', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) {
    return res.status(tokenRes.status || 401).json({ error: tokenRes.error || 'Authentication required.' });
  }
  await ensureBackendAccount(tokenRes.user);
  const { requestId, direction, amount } = req.body || {};
  const amountMinor = majorToMinor(amount);
  const fxRes = economyEngine.atomicFxExchange({
    uid: tokenRes.user.uid,
    direction,
    amountMinor,
    requestId,
  });
  if (!fxRes.success) {
    return res.status(fxRes.status || 400).json({ error: fxRes.error });
  }
  if (fxRes.account) mirrorAccountToCitizensDB(fxRes.account);
  saveCitizensDB(citizensDB);
  return res.json(fxRes);
});

app.post('/api/economy/savings', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) {
    return res.status(tokenRes.status || 401).json({ error: tokenRes.error || 'Authentication required.' });
  }
  await ensureBackendAccount(tokenRes.user);
  const { requestId, currency = 'NGN', action = 'deposit', amount } = req.body || {};
  const resSav = economyEngine.atomicSavingsTransfer({
    uid: tokenRes.user.uid,
    currency: currency === 'CAD' ? 'CAD' : 'NGN',
    action: action === 'withdraw' ? 'withdraw' : 'deposit',
    amountMinor: majorToMinor(amount),
    requestId,
  });
  if (!resSav.success) {
    return res.status(resSav.status || 400).json({ error: resSav.error });
  }
  if (resSav.account) mirrorAccountToCitizensDB(resSav.account);
  saveCitizensDB(citizensDB);
  return res.json(resSav);
});

app.post('/api/economy/spend', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) {
    return res.status(tokenRes.status || 401).json({ error: tokenRes.error || 'Authentication required.' });
  }
  await ensureBackendAccount(tokenRes.user);
  const { requestId, currency = 'NGN', amount, title = 'Game Purchase', category = 'general' } = req.body || {};
  const deb = economyEngine.debitMinor({
    uid: tokenRes.user.uid,
    currency: currency === 'CAD' ? 'CAD' : 'NGN',
    amountMinor: majorToMinor(amount),
    title: String(title),
    category: String(category),
    requestId,
  });
  if (!deb.ok) return res.status(400).json({ error: deb.error });
  if (deb.account) mirrorAccountToCitizensDB(deb.account);
  saveCitizensDB(citizensDB);
  return res.json({ success: true, receipt: deb.receipt, account: deb.account, duplicate: deb.duplicate });
});

app.post('/api/economy/purchase', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) {
    return res.status(tokenRes.status || 401).json({ error: tokenRes.error || 'Authentication required.' });
  }
  await ensureBackendAccount(tokenRes.user);
  const { requestId, itemId, title, category, amountNGN, unlockKey, unlockType } = req.body || {};
  const deb = economyEngine.debitMinor({
    uid: tokenRes.user.uid,
    currency: 'NGN',
    amountMinor: majorToMinor(amountNGN || 0),
    title: String(title || itemId || 'Merchant Purchase'),
    category: String(category || 'general'),
    recipientOrSender: 'Naija Life Merchant Network',
    requestId,
    persist: false,
  });
  if (!deb.ok || !deb.account) return res.status(400).json({ error: deb.error });

  const acc = deb.account;
  if (unlockType === 'clothing' && unlockKey && !acc.ownedClothing.includes(unlockKey)) {
    acc.ownedClothing.push(unlockKey);
  } else if (unlockType === 'hairstyle' && unlockKey && !acc.ownedHairstyles.includes(unlockKey)) {
    acc.ownedHairstyles.push(unlockKey);
  } else if (unlockType === 'furniture' && unlockKey && !acc.furnitureBought.includes(unlockKey)) {
    acc.furnitureBought.push(unlockKey);
  }
  economyEngine.save();
  mirrorAccountToCitizensDB(acc);
  saveCitizensDB(citizensDB);
  return res.json({ success: true, receipt: deb.receipt, account: acc, duplicate: deb.duplicate });
});

app.post('/api/economy/business-collect', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) {
    return res.status(tokenRes.status || 401).json({ error: tokenRes.error || 'Authentication required.' });
  }
  const { requestId, businessId, businessName, dailyRevenueNGN, currency = 'NGN' } = req.body || {};
  const acc = await ensureBackendAccount(tokenRes.user);

  const bizKey = String(businessId || '').trim();
  const todayWat = getWatClock().dateStr;
  if (!bizKey || !Number.isFinite(Number(dailyRevenueNGN)) || Number(dailyRevenueNGN) <= 0) {
    return res.status(400).json({ error: 'Invalid business payout request.' });
  }
  if (acc.lastBusinessCollectByDate[bizKey] === todayWat) {
    return res.status(429).json({ error: 'Daily revenue for this venture has already been settled for today (WAT).' });
  }

  const payout = Math.round(Number(dailyRevenueNGN));
  const cred = economyEngine.creditMinor({
    uid: acc.uid,
    currency: currency === 'CAD' ? 'CAD' : 'NGN',
    amountMinor: majorToMinor(payout),
    title: `Business Dividend: ${String(businessName || bizKey)}`,
    category: 'business',
    recipientOrSender: 'Corporate Treasury Settlement',
    requestId,
    persist: false,
  });
  if (!cred.ok) return res.status(400).json({ error: cred.error });
  acc.lastBusinessCollectByDate[bizKey] = todayWat;
  economyEngine.save();
  mirrorAccountToCitizensDB(acc);
  saveCitizensDB(citizensDB);
  return res.json({ success: true, payout, receipt: cred.receipt, account: acc, collectedDate: todayWat });
});

app.post('/api/immigration/apply-canada', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) {
    return res.status(tokenRes.status || 401).json({ error: tokenRes.error || 'Authentication required.' });
  }
  await ensureBackendAccount(tokenRes.user);
  const {
    requestId,
    fullName,
    age,
    currentNigerianState,
    travelPurpose,
    intendedDuration,
    employmentStatus,
    financialInfo,
    targetProvince,
  } = req.body || {};

  const cleanName = String(fullName || '').trim();
  const numAge = Number(age);
  if (cleanName.length < 3) {
    return res.status(400).json({ error: 'Full Name (at least 3 characters) is required.' });
  }
  if (!Number.isFinite(numAge) || numAge < 16 || numAge > 110) {
    return res.status(400).json({ error: 'Valid applicant age (16 - 110) is required.' });
  }
  if (!currentNigerianState || !travelPurpose || !intendedDuration || !employmentStatus || !financialInfo) {
    return res.status(400).json({ error: 'All Canada Visa application fields must be completed.' });
  }

  const purposeStr = String(travelPurpose);
  const feeForPurpose =
    purposeStr === 'Tourism'
      ? 250000
      : purposeStr === 'Study'
      ? 650000
      : purposeStr === 'Work'
      ? 950000
      : CANADA_VISA_FEE_NGN;

  const permitType =
    purposeStr === 'Tourism'
      ? 'visa'
      : purposeStr === 'Study'
      ? 'study_permit'
      : purposeStr === 'Work'
      ? 'work_permit'
      : 'residence_permit';

  const permitTitle =
    purposeStr === 'Tourism'
      ? 'Canada Visitor Visa (IRCC TRV V-1)'
      : purposeStr === 'Study'
      ? 'Canada Study Permit & DLI Authorization'
      : purposeStr === 'Work'
      ? 'Canada Employer-Specific / PNP Work Permit'
      : 'Canada Permanent Residence & Landing Permit';

  const deb = economyEngine.debitMinor({
    uid: tokenRes.user.uid,
    currency: 'NGN',
    amountMinor: majorToMinor(feeForPurpose),
    title: `Canada Immigration Fee (${purposeStr})`,
    category: 'immigration',
    recipientOrSender: 'IRCC Canada High Commission',
    requestId,
    persist: false,
  });
  if (!deb.ok || !deb.account) return res.status(400).json({ error: deb.error });

  const acc = deb.account;
  const nowStr = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const docsToAdd: any[] = [];
  if (!acc.ownedDocuments.some((d) => d.type === 'passport' && d.country === 'Nigeria')) {
    docsToAdd.push({
      id: `doc_ngp_${Date.now()}`,
      type: 'passport',
      title: 'Federal Republic of Nigeria e-Passport',
      country: 'Nigeria',
      documentNumber: `NGA-${Math.floor(1000000 + Math.random() * 8999999)}`,
      issueDate: nowStr,
      expiryDate: '10 Years',
      status: 'Valid',
      desc: `Simulated In-Game Document · Issued to ${cleanName} (${currentNigerianState} Origin) by NIS.`,
    });
  }
  docsToAdd.push({
    id: `doc_can_${Date.now()}`,
    type: permitType,
    title: permitTitle,
    country: 'Canada',
    documentNumber: `IRCC-CA-${Math.floor(10000000 + Math.random() * 89999999)}`,
    issueDate: nowStr,
    expiryDate: String(intendedDuration),
    status: purposeStr === 'Permanent Relocation' ? 'Permanent' : 'Active',
    visaType: purposeStr,
    desc: `Simulated In-Game Document · Applicant: ${cleanName} (Age ${numAge}) • Origin: ${currentNigerianState} • Destination: ${targetProvince || 'Toronto (Ontario)'} • ${employmentStatus}`,
  });

  acc.ownedDocuments = [...acc.ownedDocuments.filter((d) => !(d.country === 'Canada' && d.type === permitType)), ...docsToAdd];
  acc.immigrationStatus = purposeStr === 'Permanent Relocation' ? 'CANADA_RESIDENT' : 'CANADA_VISA_APPROVED';
  economyEngine.save();
  mirrorAccountToCitizensDB(acc);
  saveCitizensDB(citizensDB);

  return res.json({
    success: true,
    approved: true,
    issuedDocuments: docsToAdd,
    receipt: deb.receipt,
    account: acc,
    message: 'Canada Visa & Nigerian Passport APPROVED immediately! You are cleared for flight booking to Toronto, Canada.',
  });
});

// =========================================================================
// 7B. EMPIRE BIZ MANAGEMENT & 8:30 PM WAT SETTLEMENT ENDPOINTS
// =========================================================================
app.get('/api/business/state', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const acc = await ensureBackendAccount(tokenRes.user);
  const watClock = getWatClock();
  const settlements = economyEngine.settleAllBusinessesAt830Wat().find((r) => r.uid === acc.uid)?.settlements || [];
  return res.json({
    success: true,
    watClock,
    businesses: acc.businesses,
    watSettlements: settlements,
    account: acc,
  });
});

app.post('/api/business/create', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const { name, typeId, typeName, country = 'nigeria', startupCost, dailyRevenue, dailyExpenses = 0, requestId } = req.body || {};
  const acc = await ensureBackendAccount(tokenRes.user);
  const cleanName = String(name || '').trim().slice(0, 60);
  if (cleanName.length < 2) return res.status(400).json({ error: 'Business name is required.' });
  const region: 'nigeria' | 'canada' = country === 'canada' ? 'canada' : 'nigeria';
  const currency: 'NGN' | 'CAD' = region === 'canada' ? 'CAD' : 'NGN';
  const deb = economyEngine.debitMinor({
    uid: acc.uid,
    currency,
    amountMinor: majorToMinor(startupCost),
    title: `Register Empire Venture: ${cleanName}`,
    category: 'business',
    recipientOrSender: region === 'canada' ? 'Corporations Canada' : 'CAC Business Registry',
    requestId,
    persist: false,
  });
  if (!deb.ok) return res.status(400).json({ error: deb.error });

  const biz = {
    id: `biz_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    name: cleanName,
    typeId: String(typeId || 'venture'),
    typeName: String(typeName || 'Commercial Venture'),
    country: region,
    registeredDate: getWatClock().dateStr,
    level: 1,
    dailyRevenueMinor: majorToMinor(dailyRevenue).toString(),
    dailyExpensesMinor: majorToMinor(dailyExpenses).toString(),
    employeesCount: 1,
    upgrades: [],
    totalCollectedMinor: '0',
  };
  acc.businesses.unshift(biz);
  economyEngine.save();
  mirrorAccountToCitizensDB(acc);
  saveCitizensDB(citizensDB);
  return res.json({ success: true, business: biz, account: acc });
});

app.post('/api/business/action', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const { businessId, action, upgradeName, requestId } = req.body || {};
  const acc = await ensureBackendAccount(tokenRes.user);
  const biz = acc.businesses.find((b) => b.id === businessId);
  if (!biz) return res.status(404).json({ error: 'Business not found.' });

  const currency: 'NGN' | 'CAD' = biz.country === 'canada' ? 'CAD' : 'NGN';
  const baseRevMajor = minorToMajorNumber(biz.dailyRevenueMinor);
  let costMajor = 0;
  let title = '';
  if (action === 'hire') {
    costMajor = currency === 'CAD' ? 600 : 120000;
    title = `Hire Staff for ${biz.name}`;
  } else if (action === 'upgrade') {
    costMajor = currency === 'CAD' ? 1400 : 300000;
    title = `Upgrade ${biz.name} (${upgradeName || 'Automation'})`;
  } else {
    return res.status(400).json({ error: 'Unknown business operation.' });
  }

  const deb = economyEngine.debitMinor({
    uid: acc.uid,
    currency,
    amountMinor: majorToMinor(costMajor),
    title,
    category: 'business',
    recipientOrSender: biz.name,
    requestId,
    persist: false,
  });
  if (!deb.ok) return res.status(400).json({ error: deb.error });

  if (action === 'hire') {
    biz.employeesCount += 1;
    biz.dailyRevenueMinor = majorToMinor(Math.round(baseRevMajor * 1.18)).toString();
  } else if (action === 'upgrade') {
    biz.level += 1;
    if (upgradeName) biz.upgrades.push(String(upgradeName));
    biz.dailyRevenueMinor = majorToMinor(Math.round(baseRevMajor * 1.32)).toString();
  }
  economyEngine.save();
  return res.json({ success: true, business: biz, account: acc });
});

app.post('/api/business/settle-wat', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const nowMs = req.body?.simulatedNowMs ? Number(req.body.simulatedNowMs) : Date.now();
  const resList = economyEngine.settleAllBusinessesAt830Wat(nowMs);
  const mine = resList.find((r) => r.uid === tokenRes.user!.uid)?.settlements || [];
  const acc = economyEngine.store.accountsByUid[tokenRes.user.uid];
  return res.json({ success: true, settlements: mine, account: acc });
});


// =========================================================================
// OWNER-ONLY BACKGROUND MUSIC BROADCAST SYSTEM (CHIBOY_52 ONLY)
// =========================================================================
interface BroadcastTrack {
  trackId: string;
  title: string;
  mimeType?: string;
  sizeBytes?: number;
  audioData: string; // stream URL
  uploadedBy: string;
  uploadedAt: number;
}

const AUDIO_STREAM_FILE = path.resolve(DB_DIR, 'broadcast_audio.mp3');

function loadBroadcastTrack(): BroadcastTrack | null {
  try {
    if (fs.existsSync(BROADCAST_FILE)) {
      const data = fs.readFileSync(BROADCAST_FILE, 'utf-8');
      const parsed = JSON.parse(data);
      if (parsed && !parsed.trackId) {
        parsed.trackId = `trk_${parsed.uploadedAt || Date.now()}`;
      }
      return parsed;
    }
  } catch (err) {
    console.error('Error loading broadcast track:', err);
  }
  return null;
}

function saveBroadcastTrack(track: BroadcastTrack | null) {
  try {
    if (!fs.existsSync(DB_DIR)) {
      fs.mkdirSync(DB_DIR, { recursive: true });
    }
    if (track) {
      fs.writeFileSync(BROADCAST_FILE, JSON.stringify(track), 'utf-8');
    } else if (fs.existsSync(BROADCAST_FILE)) {
      fs.unlinkSync(BROADCAST_FILE);
    }
  } catch (err) {
    console.error('Error saving broadcast track:', err);
  }
}

interface PendingChunkUpload {
  trackId: string;
  title: string;
  mimeType: string;
  sizeBytes: number;
  totalChunks: number;
  uploadedBy: string;
  chunks: Map<number, string>;
  createdAt: number;
}

const pendingBroadcastUploads = new Map<string, PendingChunkUpload>();

app.get('/api/broadcast/audio.mp3', (req, res) => {
  if (!fs.existsSync(AUDIO_STREAM_FILE)) {
    return res.status(404).end();
  }
  try {
    const stat = fs.statSync(AUDIO_STREAM_FILE);
    const fileSize = stat.size;
    if (fileSize === 0) {
      return res.status(404).end();
    }
    const range = req.headers.range;
    const contentType = currentBroadcastTrack?.mimeType || 'audio/mpeg';

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
      const safeEnd = Math.min(end, fileSize - 1);
      const chunkSize = safeEnd - start + 1;
      const fileStream = fs.createReadStream(AUDIO_STREAM_FILE, { start, end: safeEnd });
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${safeEnd}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': contentType,
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
      });
      return fileStream.pipe(res);
    } else {
      res.writeHead(200, {
        'Content-Length': fileSize,
        'Content-Type': contentType,
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
      });
      return fs.createReadStream(AUDIO_STREAM_FILE).pipe(res);
    }
  } catch (err) {
    console.error('Error streaming broadcast audio:', err);
    return res.status(500).end();
  }
});

let currentBroadcastTrack: BroadcastTrack | null = loadBroadcastTrack();

app.get('/api/broadcast/music', (req, res) => {
  const hasAudioFile = fs.existsSync(AUDIO_STREAM_FILE) && fs.statSync(AUDIO_STREAM_FILE).size > 0;
  const ts = currentBroadcastTrack?.uploadedAt || 1;
  const streamUrl = hasAudioFile ? `/api/broadcast/audio.mp3?t=${ts}` : null;
  res.json({
    active: !!currentBroadcastTrack && hasAudioFile,
    trackId: currentBroadcastTrack?.trackId || (hasAudioFile ? `trk_${ts}` : null),
    title: currentBroadcastTrack?.title || 'Owner Custom Soundtrack',
    audioData: streamUrl || currentBroadcastTrack?.audioData || null,
    streamUrl,
    track: hasAudioFile ? currentBroadcastTrack : null,
  });
});

app.post('/api/broadcast/music/init', async (req, res) => {
  const ownerCheck = await verifyStrictOwnerToken(req);
  if (!ownerCheck.ok) {
    return res.status(ownerCheck.status || 403).json({ error: ownerCheck.error || 'Unauthorized: Only the verified game owner can broadcast music.' });
  }
  const { trackId, title, mimeType, sizeBytes, totalChunks } = req.body || {};
  const cleanTrackId = String(trackId || `trk_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '');
  const cleanTotal = Number(totalChunks || 0);
  if (!cleanTrackId || cleanTotal < 1 || cleanTotal > 120) {
    return res.status(400).json({ error: 'Invalid chunked broadcast upload metadata.' });
  }
  // Clean stale pending uploads (>10 mins old)
  const now = Date.now();
  for (const [k, v] of pendingBroadcastUploads.entries()) {
    if (now - v.createdAt > 10 * 60 * 1000) pendingBroadcastUploads.delete(k);
  }
  pendingBroadcastUploads.set(cleanTrackId, {
    trackId: cleanTrackId,
    title: String(title || 'Owner Custom Soundtrack').trim().slice(0, 160),
    mimeType: String(mimeType || 'audio/mpeg').trim().slice(0, 64),
    sizeBytes: Number(sizeBytes || 0),
    totalChunks: cleanTotal,
    uploadedBy: ownerCheck.usernameLower || 'chiboy_52',
    chunks: new Map(),
    createdAt: now,
  });
  return res.json({ success: true, trackId: cleanTrackId });
});

app.post('/api/broadcast/music/chunk', async (req, res) => {
  const ownerCheck = await verifyStrictOwnerToken(req);
  if (!ownerCheck.ok) {
    return res.status(ownerCheck.status || 403).json({ error: ownerCheck.error || 'Unauthorized' });
  }
  const { trackId, index, chunkBase64 } = req.body || {};
  const cleanTrackId = String(trackId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const session = pendingBroadcastUploads.get(cleanTrackId);
  if (!session) {
    return res.status(404).json({ error: 'Upload session not found or expired. Please retry upload.' });
  }
  const idx = Number(index);
  if (!Number.isInteger(idx) || idx < 0 || idx >= session.totalChunks || typeof chunkBase64 !== 'string' || !chunkBase64) {
    return res.status(400).json({ error: 'Invalid audio chunk.' });
  }
  session.chunks.set(idx, chunkBase64);
  return res.json({ success: true, received: session.chunks.size, totalChunks: session.totalChunks });
});

app.post('/api/broadcast/music/complete', async (req, res) => {
  const ownerCheck = await verifyStrictOwnerToken(req);
  if (!ownerCheck.ok) {
    return res.status(ownerCheck.status || 403).json({ error: ownerCheck.error || 'Unauthorized' });
  }
  const { trackId } = req.body || {};
  const cleanTrackId = String(trackId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const session = pendingBroadcastUploads.get(cleanTrackId);
  if (!session) {
    return res.status(404).json({ error: 'Upload session not found.' });
  }
  if (session.chunks.size !== session.totalChunks) {
    return res.status(400).json({ error: `Missing audio chunks (${session.chunks.size}/${session.totalChunks}).` });
  }

  try {
    if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
    const buffers: Buffer[] = [];
    for (let i = 0; i < session.totalChunks; i++) {
      const b64 = session.chunks.get(i) || '';
      buffers.push(Buffer.from(b64, 'base64'));
    }
    const fullBuffer = Buffer.concat(buffers);
    fs.writeFileSync(AUDIO_STREAM_FILE, fullBuffer);
    pendingBroadcastUploads.delete(cleanTrackId);

    const uploadTs = Date.now();
    const streamUrl = `/api/broadcast/audio.mp3?t=${uploadTs}`;
    currentBroadcastTrack = {
      trackId: cleanTrackId,
      title: session.title,
      mimeType: session.mimeType,
      sizeBytes: fullBuffer.length,
      audioData: streamUrl,
      uploadedBy: session.uploadedBy,
      uploadedAt: uploadTs,
    };
    saveBroadcastTrack(currentBroadcastTrack);
    globalRefreshCounter++;

    return res.json({
      success: true,
      active: true,
      trackId: cleanTrackId,
      streamUrl,
      track: currentBroadcastTrack,
    });
  } catch (err) {
    console.error('Error finalizing chunked audio broadcast:', err);
    pendingBroadcastUploads.delete(cleanTrackId);
    return res.status(500).json({ error: 'Server failed to assemble uploaded audio file.' });
  }
});

app.post('/api/broadcast/music', async (req, res) => {
  const ownerCheck = await verifyStrictOwnerToken(req);
  if (!ownerCheck.ok) {
    return res.status(ownerCheck.status || 403).json({ error: ownerCheck.error || 'Unauthorized: Only the verified game owner can broadcast music.' });
  }
  const { title, audioData, trackId } = req.body || {};
  if (!audioData || typeof audioData !== 'string') {
    return res.status(400).json({ error: 'Audio data is required' });
  }

  const uploadTs = Date.now();
  const cleanTrackId = String(trackId || `trk_${uploadTs}`).replace(/[^a-zA-Z0-9_-]/g, '');
  let savedBytes = 0;
  try {
    if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
    const base64Index = audioData.indexOf('base64,');
    const rawBase64 = base64Index !== -1 ? audioData.slice(base64Index + 7) : audioData;
    const buffer = Buffer.from(rawBase64, 'base64');
    savedBytes = buffer.length;
    fs.writeFileSync(AUDIO_STREAM_FILE, buffer);
  } catch (err) {
    console.error('Error saving audio stream file:', err);
    return res.status(500).json({ error: 'Failed to save audio stream file on server.' });
  }

  const streamUrl = `/api/broadcast/audio.mp3?t=${uploadTs}`;
  currentBroadcastTrack = {
    trackId: cleanTrackId,
    title: String(title || 'Owner Custom Soundtrack').trim(),
    mimeType: 'audio/mpeg',
    sizeBytes: savedBytes,
    audioData: streamUrl,
    uploadedBy: ownerCheck.usernameLower || 'chiboy_52',
    uploadedAt: uploadTs,
  };
  saveBroadcastTrack(currentBroadcastTrack);
  globalRefreshCounter++;

  return res.json({
    success: true,
    active: true,
    trackId: cleanTrackId,
    streamUrl,
    track: currentBroadcastTrack,
  });
});

app.delete('/api/broadcast/music', async (req, res) => {
  const ownerCheck = await verifyStrictOwnerToken(req);
  if (!ownerCheck.ok) {
    return res.status(ownerCheck.status || 403).json({ error: ownerCheck.error || 'Unauthorized: Only the verified game owner can modify broadcast.' });
  }
  currentBroadcastTrack = null;
  saveBroadcastTrack(null);
  try {
    if (fs.existsSync(AUDIO_STREAM_FILE)) fs.unlinkSync(AUDIO_STREAM_FILE);
  } catch {}
  globalRefreshCounter++;
  return res.json({ success: true, active: false });
});


// =========================================================================
// 8. FULL NAIJA CHAT ECOSYSTEM, FAMILY, INVEST, GOV, PREDICTIONS, LAPTOPS, RIDE, PETS, INSURANCE
// =========================================================================

// ---- NAIJA CHAT & NAIJA CHAT PLUS ----
app.get('/api/naijachat/users', (req, res) => {
  const onlineSet = new Set(realtimeHub.getOnlineUsernames());
  const byUsername = new Map<string, any>();

  for (const acc of Object.values(economyEngine.store.accountsByUid)) {
    const nc = naijaChatEngine.ensureAccount(acc.usernameLower, acc.username, acc.isOwner);
    byUsername.set(acc.usernameLower, {
      username: acc.username,
      usernameLower: acc.usernameLower,
      displayName: nc.displayName,
      bio: nc.bio,
      avatarEmoji: nc.avatarEmoji,
      isPlusActive: nc.isPlusActive && nc.plusExpiresAt > Date.now(),
      chatScore: nc.chatScore,
      online: onlineSet.has(acc.usernameLower),
      country: acc.currentCountry,
      state: acc.lastLocationStateId || acc.spawnStateId || 'lagos',
    });
  }
  for (const nc of Object.values(naijaChatEngine.state.accounts)) {
    if (!byUsername.has(nc.usernameLower)) {
      byUsername.set(nc.usernameLower, {
        username: nc.chatUsername,
        usernameLower: nc.usernameLower,
        displayName: nc.displayName,
        bio: nc.bio,
        avatarEmoji: nc.avatarEmoji,
        isPlusActive: nc.isPlusActive && nc.plusExpiresAt > Date.now(),
        chatScore: nc.chatScore,
        online: onlineSet.has(nc.usernameLower),
        country: 'nigeria',
        state: 'lagos',
      });
    }
  }
  const users = Array.from(byUsername.values());
  return res.json({ users, citizens: users });
});

app.get('/api/naijachat/state', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  let username = String(req.query.username || '').toLowerCase().trim();
  let updatedAccount: any = null;
  let renewalNotice: string | undefined;

  if (tokenRes.ok && tokenRes.user) {
    const econAcc = await ensureBackendAccount(tokenRes.user);
    if (!username) username = econAcc.usernameLower;
    if (econAcc.usernameLower === username) {
      const renewal = naijaChatEngine.processSundayRenewalIfDue({
        uid: econAcc.uid,
        username: econAcc.usernameLower,
        economy: economyEngine,
      });
      if (renewal.renewed) {
        updatedAccount = renewal.economyAccount;
        renewalNotice = 'Naija Chat Plus weekly renewal (₦10,000) processed for Sunday WAT.';
      } else if (renewal.suspended) {
        renewalNotice = 'Naija Chat Plus weekly renewal skipped due to insufficient balance (₦10,000 needed). Membership paused.';
      }
    }
  }
  if (!username) return res.status(400).json({ error: 'username required' });
  const profile = naijaChatEngine.ensureAccount(username);
  const messages = naijaChatEngine.getMessagesForUser(username);
  const stories = naijaChatEngine.getVisibleStories(username);
  const groups = Object.values(naijaChatEngine.state.groups).filter((g) => g.members.includes(username));
  const onlineUsers = realtimeHub.getOnlineUsernames();
  return res.json({
    success: true,
    profile,
    messages,
    stories,
    groups,
    onlineUsers,
    account: updatedAccount,
    renewalNotice,
  });
});

app.post('/api/naijachat/profile', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const acc = await ensureBackendAccount(tokenRes.user);
  const updated = naijaChatEngine.updateProfile(acc.usernameLower, req.body || {});
  return res.json({ success: true, profile: updated });
});

app.post('/api/naijachat/friend-request', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const acc = await ensureBackendAccount(tokenRes.user);
  const resFr = naijaChatEngine.sendFriendRequest(acc.usernameLower, String(req.body?.toUsername || ''));
  if (!resFr.ok) return res.status(400).json({ error: resFr.error });
  return res.json({ success: true, profile: resFr.fromAcc });
});

app.post('/api/naijachat/friend-respond', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const acc = await ensureBackendAccount(tokenRes.user);
  const resRsp = naijaChatEngine.respondFriendRequest(
    acc.usernameLower,
    String(req.body?.requesterUsername || ''),
    Boolean(req.body?.accept)
  );
  return res.json({ success: true, profile: resRsp.fromAcc });
});

app.post('/api/naijachat/block', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const acc = await ensureBackendAccount(tokenRes.user);
  const updated = naijaChatEngine.toggleBlock(
    acc.usernameLower,
    String(req.body?.targetUsername || ''),
    Boolean(req.body?.block)
  );
  return res.json({ success: true, profile: updated });
});

app.post('/api/naijachat/report', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const acc = await ensureBackendAccount(tokenRes.user);
  const rep = naijaChatEngine.fileReport(
    acc.usernameLower,
    String(req.body?.targetUsername || ''),
    String(req.body?.reason || '')
  );
  return res.json({ success: true, report: rep });
});

app.post('/api/naijachat/groups', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const acc = await ensureBackendAccount(tokenRes.user);
  const resGrp = naijaChatEngine.createGroup(
    acc.usernameLower,
    String(req.body?.name || ''),
    Array.isArray(req.body?.members) ? req.body.members : []
  );
  if (!resGrp.ok) return res.status(400).json({ error: resGrp.error });
  return res.json({ success: true, group: resGrp.group });
});

app.get('/api/naijachat/messages', (req, res) => {
  const username = String(req.query.username || '').toLowerCase().trim();
  if (!username) return res.json({ messages: [] });
  return res.json({ messages: naijaChatEngine.getMessagesForUser(username) });
});

app.post('/api/naijachat/send', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const acc = await ensureBackendAccount(tokenRes.user);
  const sendRes = naijaChatEngine.sendMessage({
    fromUser: acc.usernameLower,
    toUser: req.body?.toUsername || req.body?.toUser,
    groupId: req.body?.groupId,
    text: req.body?.text ?? req.body?.caption,
    mediaDataUrl: req.body?.mediaDataUrl,
    mediaType: req.body?.mediaType,
    durationSecs: req.body?.durationSecs,
    filterUsed: req.body?.filterUsed,
    disappearSeconds: req.body?.disappearSeconds,
    replyToStoryId: req.body?.replyToStoryId,
  });
  if (!sendRes.ok) return res.status(400).json({ error: sendRes.error });
  return res.json({ success: true, message: sendRes.message });
});

app.post('/api/naijachat/read', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const acc = await ensureBackendAccount(tokenRes.user);
  const messages = naijaChatEngine.markThreadRead(
    acc.usernameLower,
    String(req.body?.peerOrGroupId || ''),
    Boolean(req.body?.isGroup)
  );
  return res.json({ success: true, messages });
});

app.post('/api/naijachat/react', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const acc = await ensureBackendAccount(tokenRes.user);
  const resReact = naijaChatEngine.reactMessage(
    acc.usernameLower,
    String(req.body?.messageId || ''),
    String(req.body?.emoji || '❤️')
  );
  if (!resReact.ok) return res.status(404).json({ error: 'Message not found' });
  return res.json({ success: true, message: resReact.message });
});

app.post('/api/naijachat/stories', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const acc = await ensureBackendAccount(tokenRes.user);
  const resSty = naijaChatEngine.postStory({
    author: acc.usernameLower,
    caption: String(req.body?.caption || ''),
    mediaDataUrl: req.body?.mediaDataUrl,
    mediaType: req.body?.mediaType,
    bgGradient: req.body?.bgGradient,
    audience: req.body?.audience,
    storyStyle: req.body?.storyStyle,
  });
  if (!resSty.ok) return res.status(400).json({ error: resSty.error });
  return res.json({ success: true, story: resSty.story });
});

app.post('/api/naijachat/stories/view', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const acc = await ensureBackendAccount(tokenRes.user);
  const story = naijaChatEngine.viewStory(acc.usernameLower, String(req.body?.storyId || ''));
  return res.json({ success: true, story });
});

app.post('/api/naijachat/stories/react', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const acc = await ensureBackendAccount(tokenRes.user);
  const story = naijaChatEngine.reactStory(
    acc.usernameLower,
    String(req.body?.storyId || ''),
    String(req.body?.emoji || '🔥')
  );
  return res.json({ success: true, story });
});

app.post('/api/naijachat/plus', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const acc = await ensureBackendAccount(tokenRes.user);
  const sub = naijaChatEngine.subscribeNaijaChatPlus({
    uid: acc.uid,
    username: acc.usernameLower,
    economy: economyEngine,
    requestId: req.body?.requestId,
    confirmed: Boolean(req.body?.confirmed),
  });
  if (!sub.ok) return res.status(400).json({ error: sub.error });
  mirrorAccountToCitizensDB(acc);
  saveCitizensDB(citizensDB);
  return res.json({
    success: true,
    profile: sub.account,
    account: sub.economyAccount,
    message: sub.message,
  });
});

app.post('/api/naijachat/plus/cancel', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const acc = await ensureBackendAccount(tokenRes.user);
  const cancelled = req.body?.cancelled !== undefined ? Boolean(req.body.cancelled) : true;
  const resCancel = naijaChatEngine.updatePlusCancellation(acc.usernameLower, cancelled);
  return res.json({
    success: true,
    profile: resCancel.account,
    message: cancelled
      ? 'Naija Chat Plus auto-renewal cancelled. Benefits remain active until the end of your paid Sunday cycle.'
      : 'Naija Chat Plus Sunday auto-renewal resumed.',
  });
});

// ---- FAMILY APP ----
app.get('/api/family/state', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const acc = await ensureBackendAccount(tokenRes.user);
  const uname = acc.usernameLower || String(req.query.username || '').toLowerCase().trim();
  const bundle = familyEngine.getUserFamilyBundle(uname);
  const allCitizens = Object.values(economyEngine.store.accountsByUid).map((c) => ({
    username: c.username,
    usernameLower: c.usernameLower,
    state: c.lastLocationStateId || 'lagos',
  }));
  return res.json({ success: true, ...bundle, citizens: allCitizens });
});

app.post('/api/family/create', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const acc = await ensureBackendAccount(tokenRes.user);
  const resCreate = familyEngine.createFamily({
    username: acc.usernameLower,
    displayName: acc.username,
    familyName: String(req.body?.familyName || ''),
    motto: req.body?.motto,
    householdHomeId: req.body?.householdHomeId,
  });
  if (!resCreate.ok) return res.status(400).json({ error: resCreate.error });
  return res.json({ success: true, family: resCreate.family });
});

app.post('/api/family/invite', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const acc = await ensureBackendAccount(tokenRes.user);
  const resInv = familyEngine.sendInvite({
    fromUsername: acc.usernameLower,
    toUsername: String(req.body?.toUsername || ''),
    proposedRole: req.body?.proposedRole || 'Member',
    isMarriageProposal: Boolean(req.body?.isMarriageProposal),
    message: req.body?.message,
  });
  if (!resInv.ok) return res.status(400).json({ error: resInv.error });
  return res.json({ success: true, invite: resInv.invite });
});

app.post('/api/family/respond', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const acc = await ensureBackendAccount(tokenRes.user);
  const resRsp = familyEngine.respondInvite({
    actorUsername: acc.usernameLower,
    actorDisplayName: acc.username,
    inviteId: String(req.body?.inviteId || ''),
    accept: Boolean(req.body?.accept),
  });
  if (!resRsp.ok) return res.status(400).json({ error: resRsp.error });
  return res.json({ success: true, family: resRsp.family });
});

app.post('/api/family/role', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const acc = await ensureBackendAccount(tokenRes.user);
  const resRole = familyEngine.updateMemberRole(acc.usernameLower, String(req.body?.targetUsername || ''), req.body?.role);
  if (!resRole.ok) return res.status(400).json({ error: resRole.error });
  return res.json({ success: true, family: resRole.family });
});

app.post('/api/family/event', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const acc = await ensureBackendAccount(tokenRes.user);
  const resEvt = familyEngine.addActivityOrEvent({
    actorUsername: acc.usernameLower,
    title: String(req.body?.title || ''),
    activityType: req.body?.activityType || 'dinner',
    scheduledDateTime: String(req.body?.scheduledDateTime || ''),
  });
  if (!resEvt.ok) return res.status(400).json({ error: resEvt.error });
  return res.json({ success: true, family: resEvt.family });
});

app.post('/api/family/rsvp', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const acc = await ensureBackendAccount(tokenRes.user);
  const resRsvp = familyEngine.rsvpEvent(acc.usernameLower, String(req.body?.eventId || ''), req.body?.status || 'going');
  if (!resRsvp.ok) return res.status(400).json({ error: resRsvp.error });
  return res.json({ success: true, family: resRsvp.family });
});

app.post('/api/family/leave', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const acc = await ensureBackendAccount(tokenRes.user);
  familyEngine.leaveFamily(acc.usernameLower);
  return res.json({ success: true });
});

// ---- INVEST SIMULATOR ----
app.get('/api/invest/snapshot', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  await ensureBackendAccount(tokenRes.user);
  return res.json({ success: true, ...civicMarketEngine.getMarketSnapshot(tokenRes.user.uid) });
});

app.post('/api/invest/trade', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  await ensureBackendAccount(tokenRes.user);
  const resTrade = civicMarketEngine.executeTrade({
    uid: tokenRes.user.uid,
    symbol: String(req.body?.symbol || ''),
    side: req.body?.side === 'sell' ? 'sell' : 'buy',
    quantity: Number(req.body?.quantity || 0),
    economy: economyEngine,
    requestId: req.body?.requestId,
  });
  if (!resTrade.ok) return res.status(400).json({ error: resTrade.error });
  return res.json({
    success: true,
    order: resTrade.order,
    account: resTrade.account,
    snapshot: civicMarketEngine.getMarketSnapshot(tokenRes.user.uid),
  });
});

// ---- GOVERNMENT & ELECTIONS ----
app.get('/api/gov/elections', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  const uid = tokenRes.ok && tokenRes.user ? tokenRes.user.uid : '';
  if (tokenRes.ok && tokenRes.user) {
    await ensureBackendAccount(tokenRes.user);
  }
  return res.json({
    success: true,
    nigeriaJurisdictions: NIGERIA_STATES_GOV,
    canadaJurisdictions: CANADA_PROVINCES_TERRITORIES_GOV,
    elections: civicMarketEngine.state.elections.map((e) => ({
      ...e,
      hasVoted: Boolean(uid && e.votersByUid[uid]),
      myVoteCandidateId: uid ? e.votersByUid[uid] || null : null,
    })),
  });
});

app.post('/api/gov/declare', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const acc = await ensureBackendAccount(tokenRes.user);
  const resDecl = civicMarketEngine.declareCandidacy({
    uid: acc.uid,
    username: acc.username,
    displayName: acc.username,
    country: req.body?.country === 'canada' ? 'canada' : 'nigeria',
    jurisdiction: String(req.body?.jurisdiction || ''),
    party: String(req.body?.party || ''),
    manifesto: String(req.body?.manifesto || ''),
    economy: economyEngine,
    requestId: req.body?.requestId,
  });
  if (!resDecl.ok) return res.status(400).json({ error: resDecl.error });
  return res.json({ success: true, election: resDecl.election, account: resDecl.account });
});

app.post('/api/gov/announce', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  await ensureBackendAccount(tokenRes.user);
  const resAnn = civicMarketEngine.publishCampaignAnnouncement(tokenRes.user.uid, String(req.body?.electionId || ''), String(req.body?.text || ''));
  if (!resAnn.ok) return res.status(400).json({ error: resAnn.error });
  return res.json({ success: true, election: resAnn.election });
});

app.post('/api/gov/vote', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  await ensureBackendAccount(tokenRes.user);
  const resVote = civicMarketEngine.castVote(tokenRes.user.uid, String(req.body?.electionId || ''), String(req.body?.candidateId || ''));
  if (!resVote.ok) return res.status(400).json({ error: resVote.error });
  return res.json({ success: true, election: resVote.election });
});

app.post('/api/gov/conclude', async (req, res) => {
  const ownerCheck = await verifyStrictOwnerToken(req);
  if (!ownerCheck.ok) return res.status(403).json({ error: 'Owner verification required to close election early.' });
  const resEnd = civicMarketEngine.concludeElection(String(req.body?.electionId || ''));
  if (!resEnd.ok) return res.status(404).json({ error: resEnd.error });
  return res.json({ success: true, election: resEnd.election });
});

// ---- NAIJA BET FREE SPORTS PREDICTIONS (8:00 PM WAT) ----
app.get('/api/predictions/state', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  const uid = tokenRes.ok && tokenRes.user ? tokenRes.user.uid : '';
  civicMarketEngine.ensureFixturesForToday();
  civicMarketEngine.settlePredictionsAt800Wat(Date.now(), economyEngine);
  const leaderboard = Object.values(civicMarketEngine.state.leaderboardPoints).sort((a, b) => b.points - a.points).slice(0, 30);
  return res.json({
    success: true,
    watClock: getWatClock(),
    fixtures: civicMarketEngine.state.fixtures,
    myPredictions: uid ? civicMarketEngine.state.predictions.filter((p) => p.uid === uid) : [],
    leaderboard,
  });
});

app.post('/api/predictions/submit', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const acc = await ensureBackendAccount(tokenRes.user);
  const resSub = civicMarketEngine.submitFreePrediction({
    uid: acc.uid,
    username: acc.username,
    fixtureId: String(req.body?.fixtureId || ''),
    pick: req.body?.pick,
  });
  if (!resSub.ok) return res.status(400).json({ error: resSub.error });
  return res.json({ success: true, prediction: resSub.prediction });
});

// ---- LAPTOPS & CODING CAREER (LEVEL 7 CYBERSECURITY DEFENSE) ----
app.get('/api/laptops/state', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const acc = await ensureBackendAccount(tokenRes.user);
  return res.json({
    success: true,
    catalog: LAPTOP_CATALOG,
    ownedLaptops: acc.ownedLaptops,
    activeLaptopId: acc.activeLaptopId,
    codingXp: acc.codingXp,
    codingLevel: acc.codingLevel,
    completedCodingChallenges: acc.completedCodingChallenges,
    completedCyberMissions: acc.completedCyberMissions,
    cyberUnlocked: acc.codingLevel >= 7,
  });
});

app.post('/api/laptops/buy', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  await ensureBackendAccount(tokenRes.user, req.body?.profileHint || {});
  const resBuy = lifestyleEngine.buyLaptop({
    uid: tokenRes.user.uid,
    laptopId: String(req.body?.laptopId || ''),
    currency: req.body?.currency === 'CAD' ? 'CAD' : 'NGN',
    economy: economyEngine,
    requestId: req.body?.requestId,
  });
  if (!resBuy.ok) {
    return res.status(resBuy.alreadyOwned ? 409 : 400).json({
      error: resBuy.error,
      alreadyOwned: Boolean(resBuy.alreadyOwned),
      account: resBuy.account,
    });
  }
  return res.json({
    success: true,
    duplicate: Boolean(resBuy.duplicate),
    account: resBuy.account,
    laptop: resBuy.laptop,
  });
});

app.post('/api/laptops/select', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  await ensureBackendAccount(tokenRes.user, req.body?.profileHint || {});
  const resSel = lifestyleEngine.selectActiveLaptop({
    uid: tokenRes.user.uid,
    laptopId: String(req.body?.laptopId || ''),
    economy: economyEngine,
  });
  if (!resSel.ok) return res.status(400).json({ error: resSel.error });
  return res.json({ success: true, account: resSel.account });
});

app.post('/api/laptops/coding-complete', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  await ensureBackendAccount(tokenRes.user);
  const resCode = lifestyleEngine.recordCodingCompletion({
    uid: tokenRes.user.uid,
    challengeId: String(req.body?.challengeId || ''),
    xpGain: Number(req.body?.xpGain || 75),
    isCyberMission: Boolean(req.body?.isCyberMission),
    currency: req.body?.currency === 'CAD' ? 'CAD' : 'NGN',
    rewardNGN: Number(req.body?.rewardNGN || 180000),
    rewardCAD: Number(req.body?.rewardCAD || 350),
    economy: economyEngine,
  });
  if (!resCode.ok) return res.status(400).json({ error: resCode.error });
  return res.json({ success: true, ...resCode });
});

app.post('/api/laptops/freelance-complete', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  await ensureBackendAccount(tokenRes.user);
  const resWork = lifestyleEngine.recordFreelanceCompletion({
    uid: tokenRes.user.uid,
    contractId: String(req.body?.contractId || ''),
    contractTitle: String(req.body?.contractTitle || 'Remote Contract'),
    clientName: String(req.body?.clientName || 'Remote Tech Client'),
    currency: req.body?.currency === 'CAD' ? 'CAD' : 'NGN',
    rewardMajor: Number(req.body?.rewardMajor || 75000),
    xpGain: Number(req.body?.xpGain || 60),
    requestId: req.body?.requestId,
    economy: economyEngine,
  });
  if (!resWork.ok) return res.status(400).json({ error: resWork.error });
  return res.json({ success: true, account: resWork.account, rewardMajor: resWork.rewardMajor });
});

app.post('/api/laptops/underground-op', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  await ensureBackendAccount(tokenRes.user);
  const resOp = lifestyleEngine.runUndergroundCyberOp({
    uid: tokenRes.user.uid,
    opId: String(req.body?.opId || 'op_node'),
    opName: String(req.body?.opName || 'Signal Route Simulation'),
    puzzleCorrect: Boolean(req.body?.puzzleCorrect),
    riskPct: Number(req.body?.riskPct || 35),
    rewardNGN: Number(req.body?.rewardNGN || 120000),
    rewardCAD: Number(req.body?.rewardCAD || 180),
    penaltyNGN: Number(req.body?.penaltyNGN || 35000),
    penaltyCAD: Number(req.body?.penaltyCAD || 55),
    currency: req.body?.currency === 'CAD' ? 'CAD' : 'NGN',
    requestId: req.body?.requestId,
    economy: economyEngine,
  });
  if (!resOp.ok) return res.status(400).json({ error: resOp.error });
  return res.json({ success: true, ...resOp });
});

// ---- MY SCHOOL (FOUNDING, 5-MIN CONSTRUCTION TIMER, CURRICULUM & ENROLLMENT) ----
app.get('/api/schools/state', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req).catch(() => ({ ok: false, user: null }));
  const uid = tokenRes.ok && tokenRes.user ? tokenRes.user.uid : undefined;
  return res.json({ success: true, ...schoolEngine.getPublicState(uid) });
});

app.post('/api/schools/establish', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const acc = await ensureBackendAccount(tokenRes.user, req.body?.profileHint || {});
  const out = schoolEngine.establishSchool({
    uid: tokenRes.user.uid,
    username: acc.username || tokenRes.user.email?.split('@')[0] || 'citizen',
    name: String(req.body?.name || ''),
    schoolTypeId: req.body?.schoolTypeId,
    motto: req.body?.motto,
    brandColor: req.body?.brandColor,
    stateId: String(req.body?.stateId || 'lagos'),
    x: req.body?.x !== undefined ? Number(req.body.x) : undefined,
    y: req.body?.y !== undefined ? Number(req.body.y) : undefined,
    currency: req.body?.currency === 'CAD' ? 'CAD' : 'NGN',
    economy: economyEngine,
    requestId: req.body?.requestId,
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  realtimeHub.broadcastAll({ type: 'school:updated', school: out.school });
  return res.json({ success: true, school: out.school, account: out.account, licenseDocument: out.licenseDocument });
});

app.post('/api/schools/customize', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const out = schoolEngine.customizeSchool({
    uid: tokenRes.user.uid,
    schoolId: String(req.body?.schoolId || ''),
    name: req.body?.name,
    motto: req.body?.motto,
    brandColor: req.body?.brandColor,
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  realtimeHub.broadcastAll({ type: 'school:updated', school: out.school });
  return res.json({ success: true, school: out.school });
});

app.post('/api/schools/courses/add', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  await ensureBackendAccount(tokenRes.user, req.body?.profileHint || {});
  const out = schoolEngine.addCourse({
    uid: tokenRes.user.uid,
    schoolId: String(req.body?.schoolId || ''),
    courseId: String(req.body?.courseId || ''),
    tuitionNGN: req.body?.tuitionNGN !== undefined ? Number(req.body.tuitionNGN) : undefined,
    tuitionCAD: req.body?.tuitionCAD !== undefined ? Number(req.body.tuitionCAD) : undefined,
    currency: req.body?.currency === 'CAD' ? 'CAD' : 'NGN',
    economy: economyEngine,
    requestId: req.body?.requestId,
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  realtimeHub.broadcastAll({ type: 'school:updated', school: out.school });
  return res.json({ success: true, school: out.school, account: out.account });
});

app.post('/api/schools/courses/tuition', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const out = schoolEngine.updateCourseTuition({
    uid: tokenRes.user.uid,
    schoolId: String(req.body?.schoolId || ''),
    courseId: String(req.body?.courseId || ''),
    tuitionNGN: req.body?.tuitionNGN !== undefined ? Number(req.body.tuitionNGN) : undefined,
    tuitionCAD: req.body?.tuitionCAD !== undefined ? Number(req.body.tuitionCAD) : undefined,
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  return res.json({ success: true, school: out.school });
});

app.post('/api/schools/upgrade', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  await ensureBackendAccount(tokenRes.user, req.body?.profileHint || {});
  const out = schoolEngine.upgradeFacilities({
    uid: tokenRes.user.uid,
    schoolId: String(req.body?.schoolId || ''),
    currency: req.body?.currency === 'CAD' ? 'CAD' : 'NGN',
    economy: economyEngine,
    requestId: req.body?.requestId,
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  realtimeHub.broadcastAll({ type: 'school:updated', school: out.school });
  return res.json({ success: true, school: out.school, account: out.account });
});

app.post('/api/schools/admission', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const out = schoolEngine.updateAdmissionRules({
    uid: tokenRes.user.uid,
    schoolId: String(req.body?.schoolId || ''),
    openEnrollment: Boolean(req.body?.openEnrollment),
    minCodingLevel: Number(req.body?.minCodingLevel || 1),
    admissionNote: String(req.body?.admissionNote || ''),
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  return res.json({ success: true, school: out.school });
});

app.post('/api/schools/enroll', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const acc = await ensureBackendAccount(tokenRes.user, req.body?.profileHint || {});
  const out = schoolEngine.enrollStudent({
    uid: tokenRes.user.uid,
    username: acc.username || 'citizen',
    codingLevel: Number(req.body?.codingLevel || acc.codingLevel || 1),
    schoolId: String(req.body?.schoolId || ''),
    courseId: String(req.body?.courseId || ''),
    currency: req.body?.currency === 'CAD' ? 'CAD' : 'NGN',
    economy: economyEngine,
    requestId: req.body?.requestId,
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  realtimeHub.broadcastAll({ type: 'school:updated', school: out.school });
  if (out.school?.ownerUsername) {
    realtimeHub.sendToUser(out.school.ownerUsername, {
      type: 'school:tuition',
      schoolName: out.school.name,
      enrollment: out.enrollment,
    });
  }
  return res.json({ success: true, school: out.school, enrollment: out.enrollment, account: out.account });
});

app.post('/api/schools/lesson', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const out = schoolEngine.advanceLesson({
    uid: tokenRes.user.uid,
    schoolId: String(req.body?.schoolId || ''),
    courseId: String(req.body?.courseId || ''),
    lessonIndex: Number(req.body?.lessonIndex || 0),
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  return res.json({ success: true, enrollment: out.enrollment });
});

app.post('/api/schools/exam', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const out = schoolEngine.submitCourseworkAndExam({
    uid: tokenRes.user.uid,
    schoolId: String(req.body?.schoolId || ''),
    courseId: String(req.body?.courseId || ''),
    assignmentSummary: String(req.body?.assignmentSummary || ''),
    answers: Array.isArray(req.body?.answers) ? req.body.answers : [],
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  return res.json({
    success: true,
    passed: out.passed,
    score: out.score,
    grade: out.grade,
    enrollment: out.enrollment,
    certificateDocument: out.certificateDocument,
  });
});

// ---- MY DEALERSHIP (AUTO SHOWROOMS, WHOLESALE & ATOMIC VEHICLE SALES) ----
app.get('/api/dealerships/state', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req).catch(() => ({ ok: false, user: null }));
  const uid = tokenRes.ok && tokenRes.user ? tokenRes.user.uid : undefined;
  return res.json({ success: true, ...dealershipEngine.getPublicState(uid) });
});

app.post('/api/dealerships/establish', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const acc = await ensureBackendAccount(tokenRes.user, req.body?.profileHint || {});
  const out = dealershipEngine.establishDealership({
    uid: tokenRes.user.uid,
    username: acc.username || 'citizen',
    name: String(req.body?.name || ''),
    tagline: req.body?.tagline,
    brandColor: req.body?.brandColor,
    tierId: req.body?.tierId,
    stateId: String(req.body?.stateId || 'lagos'),
    x: req.body?.x !== undefined ? Number(req.body.x) : undefined,
    y: req.body?.y !== undefined ? Number(req.body.y) : undefined,
    currency: req.body?.currency === 'CAD' ? 'CAD' : 'NGN',
    economy: economyEngine,
    requestId: req.body?.requestId,
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  realtimeHub.broadcastAll({ type: 'dealership:updated', dealership: out.dealership });
  return res.json({
    success: true,
    dealership: out.dealership,
    account: out.account,
    licenseDocument: out.licenseDocument,
  });
});

app.post('/api/dealerships/wholesale-buy', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  await ensureBackendAccount(tokenRes.user, req.body?.profileHint || {});
  const out = dealershipEngine.buyWholesaleVehicle({
    uid: tokenRes.user.uid,
    dealershipId: String(req.body?.dealershipId || ''),
    catalogId: String(req.body?.catalogId || ''),
    color: req.body?.color,
    currency: req.body?.currency === 'CAD' ? 'CAD' : 'NGN',
    economy: economyEngine,
    requestId: req.body?.requestId,
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  realtimeHub.broadcastAll({ type: 'dealership:updated', dealership: out.dealership });
  return res.json({
    success: true,
    dealership: out.dealership,
    listing: out.listing,
    account: out.account,
  });
});

app.post('/api/dealerships/listing/update', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const out = dealershipEngine.updateListing({
    uid: tokenRes.user.uid,
    dealershipId: String(req.body?.dealershipId || ''),
    vehicleId: String(req.body?.vehicleId || ''),
    sellingNGN: req.body?.sellingNGN !== undefined ? Number(req.body.sellingNGN) : undefined,
    sellingCAD: req.body?.sellingCAD !== undefined ? Number(req.body.sellingCAD) : undefined,
    condition: req.body?.condition,
    description: req.body?.description,
    color: req.body?.color,
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  return res.json({ success: true, dealership: out.dealership, listing: out.listing });
});

app.post('/api/dealerships/upgrade', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  await ensureBackendAccount(tokenRes.user, req.body?.profileHint || {});
  const out = dealershipEngine.upgradeShowroom({
    uid: tokenRes.user.uid,
    dealershipId: String(req.body?.dealershipId || ''),
    currency: req.body?.currency === 'CAD' ? 'CAD' : 'NGN',
    economy: economyEngine,
    requestId: req.body?.requestId,
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  realtimeHub.broadcastAll({ type: 'dealership:updated', dealership: out.dealership });
  return res.json({ success: true, dealership: out.dealership, account: out.account });
});

app.post('/api/dealerships/buy-vehicle', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const acc = await ensureBackendAccount(tokenRes.user, req.body?.profileHint || {});
  const out = dealershipEngine.buyPublicVehicle({
    uid: tokenRes.user.uid,
    username: acc.username || 'citizen',
    dealershipId: String(req.body?.dealershipId || ''),
    vehicleId: String(req.body?.vehicleId || ''),
    currency: req.body?.currency === 'CAD' ? 'CAD' : 'NGN',
    economy: economyEngine,
    requestId: req.body?.requestId,
  });
  if (!out.ok) {
    return res.status(out.conflict ? 409 : 400).json({ error: out.error, conflict: Boolean(out.conflict) });
  }
  realtimeHub.broadcastAll({ type: 'dealership:updated', dealership: out.dealership });
  return res.json({
    success: true,
    dealership: out.dealership,
    listing: out.listing,
    buyerVehicleAsset: out.buyerVehicleAsset,
    account: out.account,
  });
});

// ---- MULTI-BANK SYSTEM (BANK APP WITH SCRYPT-HASHED CREDENTIALS & PIN TRANSFERS) ----
app.get('/api/banking/state', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const acc = await ensureBackendAccount(tokenRes.user);
  const accounts = bankingEngine.ensurePrimaryAccounts({
    uid: tokenRes.user.uid,
    username: acc.username,
    holderName: acc.username,
    preferredWalletNumber: acc.walletAccountNumber,
    economy: economyEngine,
  });
  return res.json({ success: true, banks: BANK_CATALOG, accounts });
});

app.post('/api/banking/setup-credentials', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  await ensureBackendAccount(tokenRes.user);
  const out = bankingEngine.setupPrimaryCredentials({
    uid: tokenRes.user.uid,
    accountId: String(req.body?.accountId || ''),
    holderName: req.body?.holderName,
    bankPassword: String(req.body?.bankPassword || ''),
    pin4: String(req.body?.pin4 || ''),
    economy: economyEngine,
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  return res.json({ success: true, account: out.account, bankToken: out.bankToken });
});

app.post('/api/banking/create-account', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const acc = await ensureBackendAccount(tokenRes.user);
  const out = bankingEngine.createBankAccount({
    uid: tokenRes.user.uid,
    username: acc.username,
    bankId: req.body?.bankId,
    holderName: String(req.body?.holderName || ''),
    bankPassword: String(req.body?.bankPassword || ''),
    pin4: String(req.body?.pin4 || ''),
    initialDepositMajor: Number(req.body?.initialDepositMajor || 0),
    economy: economyEngine,
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  return res.json({
    success: true,
    account: out.account,
    bankToken: out.bankToken,
    economyAccount: out.economyAccount,
  });
});

app.post('/api/banking/login', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  await ensureBackendAccount(tokenRes.user);
  const out = bankingEngine.loginBankAccount({
    uid: tokenRes.user.uid,
    bankId: req.body?.bankId,
    accountNumberOrId: String(req.body?.accountNumberOrId || ''),
    bankPassword: String(req.body?.bankPassword || ''),
    economy: economyEngine,
  });
  if (!out.ok) return res.status(401).json({ error: out.error });
  return res.json({ success: true, account: out.account, bankToken: out.bankToken });
});

app.post('/api/banking/logout', async (req, res) => {
  bankingEngine.logoutBankSession(String(req.body?.bankToken || ''));
  return res.json({ success: true });
});

app.post('/api/banking/change-pin', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const out = bankingEngine.changeBankPin({
    uid: tokenRes.user.uid,
    accountId: String(req.body?.accountId || ''),
    bankPassword: String(req.body?.bankPassword || ''),
    oldPin4: req.body?.oldPin4,
    newPin4: String(req.body?.newPin4 || ''),
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  return res.json({ success: true });
});

app.post('/api/banking/transfer', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  await ensureBackendAccount(tokenRes.user);
  const out = bankingEngine.executeTransfer({
    uid: tokenRes.user.uid,
    bankToken: String(req.body?.bankToken || ''),
    fromAccountId: String(req.body?.fromAccountId || ''),
    toIdentifier: String(req.body?.toIdentifier || ''),
    toBankId: req.body?.toBankId ? String(req.body.toBankId) : undefined,
    amountMajor: Number(req.body?.amountMajor || 0),
    pin4: String(req.body?.pin4 || ''),
    note: req.body?.note,
    requestId: req.body?.requestId,
    economy: economyEngine,
  });
  if (!out.ok) {
    return res.status(out.status || 400).json({ error: out.error });
  }
  return res.json({
    success: true,
    sourceAccount: out.sourceAccount,
    destinationAccountNumber: out.destinationAccountNumber,
    destinationBankName: out.destinationBankName,
    creditedAmountMajor: out.creditedAmountMajor,
    creditedCurrency: out.creditedCurrency,
    referenceNo: out.referenceNo,
    economyAccount: out.economyAccount,
  });
});

// ---- NAIJA RIDE ----
app.get('/api/rides/state', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  await ensureBackendAccount(tokenRes.user);
  return res.json({
    success: true,
    companies: RIDE_COMPANIES,
    history: lifestyleEngine.state.rides.filter((r) => r.uid === tokenRes.user!.uid).slice(0, 40),
  });
});

app.post('/api/rides/book', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  await ensureBackendAccount(tokenRes.user);
  const resBook = lifestyleEngine.bookRide({
    uid: tokenRes.user.uid,
    companyId: req.body?.companyId,
    pickup: String(req.body?.pickup || ''),
    destination: String(req.body?.destination || ''),
    distanceKm: Number(req.body?.distanceKm || 6),
    trafficMultiplier: Number(req.body?.trafficMultiplier || 1.0),
    trafficLabel: String(req.body?.trafficLabel || 'Standard Flow'),
    country: req.body?.country === 'canada' ? 'canada' : 'nigeria',
    economy: economyEngine,
    requestId: req.body?.requestId,
  });
  if (!resBook.ok) return res.status(400).json({ error: resBook.error });
  return res.json({ success: true, ride: resBook.ride, account: resBook.account });
});

app.post('/api/rides/status', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const resSt = lifestyleEngine.advanceRideStatus(tokenRes.user.uid, String(req.body?.rideId || ''), req.body?.status);
  if (!resSt.ok) return res.status(404).json({ error: 'Ride not found.' });
  return res.json({ success: true, ride: resSt.ride });
});

// ---- INTERACTIVE 3D PETS ----
app.get('/api/pets/state', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  await ensureBackendAccount(tokenRes.user);
  return res.json({
    success: true,
    catalog: PET_CATALOG,
    ownedPets: lifestyleEngine.state.pets.filter((p) => p.uid === tokenRes.user!.uid),
  });
});

app.post('/api/pets/buy', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  await ensureBackendAccount(tokenRes.user);
  const resBuy = lifestyleEngine.buyPet({
    uid: tokenRes.user.uid,
    speciesId: String(req.body?.speciesId || ''),
    petName: String(req.body?.petName || ''),
    currency: req.body?.currency === 'CAD' ? 'CAD' : 'NGN',
    economy: economyEngine,
    requestId: req.body?.requestId,
  });
  if (!resBuy.ok) return res.status(400).json({ error: resBuy.error });
  return res.json({ success: true, pet: resBuy.pet, account: resBuy.account });
});

app.post('/api/pets/care', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  await ensureBackendAccount(tokenRes.user);
  const resCare = lifestyleEngine.carePet({
    uid: tokenRes.user.uid,
    petId: String(req.body?.petId || ''),
    action: req.body?.action || 'feed',
    currency: req.body?.currency === 'CAD' ? 'CAD' : 'NGN',
    economy: economyEngine,
  });
  if (!resCare.ok) return res.status(400).json({ error: resCare.error });
  return res.json({ success: true, pet: resCare.pet, account: resCare.account });
});

// ---- INSURANCE ----
app.get('/api/insurance/state', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  await ensureBackendAccount(tokenRes.user);
  return res.json({
    success: true,
    plans: INSURANCE_PLANS,
    policies: lifestyleEngine.state.policies.filter((p) => p.uid === tokenRes.user!.uid),
  });
});

app.post('/api/insurance/buy', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  await ensureBackendAccount(tokenRes.user);
  const resBuy = lifestyleEngine.buyPolicy({
    uid: tokenRes.user.uid,
    planId: String(req.body?.planId || ''),
    currency: req.body?.currency === 'CAD' ? 'CAD' : 'NGN',
    economy: economyEngine,
    requestId: req.body?.requestId,
  });
  if (!resBuy.ok) return res.status(400).json({ error: resBuy.error });
  return res.json({ success: true, policy: resBuy.policy, account: resBuy.account });
});

app.post('/api/insurance/claim', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const acc = await ensureBackendAccount(tokenRes.user);
  const resClaim = lifestyleEngine.submitClaim({
    uid: tokenRes.user.uid,
    policyId: String(req.body?.policyId || ''),
    incidentKey: String(req.body?.incidentKey || ''),
    reason: String(req.body?.reason || ''),
    requestedMajor: Number(req.body?.requestedMajor || 0),
    hasMatchingAsset: Boolean(req.body?.hasMatchingAsset) || Boolean(acc && acc.businesses.length > 0),
    economy: economyEngine,
  });
  if (!resClaim.ok) return res.status(400).json({ error: resClaim.error, policy: resClaim.policy });
  return res.json({ success: true, payoutMajor: resClaim.payoutMajor, policy: resClaim.policy, account: resClaim.account });
});

// ---- RANDOM STREET ENCOUNTERS & SHARED WORLD EVENTS ----
app.get('/api/encounters/state', async (req, res) => {
  const stateId = String(req.query?.stateId || 'lagos').toLowerCase().trim();
  const sharedEvent = streetEncountersEngine.ensureSharedWorldEvent(stateId);
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) {
    return res.json({
      success: true,
      authenticated: false,
      sharedEvent,
    });
  }
  await ensureBackendAccount(tokenRes.user);
  const progression = streetEncountersEngine.getProgression(tokenRes.user.uid);
  return res.json({
    success: true,
    authenticated: true,
    progression,
    sharedEvent,
  });
});

app.post('/api/encounters/resolve', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  await ensureBackendAccount(tokenRes.user);
  const result = streetEncountersEngine.resolveEncounter({
    uid: tokenRes.user.uid,
    economy: economyEngine,
    payload: req.body,
  });
  if (!result.ok) return res.status(400).json({ error: result.error || 'Encounter resolution failed.' });
  return res.json({
    success: true,
    duplicate: Boolean(result.duplicate),
    progression: result.progression,
    account: result.account,
    receipt: result.receipt,
  });
});

app.post('/api/encounters/world-event/join', async (req, res) => {
  const stateId = String(req.body?.stateId || 'lagos').toLowerCase().trim();
  const tokenRes = await verifyFirebaseIdToken(req);
  let username = String(req.body?.username || 'Citizen').trim();
  if (tokenRes.ok && tokenRes.user) {
    const acc = await ensureBackendAccount(tokenRes.user);
    if (acc?.username) username = acc.username;
  }
  const sharedEvent = streetEncountersEngine.joinSharedWorldEvent({ stateId, username });
  return res.json({ success: true, sharedEvent });
});

// ---- NPC-RUN HOTELS BOOKING & ROOM LOCKS ----
app.get('/api/hotels/state', async (req, res) => {
  const hotelId = req.query?.hotelId ? String(req.query.hotelId).trim() : undefined;
  const tokenRes = req.headers.authorization ? await verifyFirebaseIdToken(req) : { ok: false };
  const uid = tokenRes.ok && tokenRes.user ? tokenRes.user.uid : undefined;
  const data = hotelEngine.getState({ hotelId, uid });
  return res.json({ success: true, ...data });
});

app.post('/api/hotels/book', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) {
    return res.status(401).json({ error: 'Authentication required to book a hotel room.' });
  }
  const acc = await ensureBackendAccount(tokenRes.user);
  const result = hotelEngine.bookRoom({
    uid: tokenRes.user.uid,
    username: acc?.username || 'Citizen',
    hotelId: String(req.body?.hotelId || ''),
    roomId: String(req.body?.roomId || ''),
    checkInDate: String(req.body?.checkInDate || ''),
    checkOutDate: String(req.body?.checkOutDate || ''),
    requestId: req.body?.requestId,
    economy: economyEngine,
  });
  if (!result.ok) {
    return res.status(400).json({ error: result.error || 'Booking failed.' });
  }
  return res.json({
    success: true,
    duplicate: Boolean(result.duplicate),
    booking: result.booking,
    lock: result.lock,
    account: result.account,
    receipt: result.receipt,
  });
});

app.post('/api/hotels/checkin', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) {
    return res.status(401).json({ error: 'Authentication required to check in.' });
  }
  const result = hotelEngine.checkIn({
    uid: tokenRes.user.uid,
    bookingId: String(req.body?.bookingId || ''),
  });
  if (!result.ok) {
    return res.status(400).json({ error: result.error || 'Check-in failed.' });
  }
  return res.json({ success: true, booking: result.booking, lock: result.lock });
});

app.post('/api/hotels/checkout', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) {
    return res.status(401).json({ error: 'Authentication required to check out.' });
  }
  const result = hotelEngine.checkOut({
    uid: tokenRes.user.uid,
    bookingId: String(req.body?.bookingId || ''),
  });
  if (!result.ok) {
    return res.status(400).json({ error: result.error || 'Check-out failed.' });
  }
  return res.json({ success: true, booking: result.booking, lock: result.lock });
});

app.post('/api/hotels/cancel', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) {
    return res.status(401).json({ error: 'Authentication required to cancel booking.' });
  }
  await ensureBackendAccount(tokenRes.user);
  const result = hotelEngine.cancelBooking({
    uid: tokenRes.user.uid,
    bookingId: String(req.body?.bookingId || ''),
    requestId: req.body?.requestId,
    economy: economyEngine,
  });
  if (!result.ok) {
    return res.status(400).json({ error: result.error || 'Cancellation failed.' });
  }
  return res.json({
    success: true,
    duplicate: Boolean(result.duplicate),
    booking: result.booking,
    lock: result.lock,
    refundMajor: result.refundMajor,
    refundPct: result.refundPct,
    account: result.account,
    receipt: result.receipt,
  });
});

// ---- PLAYER-OWNED AIRLINES, AIRPORTS, FLEET, PAYROLL & FLIGHTS (ZERO NPC AIRLINES) ----
app.get('/api/airline/public', (req, res) => {
  const data = airlineEngine.getPublicWorldState();
  return res.json({ success: true, ...data });
});

app.get('/api/airline/my-state', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  await ensureBackendAccount(tokenRes.user);
  const state = airlineEngine.getOwnerDashboardState(tokenRes.user.uid);
  return res.json({ success: true, ...state });
});

app.get('/api/flights/my-bookings', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  await ensureBackendAccount(tokenRes.user);
  airlineEngine.refreshOperationalLifecycle();
  const bookings = airlineEngine.state.bookings.filter((b) => b.passengerUid === tokenRes.user!.uid);
  return res.json({ success: true, bookings });
});

app.post('/api/airline/establish', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) {
    return res.status(401).json({ error: 'Authentication required to establish an airline.' });
  }
  const acc = await ensureBackendAccount(tokenRes.user);
  const out = airlineEngine.establishAirline({
    uid: tokenRes.user.uid,
    username: acc?.username || String(req.body?.username || 'founder'),
    name: String(req.body?.name || ''),
    iataPrefix: String(req.body?.iataPrefix || 'NJA'),
    logoIcon: String(req.body?.logoIcon || '✈️'),
    brandColor: String(req.body?.brandColor || '#0284c7'),
    accentColor: String(req.body?.accentColor || '#fbbf24'),
    description: String(req.body?.description || ''),
    country: req.body?.country === 'canada' ? 'canada' : 'nigeria',
    headquartersStateId: String(req.body?.headquartersStateId || 'lagos'),
    currency: req.body?.currency === 'CAD' ? 'CAD' : 'NGN',
    economy: economyEngine,
    requestId: req.body?.requestId,
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  realtimeHub.broadcastAll({ type: 'airline:updated', airlineId: out.airline.id });
  return res.json({ success: true, airline: out.airline, account: (out as any).account });
});

app.post('/api/airline/funds', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  await ensureBackendAccount(tokenRes.user);
  const out = airlineEngine.transferBusinessFunds({
    uid: tokenRes.user.uid,
    direction: req.body?.direction === 'WITHDRAW' ? 'WITHDRAW' : 'DEPOSIT',
    amountMajor: Number(req.body?.amountMajor || 0),
    currency: req.body?.currency === 'CAD' ? 'CAD' : 'NGN',
    economy: economyEngine,
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  return res.json({ success: true, airline: out.airline, account: out.account });
});

app.post('/api/airline/airport/build', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  await ensureBackendAccount(tokenRes.user);
  const out = airlineEngine.buildAirport({
    uid: tokenRes.user.uid,
    name: String(req.body?.name || ''),
    iataCode: String(req.body?.iataCode || ''),
    tier: req.body?.tier,
    country: req.body?.country === 'canada' ? 'canada' : 'nigeria',
    stateId: String(req.body?.stateId || 'lagos'),
    city: String(req.body?.city || ''),
    x: Number(req.body?.x || 50),
    y: Number(req.body?.y || 50),
    requestId: req.body?.requestId,
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  realtimeHub.broadcastAll({ type: 'airline:updated', airportId: out.airport?.id });
  return res.json({ success: true, airport: out.airport, airline: out.airline });
});

app.post('/api/airline/airport/upgrade', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  await ensureBackendAccount(tokenRes.user);
  const out = airlineEngine.upgradeAirport({
    uid: tokenRes.user.uid,
    airportId: String(req.body?.airportId || ''),
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  realtimeHub.broadcastAll({ type: 'airline:updated', airportId: out.airport.id });
  return res.json({ success: true, airport: out.airport, airline: out.airline });
});

app.post('/api/airline/aircraft/buy', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  await ensureBackendAccount(tokenRes.user);
  const out = airlineEngine.buyAircraft({
    uid: tokenRes.user.uid,
    catalogId: String(req.body?.catalogId || ''),
    homeAirportId: String(req.body?.homeAirportId || ''),
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  realtimeHub.broadcastAll({ type: 'airline:updated', aircraftId: out.aircraft.id });
  return res.json({ success: true, aircraft: out.aircraft, airline: out.airline });
});

app.post('/api/airline/aircraft/maintain', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  await ensureBackendAccount(tokenRes.user);
  const out = airlineEngine.maintainAircraft({
    uid: tokenRes.user.uid,
    aircraftId: String(req.body?.aircraftId || ''),
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  return res.json({ success: true, aircraft: out.aircraft, airline: out.airline });
});

app.post('/api/airline/employee/hire', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  await ensureBackendAccount(tokenRes.user);
  const out = airlineEngine.hireEmployee({
    uid: tokenRes.user.uid,
    candidateId: String(req.body?.candidateId || ''),
    assignedAirportId: req.body?.assignedAirportId ? String(req.body.assignedAirportId) : undefined,
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  return res.json({ success: true, employee: out.employee, airline: out.airline });
});

app.post('/api/airline/employee/assign-airport', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  await ensureBackendAccount(tokenRes.user);
  const out = airlineEngine.assignEmployeeAirport({
    uid: tokenRes.user.uid,
    employeeId: String(req.body?.employeeId || ''),
    airportId: req.body?.airportId ? String(req.body.airportId) : null,
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  return res.json({ success: true, employee: out.employee, airline: out.airline });
});

app.post('/api/airline/employee/dismiss', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const out = airlineEngine.dismissEmployee({
    uid: tokenRes.user.uid,
    employeeId: String(req.body?.employeeId || ''),
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  return res.json({ success: true });
});

app.post('/api/airline/payroll/settle', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const out = airlineEngine.settleUnpaidSalaries({ uid: tokenRes.user.uid });
  if (!out.ok) return res.status(400).json({ error: out.error });
  return res.json({ success: true, airline: out.airline, employees: out.employees });
});

app.post('/api/airline/catering/buy', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const out = airlineEngine.purchaseCatering({
    uid: tokenRes.user.uid,
    itemId: req.body?.itemId,
    packsCount: Number(req.body?.packsCount || 1),
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  return res.json({ success: true, airline: out.airline });
});

app.post('/api/airline/route/create', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const out = airlineEngine.createRoute({
    uid: tokenRes.user.uid,
    originAirportId: String(req.body?.originAirportId || ''),
    destinationStateId: String(req.body?.destinationStateId || ''),
    customEconomyPrice: req.body?.customEconomyPrice ? Number(req.body.customEconomyPrice) : undefined,
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  realtimeHub.broadcastAll({ type: 'airline:updated', routeId: out.route.id });
  return res.json({ success: true, route: out.route, airline: out.airline });
});

app.post('/api/airline/route/pricing', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const out = airlineEngine.updateRoutePricing({
    uid: tokenRes.user.uid,
    routeId: String(req.body?.routeId || ''),
    cabinPricesNGN: req.body?.cabinPricesNGN,
    cabinPricesCAD: req.body?.cabinPricesCAD,
    promoDiscountPct: typeof req.body?.promoDiscountPct === 'number' ? req.body.promoDiscountPct : undefined,
    promoLabel: req.body?.promoLabel,
    isActive: typeof req.body?.isActive === 'boolean' ? req.body.isActive : undefined,
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  realtimeHub.broadcastAll({ type: 'airline:updated', routeId: out.route.id });
  return res.json({ success: true, route: out.route });
});

app.post('/api/airline/flight/schedule', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const out = airlineEngine.scheduleFlight({
    uid: tokenRes.user.uid,
    routeId: String(req.body?.routeId || ''),
    aircraftId: String(req.body?.aircraftId || ''),
    pilotId: String(req.body?.pilotId || ''),
    copilotId: req.body?.copilotId ? String(req.body.copilotId) : undefined,
    cabinCrewIds: Array.isArray(req.body?.cabinCrewIds) ? req.body.cabinCrewIds : [],
    departureDelayMinutes: Number(req.body?.departureDelayMinutes || 10),
    recurring: req.body?.recurring === 'DAILY' || req.body?.recurring === 'WEEKLY' ? req.body.recurring : 'NONE',
    cateringPlan: req.body?.cateringPlan,
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  realtimeHub.broadcastAll({ type: 'airline:updated', flightId: out.flight.id });
  return res.json({ success: true, flight: out.flight, airline: out.airline });
});

app.post('/api/airline/settings', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const out = airlineEngine.updateAirlineSettings({
    uid: tokenRes.user.uid,
    name: req.body?.name,
    description: req.body?.description,
    logoIcon: req.body?.logoIcon,
    brandColor: req.body?.brandColor,
    accentColor: req.body?.accentColor,
    ticketSalesPaused: typeof req.body?.ticketSalesPaused === 'boolean' ? req.body.ticketSalesPaused : undefined,
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  realtimeHub.broadcastAll({ type: 'airline:updated', airlineId: out.airline.id });
  return res.json({ success: true, airline: out.airline });
});

app.post('/api/flights/book', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required to book flights.' });
  const acc = await ensureBackendAccount(tokenRes.user);
  const out = airlineEngine.bookPlayerTicket({
    passengerUid: tokenRes.user.uid,
    passengerUsername: acc?.username || String(req.body?.username || 'Citizen'),
    flightId: String(req.body?.flightId || ''),
    cabinClass: req.body?.cabinClass || 'economy',
    hasInternationalVisa: Boolean(req.body?.hasInternationalVisa),
    economy: economyEngine,
    requestId: req.body?.requestId,
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  realtimeHub.broadcastAll({ type: 'airline:updated', flightId: out.flight.id });
  return res.json({
    success: true,
    booking: out.booking,
    flight: out.flight,
    airline: out.airline,
    account: out.account,
  });
});

app.post('/api/flights/booking/stage', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const out = airlineEngine.advanceBookingStage({
    uid: tokenRes.user.uid,
    bookingId: String(req.body?.bookingId || ''),
    nextStatus: req.body?.nextStatus,
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  return res.json({ success: true, booking: out.booking });
});

app.post('/api/flights/review', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) return res.status(401).json({ error: 'Authentication required.' });
  const acc = await ensureBackendAccount(tokenRes.user);
  const out = airlineEngine.submitAirlineReview({
    uid: tokenRes.user.uid,
    username: acc?.username || 'Citizen',
    bookingId: String(req.body?.bookingId || ''),
    rating: Number(req.body?.rating || 5),
    comment: String(req.body?.comment || ''),
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  return res.json({ success: true, airline: out.airline, review: out.review });
});

// =========================================================================
// ELECTRICITY, NEPA ZONES, BACKUP SYSTEMS & SUNDAY WEEKLY BILLING API
// =========================================================================
app.get('/api/electricity/grid', (_req, res) => {
  return res.json({
    success: true,
    grid: electricityEngine.getLegacyNepaSummary(),
    detailedGrid: electricityEngine.grid,
    serverTime: Date.now(),
  });
});

app.post('/api/electricity/sync', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  await ensureBackendAccount(tokenRes.user);
  const ownedProperties = Array.isArray(req.body?.ownedProperties) ? req.body.ownedProperties : [];
  const weatherByState = req.body?.weatherByState && typeof req.body.weatherByState === 'object' ? req.body.weatherByState : undefined;
  const clientSeedState = req.body?.clientSeedState || null;
  const out = electricityEngine.syncAndTickUser({
    uid: tokenRes.user.uid,
    ownedProperties,
    weatherByState,
    economy: economyEngine,
    clientSeedState,
  });
  return res.json({
    success: true,
    grid: electricityEngine.grid,
    userState: out.userState,
    processedBills: out.processedBills,
    alerts: out.alerts,
    account: out.account,
  });
});

app.post('/api/electricity/buy-equipment', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  await ensureBackendAccount(tokenRes.user);
  const out = electricityEngine.buyEquipment({
    uid: tokenRes.user.uid,
    propertyId: String(req.body?.propertyId || ''),
    kind: req.body?.kind,
    modelId: String(req.body?.modelId || ''),
    ownedProperties: Array.isArray(req.body?.ownedProperties) ? req.body.ownedProperties : [],
    economy: economyEngine,
    requestId: req.body?.requestId,
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  return res.json({
    success: true,
    grid: electricityEngine.grid,
    userState: out.userState,
    account: out.account,
  });
});

app.post('/api/electricity/buy-fuel', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  await ensureBackendAccount(tokenRes.user);
  const out = electricityEngine.buyFuel({
    uid: tokenRes.user.uid,
    propertyId: String(req.body?.propertyId || ''),
    liters: Number(req.body?.liters || 10),
    ownedProperties: Array.isArray(req.body?.ownedProperties) ? req.body.ownedProperties : [],
    economy: economyEngine,
    requestId: req.body?.requestId,
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  return res.json({
    success: true,
    grid: electricityEngine.grid,
    userState: out.userState,
    account: out.account,
  });
});

app.post('/api/electricity/maintenance', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  await ensureBackendAccount(tokenRes.user);
  const out = electricityEngine.performMaintenance({
    uid: tokenRes.user.uid,
    propertyId: String(req.body?.propertyId || ''),
    serviceId: String(req.body?.serviceId || ''),
    ownedProperties: Array.isArray(req.body?.ownedProperties) ? req.body.ownedProperties : [],
    economy: economyEngine,
    requestId: req.body?.requestId,
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  return res.json({
    success: true,
    grid: electricityEngine.grid,
    userState: out.userState,
    account: out.account,
  });
});

app.post('/api/electricity/pay-bill', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  await ensureBackendAccount(tokenRes.user);
  const out = electricityEngine.payUnpaidBill({
    uid: tokenRes.user.uid,
    billId: String(req.body?.billId || ''),
    ownedProperties: Array.isArray(req.body?.ownedProperties) ? req.body.ownedProperties : [],
    economy: economyEngine,
    requestId: req.body?.requestId,
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  return res.json({
    success: true,
    grid: electricityEngine.grid,
    userState: out.userState,
    account: out.account,
  });
});

app.post('/api/electricity/controls', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  const out = electricityEngine.updatePropertyControls({
    uid: tokenRes.user.uid,
    propertyId: String(req.body?.propertyId || ''),
    ownedProperties: Array.isArray(req.body?.ownedProperties) ? req.body.ownedProperties : [],
    settingsPatch: req.body?.settingsPatch,
    applianceToggle: req.body?.applianceToggle,
    generatorRunning: typeof req.body?.generatorRunning === 'boolean' ? req.body.generatorRunning : undefined,
    inverterEnabled: typeof req.body?.inverterEnabled === 'boolean' ? req.body.inverterEnabled : undefined,
    solarEnabled: typeof req.body?.solarEnabled === 'boolean' ? req.body.solarEnabled : undefined,
  });
  if (!out.ok) return res.status(400).json({ error: out.error });
  return res.json({
    success: true,
    grid: electricityEngine.grid,
    userState: out.userState,
  });
});

// Real-time meteorological cache (keyed by lat/lon, 10-min TTL)
const serverWeatherCache = new Map<string, { payload: any; expiresAt: number }>();

const WEATHER_STATE_COORDS: Record<string, { lat: number; lon: number; name: string; tz: string }> = {
  lagos: { lat: 6.5244, lon: 3.3792, name: 'Lagos', tz: 'Africa/Lagos' },
  fct: { lat: 9.0765, lon: 7.3986, name: 'Abuja FCT', tz: 'Africa/Lagos' },
  fct_abuja: { lat: 9.0765, lon: 7.3986, name: 'Abuja FCT', tz: 'Africa/Lagos' },
  abuja: { lat: 9.0765, lon: 7.3986, name: 'Abuja FCT', tz: 'Africa/Lagos' },
  canada: { lat: 43.6532, lon: -79.3832, name: 'Toronto, Canada', tz: 'America/Toronto' },
  imo: { lat: 5.485, lon: 7.035, name: 'Imo (Owerri)', tz: 'Africa/Lagos' },
  rivers: { lat: 4.8156, lon: 7.0498, name: 'Rivers (Port Harcourt)', tz: 'Africa/Lagos' },
  kano: { lat: 12.0022, lon: 8.592, name: 'Kano', tz: 'Africa/Lagos' },
  oyo: { lat: 7.3775, lon: 3.947, name: 'Oyo (Ibadan)', tz: 'Africa/Lagos' },
  enugu: { lat: 6.4584, lon: 7.5464, name: 'Enugu', tz: 'Africa/Lagos' },
  delta: { lat: 6.1982, lon: 6.7329, name: 'Delta (Asaba)', tz: 'Africa/Lagos' },
  kaduna: { lat: 10.5105, lon: 7.4165, name: 'Kaduna', tz: 'Africa/Lagos' },
  plateau: { lat: 9.8965, lon: 8.8583, name: 'Plateau (Jos)', tz: 'Africa/Lagos' },
  akwa_ibom: { lat: 5.0377, lon: 7.9128, name: 'Akwa Ibom (Uyo)', tz: 'Africa/Lagos' },
  anambra: { lat: 6.2209, lon: 7.0723, name: 'Anambra (Awka)', tz: 'Africa/Lagos' },
  ogun: { lat: 7.1557, lon: 3.3451, name: 'Ogun (Abeokuta)', tz: 'Africa/Lagos' },
  edo: { lat: 6.335, lon: 5.6037, name: 'Edo (Benin City)', tz: 'Africa/Lagos' },
  borno: { lat: 11.8333, lon: 13.15, name: 'Borno (Maiduguri)', tz: 'Africa/Lagos' },
  sokoto: { lat: 13.0609, lon: 5.2476, name: 'Sokoto', tz: 'Africa/Lagos' },
  cross_river: { lat: 4.9757, lon: 8.3417, name: 'Cross River (Calabar)', tz: 'Africa/Lagos' },
  benue: { lat: 7.7321, lon: 8.5391, name: 'Benue (Makurdi)', tz: 'Africa/Lagos' },
  kwara: { lat: 8.4966, lon: 4.5421, name: 'Kwara (Ilorin)', tz: 'Africa/Lagos' },
  ondo: { lat: 7.2571, lon: 5.2058, name: 'Ondo (Akure)', tz: 'Africa/Lagos' },
  osun: { lat: 7.7827, lon: 4.5418, name: 'Osun (Osogbo)', tz: 'Africa/Lagos' },
  ekiti: { lat: 7.6214, lon: 5.2215, name: 'Ekiti (Ado-Ekiti)', tz: 'Africa/Lagos' },
  abia: { lat: 5.526, lon: 7.4896, name: 'Abia (Umuahia)', tz: 'Africa/Lagos' },
  ebonyi: { lat: 6.3249, lon: 8.1137, name: 'Ebonyi (Abakaliki)', tz: 'Africa/Lagos' },
  kogi: { lat: 7.8023, lon: 6.7333, name: 'Kogi (Lokoja)', tz: 'Africa/Lagos' },
  nasarawa: { lat: 8.4932, lon: 8.5153, name: 'Nasarawa (Lafia)', tz: 'Africa/Lagos' },
  niger: { lat: 9.6139, lon: 6.5569, name: 'Niger (Minna)', tz: 'Africa/Lagos' },
  adamawa: { lat: 9.2094, lon: 12.4818, name: 'Adamawa (Yola)', tz: 'Africa/Lagos' },
  bauchi: { lat: 10.3158, lon: 9.8442, name: 'Bauchi', tz: 'Africa/Lagos' },
  gombe: { lat: 10.2897, lon: 11.1673, name: 'Gombe', tz: 'Africa/Lagos' },
  taraba: { lat: 8.8937, lon: 11.3614, name: 'Taraba (Jalingo)', tz: 'Africa/Lagos' },
  yobe: { lat: 11.747, lon: 11.9608, name: 'Yobe (Damaturu)', tz: 'Africa/Lagos' },
  jigawa: { lat: 11.7583, lon: 9.3389, name: 'Jigawa (Dutse)', tz: 'Africa/Lagos' },
  katsina: { lat: 12.9908, lon: 7.6018, name: 'Katsina', tz: 'Africa/Lagos' },
  kebbi: { lat: 12.4539, lon: 4.1975, name: 'Kebbi (Birnin Kebbi)', tz: 'Africa/Lagos' },
  zamfara: { lat: 12.1628, lon: 6.6614, name: 'Zamfara (Gusau)', tz: 'Africa/Lagos' },
  bayelsa: { lat: 4.9267, lon: 6.2676, name: 'Bayelsa (Yenagoa)', tz: 'Africa/Lagos' },
};

app.get('/api/weather', async (req, res) => {
  const stateId = String(req.query.stateId || 'lagos').toLowerCase().trim();
  const coords = WEATHER_STATE_COORDS[stateId] || WEATHER_STATE_COORDS.lagos;
  const now = Date.now();
  const cached = serverWeatherCache.get(stateId);
  if (cached && cached.expiresAt > now) {
    return res.json(cached.payload);
  }

  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lon}&current=temperature_2m,relative_humidity_2m,is_day,precipitation,rain,showers,snowfall,weather_code,cloud_cover,wind_speed_10m&timezone=${encodeURIComponent(coords.tz)}`;
    const resp = await fetch(url);
    if (!resp.ok) {
      throw new Error(`Open-Meteo HTTP ${resp.status}`);
    }
    const json = await resp.json();
    const cur = json.current || {};
    const payload = {
      ok: true,
      stateId,
      locationName: coords.name,
      timezone: coords.tz,
      temperatureC: Math.round(Number(cur.temperature_2m ?? 26)),
      humidityPct: Math.round(Number(cur.relative_humidity_2m ?? 70)),
      isDay: Number(cur.is_day ?? 1) === 1,
      precipitationMm: Number(cur.precipitation ?? 0),
      rainMm: Number(cur.rain ?? 0),
      snowfallCm: Number(cur.snowfall ?? 0),
      weatherCode: Number(cur.weather_code ?? 0),
      cloudCoverPct: Math.round(Number(cur.cloud_cover ?? 25)),
      windSpeedKmh: Math.round(Number(cur.wind_speed_10m ?? 10)),
      source: 'live_open_meteo',
      fetchedAt: new Date().toISOString(),
    };
    serverWeatherCache.set(stateId, { payload, expiresAt: now + 10 * 60 * 1000 });
    return res.json(payload);
  } catch (err) {
    console.warn('Weather API upstream failed:', err);
    return res.status(502).json({ ok: false, error: 'Weather service unavailable' });
  }
});

// =========================================================================
// APEX FOOTBALL MANAGER 27 — VERIFIED 2026/27 FOOTBALL DATABASE API
// =========================================================================
const FM_DB_PATH = path.resolve(__dirname, 'src', 'data', 'verifiedFootballSnapshot2026_27.json');
let fmRefreshInFlight = false;
let fmLastRefreshMs = 0;

function readServerFootballSnapshot() {
  if (!fs.existsSync(FM_DB_PATH)) return null;
  const raw = fs.readFileSync(FM_DB_PATH, 'utf-8');
  return JSON.parse(raw);
}

app.get('/api/football-db/meta', (_req, res) => {
  try {
    const snap = readServerFootballSnapshot();
    const providerKeyConfigured = Boolean(process.env.FOOTBALL_DATA_API_KEY?.trim());
    if (!snap) {
      return res.status(404).json({ ok: false, error: 'Verified football snapshot not found.' });
    }
    return res.json({
      ok: true,
      meta: snap.meta,
      providerKeyConfigured,
    });
  } catch (err) {
    console.error('Football DB meta error:', err);
    return res.status(500).json({ ok: false, error: 'Failed reading football database metadata.' });
  }
});

app.get('/api/football-db/dataset', (_req, res) => {
  try {
    const snap = readServerFootballSnapshot();
    if (!snap) {
      return res.status(404).json({ ok: false, error: 'Verified football snapshot not found.' });
    }
    return res.json({ ok: true, dataset: snap });
  } catch (err) {
    console.error('Football DB dataset error:', err);
    return res.status(500).json({ ok: false, error: 'Failed reading football database dataset.' });
  }
});

app.post('/api/football-db/refresh', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) {
    return res.status(401).json({ ok: false, error: 'Sign in required to refresh the live football database.' });
  }

  const now = Date.now();
  if (fmRefreshInFlight) {
    return res.status(429).json({ ok: false, error: 'A football database sync is already running. Please wait.' });
  }
  if (now - fmLastRefreshMs < 3 * 60 * 1000) {
    const waitSec = Math.ceil((3 * 60 * 1000 - (now - fmLastRefreshMs)) / 1000);
    return res.status(429).json({
      ok: false,
      error: `Database was just refreshed. Try again in ${waitSec}s.`,
    });
  }

  fmRefreshInFlight = true;
  try {
    const dataset = await syncVerified2026_27Database({
      footballDataApiKey: process.env.FOOTBALL_DATA_API_KEY,
      includeMatchLineups: true,
    });
    const validation = validateVerifiedFootballDataset(dataset);
    if (!validation.passed) {
      return res.status(422).json({
        ok: false,
        error: validation.summary,
        checks: validation.checks,
      });
    }
    dataset.meta.validationStatus = 'verified';
    dataset.meta.checks = validation.checks;
    dataset.meta.incompleteClubsCount = validation.incompleteClubIds.length;

    const tmpPath = `${FM_DB_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(dataset), 'utf-8');
    fs.renameSync(tmpPath, FM_DB_PATH);
    fmLastRefreshMs = Date.now();

    return res.json({ ok: true, dataset });
  } catch (err) {
    console.error('Football DB refresh error:', err);
    return res.status(502).json({
      ok: false,
      error: 'Live football data provider temporarily unavailable. Existing verified snapshot kept intact.',
    });
  } finally {
    fmRefreshInFlight = false;
  }
});

// =========================================================================
// REAL-MONEY TOP UP SYSTEM (Paystack / Flutterwave · Server-Verified Only)
// =========================================================================

// Public Top Up config (enabled packages, gateway mode, masked settlement summary — ZERO secrets)
app.get('/api/topup/config', (_req, res) => {
  return res.json({ ok: true, config: topUpEngine.getPublicConfig() });
});

// Helper: ensure authenticated player has an initialized server economy account before checkout/credit
function ensureTopUpEconomyAccount(user: {
  uid: string;
  email: string;
  username?: string;
}): ServerEconomyAccount {
  const existing = economyEngine.store.accountsByUid[user.uid];
  if (existing) {
    ensureAccountMinorUnits(existing, Boolean(existing.isOwner));
    return existing;
  }
  const cleanUser = String(user.username || user.email.split('@')[0] || 'citizen')
    .replace(/[^a-zA-Z0-9_.-]/g, '')
    .slice(0, 24) || 'citizen';
  const created = economyEngine.ensureAccount({
    uid: user.uid,
    username: cleanUser,
    isOwner: user.email === OWNER_EMAIL && cleanUser.toLowerCase() === OWNER_USERNAME,
  });
  economyEngine.save();
  return created;
}

// Initiate real-money checkout session (hosted debit card or bank transfer)
app.post('/api/topup/initiate', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) {
    return res.status(tokenRes.status || 401).json({ ok: false, error: tokenRes.error || 'Authentication required.' });
  }

  const { packageId, paymentMethod, guardianConfirmed, returnUrl } = req.body || {};
  if (!packageId || typeof packageId !== 'string') {
    return res.status(400).json({ ok: false, error: 'Please select a valid top-up package.' });
  }

  const method = paymentMethod === 'bank_transfer' ? 'bank_transfer' : paymentMethod === 'card' ? 'card' : null;
  if (!method) {
    return res.status(400).json({ ok: false, error: 'Invalid payment method selected.' });
  }

  const userFields = await fetchFirestoreUserFields(tokenRes.user.uid, tokenRes.user.idToken);
  if (userFields?.accountStatus === 'suspended') {
    return res.status(403).json({ ok: false, error: 'Suspended accounts cannot initiate purchases.' });
  }

  const acc = ensureTopUpEconomyAccount({
    uid: tokenRes.user.uid,
    email: tokenRes.user.email,
    username: userFields?.usernameLower,
  });

  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000').split(',')[0].trim();
  const fallbackOrigin = `${proto}://${host}`;

  const result = await topUpEngine.initiateCheckout({
    uid: tokenRes.user.uid,
    username: acc.username,
    email: tokenRes.user.email,
    packageId,
    paymentMethod: method,
    guardianConfirmed: guardianConfirmed === true,
    returnUrl: typeof returnUrl === 'string' ? returnUrl : undefined,
    fallbackOrigin,
  });

  if (!result.ok) {
    return res.status(result.status || 400).json({
      ok: false,
      error: result.error,
      gatewayConfigured: result.gatewayConfigured,
      transaction: result.transaction,
    });
  }

  return res.json({
    ok: true,
    transaction: result.transaction,
    checkoutUrl: result.checkoutUrl,
  });
});

// Independently verify payment with gateway and idempotently credit account
app.post('/api/topup/verify', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) {
    return res.status(tokenRes.status || 401).json({ ok: false, error: tokenRes.error || 'Authentication required.' });
  }

  const reference = String(req.body?.reference || '').trim();
  if (!reference || reference.length > 100) {
    return res.status(400).json({ ok: false, error: 'Valid transaction reference is required.' });
  }

  const existingTx = topUpEngine.getTransactionByReference(reference);
  if (!existingTx) {
    return res.status(404).json({ ok: false, error: 'Transaction reference not found.' });
  }
  if (existingTx.uid !== tokenRes.user.uid) {
    const ownerCheck = await verifyStrictOwnerToken(req);
    if (!ownerCheck.ok) {
      return res.status(403).json({ ok: false, error: 'Unauthorized to access this transaction.' });
    }
  }

  const result = await topUpEngine.verifyTransactionWithProvider(reference);
  if (!result.ok) {
    return res.status(400).json({
      ok: false,
      error: result.error,
      transaction: result.transaction,
    });
  }

  return res.json({
    ok: true,
    alreadyProcessed: Boolean(result.alreadyProcessed),
    transaction: result.transaction,
    account: result.account,
  });
});

// Player marks their own pending checkout as cancelled (never affects already credited transactions)
app.post('/api/topup/cancel', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) {
    return res.status(tokenRes.status || 401).json({ ok: false, error: tokenRes.error || 'Authentication required.' });
  }
  const reference = String(req.body?.reference || '').trim();
  if (!reference) {
    return res.status(400).json({ ok: false, error: 'Reference is required.' });
  }
  const result = topUpEngine.markCancelledByPlayer(reference, tokenRes.user.uid);
  if (!result.ok) {
    return res.status(result.error === 'Unauthorized.' ? 403 : 404).json(result);
  }
  return res.json(result);
});

// Authenticated player's own Top Up transaction history
app.get('/api/topup/history', async (req, res) => {
  const tokenRes = await verifyFirebaseIdToken(req);
  if (!tokenRes.ok || !tokenRes.user) {
    return res.status(tokenRes.status || 401).json({ ok: false, error: tokenRes.error || 'Authentication required.' });
  }
  const transactions = topUpEngine.getPlayerTransactions(tokenRes.user.uid);
  const acc = economyEngine.store.accountsByUid[tokenRes.user.uid];
  return res.json({
    ok: true,
    transactions,
    account: acc || null,
  });
});

// Cryptographically verified Paystack Webhook (HMAC-SHA512 over raw request body)
app.post('/api/topup/webhook/paystack', (req: any, res) => {
  const signature = req.headers['x-paystack-signature'];
  const rawBody: Buffer | undefined = req.rawBody;
  if (!rawBody || typeof signature !== 'string') {
    return res.status(401).json({ ok: false, error: 'Missing webhook signature or raw payload.' });
  }
  if (!topUpEngine.verifyPaystackWebhookSignature(rawBody, signature)) {
    return res.status(401).json({ ok: false, error: 'Invalid Paystack webhook signature.' });
  }
  const result = topUpEngine.handlePaystackWebhookPayload(req.body);
  return res.status(200).json({ ok: result.ok, ignored: Boolean(result.ignored) });
});

// Verified Flutterwave Webhook (constant-time verif-hash check)
app.post('/api/topup/webhook/flutterwave', (req, res) => {
  const verifHash = req.headers['verif-hash'];
  if (typeof verifHash !== 'string' || !topUpEngine.verifyFlutterwaveWebhookHash(verifHash)) {
    return res.status(401).json({ ok: false, error: 'Invalid Flutterwave webhook signature.' });
  }
  const result = topUpEngine.handleFlutterwaveWebhookPayload(req.body);
  return res.status(200).json({ ok: result.ok, ignored: Boolean(result.ignored) });
});

// ---------------- OWNER-ONLY TOP UP ADMINISTRATION ----------------

app.get('/api/topup/admin/overview', async (req, res) => {
  const owner = await verifyStrictOwnerToken(req);
  if (!owner.ok) {
    return res.status(owner.status || 403).json({ ok: false, error: owner.error });
  }
  const search = typeof req.query.search === 'string' ? req.query.search : '';
  const status = typeof req.query.status === 'string' ? req.query.status : 'all';
  return res.json({ ok: true, overview: topUpEngine.getAdminOverview({ search, status }) });
});

app.post('/api/topup/admin/toggle', async (req, res) => {
  const owner = await verifyStrictOwnerToken(req);
  if (!owner.ok || !owner.uid || !owner.email || !owner.usernameLower) {
    return res.status(owner.status || 403).json({ ok: false, error: owner.error });
  }
  const enabled = Boolean(req.body?.enabled);
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 200) : undefined;
  const topUpEnabled = topUpEngine.setTopUpEnabled({
    enabled,
    reason,
    actorUid: owner.uid,
    actorUsername: owner.usernameLower,
    actorEmail: owner.email,
  });
  return res.json({ ok: true, topUpEnabled });
});

app.patch('/api/topup/admin/packages/:packageId', async (req, res) => {
  const owner = await verifyStrictOwnerToken(req);
  if (!owner.ok || !owner.uid || !owner.email || !owner.usernameLower) {
    return res.status(owner.status || 403).json({ ok: false, error: owner.error });
  }
  const { label, realPriceNGN, virtualCashNGN, bonusCashNGN, badge, enabled } = req.body || {};
  const result = topUpEngine.updatePackage({
    packageId: req.params.packageId,
    label,
    realPriceNGN,
    virtualCashNGN,
    bonusCashNGN,
    badge,
    enabled,
    actorUid: owner.uid,
    actorUsername: owner.usernameLower,
    actorEmail: owner.email,
  });
  if (!result.ok) {
    return res.status(400).json(result);
  }
  return res.json(result);
});

app.patch('/api/topup/admin/settlement', async (req, res) => {
  const owner = await verifyStrictOwnerToken(req);
  if (!owner.ok || !owner.uid || !owner.email || !owner.usernameLower) {
    return res.status(owner.status || 403).json({ ok: false, error: owner.error });
  }
  const { bankName, accountNumber, accountName, ownershipVerified } = req.body || {};
  const result = topUpEngine.updateSettlementConfig({
    bankName,
    accountNumber,
    accountName,
    ownershipVerified,
    actorUid: owner.uid,
    actorUsername: owner.usernameLower,
    actorEmail: owner.email,
  });
  if (!result.ok) {
    return res.status(400).json(result);
  }
  return res.json(result);
});

app.post('/api/topup/admin/transactions/:reference/verify', async (req, res) => {
  const owner = await verifyStrictOwnerToken(req);
  if (!owner.ok) {
    return res.status(owner.status || 403).json({ ok: false, error: owner.error });
  }
  const result = await topUpEngine.verifyTransactionWithProvider(req.params.reference);
  if (!result.ok) {
    return res.status(400).json(result);
  }
  return res.json(result);
});

app.post('/api/topup/admin/transactions/:reference/refund', async (req, res) => {
  const owner = await verifyStrictOwnerToken(req);
  if (!owner.ok || !owner.uid || !owner.email || !owner.usernameLower) {
    return res.status(owner.status || 403).json({ ok: false, error: owner.error });
  }
  const reason = typeof req.body?.reason === 'string' ? req.body.reason : '';
  const result = topUpEngine.adminRefundTransaction({
    reference: req.params.reference,
    reason,
    actorUid: owner.uid,
    actorUsername: owner.usernameLower,
    actorEmail: owner.email,
  });
  if (!result.ok) {
    return res.status(400).json(result);
  }
  return res.json(result);
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    citizensCount: Object.keys(economyEngine.store.accountsByUid).length,
    onlineWsCount: realtimeHub.getOnlineUsernames().length,
    watClock: getWatClock(),
    time: new Date().toISOString(),
  });
});

async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = http.createServer(app);
  realtimeHub.attach(server);
  setInterval(() => {
    const completed = schoolEngine.reconcileConstruction(Date.now());
    for (const sch of completed) {
      realtimeHub.broadcastAll({ type: 'school:completed', school: sch });
    }
    airlineEngine.refreshOperationalLifecycle();
  }, 5000);
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server + WebSocket Hub listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
});

