/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { ShieldCheck, Clock, HeartPulse, Car, Home, Briefcase } from 'lucide-react';
import { UserProfile } from '../types/game';

export interface InsuranceAppProps {
  userProfile?: UserProfile;
  ownedProperties?: { id: string; name?: string }[];
  ownedVehicles?: { id: string; name?: string }[];
  currentStateId?: string;
  onUpdateProfile?: (updatedProfile: UserProfile) => void;
  onShowToast?: (msg: string) => void;
  triggerSound?: (type: 'coin' | 'stamp' | 'alert' | 'success') => void;
}

const UPCOMING_COVERAGE = [
  {
    icon: HeartPulse,
    title: 'Health & Hospital Cover',
    desc: 'Scheduled coverage for emergency clinic visits across Lagos, Abuja & Toronto.',
  },
  {
    icon: Car,
    title: 'Auto & Fleet Shield',
    desc: 'Comprehensive collision and roadside protection for personal & commercial vehicles.',
  },
  {
    icon: Home,
    title: 'Home & Estate Protection',
    desc: 'Coverage for furnished apartments, duplexes, and luxury residential estates.',
  },
  {
    icon: Briefcase,
    title: 'Business Continuity Cover',
    desc: 'Underwriting protection for registered shops, studios, and corporate operations.',
  },
];

export const InsuranceApp: React.FC<InsuranceAppProps> = () => {
  return (
    <div className="space-y-3">
      {/* Clean Stylized Coming Soon Hero */}
      <div className="p-4 rounded-2xl bg-gradient-to-br from-sky-950 via-zinc-950 to-black border border-sky-500/40 text-center space-y-2.5">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-sky-500/15 border border-sky-400/40 flex items-center justify-center shadow-[0_0_24px_rgba(56,189,248,0.2)]">
          <ShieldCheck className="w-6 h-6 text-sky-400" />
        </div>
        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 text-amber-300 text-[10px] font-mono font-black uppercase tracking-wider">
          <Clock className="w-3 h-3" /> Coming Soon
        </div>
        <h3 className="text-sm font-black text-white">ShieldSure Insurance</h3>
        <p className="text-[11px] text-zinc-300 leading-relaxed">
          Underwriting, policy enrollment, and automated claims processing are currently under development and will launch in an upcoming Naija Life release.
        </p>
      </div>

      {/* Upcoming Modules Preview (Read-Only, Purchases/Claims Disabled) */}
      <div className="space-y-2">
        <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 px-1">
          Planned Coverage Modules
        </div>
        {UPCOMING_COVERAGE.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              className="p-3 rounded-2xl bg-zinc-950/90 border border-zinc-800/90 flex items-start gap-2.5 opacity-85"
            >
              <div className="w-8 h-8 rounded-xl bg-sky-950/70 border border-sky-500/30 flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4 text-sky-400" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-white">{item.title}</span>
                  <span className="text-[9px] font-mono text-zinc-500">Locked</span>
                </div>
                <p className="text-[10px] text-zinc-400 leading-snug mt-0.5">{item.desc}</p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-center text-[10px] text-zinc-500 font-mono">
        No premiums are charged while Insurance is in Coming Soon mode.
      </div>
    </div>
  );
};
