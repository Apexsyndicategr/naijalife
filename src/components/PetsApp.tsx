/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import { PawPrint, Heart, Utensils, Sparkles, Stethoscope, RefreshCw, Bed, Cookie } from 'lucide-react';
import { UserProfile } from '../types/game';
import { formatNaira, formatCAD } from '../utils/formatNaira';
import { getAuthBearerHeaders } from '../services/economyService';
import { PetViewport3D } from './PetViewport3D';
import { PET_CATALOG, PET_CARE_SHOP, PetCareActionId, PetSpeciesCatalog } from '../data/interactivePetsCatalog';
import { safeFetchApiJson, staticAdoptPet, staticCarePet, staticGetPetsState } from '../utils/staticApiFallback';

export interface PetsAppProps {
  userProfile?: UserProfile;
  currentStateId?: string;
  onUpdateProfile?: (updatedProfile: UserProfile) => void;
  onShowToast?: (msg: string) => void;
  triggerSound?: (type: 'coin' | 'stamp' | 'alert' | 'success') => void;
}

function mapSpeciesIdTo3DMesh(speciesId: string): string {
  switch (speciesId) {
    case 'pet_boerboel':
      return 'boerboel_mastiff';
    case 'pet_gsd':
      return 'german_shepherd';
    case 'pet_husky':
      return 'siberian_husky';
    case 'pet_siamese':
      return 'siamese_cat';
    case 'pet_rabbit':
      return 'holland_lop';
    case 'pet_parrot':
      return 'african_grey';
    default:
      return speciesId || 'boerboel_mastiff';
  }
}

