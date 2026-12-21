/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  RefreshCw,
  ShieldCheck,
  Upload,
  XCircle,
} from 'lucide-react';
import { auth } from '../../firebase';
import { FMSaveState, FMVerifiedDatabaseMeta } from '../../types/footballManager';
import {
  clearOverrideVerifiedDataset,
  fetchServerFootballDbMeta,
  getActiveVerifiedDataset,
  importVerifiedDatasetFromJsonString,
  refreshFootballDbFromServer,
} from '../../utils/fmDatabaseService';

interface FMDatabaseSettingsProps {
  save?: FMSaveState;
  onToggleAllowFictional?: (allow: boolean) => void;
  onDatabaseUpdated?: (meta: FMVerifiedDatabaseMeta) => void;
  onShowNotice?: (msg: string) => void;
}

export const FMDatabaseSettings: React.FC<FMDatabaseSettingsProps> = ({
  save,
  onToggleAllowFictional,
  onDatabaseUpdated,
  onShowNotice,
}) => {
  const [activeMeta, setActiveMeta] = useState<FMVerifiedDatabaseMeta>(
    () => getActiveVerifiedDataset().meta
  );
  const [providerKeyConfigured, setProviderKeyConfigured] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let mounted = true;
    fetchServerFootballDbMeta().then((res) => {
      if (!mounted) return;
      if (res.ok) {
        setProviderKeyConfigured(Boolean(res.providerKeyConfigured));
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const handleRefreshLive = async () => {
    setRefreshing(true);
    setStatusMessage(null);
    try {
      const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : null;
      const res = await refreshFootballDbFromServer(idToken);
      if (!res.ok || !res.meta) {
        setStatusMessage({
          type: 'err',
          text: res.error || 'Could not refresh football database right now.',
        });
      } else {
        setActiveMeta(res.meta);
        onDatabaseUpdated?.(res.meta);
        setStatusMessage({
          type: 'ok',
          text: `Verified 2026/27 database refreshed (${res.meta.clubsCount} clubs, ${res.meta.playersCount.toLocaleString()} players). Existing career saves were not overwritten.`,
        });
        onShowNotice?.('Football database refreshed safely for new careers.');
      }
    } finally {
      setRefreshing(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatusMessage(null);
    try {
      const text = await file.text();
      const res = importVerifiedDatasetFromJsonString(text);
      if (!res.ok || !res.meta) {
        setStatusMessage({
          type: 'err',
          text: res.error || 'Import validation failed.',
        });
      } else {
        setActiveMeta(res.meta);
        onDatabaseUpdated?.(res.meta);
        setStatusMessage({
          type: 'ok',
          text: `Imported & verified ${res.meta.clubsCount} clubs and ${res.meta.playersCount.toLocaleString()} real players. Applies to new careers only.`,
        });
        onShowNotice?.('Verified squad dataset imported.');
      }
    } catch {
      setStatusMessage({ type: 'err', text: 'Could not read selected file.' });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleResetToBundled = () => {
    clearOverrideVerifiedDataset();
    const bundled = getActiveVerifiedDataset();
    setActiveMeta(bundled.meta);
    onDatabaseUpdated?.(bundled.meta);
    setStatusMessage({
      type: 'ok',
      text: 'Reset to bundled verified 2026/27 snapshot.',
    });
  };

  const verifiedDate = new Date(activeMeta.lastVerifiedIso).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-950 border border-emerald-500/40 flex items-center justify-center shrink-0">
            <Database className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">Football Database &amp; Data Integrity</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Real-world starting squads apply to <strong className="text-slate-200">new careers only</strong>. Existing saved careers and transfers are never overwritten.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={refreshing}
            onClick={handleRefreshLive}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'Syncing Live 2026/27...' : 'Refresh Football Data'}</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import Verified JSON</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />

          <button
            type="button"
            onClick={handleResetToBundled}
            className="px-3 py-2 text-xs font-semibold bg-slate-950 border border-slate-700 hover:bg-slate-800 text-slate-300 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            Use Bundled Snapshot
          </button>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`rounded-lg border px-4 py-3 text-xs font-medium flex items-center gap-2 ${
            statusMessage.type === 'ok'
              ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
              : 'bg-rose-950/60 border-rose-500/40 text-rose-200'
          }`}
        >
          {statusMessage.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Database Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 tabular-nums">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">Database Season</div>
          <div className="text-xl font-bold text-white mt-1">{activeMeta.seasonLabel}</div>
          <div className="text-[11px] text-emerald-400 mt-1 flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{activeMeta.validationStatus === 'verified' ? 'Verified' : 'Validation Failed'}</span>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">Supported Leagues</div>
          <div className="text-xl font-bold text-white mt-1">{activeMeta.leaguesCount}</div>
          <div className="text-[11px] text-slate-400 mt-1">Tier 1 &amp; Tier 2 Europe</div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">Supported Clubs</div>
          <div className="text-xl font-bold text-white mt-1">{activeMeta.clubsCount}</div>
          <div className="text-[11px] text-slate-400 mt-1">
            {activeMeta.incompleteClubsCount === 0
              ? 'All squads complete'
              : `${activeMeta.incompleteClubsCount} flagged incomplete`}
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">Registered Real Players</div>
          <div className="text-xl font-bold text-emerald-400 mt-1">
            {activeMeta.playersCount.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Zero fictional fillers</div>
        </div>
      </div>

      {/* Metadata Details */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3 text-xs">
          <h3 className="text-sm font-bold text-white">Source &amp; Provider Details</h3>
          <div className="space-y-2.5">
            <div className="flex justify-between gap-4 border-b border-slate-800 pb-2">
              <span className="text-slate-400">Last Verified Update:</span>
              <span className="font-semibold text-white text-right">{verifiedDate}</span>
            </div>
            <div className="flex justify-between gap-4 border-b border-slate-800 pb-2">
              <span className="text-slate-400">Data Source:</span>
              <span className="font-semibold text-white text-right">{activeMeta.sourceName}</span>
            </div>
            <div className="flex justify-between gap-4 border-b border-slate-800 pb-2">
              <span className="text-slate-400">Server Provider Status:</span>
              <span className="font-semibold text-emerald-400 text-right">
                {providerKeyConfigured
                  ? 'football-data.org v4 key active (server-only)'
                  : 'ESPN 2026/27 + Wikipedia (Optional football-data.org key unset)'}
              </span>
            </div>
            <div className="flex justify-between gap-4 border-b border-slate-800 pb-2">
              <span className="text-slate-400">Update Status:</span>
              <span
                className={`font-semibold text-right ${
                  activeMeta.validationStatus === 'verified' ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {activeMeta.validationStatus === 'verified' ? 'Verified & Ready' : 'Failed Checks'}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-400">Player Ratings &amp; Stats:</span>
              <span className="text-slate-300 text-right">
                Identities &amp; 2026/27 match stats are real; OVR/POT attributes are calibrated estimates.
              </span>
            </div>
          </div>

          {save && onToggleAllowFictional && (
            <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-4">
              <div>
                <div className="font-semibold text-white">Allow Fictional Future Academy Regens</div>
                <div className="text-[11px] text-slate-400">
                  Off by default. Real-world starting squads never include fictional players.
                </div>
              </div>
              <button
                type="button"
                onClick={() => onToggleAllowFictional(!save.allowFictionalPlayers)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  save.allowFictionalPlayers
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {save.allowFictionalPlayers ? 'Enabled' : 'Disabled'}
              </button>
            </div>
          )}
        </div>

        {/* 10 Validation Checks */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-white">Automated Database Validation Checks</h3>
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1 text-xs">
            {(activeMeta.checks || []).map((ch) => (
              <div
                key={ch.id}
                className={`flex items-start gap-2.5 p-2.5 rounded-lg border ${
                  ch.passed
                    ? 'bg-slate-950/60 border-slate-800'
                    : 'bg-rose-950/40 border-rose-500/40'
                }`}
              >
                {ch.passed ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className="font-semibold text-white">{ch.label}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{ch.details}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Active Career Snapshot Notice */}
      {save?.databaseMeta && (
        <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 text-xs text-slate-400">
          Your active <strong className="text-white">{save.seasonLabel}</strong> career started from verified database dated{' '}
          <strong className="text-slate-200">
            {new Date(save.databaseMeta.lastVerifiedIso).toLocaleDateString()}
          </strong>{' '}
          ({save.databaseMeta.clubsCount} clubs, {save.databaseMeta.playersCount.toLocaleString()} players). All transfers and results inside this career remain strictly preserved.
        </div>
      )}
    </div>
  );
};
