import React, { useState, useRef } from 'react';
import {
  Play,
  Settings,
  UserCheck,
  RotateCcw,
  LogOut,
  MapPin,
  Briefcase,
  ShieldCheck,
  Volume2,
  VolumeX,
  Cloud,
  Download,
  Upload,
  LogIn,
  UserPlus,
  KeyRound,
  X,
  AlertTriangle,
  Building2,
  GraduationCap,
  Car,
  Landmark,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import { EmeraldAtmosphere } from './EmeraldAtmosphere';
import { CharacterRenderer } from './CharacterRenderer';
import { UserProfile, StateData } from '../types/game';
import { formatNairaFromKobo, formatCadFromCents } from '../utils/formatNaira';
import { exportSaveFile, importSaveFile, loadSavedGame, saveGameState } from '../utils/saveGameManager';

export type AuthEntryMode = 'login' | 'signup' | 'forgot';

interface HomeScreenProps {
  currentUser: UserProfile | null;
  currentState: StateData;
  locationMode: 'NIGERIA' | 'INTERNATIONAL';
  energy: number;
  hunger: number;
  health: number;
  happiness: number;
  ownedPropertiesCount: number;
  ownedVehiclesCount: number;
  ownedBusinessesCount: number;
  cloudSyncStatus?: string;
  isMusicMuted: boolean;
  onToggleMusicMute: () => void;
  onTriggerCloudSync: () => void;
  onContinueLife: () => void;
  onStartNewLife: () => void;
  onLogout: () => Promise<void> | void;
  onOpenAuth: (mode: AuthEntryMode) => void;
  onShowToast: (msg: string) => void;
  onImportedSaveReload?: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  currentUser,
  currentState,
  locationMode,
  energy,
  hunger,
  health,
  happiness,
  ownedPropertiesCount,
  ownedVehiclesCount,
  ownedBusinessesCount,
  cloudSyncStatus,
  isMusicMuted,
  onToggleMusicMute,
  onTriggerCloudSync,
  onContinueLife,
  onStartNewLife,
  onLogout,
  onOpenAuth,
  onShowToast,
  onImportedSaveReload,
}) => {
  const [activeModal, setActiveModal] = useState<'summary' | 'settings' | 'confirm_new_life' | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isAbroad = locationMode === 'INTERNATIONAL' || currentState?.id === 'canada';
  const displayLocation = isAbroad
    ? 'Canada (International)'
    : `${currentState?.name || 'Lagos'} State, Nigeria`;

  const displayName = currentUser
    ? [currentUser.firstName, currentUser.lastName].filter(Boolean).join(' ').trim() ||
      `@${currentUser.username}`
    : '';

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const imported = await importSaveFile(file);
      if (imported && saveGameState(imported)) {
        onShowToast('Save file imported! Reloading saved life...');
        onImportedSaveReload?.();
        setActiveModal(null);
      } else {
        onShowToast('Invalid Naija Life save file.');
      }
    } catch {
      onShowToast('Could not read selected save file.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="fixed inset-0 w-screen h-screen min-h-[100dvh] z-40 bg-[#030a06] text-[#f4f7f5] select-none overflow-y-auto overflow-x-hidden">
      <EmeraldAtmosphere />

      {/* Subtle architectural grid backdrop */}
      <div
        className="pointer-events-none fixed inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            'linear-gradient(to right, #34d399 1px, transparent 1px), linear-gradient(to bottom, #34d399 1px, transparent 1px)',
          backgroundSize: '56px 56px',
        }}
      />

      <div className="relative z-10 w-full max-w-6xl mx-auto min-h-full flex flex-col justify-between py-6 px-4 sm:px-8 lg:px-10 gap-6">
        {/* Top Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-emerald-900/50 pb-4">
          <div className="flex items-center gap-3.5">
            <div className="nl-emblem-float w-12 h-12 sm:w-14 sm:h-14 rounded-2xl overflow-hidden border border-emerald-400/50 bg-[#06180f] shadow-[0_12px_36px_rgba(16,185,129,0.25)] shrink-0">
              <img src="/nl-logo.png" alt="Naija Life" className="w-full h-full object-cover" />
            </div>
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-black tracking-tight text-white">
                Naija Life
              </h1>
              <p className="text-xs text-emerald-300/80 font-medium">
                36 Real Nigerian States · Live Multi-Bank Economy · 3D Cities
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onToggleMusicMute}
              className="min-h-[44px] px-3.5 rounded-xl bg-zinc-900/80 hover:bg-zinc-800 border border-emerald-900/60 text-xs font-semibold text-emerald-200 flex items-center gap-2 cursor-pointer transition-colors"
            >
              {isMusicMuted ? <VolumeX className="w-4 h-4 text-zinc-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
              <span className="hidden sm:inline">{isMusicMuted ? 'Audio Muted' : 'Audio On'}</span>
            </button>

            {currentUser && (
              <button
                type="button"
                onClick={() => setActiveModal('settings')}
                className="min-h-[44px] px-3.5 rounded-xl bg-zinc-900/80 hover:bg-zinc-800 border border-emerald-900/60 text-xs font-semibold text-emerald-200 flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Settings className="w-4 h-4 text-emerald-400" />
                <span>Settings</span>
              </button>
            )}
          </div>
        </header>

        {/* Main Content */}
        {currentUser ? (
          <main className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center my-auto">
            {/* Left / Center Primary Player Hero Card */}
            <section className="lg:col-span-7 bg-[#06140d]/90 backdrop-blur-xl border border-emerald-500/30 rounded-3xl p-6 sm:p-8 shadow-[0_24px_80px_rgba(0,0,0,0.65)] space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                {/* Character Portrait Frame */}
                <div className="w-28 h-32 sm:w-32 sm:h-36 rounded-2xl bg-gradient-to-b from-emerald-950/90 to-zinc-950 border border-emerald-500/40 flex items-center justify-center overflow-hidden shrink-0 shadow-inner relative">
                  <div className="scale-[0.88] origin-center">
                    <CharacterRenderer avatar={currentUser.avatar} size="md" />
                  </div>
                </div>

                {/* Citizen Details */}
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Saved Citizen Session Active</span>
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-black text-white truncate">
                    {displayName}
                  </h2>
                  <p className="text-sm font-mono text-emerald-300/90">
                    @{currentUser.username}
                    {currentUser.walletAccountNumber ? ` · Acct ${currentUser.walletAccountNumber}` : ''}
                  </p>
                  <div className="flex items-center gap-2 text-xs sm:text-sm text-zinc-300 pt-1">
                    <MapPin className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span className="truncate font-medium">{displayLocation}</span>
                  </div>
                </div>
              </div>

              {/* Financial Overview Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="rounded-2xl bg-zinc-950/80 border border-emerald-800/40 p-4">
                  <span className="text-[11px] uppercase tracking-wider text-zinc-400 font-semibold block">
                    Nigerian Bank Balance
                  </span>
                  <span className="text-xl sm:text-2xl font-black font-mono tabular-nums text-emerald-400 mt-1 block">
                    {formatNairaFromKobo(currentUser.ngnKobo, currentUser.bankNaira || 0)}
                  </span>
                </div>
                <div className="rounded-2xl bg-zinc-950/80 border border-emerald-800/40 p-4">
                  <span className="text-[11px] uppercase tracking-wider text-zinc-400 font-semibold block">
                    Canadian Balance (CAD)
                  </span>
                  <span className="text-xl sm:text-2xl font-black font-mono tabular-nums text-emerald-100 mt-1 block">
                    {formatCadFromCents(currentUser.cadCents, currentUser.bankCAD || 0)}
                  </span>
                </div>
              </div>

              {/* Primary CTA: CONTINUE LIFE */}
              <div className="space-y-3 pt-1">
                <button
                  type="button"
                  onClick={onContinueLife}
                  className="w-full min-h-[56px] py-4 px-6 rounded-2xl bg-gradient-to-r from-emerald-500 via-emerald-600 to-green-600 hover:from-emerald-400 hover:to-green-500 text-zinc-950 font-black text-base sm:text-lg tracking-wide flex items-center justify-center gap-3 shadow-[0_14px_40px_rgba(16,185,129,0.4)] active:scale-[0.99] transition-all cursor-pointer"
                >
                  <Play className="w-5 h-5 fill-current" />
                  <span>CONTINUE LIFE</span>
                </button>

                {/* Secondary Action Row */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveModal('summary')}
                    className="min-h-[44px] px-3 py-2.5 rounded-xl bg-zinc-900/90 hover:bg-zinc-800 border border-zinc-700/80 text-xs font-bold text-zinc-100 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <UserCheck className="w-4 h-4 text-emerald-400" />
                    <span>Account Summary</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveModal('settings')}
                    className="min-h-[44px] px-3 py-2.5 rounded-xl bg-zinc-900/90 hover:bg-zinc-800 border border-zinc-700/80 text-xs font-bold text-zinc-100 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Settings className="w-4 h-4 text-emerald-400" />
                    <span>Settings</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveModal('confirm_new_life')}
                    className="min-h-[44px] px-3 py-2.5 rounded-xl bg-zinc-900/90 hover:bg-amber-950/60 border border-zinc-700/80 hover:border-amber-500/40 text-xs font-bold text-amber-200 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-4 h-4 text-amber-400" />
                    <span>Start New Life</span>
                  </button>

                  <button
                    type="button"
                    disabled={isLoggingOut}
                    onClick={async () => {
                      setIsLoggingOut(true);
                      try {
                        await onLogout();
                      } finally {
                        setIsLoggingOut(false);
                      }
                    }}
                    className="min-h-[44px] px-3 py-2.5 rounded-xl bg-zinc-900/90 hover:bg-red-950/60 border border-zinc-700/80 hover:border-red-500/40 text-xs font-bold text-red-200 flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60"
                  >
                    <LogOut className="w-4 h-4 text-red-400" />
                    <span>{isLoggingOut ? 'Signing Out...' : 'Log Out'}</span>
                  </button>
                </div>
              </div>
            </section>

            {/* Right Panel: Quick World & Vital Snapshot */}
            <aside className="lg:col-span-5 space-y-4">
              <div className="bg-[#06140d]/85 backdrop-blur-lg border border-emerald-900/60 rounded-3xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black uppercase tracking-wider text-emerald-300">
                    Life Status Snapshot
                  </h3>
                  <span className="text-[11px] font-mono text-zinc-400">
                    Cloud: {cloudSyncStatus || 'Synced'}
                  </span>
                </div>

                {/* Vitals bars */}
                <div className="space-y-3 text-xs">
                  {[
                    { label: 'Energy', val: energy, color: 'bg-emerald-400' },
                    { label: 'Health', val: health, color: 'bg-teal-400' },
                    { label: 'Happiness', val: happiness, color: 'bg-lime-400' },
                    { label: 'Nutrition', val: hunger, color: 'bg-amber-400' },
                  ].map((vital) => (
                    <div key={vital.label} className="space-y-1">
                      <div className="flex justify-between font-medium text-zinc-300">
                        <span>{vital.label}</span>
                        <span className="font-mono tabular-nums">{Math.round(vital.val)}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-zinc-900 overflow-hidden border border-zinc-800">
                        <div
                          className={`h-full ${vital.color} transition-all duration-500`}
                          style={{ width: `${Math.max(0, Math.min(100, vital.val))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Owned Portfolio Counts */}
                <div className="grid grid-cols-3 gap-2.5 pt-2 border-t border-emerald-900/50 text-center">
                  <div className="rounded-xl bg-zinc-950/75 p-2.5 border border-zinc-800/80">
                    <span className="text-lg font-black font-mono tabular-nums text-white block">
                      {ownedPropertiesCount}
                    </span>
                    <span className="text-[10px] text-zinc-400 uppercase font-semibold">Properties</span>
                  </div>
                  <div className="rounded-xl bg-zinc-950/75 p-2.5 border border-zinc-800/80">
                    <span className="text-lg font-black font-mono tabular-nums text-white block">
                      {ownedVehiclesCount}
                    </span>
                    <span className="text-[10px] text-zinc-400 uppercase font-semibold">Vehicles</span>
                  </div>
                  <div className="rounded-xl bg-zinc-950/75 p-2.5 border border-zinc-800/80">
                    <span className="text-lg font-black font-mono tabular-nums text-white block">
                      {ownedBusinessesCount}
                    </span>
                    <span className="text-[10px] text-zinc-400 uppercase font-semibold">Businesses</span>
                  </div>
                </div>
              </div>

              <div className="bg-[#06140d]/70 border border-emerald-900/50 rounded-2xl p-4 flex items-center gap-3">
                <Sparkles className="w-5 h-5 text-emerald-400 shrink-0" />
                <p className="text-xs text-emerald-100/80 leading-relaxed">
                  New updates live: Open a 3D Campus in <strong className="text-white">My School</strong>, trade rides in <strong className="text-white">My Dealership</strong>, and manage multi-bank PIN transfers in <strong className="text-white">BANK</strong>.
                </p>
              </div>
            </aside>
          </main>
        ) : (
          /* LOGGED-OUT LANDING HOME SCREEN */
          <main className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center my-auto">
            <section className="lg:col-span-7 space-y-6">
              <div className="space-y-4">
                <p className="text-xs font-mono font-bold uppercase tracking-[0.2em] text-emerald-400">
                  Nigeria &amp; Canada Open-World Life Simulation
                </p>
                <h2 className="font-display text-3xl sm:text-5xl font-black text-white leading-[1.1] tracking-tight text-balance">
                  Build Your Empire Across 36 Nigerian States &amp; Beyond.
                </h2>
                <p className="text-sm sm:text-base text-emerald-100/75 max-w-2xl leading-relaxed">
                  Start your story in Lagos, Abuja, Port Harcourt, or any Nigerian state. Work hustles, buy laptops &amp; furnishings for your 3D home, launch schools or auto dealerships on the 3D city map, and bank across currencies.
                </p>
              </div>

              {/* Feature Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2">
                <div className="rounded-2xl bg-[#06140d]/85 border border-emerald-900/60 p-4 flex items-start gap-3">
                  <GraduationCap className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-bold text-white">Found &amp; Study in Schools</h3>
                    <p className="text-xs text-zinc-400 mt-0.5">Construct real 3D campuses on the map or enroll to earn certificates.</p>
                  </div>
                </div>
                <div className="rounded-2xl bg-[#06140d]/85 border border-emerald-900/60 p-4 flex items-start gap-3">
                  <Car className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-bold text-white">Own Auto Dealerships</h3>
                    <p className="text-xs text-zinc-400 mt-0.5">Stock wholesale cars, set showroom prices, and sell directly to citizens.</p>
                  </div>
                </div>
                <div className="rounded-2xl bg-[#06140d]/85 border border-emerald-900/60 p-4 flex items-start gap-3">
                  <Landmark className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-bold text-white">Multi-Bank Financial Hub</h3>
                    <p className="text-xs text-zinc-400 mt-0.5">Create NGN &amp; CAD accounts protected by dedicated bank PINs &amp; passwords.</p>
                  </div>
                </div>
                <div className="rounded-2xl bg-[#06140d]/85 border border-emerald-900/60 p-4 flex items-start gap-3">
                  <Building2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-bold text-white">Living 3D Aerial Cities</h3>
                    <p className="text-xs text-zinc-400 mt-0.5">Explore distinct 3D buildings, enter interiors, and customize your home.</p>
                  </div>
                </div>
              </div>
            </section>

            {/* Right Auth Action Card */}
            <aside className="lg:col-span-5 bg-[#06140d]/92 backdrop-blur-xl border border-emerald-500/35 rounded-3xl p-6 sm:p-8 shadow-[0_24px_80px_rgba(0,0,0,0.65)] space-y-5">
              <div className="space-y-1.5">
                <h3 className="text-xl font-black text-white">Enter Naija Life</h3>
                <p className="text-xs text-zinc-400">
                  Sign in to resume your saved cloud life, create a new citizen account, or recover access.
                </p>
              </div>

              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="w-full min-h-[52px] py-3.5 px-5 rounded-2xl bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-400 hover:to-green-500 text-zinc-950 font-black text-sm sm:text-base flex items-center justify-center gap-2.5 shadow-[0_12px_32px_rgba(16,185,129,0.35)] cursor-pointer transition-all"
                >
                  <LogIn className="w-5 h-5" />
                  <span>Login to Account</span>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="w-full min-h-[48px] py-3 px-5 rounded-2xl bg-zinc-900 hover:bg-zinc-800 border border-emerald-500/40 text-emerald-200 font-bold text-sm flex items-center justify-center gap-2.5 cursor-pointer transition-colors"
                >
                  <UserPlus className="w-4 h-4 text-emerald-400" />
                  <span>Sign Up · Create Citizen</span>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenAuth('forgot')}
                  className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-transparent hover:bg-zinc-900/80 border border-zinc-800 text-zinc-300 hover:text-white font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <KeyRound className="w-4 h-4 text-zinc-400" />
                  <span>Forgot Password</span>
                </button>
              </div>

              <p className="text-[11px] text-zinc-500 text-center pt-2 border-t border-emerald-950">
                Your wallets, properties, inventory, and career stay encrypted in the cloud.
              </p>
            </aside>
          </main>
        )}

        {/* Footer */}
        <footer className="text-[11px] text-zinc-500 flex flex-wrap items-center justify-between gap-2 border-t border-emerald-950/60 pt-3">
          <span>Naija Life · Authentic Life Simulation</span>
          <span>Encrypted Cloud Persistence Enabled</span>
        </footer>
      </div>

      {/* ACCOUNT SUMMARY MODAL */}
      {activeModal === 'summary' && currentUser && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#06140d] border border-emerald-500/40 rounded-3xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-emerald-900/50 pb-3">
              <div className="flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-emerald-400" />
                <h3 className="text-base font-black text-white">Citizen Account Summary</h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="w-9 h-9 rounded-xl bg-zinc-900 hover:bg-zinc-800 flex items-center justify-center text-zinc-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between py-1.5 border-b border-zinc-800/70">
                <span className="text-zinc-400">Citizen Handle</span>
                <span className="font-mono font-bold text-white">@{currentUser.username}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-zinc-800/70">
                <span className="text-zinc-400">Social Tier</span>
                <span className="font-bold uppercase text-emerald-300">{currentUser.socialClass || 'citizen'}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-zinc-800/70">
                <span className="text-zinc-400">Laptops Owned</span>
                <span className="font-mono tabular-nums font-bold text-white">
                  {Array.isArray(currentUser.ownedLaptops) ? currentUser.ownedLaptops.length : 0}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-zinc-800/70">
                <span className="text-zinc-400">Coding Level / XP</span>
                <span className="font-mono tabular-nums font-bold text-emerald-300">
                  Lv.{currentUser.codingLevel || 1} ({currentUser.codingXp || 0} XP)
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-zinc-800/70">
                <span className="text-zinc-400">Documents &amp; Certificates</span>
                <span className="font-mono tabular-nums font-bold text-white">
                  {Array.isArray(currentUser.ownedDocuments) ? currentUser.ownedDocuments.length : 0}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-zinc-800/70">
                <span className="text-zinc-400">Inventory Items</span>
                <span className="font-mono tabular-nums font-bold text-white">
                  {Array.isArray(currentUser.inventory) ? currentUser.inventory.length : 0}
                </span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-zinc-400">Starter Loan Balance</span>
                <span className="font-mono tabular-nums font-bold text-amber-300">
                  ₦{(currentUser.loanBalanceNGN || 0).toLocaleString()}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setActiveModal(null);
                onContinueLife();
              }}
              className="w-full min-h-[46px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-sm cursor-pointer"
            >
              Resume Life
            </button>
          </div>
        </div>
      )}

      {/* SETTINGS MODAL */}
      {activeModal === 'settings' && currentUser && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#06140d] border border-emerald-500/40 rounded-3xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-emerald-900/50 pb-3">
              <div className="flex items-center gap-2">
                <Settings className="w-5 h-5 text-emerald-400" />
                <h3 className="text-base font-black text-white">Naija Life Settings</h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="w-9 h-9 rounded-xl bg-zinc-900 hover:bg-zinc-800 flex items-center justify-center text-zinc-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                onClick={onToggleMusicMute}
                className="w-full min-h-[46px] px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 flex items-center justify-between text-xs font-bold text-white cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  {isMusicMuted ? <VolumeX className="w-4 h-4 text-zinc-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
                  Background Broadcast Audio
                </span>
                <span className={isMusicMuted ? 'text-zinc-400' : 'text-emerald-400'}>
                  {isMusicMuted ? 'Muted' : 'Enabled'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onTriggerCloudSync();
                  onShowToast('Cloud save synchronization triggered.');
                }}
                className="w-full min-h-[46px] px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 flex items-center justify-between text-xs font-bold text-white cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Cloud className="w-4 h-4 text-emerald-400" />
                  Sync Save to Cloud Now
                </span>
                <span className="text-emerald-300 font-mono text-[11px]">
                  {cloudSyncStatus || 'Synced'}
                </span>
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const saved = loadSavedGame();
                    if (!saved) {
                      onShowToast('Enter the city once to generate a local backup save file.');
                      return;
                    }
                    exportSaveFile(saved);
                    onShowToast('Backup save file exported!');
                  }}
                  className="min-h-[44px] px-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold text-zinc-200 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4 text-emerald-400" />
                  <span>Export Save</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[44px] px-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold text-zinc-200 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-emerald-400" />
                  <span>Import Save</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json"
                  onChange={handleImportFile}
                  className="hidden"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRM START NEW LIFE MODAL */}
      {activeModal === 'confirm_new_life' && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-zinc-950 border border-amber-500/45 rounded-3xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2.5 text-amber-400">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h3 className="text-base font-black text-white">Start a Fresh New Life?</h3>
            </div>
            <p className="text-xs text-zinc-300 leading-relaxed">
              This begins a fresh Day 1 chapter in Nigeria with starter stats and properties while keeping your registered citizen login active.
            </p>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="min-h-[44px] rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold text-zinc-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveModal(null);
                  onStartNewLife();
                  onContinueLife();
                }}
                className="min-h-[44px] rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-black cursor-pointer"
              >
                Start New Life
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
