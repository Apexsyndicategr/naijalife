import React, { useState, useEffect, useCallback } from 'react';
import {
  Car,
  Store,
  Tag,
  MapPin,
  TrendingUp,
  Plus,
  CheckCircle2,
  Loader2,
  ArrowUpRight,
  Wrench,
} from 'lucide-react';
import { auth } from '../firebase';
import { UserProfile, VehicleAsset } from '../types/game';
import { formatNaira, formatCadFromCents } from '../utils/formatNaira';
import {
  SHARED_DEALERSHIP_TIERS,
  SHARED_WHOLESALE_CATALOG,
} from '../data/sharedEcosystemCatalogs';
import {
  safeFetchApiJson,
  staticBuyPublicVehicle,
  staticBuyWholesaleVehicle,
  staticEstablishDealership,
  staticGetDealershipsState,
  staticUpdateDealerListing,
  staticUpgradeDealership,
} from '../utils/staticApiFallback';
import {
  fetchWorldDealershipsFromFirestore,
  isRealCitizenEntity,
  mergeRealWorldEntities,
  syncWorldDealershipToFirestore,
} from '../services/worldEntitiesService';

interface MyDealershipPhoneAppProps {
  userProfile: UserProfile | null;
  currentStateId: string;
  currentStateName: string;
  onUpdateUserProfile: (next: UserProfile) => void;
  onVehiclePurchased?: (vehicle: VehicleAsset, updatedAccount?: any) => void;
  onShowToast: (msg: string) => void;
  onFlyToLocation?: (x: number, y: number, name: string) => void;
  triggerSound?: (type: 'coin' | 'alert' | 'stamp' | 'success') => void;
}

