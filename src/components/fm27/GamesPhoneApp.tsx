/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { Gamepad2, Play, RotateCcw, Trophy } from 'lucide-react';
import { UserProfile } from '../../types/game';
import { deleteFMCareerFromStorage, getFMCareerSummary } from '../../utils/fmSaveService';
import { ApexFootballManager27 } from './ApexFootballManager27';
import afm27CoverUrl from '../../assets/images/afm27_game_cover_1797593418314.jpg';

interface GamesPhoneAppProps {
  userProfile?: UserProfile;
  triggerSound?: (type: 'coin' | 'stamp' | 'alert' | 'success') => void;
}

export const GamesPhoneApp: React.FC<GamesPhoneAppProps> = ({ userProfile, triggerSound }) => {
  const accountUid = userProfile?.uid || 'guest_citizen';
  const accountUsername = userProfile?.username || 'Citizen';

  const [refreshTick, setRefreshTick] = useState(0);
  const [imgError, setImgError] = useState(false);
  const [activeLaunchMode, setActiveLaunchMode] = useState<'continue' | 'new' | null>(null);

  const careerSummary = useMemo(
    () => getFMCareerSummary(accountUid),
    [accountUid, refreshTick, activeLaunchMode]
  );

  const handleLaunch = (mode: 'continue' | 'new') => {
    triggerSound?.('success');
    if (mode === 'new' && careerSummary.exists) {
      deleteFMCareerFromStorage(accountUid);
    }
    setActiveLaunchMode(mode);
  };

  if (activeLaunchMode) {
    return (
      <ApexFootballManager27
        accountUid={accountUid}
        accountUsername={accountUsername}
        startMode={activeLaunchMode}
        onExitToPhone={() => {
          setActiveLaunchMode(null);
          setRefreshTick((t) => t + 1);
        }}
      />
    );
  }

  return (
    <div className="space-y-4 text-slate-100">
      {/* Games Library Header */}
      <div className="flex items-center justify-between border-b border-white/10 pb-3">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Gamepad2 className="w-4 h-4 text-emerald-400" />
            <span>Games Library</span>
          </h2>
          <p className="text-[11px] text-zinc-400">
            1 Title Installed · Linked to @{accountUsername}
          </p>
        </div>
      </div>

      {/* Single Featured Playable Title: Apex Football Manager 27 */}
      <div className="rounded-2xl overflow-hidden border border-white/15 bg-slate-950/90 shadow-xl">
        <div className="relative aspect-[16/9] w-full bg-gradient-to-br from-emerald-950 via-slate-900 to-slate-950">
          {!imgError ? (
            <img
              src={afm27CoverUrl}
              alt="Apex Football Manager 27 Stadium Cover"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center">
              <Trophy className="w-10 h-10 text-emerald-400 mb-2" />
              <div className="text-sm font-bold text-white">Apex Football Manager 27</div>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/35 to-transparent" />
          <div className="absolute bottom-3 left-3 right-3">
            <div className="text-[10px] font-semibold text-emerald-300">
              Football Management Simulator · 2026/27 Season
            </div>
            <h3 className="text-lg font-bold text-white leading-tight">
              Apex Football Manager 27
            </h3>
          </div>
        </div>

        <div className="p-4 space-y-3">
          <p className="text-xs text-zinc-300 leading-relaxed">
            Take charge as football manager across Europe&apos;s top leagues. Build tactics, control transfers and club finances, and direct live matchdays from the touchline.
          </p>

          {careerSummary.exists && (
            <div className="rounded-xl bg-emerald-950/40 border border-emerald-500/30 p-3 text-xs space-y-1">
              <div className="font-semibold text-emerald-300">
                Active Career: {careerSummary.clubName}
              </div>
              <div className="text-zinc-300 tabular-nums">
                Manager {careerSummary.managerName} · {careerSummary.seasonLabel} Week {careerSummary.week} · {careerSummary.record}
              </div>
            </div>
          )}

          <div className="space-y-2 pt-1">
            {careerSummary.exists ? (
              <>
                <button
                  type="button"
                  onClick={() => handleLaunch('continue')}
                  className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Continue Career</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleLaunch('new')}
                  className="w-full py-2 px-4 bg-slate-800 hover:bg-slate-700 text-zinc-200 text-xs font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Start New Manager Career</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => handleLaunch('new')}
                className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Play</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
