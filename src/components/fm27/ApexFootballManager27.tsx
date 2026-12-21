/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Database,
  Newspaper,
  Play,
  Shield,
  SkipForward,
  Sliders,
  Trophy,
  User,
  Users,
  Wallet,
  ArrowRightLeft,
} from 'lucide-react';
import {
  FMClub,
  FMFixture,
  FMLiveMatchState,
  FMNavSection,
  FMPlayer,
  FMSaveState,
} from '../../types/footballManager';
import { loadFMCareerFromStorage, saveFMCareerToStorage } from '../../utils/fmSaveService';
import {
  advanceCupKnockoutRounds,
  applyMatchOutcomeToSave,
  formatMoneyShort,
  simulateWeekInWorld,
  startNextSeason,
} from '../../utils/fmWorldEngine';
import { FMCareerSetup } from './FMCareerSetup';
import { FMCompetitionsAndFixtures } from './FMCompetitionsAndFixtures';
import { FMMatchCenter } from './FMMatchCenter';
import { FMNewsAndProfile } from './FMNewsAndProfile';
import { FMSquadAndTactics } from './FMSquadAndTactics';
import { FMTransfersAndClub } from './FMTransfersAndClub';
import { FMDatabaseSettings } from './FMDatabaseSettings';

interface ApexFootballManager27Props {
  accountUid: string;
  accountUsername: string;
  startMode: 'continue' | 'new';
  onExitToPhone: () => void;
}

const NAV_ITEMS: { id: FMNavSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'Home', icon: Shield },
  { id: 'squad', label: 'Squad', icon: Users },
  { id: 'tactics', label: 'Tactics', icon: Sliders },
  { id: 'fixtures', label: 'Fixtures', icon: Calendar },
  { id: 'competitions', label: 'Competitions', icon: Trophy },
  { id: 'transfers', label: 'Transfers', icon: ArrowRightLeft },
  { id: 'club', label: 'Club', icon: Wallet },
  { id: 'news', label: 'News', icon: Newspaper },
  { id: 'manager', label: 'Manager', icon: User },
  { id: 'database', label: 'Database', icon: Database },
];

