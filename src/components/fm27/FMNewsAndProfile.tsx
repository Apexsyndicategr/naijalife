/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { Award, Newspaper, Trophy, User } from 'lucide-react';
import { FMNewsArticle, FMSaveState } from '../../types/footballManager';
import { formatMoneyShort } from '../../utils/fmWorldEngine';

interface FMNewsAndProfileProps {
  save: FMSaveState;
  mode: 'news' | 'manager';
}

export const FMNewsAndProfile: React.FC<FMNewsAndProfileProps> = ({ save, mode }) => {
  const [newsCategory, setNewsCategory] = useState<'ALL' | FMNewsArticle['category']>('ALL');
  const userClub = save.clubs[save.userClubId];
  const userLeague = save.leagues.find((l) => l.id === userClub?.leagueId);
  const sym = userLeague?.currencySymbol || '€';

  const filteredNews = useMemo(
    () =>
      newsCategory === 'ALL'
        ? save.news
        : save.news.filter((n) => n.category === newsCategory),
    [save.news, newsCategory]
  );

  if (mode === 'news') {
    const categories: ('ALL' | FMNewsArticle['category'])[] = [
      'ALL',
      'Match Report',
      'Transfers',
      'Injuries',
      'Cup',
      'Board & Jobs',
    ];
    return (
      <div className="space-y-5">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Newspaper className="w-4 h-4 text-emerald-400" />
            <span>Football News Desk</span>
          </h2>
          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setNewsCategory(cat)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  newsCategory === cat
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          {filteredNews.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 text-center text-xs text-slate-400">
              No headlines in this category yet. Simulate matches or transfer activity to generate reports.
            </div>
          ) : (
            filteredNews.map((item) => (
              <article
                key={item.id}
                className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-1.5"
              >
                <div className="text-xs text-slate-400">
                  {item.category} · {item.dateStr}
                </div>
                <h3 className="text-sm sm:text-base font-bold text-white">{item.headline}</h3>
                <p className="text-xs text-slate-300 leading-relaxed">{item.body}</p>
              </article>
            ))
          )}
        </div>
      </div>
    );
  }

  // MANAGER PROFILE VIEW
  const m = save.manager;
  const totalMatches = m.wins + m.draws + m.losses;
  const winRate = totalMatches > 0 ? Math.round((m.wins / totalMatches) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 flex flex-wrap items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-emerald-950 border border-emerald-500/50 flex items-center justify-center">
            <User className="w-8 h-8 text-emerald-400" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-white">{m.name}</h2>
            <div className="text-xs text-slate-400">
              Age {m.age} · {m.nationality} · Managing <strong className="text-white">{userClub?.name}</strong>
            </div>
            <div className="text-xs text-amber-300 mt-1 tabular-nums">
              Contract: {m.contractYearsLeft} yrs remaining ({formatMoneyShort(m.weeklySalaryEur, sym)}/w)
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center tabular-nums">
          <div className="bg-slate-950/70 border border-slate-800 rounded-lg px-4 py-2.5">
            <div className="text-[11px] text-slate-400">Reputation</div>
            <div className="text-lg font-bold text-amber-300">{Math.round(m.reputation)}</div>
          </div>
          <div className="bg-slate-950/70 border border-slate-800 rounded-lg px-4 py-2.5">
            <div className="text-[11px] text-slate-400">Record (W-D-L)</div>
            <div className="text-lg font-bold text-white">{m.wins}-{m.draws}-{m.losses}</div>
          </div>
          <div className="bg-slate-950/70 border border-slate-800 rounded-lg px-4 py-2.5">
            <div className="text-[11px] text-slate-400">Win Rate</div>
            <div className="text-lg font-bold text-emerald-400">{winRate}%</div>
          </div>
          <div className="bg-slate-950/70 border border-slate-800 rounded-lg px-4 py-2.5">
            <div className="text-[11px] text-slate-400">Trophies</div>
            <div className="text-lg font-bold text-white">{m.trophies.length}</div>
          </div>
        </div>
      </div>

      {/* Trophy Cabinet & History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-400" />
            <span>Trophy Cabinet ({m.trophies.length})</span>
          </h3>
          {m.trophies.length === 0 ? (
            <div className="text-xs text-slate-400 py-4">
              No major trophies won yet. Win your domestic league, domestic cup, or a UEFA competition to fill your cabinet.
            </div>
          ) : (
            <div className="space-y-2 text-xs">
              {m.trophies.map((t, i) => (
                <div key={i} className="flex items-center justify-between bg-slate-950/70 border border-slate-800 rounded-lg px-3.5 py-2.5">
                  <div>
                    <div className="font-bold text-white">{t.name}</div>
                    <div className="text-slate-400">{t.clubName}</div>
                  </div>
                  <span className="font-bold text-amber-300 tabular-nums">{t.season}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Award className="w-4 h-4 text-emerald-400" />
            <span>Club Management History</span>
          </h3>
          <div className="space-y-2 text-xs tabular-nums">
            {m.history.map((h, i) => (
              <div key={i} className="bg-slate-950/70 border border-slate-800 rounded-lg p-3 flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-white">{h.clubName}</div>
                  <div className="text-slate-400">
                    {h.leagueName} · {h.startSeason} – {h.endSeason || 'Present'}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-semibold text-white">{h.wins}W-{h.draws}D-{h.losses}L</div>
                  <div className="text-slate-400">{h.matches} matches</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
