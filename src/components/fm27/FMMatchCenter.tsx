/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { FastForward, Pause, Play, RefreshCw, Shield, Sliders, Trophy } from 'lucide-react';
import {
  FMFixture,
  FMFormation,
  FMLiveMatchState,
  FMMentality,
  FMMatchSimMode,
  FMPlayingStyle,
  FMSaveState,
  FMTactics,
} from '../../types/footballManager';
import {
  applyLiveSubstitution,
  initLiveMatchState,
  simulateMatchInstant,
  stepMatchMinute,
} from '../../utils/fmMatchEngine';

interface FMMatchCenterProps {
  save: FMSaveState;
  fixture: FMFixture;
  onCompleteMatch: (finalState: FMLiveMatchState) => void;
  onCancel: () => void;
}

const FORMATIONS: FMFormation[] = ['4-3-3', '4-2-3-1', '4-4-2', '3-5-2', '3-4-3', '4-1-4-1', '5-3-2'];
const MENTALITIES: FMMentality[] = ['Very Defensive', 'Defensive', 'Balanced', 'Attacking', 'Very Attacking'];
const STYLES: FMPlayingStyle[] = ['Possession', 'Counter-Attack', 'High Press', 'Low Block', 'Direct', 'Balanced'];

export const FMMatchCenter: React.FC<FMMatchCenterProps> = ({
  save,
  fixture,
  onCompleteMatch,
  onCancel,
}) => {
  const homeClub = save.clubs[fixture.homeClubId];
  const awayClub = save.clubs[fixture.awayClubId];
  const userSide: 'home' | 'away' = fixture.homeClubId === save.userClubId ? 'home' : 'away';

  const [matchState, setMatchState] = useState<FMLiveMatchState | null>(null);
  const [subOutId, setSubOutId] = useState<string>('');
  const [subInId, setSubInId] = useState<string>('');
  const [subNotice, setSubNotice] = useState<string>('');

  const launchMode = (mode: FMMatchSimMode) => {
    if (mode === 'instant') {
      const finished = simulateMatchInstant(
        fixture.id,
        homeClub,
        awayClub,
        save.players,
        save.clubs,
        save.userClubId
      );
      setMatchState(finished);
    } else {
      const init = initLiveMatchState(fixture.id, homeClub, awayClub, save.players, mode);
      setMatchState(init);
    }
  };

  // Autonomous simulation tick loop for Highlights / Extended modes
  useEffect(() => {
    if (!matchState || matchState.isFinished || matchState.isPaused || matchState.mode === 'instant') {
      return;
    }

    const baseMs = matchState.mode === 'highlights' ? 140 : 420;
    const delay = Math.max(45, Math.round(baseMs / matchState.speed));

    const timer = window.setTimeout(() => {
      setMatchState((prev) => {
        if (!prev || prev.isFinished || prev.isPaused) return prev;
        const { nextState, highlightOccurred } = stepMatchMinute(
          prev,
          save.clubs,
          save.players,
          save.userClubId
        );
        // Brief dramatic pause only in highlights when goal/red happens? No, keep flow smooth unless HT!
        if (highlightOccurred && nextState.halfTimeReached && nextState.minute === 45) {
          return { ...nextState, isPaused: true };
        }
        return nextState;
      });
    }, delay);

    return () => window.clearTimeout(timer);
  }, [matchState, save.clubs, save.players, save.userClubId]);

  const handleSkipToFullTime = () => {
    if (!matchState || matchState.isFinished) return;
    let cur = { ...matchState, isPaused: false };
    while (!cur.isFinished) {
      cur = stepMatchMinute(cur, save.clubs, save.players, save.userClubId).nextState;
    }
    setMatchState(cur);
  };

  const handleUserTacticChange = <K extends keyof FMTactics>(key: K, val: FMTactics[K]) => {
    if (!matchState || matchState.isFinished) return;
    setMatchState((prev) => {
      if (!prev) return prev;
      const sideKey = userSide === 'home' ? 'homeTactics' : 'awayTactics';
      return {
        ...prev,
        [sideKey]: {
          ...prev[sideKey],
          [key]: val,
        },
        commentary: [
          `${prev.minute}' Touchline change (${save.clubs[save.userClubId]?.shortName}): ${String(key)} set to ${String(val)}.`,
          ...prev.commentary,
        ].slice(0, 60),
      };
    });
  };

  const handleMakeSub = () => {
    if (!matchState || !subOutId || !subInId) return;
    const isHT = matchState.minute === 45 && matchState.isPaused;
    const res = applyLiveSubstitution(
      matchState,
      userSide,
      subOutId,
      subInId,
      save.players,
      save.clubs,
      isHT
    );
    if (res.error) {
      setSubNotice(res.error);
      return;
    }
    setMatchState(res.nextState);
    setSubOutId('');
    setSubInId('');
    setSubNotice('Substitution confirmed.');
  };

  // Pre-match Selection Screen
  if (!matchState) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 max-w-4xl mx-auto space-y-6">
        <div className="text-center space-y-2">
          <div className="text-xs font-semibold text-emerald-400">
            {fixture.competitionName} · {fixture.roundLabel} · {fixture.dateStr}
          </div>
          <div className="flex items-center justify-center gap-6 py-3">
            <div className="text-right flex-1">
              <div className="text-2xl font-bold text-white">{homeClub.name}</div>
              <div className="text-xs text-slate-400">
                {homeClub.tactics.formation} · {homeClub.tactics.playingStyle}
              </div>
            </div>
            <div className="px-4 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm font-bold text-amber-300">
              VS
            </div>
            <div className="text-left flex-1">
              <div className="text-2xl font-bold text-white">{awayClub.name}</div>
              <div className="text-xs text-slate-400">
                {awayClub.tactics.formation} · {awayClub.tactics.playingStyle}
              </div>
            </div>
          </div>
          <div className="text-xs text-slate-400">Venue: {homeClub.stadiumName}</div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => launchMode('extended')}
            className="p-4 rounded-xl border border-emerald-500/60 bg-emerald-950/40 hover:bg-emerald-900/50 text-left space-y-1.5 transition-colors cursor-pointer"
          >
            <div className="text-sm font-bold text-white flex items-center gap-2">
              <Play className="w-4 h-4 text-emerald-400" />
              <span>Extended Matchday</span>
            </div>
            <p className="text-xs text-slate-300">
              Watch all 90+ minutes on the live 2D tactical pitch with touchline coaching, substitutions, and adjustable 1x-4x speed.
            </p>
          </button>

          <button
            type="button"
            onClick={() => launchMode('highlights')}
            className="p-4 rounded-xl border border-slate-700 bg-slate-950/60 hover:bg-slate-800 text-left space-y-1.5 transition-colors cursor-pointer"
          >
            <div className="text-sm font-bold text-white flex items-center gap-2">
              <FastForward className="w-4 h-4 text-amber-400" />
              <span>Key Highlights</span>
            </div>
            <p className="text-xs text-slate-300">
              Fast-paced simulation pausing cleanly at half-time while capturing goals, cards, live stats, and tactical adjustments.
            </p>
          </button>

          <button
            type="button"
            onClick={() => launchMode('instant')}
            className="p-4 rounded-xl border border-slate-700 bg-slate-950/60 hover:bg-slate-800 text-left space-y-1.5 transition-colors cursor-pointer"
          >
            <div className="text-sm font-bold text-white flex items-center gap-2">
              <RefreshCw className="w-4 h-4 text-sky-400" />
              <span>Instant Simulate</span>
            </div>
            <p className="text-xs text-slate-300">
              Simulate the match immediately using both clubs&apos; tactics, form, and player ratings and view the full report.
            </p>
          </button>
        </div>

        <div className="flex justify-center">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg cursor-pointer"
          >
            Return to Club Dashboard
          </button>
        </div>
      </div>
    );
  }

  const userLineupIds = userSide === 'home' ? matchState.homeLineupIds : matchState.awayLineupIds;
  const userBenchIds = userSide === 'home' ? matchState.homeBenchIds : matchState.awayBenchIds;
  const userRedIds = userSide === 'home' ? matchState.homeRedIds : matchState.awayRedIds;
  const userTactics = userSide === 'home' ? matchState.homeTactics : matchState.awayTactics;
  const userSubsUsed = userSide === 'home' ? matchState.homeSubsUsed : matchState.awaySubsUsed;
  const userStoppagesUsed = userSide === 'home' ? matchState.homeStoppagesUsed : matchState.awayStoppagesUsed;

  const sortedReportPlayers = [...matchState.homeLineupIds, ...matchState.awayLineupIds]
    .map((pid) => ({
      player: save.players[pid],
      rating: matchState.finalRatings[pid] ?? 6.4,
      side: matchState.homeLineupIds.includes(pid) ? homeClub.shortName : awayClub.shortName,
    }))
    .filter((item) => item.player)
    .sort((a, b) => b.rating - a.rating);

  const motmPlayer = matchState.motmPlayerId ? save.players[matchState.motmPlayerId] : sortedReportPlayers[0]?.player;
  const worstPerformer = sortedReportPlayers[sortedReportPlayers.length - 1];

  return (
    <div className="space-y-5">
      {/* Live Scoreboard */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="text-xs text-slate-400">
            {fixture.competitionName} · {fixture.roundLabel}
          </div>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <span
                className="px-2 py-1 rounded text-xs font-bold border"
                style={{
                  backgroundColor: homeClub.primaryColor,
                  color: homeClub.secondaryColor,
                  borderColor: homeClub.secondaryColor,
                }}
              >
                {homeClub.shortName}
              </span>
              <span className="text-sm sm:text-base font-bold text-white">{homeClub.name}</span>
            </div>

            <div className="px-4 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xl font-bold text-white tabular-nums">
              {matchState.homeGoals} - {matchState.awayGoals}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-sm sm:text-base font-bold text-white">{awayClub.name}</span>
              <span
                className="px-2 py-1 rounded text-xs font-bold border"
                style={{
                  backgroundColor: awayClub.primaryColor,
                  color: awayClub.secondaryColor,
                  borderColor: awayClub.secondaryColor,
                }}
              >
                {awayClub.shortName}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 tabular-nums">
            <span className="px-3 py-1 rounded-md bg-emerald-600/20 border border-emerald-500/40 text-xs font-bold text-emerald-300">
              {matchState.isFinished ? 'FULL TIME' : `${matchState.minute}'`}
            </span>
          </div>
        </div>

        {/* Speed & Simulation Controls (Manager Only) */}
        {!matchState.isFinished && (
          <div className="mt-3 pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-300 truncate max-w-md">{matchState.phaseText}</div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMatchState((p) => (p ? { ...p, isPaused: !p.isPaused } : p))}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg cursor-pointer"
              >
                {matchState.isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                <span>{matchState.isPaused ? 'Resume Match' : 'Pause'}</span>
              </button>

              {([1, 2, 4] as const).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setMatchState((p) => (p ? { ...p, speed: spd } : p))}
                  className={`px-2.5 py-1.5 text-xs font-bold rounded-lg tabular-nums cursor-pointer ${
                    matchState.speed === spd
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {spd}x
                </button>
              ))}

              <button
                type="button"
                onClick={handleSkipToFullTime}
                className="px-3 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-white rounded-lg cursor-pointer"
              >
                Simulate to Full-Time
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Main Content: 2D Animated Pitch + Live Touchline Controls OR Post-Match Report */}
      {!matchState.isFinished ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Pitch + Stats + Commentary (7 cols) */}
          <div className="xl:col-span-7 space-y-4">
            <div className="relative w-full aspect-[16/10] rounded-xl overflow-hidden border border-emerald-700/70 bg-gradient-to-r from-emerald-950 via-emerald-900 to-emerald-950">
              <svg viewBox="0 0 100 62" className="absolute inset-0 w-full h-full opacity-40 pointer-events-none">
                <rect x="3" y="3" width="94" height="56" fill="none" stroke="#a7f3d0" strokeWidth="0.45" />
                <line x1="50" y1="3" x2="50" y2="59" stroke="#a7f3d0" strokeWidth="0.45" />
                <circle cx="50" cy="31" r="8" fill="none" stroke="#a7f3d0" strokeWidth="0.45" />
                <rect x="3" y="16" width="13" height="30" fill="none" stroke="#a7f3d0" strokeWidth="0.45" />
                <rect x="84" y="16" width="13" height="30" fill="none" stroke="#a7f3d0" strokeWidth="0.45" />
              </svg>

              {/* Moving Home Dots */}
              {matchState.homeDots.map((dot) => (
                <div
                  key={`h_${dot.playerId}`}
                  style={{ left: `${dot.x}%`, top: `${dot.y}%`, backgroundColor: homeClub.primaryColor, borderColor: homeClub.secondaryColor }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full border-2 shadow transition-all duration-300 flex items-center justify-center"
                >
                  <span className="text-[7px] font-bold text-white drop-shadow">{dot.label.slice(0, 3)}</span>
                </div>
              ))}

              {/* Moving Away Dots */}
              {matchState.awayDots.map((dot) => (
                <div
                  key={`a_${dot.playerId}`}
                  style={{ left: `${dot.x}%`, top: `${dot.y}%`, backgroundColor: awayClub.primaryColor, borderColor: awayClub.secondaryColor }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full border-2 shadow transition-all duration-300 flex items-center justify-center"
                >
                  <span className="text-[7px] font-bold text-white drop-shadow">{dot.label.slice(0, 3)}</span>
                </div>
              ))}

              {/* Ball */}
              <div
                style={{ left: `${matchState.ballPos.x}%`, top: `${matchState.ballPos.y}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-slate-900 shadow-lg transition-all duration-200"
              />
            </div>

            {/* Live Match Stats Bar */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 grid grid-cols-3 sm:grid-cols-6 gap-3 text-center text-xs tabular-nums">
              <div>
                <div className="text-slate-400">Possession</div>
                <div className="font-bold text-white mt-0.5">
                  {matchState.stats.homePossession}% - {matchState.stats.awayPossession}%
                </div>
              </div>
              <div>
                <div className="text-slate-400">Shots (OT)</div>
                <div className="font-bold text-white mt-0.5">
                  {matchState.stats.homeShots}({matchState.stats.homeShotsOnTarget}) - {matchState.stats.awayShots}({matchState.stats.awayShotsOnTarget})
                </div>
              </div>
              <div>
                <div className="text-slate-400">xG</div>
                <div className="font-bold text-emerald-400 mt-0.5">
                  {matchState.stats.homeXG.toFixed(2)} - {matchState.stats.awayXG.toFixed(2)}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Corners</div>
                <div className="font-bold text-white mt-0.5">
                  {matchState.stats.homeCorners} - {matchState.stats.awayCorners}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Fouls</div>
                <div className="font-bold text-white mt-0.5">
                  {matchState.stats.homeFouls} - {matchState.stats.awayFouls}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Cards (Y/R)</div>
                <div className="font-bold text-amber-300 mt-0.5">
                  {matchState.stats.homeYellows}/{matchState.stats.homeReds} - {matchState.stats.awayYellows}/{matchState.stats.awayReds}
                </div>
              </div>
            </div>

            {/* Live Commentary */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2">
              <div className="text-xs font-semibold text-slate-400">Live Match Commentary</div>
              <div className="space-y-1.5 max-h-44 overflow-y-auto text-xs pr-1">
                {matchState.commentary.map((line, i) => (
                  <div
                    key={`${i}_${line.slice(0, 12)}`}
                    className={`px-2.5 py-1.5 rounded border ${
                      line.includes('GOAL!')
                        ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-200 font-semibold'
                        : line.includes('RED CARD')
                        ? 'bg-rose-950/60 border-rose-500/50 text-rose-200 font-semibold'
                        : 'bg-slate-950/60 border-slate-800/80 text-slate-300'
                    }`}
                  >
                    {line}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Live Touchline Manager Decisions (5 cols) */}
          <div className="xl:col-span-5 space-y-4">
            {/* Live Tactics */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Sliders className="w-4 h-4 text-emerald-400" />
                <span>Touchline Tactical Adjustments</span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div>
                  <label className="block text-slate-400 mb-1">Formation</label>
                  <select
                    value={userTactics.formation}
                    onChange={(e) => handleUserTacticChange('formation', e.target.value as FMFormation)}
                    className="w-full px-2.5 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white"
                  >
                    {FORMATIONS.map((f) => (
                      <option key={f} value={f}>{f}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Mentality</label>
                  <select
                    value={userTactics.mentality}
                    onChange={(e) => handleUserTacticChange('mentality', e.target.value as FMMentality)}
                    className="w-full px-2.5 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white"
                  >
                    {MENTALITIES.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Playing Style</label>
                  <select
                    value={userTactics.playingStyle}
                    onChange={(e) => handleUserTacticChange('playingStyle', e.target.value as FMPlayingStyle)}
                    className="w-full px-2.5 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white"
                  >
                    {STYLES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Pressing</label>
                  <select
                    value={userTactics.pressingIntensity}
                    onChange={(e) =>
                      handleUserTacticChange('pressingIntensity', e.target.value as FMTactics['pressingIntensity'])
                    }
                    className="w-full px-2.5 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white"
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="Gegenpress">Gegenpress</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Live Substitutions (Capped 5 subs / 3 windows) */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-white text-sm">Make Substitution</span>
                <span className="text-slate-400 tabular-nums">
                  Subs: {userSubsUsed}/{matchState.maxSubs} · Windows: {userStoppagesUsed}/{matchState.maxStoppages}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div>
                  <label className="block text-slate-400 mb-1">Player Off</label>
                  <select
                    value={subOutId}
                    onChange={(e) => setSubOutId(e.target.value)}
                    className="w-full px-2.5 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white"
                  >
                    <option value="">Select starter...</option>
                    {userLineupIds
                      .filter((id) => !userRedIds.includes(id))
                      .map((id) => {
                        const p = save.players[id];
                        const stam = Math.round(matchState.playerEnergyMap[id] ?? 80);
                        return (
                          <option key={id} value={id}>
                            {p?.name} ({p?.position} · {stam}% Stam)
                          </option>
                        );
                      })}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1">Player On</label>
                  <select
                    value={subInId}
                    onChange={(e) => setSubInId(e.target.value)}
                    className="w-full px-2.5 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white"
                  >
                    <option value="">Select substitute...</option>
                    {userBenchIds.map((id) => {
                      const p = save.players[id];
                      return (
                        <option key={id} value={id}>
                          {p?.name} ({p?.position} · {p?.overall} OVR)
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              {subNotice && <div className="text-xs text-amber-300">{subNotice}</div>}

              <button
                type="button"
                onClick={handleMakeSub}
                disabled={!subOutId || !subInId || userSubsUsed >= matchState.maxSubs}
                className="w-full py-2 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Confirm Substitution
              </button>
            </div>

            {/* Key Events Feed */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2">
              <div className="text-xs font-semibold text-slate-400">Match Events</div>
              <div className="space-y-1 max-h-40 overflow-y-auto text-xs">
                {matchState.events.filter((e) => e.type === 'goal' || e.type === 'red_card' || e.type === 'yellow_card' || e.type === 'substitution').length === 0 ? (
                  <div className="text-slate-500">No major match events recorded yet.</div>
                ) : (
                  matchState.events
                    .filter((e) => e.type === 'goal' || e.type === 'red_card' || e.type === 'yellow_card' || e.type === 'substitution')
                    .map((ev) => (
                      <div key={ev.id} className="text-slate-300 py-1 border-b border-slate-800/60">
                        {ev.text}
                      </div>
                    ))
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* POST-MATCH FULL REPORT */
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <h3 className="text-xl font-bold text-white">Full-Time Match Report</h3>
              <div className="text-xs text-slate-400">
                {fixture.competitionName} · {homeClub.stadiumName}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onCompleteMatch(matchState)}
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
            >
              Confirm Result &amp; Continue
            </button>
          </div>

          {/* Award Highlights */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4">
              <div className="text-xs text-amber-400 font-semibold flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5" />
                <span>Man of the Match</span>
              </div>
              <div className="text-base font-bold text-white mt-1">
                {motmPlayer?.name || 'Standout Performer'}
              </div>
              <div className="text-xs text-slate-400 tabular-nums">
                Rating {matchState.finalRatings[motmPlayer?.id || ''] || sortedReportPlayers[0]?.rating || 8.0}
              </div>
            </div>

            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4">
              <div className="text-xs text-emerald-400 font-semibold flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5" />
                <span>Tactical Summary</span>
              </div>
              <div className="text-xs text-slate-200 mt-1">
                {homeClub.shortName} ({matchState.homeTactics.formation}, {matchState.homeTactics.playingStyle}) vs{' '}
                {awayClub.shortName} ({matchState.awayTactics.formation}, {matchState.awayTactics.playingStyle}).
              </div>
              <div className="text-xs text-slate-400 mt-1 tabular-nums">
                xG: {matchState.stats.homeXG.toFixed(2)} - {matchState.stats.awayXG.toFixed(2)} · Poss: {matchState.stats.homePossession}% - {matchState.stats.awayPossession}%
              </div>
            </div>

            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-400 font-semibold">Lowest Match Rating</div>
              <div className="text-base font-bold text-white mt-1">
                {worstPerformer?.player?.name || '-'}
              </div>
              <div className="text-xs text-rose-400 tabular-nums">
                Rating {worstPerformer?.rating || '-'} ({worstPerformer?.side})
              </div>
            </div>
          </div>

          {/* Goals & Events + Ratings Table */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-400">Goals, Cards &amp; Substitutions</div>
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 space-y-1.5 max-h-64 overflow-y-auto text-xs">
                {matchState.events.filter((e) => e.type === 'goal' || e.type === 'red_card' || e.type === 'yellow_card' || e.type === 'substitution').length === 0 ? (
                  <div className="text-slate-500">0-0 draw with zero cards or goals.</div>
                ) : (
                  matchState.events
                    .filter((e) => e.type === 'goal' || e.type === 'red_card' || e.type === 'yellow_card' || e.type === 'substitution')
                    .map((ev) => (
                      <div key={ev.id} className="text-slate-200 py-1 border-b border-slate-800/60">
                        {ev.text}
                      </div>
                    ))
                )}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-400">Player Match Ratings</div>
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl overflow-hidden max-h-64 overflow-y-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-900 text-slate-400">
                    <tr>
                      <th className="py-2 px-3">Player</th>
                      <th className="py-2 px-2">Club</th>
                      <th className="py-2 px-2">Pos</th>
                      <th className="py-2 px-3 text-right">Rating</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 tabular-nums">
                    {sortedReportPlayers.map((row) => (
                      <tr key={row.player.id}>
                        <td className="py-1.5 px-3 text-white font-medium">{row.player.name}</td>
                        <td className="py-1.5 px-2 text-slate-400">{row.side}</td>
                        <td className="py-1.5 px-2 text-sky-300 font-mono">{row.player.position}</td>
                        <td className={`py-1.5 px-3 text-right font-bold ${row.rating >= 7.8 ? 'text-emerald-400' : row.rating < 5.9 ? 'text-rose-400' : 'text-amber-300'}`}>
                          {row.rating.toFixed(1)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
