/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { RefreshCw, Shield, Sliders, Sparkles, UserCheck, Users } from 'lucide-react';
import { autoPickClubLineup, FORMATION_SLOTS } from '../../data/fmPlayerCatalog';
import {
  FMClub,
  FMFormation,
  FMMentality,
  FMPlayer,
  FMPlayingStyle,
  FMSaveState,
  FMTactics,
} from '../../types/footballManager';
import { computeTeamTacticalProfile } from '../../utils/fmMatchEngine';
import { formatMoneyShort } from '../../utils/fmWorldEngine';

interface FMSquadAndTacticsProps {
  save: FMSaveState;
  mode: 'squad' | 'tactics';
  onUpdateClub: (updater: (club: FMClub, players: Record<string, FMPlayer>) => void) => void;
  onShowNotice: (msg: string) => void;
}

const FORMATIONS: FMFormation[] = ['4-3-3', '4-2-3-1', '4-4-2', '3-5-2', '3-4-3', '4-1-4-1', '5-3-2'];
const MENTALITIES: FMMentality[] = ['Very Defensive', 'Defensive', 'Balanced', 'Attacking', 'Very Attacking'];
const STYLES: FMPlayingStyle[] = ['Possession', 'Counter-Attack', 'High Press', 'Low Block', 'Direct', 'Balanced'];

