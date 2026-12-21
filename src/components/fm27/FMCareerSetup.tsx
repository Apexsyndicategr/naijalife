/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, Database, Shield, Trophy, Users, Wallet } from 'lucide-react';
import { FMSaveState, FMVerifiedDatabaseMeta } from '../../types/footballManager';
import {
  getActiveVerifiedDataset,
  instantiateClubsAndPlayersFromVerifiedDataset,
} from '../../utils/fmDatabaseService';
import { createNewCareerState, formatMoneyShort } from '../../utils/fmWorldEngine';
import { FMDatabaseSettings } from './FMDatabaseSettings';

interface FMCareerSetupProps {
  accountUid: string;
  accountUsername: string;
  onCareerStarted: (save: FMSaveState) => void;
  onBackToLibrary: () => void;
}

export const FMCareerSetup: React.FC<FMCareerSetupProps> = ({
  accountUid,
  accountUsername,
  onCareerStarted,
  onBackToLibrary,
}) => {
  const [dbRevision, setDbRevision] = useState(0);
  const [showDbSettings, setShowDbSettings] = useState(false);

  const previewData = useMemo(() => {
    const dataset = getActiveVerifiedDataset();
    const { clubs, players } = instantiateClubsAndPlayersFromVerifiedDataset(dataset);
    return { dataset, leagues: dataset.leagues, clubs, players };
  }, [dbRevision]);

  const countries = useMemo(
    () => Array.from(new Set(previewData.leagues.map((l) => l.country))),
    [previewData.leagues]
  );

  const [selectedCountry, setSelectedCountry] = useState<string>('England');
  const countryLeagues = useMemo(
    () => previewData.leagues.filter((l) => l.country === selectedCountry),
    [previewData.leagues, selectedCountry]
  );

  const [selectedLeagueId, setSelectedLeagueId] = useState<string>('eng_pl');
  const activeLeague = useMemo(
    () =>
      countryLeagues.find((l) => l.id === selectedLeagueId) ||
      countryLeagues[0] ||
      previewData.leagues[0],
    [countryLeagues, selectedLeagueId, previewData.leagues]
  );

  const leagueClubs = useMemo(
    () =>
      Object.values(previewData.clubs)
        .filter((c) => c.leagueId === activeLeague.id)
        .sort((a, b) => b.reputation - a.reputation),
    [previewData.clubs, activeLeague.id]
  );

  const [selectedClubId, setSelectedClubId] = useState<string>('arsenal');
  const activeClub = useMemo(
    () =>
      leagueClubs.find((c) => c.id === selectedClubId) ||
      leagueClubs[0] ||
      Object.values(previewData.clubs)[0],
    [leagueClubs, selectedClubId, previewData.clubs]
  );

  const clubSquad = useMemo(
    () =>
      Object.values(previewData.players)
        .filter((p) => p.clubId === activeClub.id)
        .sort((a, b) => b.overall - a.overall),
    [previewData.players, activeClub.id]
  );

  const [managerName, setManagerName] = useState<string>(accountUsername || 'Coach Alex');
  const [managerNationality, setManagerNationality] = useState<string>('Nigeria');
  const [managerAge, setManagerAge] = useState<number>(34);
  const [assumeExistingCoach, setAssumeExistingCoach] = useState<boolean>(false);
  const [allowFictionalPlayers, setAllowFictionalPlayers] = useState<boolean>(false);

  const handleSelectCountry = (country: string) => {
    setSelectedCountry(country);
    const firstLeague = previewData.leagues.find((l) => l.country === country);
    if (firstLeague) {
      setSelectedLeagueId(firstLeague.id);
      const firstClub = Object.values(previewData.clubs)
        .filter((c) => c.leagueId === firstLeague.id)
        .sort((a, b) => b.reputation - a.reputation)[0];
      if (firstClub) setSelectedClubId(firstClub.id);
    }
  };

  const handleSelectLeague = (leagueId: string) => {
    setSelectedLeagueId(leagueId);
    const firstClub = Object.values(previewData.clubs)
      .filter((c) => c.leagueId === leagueId)
      .sort((a, b) => b.reputation - a.reputation)[0];
    if (firstClub) setSelectedClubId(firstClub.id);
  };

  const handleLaunchCareer = () => {
    const newSave = createNewCareerState({
      accountUid,
      accountUsername,
      userClubId: activeClub.id,
      managerName,
      managerNationality,
      managerAge,
      assumeExistingCoach,
      allowFictionalPlayers,
    });
    onCareerStarted(newSave);
  };

  const avgOvr = useMemo(() => {
    if (!clubSquad.length) return 70;
    const top11 = clubSquad.slice(0, 11);
    return Math.round(top11.reduce((s, p) => s + p.overall, 0) / top11.length);
  }, [clubSquad]);

  return (
    <div className="min-h-full bg-slate-950 text-slate-100 flex flex-col">
      {/* Header */}
      <header className="border-b border-slate-800 bg-slate-900/90 px-6 py-4 flex items-center justify-between gap-6 shrink-0">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onBackToLibrary}
            className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Games</span>
          </button>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-white">
              Apex Football Manager 27
            </h1>
            <div className="text-xs text-slate-400">
              Verified 2026/27 Database · {previewData.leagues.length} Leagues · {previewData.dataset.meta.clubsCount} Clubs · {previewData.dataset.meta.playersCount.toLocaleString()} Real Players
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowDbSettings((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Database className="w-3.5 h-3.5 text-emerald-400" />
            <span>{showDbSettings ? 'Back to Clubs' : 'Football DB'}</span>
          </button>
          <button
            type="button"
            onClick={handleLaunchCareer}
            className="px-5 py-2.5 text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            Start 2026/27 Career
          </button>
        </div>
      </header>

      {/* Main Setup Grid or Database Settings */}
      <div className="flex-1 overflow-y-auto p-6">
        {showDbSettings ? (
          <div className="max-w-7xl mx-auto">
            <FMDatabaseSettings
              onDatabaseUpdated={(_meta: FMVerifiedDatabaseMeta) => setDbRevision((r) => r + 1)}
            />
          </div>
        ) : (
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left 7 cols: Country, League, Club Picker */}
          <div className="lg:col-span-7 space-y-5">
            {/* Country Filter */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="text-xs font-semibold text-slate-400">1. Select Country</div>
              <div className="flex flex-wrap gap-2">
                {countries.map((country) => (
                  <button
                    key={country}
                    type="button"
                    onClick={() => handleSelectCountry(country)}
                    className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      selectedCountry === country
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {country}
                  </button>
                ))}
              </div>

              <div className="pt-2 border-t border-slate-800">
                <div className="text-xs font-semibold text-slate-400 mb-2">2. Select League</div>
                <div className="flex flex-wrap gap-2">
                  {countryLeagues.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => handleSelectLeague(l.id)}
                      className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                        activeLeague.id === l.id
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {l.name} (Tier {l.tier})
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Club Browser */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold text-slate-400">
                  3. Choose Club in {activeLeague.name} ({leagueClubs.length} clubs)
                </div>
                <span className="text-xs text-slate-400 tabular-nums">
                  {activeLeague.domesticCupName}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[430px] overflow-y-auto pr-1">
                {leagueClubs.map((club) => {
                  const isSel = club.id === activeClub.id;
                  return (
                    <button
                      key={club.id}
                      type="button"
                      onClick={() => setSelectedClubId(club.id)}
                      className={`text-left p-3 rounded-lg border transition-colors flex items-center gap-3 cursor-pointer ${
                        isSel
                          ? 'bg-emerald-950/60 border-emerald-500'
                          : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div
                        className="w-10 h-10 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 border"
                        style={{
                          backgroundColor: club.primaryColor,
                          color: club.secondaryColor,
                          borderColor: club.secondaryColor,
                        }}
                      >
                        {club.shortName}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-white truncate">
                          {club.name}
                        </div>
                        <div className="text-xs text-slate-400 truncate tabular-nums">
                          Rep {club.reputation} · Budget {formatMoneyShort(club.transferBudgetEur, activeLeague.currencySymbol)}
                        </div>
                      </div>
                      {isSel && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right 5 cols: Club Dossier & Manager Identity */}
          <div className="lg:col-span-5 space-y-5">
            {/* Selected Club Profile */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center gap-4">
                <div
                  className="w-14 h-14 rounded-xl flex items-center justify-center font-bold text-base shrink-0 border-2"
                  style={{
                    backgroundColor: activeClub.primaryColor,
                    color: activeClub.secondaryColor,
                    borderColor: activeClub.secondaryColor,
                  }}
                >
                  {activeClub.shortName}
                </div>
                <div className="min-w-0">
                  <h2 className="text-xl font-bold text-white truncate">{activeClub.name}</h2>
                  <div className="text-xs text-slate-400">
                    {activeLeague.name} · {activeClub.stadiumName} ({activeClub.stadiumCapacity.toLocaleString()})
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-800 text-center">
                <div className="bg-slate-950/70 rounded-lg p-2.5 border border-slate-800">
                  <div className="text-xs text-slate-400 flex items-center justify-center gap-1">
                    <Shield className="w-3.5 h-3.5 text-emerald-400" />
                    <span>XI Rating</span>
                  </div>
                  <div className="text-lg font-bold text-white tabular-nums mt-0.5">{avgOvr}</div>
                </div>
                <div className="bg-slate-950/70 rounded-lg p-2.5 border border-slate-800">
                  <div className="text-xs text-slate-400 flex items-center justify-center gap-1">
                    <Wallet className="w-3.5 h-3.5 text-amber-400" />
                    <span>Transfer Budget</span>
                  </div>
                  <div className="text-lg font-bold text-emerald-400 tabular-nums mt-0.5">
                    {formatMoneyShort(activeClub.transferBudgetEur, activeLeague.currencySymbol)}
                  </div>
                </div>
                <div className="bg-slate-950/70 rounded-lg p-2.5 border border-slate-800">
                  <div className="text-xs text-slate-400 flex items-center justify-center gap-1">
                    <Users className="w-3.5 h-3.5 text-sky-400" />
                    <span>Wage Cap</span>
                  </div>
                  <div className="text-lg font-bold text-white tabular-nums mt-0.5">
                    {formatMoneyShort(activeClub.wageBudgetWeeklyEur, activeLeague.currencySymbol)}/w
                  </div>
                </div>
              </div>

              <div className="space-y-2 text-xs border-t border-slate-800 pt-3">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Board Objective:</span>
                  <span className="font-semibold text-amber-300 text-right">{activeClub.objective}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">2026/27 Starting Coach:</span>
                  <span className="font-semibold text-white text-right">
                    {activeClub.startingManager}
                    {!activeClub.managerIsVerified ? ' (Interim Staff)' : ''}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Default Formation:</span>
                  <span className="font-semibold text-white">{activeClub.tactics.formation} · {activeClub.tactics.playingStyle}</span>
                </div>
              </div>

              {/* Key Players Preview */}
              <div className="border-t border-slate-800 pt-3">
                <div className="flex items-center justify-between mb-2">
                  <div className="text-xs font-semibold text-slate-400">
                    Verified 2026/27 Squad ({clubSquad.length} players)
                  </div>
                  <span className="text-[10px] text-slate-500">OVR/POT estimated</span>
                </div>
                {activeClub.incompleteSquadFlag && (
                  <div className="mb-2 text-[11px] bg-amber-950/60 border border-amber-500/40 text-amber-200 rounded px-2.5 py-1.5">
                    Verified squad is incomplete — no fictional players have been added.
                  </div>
                )}
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {clubSquad.slice(0, 12).map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between text-xs bg-slate-950/60 px-2.5 py-1.5 rounded border border-slate-800/80"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-[10px] text-slate-500 w-6 shrink-0">
                          {p.shirtNumber ? `#${p.shirtNumber}` : '--'}
                        </span>
                        <span className="font-mono font-bold text-emerald-400 w-8 shrink-0">
                          {p.position}
                        </span>
                        <span className="text-white font-medium truncate">{p.name}</span>
                      </div>
                      <div className="flex items-center gap-3 tabular-nums shrink-0">
                        <span className="text-slate-400">{p.age}y</span>
                        <span className="font-bold text-amber-300">{p.overall}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Manager Profile Setup */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Trophy className="w-4 h-4 text-amber-400" />
                  <span>Your Manager Profile</span>
                </div>
                <button
                  type="button"
                  onClick={() => setAssumeExistingCoach((v) => !v)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    assumeExistingCoach
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {assumeExistingCoach ? 'Taking Existing Coach Role' : 'Custom Manager'}
                </button>
              </div>

              {!assumeExistingCoach ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-1">
                    <label className="block text-xs text-slate-400 mb-1">Manager Name</label>
                    <input
                      type="text"
                      value={managerName}
                      onChange={(e) => setManagerName(e.target.value)}
                      maxLength={32}
                      className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Nationality</label>
                    <input
                      type="text"
                      value={managerNationality}
                      onChange={(e) => setManagerNationality(e.target.value)}
                      maxLength={24}
                      className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Age</label>
                    <input
                      type="number"
                      min={24}
                      max={72}
                      value={managerAge}
                      onChange={(e) => setManagerAge(Number(e.target.value) || 34)}
                      className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-700 rounded-lg text-white tabular-nums focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              ) : (
                <div className="text-xs text-slate-300 bg-slate-950/70 border border-slate-800 rounded-lg p-3">
                  You will manage {activeClub.name} as <strong className="text-white">{activeClub.startingManager}</strong> for the 2026/27 season.
                </div>
              )}

              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={allowFictionalPlayers}
                  onChange={(e) => setAllowFictionalPlayers(e.target.checked)}
                  className="rounded border-slate-600 bg-slate-950 text-emerald-500"
                />
                <span>Allow fictional youth regens in future seasons (real 2026/27 squads stay 100% real)</span>
              </label>

              <button
                type="button"
                onClick={handleLaunchCareer}
                className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm rounded-lg transition-colors cursor-pointer"
              >
                Take Charge of {activeClub.name}
              </button>
            </div>
          </div>
        </div>
        )}
      </div>
    </div>
  );
};
