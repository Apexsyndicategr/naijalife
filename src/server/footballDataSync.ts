/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { FM_LEAGUES } from '../data/fmLeaguesAndClubs';
import {
  FMFormation,
  FMMentality,
  FMPlayingStyle,
  FMPosition,
  FMVerifiedClubRecord,
  FMVerifiedFootballDataset,
  FMVerifiedPlayerRecord,
} from '../types/footballManager';
import { validateVerifiedFootballDataset } from '../utils/fmDatabaseValidator';

export interface LeagueFetchMeta {
  id: string;
  espnSlug: string;
  fdCode?: string;
  wikiTitle: string;
  country: string;
  tier: 1 | 2;
  prestigeBoost: number;
}

export const SYNC_LEAGUES: LeagueFetchMeta[] = [
  { id: 'eng_pl', espnSlug: 'eng.1', fdCode: 'PL', wikiTitle: '2026–27_Premier_League', country: 'England', tier: 1, prestigeBoost: 7 },
  { id: 'eng_champ', espnSlug: 'eng.2', fdCode: 'ELC', wikiTitle: '2026–27_EFL_Championship', country: 'England', tier: 2, prestigeBoost: 3 },
  { id: 'esp_laliga', espnSlug: 'esp.1', fdCode: 'PD', wikiTitle: '2026–27_La_Liga', country: 'Spain', tier: 1, prestigeBoost: 7 },
  { id: 'esp_segunda', espnSlug: 'esp.2', wikiTitle: '2026–27_Segunda_División', country: 'Spain', tier: 2, prestigeBoost: 2 },
  { id: 'ita_seriea', espnSlug: 'ita.1', fdCode: 'SA', wikiTitle: '2026–27_Serie_A', country: 'Italy', tier: 1, prestigeBoost: 6 },
  { id: 'ita_serieb', espnSlug: 'ita.2', wikiTitle: '2026–27_Serie_B', country: 'Italy', tier: 2, prestigeBoost: 1 },
  { id: 'ger_bundesliga', espnSlug: 'ger.1', fdCode: 'BL1', wikiTitle: '2026–27_Bundesliga', country: 'Germany', tier: 1, prestigeBoost: 6 },
  { id: 'ger_2bundesliga', espnSlug: 'ger.2', wikiTitle: '2026–27_2._Bundesliga', country: 'Germany', tier: 2, prestigeBoost: 1 },
  { id: 'fra_ligue1', espnSlug: 'fra.1', fdCode: 'FL1', wikiTitle: '2026–27_Ligue_1', country: 'France', tier: 1, prestigeBoost: 5 },
  { id: 'fra_ligue2', espnSlug: 'fra.2', wikiTitle: '2026–27_Ligue_2', country: 'France', tier: 2, prestigeBoost: 0 },
  { id: 'por_liga', espnSlug: 'por.1', fdCode: 'PPL', wikiTitle: '2026–27_Primeira_Liga', country: 'Portugal', tier: 1, prestigeBoost: 4 },
  { id: 'ned_eredivisie', espnSlug: 'ned.1', fdCode: 'DED', wikiTitle: '2026–27_Eredivisie', country: 'Netherlands', tier: 1, prestigeBoost: 4 },
];

const HISTORICAL_CHAMPIONS_REP: Record<string, number> = {
  'real madrid': 93,
  'manchester city': 91,
  'fc barcelona': 91,
  'barcelona': 91,
  'liverpool': 90,
  'bayern munich': 91,
  'fc bayern münchen': 91,
  'arsenal': 90,
  'paris saint-germain': 91,
  'inter milan': 89,
  'internazionale': 89,
  'atletico madrid': 88,
  'atlético madrid': 88,
  'atlético de madrid': 88,
  'chelsea': 86,
  'borussia dortmund': 86,
  'juventus': 86,
  'bayer leverkusen': 86,
  'napoli': 86,
  'ac milan': 85,
  'newcastle united': 84,
  'manchester united': 85,
  'tottenham hotspur': 84,
  'aston villa': 84,
  'as roma': 83,
  'roma': 83,
  'atalanta': 84,
  'sporting cp': 84,
  'benfica': 84,
  'fc porto': 84,
  'psv eindhoven': 84,
  'ajax': 82,
  'feyenoord': 82,
  'marseille': 83,
  'olympique de marseille': 83,
  'as monaco': 83,
  'rb leipzig': 84,
};

