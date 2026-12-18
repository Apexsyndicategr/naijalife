/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { ArrowRightLeft, Briefcase, Building2, Check, Search, Wallet, X } from 'lucide-react';
import { FMPlayer, FMPosition, FMSaveState } from '../../types/footballManager';
import {
  finalizePlayerTransferContract,
  formatMoneyShort,
  respondToIncomingOffer,
  submitTransferBid,
  switchManagerClub,
} from '../../utils/fmWorldEngine';

interface FMTransfersAndClubProps {
  save: FMSaveState;
  mode: 'transfers' | 'club';
  onReplaceSave: (next: FMSaveState) => void;
  onShowNotice: (msg: string) => void;
}

const POS_OPTIONS: ('ALL' | FMPosition)[] = [
  'ALL',
  'GK',
  'CB',
  'LB',
  'RB',
  'CDM',
  'CM',
  'CAM',
  'LW',
  'RW',
  'ST',
  'CF',
];

export const FMTransfersAndClub: React.FC<FMTransfersAndClubProps> = ({
  save,
  mode,
  onReplaceSave,
  onShowNotice,
}) => {
  const userClub = save.clubs[save.userClubId];
  const userLeague = save.leagues.find((l) => l.id === userClub?.leagueId);
  const sym = userLeague?.currencySymbol || '€';

  // Transfer search state
  const [searchText, setSearchText] = useState('');
  const [posFilter, setPosFilter] = useState<'ALL' | FMPosition>('ALL');
  const [minOvr, setMinOvr] = useState<number>(72);
  const [maxAge, setMaxAge] = useState<number>(35);
  const [listedOnly, setListedOnly] = useState<boolean>(false);
  const [transferSubTab, setTransferSubTab] = useState<'market' | 'offers' | 'sell' | 'history'>('market');

  // Negotiation modal state
  const [targetPlayerId, setTargetPlayerId] = useState<string | null>(null);
  const [bidAmountEur, setBidAmountEur] = useState<number>(0);
  const [negotiatingOfferId, setNegotiatingOfferId] = useState<string | null>(null);
  const [contractWage, setContractWage] = useState<number>(50_000);
  const [contractYears, setContractYears] = useState<number>(4);
  const [contractRole, setContractRole] = useState<FMPlayer['roleStatus']>('First Team');

  // Club & Job Market state
  const [clubSubTab, setClubSubTab] = useState<'finances' | 'board' | 'jobs'>('finances');

  const searchResults = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return Object.values(save.players)
      .filter((p) => {
        if (p.clubId === save.userClubId) return false;
        if (posFilter !== 'ALL' && p.position !== posFilter) return false;
        if (p.overall < minOvr) return false;
        if (p.age > maxAge) return false;
        if (listedOnly && !p.isTransferListed && !p.isLoanListed) return false;
        if (q && !p.name.toLowerCase().includes(q) && !p.nationality.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.overall - a.overall || b.potential - a.potential)
      .slice(0, 60);
  }, [save.players, save.userClubId, searchText, posFilter, minOvr, maxAge, listedOnly]);

  const mySquad = useMemo(
    () =>
      Object.values(save.players)
        .filter((p) => p.clubId === save.userClubId)
        .sort((a, b) => b.overall - a.overall),
    [save.players, save.userClubId]
  );

  const inspectedTarget = targetPlayerId ? save.players[targetPlayerId] : null;
  const activeContractOffer = negotiatingOfferId
    ? save.outgoingOffers.find((o) => o.id === negotiatingOfferId)
    : null;

  const openBidModal = (player: FMPlayer) => {
    setTargetPlayerId(player.id);
    setBidAmountEur(player.marketValueEur);
    setNegotiatingOfferId(null);
  };

  const handleSubmitBid = () => {
    if (!inspectedTarget) return;
    const res = submitTransferBid(save, inspectedTarget.id, bidAmountEur);
    onReplaceSave(res.nextSave);
    onShowNotice(res.message);

    if (res.status === 'negotiating_contract') {
      const created = res.nextSave.outgoingOffers.find(
        (o) => o.playerId === inspectedTarget.id && o.status === 'negotiating_contract'
      );
      if (created) {
        setNegotiatingOfferId(created.id);
        setContractWage(Math.max(inspectedTarget.weeklyWageEur, 25_000));
        setContractYears(4);
      }
    } else if (res.status === 'countered' && res.counterFeeEur) {
      setBidAmountEur(res.counterFeeEur);
    }
  };

  const handleConfirmContract = () => {
    if (!negotiatingOfferId) return;
    const res = finalizePlayerTransferContract(
      save,
      negotiatingOfferId,
      contractWage,
      contractYears,
      contractRole
    );
    onReplaceSave(res.nextSave);
    onShowNotice(res.message);
    if (res.accepted) {
      setNegotiatingOfferId(null);
      setTargetPlayerId(null);
    }
  };

  const toggleTransferList = (playerId: string) => {
    const next: FMSaveState = JSON.parse(JSON.stringify(save));
    const p = next.players[playerId];
    if (!p) return;
    p.isTransferListed = !p.isTransferListed;
    onReplaceSave(next);
    onShowNotice(`${p.name} ${p.isTransferListed ? 'added to' : 'removed from'} the Transfer List.`);
  };

  const toggleLoanList = (playerId: string) => {
    const next: FMSaveState = JSON.parse(JSON.stringify(save));
    const p = next.players[playerId];
    if (!p) return;
    p.isLoanListed = !p.isLoanListed;
    onReplaceSave(next);
    onShowNotice(`${p.name} ${p.isLoanListed ? 'listed for Loan' : 'removed from Loan List'}.`);
  };

  // CLUB & FINANCES VIEW
  if (mode === 'club') {
    const allClubsSorted = Object.values(save.clubs).sort((a, b) => b.reputation - a.reputation);

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['finances', 'Finances & Ledger'],
                ['board', 'Board Confidence & Objectives'],
                ['jobs', 'Manager Job Market'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setClubSubTab(id)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  clubSubTab === id
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="text-xs text-slate-400 tabular-nums">
            Club Balance: <strong className="text-emerald-400">{formatMoneyShort(userClub.clubBalanceEur, sym)}</strong>
          </div>
        </div>

        {clubSubTab === 'finances' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                <div className="text-xs text-slate-400 flex items-center gap-1.5">
                  <Wallet className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Transfer Budget</span>
                </div>
                <div className="text-xl font-bold text-white tabular-nums mt-1">
                  {formatMoneyShort(userClub.transferBudgetEur, sym)}
                </div>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                <div className="text-xs text-slate-400">Weekly Wage Bill</div>
                <div className="text-xl font-bold text-amber-300 tabular-nums mt-1">
                  {formatMoneyShort(userClub.currentWageBillEur, sym)}/w
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  Cap: {formatMoneyShort(userClub.wageBudgetWeeklyEur, sym)}/w
                </div>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                <div className="text-xs text-slate-400">Club Bank Balance</div>
                <div className={`text-xl font-bold tabular-nums mt-1 ${userClub.clubBalanceEur >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {formatMoneyShort(userClub.clubBalanceEur, sym)}
                </div>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                <div className="text-xs text-slate-400">Matchday Gate Est.</div>
                <div className="text-xl font-bold text-white tabular-nums mt-1">
                  {formatMoneyShort(userClub.matchdayRevenueBaseEur, sym)}
                </div>
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-800 text-sm font-bold text-white">
                Financial Transactions Ledger
              </div>
              <div className="divide-y divide-slate-800/70 max-h-96 overflow-y-auto text-xs">
                {save.financesLog.map((tx) => (
                  <div key={tx.id} className="px-5 py-3 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold text-white">{tx.description}</div>
                      <div className="text-slate-400">{tx.category} · {tx.dateStr}</div>
                    </div>
                    <div className={`font-bold tabular-nums ${tx.amountEur >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {tx.amountEur >= 0 ? '+' : ''}
                      {formatMoneyShort(tx.amountEur, sym)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {clubSubTab === 'board' && (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-emerald-400" />
                  <span>{userClub.name} Boardroom</span>
                </h3>
                <div className="text-xs text-slate-400">
                  Primary Objective: <strong className="text-amber-300">{userClub.objective}</strong>
                </div>
              </div>
              <div className="text-right tabular-nums">
                <div className="text-2xl font-bold text-emerald-400">{userClub.boardConfidence}%</div>
                <div className="text-xs text-slate-400">Board Confidence</div>
              </div>
            </div>

            <div className="w-full h-3 rounded-full bg-slate-950 border border-slate-800 overflow-hidden">
              <div
                className={`h-full transition-all ${
                  userClub.boardConfidence >= 65
                    ? 'bg-emerald-500'
                    : userClub.boardConfidence >= 35
                    ? 'bg-amber-500'
                    : 'bg-rose-500'
                }`}
                style={{ width: `${userClub.boardConfidence}%` }}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3">
                <div className="text-slate-400">Managerial Status</div>
                <div className="font-bold text-white mt-1">
                  {userClub.boardConfidence >= 60 ? 'Secure' : userClub.boardConfidence >= 30 ? 'Under Review' : 'At Risk of Sacking'}
                </div>
              </div>
              <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3">
                <div className="text-slate-400">Your Contract</div>
                <div className="font-bold text-white mt-1 tabular-nums">
                  {save.manager.contractYearsLeft} yrs · {formatMoneyShort(save.manager.weeklySalaryEur, sym)}/w
                </div>
              </div>
              <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3">
                <div className="text-slate-400">Your Reputation</div>
                <div className="font-bold text-amber-300 mt-1 tabular-nums">
                  {Math.round(save.manager.reputation)} / 99
                </div>
              </div>
            </div>
          </div>
        )}

        {clubSubTab === 'jobs' && (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-emerald-400" />
                  <span>European Manager Job Market</span>
                </h3>
                <div className="text-xs text-slate-400">
                  Apply for open roles across Europe. Higher-reputation clubs require strong managerial standing ({Math.round(save.manager.reputation)} Rep).
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[460px] overflow-y-auto pr-1">
              {allClubsSorted.map((c) => {
                const l = save.leagues.find((lg) => lg.id === c.leagueId);
                const isCurrent = c.id === save.userClubId;
                const eligible = save.sackedAlert ? true : c.reputation <= save.manager.reputation + 14;
                return (
                  <div
                    key={c.id}
                    className="bg-slate-950/70 border border-slate-800 rounded-lg p-3 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-white truncate">{c.name}</div>
                      <div className="text-slate-400 truncate">
                        {l?.name} · Rep {c.reputation}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isCurrent}
                      onClick={() => {
                        const res = switchManagerClub(save, c.id);
                        if (res.accepted) onReplaceSave(res.nextSave);
                        onShowNotice(res.message);
                      }}
                      className={`px-3 py-1.5 rounded-md font-semibold shrink-0 cursor-pointer ${
                        isCurrent
                          ? 'bg-emerald-900/50 text-emerald-300 cursor-default'
                          : eligible
                          ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                          : 'bg-slate-800 text-slate-500 hover:bg-slate-700'
                      }`}
                    >
                      {isCurrent ? 'Current' : 'Apply'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  // TRANSFERS VIEW
  const pendingIncoming = save.incomingOffers.filter((o) => o.status === 'pending');

  return (
    <div className="space-y-5">
      {/* Transfer Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['market', 'Scout & Sign Players'],
              ['offers', `Incoming & Active Offers (${pendingIncoming.length})`],
              ['sell', 'Squad Transfer & Loan List'],
              ['history', `Completed Deals (${save.transferHistory.length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTransferSubTab(id)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                transferSubTab === id
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="text-xs tabular-nums flex items-center gap-4">
          <span className={save.isTransferWindowOpen ? 'text-emerald-400 font-semibold' : 'text-amber-300 font-semibold'}>
            {save.transferWindowLabel}
          </span>
          <span className="text-slate-300">
            Budget: <strong className="text-white">{formatMoneyShort(userClub.transferBudgetEur, sym)}</strong>
          </span>
        </div>
      </div>

      {transferSubTab === 'market' && (
        <div className="space-y-4">
          {/* Search Controls */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs">
            <div className="sm:col-span-2 relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search player name or nationality..."
                className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white"
              />
            </div>

            <select
              value={posFilter}
              onChange={(e) => setPosFilter(e.target.value as 'ALL' | FMPosition)}
              className="px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white"
            >
              {POS_OPTIONS.map((p) => (
                <option key={p} value={p}>Pos: {p}</option>
              ))}
            </select>

            <div className="flex items-center gap-2">
              <label className="text-slate-400 whitespace-nowrap">Min OVR:</label>
              <input
                type="number"
                min={55}
                max={94}
                value={minOvr}
                onChange={(e) => setMinOvr(Number(e.target.value) || 60)}
                className="w-full px-2 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white tabular-nums"
              />
            </div>

            <button
              type="button"
              onClick={() => setListedOnly((v) => !v)}
              className={`px-3 py-2 rounded-lg font-semibold border cursor-pointer ${
                listedOnly
                  ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                  : 'bg-slate-950 border-slate-700 text-slate-300'
              }`}
            >
              {listedOnly ? 'Listed Only: ON' : 'All Players'}
            </button>
          </div>

          {/* Search Table */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-950/70 text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-2.5 px-3">Player</th>
                    <th className="py-2.5 px-2">Pos</th>
                    <th className="py-2.5 px-3">Club</th>
                    <th className="py-2.5 px-2 text-right">Age</th>
                    <th className="py-2.5 px-2 text-right">OVR</th>
                    <th className="py-2.5 px-2 text-right">POT</th>
                    <th className="py-2.5 px-3 text-right">Market Value</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 tabular-nums">
                  {searchResults.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-800/40">
                      <td className="py-2.5 px-3 font-semibold text-white whitespace-nowrap">
                        {p.name}
                        <span className="text-slate-400 font-normal ml-1.5">({p.nationality})</span>
                      </td>
                      <td className="py-2.5 px-2 font-mono text-sky-300">{p.position}</td>
                      <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">{save.clubs[p.clubId]?.name}</td>
                      <td className="py-2.5 px-2 text-right text-slate-300">{p.age}</td>
                      <td className="py-2.5 px-2 text-right font-bold text-white">{p.overall}</td>
                      <td className="py-2.5 px-2 text-right text-amber-300">{p.potential}</td>
                      <td className="py-2.5 px-3 text-right text-emerald-400 font-semibold">
                        {formatMoneyShort(p.marketValueEur, sym)}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => openBidModal(p)}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-md cursor-pointer"
                        >
                          Approach / Bid
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {transferSubTab === 'offers' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
            <h4 className="text-sm font-bold text-white">Incoming Bids for Your Players</h4>
            {save.incomingOffers.length === 0 ? (
              <div className="text-xs text-slate-400 py-4">No incoming bids received yet. Transfer-list players or advance transfer window weeks.</div>
            ) : (
              save.incomingOffers.map((o) => (
                <div key={o.id} className="bg-slate-950/70 border border-slate-800 rounded-lg p-3 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="font-bold text-white">{o.playerName}</span>
                    <span className="font-bold text-emerald-400 tabular-nums">{formatMoneyShort(o.feeEur, sym)}</span>
                  </div>
                  <div className="text-slate-400">{o.message}</div>
                  {o.status === 'pending' ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const res = respondToIncomingOffer(save, o.id, 'accept');
                          onReplaceSave(res.nextSave);
                          onShowNotice(res.message);
                        }}
                        className="flex-1 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-md inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Accept Bid</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const res = respondToIncomingOffer(save, o.id, 'reject');
                          onReplaceSave(res.nextSave);
                          onShowNotice(res.message);
                        }}
                        className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold rounded-md inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                    </div>
                  ) : (
                    <div className="text-amber-300 font-semibold uppercase text-[11px]">{o.status}</div>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
            <h4 className="text-sm font-bold text-white">Your Outgoing Offers</h4>
            {save.outgoingOffers.length === 0 ? (
              <div className="text-xs text-slate-400 py-4">Submit bids from the Scout &amp; Sign tab to track negotiations here.</div>
            ) : (
              save.outgoingOffers.map((o) => (
                <div key={o.id} className="bg-slate-950/70 border border-slate-800 rounded-lg p-3 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="font-bold text-white">{o.playerName}</span>
                    <span className="text-amber-300 font-semibold">{o.status.replace('_', ' ')}</span>
                  </div>
                  <div className="text-slate-400">{o.message}</div>
                  {o.status === 'negotiating_contract' && (
                    <button
                      type="button"
                      onClick={() => {
                        const pl = save.players[o.playerId];
                        if (pl) {
                          setTargetPlayerId(pl.id);
                          setNegotiatingOfferId(o.id);
                          setContractWage(Math.max(pl.weeklyWageEur, 25_000));
                        }
                      }}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-md cursor-pointer"
                    >
                      Finish Contract Terms
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {transferSubTab === 'sell' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-950/70 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2.5 px-3">Player</th>
                  <th className="py-2.5 px-2">Pos</th>
                  <th className="py-2.5 px-2 text-right">OVR</th>
                  <th className="py-2.5 px-3 text-right">Value</th>
                  <th className="py-2.5 px-3 text-right">Wage</th>
                  <th className="py-2.5 px-3 text-right">Listing Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 tabular-nums">
                {mySquad.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 px-3 font-semibold text-white">{p.name}</td>
                    <td className="py-2.5 px-2 font-mono text-sky-300">{p.position}</td>
                    <td className="py-2.5 px-2 text-right font-bold text-white">{p.overall}</td>
                    <td className="py-2.5 px-3 text-right text-emerald-400">{formatMoneyShort(p.marketValueEur, sym)}</td>
                    <td className="py-2.5 px-3 text-right text-slate-300">{formatMoneyShort(p.weeklyWageEur, sym)}/w</td>
                    <td className="py-2.5 px-3 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => toggleTransferList(p.id)}
                        className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                          p.isTransferListed ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {p.isTransferListed ? 'Listed (Sell)' : 'Transfer List'}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleLoanList(p.id)}
                        className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                          p.isLoanListed ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {p.isLoanListed ? 'Listed (Loan)' : 'Loan List'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {transferSubTab === 'history' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl divide-y divide-slate-800/70 max-h-[460px] overflow-y-auto text-xs">
          {save.transferHistory.length === 0 ? (
            <div className="p-6 text-center text-slate-400">No completed transfers yet this career.</div>
          ) : (
            save.transferHistory.map((tr) => (
              <div key={tr.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-white">{tr.playerName}</div>
                  <div className="text-slate-400 flex items-center gap-1.5">
                    <span>{tr.fromClubName}</span>
                    <ArrowRightLeft className="w-3 h-3 text-emerald-400" />
                    <span className="text-emerald-300 font-semibold">{tr.toClubName}</span>
                  </div>
                </div>
                <div className="text-right tabular-nums">
                  <div className="font-bold text-amber-300">{formatMoneyShort(tr.feeEur, sym)}</div>
                  <div className="text-slate-500">{tr.dateStr}</div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Transfer & Contract Negotiation Modal */}
      {inspectedTarget && (
        <div className="fixed inset-0 z-[140] bg-black/75 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-bold text-white">{inspectedTarget.name}</h3>
                <div className="text-xs text-slate-400">
                  {inspectedTarget.position} · {inspectedTarget.overall} OVR ({inspectedTarget.potential} POT) · {save.clubs[inspectedTarget.clubId]?.name}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setTargetPlayerId(null);
                  setNegotiatingOfferId(null);
                }}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!activeContractOffer ? (
              <div className="space-y-3 text-xs">
                <div className="bg-slate-950 border border-slate-800 rounded-lg p-3 flex justify-between tabular-nums">
                  <span className="text-slate-400">Estimated Market Value:</span>
                  <span className="font-bold text-emerald-400">{formatMoneyShort(inspectedTarget.marketValueEur, sym)}</span>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Your Transfer Fee Offer ({sym})</label>
                  <input
                    type="number"
                    min={100_000}
                    step={500_000}
                    value={bidAmountEur}
                    onChange={(e) => setBidAmountEur(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white tabular-nums font-bold"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSubmitBid}
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-lg cursor-pointer"
                >
                  Submit Club Offer ({formatMoneyShort(bidAmountEur, sym)})
                </button>
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="bg-emerald-950/50 border border-emerald-500/50 rounded-lg p-3 text-emerald-200">
                  Club fee agreed at {formatMoneyShort(activeContractOffer.feeEur, sym)}! Negotiate personal terms with {inspectedTarget.name}.
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Weekly Wage Offer ({sym}/week)</label>
                  <input
                    type="number"
                    min={2_000}
                    step={2_500}
                    value={contractWage}
                    onChange={(e) => setContractWage(Number(e.target.value) || 10_000)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white tabular-nums"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-slate-400 mb-1">Contract Length (Yrs)</label>
                    <select
                      value={contractYears}
                      onChange={(e) => setContractYears(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white"
                    >
                      {[1, 2, 3, 4, 5].map((y) => (
                        <option key={y} value={y}>{y} Years</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Squad Role</label>
                    <select
                      value={contractRole}
                      onChange={(e) => setContractRole(e.target.value as FMPlayer['roleStatus'])}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white"
                    >
                      <option value="Key">Key Player</option>
                      <option value="First Team">First Team</option>
                      <option value="Rotation">Rotation</option>
                      <option value="Prospect">Prospect</option>
                    </select>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleConfirmContract}
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-lg cursor-pointer"
                >
                  Sign Player &amp; Finalize Deal
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
