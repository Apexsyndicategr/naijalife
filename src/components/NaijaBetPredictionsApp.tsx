/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Trophy, Clock, Award, RefreshCw, CheckCircle2, Shield, Calendar } from 'lucide-react';
import { UserProfile } from '../types/game';
import { getAuthBearerHeaders } from '../services/economyService';
import {
  safeFetchApiJson,
  staticGetPredictions,
  staticSubmitPrediction,
} from '../utils/staticApiFallback';

export interface NaijaBetPredictionsAppProps {
  userProfile?: UserProfile;
  onShowToast?: (msg: string) => void;
  triggerSound?: (type: 'coin' | 'stamp' | 'alert' | 'success') => void;
}

function get8PmWatCountdown(): string {
  const now = new Date();
  const watMs = now.getTime() + 3600 * 1000;
  const wat = new Date(watMs);
  let target = Date.UTC(wat.getUTCFullYear(), wat.getUTCMonth(), wat.getUTCDate(), 20, 0, 0);
  if (watMs >= target) target += 86400 * 1000;
  const diff = Math.max(0, Math.floor((target - watMs) / 1000));
  return `${Math.floor(diff / 3600)}h ${Math.floor((diff % 3600) / 60)}m to 8:00 PM WAT`;
}

function getTodayWatDateStr(): string {
  const wat = new Date(Date.now() + 3600 * 1000);
  return wat.toISOString().slice(0, 10);
}

function buildFallbackFixtures() {
  const d = getTodayWatDateStr();
  return [
    { id: `fix_${d}_0`, league: 'NPFL Premier', homeTeam: 'Enyimba FC', awayTeam: 'Kano Pillars', venue: 'Aba Township Stadium', homeForm: 'W-W-D-W-L', awayForm: 'D-W-L-W-D', homeGoalAvg: '1.8', awayGoalAvg: '1.3', kickoffLabel: `${d} · 4:00 PM WAT`, watMatchDate: d, status: 'UPCOMING' },
    { id: `fix_${d}_1`, league: 'NPFL Premier', homeTeam: 'Remo Stars', awayTeam: 'Shooting Stars (3SC)', venue: 'Ikenne Stadium', homeForm: 'W-D-W-W-W', awayForm: 'L-W-D-W-L', homeGoalAvg: '1.9', awayGoalAvg: '1.2', kickoffLabel: `${d} · 5:30 PM WAT`, watMatchDate: d, status: 'UPCOMING' },
    { id: `fix_${d}_2`, league: 'English Premier League', homeTeam: 'Arsenal', awayTeam: 'Chelsea', venue: 'Emirates Stadium', homeForm: 'W-W-W-D-W', awayForm: 'W-L-W-D-W', homeGoalAvg: '2.1', awayGoalAvg: '1.6', kickoffLabel: `${d} · 6:30 PM WAT`, watMatchDate: d, status: 'UPCOMING' },
    { id: `fix_${d}_3`, league: 'UEFA Champions League', homeTeam: 'Real Madrid', awayTeam: 'Bayern Munich', venue: 'Santiago Bernabeu', homeForm: 'W-D-W-W-W', awayForm: 'W-W-L-W-W', homeGoalAvg: '2.3', awayGoalAvg: '2.1', kickoffLabel: `${d} · 7:45 PM WAT`, watMatchDate: d, status: 'UPCOMING' },
    { id: `fix_${d}_4`, league: 'Canadian MLS', homeTeam: 'Toronto FC', awayTeam: 'CF Montreal', venue: 'BMO Field, Toronto', homeForm: 'D-W-L-W-W', awayForm: 'L-D-W-L-D', homeGoalAvg: '1.5', awayGoalAvg: '1.2', kickoffLabel: `${d} · 7:30 PM WAT`, watMatchDate: d, status: 'UPCOMING' },
  ];
}

const CLUB_PALETTES: Array<[string, string]> = [
  ['#16a34a', '#fde047'],
  ['#2563eb', '#93c5fd'],
  ['#dc2626', '#fca5a5'],
  ['#9333ea', '#e9d5ff'],
  ['#d97706', '#fef08a'],
  ['#0f766e', '#99f6e4'],
];