export const ApexFootballManager27: React.FC<ApexFootballManager27Props> = ({
  accountUid,
  accountUsername,
  startMode,
  onExitToPhone,
}) => {
  const [save, setSave] = useState<FMSaveState | null>(() =>
    startMode === 'continue' ? loadFMCareerFromStorage(accountUid) : null
  );
  const [activeNav, setActiveNav] = useState<FMNavSection>('home');
  const [activeMatchFixture, setActiveMatchFixture] = useState<FMFixture | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (save) {
      saveFMCareerToStorage(save);
    }
  }, [save]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(t);
  }, [notice]);

  const handleUpdateUserClub = (updater: (club: FMClub, players: Record<string, FMPlayer>) => void) => {
    setSave((prev) => {
      if (!prev) return prev;
      const next: FMSaveState = JSON.parse(JSON.stringify(prev));
      const club = next.clubs[next.userClubId];
      if (club) updater(club, next.players);
      return next;
    });
  };

  const handleCompleteLiveMatch = (finalState: FMLiveMatchState) => {
    if (!save) return;
    const next: FMSaveState = JSON.parse(JSON.stringify(save));
    const homeScorers = finalState.events
      .filter((e) => e.type === 'goal' && e.teamSide === 'home')
      .map((e) => e.playerName);
    const awayScorers = finalState.events
      .filter((e) => e.type === 'goal' && e.teamSide === 'away')
      .map((e) => e.playerName);

    const subParticipants = finalState.events
      .filter((e) => e.type === 'substitution')
      .flatMap((e) => [e.playerId, e.subOutPlayerId || ''].filter(Boolean));

    const participatingIds = Array.from(
      new Set([...finalState.homeLineupIds, ...finalState.awayLineupIds, ...subParticipants])
    );

    applyMatchOutcomeToSave(next, finalState.fixtureId, {
      homeGoals: finalState.homeGoals,
      awayGoals: finalState.awayGoals,
      events: finalState.events,
      stats: finalState.stats,
      ratings: finalState.finalRatings,
      motmPlayerId: finalState.motmPlayerId,
      homeScorers,
      awayScorers,
      participatingIds,
    });
    advanceCupKnockoutRounds(next);
    // Simulate remaining matches of this week & advance calendar cleanly after user finishes playing matchday
    const advanced = simulateWeekInWorld(next);
    setSave(advanced);
    setActiveMatchFixture(null);
    setActiveNav('home');
    setNotice(
      `Result recorded (${next.clubs[finalState.homeClubId]?.shortName} ${finalState.homeGoals}-${finalState.awayGoals} ${next.clubs[finalState.awayClubId]?.shortName}). Advanced to Week ${advanced.currentWeek}.`
    );
  };

  const handleAdvanceWeek = () => {
    if (!save) return;
    const next = simulateWeekInWorld(save);
    setSave(next);
    setNotice(
      next.seasonEnded
        ? `${next.seasonLabel} season completed! View End-of-Season Awards in Competitions.`
        : `Simulated Week ${save.currentWeek}. Now at Week ${next.currentWeek} (${next.currentDateStr}).`
    );
  };

  const handleStartNextSeason = () => {
    if (!save) return;
    const next = startNextSeason(save);
    setSave(next);
    setActiveNav('home');
    setNotice(`Started ${next.seasonLabel} season!`);
  };

  const userClub = save ? save.clubs[save.userClubId] : null;
  const userLeague = save && userClub ? save.leagues.find((l) => l.id === userClub.leagueId) : null;
  const sym = userLeague?.currencySymbol || '€';

  const leagueTable = useMemo(() => {
    if (!save || !userLeague) return [];
    return save.tables[userLeague.id] || [];
  }, [save, userLeague]);

  const userLeaguePosition = useMemo(() => {
    if (!userClub) return 1;
    const idx = leagueTable.findIndex((r) => r.clubId === userClub.id);
    return idx >= 0 ? idx + 1 : 1;
  }, [leagueTable, userClub]);

  const nextMatchFixture = useMemo(() => {
    if (!save) return null;
    return (
      save.fixtures
        .filter((f) => !f.played && (f.homeClubId === save.userClubId || f.awayClubId === save.userClubId))
        .sort((a, b) => a.weekIndex - b.weekIndex)[0] || null
    );
  }, [save]);

  const recentResults = useMemo(() => {
    if (!save) return [];
    return save.fixtures
      .filter((f) => f.played && (f.homeClubId === save.userClubId || f.awayClubId === save.userClubId))
      .sort((a, b) => b.weekIndex - a.weekIndex)
      .slice(0, 5);
  }, [save]);

  const injuredCount = useMemo(() => {
    if (!save) return 0;
    return Object.values(save.players).filter((p) => p.clubId === save.userClubId && p.injury).length;
  }, [save]);

  // Show Career Setup if no save exists or user chose New Career
  if (!save || !userClub) {
    return (
      <div className="fixed inset-0 z-[130] bg-slate-950 overflow-y-auto">
        <FMCareerSetup
          accountUid={accountUid}
          accountUsername={accountUsername}
          onCareerStarted={(newSave) => {
            saveFMCareerToStorage(newSave);
            setSave(newSave);
            setActiveNav('home');
          }}
          onBackToLibrary={onExitToPhone}
        />
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[130] bg-slate-950 text-slate-100 flex flex-col font-sans">
      {/* Top Bar */}
      <header className="bg-slate-900 border-b border-slate-800 px-4 sm:px-6 py-3 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              saveFMCareerToStorage(save);
              onExitToPhone();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Naija Life</span>
          </button>

          <div
            className="w-9 h-9 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 border"
            style={{
              backgroundColor: userClub.primaryColor,
              color: userClub.secondaryColor,
              borderColor: userClub.secondaryColor,
            }}
          >
            {userClub.shortName}
          </div>

          <div className="min-w-0">
            <div className="text-sm font-bold text-white truncate">
              {userClub.name} · Apex Football Manager 27
            </div>
            <div className="text-xs text-slate-400 truncate tabular-nums">
              {save.seasonLabel} · Week {save.currentWeek} ({save.currentDateStr}) · {userLeague?.name} #{userLeaguePosition}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!activeMatchFixture && nextMatchFixture && !save.seasonEnded && !save.sackedAlert && (
            <button
              type="button"
              onClick={() => setActiveMatchFixture(nextMatchFixture)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Play Next Match</span>
            </button>
          )}
          {!activeMatchFixture && !save.seasonEnded && (
            <button
              type="button"
              onClick={handleAdvanceWeek}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5" />
              <span>Advance Week</span>
            </button>
          )}
        </div>
      </header>

      {/* 9-Section Navigation Rail */}
      {!activeMatchFixture && (
        <nav className="bg-slate-900/70 border-b border-slate-800 px-4 sm:px-6 overflow-x-auto shrink-0">
          <div className="flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveNav(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'border-emerald-500 text-emerald-400'
                      : 'border-transparent text-slate-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Toast Notification Strip */}
      {notice && (
        <div className="bg-emerald-950/90 border-b border-emerald-500/40 px-6 py-2 text-xs font-semibold text-emerald-200">
          {notice}
        </div>
      )}

      {/* Sacked / Job Alert Banner */}
      {save.sackedAlert && (
        <div className="bg-rose-950/90 border-b border-rose-500/50 px-6 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-rose-100">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{save.sackedAlert}</span>
          </div>
          <button
            type="button"
            onClick={() => setActiveNav('club')}
            className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white font-semibold rounded-md cursor-pointer"
          >
            Open Job Market
          </button>
        </div>
      )}

      {/* Active Viewport */}
      <main className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="max-w-7xl mx-auto">
          {activeMatchFixture ? (
            <FMMatchCenter
              save={save}
              fixture={activeMatchFixture}
              onCompleteMatch={handleCompleteLiveMatch}
              onCancel={() => setActiveMatchFixture(null)}
            />
          ) : activeNav === 'home' ? (
            <div className="space-y-6">
              {/* Season Ended Callout */}
              {save.seasonEnded && (
                <div className="bg-emerald-950/60 border border-emerald-500/60 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-semibold text-emerald-300">Season Completed</div>
                    <div className="text-lg font-bold text-white">{save.seasonLabel} Finale Ready</div>
                    <div className="text-xs text-slate-300">Review awards &amp; standings or roll straight into next season with promotions, aging, and academy regens.</div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveNav('competitions')}
                      className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      View Awards
                    </button>
                    <button
                      type="button"
                      onClick={handleStartNextSeason}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      Start Next Season
                    </button>
                  </div>
                </div>
              )}

              {/* KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                  <div className="text-xs text-slate-400">League Standing</div>
                  <div className="text-2xl font-bold text-white mt-1">
                    #{userLeaguePosition} <span className="text-sm font-normal text-slate-400">{userLeague?.name}</span>
                  </div>
                  <div className="text-xs text-emerald-400 mt-1">
                    {leagueTable[userLeaguePosition - 1]?.points || 0} pts ({leagueTable[userLeaguePosition - 1]?.played || 0} played)
                  </div>
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                  <div className="text-xs text-slate-400">Transfer Budget</div>
                  <div className="text-2xl font-bold text-emerald-400 mt-1">
                    {formatMoneyShort(userClub.transferBudgetEur, sym)}
                  </div>
                  <div className="text-xs text-slate-400 mt-1">{save.transferWindowLabel}</div>
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                  <div className="text-xs text-slate-400">Board Confidence</div>
                  <div className="text-2xl font-bold text-white mt-1">{userClub.boardConfidence}%</div>
                  <div className="text-xs text-amber-300 truncate mt-1">{userClub.objective}</div>
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                  <div className="text-xs text-slate-400">Squad Health</div>
                  <div className="text-2xl font-bold text-white mt-1">
                    {injuredCount === 0 ? 'Full Fit' : `${injuredCount} Injured`}
                  </div>
                  <div className="text-xs text-slate-400 mt-1">
                    Formation: {userClub.tactics.formation} · {userClub.tactics.playingStyle}
                  </div>
                </div>
              </div>

              {/* Next Match + Standings Snapshot + News */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Next Match & Recent Results (5 cols) */}
                <div className="lg:col-span-5 space-y-5">
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-emerald-400">Next Fixture</span>
                      <span className="text-xs text-slate-400">
                        {nextMatchFixture ? `${nextMatchFixture.competitionName} · ${nextMatchFixture.dateStr}` : 'Season Finished'}
                      </span>
                    </div>

                    {nextMatchFixture ? (
                      <>
                        <div className="flex items-center justify-between py-2 text-center">
                          <div className="flex-1">
                            <div className="text-base font-bold text-white">
                              {save.clubs[nextMatchFixture.homeClubId]?.name}
                            </div>
                            <div className="text-xs text-slate-400">Home</div>
                          </div>
                          <div className="px-3 py-1 bg-slate-950 border border-slate-800 rounded text-xs font-bold text-amber-300">
                            VS
                          </div>
                          <div className="flex-1">
                            <div className="text-base font-bold text-white">
                              {save.clubs[nextMatchFixture.awayClubId]?.name}
                            </div>
                            <div className="text-xs text-slate-400">Away</div>
                          </div>
                        </div>

                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveMatchFixture(nextMatchFixture)}
                            className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-lg cursor-pointer"
                          >
                            Launch Matchday Center
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveNav('tactics')}
                            className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                          >
                            Tactics
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="text-xs text-slate-400">All scheduled matches completed for {save.seasonLabel}.</div>
                    )}
                  </div>

                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
                    <div className="text-sm font-bold text-white">Recent Results</div>
                    {recentResults.length === 0 ? (
                      <div className="text-xs text-slate-500">No matches played yet this season.</div>
                    ) : (
                      <div className="space-y-2 text-xs">
                        {recentResults.map((fx) => (
                          <div key={fx.id} className="flex items-center justify-between bg-slate-950/60 border border-slate-800 rounded-lg px-3 py-2">
                            <span className="text-slate-300 truncate flex-1">{save.clubs[fx.homeClubId]?.shortName}</span>
                            <span className="font-bold text-white tabular-nums px-2">{fx.homeGoals} - {fx.awayGoals}</span>
                            <span className="text-slate-300 truncate flex-1 text-right">{save.clubs[fx.awayClubId]?.shortName}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Standings Snapshot & Top News (7 cols) */}
                <div className="lg:col-span-7 space-y-5">
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-white">{userLeague?.name} Standings Snapshot</span>
                      <button
                        type="button"
                        onClick={() => setActiveNav('competitions')}
                        className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer"
                      >
                        Full Table
                      </button>
                    </div>
                    <table className="w-full text-xs text-left tabular-nums">
                      <thead className="text-slate-400 border-b border-slate-800">
                        <tr>
                          <th className="py-1.5">#</th>
                          <th className="py-1.5">Club</th>
                          <th className="py-1.5 text-right">P</th>
                          <th className="py-1.5 text-right">GD</th>
                          <th className="py-1.5 text-right">Pts</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {leagueTable.slice(0, 8).map((r, i) => (
                          <tr key={r.clubId} className={r.clubId === save.userClubId ? 'text-emerald-300 font-bold' : 'text-slate-200'}>
                            <td className="py-2">{i + 1}</td>
                            <td className="py-2">{save.clubs[r.clubId]?.name}</td>
                            <td className="py-2 text-right">{r.played}</td>
                            <td className="py-2 text-right">{r.gd > 0 ? `+${r.gd}` : r.gd}</td>
                            <td className="py-2 text-right font-bold">{r.points}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-white">Latest Headlines</span>
                      <button
                        type="button"
                        onClick={() => setActiveNav('news')}
                        className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer"
                      >
                        All News
                      </button>
                    </div>
                    <div className="space-y-2 text-xs">
                      {save.news.slice(0, 4).map((n) => (
                        <div key={n.id} className="bg-slate-950/60 border border-slate-800 rounded-lg p-3">
                          <div className="text-slate-500 text-[11px]">{n.category} · {n.dateStr}</div>
                          <div className="font-semibold text-white mt-0.5">{n.headline}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : activeNav === 'squad' || activeNav === 'tactics' ? (
            <FMSquadAndTactics
              save={save}
              mode={activeNav}
              onUpdateClub={handleUpdateUserClub}
              onShowNotice={(msg) => setNotice(msg)}
            />
          ) : activeNav === 'fixtures' || activeNav === 'competitions' ? (
            <FMCompetitionsAndFixtures
              save={save}
              mode={activeNav}
              onStartFixture={(fx) => setActiveMatchFixture(fx)}
              onAdvanceWeek={handleAdvanceWeek}
              onStartNextSeason={handleStartNextSeason}
            />
          ) : activeNav === 'transfers' || activeNav === 'club' ? (
            <FMTransfersAndClub
              save={save}
              mode={activeNav}
              onReplaceSave={(next) => setSave(next)}
              onShowNotice={(msg) => setNotice(msg)}
            />
          ) : activeNav === 'database' ? (
            <FMDatabaseSettings
              save={save}
              onToggleAllowFictional={(allow) =>
                setSave((prev) => (prev ? { ...prev, allowFictionalPlayers: allow } : prev))
              }
              onShowNotice={(msg) => setNotice(msg)}
            />
          ) : (
            <FMNewsAndProfile save={save} mode={activeNav === 'news' ? 'news' : 'manager'} />
          )}
        </div>
      </main>
    </div>
  );
};
