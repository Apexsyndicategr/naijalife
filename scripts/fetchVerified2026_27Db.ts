/**
 * Run with: npx tsx scripts/fetchVerified2026_27Db.ts
 * Generates src/data/verifiedFootballSnapshot2026_27.json from real 2026/27 squads & managers.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { syncVerified2026_27Database } from '../src/server/footballDataSync';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function main() {
  const dataset = await syncVerified2026_27Database({
    includeMatchLineups: true,
    onProgress: (m) => console.log('[Sync]', m),
  });

  console.log('\n=== VALIDATION REPORT ===');
  console.log('Season:', dataset.meta.seasonLabel);
  console.log('Verified At:', dataset.meta.lastVerifiedIso);
  console.log('Status:', dataset.meta.validationStatus);
  console.log('Totals:', {
    leagues: dataset.meta.leaguesCount,
    clubs: dataset.meta.clubsCount,
    players: dataset.meta.playersCount,
    incompleteClubs: dataset.meta.incompleteClubsCount,
  });
  for (const ch of dataset.meta.checks) {
    console.log(`  [${ch.passed ? 'PASS' : 'FAIL'}] ${ch.label}: ${ch.details}`);
  }

  if (dataset.meta.validationStatus !== 'verified') {
    throw new Error('Refusing to save unverified dataset!');
  }

  const outPath = path.resolve(__dirname, '../src/data/verifiedFootballSnapshot2026_27.json');
  fs.writeFileSync(outPath, JSON.stringify(dataset), 'utf-8');
  console.log(`\nSaved verified snapshot to ${outPath} (${(fs.statSync(outPath).size / 1024 / 1024).toFixed(2)} MB)`);

  // Sample verification printout for key clubs
  for (const cname of ['Liverpool', 'Arsenal', 'Real Madrid', 'FC Barcelona', 'Bayern Munich', 'Birmingham City']) {
    const club = dataset.clubs.find((c) => c.name === cname);
    if (!club) continue;
    const squad = dataset.players.filter((p) => p.clubId === club.id).slice(0, 8);
    console.log(`\nClub: ${club.name} (${club.leagueId}) | Mgr: ${club.startingManager} (verified:${club.managerIsVerified}) | Stadium: ${club.stadiumName} (${club.stadiumCapacity}) | Formation: ${club.formation}`);
    squad.forEach((p) => {
      console.log(`  #${p.shirtNumber ?? '-'} ${p.position} ${p.name} (ovr:${p.overall} est, age:${p.age}, nat:${p.nationality}, apps:${p.realWorldStats?.apps ?? 0}, G:${p.realWorldStats?.goals ?? 0})`);
    });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
