/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Modal wrapper for the shared TopUpView component, triggered by the "+" button
 * beside the player's top balance bar (and checkout redirect return URLs).
 */

import React from 'react';
import { Sparkles, X } from 'lucide-react';
import type { UserProfile } from '../types/game';
import { TopUpView } from './TopUpView';

interface TopUpModalProps {
  isOpen: boolean;
  onClose: () => void;
  userProfile?: UserProfile;
  moneyNGN: number;
  initialVerifyRef?: string | null;
  onClearInitialVerifyRef?: () => void;
  onAccountUpdated?: (account: any) => void;
  onShowToast?: (msg: string) => void;
  triggerSound?: (type: 'coin' | 'success' | 'alert' | 'generator' | 'stamp') => void;
}

export const TopUpModal: React.FC<TopUpModalProps> = ({
  isOpen,
  onClose,
  userProfile,
  moneyNGN,
  initialVerifyRef,
  onClearInitialVerifyRef,
  onAccountUpdated,
  onShowToast,
  triggerSound,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-5 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-3xl bg-zinc-950 border border-emerald-500/40 shadow-[0_24px_80px_rgba(0,0,0,0.75)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3.5 bg-gradient-to-r from-emerald-950 via-zinc-950 to-zinc-950 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-emerald-400" />
            </div>
            <div>
              <h2 className="text-sm font-black text-white tracking-tight">Naija Life Top Up</h2>
              <p className="text-[10px] text-zinc-400">
                Purchase virtual game cash with Nigerian Naira (₦)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-zinc-300 flex items-center justify-center cursor-pointer transition-colors"
            title="Close Top Up"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          <TopUpView
            userProfile={userProfile}
            moneyNGN={moneyNGN}
            initialVerifyRef={initialVerifyRef}
            onClearInitialVerifyRef={onClearInitialVerifyRef}
            onAccountUpdated={onAccountUpdated}
            onShowToast={onShowToast}
            triggerSound={triggerSound}
          />
        </div>
      </div>
    </div>
  );
};
