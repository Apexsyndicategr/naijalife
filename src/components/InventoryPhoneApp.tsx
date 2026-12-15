/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  Backpack,
  Car,
  CheckCircle2,
  FileText,
  Laptop,
  Play,
  Sparkles,
} from 'lucide-react';
import { UserProfile, VehicleAsset } from '../types/game';
import { LAPTOP_CATALOG } from '../data/laptopCatalog';
import { LaptopBrandArt } from './LaptopBrandArt';
import { getAuthBearerHeaders } from '../services/economyService';

interface InventoryPhoneAppProps {
  userProfile: UserProfile;
  ownedVehicles: VehicleAsset[];
  activeHomeTitle?: string;
  onUpdateProfile?: (updatedProfile: UserProfile) => void;
  onOpenLaptopOS?: () => void;
  onOpenDocuments?: () => void;
  onShowToast: (msg: string) => void;
  triggerSound?: (type: 'coin' | 'stamp' | 'alert' | 'success') => void;
}

export const InventoryPhoneApp: React.FC<InventoryPhoneAppProps> = ({
  userProfile,
  ownedVehicles,
  activeHomeTitle,
  onUpdateProfile,
  onOpenLaptopOS,
  onOpenDocuments,
  onShowToast,
  triggerSound,
}) => {
  const [tab, setTab] = useState<'laptops' | 'items' | 'fleet'>('laptops');
  const [busyId, setBusyId] = useState<string | null>(null);

  const ownedLaptops = useMemo(() => {
    const ids = Array.isArray(userProfile?.ownedLaptops) ? userProfile.ownedLaptops : [];
    return LAPTOP_CATALOG.filter((lap) => ids.includes(lap.id));
  }, [userProfile?.ownedLaptops]);

  const inventoryItems = useMemo(() => {
    const raw = Array.isArray(userProfile?.inventory) ? userProfile.inventory : [];
    return raw;
  }, [userProfile?.inventory]);

  const handleSetActiveLaptop = async (laptopId: string, name: string) => {
    if (busyId) return;
    setBusyId(laptopId);
    try {
      const headers = await getAuthBearerHeaders();
      if (headers.Authorization) {
        await fetch('/api/laptops/select', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            laptopId,
            profileHint: {
              username: userProfile?.username,
              ownedLaptops: userProfile?.ownedLaptops || [],
              ngnKobo: userProfile?.ngnKobo,
              cadCents: userProfile?.cadCents,
            },
          }),
        }).catch(() => {});
      }
      if (userProfile && onUpdateProfile) {
        onUpdateProfile({
          ...userProfile,
          activeLaptopId: laptopId,
        });
      }
      onShowToast(`Active workstation set to ${name}`);
      triggerSound?.('success');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-3 text-white">
      <div className="rounded-2xl bg-gradient-to-br from-emerald-950 via-zinc-950 to-zinc-900 border border-emerald-500/40 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300">
              <Backpack className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-black text-white">Personal Inventory</div>
              <div className="text-[10px] text-zinc-400">
                {ownedLaptops.length} Laptops · {inventoryItems.length} Items · {ownedVehicles.length} Vehicles
              </div>
            </div>
          </div>
          {onOpenDocuments && (
            <button
              type="button"
              onClick={onOpenDocuments}
              className="px-2.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-[10px] font-bold text-emerald-300 flex items-center gap-1 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Docs ({userProfile?.ownedDocuments?.length || 0})</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800 text-[10px] font-bold">
        <button
          type="button"
          onClick={() => setTab('laptops')}
          className={`py-1.5 rounded-lg cursor-pointer transition-colors ${
            tab === 'laptops' ? 'bg-emerald-500 text-black font-black' : 'text-zinc-400 hover:text-white'
          }`}
        >
          Laptops ({ownedLaptops.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('items')}
          className={`py-1.5 rounded-lg cursor-pointer transition-colors ${
            tab === 'items' ? 'bg-emerald-500 text-black font-black' : 'text-zinc-400 hover:text-white'
          }`}
        >
          Gear ({inventoryItems.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('fleet')}
          className={`py-1.5 rounded-lg cursor-pointer transition-colors ${
            tab === 'fleet' ? 'bg-emerald-500 text-black font-black' : 'text-zinc-400 hover:text-white'
          }`}
        >
          Vehicles ({ownedVehicles.length})
        </button>
      </div>

      {tab === 'laptops' && (
        <div className="space-y-2.5">
          {ownedLaptops.length === 0 ? (
            <div className="p-4 rounded-2xl bg-zinc-950/90 border border-zinc-800 text-center space-y-1.5">
              <Laptop className="w-7 h-7 text-zinc-500 mx-auto" />
              <div className="text-xs font-bold text-zinc-200">No Laptops in Inventory</div>
              <p className="text-[10px] text-zinc-400">
                Purchase a laptop from Device Store to launch Laptop OS or place it inside your home via Decorate Mode.
              </p>
            </div>
          ) : (
            <>
              <div className="p-2.5 rounded-xl bg-emerald-950/35 border border-emerald-500/30 text-[10px] text-emerald-200 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  Tip: Open any house{activeHomeTitle ? ` (${activeHomeTitle})` : ''} -&gt; Decorate to place your owned laptops as 3D desks!
                </span>
              </div>
              {ownedLaptops.map((lap) => {
                const isActive = userProfile?.activeLaptopId === lap.id || (!userProfile?.activeLaptopId && ownedLaptops[0]?.id === lap.id);
                return (
                  <div
                    key={lap.id}
                    className={`p-3 rounded-2xl border space-y-2.5 ${
                      isActive ? 'bg-emerald-950/30 border-emerald-500/60' : 'bg-zinc-950/90 border-zinc-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <LaptopBrandArt brand={lap.brand} color={lap.color} />
                        <div className="min-w-0">
                          <div className="text-xs font-black text-white truncate">{lap.name}</div>
                          <div className="text-[10px] font-mono text-zinc-400 truncate">
                            {lap.cpu} · {lap.ram} · {lap.storage}
                          </div>
                        </div>
                      </div>
                      {isActive && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-[9px] font-mono font-bold shrink-0">
                          ACTIVE
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {!isActive && (
                        <button
                          type="button"
                          disabled={busyId === lap.id}
                          onClick={() => handleSetActiveLaptop(lap.id, lap.name)}
                          className="flex-1 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-[11px] font-bold text-zinc-200 flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Set Active</span>
                        </button>
                      )}
                      {onOpenLaptopOS && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (!isActive) {
                              await handleSetActiveLaptop(lap.id, lap.name);
                            }
                            onOpenLaptopOS();
                          }}
                          className="flex-1 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-black text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Open Laptop OS</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>
      )}

      {tab === 'items' && (
        <div className="space-y-2">
          {inventoryItems.length === 0 ? (
            <div className="p-4 rounded-2xl bg-zinc-950/90 border border-zinc-800 text-center text-xs text-zinc-400">
              Your backpack is currently empty. Items bought from stores or earned in the city appear here.
            </div>
          ) : (
            inventoryItems.map((item, idx) => (
              <div
                key={`${item}_${idx}`}
                className="p-2.5 rounded-xl bg-zinc-950/90 border border-zinc-800 flex items-center justify-between text-xs"
              >
                <span className="font-bold text-zinc-100 truncate">{item}</span>
                {item.includes('(Laptop)') && onOpenLaptopOS && (
                  <button
                    type="button"
                    onClick={onOpenLaptopOS}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500 text-black font-black text-[10px] shrink-0 cursor-pointer"
                  >
                    Use
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'fleet' && (
        <div className="space-y-2">
          {ownedVehicles.length === 0 ? (
            <div className="p-4 rounded-2xl bg-zinc-950/90 border border-zinc-800 text-center space-y-1.5">
              <Car className="w-7 h-7 text-zinc-500 mx-auto" />
              <div className="text-xs font-bold text-zinc-200">No Personal Vehicles</div>
              <p className="text-[10px] text-zinc-400">
                Buy cars from Auto Mart or player-run Dealerships to add them to your garage.
              </p>
            </div>
          ) : (
            ownedVehicles.map((v) => (
              <div key={v.id} className="p-3 rounded-2xl bg-zinc-950/90 border border-zinc-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-xl">{v.icon || '🚘'}</span>
                  <div className="min-w-0">
                    <div className="text-xs font-black text-white truncate">{v.name}</div>
                    <div className="text-[10px] font-mono text-zinc-400">{v.speed} · Prestige {v.prestige}</div>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-md bg-zinc-900 border border-zinc-700 text-[9px] font-mono text-emerald-300">
                  OWNED
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
