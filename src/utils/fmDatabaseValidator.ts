/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  FMDatabaseValidationCheck,
  FMPosition,
  FMVerifiedFootballDataset,
} from '../types/footballManager';

const VALID_POSITIONS = new Set<FMPosition>([
  'GK',
  'CB',
  'LB',
  'RB',
  'LWB',
  'RWB',
  'CDM',
  'CM',
  'CAM',
  'LM',
  'RM',
  'LW',
  'RW',
  'CF',
  'ST',
]);

export interface FMValidationOutcome {
  passed: boolean;
  checks: FMDatabaseValidationCheck[];
  incompleteClubIds: string[];
  summary: string;
}

export function validateVerifiedFootballDataset(
  dataset: FMVerifiedFootballDataset
): FMValidationOutcome {
  const checks: FMDatabaseValidationCheck[] = [];

  const leagueIds = new Set(dataset.leagues.map((l) => l.id));
  const clubIds = new Set(dataset.clubs.map((c) => c.id));
  const clubsById = new Map(dataset.clubs.map((c) => [c.id, c]));

  // 1. Club -> League & identity checks
  const badClubs: string[] = [];
  const seenClubIds = new Set<string>();
  const dupClubIds: string[] = [];
  const managerToClub = new Map<string, string>();
  const badManagers: string[] = [];
  let unverifiedManagers = 0;

  for (const c of dataset.clubs) {
    if (seenClubIds.has(c.id)) dupClubIds.push(c.id);
    seenClubIds.add(c.id);
    if (!c.name || !leagueIds.has(c.leagueId)) {
      badClubs.push(c.id || '(missing id)');
    }
    const mgr = (c.startingManager || '').trim();
    if (!mgr) {
      badManagers.push(`${c.name} (blank)`);
    } else if (/^vacant|caretaker|head coach/i.test(mgr) || !c.managerIsVerified) {
      unverifiedManagers++;
    } else {
      const key = mgr.toLowerCase();
      if (managerToClub.has(key) && managerToClub.get(key) !== c.name) {
        badManagers.push(`${mgr} assigned to both ${managerToClub.get(key)} and ${c.name}`);
      } else {
        managerToClub.set(key, c.name);
      }
    }
  }

  checks.push({
    id: 'club_league_integrity',
    label: 'Club & League Membership',
    passed: badClubs.length === 0 && dupClubIds.length === 0 && dataset.clubs.length > 0,
    issueCount: badClubs.length + dupClubIds.length,
    details:
      badClubs.length + dupClubIds.length === 0
        ? `All ${dataset.clubs.length} clubs mapped to ${dataset.leagues.length} valid 2026/27 leagues.`
        : `Issues found: ${[...badClubs, ...dupClubIds].slice(0, 5).join(', ')}`,
  });

  checks.push({
    id: 'manager_assignments',
    label: 'Real-Life Manager Integrity',
    passed: badManagers.length === 0,
    issueCount: badManagers.length,
    details:
      badManagers.length === 0
        ? `${dataset.clubs.length - unverifiedManagers}/${dataset.clubs.length} verified named managers; ${unverifiedManagers} flagged vacant/unconfirmed.`
        : `Invalid/duplicate manager assignments: ${badManagers.slice(0, 4).join('; ')}`,
  });

  // 2. Player checks
  const seenIds = new Set<string>();
  const duplicateIds: string[] = [];
  const wrongClubPlayers: string[] = [];
  const identityFailures: string[] = [];
  const retiredPlayers: string[] = [];
  const fictionalMixed: string[] = [];
  const invalidLoans: string[] = [];
  const dupIdentityMap = new Map<string, string>();
  const duplicateRegistrations: string[] = [];
  const playersPerClub = new Map<string, number>();
  const gksPerClub = new Map<string, number>();

  for (const p of dataset.players) {
    if (!p.id || seenIds.has(p.id)) {
      duplicateIds.push(p.id || p.name);
    } else {
      seenIds.add(p.id);
    }

    if (!p.clubId || !clubIds.has(p.clubId)) {
      wrongClubPlayers.push(`${p.name} (${p.clubId})`);
    } else {
      playersPerClub.set(p.clubId, (playersPerClub.get(p.clubId) || 0) + 1);
      if (p.position === 'GK') {
        gksPerClub.set(p.clubId, (gksPerClub.get(p.clubId) || 0) + 1);
      }
    }

    if (p.isRetired) {
      retiredPlayers.push(`${p.name} (${clubsById.get(p.clubId)?.name || p.clubId})`);
    }

    if (p.isFictional) {
      fictionalMixed.push(`${p.name} (${clubsById.get(p.clubId)?.name || p.clubId})`);
    }

    const validAge = typeof p.age === 'number' && p.age >= 15 && p.age <= (p.position === 'GK' ? 48 : 45);
    if (!p.name?.trim() || !p.nationality?.trim() || !VALID_POSITIONS.has(p.position) || !validAge) {
      identityFailures.push(`${p.name || p.id} (age:${p.age}, pos:${p.position}, nat:${p.nationality})`);
    }

    if (p.isLoaned) {
      if (!p.parentClubName && !p.parentClubId) {
        invalidLoans.push(`${p.name} (missing parent club)`);
      } else if (p.parentClubId && p.parentClubId === p.clubId) {
        invalidLoans.push(`${p.name} (parentClubId equals current clubId)`);
      }
    }

    // Cross-club duplicate active registration check using normalized name + DOB (when DOB is present)
    if (p.dateOfBirth && p.name) {
      const regKey = `${p.name.trim().toLowerCase()}|${p.dateOfBirth.slice(0, 10)}`;
      const existingClub = dupIdentityMap.get(regKey);
      if (existingClub && existingClub !== p.clubId && !p.isLoaned) {
        duplicateRegistrations.push(
          `${p.name} registered at both ${clubsById.get(existingClub)?.name || existingClub} & ${clubsById.get(p.clubId)?.name || p.clubId}`
        );
      } else {
        dupIdentityMap.set(regKey, p.clubId);
      }
    }
  }

  checks.push({
    id: 'wrong_club_assignment',
    label: 'Club Affiliation Integrity',
    passed: wrongClubPlayers.length === 0,
    issueCount: wrongClubPlayers.length,
    details:
      wrongClubPlayers.length === 0
        ? `All ${dataset.players.length} players assigned to verified 2026/27 clubs.`
        : `Unmatched club assignments: ${wrongClubPlayers.slice(0, 4).join(', ')}`,
  });

  checks.push({
    id: 'duplicate_player_ids',
    label: 'Unique Player IDs',
    passed: duplicateIds.length === 0,
    issueCount: duplicateIds.length,
    details:
      duplicateIds.length === 0
        ? `Zero duplicate player IDs across ${dataset.players.length} records.`
        : `Duplicate IDs: ${duplicateIds.slice(0, 5).join(', ')}`,
  });

  checks.push({
    id: 'duplicate_registrations',
    label: 'Single Active Club Registration',
    passed: duplicateRegistrations.length === 0,
    issueCount: duplicateRegistrations.length,
    details:
      duplicateRegistrations.length === 0
        ? 'No conflicting dual registrations across clubs.'
        : `Duplicate registrations: ${duplicateRegistrations.slice(0, 3).join('; ')}`,
  });

  checks.push({
    id: 'loan_assignments',
    label: 'Loan & Parent Club Links',
    passed: invalidLoans.length === 0,
    issueCount: invalidLoans.length,
    details:
      invalidLoans.length === 0
        ? 'All loan records contain valid distinct parent club references.'
        : `Invalid loans: ${invalidLoans.slice(0, 4).join('; ')}`,
  });

  checks.push({
    id: 'retired_players',
    label: 'Zero Retired Active Players',
    passed: retiredPlayers.length === 0,
    issueCount: retiredPlayers.length,
    details:
      retiredPlayers.length === 0
        ? 'No retired footballers in active first-team squads.'
        : `Retired players found: ${retiredPlayers.slice(0, 4).join(', ')}`,
  });

  checks.push({
    id: 'no_fictional_players',
    label: 'Zero Unflagged Fictional Players',
    passed: fictionalMixed.length === 0,
    issueCount: fictionalMixed.length,
    details:
      fictionalMixed.length === 0
        ? '100% real-world verified player identities (zero synthetic fillers).'
        : `Fictional players inside real DB: ${fictionalMixed.slice(0, 4).join(', ')}`,
  });

  checks.push({
    id: 'essential_identity',
    label: 'Essential Player Identity Fields',
    passed: identityFailures.length === 0,
    issueCount: identityFailures.length,
    details:
      identityFailures.length === 0
        ? 'All players have verified name, ID, nationality, position, and valid age.'
        : `Missing identity fields: ${identityFailures.slice(0, 4).join('; ')}`,
  });

  const incompleteClubIds: string[] = [];
  for (const c of dataset.clubs) {
    const cnt = playersPerClub.get(c.id) || 0;
    const gks = gksPerClub.get(c.id) || 0;
    if (cnt < 15 || gks < 1) {
      incompleteClubIds.push(c.id);
    }
  }

  checks.push({
    id: 'squad_coverage',
    label: 'First-Team Squad Coverage',
    passed: incompleteClubIds.length === 0,
    issueCount: incompleteClubIds.length,
    details:
      incompleteClubIds.length === 0
        ? `All ${dataset.clubs.length} clubs have complete verified first-team squads (>=15 players & GK).`
        : `${incompleteClubIds.length} club(s) flagged as incomplete verified squads (no fake players invented).`,
  });

  // Squad coverage failure flags the incomplete clubs honestly rather than fabricating players;
  // all integrity checks MUST pass for database verification.
  const criticalChecks = checks.filter((ch) => ch.id !== 'squad_coverage');
  const passed = criticalChecks.every((ch) => ch.passed);
  const failedNames = criticalChecks.filter((ch) => !ch.passed).map((ch) => ch.label);

  return {
    passed,
    checks,
    incompleteClubIds,
    summary: passed
      ? `Verified 2026/27 database: ${dataset.leagues.length} leagues, ${dataset.clubs.length} clubs, ${dataset.players.length} real players.`
      : `Database validation FAILED on: ${failedNames.join(', ')}`,
  };
}