export const PetsApp: React.FC<PetsAppProps> = ({
  userProfile,
  currentStateId = 'lagos',
  onUpdateProfile,
  onShowToast,
  triggerSound,
}) => {
  const isCanada = currentStateId === 'canada' || userProfile?.currentCountry === 'canada';

  const [tab, setTab] = useState<'my_pets' | 'adopt'>('my_pets');
  const [catalog, setCatalog] = useState<PetSpeciesCatalog[]>(PET_CATALOG);
  const [pets, setPets] = useState<any[]>(() => {
    const saved = (userProfile as any)?.ownedInteractivePets;
    return Array.isArray(saved) ? saved : [];
  });
  const [selectedPetId, setSelectedPetId] = useState<string>('');
  const [previewSpeciesId, setPreviewSpeciesId] = useState<string>('pet_boerboel');
  const [petNameInput, setPetNameInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const loadPets = useCallback(async () => {
    try {
      const headers = await getAuthBearerHeaders();
      const res = await safeFetchApiJson<any>('/api/pets/state', { headers });
      const data = res.apiAvailable ? res.data : staticGetPetsState(userProfile);
      if (data?.success) {
        if (Array.isArray(data.catalog) && data.catalog.length > 0) {
          setCatalog(data.catalog);
        }
        const serverList = Array.isArray(data.ownedPets) ? data.ownedPets : [];
        const localSaved = Array.isArray((userProfile as any)?.ownedInteractivePets)
          ? (userProfile as any).ownedInteractivePets
          : [];
        const merged = serverList.length > 0 ? serverList : localSaved;
        setPets(merged);
        if (merged.length > 0 && !selectedPetId) {
          setSelectedPetId(merged[0].id);
        }
      }
    } catch {
      const fallback = staticGetPetsState(userProfile);
      setPets(fallback.ownedPets);
      if (fallback.ownedPets.length > 0 && !selectedPetId) {
        setSelectedPetId(fallback.ownedPets[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedPetId, userProfile]);

  useEffect(() => {
    loadPets();
  }, [loadPets]);

  const activePet = pets.find((p) => p.id === selectedPetId) || pets[0] || null;

  const handleAdopt = async (speciesId: string) => {
    setBusy(true);
    try {
      const headers = await getAuthBearerHeaders();
      const currency: 'NGN' | 'CAD' = isCanada ? 'CAD' : 'NGN';
      const res = await safeFetchApiJson<any>('/api/pets/buy', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          speciesId,
          petName: petNameInput.trim() || undefined,
          currency,
          requestId: `pet_buy_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        }),
      });
      const data = res.apiAvailable
        ? res.data
        : staticAdoptPet(userProfile, {
            speciesId,
            petName: petNameInput.trim() || undefined,
            currency,
          });
      if ((res.apiAvailable && !res.ok) || !data?.success) {
        onShowToast?.(data?.error || 'Adoption failed.');
        triggerSound?.('alert');
        return;
      }
      const nextPets = [data.pet, ...pets.filter((p) => p.id !== data.pet.id)];
      setPets(nextPets);
      if (data.account && userProfile && onUpdateProfile) {
        onUpdateProfile({
          ...userProfile,
          ngnKobo: data.account.ngnKobo,
          cadCents: data.account.cadCents,
          bankNaira: data.account.bankNaira,
          cashNaira: data.account.cashNaira ?? 0,
          bankCAD: data.account.bankCAD,
          receipts: data.account.receipts,
          ownedInteractivePets: nextPets,
        } as UserProfile);
      }
      setPetNameInput('');
      setSelectedPetId(data.pet.id);
      setTab('my_pets');
      onShowToast?.(`Adopted ${data.pet.petName}! Drag to rotate in 3D.`);
      triggerSound?.('success');
      loadPets();
    } finally {
      setBusy(false);
    }
  };

  const handleCare = async (action: PetCareActionId) => {
    if (!activePet) return;
    setBusy(true);
    try {
      const headers = await getAuthBearerHeaders();
      const currency: 'NGN' | 'CAD' = isCanada ? 'CAD' : 'NGN';
      const res = await safeFetchApiJson<any>('/api/pets/care', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          petId: activePet.id,
          action,
          currency,
        }),
      });
      const data = res.apiAvailable
        ? res.data
        : staticCarePet(userProfile, { petId: activePet.id, action, currency });
      if ((res.apiAvailable && !res.ok) || !data?.success) {
        onShowToast?.(data?.error || 'Care action failed.');
        triggerSound?.('alert');
        return;
      }
      const nextPets = pets.map((p) => (p.id === data.pet.id ? data.pet : p));
      setPets(nextPets);
      if (data.account && userProfile && onUpdateProfile) {
        onUpdateProfile({
          ...userProfile,
          ngnKobo: data.account.ngnKobo,
          cadCents: data.account.cadCents,
          bankNaira: data.account.bankNaira,
          cashNaira: data.account.cashNaira ?? 0,
          bankCAD: data.account.bankCAD,
          receipts: data.account.receipts,
          ownedInteractivePets: nextPets,
        } as UserProfile);
      }
      const shopItem = PET_CARE_SHOP.find((i) => i.id === action);
      onShowToast?.(`${activePet.petName} enjoyed ${shopItem?.label || action}!`);
      triggerSound?.('coin');
      loadPets();
    } finally {
      setBusy(false);
    }
  };

  const getCareIcon = (id: PetCareActionId) => {
    switch (id) {
      case 'feed':
        return Utensils;
      case 'play':
        return Heart;
      case 'treat':
        return Cookie;
      case 'groom':
        return Sparkles;
      case 'vet':
        return Stethoscope;
      case 'bed':
        return Bed;
    }
  };

  return (
    <div className="space-y-3">
      <div className="p-3 rounded-2xl bg-gradient-to-r from-orange-950/90 via-zinc-950 to-black border border-orange-500/40 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <PawPrint className="w-5 h-5 text-orange-400" />
          <div>
            <h3 className="text-xs font-black text-white">3D Pets &amp; Kennels</h3>
            <p className="text-[10px] text-orange-300 font-mono">Interactive 3D Companion Care</p>
          </div>
        </div>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setTab('my_pets')}
            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
              tab === 'my_pets' ? 'bg-orange-500 text-black font-black' : 'bg-zinc-900 text-zinc-400'
            }`}
          >
            My Pets ({pets.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('adopt')}
            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
              tab === 'adopt' ? 'bg-orange-500 text-black font-black' : 'bg-zinc-900 text-zinc-400'
            }`}
          >
            Adopt ({catalog.length})
          </button>
        </div>
      </div>

      {loading && pets.length === 0 ? (
        <div className="py-10 text-center text-xs text-zinc-400 flex items-center justify-center gap-2">
          <RefreshCw className="w-4 h-4 animate-spin text-orange-400" /> Loading 3D Kennels...
        </div>
      ) : tab === 'my_pets' ? (
        pets.length === 0 ? (
          <div className="p-5 rounded-2xl bg-zinc-950 border border-zinc-800 text-center space-y-2.5">
            <PawPrint className="w-8 h-8 text-orange-400 mx-auto" />
            <p className="text-xs text-zinc-200 font-bold">You have not adopted a 3D pet yet.</p>
            <p className="text-[11px] text-zinc-400">Adopt a guard dog, companion cat, rabbit, or African Grey parrot to care for it in interactive 3D.</p>
            <button
              type="button"
              onClick={() => setTab('adopt')}
              className="px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-black font-black text-xs cursor-pointer"
            >
              Browse {catalog.length} Pet Breeds
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {pets.length > 1 && (
              <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                {pets.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPetId(p.id)}
                    className={`px-3 py-1 rounded-xl text-[10px] font-bold border whitespace-nowrap cursor-pointer ${
                      activePet?.id === p.id ? 'bg-orange-500 text-black border-orange-400 font-black' : 'bg-zinc-900 text-zinc-300 border-zinc-700'
                    }`}
                  >
                    {p.petName}
                  </button>
                ))}
              </div>
            )}

            {activePet && (
              <>
                <PetViewport3D breedId={mapSpeciesIdTo3DMesh(activePet.speciesId)} happiness={activePet.happiness} />

                <div className="p-3 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-black text-white">{activePet.petName}</span>
                    <span className="text-[10px] font-mono text-orange-300">{activePet.breedName}</span>
                  </div>
                  {[
                    { label: 'Hunger', val: activePet.hunger, color: 'bg-emerald-500' },
                    { label: 'Energy', val: activePet.energy, color: 'bg-sky-500' },
                    { label: 'Happiness', val: activePet.happiness, color: 'bg-amber-400' },
                    { label: 'Health', val: activePet.health, color: 'bg-rose-500' },
                  ].map((s) => (
                    <div key={s.label} className="space-y-0.5">
                      <div className="flex justify-between text-[10px] text-zinc-400 font-mono">
                        <span>{s.label}</span>
                        <span>{s.val}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                        <div className={`h-full ${s.color} transition-all duration-300`} style={{ width: `${s.val}%` }} />
                      </div>
                    </div>
                  ))}
                </div>

                <div>
                  <div className="text-[10px] font-mono uppercase text-zinc-400 font-bold mb-1.5">
                    Pet Care &amp; Supplies Shop
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {PET_CARE_SHOP.map((b) => {
                      const Icon = getCareIcon(b.id);
                      const c = isCanada ? b.costCAD : b.costNGN;
                      return (
                        <button
                          key={b.id}
                          type="button"
                          disabled={busy}
                          onClick={() => handleCare(b.id)}
                          className="p-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-left cursor-pointer space-y-1 disabled:opacity-50"
                        >
                          <div className="flex items-center justify-between text-xs font-bold text-white">
                            <span className="flex items-center gap-1.5">
                              <Icon className="w-3.5 h-3.5 text-orange-400 shrink-0" /> {b.label}
                            </span>
                            <span className="text-[10px] font-mono text-orange-300">
                              {isCanada ? formatCAD(c) : formatNaira(c)}
                            </span>
                          </div>
                          <div className="text-[9px] text-zinc-400 font-mono">{b.subtitle}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>
        )
      ) : (
        <div className="space-y-3">
          <PetViewport3D breedId={mapSpeciesIdTo3DMesh(previewSpeciesId)} happiness={95} />
          <input
            type="text"
            value={petNameInput}
            onChange={(e) => setPetNameInput(e.target.value)}
            placeholder="Custom pet name (optional, e.g. Simba)..."
            className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white"
          />
          <div className="space-y-2">
            {catalog.map((item) => (
              <div
                key={item.id}
                onClick={() => setPreviewSpeciesId(item.id)}
                className={`p-3 rounded-2xl border flex items-center justify-between gap-2 cursor-pointer ${
                  previewSpeciesId === item.id ? 'bg-orange-950/30 border-orange-400' : 'bg-zinc-950 border-zinc-800'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-black text-white">{item.name}</div>
                  <div className="text-[10px] text-zinc-400">{item.trait} · {item.desc}</div>
                  <div className="text-[10px] font-mono text-orange-300 mt-0.5">
                    {isCanada ? formatCAD(item.priceCAD) : formatNaira(item.priceNGN)}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleAdopt(item.id);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-black font-black text-xs cursor-pointer shrink-0 disabled:opacity-50"
                >
                  Adopt
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
