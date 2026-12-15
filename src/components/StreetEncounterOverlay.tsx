/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  Coins,
  FileCheck2,
  HeartHandshake,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { UserDocument, UserProfile, VehicleAsset } from '../types/game';
import {
  ActiveWorldEncounterNode,
  EncounterChoice,
  EncounterResolutionPayload,
  HawkerWare,
  StreetProgressionState,
} from '../types/streetEncounters';
import {
  calculateActionSuccessChance,
  checkPlayerPoliceCompliance,
  evaluateEncounterAction,
  getStreetRankTitle,
} from '../utils/streetEncounterEngine';
import { createRequestId } from '../services/economyService';
import { getEncounterPinAccent } from './map3d/streetEncounter3D';
import { AgberoChaseMinigame, StreetFootballMinigame } from './map3d/ChaseAndFootballMinigames';

interface StreetEncounterOverlayProps {
  encounter: ActiveWorldEncounterNode;
  progression: StreetProgressionState;
  userProfile: UserProfile;
  ownedVehicles: VehicleAsset[];
  energy: number;
  health: number;
  balanceNGN: number;
  balanceCAD: number;
  isSubmitting?: boolean;
  onResolve: (payload: EncounterResolutionPayload) => Promise<{ ok: boolean; error?: string }>;
  onClose: () => void;
}