export const MyDealershipPhoneApp: React.FC<MyDealershipPhoneAppProps> = ({
  userProfile,
  currentStateId,
  currentStateName,
  onUpdateUserProfile,
  onVehiclePurchased,
  onShowToast,
  onFlyToLocation,
  triggerSound,
}) => {
  const isCanada = currentStateId === 'canada' || userProfile?.currentCountry === 'Canada';
  const defaultCurrency: 'NGN' | 'CAD' = isCanada ? 'CAD' : 'NGN';

  const [tab, setTab] = useState<'market' | 'owner'>('market');
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [payCurrency, setPayCurrency] = useState<'NGN' | 'CAD'>(defaultCurrency);

  const [tiers, setTiers] = useState<any[]>(SHARED_DEALERSHIP_TIERS);
  const [wholesaleCatalog, setWholesaleCatalog] = useState<any[]>(SHARED_WHOLESALE_CATALOG);
  const [dealerships, setDealerships] = useState<any[]>([]);

  // Market filter
  const [searchQuery, setSearchQuery] = useState('');
  const [conditionFilter, setConditionFilter] = useState<'All' | 'New' | 'Used'>('All');

  // Owner UI state
  const [selectedDealerId, setSelectedDealerId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newTagline, setNewTagline] = useState('Certified Clean Title Motors');
  const [newTierId, setNewTierId] = useState('boutique_lot');
  const [newColor, setNewColor] = useState('#0284c7');
  const [newX, setNewX] = useState(64);
  const [newY, setNewY] = useState(44);

  const [wholesaleCatalogId, setWholesaleCatalogId] = useState('corolla_tokunbo');
  const [wholesaleColor, setWholesaleColor] = useState('Metallic Silver');
  const [priceEdits, setPriceEdits] = useState<Record<string, string>>({});

  const getToken = async () => {
    const t = await auth.currentUser?.getIdToken().catch(() => null);
    return t || '';
  };

  const syncWalletAndDocs = (acc: any, extraDoc?: any) => {
    if (!userProfile) return;
    const nextDocs = Array.isArray(userProfile.ownedDocuments) ? [...userProfile.ownedDocuments] : [];
    if (extraDoc && !nextDocs.some((d) => d.id === extraDoc.id)) {
      nextDocs.unshift(extraDoc);
    }
    if (acc) {
      onUpdateUserProfile({
        ...userProfile,
        ngnKobo: acc.ngnKobo ?? userProfile.ngnKobo,
        cadCents: acc.cadCents ?? userProfile.cadCents,
        bankNaira: typeof acc.ngnMajor === 'number' ? acc.ngnMajor : userProfile.bankNaira,
        bankCAD: typeof acc.cadMajor === 'number' ? acc.cadMajor : userProfile.bankCAD,
        receipts: Array.isArray(acc.receipts) ? acc.receipts : userProfile.receipts,
        ownedDocuments: nextDocs,
      });
    }
  };

  const fetchState = useCallback(async () => {
    try {
      const token = await getToken();
      const [res, fsDealers] = await Promise.all([
        safeFetchApiJson('/api/dealerships/state', {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }),
        fetchWorldDealershipsFromFirestore(),
      ]);
      const fb = staticGetDealershipsState();
      const apiDealers = res.apiAvailable && res.ok && res.data?.success ? res.data.dealerships : null;
      const merged = mergeRealWorldEntities([apiDealers, fb.dealerships, fsDealers]);

      if (res.apiAvailable && res.ok && res.data?.success) {
        setTiers(res.data.tiers || SHARED_DEALERSHIP_TIERS);
        setWholesaleCatalog(res.data.wholesaleCatalog || SHARED_WHOLESALE_CATALOG);
      } else {
        setTiers(fb.tiers);
        setWholesaleCatalog(fb.wholesaleCatalog);
      }
      setDealerships(merged);
      const mine = merged.filter((d: any) => Boolean(userProfile?.uid) && d.ownerUid === userProfile?.uid);
      if (mine.length > 0 && !selectedDealerId) {
        setSelectedDealerId(mine[0].id);
      }
    } catch {
      const fb = staticGetDealershipsState();
      const realOnly = mergeRealWorldEntities([fb.dealerships]);
      setTiers(fb.tiers);
      setWholesaleCatalog(fb.wholesaleCatalog);
      setDealerships(realOnly);
    } finally {
      setLoading(false);
    }
  }, [userProfile?.uid, selectedDealerId]);

  useEffect(() => {
    fetchState();
    const poll = setInterval(fetchState, 8000);
    return () => clearInterval(poll);
  }, [fetchState]);

  const myDealerships = dealerships.filter(
    (d) => Boolean(userProfile?.uid) && d.ownerUid === userProfile?.uid && isRealCitizenEntity(d)
  );
  const activeDealer = myDealerships.find((d) => d.id === selectedDealerId) || myDealerships[0] || null;
  const selectedTierSpec = tiers.find((t) => t.id === newTierId) || tiers[0];

  const handleEstablish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyKey) return;
    if (newName.trim().length < 3) {
      onShowToast('Dealership name must be at least 3 characters.');
      return;
    }
    setBusyKey('establish');
    try {
      const token = await getToken();
      const res = await safeFetchApiJson('/api/dealerships/establish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          name: newName.trim(),
          tagline: newTagline,
          tierId: newTierId,
          brandColor: newColor,
          stateId: currentStateId,
          x: newX,
          y: newY,
          currency: payCurrency,
          requestId: `DLR_EST_${Date.now()}`,
          profileHint: userProfile,
        }),
      });
      let data = res.data;
      if (res.apiAvailable) {
        if (!res.ok || !data?.success) {
          onShowToast(data?.error || 'Could not establish dealership.');
          triggerSound?.('alert');
          return;
        }
      } else {
        data = staticEstablishDealership(userProfile, {
          name: newName.trim(),
          tagline: newTagline,
          tierId: newTierId,
          brandColor: newColor,
          stateId: currentStateId,
          x: newX,
          y: newY,
          currency: payCurrency,
        });
        if (!data.success) {
          onShowToast(data.error || 'Could not establish dealership.');
          triggerSound?.('alert');
          return;
        }
      }
      syncWalletAndDocs(data.account, data.licenseDocument);
      setNewName('');
      setSelectedDealerId(data.dealership.id);
      await syncWorldDealershipToFirestore(data.dealership).catch(() => {});
      await fetchState();
      onShowToast(`${data.dealership.name} opened on the 3D map!`);
      triggerSound?.('coin');
    } catch {
      onShowToast('Network error establishing dealership.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleWholesaleBuy = async () => {
    if (!activeDealer || busyKey) return;
    setBusyKey('wholesale');
    try {
      const token = await getToken();
      const res = await safeFetchApiJson('/api/dealerships/wholesale-buy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          dealershipId: activeDealer.id,
          catalogId: wholesaleCatalogId,
          color: wholesaleColor,
          currency: payCurrency,
          requestId: `DLR_WHL_${Date.now()}`,
          profileHint: userProfile,
        }),
      });
      let data = res.data;
      if (res.apiAvailable) {
        if (!res.ok || !data?.success) {
          onShowToast(data?.error || 'Wholesale purchase failed.');
          triggerSound?.('alert');
          return;
        }
      } else {
        data = staticBuyWholesaleVehicle(userProfile, {
          dealershipId: activeDealer.id,
          catalogId: wholesaleCatalogId,
          color: wholesaleColor,
          currency: payCurrency,
          externalDealership: activeDealer,
        });
        if (!data.success) {
          onShowToast(data.error || 'Wholesale purchase failed.');
          triggerSound?.('alert');
          return;
        }
      }
      syncWalletAndDocs(data.account);
      if (data.dealership) {
        await syncWorldDealershipToFirestore(data.dealership).catch(() => {});
      }
      await fetchState();
      onShowToast(`Stocked ${data.listing.name} into ${activeDealer.name} showroom inventory!`);
      triggerSound?.('coin');
    } catch {
      onShowToast('Network error buying wholesale vehicle.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleUpdateListingPrice = async (vehicleId: string) => {
    if (!activeDealer || busyKey) return;
    const price = Number(priceEdits[vehicleId]);
    if (!Number.isFinite(price) || price <= 0) {
      onShowToast('Enter a valid selling price.');
      return;
    }
    setBusyKey(`edit_${vehicleId}`);
    try {
      const token = await getToken();
      const res = await safeFetchApiJson('/api/dealerships/listing/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          dealershipId: activeDealer.id,
          vehicleId,
          ...(payCurrency === 'CAD' ? { sellingCAD: price } : { sellingNGN: price }),
        }),
      });
      let updatedDealer = res.data?.dealership;
      if (res.apiAvailable) {
        if (!res.ok) {
          onShowToast(res.data?.error || 'Could not update vehicle price.');
          return;
        }
      } else {
        const upOut = staticUpdateDealerListing({
          dealershipId: activeDealer.id,
          vehicleId,
          ...(payCurrency === 'CAD' ? { sellingCAD: price } : { sellingNGN: price }),
          externalDealership: activeDealer,
        });
        updatedDealer = upOut.dealership;
      }
      if (updatedDealer) {
        await syncWorldDealershipToFirestore(updatedDealer).catch(() => {});
      }
      await fetchState();
      onShowToast('Showroom sticker price updated.');
      triggerSound?.('stamp');
    } catch {
      onShowToast('Network error updating listing price.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleUpgradeShowroom = async () => {
    if (!activeDealer || busyKey) return;
    setBusyKey('upgrade');
    try {
      const token = await getToken();
      const res = await safeFetchApiJson('/api/dealerships/upgrade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          dealershipId: activeDealer.id,
          currency: payCurrency,
          requestId: `DLR_UPG_${Date.now()}`,
          profileHint: userProfile,
        }),
      });
      let data = res.data;
      if (res.apiAvailable) {
        if (!res.ok) {
          onShowToast(data?.error || 'Upgrade failed.');
          triggerSound?.('alert');
          return;
        }
      } else {
        data = staticUpgradeDealership(userProfile, {
          dealershipId: activeDealer.id,
          currency: payCurrency,
          externalDealership: activeDealer,
        });
        if (!data.success) {
          onShowToast(data.error || 'Upgrade failed.');
          triggerSound?.('alert');
          return;
        }
      }
      syncWalletAndDocs(data.account);
      if (data.dealership) {
        await syncWorldDealershipToFirestore(data.dealership).catch(() => {});
      }
      await fetchState();
      onShowToast(`Showroom expanded to Tier ${data.dealership.showroomLevel}!`);
      triggerSound?.('coin');
    } catch {
      onShowToast('Network error upgrading showroom.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleBuyVehicle = async (dealershipId: string, vehicleId: string) => {
    if (busyKey) return;
    setBusyKey(`buy_${vehicleId}`);
    try {
      const targetDealer = dealerships.find((d) => d.id === dealershipId);
      const token = await getToken();
      const res = await safeFetchApiJson('/api/dealerships/buy-vehicle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          dealershipId,
          vehicleId,
          currency: payCurrency,
          requestId: `DLR_BUY_${Date.now()}`,
          profileHint: userProfile,
        }),
      });
      let data = res.data;
      if (res.apiAvailable) {
        if (!res.ok || !data?.success) {
          onShowToast(data?.error || 'Vehicle purchase failed.');
          triggerSound?.('alert');
          await fetchState();
          return;
        }
      } else {
        data = staticBuyPublicVehicle(userProfile, {
          dealershipId,
          vehicleId,
          currency: payCurrency,
          externalDealership: targetDealer,
        });
        if (!data.success) {
          onShowToast(data.error || 'Vehicle purchase failed.');
          triggerSound?.('alert');
          return;
        }
      }
      if (onVehiclePurchased && data.buyerVehicleAsset) {
        onVehiclePurchased(data.buyerVehicleAsset, data.account);
      } else {
        syncWalletAndDocs(data.account);
      }
      if (data.dealership) {
        await syncWorldDealershipToFirestore(data.dealership).catch(() => {});
      }
      await fetchState();
      onShowToast(`Keys handed over! ${data.buyerVehicleAsset?.name || 'Vehicle'} added to your personal Garage!`);
      triggerSound?.('coin');
    } catch {
      onShowToast('Network error purchasing vehicle.');
    } finally {
      setBusyKey(null);
    }
  };

  const publicVehicles = dealerships.flatMap((dlr) =>
    (dlr.inventory || [])
      .filter((v: any) => v.status === 'AVAILABLE')
      .map((v: any) => ({ ...v, dealership: dlr }))
  ).filter((item) => {
    if (conditionFilter !== 'All' && item.condition !== conditionFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.brand.toLowerCase().includes(q) ||
      item.dealership.name.toLowerCase().includes(q) ||
      item.dealership.stateId.toLowerCase().includes(q)
    );
  });

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-2 text-zinc-400 text-xs">
        <Loader2 className="w-6 h-6 animate-spin text-sky-400" />
        <span>Loading National Auto Dealership Network...</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Wallet + Currency Toggle */}
      <div className="bg-zinc-950/90 border border-sky-500/30 rounded-2xl p-3 flex items-center justify-between gap-2">
        <div>
          <span className="text-[10px] font-mono uppercase text-zinc-400 block">Motor Trade Wallet</span>
          <span className="text-sm font-black font-mono tabular-nums text-sky-400">
            {payCurrency === 'CAD'
              ? formatCadFromCents(userProfile?.cadCents, userProfile?.bankCAD || 0)
              : formatNaira(userProfile?.bankNaira || 0)}
          </span>
        </div>
        <div className="flex bg-zinc-900 rounded-xl p-0.5 border border-zinc-800 text-[10px] font-bold">
          {(['NGN', 'CAD'] as const).map((cur) => (
            <button
              key={cur}
              type="button"
              onClick={() => setPayCurrency(cur)}
              className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                payCurrency === cur ? 'bg-sky-500 text-zinc-950 font-black' : 'text-zinc-400 hover:text-white'
              }`}
            >
              {cur}
            </button>
          ))}
        </div>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-2 gap-1 bg-zinc-950 p-1 rounded-2xl border border-zinc-800 text-[11px] font-bold">
        <button
          type="button"
          onClick={() => setTab('market')}
          className={`min-h-[38px] rounded-xl cursor-pointer ${
            tab === 'market' ? 'bg-sky-500 text-zinc-950 font-black' : 'text-zinc-400 hover:text-white'
          }`}
        >
          Showrooms &amp; Cars ({publicVehicles.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('owner')}
          className={`min-h-[38px] rounded-xl cursor-pointer ${
            tab === 'owner' ? 'bg-sky-500 text-zinc-950 font-black' : 'text-zinc-400 hover:text-white'
          }`}
        >
          My Dealership ({myDealerships.length})
        </button>
      </div>

      {/* TAB 1: PUBLIC SHOWROOMS & BUYING */}
      {tab === 'market' && (
        <div className="space-y-3">
          <div className="flex gap-1.5">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search model, dealer, state..."
              className="flex-1 min-h-[38px] bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-xs text-white"
            />
            {(['All', 'New', 'Used'] as const).map((cond) => (
              <button
                key={cond}
                type="button"
                onClick={() => setConditionFilter(cond)}
                className={`px-2.5 rounded-xl text-[10px] font-bold border cursor-pointer ${
                  conditionFilter === cond
                    ? 'bg-sky-500/25 border-sky-400 text-white'
                    : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                }`}
              >
                {cond}
              </button>
            ))}
          </div>

          {publicVehicles.length === 0 ? (
            <div className="bg-zinc-950/70 border border-zinc-800 rounded-2xl p-6 text-center space-y-2">
              <Car className="w-8 h-8 text-sky-400 mx-auto" />
              <p className="text-xs font-bold text-white">No Citizen Showroom Vehicles Listed Yet</p>
              <p className="text-[11px] text-zinc-400">
                Only real citizen-established dealerships appear across all servers. Open a dealership in{' '}
                <strong className="text-sky-300">My Dealership</strong> and import wholesale stock to launch the global auto market!
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {publicVehicles.map((item) => {
                const isOwn = item.dealership.ownerUid === userProfile?.uid;
                const priceLabel =
                  payCurrency === 'CAD'
                    ? `$${Number(item.sellingCAD).toLocaleString()} CAD`
                    : formatNaira(item.sellingNGN);
                return (
                  <div key={item.vehicleId} className="bg-zinc-950/90 border border-zinc-800 rounded-2xl p-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="text-2xl">{item.icon}</span>
                        <div>
                          <h4 className="text-xs font-black text-white">
                            {item.modelYear} {item.name}
                          </h4>
                          <p className="text-[10px] text-zinc-400">
                            {item.condition} · {item.color} · {item.mileageKm.toLocaleString()} km · +{item.speedBonus} Speed
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-mono tabular-nums font-black text-sky-400">{priceLabel}</span>
                    </div>

                    <p className="text-[11px] text-zinc-300">{item.description}</p>

                    <div className="flex items-center justify-between pt-1.5 border-t border-zinc-800/80 text-[10px]">
                      <div className="text-zinc-400">
                        Dealer: <strong className="text-white">{item.dealership.name}</strong> ({item.dealership.stateId.toUpperCase()})
                      </div>
                      <div className="flex items-center gap-1.5">
                        {onFlyToLocation && (
                          <button
                            type="button"
                            onClick={() =>
                              onFlyToLocation(item.dealership.x, item.dealership.y, item.dealership.name)
                            }
                            className="px-2 py-1 rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-200 font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <MapPin className="w-3 h-3 text-sky-400" /> Map
                          </button>
                        )}
                        {isOwn ? (
                          <span className="text-zinc-500 font-bold px-2">Your Stock</span>
                        ) : (
                          <button
                            type="button"
                            disabled={Boolean(busyKey)}
                            onClick={() => handleBuyVehicle(item.dealership.id, item.vehicleId)}
                            className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-zinc-950 font-black cursor-pointer disabled:opacity-50"
                          >
                            {busyKey === `buy_${item.vehicleId}` ? 'Buying...' : 'Buy Ride'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: DEALERSHIP OWNER PORTAL */}
      {tab === 'owner' && (
        <div className="space-y-4">
          {activeDealer && (
            <div className="bg-zinc-950/90 border border-sky-500/35 rounded-2xl p-3.5 space-y-3.5">
              {myDealerships.length > 1 && (
                <select
                  value={activeDealer.id}
                  onChange={(e) => setSelectedDealerId(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white font-bold"
                >
                  {myDealerships.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.tierName})
                    </option>
                  ))}
                </select>
              )}

              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="text-sm font-black text-white">{activeDealer.name}</h4>
                  <p className="text-[10px] text-zinc-400">
                    {activeDealer.tierName} · {activeDealer.stateId.toUpperCase()} · Showroom Tier {activeDealer.showroomLevel}/5
                  </p>
                </div>
                {onFlyToLocation && (
                  <button
                    type="button"
                    onClick={() => onFlyToLocation(activeDealer.x, activeDealer.y, activeDealer.name)}
                    className="px-2.5 py-1.5 rounded-xl bg-sky-500/20 border border-sky-500/40 text-sky-300 text-[10px] font-black flex items-center gap-1 cursor-pointer"
                  >
                    <MapPin className="w-3 h-3" /> 3D Map
                  </button>
                )}
              </div>

              {/* Financial Overview */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800">
                  <span className="text-[10px] text-zinc-400 block">Sales Revenue</span>
                  <span className="font-mono tabular-nums font-black text-emerald-400">
                    {payCurrency === 'CAD'
                      ? `$${Number(activeDealer.totalRevenueCAD || 0).toLocaleString()} CAD`
                      : formatNaira(activeDealer.totalRevenueNGN || 0)}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800">
                  <span className="text-[10px] text-zinc-400 block">Showroom Bays</span>
                  <span className="font-mono tabular-nums font-black text-sky-300">
                    {(activeDealer.inventory || []).filter((v: any) => v.status === 'AVAILABLE').length} / {activeDealer.maxSlots} Open
                  </span>
                </div>
              </div>

              {/* Buy Wholesale Stock */}
              <div className="space-y-2 pt-2 border-t border-zinc-800">
                <h5 className="text-[11px] font-black uppercase text-zinc-300">Wholesale Port Imports</h5>
                <select
                  value={wholesaleCatalogId}
                  onChange={(e) => setWholesaleCatalogId(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-2 text-xs text-white"
                >
                  {wholesaleCatalog.map((w) => (
                    <option key={w.catalogId} value={w.catalogId}>
                      {w.icon} {w.modelYear} {w.name} ({w.condition}) — Wholesale{' '}
                      {payCurrency === 'CAD' ? `$${w.wholesaleCAD.toLocaleString()} CAD` : formatNaira(w.wholesaleNGN)}
                    </option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={wholesaleColor}
                    onChange={(e) => setWholesaleColor(e.target.value)}
                    placeholder="Exterior Paint Color"
                    className="flex-1 bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-2 text-xs text-white"
                  />
                  <button
                    type="button"
                    disabled={Boolean(busyKey)}
                    onClick={handleWholesaleBuy}
                    className="px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-zinc-950 font-black text-xs cursor-pointer disabled:opacity-50"
                  >
                    Buy Wholesale
                  </button>
                </div>
              </div>

              {/* Showroom Inventory & Pricing */}
              <div className="space-y-2 pt-2 border-t border-zinc-800">
                <h5 className="text-[11px] font-black uppercase text-zinc-300">
                  Showroom Inventory ({activeDealer.inventory?.length || 0})
                </h5>
                {(activeDealer.inventory || []).length === 0 ? (
                  <p className="text-[11px] text-zinc-500">Showroom floor empty. Import wholesale vehicles above.</p>
                ) : (
                  <div className="space-y-2">
                    {activeDealer.inventory.map((v: any) => (
                      <div
                        key={v.vehicleId}
                        className="p-2.5 rounded-xl bg-zinc-900/80 border border-zinc-800 space-y-1.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-white truncate">
                            {v.icon} {v.modelYear} {v.name}
                          </span>
                          <span
                            className={`text-[10px] font-black px-2 py-0.5 rounded ${
                              v.status === 'SOLD'
                                ? 'bg-emerald-950/70 text-emerald-300'
                                : 'bg-sky-950/70 text-sky-300'
                            }`}
                          >
                            {v.status === 'SOLD' ? `Sold to @${v.soldToUsername}` : 'On Floor'}
                          </span>
                        </div>
                        {v.status === 'AVAILABLE' && (
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              placeholder={String(payCurrency === 'CAD' ? v.sellingCAD : v.sellingNGN)}
                              value={priceEdits[v.vehicleId] ?? ''}
                              onChange={(e) =>
                                setPriceEdits((prev) => ({ ...prev, [v.vehicleId]: e.target.value }))
                              }
                              className="flex-1 bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-1 text-[11px] text-white font-mono"
                            />
                            <button
                              type="button"
                              onClick={() => handleUpdateListingPrice(v.vehicleId)}
                              className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-sky-300 text-[10px] font-bold cursor-pointer"
                            >
                              Set Price
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={activeDealer.showroomLevel >= 5 || Boolean(busyKey)}
                onClick={handleUpgradeShowroom}
                className="w-full min-h-[40px] rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-sky-500/40 text-xs font-bold text-sky-300 cursor-pointer disabled:opacity-50"
              >
                {activeDealer.showroomLevel >= 5
                  ? 'Maximum Tier 5 Showroom Achieved'
                  : `Expand Showroom to Tier ${activeDealer.showroomLevel + 1} (+8 Bays · ${
                      payCurrency === 'CAD'
                        ? `$${(activeDealer.showroomLevel * 4500).toLocaleString()} CAD`
                        : formatNaira(activeDealer.showroomLevel * 4_200_000)
                    })`}
              </button>
            </div>
          )}

          {/* Open New Dealership */}
          <form onSubmit={handleEstablish} className="bg-zinc-950/90 border border-zinc-800 rounded-2xl p-3.5 space-y-3">
            <div className="flex items-center gap-2">
              <Store className="w-4 h-4 text-sky-400" />
              <h4 className="text-xs font-black uppercase text-white">Launch Auto Dealership ({currentStateName})</h4>
            </div>

            <input
              type="text"
              required
              placeholder="Dealership Name (e.g., Victoria Island Exotic Motors)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="w-full min-h-[40px] bg-zinc-900 border border-zinc-700 rounded-xl px-3 text-xs text-white"
            />

            <select
              value={newTierId}
              onChange={(e) => setNewTierId(e.target.value)}
              className="w-full min-h-[40px] bg-zinc-900 border border-zinc-700 rounded-xl px-3 text-xs text-white"
            >
              {tiers.map((t) => {
                const total =
                  payCurrency === 'CAD'
                    ? `$${(t.startupCostCAD + t.licenseCostCAD).toLocaleString()} CAD`
                    : formatNaira(t.startupCostNGN + t.licenseCostNGN);
                return (
                  <option key={t.id} value={t.id}>
                    {t.name} · {total} ({t.baseSlots} showroom bays)
                  </option>
                );
              })}
            </select>

            <input
              type="text"
              placeholder="Showroom Tagline"
              value={newTagline}
              onChange={(e) => setNewTagline(e.target.value)}
              className="w-full min-h-[38px] bg-zinc-900 border border-zinc-700 rounded-xl px-3 text-xs text-white"
            />

            <div className="grid grid-cols-3 gap-2 text-[10px]">
              <div>
                <span className="text-zinc-400 block mb-1">Showroom Accent</span>
                <input
                  type="color"
                  value={newColor}
                  onChange={(e) => setNewColor(e.target.value)}
                  className="w-full h-9 rounded-lg bg-zinc-900 border border-zinc-700 cursor-pointer"
                />
              </div>
              <div>
                <span className="text-zinc-400 block mb-1">Map X ({newX}%)</span>
                <input
                  type="range"
                  min={18}
                  max={82}
                  value={newX}
                  onChange={(e) => setNewX(Number(e.target.value))}
                  className="w-full accent-sky-400"
                />
              </div>
              <div>
                <span className="text-zinc-400 block mb-1">Map Y ({newY}%)</span>
                <input
                  type="range"
                  min={18}
                  max={82}
                  value={newY}
                  onChange={(e) => setNewY(Number(e.target.value))}
                  className="w-full accent-sky-400"
                />
              </div>
            </div>

            {selectedTierSpec && (
              <div className="p-2.5 rounded-xl bg-zinc-900/80 border border-zinc-800 text-[11px] flex justify-between">
                <span className="text-zinc-400">Showroom + Trade License:</span>
                <span className="font-mono tabular-nums font-black text-sky-400">
                  {payCurrency === 'CAD'
                    ? `$${(selectedTierSpec.startupCostCAD + selectedTierSpec.licenseCostCAD).toLocaleString()} CAD`
                    : formatNaira(selectedTierSpec.startupCostNGN + selectedTierSpec.licenseCostNGN)}
                </span>
              </div>
            )}

            <button
              type="submit"
              disabled={Boolean(busyKey)}
              className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-zinc-950 font-black text-xs cursor-pointer disabled:opacity-50"
            >
              {busyKey === 'establish' ? 'Establishing Showroom...' : 'Establish Auto Dealership'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