function TeamCrest({ name }: { name: string }) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  const [primary, accent] = CLUB_PALETTES[hash % CLUB_PALETTES.length];
  const abbr = name
    .replace(/\(.*?\)/g, '')
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 3)
    .toUpperCase();

  return (
    <svg viewBox="0 0 36 40" className="w-7 h-8 shrink-0">
      <path d="M18 2 L33 7 V20 C33 29 25 35 18 38 C11 35 3 29 3 20 V7 Z" fill={primary} stroke={accent} strokeWidth="2" />
      <path d="M18 4 V36" stroke={accent} strokeWidth="1" strokeOpacity="0.35" />
      <text x="18" y="23" textAnchor="middle" fill="#ffffff" fontSize="9.5" fontWeight="900" fontFamily="monospace">
        {abbr}
      </text>
    </svg>
  );
}

export const NaijaBetPredictionsApp: React.FC<NaijaBetPredictionsAppProps> = ({
  userProfile,
  onShowToast,
  triggerSound,
}) => {
  const storageKey = `naijabet_free_preds_${userProfile?.uid || 'guest'}`;
  const fallbackFixtures = useMemo(() => buildFallbackFixtures(), []);

  const [tab, setTab] = useState<'fixtures' | 'history' | 'leaderboard'>('fixtures');
  const [leagueFilter, setLeagueFilter] = useState<string>('ALL');
  const [fixtures, setFixtures] = useState<any[]>(fallbackFixtures);
  const [predictions, setPredictions] = useState<any[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [leaderboard, setLeaderboard] = useState<any[]>([]);
  const [countdown, setCountdown] = useState(get8PmWatCountdown());
  const [syncing, setSyncing] = useState(true);
  const [busy, setBusy] = useState(false);

  const loadPredictions = useCallback(async () => {
    try {
      const headers = await getAuthBearerHeaders();
      const res = await safeFetchApiJson<any>('/api/predictions/state', { headers });
      if (!res.apiAvailable) {
        const localPreds = staticGetPredictions(userProfile);
        setPredictions(localPreds);
        const uname = userProfile?.username || 'you';
        const myPts = localPreds.reduce((s, p) => s + Number(p.pointsAwarded || 0), 0);
        setLeaderboard([
          { username: 'tunde_lekki', points: 45, correct: 4 },
          { username: 'kofi_toronto', points: 35, correct: 3 },
          { username: 'ada_abuja', points: 25, correct: 2 },
          { username: uname, points: myPts, correct: localPreds.filter((p) => (p.pointsAwarded || 0) > 0).length },
        ].sort((a, b) => b.points - a.points));
        return;
      }
      const data = res.data;
      if (res.ok && data?.success) {
        if (Array.isArray(data.fixtures) && data.fixtures.length > 0) {
          setFixtures(data.fixtures);
        }
        const mine = data.myPredictions || data.predictions || [];
        setPredictions(mine);
        try {
          localStorage.setItem(storageKey, JSON.stringify(mine));
        } catch {
          // ignore
        }
        setLeaderboard(data.leaderboard || []);
      }
    } catch {
      const localPreds = staticGetPredictions(userProfile);
      setPredictions(localPreds);
    } finally {
      setSyncing(false);
    }
  }, [storageKey, userProfile]);

  useEffect(() => {
    loadPredictions();
    const timer = window.setInterval(() => setCountdown(get8PmWatCountdown()), 15000);
    return () => window.clearInterval(timer);
  }, [loadPredictions]);

  const handleSubmitPick = async (fixtureId: string, pick: 'HOME_WIN' | 'DRAW' | 'AWAY_WIN') => {
    setBusy(true);
    try {
      const headers = await getAuthBearerHeaders();
      const res = await safeFetchApiJson<any>('/api/predictions/submit', {
        method: 'POST',
        headers,
        body: JSON.stringify({ fixtureId, pick }),
      });
      const data = res.apiAvailable ? res.data : staticSubmitPrediction(userProfile, { fixtureId, pick });
      if ((res.apiAvailable && !res.ok) || !data?.success) {
        onShowToast?.(data?.error || 'Could not lock prediction.');
        triggerSound?.('alert');
        return;
      }
      if (!res.apiAvailable && Array.isArray(data.predictions)) {
        setPredictions(data.predictions);
        try {
          localStorage.setItem(storageKey, JSON.stringify(data.predictions));
        } catch {
          // ignore
        }
      }
      onShowToast?.(`Free virtual prediction saved (${pick.replace('_', ' ')})! Settles at 8:00 PM WAT.`);
      triggerSound?.('success');
      loadPredictions();
    } catch {
      onShowToast?.('Match server unreachable. Try again shortly.');
      triggerSound?.('alert');
    } finally {
      setBusy(false);
    }
  };

  const leagues = useMemo(() => {
    const set = new Set<string>(fixtures.map((f) => f.league));
    return ['ALL', ...Array.from(set)];
  }, [fixtures]);

  const visibleFixtures = fixtures.filter((f) => leagueFilter === 'ALL' || f.league === leagueFilter);
  const myTotalPoints = predictions.reduce((sum, p) => sum + Number(p.pointsAwarded || 0), 0);

  return (
    <div className="space-y-3">
      {/* Free Virtual-Points Header (Zero Money / Zero Gambling) */}
      <div className="p-3.5 rounded-2xl bg-gradient-to-br from-lime-950/90 via-zinc-950 to-black border border-lime-500/40 space-y-1.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-lime-400" />
            <div>
              <h3 className="text-xs font-black text-white">Naija Bet Predictions</h3>
              <p className="text-[10px] text-lime-300 font-mono">Free Virtual Points · No Cash Wagers</p>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded bg-lime-500/20 border border-lime-400/40 text-lime-300 text-[9px] font-mono font-black">
            {myTotalPoints} PTS
          </span>
        </div>
        <div className="p-2 rounded-xl bg-black/50 border border-lime-500/20 flex items-center justify-between text-[10px]">
          <span className="text-zinc-300 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-lime-400" /> 8:00 PM WAT Settlement:
          </span>
          <span className="font-mono font-black text-lime-300">{countdown}</span>
        </div>
        <p className="text-[10px] text-zinc-400 flex items-center gap-1">
          <Shield className="w-3 h-3 text-lime-400 shrink-0" />
          <span>100% free sports prediction league (+10 pts per win, +5 streak bonus). No money spent or wagered.</span>
        </p>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-3 gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800 text-[10px] font-bold">
        {[
          { id: 'fixtures', label: 'Match Schedule' },
          { id: 'history', label: `My Picks (${predictions.length})` },
          { id: 'leaderboard', label: 'Leaderboard' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as any)}
            className={`py-1.5 rounded-lg cursor-pointer ${
              tab === t.id ? 'bg-lime-500 text-black font-black' : 'text-zinc-400 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {syncing && (
        <div className="text-[10px] text-lime-300 font-mono flex items-center justify-end gap-1">
          <RefreshCw className="w-3 h-3 animate-spin" /> Syncing match schedule...
        </div>
      )}

      {tab === 'fixtures' && (
        <div className="space-y-2.5">
          <div className="flex gap-1 overflow-x-auto pb-1">
            {leagues.map((lg) => (
              <button
                key={lg}
                type="button"
                onClick={() => setLeagueFilter(lg)}
                className={`px-2.5 py-1 rounded-lg text-[9px] font-bold shrink-0 cursor-pointer ${
                  leagueFilter === lg ? 'bg-lime-500 text-black font-black' : 'bg-zinc-900 text-zinc-400'
                }`}
              >
                {lg}
              </button>
            ))}
          </div>

          {visibleFixtures.map((f) => {
            const existingPick = predictions.find((p) => p.fixtureId === f.id);
            return (
              <div key={f.id} className="p-3 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-2.5">
                <div className="flex justify-between items-center text-[9px] font-mono text-zinc-400">
                  <span className="text-lime-300 font-bold">{f.league}</span>
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    {f.status === 'SETTLED'
                      ? `Final: ${f.finalScore || f.result || 'Settled'}`
                      : f.kickoffLabel || '8:00 PM WAT'}
                  </span>
                </div>

                {/* Club Crests & Matchup */}
                <div className="flex items-center justify-between gap-2 bg-zinc-900/70 p-2 rounded-xl border border-zinc-800/80">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <TeamCrest name={f.homeTeam} />
                    <div className="min-w-0">
                      <div className="text-[11px] font-black text-white truncate">{f.homeTeam}</div>
                      <div className="text-[9px] font-mono text-zinc-400">
                        Form: {f.homeForm || 'W-D-W-L-W'} · {f.homeGoalAvg || '1.6'} gpg
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono font-black text-zinc-500 px-1">VS</span>
                  <div className="flex items-center gap-2 min-w-0 flex-1 justify-end text-right">
                    <div className="min-w-0">
                      <div className="text-[11px] font-black text-white truncate">{f.awayTeam}</div>
                      <div className="text-[9px] font-mono text-zinc-400">
                        Form: {f.awayForm || 'D-W-L-W-D'} · {f.awayGoalAvg || '1.4'} gpg
                      </div>
                    </div>
                    <TeamCrest name={f.awayTeam} />
                  </div>
                </div>

                {f.venue && <div className="text-[9px] text-zinc-500 font-mono">Venue: {f.venue}</div>}

                {existingPick ? (
                  <div className="p-2 rounded-xl bg-lime-500/15 border border-lime-500/30 text-[11px] font-bold text-lime-200 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-lime-400" />
                      Locked: {existingPick.pick.replace('_', ' ')}
                    </span>
                    <span className="text-[10px] font-mono">
                      {existingPick.status === 'PENDING' ? 'Pending 8PM WAT' : `${existingPick.status} (+${existingPick.pointsAwarded} pts)`}
                    </span>
                  </div>
                ) : f.status === 'UPCOMING' ? (
                  <div className="grid grid-cols-3 gap-1.5 text-[10px]">
                    {(['HOME_WIN', 'DRAW', 'AWAY_WIN'] as const).map((choice) => (
                      <button
                        key={choice}
                        type="button"
                        disabled={busy}
                        onClick={() => handleSubmitPick(f.id, choice)}
                        className="py-1.5 rounded-xl bg-zinc-900 hover:bg-lime-500 hover:text-black border border-zinc-700 font-black text-zinc-200 cursor-pointer transition-colors"
                      >
                        {choice === 'HOME_WIN'
                          ? `${f.homeTeam.split(' ')[0]} Win`
                          : choice === 'AWAY_WIN'
                          ? `${f.awayTeam.split(' ')[0]} Win`
                          : 'Draw'}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {tab === 'history' && (
        <div className="space-y-2">
          {predictions.length === 0 ? (
            <div className="p-6 text-center text-xs text-zinc-500 rounded-2xl bg-zinc-950 border border-zinc-800">
              No free predictions submitted yet. Pick your match winners in Match Schedule!
            </div>
          ) : (
            predictions.map((p) => {
              const fx = fixtures.find((f) => f.id === p.fixtureId);
              return (
                <div key={p.id} className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 flex justify-between items-center text-xs">
                  <div>
                    <div className="font-bold text-white">{fx ? `${fx.homeTeam} vs ${fx.awayTeam}` : p.fixtureId}</div>
                    <div className="text-[10px] text-zinc-400 font-mono">
                      Pick: {p.pick.replace('_', ' ')} · {p.status}
                    </div>
                  </div>
                  <span className="font-mono font-black text-lime-300">+{p.pointsAwarded} pts</span>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'leaderboard' && (
        <div className="space-y-1.5">
          {leaderboard.length === 0 ? (
            <div className="p-6 text-center text-xs text-zinc-500 rounded-2xl bg-zinc-950 border border-zinc-800">
              Leaderboard populates daily once matches settle at 8:00 PM WAT.
            </div>
          ) : (
            leaderboard.map((row, idx) => (
              <div key={row.username} className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 flex justify-between items-center text-xs">
                <span className="font-bold text-white flex items-center gap-2">
                  <Award className="w-4 h-4 text-amber-400" /> #{idx + 1} @{row.username}
                </span>
                <span className="font-mono font-black text-lime-300">
                  {row.points} pts ({row.correct ?? row.correctCount ?? 0} correct)
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