export const FMSquadAndTactics: React.FC<FMSquadAndTacticsProps> = ({
  save,
  mode,
  onUpdateClub,
  onShowNotice,
}) => {
  const club = save.clubs[save.userClubId];
  const league = save.leagues.find((l) => l.id === club.leagueId);
  const sym = league?.currencySymbol || '€';

  const squadPlayers = useMemo(
    () =>
      Object.values(save.players)
        .filter((p) => p.clubId === club.id)
        .sort((a, b) => b.overall - a.overall),
    [save.players, club.id]
  );

  const [selectedSwapId, setSelectedSwapId] = useState<string | null>(null);
  const [inspectPlayerId, setInspectPlayerId] = useState<string | null>(null);
  const [dragPlayerId, setDragPlayerId] = useState<string | null>(null);

  const slots = FORMATION_SLOTS[club.tactics.formation];

  const tacticalStrength = useMemo(
    () => computeTeamTacticalProfile(club.startingXI, save.players, club.tactics, {}, [], true),
    [club.startingXI, save.players, club.tactics]
  );

  const executeSwap = (idA: string, idB: string) => {
    if (!idA || !idB || idA === idB) {
      setSelectedSwapId(null);
      return;
    }
    const pA = save.players[idA];
    const pB = save.players[idB];
    if (pA?.injury || pB?.injury) {
      const targetInBenchOrXI = club.startingXI.includes(idB) || club.bench.includes(idB);
      if ((pA?.injury && targetInBenchOrXI) || (pB?.injury && (club.startingXI.includes(idA) || club.bench.includes(idA)))) {
        onShowNotice('Injured players cannot be placed in the active matchday XI or bench.');
        setSelectedSwapId(null);
        return;
      }
    }

    onUpdateClub((draftClub) => {
      const xi = [...draftClub.startingXI];
      const bench = [...draftClub.bench];
      const idxAXi = xi.indexOf(idA);
      const idxBXi = xi.indexOf(idB);
      const idxABench = bench.indexOf(idA);
      const idxBBench = bench.indexOf(idB);

      // Clean swap across XI, Bench, and Reserves with strict uniqueness
      if (idxAXi >= 0 && idxBXi >= 0) {
        [xi[idxAXi], xi[idxBXi]] = [xi[idxBXi], xi[idxAXi]];
      } else if (idxABench >= 0 && idxBBench >= 0) {
        [bench[idxABench], bench[idxBBench]] = [bench[idxBBench], bench[idxABench]];
      } else if (idxAXi >= 0 && idxBBench >= 0) {
        xi[idxAXi] = idB;
        bench[idxBBench] = idA;
      } else if (idxABench >= 0 && idxBXi >= 0) {
        bench[idxABench] = idB;
        xi[idxBXi] = idA;
      } else if (idxAXi >= 0 && idxBXi < 0 && idxBBench < 0) {
        xi[idxAXi] = idB;
      } else if (idxBXi >= 0 && idxAXi < 0 && idxABench < 0) {
        xi[idxBXi] = idA;
      } else if (idxABench >= 0 && idxBXi < 0 && idxBBench < 0) {
        bench[idxABench] = idB;
      } else if (idxBBench >= 0 && idxAXi < 0 && idxABench < 0) {
        bench[idxBBench] = idA;
      }

      // Guarantee zero duplicates
      const seen = new Set<string>();
      draftClub.startingXI = xi.filter((id) => {
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
      });
      draftClub.bench = bench.filter((id) => {
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
      });
    });

    setSelectedSwapId(null);
    setDragPlayerId(null);
  };

  const handlePlayerClickForSwap = (pid: string) => {
    if (!selectedSwapId) {
      setSelectedSwapId(pid);
    } else if (selectedSwapId === pid) {
      setSelectedSwapId(null);
    } else {
      executeSwap(selectedSwapId, pid);
    }
  };

  const handleAutoPick = () => {
    onUpdateClub((draftClub, allPlayers) => {
      const myPlayers = Object.values(allPlayers).filter((p) => p.clubId === draftClub.id);
      const picked = autoPickClubLineup(draftClub, myPlayers);
      draftClub.startingXI = picked.startingXI;
      draftClub.bench = picked.bench;
      draftClub.captainId = picked.captainId;
      draftClub.viceCaptainId = picked.viceCaptainId;
      draftClub.penaltyTakerId = picked.penaltyTakerId;
      draftClub.freeKickTakerId = picked.freeKickTakerId;
      draftClub.cornerTakerId = picked.cornerTakerId;
    });
    onShowNotice('Auto-picked strongest available XI and matchday bench.');
  };

  const handleRestTired = () => {
    onUpdateClub((draftClub, allPlayers) => {
      const myHealthy = Object.values(allPlayers)
        .filter((p) => p.clubId === draftClub.id && !p.injury)
        .sort((a, b) => b.fitness + b.overall - (a.fitness + a.overall));
      const xi: string[] = [];
      for (const slot of FORMATION_SLOTS[draftClub.tactics.formation]) {
        const match = myHealthy.find((p) => !xi.includes(p.id) && p.fitness >= 80 && p.position === slot.label);
        const fallback =
          match ||
          myHealthy.find((p) => !xi.includes(p.id) && (slot.group === 'GK' ? p.position === 'GK' : p.position !== 'GK'));
        if (fallback) xi.push(fallback.id);
      }
      draftClub.startingXI = xi.slice(0, 11);
      draftClub.bench = myHealthy
        .filter((p) => !draftClub.startingXI.includes(p.id))
        .slice(0, 7)
        .map((p) => p.id);
    });
    onShowNotice('Rotated low-fitness players and prioritized rested squad members.');
  };

  const updateTactic = <K extends keyof FMTactics>(key: K, value: FMTactics[K]) => {
    onUpdateClub((draftClub) => {
      draftClub.tactics = { ...draftClub.tactics, [key]: value };
    });
  };

  const reserves = squadPlayers.filter((p) => !club.startingXI.includes(p.id) && !club.bench.includes(p.id));
  const inspectedPlayer = inspectPlayerId ? save.players[inspectPlayerId] : null;

  return (
    <div className="space-y-6">
      {/* Top Action Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900 border border-slate-800 rounded-xl p-4">
        <div>
          <h2 className="text-lg font-bold text-white">
            {mode === 'squad' ? `${club.name} Squad & Matchday XI` : `${club.name} Tactical Board`}
          </h2>
          <div className="text-xs text-slate-400 tabular-nums">
            {squadPlayers.length} verified players · XI Attack {tacticalStrength.attack.toFixed(1)} · Midfield {tacticalStrength.midfield.toFixed(1)} · Defense {tacticalStrength.defense.toFixed(1)}
          </div>
          {club.incompleteSquadFlag && (
            <div className="text-[11px] text-amber-300 mt-1">
              Note: Verified first-team squad is incomplete — no fictional players were added.
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleAutoPick}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Auto-Pick Best XI</span>
          </button>
          <button
            type="button"
            onClick={handleRestTired}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Rotate / Rest Tired</span>
          </button>
        </div>
      </div>

      {/* Main Split: Tactical Pitch + Right Panel (Tactics or Bench/Roles) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Interactive Formation Pitch (7 cols) */}
        <div className="xl:col-span-7 bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-semibold text-slate-300">
              Formation: <span className="text-emerald-400">{club.tactics.formation}</span> · Click or drag any two players to swap
            </div>
            {selectedSwapId && (
              <button
                type="button"
                onClick={() => setSelectedSwapId(null)}
                className="text-xs font-semibold text-amber-400 hover:text-amber-300 cursor-pointer"
              >
                Cancel swap ({save.players[selectedSwapId]?.name})
              </button>
            )}
          </div>

          {/* Football Pitch Visualization */}
          <div className="relative w-full aspect-[16/10] rounded-xl overflow-hidden border border-emerald-800/70 bg-gradient-to-b from-emerald-950 via-emerald-900 to-emerald-950 select-none">
            {/* Pitch markings SVG */}
            <svg viewBox="0 0 100 62" className="absolute inset-0 w-full h-full opacity-35 pointer-events-none">
              <rect x="3" y="3" width="94" height="56" fill="none" stroke="#a7f3d0" strokeWidth="0.4" />
              <line x1="50" y1="3" x2="50" y2="59" stroke="#a7f3d0" strokeWidth="0.4" />
              <circle cx="50" cy="31" r="8" fill="none" stroke="#a7f3d0" strokeWidth="0.4" />
              <rect x="3" y="16" width="13" height="30" fill="none" stroke="#a7f3d0" strokeWidth="0.4" />
              <rect x="84" y="16" width="13" height="30" fill="none" stroke="#a7f3d0" strokeWidth="0.4" />
              <rect x="3" y="23" width="5" height="16" fill="none" stroke="#a7f3d0" strokeWidth="0.4" />
              <rect x="92" y="23" width="5" height="16" fill="none" stroke="#a7f3d0" strokeWidth="0.4" />
            </svg>

            {/* 11 Starter Nodes */}
            {slots.map((slot, idx) => {
              const pid = club.startingXI[idx];
              const p = pid ? save.players[pid] : undefined;
              const isSelected = pid && selectedSwapId === pid;
              const isCaptain = pid && club.captainId === pid;
              return (
                <div
                  key={`${slot.label}_${idx}`}
                  style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                >
                  <button
                    type="button"
                    draggable={Boolean(pid)}
                    onDragStart={() => pid && setDragPlayerId(pid)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragPlayerId && pid) executeSwap(dragPlayerId, pid);
                    }}
                    onClick={() => pid && handlePlayerClickForSwap(pid)}
                    className={`w-11 h-11 rounded-full flex flex-col items-center justify-center border-2 transition-transform cursor-pointer shadow-lg ${
                      isSelected
                        ? 'scale-110 ring-2 ring-amber-400 border-amber-300 bg-amber-500 text-slate-950'
                        : 'hover:scale-105'
                    }`}
                    style={
                      !isSelected
                        ? {
                            backgroundColor: slot.group === 'GK' ? '#0f172a' : club.primaryColor,
                            color: slot.group === 'GK' ? '#fde047' : club.secondaryColor,
                            borderColor: '#e2e8f0',
                          }
                        : undefined
                    }
                    title={p ? `${p.name} (${p.position} · ${p.overall} OVR · ${p.fitness}% Fit)` : slot.label}
                  >
                    <span className="text-xs font-bold leading-none tabular-nums">
                      {p ? p.overall : '--'}
                    </span>
                    <span className="text-[9px] font-semibold opacity-90">{slot.label}</span>
                  </button>
                  <span className="mt-1 px-1.5 py-0.5 rounded bg-slate-950/85 text-[10px] font-semibold text-white whitespace-nowrap max-w-[92px] truncate border border-slate-800">
                    {isCaptain ? '(C) ' : ''}
                    {p ? p.name.split(' ').slice(-1)[0] : 'Empty'}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Bench Slots */}
          <div className="pt-2 border-t border-slate-800">
            <div className="text-xs font-semibold text-slate-400 mb-2">
              Matchday Substitutes ({club.bench.length}/7)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
              {club.bench.map((pid) => {
                const p = save.players[pid];
                if (!p) return null;
                const isSel = selectedSwapId === pid;
                return (
                  <button
                    key={pid}
                    type="button"
                    draggable
                    onDragStart={() => setDragPlayerId(pid)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => dragPlayerId && executeSwap(dragPlayerId, pid)}
                    onClick={() => handlePlayerClickForSwap(pid)}
                    className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                      isSel
                        ? 'bg-amber-500/20 border-amber-400'
                        : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono">
                      <span className="text-emerald-400 font-bold">{p.position}</span>
                      <span className="text-amber-300 font-bold tabular-nums">{p.overall}</span>
                    </div>
                    <div className="text-xs font-semibold text-white truncate mt-0.5">
                      {p.name.split(' ').slice(-1)[0]}
                    </div>
                    <div className="text-[10px] text-slate-400 tabular-nums">Fit {p.fitness}%</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column (5 cols): Tactics Sliders or Leadership/Roles */}
        <div className="xl:col-span-5 space-y-5">
          {mode === 'tactics' ? (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Sliders className="w-4 h-4 text-emerald-400" />
                <span>Tactical Instructions</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-slate-400 mb-1">Formation</label>
                  <select
                    value={club.tactics.formation}
                    onChange={(e) => updateTactic('formation', e.target.value as FMFormation)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white"
                  >
                    {FORMATIONS.map((f) => (
                      <option key={f} value={f}>{f}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1">Mentality</label>
                  <select
                    value={club.tactics.mentality}
                    onChange={(e) => updateTactic('mentality', e.target.value as FMMentality)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white"
                  >
                    {MENTALITIES.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1">Playing Style</label>
                  <select
                    value={club.tactics.playingStyle}
                    onChange={(e) => updateTactic('playingStyle', e.target.value as FMPlayingStyle)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white"
                  >
                    {STYLES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1">Build-Up Approach</label>
                  <select
                    value={club.tactics.buildUpApproach}
                    onChange={(e) => updateTactic('buildUpApproach', e.target.value as FMTactics['buildUpApproach'])}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white"
                  >
                    <option value="Patient">Patient</option>
                    <option value="Mixed">Mixed</option>
                    <option value="Fast">Fast</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1">Defensive Line</label>
                  <select
                    value={club.tactics.defensiveLine}
                    onChange={(e) => updateTactic('defensiveLine', e.target.value as FMTactics['defensiveLine'])}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white"
                  >
                    <option value="Deep">Deep</option>
                    <option value="Standard">Standard</option>
                    <option value="High">High</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1">Pressing Intensity</label>
                  <select
                    value={club.tactics.pressingIntensity}
                    onChange={(e) => updateTactic('pressingIntensity', e.target.value as FMTactics['pressingIntensity'])}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white"
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="Gegenpress">Gegenpress</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1">Width</label>
                  <select
                    value={club.tactics.width}
                    onChange={(e) => updateTactic('width', e.target.value as FMTactics['width'])}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white"
                  >
                    <option value="Narrow">Narrow</option>
                    <option value="Balanced">Balanced</option>
                    <option value="Wide">Wide</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1">Passing Style</label>
                  <select
                    value={club.tactics.passingStyle}
                    onChange={(e) => updateTactic('passingStyle', e.target.value as FMTactics['passingStyle'])}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white"
                  >
                    <option value="Short">Short</option>
                    <option value="Mixed">Mixed</option>
                    <option value="Direct">Direct</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1">Attacking Focus</label>
                  <select
                    value={club.tactics.attackingInstructions}
                    onChange={(e) => updateTactic('attackingInstructions', e.target.value as FMTactics['attackingInstructions'])}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white"
                  >
                    <option value="Balanced">Balanced</option>
                    <option value="Work Ball Into Box">Work Ball Into Box</option>
                    <option value="Overlap Wings">Overlap Wings</option>
                    <option value="Shoot On Sight">Shoot On Sight</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1">Defensive Instructions</label>
                  <select
                    value={club.tactics.defensiveInstructions}
                    onChange={(e) => updateTactic('defensiveInstructions', e.target.value as FMTactics['defensiveInstructions'])}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white"
                  >
                    <option value="Balanced">Balanced</option>
                    <option value="Stay On Feet">Stay On Feet</option>
                    <option value="Aggressive Tackling">Aggressive Tackling</option>
                    <option value="Zonal Marking">Zonal Marking</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1">Set-Piece Strategy</label>
                  <select
                    value={club.tactics.setPieceStrategy}
                    onChange={(e) => updateTactic('setPieceStrategy', e.target.value as FMTactics['setPieceStrategy'])}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white"
                  >
                    <option value="Zonal">Zonal</option>
                    <option value="Man-to-Man">Man-to-Man</option>
                    <option value="Counter Threat">Counter Threat</option>
                  </select>
                </div>

                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => updateTactic('counterAttack', !club.tactics.counterAttack)}
                    className={`w-full py-2 px-3 rounded-lg font-semibold text-xs border transition-colors cursor-pointer ${
                      club.tactics.counterAttack
                        ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                        : 'bg-slate-950 border-slate-700 text-slate-400'
                    }`}
                  >
                    Counter-Attack: {club.tactics.counterAttack ? 'Enabled' : 'Disabled'}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <UserCheck className="w-4 h-4 text-emerald-400" />
                <span>Roles & Set-Piece Takers</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {(
                  [
                    ['captainId', 'Captain'],
                    ['viceCaptainId', 'Vice-Captain'],
                    ['penaltyTakerId', 'Penalty Taker'],
                    ['freeKickTakerId', 'Free Kick Taker'],
                    ['cornerTakerId', 'Corner Taker'],
                  ] as [keyof FMClub, string][]
                ).map(([field, label]) => (
                  <div key={field}>
                    <label className="block text-slate-400 mb-1">{label}</label>
                    <select
                      value={(club[field] as string) || ''}
                      onChange={(e) =>
                        onUpdateClub((draft) => {
                          (draft as any)[field] = e.target.value || null;
                        })
                      }
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white"
                    >
                      {squadPlayers.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.position} · {p.overall})
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-slate-800">
                <div className="text-xs font-semibold text-slate-400 mb-2">
                  Reserves ({reserves.length})
                </div>
                <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                  {reserves.map((p) => {
                    const isSel = selectedSwapId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handlePlayerClickForSwap(p.id)}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border text-xs transition-colors cursor-pointer ${
                          isSel
                            ? 'bg-amber-500/20 border-amber-400'
                            : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono font-bold text-slate-400 w-7">{p.position}</span>
                          <span className="text-white font-medium truncate">{p.name}</span>
                          {p.injury && (
                            <span className="text-rose-400 font-semibold">
                              INJ ({p.injury.weeksRemaining}w)
                            </span>
                          )}
                        </div>
                        <span className="tabular-nums font-bold text-amber-300">{p.overall}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Inspected Player Attribute Card */}
          {inspectedPlayer && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-white">
                    {inspectedPlayer.shirtNumber ? `#${inspectedPlayer.shirtNumber} ` : ''}
                    {inspectedPlayer.name}
                  </h3>
                  <div className="text-xs text-slate-400">
                    {inspectedPlayer.position} · Age {inspectedPlayer.age}
                    {inspectedPlayer.dateOfBirth ? ` (${inspectedPlayer.dateOfBirth})` : ''} · {inspectedPlayer.nationality}
                    {inspectedPlayer.isAcademyRegen
                      ? ' · Fictional Academy Regen'
                      : inspectedPlayer.isFictionalFallback
                      ? ' · Fictional Player'
                      : ' · Verified Real Player'}
                  </div>
                  {inspectedPlayer.loan?.parentClubName && (
                    <div className="text-[11px] text-sky-300 mt-0.5">
                      On loan from {inspectedPlayer.loan.parentClubName}
                    </div>
                  )}
                </div>
                <div className="text-right tabular-nums">
                  <div className="text-xl font-bold text-emerald-400">{inspectedPlayer.overall} OVR</div>
                  <div className="text-[10px] text-slate-400">Est. Game Rating · {inspectedPlayer.potential} POT</div>
                </div>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center text-xs tabular-nums">
                {(inspectedPlayer.position === 'GK'
                  ? [
                      ['DIV', inspectedPlayer.gkStats.diving],
                      ['HAN', inspectedPlayer.gkStats.handling],
                      ['KIC', inspectedPlayer.gkStats.kicking],
                      ['REF', inspectedPlayer.gkStats.reflexes],
                      ['POS', inspectedPlayer.gkStats.positioning],
                      ['PHY', inspectedPlayer.stats.physicality],
                    ]
                  : [
                      ['PAC', inspectedPlayer.stats.pace],
                      ['SHO', inspectedPlayer.stats.shooting],
                      ['PAS', inspectedPlayer.stats.passing],
                      ['DRI', inspectedPlayer.stats.dribbling],
                      ['DEF', inspectedPlayer.stats.defending],
                      ['PHY', inspectedPlayer.stats.physicality],
                    ]
                ).map(([lbl, val]) => (
                  <div key={String(lbl)} className="bg-slate-950 border border-slate-800 rounded-lg py-2">
                    <div className="text-[10px] text-slate-400">{lbl}</div>
                    <div className="font-bold text-white text-sm">{val}</div>
                  </div>
                ))}
              </div>

              {inspectedPlayer.realWorldStats && (
                <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3 text-xs space-y-1">
                  <div className="text-[10px] uppercase tracking-wide text-emerald-400 font-semibold">
                    Verified Real-World {inspectedPlayer.realWorldStats.season} Stats
                  </div>
                  <div className="flex flex-wrap gap-4 tabular-nums text-slate-200">
                    <span>Apps: <strong>{inspectedPlayer.realWorldStats.apps}</strong></span>
                    {inspectedPlayer.position === 'GK' ? (
                      <span>Saves: <strong>{inspectedPlayer.realWorldStats.saves}</strong></span>
                    ) : (
                      <>
                        <span>Goals: <strong>{inspectedPlayer.realWorldStats.goals}</strong></span>
                        <span>Assists: <strong>{inspectedPlayer.realWorldStats.assists}</strong></span>
                        <span>SOT: <strong>{inspectedPlayer.realWorldStats.shotsOnTarget}</strong></span>
                      </>
                    )}
                    <span>YC: <strong>{inspectedPlayer.realWorldStats.yellowCards}</strong></span>
                    <span>RC: <strong>{inspectedPlayer.realWorldStats.redCards}</strong></span>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300 pt-2 border-t border-slate-800">
                <span>Value: <strong className="text-white">{formatMoneyShort(inspectedPlayer.marketValueEur, sym)}</strong></span>
                <span>Wage: <strong className="text-white">{formatMoneyShort(inspectedPlayer.weeklyWageEur, sym)}/w</strong></span>
                <span>Contract: <strong className="text-white">{inspectedPlayer.contractYears} yrs ({inspectedPlayer.contractExpiryYear})</strong></span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Full Squad Roster Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Users className="w-4 h-4 text-emerald-400" />
            <span>Full First-Team &amp; Reserves Roster</span>
          </div>
          <span className="text-xs text-slate-400">Click any row to inspect full attributes</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/70 text-slate-400 border-b border-slate-800">
              <tr>
                <th className="py-2.5 px-3">Unit</th>
                <th className="py-2.5 px-3">Player</th>
                <th className="py-2.5 px-2">Pos</th>
                <th className="py-2.5 px-2 text-right">Age</th>
                <th className="py-2.5 px-2 text-right">OVR</th>
                <th className="py-2.5 px-2 text-right">POT</th>
                <th className="py-2.5 px-2 text-right">Fit</th>
                <th className="py-2.5 px-2 text-right">Morale</th>
                <th className="py-2.5 px-2">Form</th>
                <th className="py-2.5 px-2 text-right">Apps</th>
                <th className="py-2.5 px-2 text-right">G</th>
                <th className="py-2.5 px-2 text-right">A</th>
                <th className="py-2.5 px-2 text-right">Avg</th>
                <th className="py-2.5 px-3 text-right">Value</th>
                <th className="py-2.5 px-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 tabular-nums">
              {squadPlayers.map((p) => {
                const inXI = club.startingXI.includes(p.id);
                const inBench = club.bench.includes(p.id);
                const avg =
                  p.seasonStats.ratedApps > 0
                    ? (p.seasonStats.ratingSum / p.seasonStats.ratedApps).toFixed(1)
                    : '-';
                return (
                  <tr
                    key={p.id}
                    onClick={() => setInspectPlayerId(p.id)}
                    className={`hover:bg-slate-800/60 cursor-pointer transition-colors ${
                      inspectPlayerId === p.id ? 'bg-slate-800/80' : ''
                    }`}
                  >
                    <td className="py-2.5 px-3 font-semibold whitespace-nowrap">
                      {inXI ? (
                        <span className="text-emerald-400">XI</span>
                      ) : inBench ? (
                        <span className="text-amber-300">SUB</span>
                      ) : (
                        <span className="text-slate-500">RES</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-white whitespace-nowrap">
                      {p.shirtNumber ? <span className="text-slate-500 font-mono mr-1.5">#{p.shirtNumber}</span> : null}
                      {p.name}
                      {club.captainId === p.id ? ' (C)' : ''}
                      {p.loan?.parentClubName ? ' (L)' : ''}
                      {p.isAcademyRegen ? ' · Regen' : ''}
                    </td>
                    <td className="py-2.5 px-2 font-mono text-sky-300">{p.position}</td>
                    <td className="py-2.5 px-2 text-right text-slate-300">{p.age}</td>
                    <td className="py-2.5 px-2 text-right font-bold text-white">{p.overall}</td>
                    <td className="py-2.5 px-2 text-right text-amber-300">{p.potential}</td>
                    <td className={`py-2.5 px-2 text-right ${p.fitness < 75 ? 'text-rose-400' : 'text-emerald-400'}`}>
                      {p.fitness}%
                    </td>
                    <td className="py-2.5 px-2 text-right text-slate-300">{p.morale}%</td>
                    <td className="py-2.5 px-2 text-slate-300 whitespace-nowrap">{p.form}</td>
                    <td className="py-2.5 px-2 text-right text-slate-300">{p.seasonStats.apps}</td>
                    <td className="py-2.5 px-2 text-right text-white font-semibold">{p.seasonStats.goals}</td>
                    <td className="py-2.5 px-2 text-right text-slate-300">{p.seasonStats.assists}</td>
                    <td className="py-2.5 px-2 text-right text-amber-300">{avg}</td>
                    <td className="py-2.5 px-3 text-right text-slate-300 whitespace-nowrap">
                      {formatMoneyShort(p.marketValueEur, sym)}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      {p.injury ? (
                        <span className="text-rose-400 font-semibold">
                          Inj {p.injury.weeksRemaining}w
                        </span>
                      ) : p.isTransferListed ? (
                        <span className="text-amber-300">Transfer Listed</span>
                      ) : (
                        <span className="text-slate-400">{p.roleStatus}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