function slugifyId(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

function normName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\b(fc|cf|afc|sc|ac|as|us|rc|rcd|cd|ud|sd|sv|vfl|vfb|fsv|tsg|ogc|aj|stade|olympique|real|sporting|club|de|la|el|the)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function cleanWikiCell(raw: string): string {
  let s = raw
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '')
    .replace(/<ref[^>]*\/>/gi, '')
    .replace(/\{\{flagicon\|[^}]*\}\}/gi, '')
    .replace(/\{\{#invoke:flag\|[^}]*\}\}/gi, '')
    .replace(/\{\{sortname\|([^|}]+)\|([^|}]+)(?:\|[^}]*)?\}\}/gi, '$1 $2')
    .replace(/\{\{(?:nobreak|nowrap|Nowrap|small|big|nts|Nts)\|([^}|]*)(?:\|[^}]*)?\}\}/gi, '$1')
    .replace(/\{\{(?:nobreak|nowrap|Nowrap|nts|Nts)\|([^}|]*)(?:\|[^}]*)?\}\}/gi, '$1')
    .replace(/\{\{ill\|([^|}]+)\|[^}]*\}\}/gi, '$1')
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]+)\]\]/g, '$1')
    .replace(/\{\{[^}]*\}\}/g, '')
    .replace(/(?:data-sort-value|colspan|rowspan|align|style|class|nowrap)\s*=\s*"[^"]*"\s*\|?/gi, '')
    .replace(/\bnowrap\s*\|?/gi, '')
    .replace(/'''?/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return s;
}

interface WikiClubMeta {
  rawTeam: string;
  manager?: string;
  managerVerified: boolean;
  stadium?: string;
  capacity?: number;
}

function parseWikiSectionTables(wikitext: string, sectionRegex: RegExp): string[][][] {
  const secMatch = wikitext.match(sectionRegex);
  if (!secMatch) return [];
  const block = secMatch[0];
  const tables: string[][][] = [];
  const matches = block.matchAll(/\{\|[\s\S]*?\n\|\}/g);
  for (const m of matches) {
    const tableStr = m[0];
    const rowBlocks = tableStr.split(/\n\|-/).map((r) => r.trim()).filter(Boolean);
    const parsedRows: string[][] = [];
    for (const rb of rowBlocks) {
      const lines = rb.split('\n');
      const cells: string[] = [];
      let curCell = '';
      let inCell = false;
      for (const l of lines) {
        const t = l.trim();
        if (t.startsWith('{|') || t.startsWith('|}') || t.startsWith('|+')) continue;
        if (t.startsWith('!')) {
          if (inCell) cells.push(cleanWikiCell(curCell));
          inCell = false;
          const hParts = t.slice(1).split('!!');
          for (const hp of hParts) cells.push('!' + cleanWikiCell(hp));
          continue;
        }
        if (t.startsWith('|')) {
          if (inCell) cells.push(cleanWikiCell(curCell));
          const cParts = t.slice(1).split('||');
          if (cParts.length > 1) {
            for (const cp of cParts) cells.push(cleanWikiCell(cp));
            inCell = false;
            curCell = '';
          } else {
            curCell = cParts[0];
            inCell = true;
          }
        } else if (inCell) {
          curCell += ' ' + t;
        }
      }
      if (inCell) cells.push(cleanWikiCell(curCell));
      if (cells.length >= 2) parsedRows.push(cells);
    }
    if (parsedRows.length >= 3) tables.push(parsedRows);
  }
  return tables;
}

async function fetchWikipediaLeagueMetadata(): Promise<Map<string, WikiClubMeta[]>> {
  const out = new Map<string, WikiClubMeta[]>();
  const titles = SYNC_LEAGUES.map((l) => l.wikiTitle).join('|');
  try {
    const url =
      'https://en.wikipedia.org/w/api.php?action=query&prop=revisions&rvprop=content&rvslots=main&format=json&titles=' +
      encodeURIComponent(titles);
    const resp = await fetch(url, {
      headers: { 'User-Agent': 'ApexFootballManager27/1.0 (https://naijalife.local; dev@naijalife.local)' },
    });
    if (!resp.ok) return out;
    const json = (await resp.json()) as {
      query?: { pages?: Record<string, { title?: string; revisions?: Array<{ slots?: { main?: { '*'?: string } } }> }> };
    };
    const pages = Object.values(json?.query?.pages || {});

    for (const leagueMeta of SYNC_LEAGUES) {
      const normalizedTitle = leagueMeta.wikiTitle.replace(/_/g, ' ');
      const page = pages.find((p) => p.title === normalizedTitle);
      const txt = page?.revisions?.[0]?.slots?.main?.['*'] || '';
      if (!txt) continue;

      const clubsMap = new Map<string, WikiClubMeta>();

      // 1. Parse Personnel table
      const pTables = parseWikiSectionTables(
        txt,
        /==\s*Personnel[^=]*==[\s\S]*?(?=\n==\s*[A-Z]|$)/i
      );
      if (pTables.length > 0) {
        const tbl = pTables[0];
        const headerRow = tbl.find((r) => r.some((c) => c.startsWith('!')));
        const headers = (headerRow || []).map((c) => c.replace(/^!/, '').toLowerCase());
        const teamIdx = Math.max(0, headers.findIndex((h) => /team|club/.test(h)));
        const mgrIdx = headers.findIndex((h) => /manager|head coach|coach/.test(h));
        if (mgrIdx >= 0) {
          for (const row of tbl) {
            if (row.every((c) => c.startsWith('!'))) continue;
            const rawTeam = (row[teamIdx] || '').replace(/^!/, '').trim();
            let rawMgr = (row[mgrIdx] || '').replace(/^!/, '').trim();
            if (!rawTeam) continue;
            rawMgr = rawMgr.replace(/\s*\([^)]*interim[^)]*\)/i, ' (Interim)').replace(/\[[^\]]*\]/g, '').trim();
            const isVacant = !rawMgr || /^vacant$/i.test(rawMgr) || rawMgr.length < 3;
            clubsMap.set(normName(rawTeam) || rawTeam.toLowerCase(), {
              rawTeam,
              manager: isVacant ? 'Vacant / Caretaker' : rawMgr,
              managerVerified: !isVacant,
            });
          }
        }
      }

      // 2. Parse Stadiums table
      const sTables = parseWikiSectionTables(
        txt,
        /==\s*Stadiums[^=]*==[\s\S]*?(?=\n==\s*[A-Z]|$)/i
      );
      if (sTables.length > 0) {
        const tbl = sTables[0];
        const headerRow = tbl.find((r) => r.some((c) => c.startsWith('!')));
        const headers = (headerRow || []).map((c) => c.replace(/^!/, '').toLowerCase());
        const teamIdx = Math.max(0, headers.findIndex((h) => /team|club/.test(h)));
        const stadIdx = headers.findIndex((h) => /stadium|venue|ground/.test(h));
        const capIdx = headers.findIndex((h) => /capacity/.test(h));
        for (const row of tbl) {
          if (row.every((c) => c.startsWith('!'))) continue;
          const rawTeam = (row[teamIdx] || '').replace(/^!/, '').trim();
          if (!rawTeam) continue;
          const stad = stadIdx >= 0 ? (row[stadIdx] || '').trim() : '';
          const capRaw = capIdx >= 0 ? (row[capIdx] || '').replace(/[^\d]/g, '') : '';
          const capNum = capRaw ? Number(capRaw) : 0;
          const key = normName(rawTeam) || rawTeam.toLowerCase();
          const existing = clubsMap.get(key) || { rawTeam, managerVerified: false };
          if (stad) existing.stadium = stad;
          if (capNum >= 1500 && capNum <= 150000) existing.capacity = capNum;
          clubsMap.set(key, existing);
        }
      }

      out.set(leagueMeta.id, Array.from(clubsMap.values()));
    }
  } catch (err) {
    console.warn('Wikipedia league metadata fetch warning:', err);
  }
  return out;
}

function matchWikiMetaForTeam(teamName: string, list: WikiClubMeta[]): WikiClubMeta | undefined {
  const nTeam = normName(teamName);
  const direct = list.find((w) => normName(w.rawTeam) === nTeam || w.rawTeam.toLowerCase() === teamName.toLowerCase());
  if (direct) return direct;
  // Alias fallback for known international naming variations
  const aliases: Record<string, string[]> = {
    internazionale: ['inter milan', 'inter'],
    inter: ['internazionale', 'inter milan'],
    'paris saint germain': ['psg', 'paris sg'],
    psg: ['paris saint germain', 'paris saint-germain'],
    bayern: ['bayern munich', 'bayern munchen'],
    'milan': ['ac milan'],
    'roma': ['as roma'],
    'lazio': ['ss lazio'],
    'tottenham': ['tottenham hotspur'],
    'wolverhampton': ['wolves', 'wolverhampton wanderers'],
    'brighton': ['brighton hove albion'],
    'nottingham': ['nottm forest', 'nottingham forest'],
    'west brom': ['west bromwich albion'],
    'qpr': ['queens park rangers'],
    'sheff utd': ['sheffield united'],
    'sheff wed': ['sheffield wednesday'],
    'st etienne': ['saint etienne', 'as saint etienne'],
    'celta': ['celta vigo'],
    'athletic': ['athletic bilbao', 'athletic club'],
    'betis': ['real betis'],
    'sociedad': ['real sociedad'],
    'psv': ['psv eindhoven'],
    'az': ['az alkmaar'],
    'go ahead': ['go ahead eagles'],
    'paderborn': ['sc paderborn', 'sc paderborn 07'],
    'schalke': ['fc schalke 04', 'schalke 04'],
    'koln': ['1 fc koln', 'fc koln', 'cologne'],
    'union berlin': ['1 fc union berlin'],
    'mainz': ['1 fsv mainz 05', 'mainz 05'],
    'hoffenheim': ['tsg hoffenheim'],
    'frankfurt': ['eintracht frankfurt'],
    'monchengladbach': ['borussia monchengladbach'],
    'dortmund': ['borussia dortmund'],
    'stuttgart': ['vfb stuttgart'],
    'bremen': ['werder bremen'],
    'leverkusen': ['bayer leverkusen', 'bayer 04 leverkusen'],
    'freiburg': ['sc freiburg'],
    'augsburg': ['fc augsburg'],
    'elversberg': ['sv elversberg'],
    'heidenheim': ['1 fc heidenheim'],
  };

  for (const w of list) {
    const nw = normName(w.rawTeam);
    if (!nw || !nTeam) continue;
    if (nw.includes(nTeam) || nTeam.includes(nw)) return w;
    for (const [k, alts] of Object.entries(aliases)) {
      if ((nTeam.includes(k) || alts.some((a) => nTeam.includes(a))) && (nw.includes(k) || alts.some((a) => nw.includes(a)))) {
        return w;
      }
    }
  }
  return undefined;
}

function mapFormation(rawFormation?: string): FMFormation {
  if (!rawFormation) return '4-2-3-1';
  const f = rawFormation.trim();
  const valid: FMFormation[] = ['4-3-3', '4-2-3-1', '4-4-2', '3-5-2', '3-4-3', '4-1-4-1', '5-3-2'];
  if (valid.includes(f as FMFormation)) return f as FMFormation;
  if (f.startsWith('4-4-1') || f.startsWith('4-4-2')) return '4-4-2';
  if (f.startsWith('4-3')) return '4-3-3';
  if (f.startsWith('4-2-3') || f.startsWith('4-2-2')) return '4-2-3-1';
  if (f.startsWith('4-1-4') || f.startsWith('4-5')) return '4-1-4-1';
  if (f.startsWith('3-4-2') || f.startsWith('3-4-3')) return '3-4-3';
  if (f.startsWith('3-5') || f.startsWith('3-1-4')) return '3-5-2';
  if (f.startsWith('5-')) return '5-3-2';
  return '4-2-3-1';
}

function mapLineupPosToFM(abbr?: string, displayName?: string, broad?: string): FMPosition | undefined {
  const a = (abbr || '').toUpperCase().trim();
  const d = (displayName || '').toLowerCase();
  if (a === 'SUB' || d === 'substitute') return undefined;
  if (a === 'G' || a === 'GK' || d.includes('goalkeeper')) return 'GK';
  if (a === 'LB' || d === 'left back') return 'LB';
  if (a === 'RB' || d === 'right back') return 'RB';
  if (a === 'LWB' || a === 'WB-L' || d.includes('left wingback')) return 'LWB';
  if (a === 'RWB' || a === 'WB-R' || d.includes('right wingback')) return 'RWB';
  if (a.startsWith('CD') || a === 'CB' || (d.includes('center') && d.includes('defender'))) return 'CB';
  if (a === 'DM' || a === 'CDM' || d.includes('defensive mid')) return 'CDM';
  if (a === 'AM-L' || a === 'LW' || d.includes('left winger') || d.includes('attacking midfielder left')) return 'LW';
  if (a === 'AM-R' || a === 'RW' || d.includes('right winger') || d.includes('attacking midfielder right')) return 'RW';
  if (a === 'AM' || a === 'CAM' || d === 'attacking midfielder') return 'CAM';
  if (a === 'LM' || d === 'left midfielder') return 'LM';
  if (a === 'RM' || d === 'right midfielder') return 'RM';
  if (a === 'CM' || d === 'central midfielder') return 'CM';
  if (a === 'CF') return 'CF';
  if (a === 'F' || a === 'ST' || d === 'forward' || d === 'striker') return 'ST';

  // Broad fallback strictly truthful to ESPN role without inventing random niches
  const b = (broad || '').toUpperCase().trim();
  if (!b) return undefined;
  if (b === 'G' || b === 'GK' || b.startsWith('GOAL')) return 'GK';
  if (b === 'D' || b === 'DEF' || b.startsWith('DEF')) return 'CB';
  if (b === 'M' || b === 'MID' || b.startsWith('MID')) return 'CM';
  if (b === 'F' || b === 'FWD' || b.startsWith('FOR')) return 'ST';
  return undefined;
}

function parseStatVal(athlete: any, statName: string): number {
  const cats = athlete?.statistics?.splits?.categories || [];
  for (const cat of cats) {
    for (const st of cat.stats || []) {
      if (st.name === statName) return Number(st.value || 0);
    }
  }
  return 0;
}

function ensureUniqueColors(primary?: string, secondary?: string): { primaryColor: string; secondaryColor: string } {
  const pHex = primary && /^[0-9a-fA-F]{6}$/.test(primary) ? `#${primary.toUpperCase()}` : '#0F172A';
  let sHex = secondary && /^[0-9a-fA-F]{6}$/.test(secondary) ? `#${secondary.toUpperCase()}` : '#FFFFFF';
  if (sHex === pHex) sHex = '#FFFFFF';
  return { primaryColor: pHex, secondaryColor: sHex };
}

function estimateCalibratedRatings(
  clubRep: number,
  tier: 1 | 2,
  age: number,
  pos: FMPosition,
  stats: { apps: number; subIns: number; goals: number; assists: number; saves: number }
): { overall: number; potential: number } {
  const baseClub = Math.max(58, Math.min(86, Math.round(clubRep - (tier === 1 ? 8 : 6))));
  const starts = Math.max(0, stats.apps - stats.subIns);
  let perfBonus = 0;
  if (starts >= 10) perfBonus += 5;
  else if (starts >= 5) perfBonus += 3;
  else if (stats.apps >= 3) perfBonus += 1;
  else if (stats.apps === 0 && age <= 21) perfBonus -= 7;
  else if (stats.apps === 0) perfBonus -= 4;

  const contrib = stats.goals * 0.65 + stats.assists * 0.45 + (pos === 'GK' ? Math.min(3, stats.saves / 18) : 0);
  perfBonus += Math.min(5, Math.round(contrib));

  const overall = Math.max(55, Math.min(92, Math.round(baseClub + perfBonus)));
  let potBoost = 0;
  if (age <= 19) potBoost = 11;
  else if (age <= 21) potBoost = 8;
  else if (age <= 23) potBoost = 5;
  else if (age <= 25) potBoost = 2;
  const potential = Math.max(overall, Math.min(95, overall + potBoost));
  return { overall, potential };
}

async function fetchFootballDataOrgSupplement(
  apiKey: string
): Promise<{
  providerUsed: boolean;
  managersByTeamName: Map<string, string>;
  contractsByPlayerName: Map<string, { contractUntil?: string; dob?: string; position?: string; nationality?: string }>;
}> {
  const managersByTeamName = new Map<string, string>();
  const contractsByPlayerName = new Map<string, { contractUntil?: string; dob?: string; position?: string; nationality?: string }>();
  if (!apiKey) return { providerUsed: false, managersByTeamName, contractsByPlayerName };

  let anyOk = false;
  for (const league of SYNC_LEAGUES) {
    if (!league.fdCode) continue;
    try {
      const resp = await fetch(`https://api.football-data.org/v4/competitions/${league.fdCode}/teams`, {
        headers: { 'X-Auth-Token': apiKey },
      });
      if (!resp.ok) continue;
      anyOk = true;
      const json = (await resp.json()) as {
        teams?: Array<{
          name?: string;
          shortName?: string;
          coach?: { name?: string };
          squad?: Array<{
            name?: string;
            position?: string;
            dateOfBirth?: string;
            nationality?: string;
            contract?: { until?: string };
          }>;
        }>;
      };
      for (const t of json.teams || []) {
        if (t.name && t.coach?.name) {
          managersByTeamName.set(normName(t.name), t.coach.name);
        }
        for (const p of t.squad || []) {
          if (p.name) {
            contractsByPlayerName.set(p.name.toLowerCase().trim(), {
              contractUntil: p.contract?.until,
              dob: p.dateOfBirth,
              position: p.position,
              nationality: p.nationality,
            });
          }
        }
      }
    } catch {
      // ignore per-league quota errors gracefully
    }
  }
  return { providerUsed: anyOk, managersByTeamName, contractsByPlayerName };
}

export async function syncVerified2026_27Database(options?: {
  footballDataApiKey?: string;
  includeMatchLineups?: boolean;
  onProgress?: (msg: string) => void;
}): Promise<FMVerifiedFootballDataset> {
  const log = options?.onProgress || (() => {});
  const includeMatchLineups = options?.includeMatchLineups !== false;
  const nowIso = new Date().toISOString();

  log('Fetching Wikipedia 2026/27 managers & stadiums...');
  const wikiByLeague = await fetchWikipediaLeagueMetadata();

  const fdApiKey = (options?.footballDataApiKey || process.env.FOOTBALL_DATA_API_KEY || '').trim();
  const fdSupplement = await fetchFootballDataOrgSupplement(fdApiKey);

  const clubs: FMVerifiedClubRecord[] = [];
  const usedClubIds = new Set<string>();
  const rawPlayersByAthleteId = new Map<
    string,
    Array<{
      clubId: string;
      clubName: string;
      tier: 1 | 2;
      isBTeam: boolean;
      athlete: any;
      apps: number;
    }>
  >();

  // Maps clubId -> { formation, posByAthleteId }
  const matchPosByClub = new Map<string, { formation: FMFormation; positions: Map<string, FMPosition> }>();

  for (const lMeta of SYNC_LEAGUES) {
    log(`Syncing ${lMeta.wikiTitle.replace(/_/g, ' ')} (${lMeta.espnSlug})...`);
    const [teamsResp, standingsResp] = await Promise.all([
      fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${lMeta.espnSlug}/teams?limit=50`),
      fetch(`https://site.api.espn.com/apis/v2/sports/soccer/${lMeta.espnSlug}/standings`).catch(() => null),
    ]);
    if (!teamsResp.ok) {
      throw new Error(`Failed loading ${lMeta.espnSlug} teams: HTTP ${teamsResp.status}`);
    }
    const teamsJson = (await teamsResp.json()) as any;
    const espnTeams: any[] = (teamsJson?.sports?.[0]?.leagues?.[0]?.teams || []).map((t: any) => t.team).filter(Boolean);

    // Standings rank map
    const rankByTeamId = new Map<string, number>();
    if (standingsResp && standingsResp.ok) {
      const stJson = (await standingsResp.json()) as any;
      const entries = stJson?.children?.[0]?.standings?.entries || [];
      entries.forEach((e: any, idx: number) => {
        if (e?.team?.id) rankByTeamId.set(String(e.team.id), idx + 1);
      });
    }

    const wikiList = wikiByLeague.get(lMeta.id) || [];
    const espnTeamIdToClubId = new Map<string, string>();
    const recentEventIds = new Set<string>();

    // Build clubs
    for (let idx = 0; idx < espnTeams.length; idx++) {
      const et = espnTeams[idx];
      let cid = slugifyId(et.displayName || et.name || `club_${et.id}`);
      if (usedClubIds.has(cid)) cid = `${cid}_${et.id}`;
      usedClubIds.add(cid);
      espnTeamIdToClubId.set(String(et.id), cid);

      const rank = rankByTeamId.get(String(et.id)) || Math.round(espnTeams.length / 2);
      const totalInLeague = Math.max(18, espnTeams.length);
      const standingFactor = Math.round(((totalInLeague - rank) / totalInLeague) * 14);
      const prestigeKey = (et.displayName || '').toLowerCase();
      const baseRep =
        HISTORICAL_CHAMPIONS_REP[prestigeKey] ||
        (lMeta.tier === 1 ? 71 + lMeta.prestigeBoost + Math.round(standingFactor * 0.75) : 63 + lMeta.prestigeBoost + Math.round(standingFactor * 0.55));
      const reputation = Math.max(60, Math.min(94, baseRep));

      const wikiMeta = matchWikiMetaForTeam(et.displayName || et.shortDisplayName || '', wikiList);
      const fdMgr = fdSupplement.managersByTeamName.get(normName(et.displayName || ''));
      const managerName = fdMgr || wikiMeta?.manager || 'Vacant / Caretaker';
      const managerVerified = Boolean(fdMgr || wikiMeta?.managerVerified);

      const colors = ensureUniqueColors(et.color, et.alternateColor);
      const objective =
        lMeta.tier === 1
          ? rank <= 2
            ? 'Win the league title'
            : rank <= 5
            ? 'Qualify for UEFA Champions League'
            : rank <= 8
            ? 'Qualify for European competition'
            : rank <= 13
            ? 'Secure comfortable mid-table finish'
            : 'Avoid relegation'
          : rank <= 3
          ? 'Win automatic promotion'
          : rank <= 7
          ? 'Reach promotion play-offs'
          : 'Secure division survival';

      const transferBudgetEur =
        lMeta.tier === 1
          ? Math.round((reputation - 60) * 3_600_000 + 8_000_000)
          : Math.round((reputation - 55) * 750_000 + 2_500_000);
      const wageBudgetWeeklyEur =
        lMeta.tier === 1
          ? Math.round((reputation - 60) * 115_000 + 600_000)
          : Math.round((reputation - 55) * 32_000 + 220_000);

      const playingStyle: FMPlayingStyle =
        reputation >= 85 ? 'Possession' : reputation >= 78 ? 'High Press' : reputation >= 72 ? 'Balanced' : 'Counter-Attack';
      const mentality: FMMentality = reputation >= 85 ? 'Attacking' : 'Balanced';

      clubs.push({
        id: cid,
        externalId: String(et.id),
        name: et.displayName || et.name,
        shortName: (et.abbreviation || et.shortDisplayName || cid).slice(0, 4).toUpperCase(),
        leagueId: lMeta.id,
        country: lMeta.country,
        tier: lMeta.tier,
        primaryColor: colors.primaryColor,
        secondaryColor: colors.secondaryColor,
        stadiumName: wikiMeta?.stadium || `${et.shortDisplayName || et.displayName} Stadium`,
        stadiumCapacity: wikiMeta?.capacity || (lMeta.tier === 1 ? 32000 : 18500),
        reputation,
        startingManager: managerName,
        managerIsVerified: managerVerified,
        objective,
        transferBudgetEur,
        wageBudgetWeeklyEur,
        formation: '4-2-3-1',
        playingStyle,
        mentality,
        badgeUrl: et.logos?.[0]?.href,
      });
    }

    // Fetch rosters + latest schedules in batches
    for (let i = 0; i < espnTeams.length; i += 6) {
      const batch = espnTeams.slice(i, i + 6);
      await Promise.all(
        batch.map(async (et) => {
          const cid = espnTeamIdToClubId.get(String(et.id))!;
          const isBTeam = /\b(II|B|Fortuna)\b/i.test(et.displayName || '');
          const [rResp, scResp] = await Promise.all([
            fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${lMeta.espnSlug}/teams/${et.id}/roster`).catch(() => null),
            includeMatchLineups
              ? fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${lMeta.espnSlug}/teams/${et.id}/schedule`).catch(() => null)
              : Promise.resolve(null),
          ]);

          if (rResp && rResp.ok) {
            const rJson = (await rResp.json()) as any;
            for (const ath of rJson.athletes || []) {
              const aid = String(ath.id);
              const apps = parseStatVal(ath, 'appearances');
              const existing = rawPlayersByAthleteId.get(aid) || [];
              existing.push({
                clubId: cid,
                clubName: et.displayName || et.name,
                tier: lMeta.tier,
                isBTeam,
                athlete: ath,
                apps,
              });
              rawPlayersByAthleteId.set(aid, existing);
            }
          }

          if (scResp && scResp.ok) {
            const scJson = (await scResp.json()) as any;
            const completed = (scJson.events || []).filter((ev: any) => ev.competitions?.[0]?.status?.type?.completed);
            completed.slice(-2).forEach((ev: any) => {
              if (ev.id) recentEventIds.add(String(ev.id));
            });
          }
        })
      );
    }

    // Fetch deduplicated recent match summaries to learn exact real formations & sub-positions
    if (includeMatchLineups && recentEventIds.size > 0) {
      const eventList = Array.from(recentEventIds);
      for (let i = 0; i < eventList.length; i += 10) {
        const batch = eventList.slice(i, i + 10);
        await Promise.all(
          batch.map(async (evId) => {
            try {
              const sumResp = await fetch(
                `https://site.api.espn.com/apis/site/v2/sports/soccer/${lMeta.espnSlug}/summary?event=${evId}`
              );
              if (!sumResp.ok) return;
              const sumJson = (await sumResp.json()) as any;
              for (const r of sumJson.rosters || []) {
                const espnTid = String(r.team?.id || '');
                const cid = espnTeamIdToClubId.get(espnTid);
                if (!cid) continue;
                const entry = matchPosByClub.get(cid) || {
                  formation: mapFormation(r.formation),
                  positions: new Map<string, FMPosition>(),
                };
                if (r.formation) entry.formation = mapFormation(r.formation);
                for (const item of r.roster || []) {
                  const aid = String(item.athlete?.id || '');
                  if (!aid) continue;
                  const mappedPos = mapLineupPosToFM(item.position?.abbreviation, item.position?.displayName);
                  if (mappedPos && (!entry.positions.has(aid) || item.starter)) {
                    entry.positions.set(aid, mappedPos);
                  }
                }
                matchPosByClub.set(cid, entry);
              }
            } catch {
              // ignore flaky single event summary
            }
          })
        );
      }
    }
  }

  // Apply discovered formations onto club seeds & ensure unique manager constraint
  const usedManagers = new Set<string>();
  const clubById = new Map(clubs.map((c) => [c.id, c]));
  for (const club of clubs) {
    const mp = matchPosByClub.get(club.id);
    if (mp) club.formation = mp.formation;

    if (club.managerIsVerified) {
      const mKey = club.startingManager.toLowerCase().trim();
      if (usedManagers.has(mKey)) {
        club.startingManager = 'Vacant / Caretaker';
        club.managerIsVerified = false;
      } else {
        usedManagers.add(mKey);
      }
    }
  }

  // Resolve duplicates cleanly (B-teams vs 1st team, and genuine loans) -> build unique players list
  const players: FMVerifiedPlayerRecord[] = [];
  const dedupedRegistrationCheck = new Set<string>();

  for (const [aid, entries] of rawPlayersByAthleteId.entries()) {
    let chosen = entries[0];
    let isLoaned = false;
    let parentClubId: string | undefined;
    let parentClubName: string | undefined;

    if (entries.length > 1) {
      // Check if one entry is a B-team of the other club in same country
      entries.sort((a, b) => {
        if (b.apps !== a.apps) return b.apps - a.apps;
        if (a.isBTeam !== b.isBTeam) return a.isBTeam ? -1 : 1; // prefer active B squad when 0 senior apps
        return a.tier - b.tier;
      });
      chosen = entries[0];
      const other = entries.find((e) => e.clubId !== chosen.clubId);
      if (other && !chosen.isBTeam && !other.isBTeam) {
        // Inter-club loan/transfer overlap: query transactions if available, otherwise mark parent club honestly
        try {
          const txResp = await fetch(`https://sports.core.api.espn.com/v2/sports/soccer/athletes/${aid}/transactions`);
          if (txResp.ok) {
            const txJson = (await txResp.json()) as { items?: Array<{ type?: string; from?: { $ref?: string }; to?: { $ref?: string } }> };
            const last = txJson.items?.[txJson.items.length - 1];
            if (last?.type && /loan/i.test(last.type)) {
              isLoaned = true;
              parentClubId = other.clubId;
              parentClubName = other.clubName;
            }
          }
        } catch {
          // fallback: keep active club where player had appearances without faking loan link
        }
      }
    }

    const ath = chosen.athlete;
    const club = clubById.get(chosen.clubId);
    if (!club) continue;

    // Skip inactive/retired status entries explicitly
    const statusType = String(ath.status?.type || '').toLowerCase();
    if (statusType === 'retired') continue;

    const fullName = String(ath.fullName || ath.displayName || '').trim();
    if (!fullName) continue;

    const dob = typeof ath.dateOfBirth === 'string' ? ath.dateOfBirth.slice(0, 10) : undefined;
    const computedAgeFromDob = dob ? Math.floor((new Date('2026-12-18').getTime() - new Date(dob).getTime()) / (365.25 * 86400000)) : 24;
    const rawAge = typeof ath.age === 'number' && ath.age >= 15 && ath.age <= 47 ? ath.age : computedAgeFromDob;
    const age = Math.max(16, Math.min(46, rawAge));

    // Prevent cross-ID duplicate registrations if two athlete IDs represent same person
    if (dob) {
      const sig = `${fullName.toLowerCase()}|${dob}`;
      if (dedupedRegistrationCheck.has(sig)) continue;
      dedupedRegistrationCheck.add(sig);
    }

    const nationality = String(ath.citizenship || ath.flag?.alt || club.country || 'International').trim();
    const shirtNumRaw = Number(ath.jersey);
    const shirtNumber = Number.isFinite(shirtNumRaw) && shirtNumRaw > 0 && shirtNumRaw <= 99 ? shirtNumRaw : undefined;

    const lineupPos = matchPosByClub.get(club.id)?.positions.get(aid);
    const position: FMPosition =
      lineupPos ||
      mapLineupPosToFM(ath.position?.abbreviation, ath.position?.displayName, ath.position?.abbreviation) ||
      'CM';

    const apps = parseStatVal(ath, 'appearances');
    const subIns = parseStatVal(ath, 'subIns');
    const goals = parseStatVal(ath, 'totalGoals');
    const assists = parseStatVal(ath, 'goalAssists');
    const shotsOnTarget = parseStatVal(ath, 'shotsOnTarget');
    const saves = parseStatVal(ath, 'saves');
    const yellowCards = parseStatVal(ath, 'yellowCards');
    const redCards = parseStatVal(ath, 'redCards');

    const { overall, potential } = estimateCalibratedRatings(club.reputation, club.tier, age, position, {
      apps,
      subIns,
      goals,
      assists,
      saves,
    });

    const fdContract = fdSupplement.contractsByPlayerName.get(fullName.toLowerCase());
    let contractYears = Math.max(1, Math.min(5, (age % 3) + 2));
    if (fdContract?.contractUntil) {
      const yr = Number(fdContract.contractUntil.slice(0, 4));
      if (yr >= 2027 && yr <= 2034) contractYears = Math.max(1, yr - 2026);
    }

    players.push({
      id: `espn_${aid}`,
      clubId: club.id,
      name: fullName,
      age,
      dateOfBirth: dob,
      nationality,
      position,
      shirtNumber,
      preferredFoot: 'Right',
      overall,
      potential,
      contractYears,
      isLoaned,
      parentClubId,
      parentClubName,
      isRetired: false,
      isFictional: false,
      dataSource: fdSupplement.providerUsed ? 'football-data.org v4 + ESPN 2026/27 + Wikipedia' : 'ESPN 2026/27 Rosters + Wikipedia League Tables',
      ratingEstimated: true,
      realWorldStats: {
        season: '2026/27',
        apps,
        subIns,
        goals,
        assists,
        shotsOnTarget,
        saves,
        yellowCards,
        redCards,
      },
    });
  }

  // Flag incomplete clubs honestly
  const countByClub = new Map<string, number>();
  const gkByClub = new Map<string, number>();
  for (const p of players) {
    countByClub.set(p.clubId, (countByClub.get(p.clubId) || 0) + 1);
    if (p.position === 'GK') gkByClub.set(p.clubId, (gkByClub.get(p.clubId) || 0) + 1);
  }
  let incompleteCount = 0;
  for (const c of clubs) {
    if ((countByClub.get(c.id) || 0) < 15 || (gkByClub.get(c.id) || 0) < 1) {
      c.incompleteSquadFlag = true;
      incompleteCount++;
    } else {
      c.incompleteSquadFlag = false;
    }
  }

  const dataset: FMVerifiedFootballDataset = {
    meta: {
      seasonLabel: '2026/27',
      lastVerifiedIso: nowIso,
      sourceName: fdSupplement.providerUsed
        ? 'football-data.org v4 + Live 2026/27 Rosters'
        : 'Verified 2026/27 Live Sync (ESPN Official Rosters & Match Lineups + Wikipedia)',
      providerConfigured: fdSupplement.providerUsed,
      providerName: fdSupplement.providerUsed ? 'football-data.org v4 (API Key Active)' : 'ESPN Public 2026/27 + Wikipedia',
      validationStatus: 'verified',
      leaguesCount: FM_LEAGUES.length,
      clubsCount: clubs.length,
      playersCount: players.length,
      incompleteClubsCount: incompleteCount,
      checks: [],
    },
    leagues: FM_LEAGUES.map((l) => ({ ...l })),
    clubs,
    players,
  };

  const validation = validateVerifiedFootballDataset(dataset);
  dataset.meta.validationStatus = validation.passed ? 'verified' : 'failed';
  dataset.meta.checks = validation.checks;
  dataset.meta.incompleteClubsCount = validation.incompleteClubIds.length;

  return dataset;
}
