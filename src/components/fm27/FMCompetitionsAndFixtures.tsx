/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { Award, Calendar, Play, SkipForward, Trophy } from 'lucide-react';
import { FMFixture, FMSaveState } from '../../types/footballManager';
import { formatMoneyShort } from '../../utils/fmWorldEngine';

interface FMCompetitionsAndFixturesProps {
  save: FMSaveState;
  mode: 'fixtures' | 'competitions';
  onStartFixture: (fixture: FMFixture) => void;
  onAdvanceWeek: () => void;
  onStartNextSeason: () => void;
}

export const FMCompetitionsAndFixtures: React.FC<FMCompetitionsAndFixturesProps> = ({
  save,
  mode,
  onStartFixture,
  onAdvanceWeek,
  onStartNextSeason,
}) => {
  const userClub = save.clubs[save.userClubId];
  const [fixtureFilter, setFixtureFilter] = useState<'my_upcoming' | 'my_results' | 'week_all'>('my_upcoming');
  const [compSubTab, setCompSubTab] = useState<'tables' | 'cups' | 'leaders'>('tables');
  const [selectedLeagueId, setSelectedLeagueId] = useState<string>(userClub?.leagueId || save.leagues[0].id);

  const myNextFixture = useMemo(
    () =>
      save.fixtures
        .filter((f) => !f.played && (f.homeClubId === save.userClubId || f.awayClubId === save.userClubId))
        .sort((a, b) => a.weekIndex - b.weekIndex)[0] || null,
    [save.fixtures, save.userClubId]
  );

  const displayedFixtures = useMemo(() => {
    if (fixtureFilter === 'my_upcoming') {
      return save.fixtures
        .filter((f) => !f.played && (f.homeClubId === save.userClubId || f.awayClubId === save.userClubId))
        .sort((a, b) => a.weekIndex - b.weekIndex);
    }
    if (fixtureFilter === 'my_results') {
      return save.fixtures
        .filter((f) => f.played && (f.homeClubId === save.userClubId || f.awayClubId === save.userClubId))
        .sort((a, b) => b.weekIndex - a.weekIndex);
    }
    return save.fixtures.filter((f) => f.weekIndex === save.currentWeek);
  }, [save.fixtures, save.userClubId, save.currentWeek, fixtureFilter]);

  const activeLeague = useMemo(
    () => save.leagues.find((l) => l.id === selectedLeagueId) || save.leagues[0],
    [save.leagues, selectedLeagueId]
  );

  const leagueTable = save.tables[activeLeague.id] || [];

  const topScorers = useMemo(
    () =>
      Object.values(save.players)
        .filter((p) => p.seasonStats.goals > 0)
        .sort((a, b) => b.seasonStats.goals - a.seasonStats.goals || b.overall - a.overall)
        .slice(0, 15),
    [save.players]
  );

  const topAssisters = useMemo(
    () =>
      Object.values(save.players)
        .filter((p) => p.seasonStats.assists > 0)
        .sort((a, b) => b.seasonStats.assists - a.seasonStats.assists || b.overall - a.overall)
        .slice(0, 15),
    [save.players]
  );

  // Season End Banner (shown whenever season has completed)
  const renderSeasonEndPanel = () => {
    if (!save.seasonEnded || !save.lastSeasonSummary) return null;
    const sum = save.lastSeasonSummary;
    return (
      <div className="bg-emerald-950/50 border border-emerald-500/60 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-emerald-300">End of {sum.seasonLabel} Season</div>
            <h3 className="text-xl font-bold text-white">Season Awards, Promotions &amp; Progression</h3>
          </div>
          <button
            type="button"
            onClick={onStartNextSeason}
            className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
          >
            Start Next Season ({save.seasonYearStart + 1}/{String(save.seasonYearStart + 2).slice(-2)})
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3">
            <div className="text-slate-400">Golden Boot</div>
            <div className="font-bold text-white mt-0.5">{sum.topScorer?.playerName || '-'}</div>
            <div className="text-emerald-400 tabular-nums">{sum.topScorer ? `${sum.topScorer.goals} goals · ${sum.topScorer.clubName}` : '-'}</div>
          </div>
          <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3">
            <div className="text-slate-400">Top Playmaker</div>
            <div className="font-bold text-white mt-0.5">{sum.topAssister?.playerName || '-'}</div>
            <div className="text-sky-400 tabular-nums">{sum.topAssister ? `${sum.topAssister.assists} assists · ${sum.topAssister.clubName}` : '-'}</div>
          </div>
          <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3">
            <div className="text-slate-400">Player of the Season</div>
            <div className="font-bold text-white mt-0.5">{sum.playerOfTheSeason?.playerName || '-'}</div>
            <div className="text-amber-300 tabular-nums">{sum.playerOfTheSeason ? `Avg ${sum.playerOfTheSeason.rating}` : '-'}</div>
          </div>
          <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3">
            <div className="text-slate-400">Manager of the Season</div>
            <div className="font-bold text-white mt-0.5">{sum.managerOfTheSeason?.managerName || '-'}</div>
            <div className="text-slate-300">{sum.managerOfTheSeason?.clubName || '-'}</div>
          </div>
        </div>
      </div>
    );
  };

  if (mode === 'fixtures') {
    return (
      <div className="space-y-5">
        {renderSeasonEndPanel()}

        {/* Next Match & Calendar Bar */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 text-emerald-400" />
              <span>Season Calendar · Week {save.currentWeek} ({save.currentDateStr})</span>
            </h2>
            <div className="text-xs text-slate-400">
              {save.transferWindowLabel} · Season {save.seasonLabel}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {myNextFixture && !save.seasonEnded && (
              <button
                type="button"
                onClick={() => onStartFixture(myNextFixture)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>
                  Play Matchday ({save.clubs[myNextFixture.homeClubId]?.shortName} vs {save.clubs[myNextFixture.awayClubId]?.shortName})
                </span>
              </button>
            )}
            {!save.seasonEnded && (
              <button
                type="button"
                onClick={onAdvanceWeek}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <SkipForward className="w-3.5 h-3.5" />
                <span>Simulate Week {save.currentWeek}</span>
              </button>
            )}
          </div>
        </div>

        {/* Filter Segmented Control */}
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ['my_upcoming', `${userClub?.shortName} Upcoming`],
              ['my_results', `${userClub?.shortName} Results`],
              ['week_all', `All Week ${save.currentWeek} Matches`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFixtureFilter(id)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                fixtureFilter === id
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Fixtures List */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl divide-y divide-slate-800/80 overflow-hidden">
          {displayedFixtures.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              No fixtures match this filter right now.
            </div>
          ) : (
            displayedFixtures.slice(0, 60).map((fx) => {
              const hc = save.clubs[fx.homeClubId];
              const ac = save.clubs[fx.awayClubId];
              const isUserInvolved = fx.homeClubId === save.userClubId || fx.awayClubId === save.userClubId;
              return (
                <div
                  key={fx.id}
                  className={`px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs ${
                    isUserInvolved ? 'bg-emerald-950/20' : ''
                  }`}
                >
                  <div className="min-w-[170px]">
                    <div className="font-semibold text-slate-300">{fx.competitionName}</div>
                    <div className="text-[11px] text-slate-500">
                      {fx.roundLabel} · Week {fx.weekIndex} ({fx.dateStr})
                    </div>
                  </div>

                  <div className="flex items-center gap-3 flex-1 justify-center min-w-[230px]">
                    <span className={`text-right flex-1 font-semibold ${fx.homeClubId === save.userClubId ? 'text-emerald-300' : 'text-white'}`}>
                      {hc?.name}
                    </span>
                    <span className="px-3 py-1 rounded bg-slate-950 border border-slate-800 font-bold text-white tabular-nums min-w-[60px] text-center">
                      {fx.played ? `${fx.homeGoals} - ${fx.awayGoals}` : 'vs'}
                    </span>
                    <span className={`text-left flex-1 font-semibold ${fx.awayClubId === save.userClubId ? 'text-emerald-300' : 'text-white'}`}>
                      {ac?.name}
                    </span>
                  </div>

                  <div className="min-w-[110px] text-right">
                    {!fx.played && isUserInvolved && fx.weekIndex === save.currentWeek && !save.seasonEnded ? (
                      <button
                        type="button"
                        onClick={() => onStartFixture(fx)}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-md cursor-pointer"
                      >
                        Manage Match
                      </button>
                    ) : fx.played ? (
                      <span className="text-slate-400">
                        {fx.penalties ? `Pens ${fx.penalties.home}-${fx.penalties.away}` : 'Final'}
                      </span>
                    ) : (
                      <span className="text-slate-500">Scheduled</span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  // COMPETITIONS TAB
  return (
    <div className="space-y-5">
      {renderSeasonEndPanel()}

      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900 border border-slate-800 rounded-xl p-4">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ['tables', 'League Tables'],
              ['cups', 'Cups & UEFA Competitions'],
              ['leaders', 'Golden Boot & Leaders'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setCompSubTab(id)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                compSubTab === id
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {compSubTab === 'tables' && (
          <select
            value={activeLeague.id}
            onChange={(e) => setSelectedLeagueId(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-950 border border-slate-700 rounded-lg text-white font-semibold"
          >
            {save.leagues.map((l) => (
              <option key={l.id} value={l.id}>
                {l.country}: {l.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {compSubTab === 'tables' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-white">
                {activeLeague.country} · {activeLeague.name} ({save.seasonLabel})
              </h3>
              <div className="text-xs text-slate-400">
                {activeLeague.tier === 1
                  ? `Top ${activeLeague.uclSpots}: Champions League · Next ${activeLeague.uelSpots}: Europa · +${activeLeague.ueclSpots}: Conference · Bottom ${activeLeague.relegationSpots}: Relegation`
                  : `Top ${activeLeague.promotionSpots}: Automatic Promotion · Next ${activeLeague.playoffSpots}: Play-offs · Bottom ${activeLeague.relegationSpots}: Relegation`}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-950/70 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2.5 px-3">Pos</th>
                  <th className="py-2.5 px-3">Club</th>
                  <th className="py-2.5 px-2 text-right">P</th>
                  <th className="py-2.5 px-2 text-right">W</th>
                  <th className="py-2.5 px-2 text-right">D</th>
                  <th className="py-2.5 px-2 text-right">L</th>
                  <th className="py-2.5 px-2 text-right">GF</th>
                  <th className="py-2.5 px-2 text-right">GA</th>
                  <th className="py-2.5 px-2 text-right">GD</th>
                  <th className="py-2.5 px-3 text-right">Pts</th>
                  <th className="py-2.5 px-3">Qualification / Zone</th>
                  <th className="py-2.5 px-3">Form</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 tabular-nums">
                {leagueTable.map((row, idx) => {
                  const pos = idx + 1;
                  const club = save.clubs[row.clubId];
                  const isUser = row.clubId === save.userClubId;
                  let zoneLabel = '-';
                  let zoneColor = 'text-slate-500';
                  if (activeLeague.tier === 1) {
                    if (pos <= activeLeague.uclSpots) {
                      zoneLabel = 'UCL';
                      zoneColor = 'text-sky-400 font-semibold';
                    } else if (pos <= activeLeague.uclSpots + activeLeague.uelSpots) {
                      zoneLabel = 'UEL';
                      zoneColor = 'text-amber-400 font-semibold';
                    } else if (pos <= activeLeague.uclSpots + activeLeague.uelSpots + activeLeague.ueclSpots) {
                      zoneLabel = 'UECL';
                      zoneColor = 'text-emerald-400 font-semibold';
                    } else if (pos > leagueTable.length - activeLeague.relegationSpots) {
                      zoneLabel = 'Relegation';
                      zoneColor = 'text-rose-400 font-semibold';
                    }
                  } else {
                    if (pos <= activeLeague.promotionSpots) {
                      zoneLabel = 'Promotion';
                      zoneColor = 'text-emerald-400 font-semibold';
                    } else if (pos <= activeLeague.promotionSpots + activeLeague.playoffSpots) {
                      zoneLabel = 'Play-offs';
                      zoneColor = 'text-sky-400 font-semibold';
                    } else if (pos > leagueTable.length - activeLeague.relegationSpots) {
                      zoneLabel = 'Relegation';
                      zoneColor = 'text-rose-400 font-semibold';
                    }
                  }

                  return (
                    <tr key={row.clubId} className={isUser ? 'bg-emerald-950/40' : 'hover:bg-slate-800/40'}>
                      <td className="py-2.5 px-3 font-bold text-slate-300">{pos}</td>
                      <td className="py-2.5 px-3 font-semibold text-white whitespace-nowrap">
                        {club?.name} {isUser ? '(You)' : ''}
                      </td>
                      <td className="py-2.5 px-2 text-right text-slate-300">{row.played}</td>
                      <td className="py-2.5 px-2 text-right text-slate-300">{row.won}</td>
                      <td className="py-2.5 px-2 text-right text-slate-300">{row.drawn}</td>
                      <td className="py-2.5 px-2 text-right text-slate-300">{row.lost}</td>
                      <td className="py-2.5 px-2 text-right text-slate-300">{row.gf}</td>
                      <td className="py-2.5 px-2 text-right text-slate-300">{row.ga}</td>
                      <td className={`py-2.5 px-2 text-right ${row.gd > 0 ? 'text-emerald-400' : row.gd < 0 ? 'text-rose-400' : 'text-slate-300'}`}>
                        {row.gd > 0 ? `+${row.gd}` : row.gd}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-white">{row.points}</td>
                      <td className={`py-2.5 px-3 whitespace-nowrap ${zoneColor}`}>{zoneLabel}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap font-mono">
                        {row.form.length ? row.form.join(' ') : '-'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {compSubTab === 'cups' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {Object.values(save.cups).map((cup) => {
            const cupFixtures = save.fixtures.filter((f) => f.competitionId === cup.id);
            const activeRoundName = cup.roundNames[cup.currentRound] || cup.roundNames[cup.roundNames.length - 1];
            const activeMatches = cupFixtures.filter((f) => f.roundLabel === activeRoundName);
            const userInCup = cup.participantClubIds.includes(save.userClubId);
            return (
              <div key={cup.id} className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
                      <Trophy className="w-4 h-4 text-amber-400" />
                      <span>{cup.name}</span>
                    </h4>
                    <div className="text-xs text-slate-400">
                      {cup.country} · Stage: {cup.finished ? 'Completed' : activeRoundName}
                      {userInCup ? ' · Your Club Qualified' : ''}
                    </div>
                  </div>
                  {cup.winnerClubId && (
                    <span className="text-xs font-bold text-emerald-400">
                      Winner: {save.clubs[cup.winnerClubId]?.name}
                    </span>
                  )}
                </div>

                <div className="space-y-1.5 max-h-56 overflow-y-auto text-xs">
                  {activeMatches.map((fx) => (
                    <div
                      key={fx.id}
                      className="flex items-center justify-between px-2.5 py-2 rounded bg-slate-950/60 border border-slate-800"
                    >
                      <span className={`flex-1 truncate ${fx.homeClubId === save.userClubId ? 'text-emerald-300 font-semibold' : 'text-white'}`}>
                        {save.clubs[fx.homeClubId]?.name}
                      </span>
                      <span className="px-2 font-bold text-amber-300 tabular-nums">
                        {fx.played ? `${fx.homeGoals}-${fx.awayGoals}` : `Wk ${fx.weekIndex}`}
                      </span>
                      <span className={`flex-1 text-right truncate ${fx.awayClubId === save.userClubId ? 'text-emerald-300 font-semibold' : 'text-white'}`}>
                        {save.clubs[fx.awayClubId]?.name}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {compSubTab === 'leaders' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
            <h4 className="text-sm font-bold text-white flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-400" />
              <span>European Golden Boot Standings</span>
            </h4>
            <div className="space-y-1.5 text-xs tabular-nums">
              {topScorers.length === 0 ? (
                <div className="text-slate-500 py-4">Simulate matches to record season goalscorers.</div>
              ) : (
                topScorers.map((p, i) => (
                  <div key={p.id} className="flex items-center justify-between px-3 py-2 rounded bg-slate-950/60 border border-slate-800">
                    <div>
                      <span className="text-slate-400 mr-2">{i + 1}.</span>
                      <span className="font-semibold text-white">{p.name}</span>
                      <span className="text-slate-400 ml-2">({save.clubs[p.clubId]?.shortName})</span>
                    </div>
                    <span className="font-bold text-emerald-400">{p.seasonStats.goals} Goals</span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
            <h4 className="text-sm font-bold text-white flex items-center gap-2">
              <Award className="w-4 h-4 text-sky-400" />
              <span>Top Playmakers (Assists)</span>
            </h4>
            <div className="space-y-1.5 text-xs tabular-nums">
              {topAssisters.length === 0 ? (
                <div className="text-slate-500 py-4">Simulate matches to record season assist leaders.</div>
              ) : (
                topAssisters.map((p, i) => (
                  <div key={p.id} className="flex items-center justify-between px-3 py-2 rounded bg-slate-950/60 border border-slate-800">
                    <div>
                      <span className="text-slate-400 mr-2">{i + 1}.</span>
                      <span className="font-semibold text-white">{p.name}</span>
                      <span className="text-slate-400 ml-2">({save.clubs[p.clubId]?.shortName})</span>
                    </div>
                    <span className="font-bold text-sky-400">{p.seasonStats.assists} Assists</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