export const StreetEncounterOverlay: React.FC<StreetEncounterOverlayProps> = ({
  encounter,
  progression,
  userProfile,
  ownedVehicles,
  energy,
  health,
  balanceNGN,
  balanceCAD,
  isSubmitting = false,
  onResolve,
  onClose,
}) => {
  const [subMode, setSubMode] = useState<'choices' | 'hawker' | 'police_docs' | 'chase' | 'football' | 'result'>(
    'choices'
  );
  const [footballDifficulty, setFootballDifficulty] = useState<1 | 2 | 3>(encounter.difficulty);
  const [bargainDiscountPct, setBargainDiscountPct] = useState<number>(0);
  const [hasBargained, setHasBargained] = useState<boolean>(false);
  const [bargainFeedback, setBargainFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resolution, setResolution] = useState<EncounterResolutionPayload | null>(null);

  const isCanada = encounter.isCanada;
  const accent = getEncounterPinAccent(encounter.category);
  const memory = progression.npcMemories[encounter.npcId];
  const inventory = Array.isArray(userProfile.inventory) ? userProfile.inventory : [];
  const hasAuthorityPass = inventory.some((item) => /authority pass|guild pass/i.test(item));
  const compliance = useMemo(
    () => checkPlayerPoliceCompliance({ userProfile, ownedVehicles }),
    [userProfile, ownedVehicles]
  );

  const formatMoney = (amount: number) =>
    isCanada ? `$${Math.abs(amount).toLocaleString()} CAD` : `₦${Math.abs(amount).toLocaleString()}`;

  const submitResolution = async (payload: EncounterResolutionPayload) => {
    setErrorMsg(null);

    // Client-side affordability guard (server also enforces atomically)
    if (payload.moneyDeltaMajor < 0) {
      const need = Math.abs(payload.moneyDeltaMajor);
      const avail = isCanada ? balanceCAD : balanceNGN;
      if (avail < need) {
        setErrorMsg(
          `Insufficient ${isCanada ? 'CAD' : 'NGN'} balance. Need ${formatMoney(need)} (have ${formatMoney(avail)}).`
        );
        return;
      }
    }

    const res = await onResolve(payload);
    if (!res.ok) {
      setErrorMsg(res.error || 'Unable to complete this street action.');
      return;
    }
    if (payload.actionId === 'leave') {
      onClose();
      return;
    }
    setResolution(payload);
    setSubMode('result');
  };

  const handleChoiceClick = async (choice: EncounterChoice) => {
    setErrorMsg(null);
    if (choice.requiresMinEnergy && energy < choice.requiresMinEnergy) {
      setErrorMsg(`Not enough energy (${energy}/${choice.requiresMinEnergy} needed). Grab a snack or rest first!`);
      return;
    }

    if (choice.opensInspection === 'hawker') {
      setSubMode('hawker');
      return;
    }
    if (choice.opensInspection === 'police_docs') {
      setSubMode('police_docs');
      return;
    }
    if (choice.startsMinigame === 'chase') {
      setSubMode('chase');
      return;
    }
    if (choice.startsMinigame === 'football') {
      const diff: 1 | 2 | 3 =
        choice.id === 'play_football_hard' ? 3 : choice.id === 'play_football_easy' ? 1 : 2;
      setFootballDifficulty(diff);
      setSubMode('football');
      return;
    }

    const payload = evaluateEncounterAction({
      encounter,
      actionId: choice.id,
      progression,
      userProfile,
      ownedVehicles,
      energy,
      requestId: createRequestId('enc'),
    });
    await submitResolution(payload);
  };

  const handleBargainHawker = () => {
    if (hasBargained) return;
    setHasBargained(true);
    const chance = calculateActionSuccessChance({
      mode: 'bargain',
      progression,
      difficulty: 1,
      isCanada,
    });
    if (Math.random() * 100 <= chance) {
      const pct = Math.min(30, 12 + Math.floor((progression.charisma + progression.pidginFluency) / 10));
      setBargainDiscountPct(pct);
      setBargainFeedback(
        isCanada
          ? `Nice charm! ${encounter.npcName} gave you ${pct}% off the cart prices.`
          : `"Oya customer! Because your Pidgin sweet, I drop ${pct}% for you!"`
      );
    } else {
      setBargainDiscountPct(0);
      setBargainFeedback(
        isCanada
          ? `${encounter.npcName} smiled: "Margins are already tight today, prices stay standard."`
          : `${encounter.npcName} laughed: "Market cost high today boss, last price na standard rate!"`
      );
    }
  };

  const handleBuyWare = async (ware: HawkerWare, consumeNow: boolean) => {
    const payload = evaluateEncounterAction({
      encounter,
      actionId: consumeNow ? 'buy_consume_ware' : 'buy_ware',
      progression,
      userProfile,
      ownedVehicles,
      energy,
      selectedWare: ware,
      bargainDiscountPct,
      requestId: createRequestId('enc_buy'),
    });
    await submitResolution(payload);
  };

  const handlePresentDoc = async (doc: UserDocument | null) => {
    const payload = evaluateEncounterAction({
      encounter,
      actionId: 'present_doc',
      progression,
      userProfile,
      ownedVehicles,
      energy,
      selectedDoc: doc,
      requestId: createRequestId('enc_doc'),
    });
    await submitResolution(payload);
  };

  const getChoiceOddsLabel = (choice: EncounterChoice): string | null => {
    if (choice.id === 'sweet_talk') {
      const pct = calculateActionSuccessChance({
        mode: 'sweet_talk',
        progression,
        difficulty: encounter.difficulty,
        isCanada,
      });
      return `~${pct}% success`;
    }
    if (choice.id === 'bluff_pass') {
      if (hasAuthorityPass) return 'Authority Pass Ready (~96%)';
      const pct = calculateActionSuccessChance({
        mode: 'bluff',
        progression,
        difficulty: encounter.difficulty,
        isCanada,
      });
      return `~${pct}% bluff`;
    }
    if (choice.id === 'bargain_fare' || choice.id === 'negotiate_help_fee') {
      const pct = calculateActionSuccessChance({
        mode: choice.id === 'bargain_fare' ? 'bargain' : 'negotiate',
        progression,
        difficulty: encounter.difficulty,
        isCanada,
      });
      return `~${pct}% odds`;
    }
    if (choice.id === 'join_showcase') {
      const pct = calculateActionSuccessChance({
        mode: 'showcase',
        progression,
        difficulty: encounter.difficulty,
        isCanada,
      });
      return `~${pct}% win prize`;
    }
    return null;
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-lg rounded-2xl bg-zinc-950 border border-zinc-800 shadow-2xl overflow-hidden text-white my-auto">
        {/* Top Encounter Header */}
        <div className="px-4 py-3.5 bg-zinc-900 border-b border-zinc-800 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center text-xl shrink-0 border"
              style={{ borderColor: accent.borderHex, backgroundColor: 'rgba(24,24,27,0.95)' }}
            >
              {accent.emoji}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                <span className="text-emerald-400 uppercase tracking-wide">{encounter.npcName}</span>
                <span className="text-zinc-500">·</span>
                <span className="text-zinc-300">{encounter.npcRole}</span>
                {memory && memory.metCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-950 border border-emerald-700/70 text-emerald-300 text-[10px]">
                    {memory.isFriend ? 'Friend' : `Met ${memory.metCount}x`} (Bond {memory.bond})
                  </span>
                )}
              </div>
              <h2 className="text-base font-black text-white leading-snug mt-0.5">{encounter.title}</h2>
              <div className="text-[11px] text-zinc-400 mt-0.5">
                {encounter.zoneLabel} · {encounter.timePeriod} · {encounter.weatherTag}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Leave encounter"
            className="w-9 h-9 rounded-lg bg-zinc-800 hover:bg-zinc-700 flex items-center justify-center text-zinc-300 hover:text-white shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Player Street Stats Strip */}
        <div className="px-4 py-2 bg-zinc-900/50 border-b border-zinc-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-3 text-zinc-300 font-semibold">
            <span>
              Rank: <strong className="text-emerald-300">{getStreetRankTitle(progression.streetReputation, isCanada)}</strong>
            </span>
            <span>Charisma {progression.charisma}</span>
            {!isCanada && <span>Pidgin {progression.pidginFluency}</span>}
          </div>
          <div className="font-bold text-amber-300 tabular-nums">
            {isCanada ? `$${balanceCAD.toLocaleString()} CAD` : `₦${balanceNGN.toLocaleString()}`}
          </div>
        </div>

        {/* Body Content */}
        <div className="p-4 space-y-3.5 max-h-[75vh] overflow-y-auto">
          {errorMsg && (
            <div className="px-3 py-2.5 rounded-xl bg-red-950/90 border border-red-700 text-red-200 text-xs font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* MAIN CHOICES */}
          {subMode === 'choices' && (
            <>
              <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-3.5 space-y-2">
                <p className="text-sm font-semibold text-white leading-relaxed">{encounter.greetingLine}</p>
                <p className="text-xs text-zinc-400 leading-relaxed">{encounter.contextLine}</p>
                {encounter.isSharedWorldEvent && (
                  <div className="pt-1 flex items-center gap-1.5 text-xs font-bold text-purple-300">
                    <Users className="w-3.5 h-3.5" />
                    Shared Live World Event ({encounter.sharedParticipantsCount || 0} citizens joined)
                  </div>
                )}
              </div>

              <div className="space-y-2">
                {encounter.choices.map((choice) => {
                  const odds = getChoiceOddsLabel(choice);
                  const isLeave = choice.style === 'leave';
                  const costVal = isCanada ? choice.costCAD : choice.costNGN;
                  const lowEnergy = Boolean(choice.requiresMinEnergy && energy < choice.requiresMinEnergy);

                  return (
                    <button
                      key={choice.id}
                      type="button"
                      disabled={isSubmitting || lowEnergy}
                      onClick={() => handleChoiceClick(choice)}
                      className={`w-full text-left px-3.5 py-3 rounded-xl border transition-all flex items-center justify-between gap-3 cursor-pointer disabled:opacity-50 ${
                        isLeave
                          ? 'bg-zinc-900/60 hover:bg-zinc-800 border-zinc-800 text-zinc-300'
                          : choice.style === 'primary'
                          ? 'bg-emerald-950/60 hover:bg-emerald-900/70 border-emerald-700/80 text-white'
                          : choice.style === 'action'
                          ? 'bg-sky-950/50 hover:bg-sky-900/60 border-sky-700/70 text-white'
                          : choice.style === 'bluff'
                          ? 'bg-amber-950/50 hover:bg-amber-900/60 border-amber-700/70 text-white'
                          : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-700 text-white'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold flex flex-wrap items-center gap-2">
                          <span>{choice.label}</span>
                          {odds && (
                            <span className="px-1.5 py-0.5 rounded bg-zinc-800 text-emerald-300 text-[10px] font-bold">
                              {odds}
                            </span>
                          )}
                          {lowEnergy && (
                            <span className="text-[10px] font-bold text-red-400">
                              Need {choice.requiresMinEnergy} Energy
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-zinc-400 mt-0.5">{choice.subtitle}</div>
                      </div>
                      {costVal ? (
                        <span className="text-xs font-black text-amber-300 shrink-0 tabular-nums">
                          -{formatMoney(costVal)}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* HAWKER STALL INSPECT & BARGAIN */}
          {subMode === 'hawker' && encounter.hawkerWares && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 bg-zinc-900 border border-zinc-800 rounded-xl p-3">
                <div>
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    <ShoppingBag className="w-4 h-4 text-rose-400" />
                    Inspect & Bargain Tray
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    {bargainFeedback || 'Inspect nutrition or accessories, then bargain once before buying.'}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={hasBargained}
                  onClick={handleBargainHawker}
                  className="px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-zinc-800 disabled:text-zinc-500 text-zinc-950 font-black text-xs shrink-0 cursor-pointer"
                >
                  {hasBargained ? (bargainDiscountPct > 0 ? `-${bargainDiscountPct}% Off` : 'Bargained') : 'Bargain Price'}
                </button>
              </div>

              <div className="space-y-2.5">
                {encounter.hawkerWares.map((ware) => {
                  const base = isCanada ? ware.priceCAD : ware.priceNGN;
                  const finalPrice = Math.max(1, Math.round(base * (1 - bargainDiscountPct / 100)));
                  const isConsumable = ware.hungerBonus > 0 || ware.thirstBonus > 0 || ware.energyBonus > 6;
                  return (
                    <div
                      key={ware.id}
                      className="rounded-xl bg-zinc-900 border border-zinc-800 p-3 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5">
                          <span className="text-2xl leading-none">{ware.emoji}</span>
                          <div>
                            <div className="text-sm font-bold text-white">{ware.name}</div>
                            <div className="text-xs text-zinc-400">{ware.desc}</div>
                            <div className="flex flex-wrap gap-2 mt-1 text-[10px] font-bold text-emerald-300">
                              {ware.hungerBonus > 0 && <span>+{ware.hungerBonus} Hunger</span>}
                              {ware.thirstBonus > 0 && <span>+{ware.thirstBonus} Thirst</span>}
                              {ware.energyBonus > 0 && <span>+{ware.energyBonus} Energy</span>}
                              {ware.happinessBonus > 0 && <span>+{ware.happinessBonus} Mood</span>}
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-sm font-black text-amber-300 tabular-nums">
                            {formatMoney(finalPrice)}
                          </div>
                          {bargainDiscountPct > 0 && (
                            <div className="text-[10px] text-zinc-500 line-through">{formatMoney(base)}</div>
                          )}
                        </div>
                      </div>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => handleBuyWare(ware, false)}
                          className="flex-1 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold border border-zinc-700 cursor-pointer"
                        >
                          Pack to Inventory
                        </button>
                        {isConsumable && (
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => handleBuyWare(ware, true)}
                            className="flex-1 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-black cursor-pointer"
                          >
                            Buy & Enjoy Now
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setSubMode('choices')}
                className="w-full py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-bold text-zinc-300 cursor-pointer"
              >
                ← Back to Options
              </button>
            </div>
          )}

          {/* POLICE DOCUMENT INSPECTION (FAIR VERIFICATION) */}
          {subMode === 'police_docs' && (
            <div className="space-y-3">
              <div className="rounded-xl bg-sky-950/40 border border-sky-800/70 p-3 flex items-start gap-2.5">
                <ShieldCheck className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
                <div className="text-xs text-zinc-200 leading-relaxed">
                  <strong>Fair Patrol Policy:</strong> Valid IDs (NIN Slip, Passport, Police Clearance, or active Permits)
                  always pass verification with zero fine. Registered vehicles on file: <strong>{ownedVehicles.length}</strong>.
                </div>
              </div>

              {compliance.validDocs.length > 0 ? (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-zinc-400 uppercase">Your Official Wallet Documents</div>
                  {compliance.validDocs.map((doc) => (
                    <button
                      key={doc.id}
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => handlePresentDoc(doc)}
                      className="w-full text-left p-3 rounded-xl bg-zinc-900 hover:bg-emerald-950/50 border border-zinc-700 hover:border-emerald-600 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <FileCheck2 className="w-5 h-5 text-emerald-400 shrink-0" />
                        <div>
                          <div className="text-sm font-bold text-white">{doc.title}</div>
                          <div className="text-xs text-zinc-400">
                            {doc.documentNumber} · {doc.status}
                          </div>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-500 text-zinc-950 text-xs font-black">
                        Present
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-3.5 text-xs text-zinc-300 space-y-2">
                  <p>
                    No separate physical document card in folder yet, but your civil status is{' '}
                    <strong>{userProfile.immigrationStatus || 'NIGERIA_RESIDENT'}</strong>.
                  </p>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => handlePresentDoc(null)}
                    className="w-full py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-zinc-950 font-black text-xs cursor-pointer"
                  >
                    Submit Civil Status Verification
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setSubMode('choices')}
                className="w-full py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-bold text-zinc-300 cursor-pointer"
              >
                ← Back
              </button>
            </div>
          )}

          {/* AGBERO STAMINA CHASE MINIGAME */}
          {subMode === 'chase' && (
            <AgberoChaseMinigame
              energy={energy}
              health={health}
              difficulty={encounter.difficulty}
              npcName={encounter.npcName}
              isCanada={isCanada}
              onAbort={() => setSubMode('choices')}
              onComplete={async (won) => {
                const payload = evaluateEncounterAction({
                  encounter,
                  actionId: 'chase_run',
                  progression,
                  userProfile,
                  ownedVehicles,
                  energy,
                  minigameResult: { type: 'chase', won },
                  requestId: createRequestId('enc_chase'),
                });
                await submitResolution(payload);
              }}
            />
          )}

          {/* STREET FOOTBALL MINIGAME */}
          {subMode === 'football' && encounter.footballMatchConfig && (
            <StreetFootballMinigame
              opponentTeam={encounter.footballMatchConfig.opponentTeam}
              venueName={encounter.footballMatchConfig.venueName}
              difficulty={footballDifficulty}
              durationSecs={encounter.footballMatchConfig.durationSecs}
              prizeLabel={
                isCanada
                  ? `$${footballDifficulty === 3 ? 75 : footballDifficulty === 1 ? 25 : 40} CAD Prize`
                  : `₦${(footballDifficulty === 3 ? 22000 : footballDifficulty === 1 ? 7000 : 12000).toLocaleString()} Prize`
              }
              onAbort={() => setSubMode('choices')}
              onComplete={async (res) => {
                const payload = evaluateEncounterAction({
                  encounter,
                  actionId: 'play_football',
                  progression,
                  userProfile,
                  ownedVehicles,
                  energy,
                  minigameResult: {
                    type: 'football',
                    won: res.won,
                    playerScore: res.playerScore,
                    opponentScore: res.opponentScore,
                    difficulty: footballDifficulty,
                  },
                  requestId: createRequestId('enc_fb'),
                });
                await submitResolution(payload);
              }}
            />
          )}

          {/* OUTCOME SUMMARY */}
          {subMode === 'result' && resolution && (
            <div className="space-y-3.5">
              <div className="rounded-xl bg-emerald-950/40 border border-emerald-700/70 p-4 space-y-2">
                <div className="flex items-center gap-2 text-emerald-300 font-black text-base">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <span>{resolution.title}</span>
                </div>
                <p className="text-sm text-zinc-100 leading-relaxed">{resolution.narrative}</p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                {resolution.moneyDeltaMajor !== 0 && (
                  <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-2.5 flex items-center gap-2">
                    <Coins className="w-4 h-4 text-amber-400 shrink-0" />
                    <div>
                      <div className="text-zinc-400 text-[10px]">Central Wallet</div>
                      <div
                        className={`font-black ${
                          resolution.moneyDeltaMajor > 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {resolution.moneyDeltaMajor > 0 ? '+' : '-'}
                        {formatMoney(resolution.moneyDeltaMajor)}
                      </div>
                    </div>
                  </div>
                )}

                {resolution.streetEffects.reputationDelta ? (
                  <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-2.5 flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div>
                      <div className="text-zinc-400 text-[10px]">Street Reputation</div>
                      <div className="font-black text-emerald-300">
                        +{resolution.streetEffects.reputationDelta} Rep
                      </div>
                    </div>
                  </div>
                ) : null}

                {(resolution.streetEffects.charismaDelta || resolution.streetEffects.pidginDelta) ? (
                  <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-2.5 flex items-center gap-2">
                    <BadgeCheck className="w-4 h-4 text-sky-400 shrink-0" />
                    <div>
                      <div className="text-zinc-400 text-[10px]">Street Skills</div>
                      <div className="font-black text-sky-300">
                        {resolution.streetEffects.charismaDelta
                          ? `+${resolution.streetEffects.charismaDelta} Charisma `
                          : ''}
                        {resolution.streetEffects.pidginDelta
                          ? `+${resolution.streetEffects.pidginDelta} Pidgin`
                          : ''}
                      </div>
                    </div>
                  </div>
                ) : null}

                {resolution.streetEffects.bondDelta ? (
                  <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-2.5 flex items-center gap-2">
                    <HeartHandshake className="w-4 h-4 text-pink-400 shrink-0" />
                    <div>
                      <div className="text-zinc-400 text-[10px]">{resolution.npcName} Bond</div>
                      <div className="font-black text-pink-300">
                        {resolution.streetEffects.bondDelta > 0 ? '+' : ''}
                        {resolution.streetEffects.bondDelta} Bond
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-sm cursor-pointer"
              >
                Back to City Map
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
