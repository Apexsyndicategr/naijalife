import React, { useState, useEffect, useCallback } from 'react';
import {
  Landmark,
  ShieldCheck,
  KeyRound,
  Send,
  LogOut,
  Plus,
  History,
  ArrowRightLeft,
  Lock,
  Loader2,
  PiggyBank,
  CheckCircle2,
} from 'lucide-react';
import { auth } from '../firebase';
import { UserProfile } from '../types/game';
import {
  formatNaira,
  formatNairaFromKobo,
  formatCadFromCents,
  formatFullDigitsFromMinor,
  formatFullNumberDigits,
} from '../utils/formatNaira';
import {
  addMinorUnits,
  majorToMinor,
  minorToMajorNumber,
  parseMinorString,
  subtractMinorUnits,
} from '../utils/bigMoney';
import {
  executeServerFxExchange,
  executeServerSavings,
} from '../services/economyService';
import { SHARED_BANK_CATALOG } from '../data/sharedEcosystemCatalogs';
import {
  safeFetchApiJson,
  staticBankTransfer,
  staticChangeBankPin,
  staticCreateBankAccount,
  staticGetBankState,
  staticLoginBankAccount,
  staticSetupBankCredentials,
} from '../utils/staticApiFallback';

interface BankPhoneAppProps {
  userProfile: UserProfile | null;
  moneyNGN: number;
  currentStateId: string;
  persistProfileUpdate: (next: UserProfile) => void;
  debitNGNProfile: (amount: number, extra?: Partial<UserProfile>) => boolean;
  onCurrencyExchange?: (payload: {
    direction: 'ngn_to_cad' | 'cad_to_ngn';
    sourceAmount: number;
    targetAmount: number;
    receipts: any[];
    ngnKobo?: string;
    cadCents?: string;
  }) => void;
  onLogAction: (category: 'finance' | 'career' | 'lifestyle' | 'social', text: string) => void;
  onShowToast: (msg: string) => void;
  triggerSound?: (type: 'coin' | 'alert' | 'stamp' | 'success') => void;
}

const CAD_TO_NGN_RATE = 960.54;
const FX_SPREAD = 0.992;

export const BankPhoneApp: React.FC<BankPhoneAppProps> = ({
  userProfile,
  moneyNGN,
  currentStateId,
  persistProfileUpdate,
  debitNGNProfile,
  onCurrencyExchange,
  onLogAction,
  onShowToast,
  triggerSound,
}) => {
  const [section, setSection] = useState<'hub' | 'account' | 'create' | 'vaults'>('hub');
  const [accountTab, setAccountTab] = useState<'transfer' | 'history' | 'pin'>('transfer');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [banks, setBanks] = useState<any[]>(SHARED_BANK_CATALOG);
  const [accounts, setAccounts] = useState<any[]>([]);

  // Active logged-in bank session (strictly independent of Naija Life Firebase auth)
  const [bankTokensByAcctId, setBankTokensByAcctId] = useState<Record<string, string>>({});
  const [activeAccountId, setActiveAccountId] = useState<string | null>(null);

  // Setup / Login prompts
  const [authModalAcct, setAuthModalAcct] = useState<any | null>(null);
  const [authPasswordInput, setAuthPasswordInput] = useState('');
  const [setupPinInput, setSetupPinInput] = useState('');
  const [setupHolderInput, setSetupHolderInput] = useState('');

  // Create New Account form
  const [newBankId, setNewBankId] = useState('unity_ng');
  const [newHolderName, setNewHolderName] = useState('');
  const [newBankPassword, setNewBankPassword] = useState('');
  const [newPin4, setNewPin4] = useState('');
  const [newInitDeposit, setNewInitDeposit] = useState('0');

  // Transfer form
  const [toIdentifier, setToIdentifier] = useState('');
  const [toBankId, setToBankId] = useState('');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferPin4, setTransferPin4] = useState('');
  const [transferNote, setTransferNote] = useState('');

  // Change PIN form
  const [pinPwd, setPinPwd] = useState('');
  const [oldPin, setOldPin] = useState('');
  const [nextPin, setNextPin] = useState('');

  // Legacy Savings, Loan & Direct FX vault state
  const [vaultCountry, setVaultCountry] = useState<'NGN' | 'CAD'>(
    currentStateId === 'canada' ? 'CAD' : 'NGN'
  );
  const [savingsAmount, setSavingsAmount] = useState<number>(50000);
  const [cadSavingsAmount, setCadSavingsAmount] = useState<number>(100);
  const [repayLoanAmount, setRepayLoanAmount] = useState<number>(0);
  const [fxDirection, setFxDirection] = useState<'ngn_to_cad' | 'cad_to_ngn'>('ngn_to_cad');
  const [fxAmount, setFxAmount] = useState<number>(100000);

  const getToken = async () => {
    const t = await auth.currentUser?.getIdToken().catch(() => null);
    return t || '';
  };

  const syncEconomyWallet = useCallback(
    (econAcc: any) => {
      if (!userProfile || !econAcc) return;
      persistProfileUpdate({
        ...userProfile,
        ngnKobo: econAcc.ngnKobo ?? userProfile.ngnKobo,
        cadCents: econAcc.cadCents ?? userProfile.cadCents,
        bankNaira: typeof econAcc.ngnMajor === 'number' ? econAcc.ngnMajor : userProfile.bankNaira,
        bankCAD: typeof econAcc.cadMajor === 'number' ? econAcc.cadMajor : userProfile.bankCAD,
        receipts: Array.isArray(econAcc.receipts) ? econAcc.receipts : userProfile.receipts,
      });
    },
    [userProfile, persistProfileUpdate]
  );

  const fetchBankState = useCallback(async () => {
    try {
      const token = await getToken();
      if (token) {
        const res = await safeFetchApiJson('/api/banking/state', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.apiAvailable && res.ok && res.data?.success) {
          setBanks(res.data.banks || SHARED_BANK_CATALOG);
          setAccounts(res.data.accounts || []);
          return;
        }
      }
      const fallback = staticGetBankState(userProfile);
      setBanks(fallback.banks);
      setAccounts(fallback.accounts);
    } catch {
      const fallback = staticGetBankState(userProfile);
      setBanks(fallback.banks);
      setAccounts(fallback.accounts);
    } finally {
      setLoading(false);
    }
  }, [userProfile]);

  useEffect(() => {
    fetchBankState();
  }, [fetchBankState]);

  const activeAccount = accounts.find((a) => a.accountId === activeAccountId) || null;
  const activeBankToken = activeAccount ? bankTokensByAcctId[activeAccount.accountId] : '';

  const openAccountPortal = (acct: any) => {
    if (acct.credentialsConfigured && bankTokensByAcctId[acct.accountId]) {
      setActiveAccountId(acct.accountId);
      setSection('account');
      return;
    }
    setAuthModalAcct(acct);
    setAuthPasswordInput('');
    setSetupPinInput('');
    setSetupHolderInput(acct.holderName || `${userProfile?.firstName || ''} ${userProfile?.lastName || ''}`.trim() || `@${userProfile?.username || ''}`);
  };

  const handleActivateOrLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authModalAcct || busy) return;
    setBusy(true);
    try {
      const token = await getToken();
      if (!authModalAcct.credentialsConfigured) {
        let data: any = null;
        if (token) {
          const res = await safeFetchApiJson('/api/banking/setup-credentials', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({
              accountId: authModalAcct.accountId,
              holderName: setupHolderInput,
              bankPassword: authPasswordInput,
              pin4: setupPinInput,
            }),
          });
          if (res.apiAvailable) {
            if (!res.ok || !res.data?.success) {
              onShowToast(res.data?.error || 'Could not activate bank credentials.');
              triggerSound?.('alert');
              return;
            }
            data = res.data;
          }
        }
        if (!data) {
          const fb = staticSetupBankCredentials(userProfile, {
            accountId: authModalAcct.accountId,
            holderName: setupHolderInput,
            bankPassword: authPasswordInput,
            pin4: setupPinInput,
          });
          if (!fb.success) {
            onShowToast(fb.error || 'Could not activate bank credentials.');
            triggerSound?.('alert');
            return;
          }
          data = fb;
        }
        setBankTokensByAcctId((prev) => ({ ...prev, [authModalAcct.accountId]: data.bankToken }));
        setActiveAccountId(authModalAcct.accountId);
        setAuthModalAcct(null);
        setSection('account');
        await fetchBankState();
        onShowToast(`${data.account.bankName} password & 4-digit PIN encrypted and activated!`);
        triggerSound?.('coin');
      } else {
        let data: any = null;
        if (token) {
          const res = await safeFetchApiJson('/api/banking/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({
              bankId: authModalAcct.bankId,
              accountNumberOrId: authModalAcct.accountId,
              bankPassword: authPasswordInput,
            }),
          });
          if (res.apiAvailable) {
            if (!res.ok || !res.data?.success) {
              onShowToast(res.data?.error || 'Incorrect bank password.');
              triggerSound?.('alert');
              return;
            }
            data = res.data;
          }
        }
        if (!data) {
          const fb = staticLoginBankAccount(userProfile, {
            accountNumberOrId: authModalAcct.accountId,
            bankPassword: authPasswordInput,
          });
          if (!fb.success) {
            onShowToast(fb.error || 'Incorrect bank password.');
            triggerSound?.('alert');
            return;
          }
          data = fb;
        }
        setBankTokensByAcctId((prev) => ({ ...prev, [authModalAcct.accountId]: data.bankToken }));
        setActiveAccountId(authModalAcct.accountId);
        setAuthModalAcct(null);
        setSection('account');
        await fetchBankState();
        onShowToast(`Signed into ${data.account.bankName} (${data.account.accountNumber}).`);
        triggerSound?.('stamp');
      }
    } catch {
      onShowToast('Network error signing into bank account.');
      triggerSound?.('alert');
    } finally {
      setBusy(false);
    }
  };

  const handleBankLogout = async () => {
    if (!activeAccount) return;
    const tok = bankTokensByAcctId[activeAccount.accountId];
    if (tok && !tok.startsWith('sbt_')) {
      const token = await getToken();
      if (token) {
        await fetch('/api/banking/logout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ bankToken: tok }),
        }).catch(() => {});
      }
    }
    setBankTokensByAcctId((prev) => {
      const copy = { ...prev };
      delete copy[activeAccount.accountId];
      return copy;
    });
    setActiveAccountId(null);
    setSection('hub');
    onShowToast(`Logged out of ${activeAccount.bankName}. Your Naija Life game session remains active.`);
  };

  const handleCreateBankAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const token = await getToken();
      let data: any = null;
      if (token) {
        const res = await safeFetchApiJson('/api/banking/create-account', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            bankId: newBankId,
            holderName: newHolderName,
            bankPassword: newBankPassword,
            pin4: newPin4,
            initialDepositMajor: Number(newInitDeposit) || 0,
          }),
        });
        if (res.apiAvailable) {
          if (!res.ok || !res.data?.success) {
            onShowToast(res.data?.error || 'Account creation failed.');
            triggerSound?.('alert');
            return;
          }
          data = res.data;
        }
      }
      if (!data) {
        const fb = staticCreateBankAccount(userProfile, {
          bankId: newBankId,
          holderName: newHolderName,
          bankPassword: newBankPassword,
          pin4: newPin4,
          initialDepositMajor: Number(newInitDeposit) || 0,
        });
        if (!fb.success) {
          onShowToast(fb.error || 'Account creation failed.');
          triggerSound?.('alert');
          return;
        }
        data = fb;
      }
      if (data.economyAccount) syncEconomyWallet(data.economyAccount);
      setBankTokensByAcctId((prev) => ({ ...prev, [data.account.accountId]: data.bankToken }));
      setActiveAccountId(data.account.accountId);
      setNewHolderName('');
      setNewBankPassword('');
      setNewPin4('');
      setNewInitDeposit('0');
      await fetchBankState();
      setSection('account');
      onShowToast(`Opened ${data.account.bankName} account #${data.account.accountNumber}!`);
      triggerSound?.('coin');
    } catch {
      onShowToast('Network error creating bank account.');
      triggerSound?.('alert');
    } finally {
      setBusy(false);
    }
  };

  const handleExecuteTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAccount || !activeBankToken || busy) return;
    const amt = Number(transferAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      onShowToast('Enter a positive transfer amount.');
      triggerSound?.('alert');
      return;
    }
    if (!/^\d{4}$/.test(transferPin4)) {
      onShowToast('Enter your exact 4-digit bank PIN.');
      triggerSound?.('alert');
      return;
    }

    setBusy(true);
    try {
      const token = await getToken();
      let data: any = null;
      if (token && !activeBankToken.startsWith('sbt_')) {
        const res = await safeFetchApiJson('/api/banking/transfer', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            bankToken: activeBankToken,
            fromAccountId: activeAccount.accountId,
            toIdentifier: toIdentifier.trim(),
            toBankId: toBankId || undefined,
            amountMajor: amt,
            pin4: transferPin4,
            note: transferNote.trim(),
            requestId: `BNKTX_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          }),
        });
        if (res.apiAvailable) {
          if (!res.ok || !res.data?.success) {
            onShowToast(res.data?.error || 'Transfer rejected.');
            triggerSound?.('alert');
            return;
          }
          data = res.data;
        }
      }
      if (!data) {
        const fb = staticBankTransfer(userProfile, {
          fromAccountId: activeAccount.accountId,
          toIdentifier: toIdentifier.trim(),
          toBankId: toBankId || undefined,
          amountMajor: amt,
          pin4: transferPin4,
          note: transferNote.trim(),
        });
        if (!fb.success) {
          onShowToast(fb.error || 'Transfer rejected.');
          triggerSound?.('alert');
          return;
        }
        data = fb;
      }
      if (data.economyAccount) syncEconomyWallet(data.economyAccount);
      setToIdentifier('');
      setTransferAmount('');
      setTransferPin4('');
      setTransferNote('');
      await fetchBankState();
      onShowToast(
        `Sent ${activeAccount.currency === 'CAD' ? `$${amt.toLocaleString()} CAD` : formatNaira(amt)} -> ${
          data.destinationBankName
        } (#${data.destinationAccountNumber})! Ref: ${data.referenceNo}`
      );
      onLogAction('finance', `BANK Transfer Ref ${data.referenceNo}: ${amt} ${activeAccount.currency} -> ${data.destinationAccountNumber}`);
      triggerSound?.('coin');
    } catch {
      onShowToast('Network error executing transfer. No funds deducted.');
      triggerSound?.('alert');
    } finally {
      setBusy(false);
    }
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAccount || busy) return;
    setBusy(true);
    try {
      const token = await getToken();
      let handled = false;
      if (token) {
        const res = await safeFetchApiJson('/api/banking/change-pin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            accountId: activeAccount.accountId,
            bankPassword: pinPwd,
            oldPin4: oldPin,
            newPin4: nextPin,
          }),
        });
        if (res.apiAvailable) {
          if (!res.ok || !res.data?.success) {
            onShowToast(res.data?.error || 'Could not update PIN.');
            triggerSound?.('alert');
            return;
          }
          handled = true;
        }
      }
      if (!handled) {
        const fb = staticChangeBankPin(userProfile, {
          accountId: activeAccount.accountId,
          bankPassword: pinPwd,
          oldPin4: oldPin,
          newPin4: nextPin,
        });
        if (!fb.success) {
          onShowToast(fb.error || 'Could not update PIN.');
          triggerSound?.('alert');
          return;
        }
      }
      setPinPwd('');
      setOldPin('');
      setNextPin('');
      onShowToast('4-Digit transfer PIN updated securely.');
      triggerSound?.('stamp');
    } catch {
      onShowToast('Network error updating PIN.');
      triggerSound?.('alert');
    } finally {
      setBusy(false);
    }
  };

  // FX Preview for cross-bank transfer form
  const targetBankObj = banks.find((b) => b.id === toBankId);
  const transferPreview = (() => {
    if (!activeAccount || !targetBankObj || targetBankObj.currency === activeAccount.currency) return null;
    const amt = Number(transferAmount) || 0;
    if (activeAccount.currency === 'CAD' && targetBankObj.currency === 'NGN') {
      const rate = Number((CAD_TO_NGN_RATE * FX_SPREAD).toFixed(2));
      return `Live Cross-Currency FX: $1 CAD = ₦${rate.toLocaleString()} NGN · Recipient receives ~₦${Math.round(amt * rate).toLocaleString()}`;
    }
    const est = Math.round(((amt / CAD_TO_NGN_RATE) * FX_SPREAD) * 100) / 100;
    return `Live Cross-Currency FX: ₦${CAD_TO_NGN_RATE.toLocaleString()} NGN ≈ $1 CAD · Recipient receives ~$${est.toLocaleString()} CAD`;
  })();

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-2 text-zinc-400 text-xs">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
        <span>Connecting to Multi-Bank Settlement Switch...</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Section Switcher */}
      <div className="grid grid-cols-3 gap-1 bg-zinc-950 p-1 rounded-2xl border border-zinc-800 text-[11px] font-bold">
        <button
          type="button"
          onClick={() => setSection('hub')}
          className={`min-h-[38px] rounded-xl cursor-pointer ${
            section === 'hub' || section === 'account'
              ? 'bg-emerald-500 text-zinc-950 font-black'
              : 'text-zinc-400 hover:text-white'
          }`}
        >
          Banks ({accounts.length})
        </button>
        <button
          type="button"
          onClick={() => setSection('create')}
          className={`min-h-[38px] rounded-xl cursor-pointer ${
            section === 'create' ? 'bg-emerald-500 text-zinc-950 font-black' : 'text-zinc-400 hover:text-white'
          }`}
        >
          + Open Account
        </button>
        <button
          type="button"
          onClick={() => setSection('vaults')}
          className={`min-h-[38px] rounded-xl cursor-pointer ${
            section === 'vaults' ? 'bg-emerald-500 text-zinc-950 font-black' : 'text-zinc-400 hover:text-white'
          }`}
        >
          Savings / FX
        </button>
      </div>

      {/* SECTION 1: MULTI-BANK DIRECTORY & MY ACCOUNTS */}
      {section === 'hub' && (
        <div className="space-y-4">
          <div className="bg-zinc-950/90 border border-emerald-500/30 rounded-2xl p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase text-emerald-300 flex items-center gap-1.5">
                <Landmark className="w-4 h-4" /> My Bank Accounts
              </span>
              <span className="text-[10px] font-mono text-zinc-400">PIN-Protected</span>
            </div>

            <div className="space-y-2">
              {accounts.map((acct) => {
                const isLoggedIn = Boolean(bankTokensByAcctId[acct.accountId]);
                return (
                  <div
                    key={acct.accountId}
                    className="p-3 rounded-xl bg-zinc-900/90 border border-zinc-800 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-black text-white flex items-center gap-1.5">
                          <span>{acct.bankName}</span>
                          {acct.isPrimary && (
                            <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300">
                              PRIMARY
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] font-mono text-zinc-400 mt-0.5">
                          Acct #{acct.accountNumber} · {acct.holderName}
                        </div>
                      </div>
                      <span className="text-xs font-mono tabular-nums font-black text-emerald-400">
                        {acct.currency === 'CAD'
                          ? formatCadFromCents(acct.balanceMinor, acct.balanceMajor)
                          : formatNairaFromKobo(acct.balanceMinor, acct.balanceMajor)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-1.5 border-t border-zinc-800/80 text-[10px]">
                      <span
                        className={`font-bold ${
                          acct.credentialsConfigured
                            ? isLoggedIn
                              ? 'text-emerald-300'
                              : 'text-zinc-400'
                            : 'text-amber-300'
                        }`}
                      >
                        {!acct.credentialsConfigured
                          ? 'Needs Bank Password & 4-Digit PIN Setup'
                          : isLoggedIn
                          ? 'Session Unlocked'
                          : 'Locked · Sign in required'}
                      </span>
                      <button
                        type="button"
                        onClick={() => openAccountPortal(acct)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black cursor-pointer"
                      >
                        {!acct.credentialsConfigured
                          ? 'Set Password & PIN'
                          : isLoggedIn
                          ? 'Open Dashboard'
                          : 'Sign In'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Supported Multi-Bank Network Directory */}
          <div className="bg-zinc-950/80 border border-zinc-800 rounded-2xl p-3 space-y-2">
            <h4 className="text-[11px] font-black uppercase text-zinc-300">Partner Banks Directory</h4>
            {banks.map((b) => (
              <div key={b.id} className="p-2.5 rounded-xl bg-zinc-900/70 border border-zinc-800 flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-bold text-white">
                    {b.name} <span className="text-[10px] text-zinc-400 font-mono">({b.currency})</span>
                  </div>
                  <div className="text-[10px] text-zinc-400">{b.tagline}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setNewBankId(b.id);
                    setSection('create');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-emerald-300 text-[10px] font-bold shrink-0 cursor-pointer"
                >
                  Open
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 2: ACTIVE LOGGED-IN BANK ACCOUNT DASHBOARD */}
      {section === 'account' && activeAccount && (
        <div className="space-y-3">
          <div className="bg-gradient-to-br from-emerald-950/90 via-zinc-950 to-zinc-900 border border-emerald-500/40 rounded-2xl p-4 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[10px] font-mono uppercase text-emerald-300 font-bold">
                  {activeAccount.bankName}
                </span>
                <div className="text-xl font-mono tabular-nums font-black text-white mt-0.5">
                  {activeAccount.currency === 'CAD'
                    ? `$${formatFullDigitsFromMinor(activeAccount.balanceMinor, activeAccount.balanceMajor)} CAD`
                    : `₦${formatFullDigitsFromMinor(activeAccount.balanceMinor, activeAccount.balanceMajor)}`}
                </div>
                <div className="text-[10px] font-mono text-zinc-400">
                  Acct #{activeAccount.accountNumber} · {activeAccount.holderName}
                </div>
              </div>
              <button
                type="button"
                onClick={handleBankLogout}
                className="px-2.5 py-1.5 rounded-xl bg-red-950/70 hover:bg-red-900/80 border border-red-500/40 text-red-200 text-[10px] font-black flex items-center gap-1 cursor-pointer"
              >
                <LogOut className="w-3 h-3" /> Bank Logout
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800 text-[10px] font-bold">
            <button
              type="button"
              onClick={() => setAccountTab('transfer')}
              className={`py-1.5 rounded-lg cursor-pointer ${
                accountTab === 'transfer' ? 'bg-emerald-500 text-zinc-950 font-black' : 'text-zinc-400'
              }`}
            >
              Transfer
            </button>
            <button
              type="button"
              onClick={() => setAccountTab('history')}
              className={`py-1.5 rounded-lg cursor-pointer ${
                accountTab === 'history' ? 'bg-emerald-500 text-zinc-950 font-black' : 'text-zinc-400'
              }`}
            >
              Ledger
            </button>
            <button
              type="button"
              onClick={() => setAccountTab('pin')}
              className={`py-1.5 rounded-lg cursor-pointer ${
                accountTab === 'pin' ? 'bg-emerald-500 text-zinc-950 font-black' : 'text-zinc-400'
              }`}
            >
              PIN Security
            </button>
          </div>

          {/* TRANSFER FORM WITH SERVER-VERIFIED 4-DIGIT PIN */}
          {accountTab === 'transfer' && (
            <form onSubmit={handleExecuteTransfer} className="bg-zinc-950/90 border border-zinc-800 rounded-2xl p-3.5 space-y-2.5">
              <div className="text-xs font-black text-white">Send Same-Bank, Cross-Bank or Cross-Currency</div>

              <select
                value={toBankId}
                onChange={(e) => setToBankId(e.target.value)}
                className="w-full min-h-[38px] bg-zinc-900 border border-zinc-700 rounded-xl px-3 text-xs text-white"
              >
                <option value="">Auto-Match by Account # or Primary @Username</option>
                {banks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.currency})
                  </option>
                ))}
              </select>

              <input
                type="text"
                required
                placeholder="Recipient 10-digit Account # or @username..."
                value={toIdentifier}
                onChange={(e) => setToIdentifier(e.target.value)}
                className="w-full min-h-[38px] bg-zinc-900 border border-zinc-700 rounded-xl px-3 text-xs text-white"
              />

              <input
                type="number"
                step="any"
                required
                placeholder={`Amount in ${activeAccount.currency}...`}
                value={transferAmount}
                onChange={(e) => setTransferAmount(e.target.value)}
                className="w-full min-h-[38px] bg-zinc-900 border border-zinc-700 rounded-xl px-3 text-xs text-white font-mono"
              />

              {transferPreview && (
                <div className="p-2 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-[10px] font-mono text-emerald-300">
                  {transferPreview}
                </div>
              )}

              <input
                type="text"
                placeholder="Transfer Reference Note (optional)"
                value={transferNote}
                onChange={(e) => setTransferNote(e.target.value)}
                className="w-full min-h-[36px] bg-zinc-900 border border-zinc-700 rounded-xl px-3 text-xs text-white"
              />

              <div className="space-y-1">
                <span className="text-[10px] font-mono uppercase text-amber-300 font-bold">
                  4-Digit Transaction PIN Required
                </span>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  required
                  placeholder="Enter 4-digit PIN (••••)"
                  value={transferPin4}
                  onChange={(e) => setTransferPin4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  className="w-full min-h-[40px] bg-zinc-900 border border-amber-500/50 rounded-xl px-3 text-xs text-white font-mono tracking-[0.4em]"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[42px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-xs cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Authorizing PIN & Settling...' : `Authorize & Send (${activeAccount.currency})`}
              </button>
            </form>
          )}

          {/* ACCOUNT TRANSACTION HISTORY */}
          {accountTab === 'history' && (
            <div className="space-y-2">
              {(!activeAccount.transactions || activeAccount.transactions.length === 0) ? (
                <div className="p-4 rounded-xl bg-zinc-950/80 border border-zinc-800 text-center text-xs text-zinc-500">
                  No multi-bank transfers on this account yet.
                </div>
              ) : (
                activeAccount.transactions.map((tx: any) => (
                  <div
                    key={tx.id}
                    className="p-2.5 rounded-xl bg-zinc-950/90 border border-zinc-800 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-bold text-white">{tx.title}</div>
                      <div className="text-[10px] text-zinc-400 font-mono">
                        {tx.referenceNo} · {tx.counterpartyBankName} #{tx.counterpartyAccountNumber}
                      </div>
                    </div>
                    <span
                      className={`font-mono tabular-nums font-black ${
                        tx.type === 'credit' ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {tx.type === 'credit' ? '+' : '-'}
                      {tx.currency === 'CAD' ? `$${tx.amountMajor.toLocaleString()} CAD` : formatNaira(tx.amountMajor)}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {/* PIN CHANGE */}
          {accountTab === 'pin' && (
            <form onSubmit={handleChangePin} className="bg-zinc-950/90 border border-zinc-800 rounded-2xl p-3.5 space-y-2.5">
              <div className="text-xs font-black text-white">Change 4-Digit Transfer PIN</div>
              <input
                type="password"
                required
                placeholder="Verify Bank Password"
                value={pinPwd}
                onChange={(e) => setPinPwd(e.target.value)}
                className="w-full min-h-[38px] bg-zinc-900 border border-zinc-700 rounded-xl px-3 text-xs text-white"
              />
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                required
                placeholder="Current 4-Digit PIN"
                value={oldPin}
                onChange={(e) => setOldPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="w-full min-h-[38px] bg-zinc-900 border border-zinc-700 rounded-xl px-3 text-xs text-white font-mono"
              />
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                required
                placeholder="New 4-Digit PIN"
                value={nextPin}
                onChange={(e) => setNextPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="w-full min-h-[38px] bg-zinc-900 border border-emerald-500/40 rounded-xl px-3 text-xs text-white font-mono"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[40px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-xs cursor-pointer"
              >
                Update Bank PIN
              </button>
            </form>
          )}
        </div>
      )}

      {/* SECTION 3: CREATE ADDITIONAL BANK ACCOUNT */}
      {section === 'create' && (
        <form onSubmit={handleCreateBankAccount} className="bg-zinc-950/90 border border-emerald-500/35 rounded-2xl p-4 space-y-3">
          <h4 className="text-xs font-black uppercase text-white flex items-center gap-1.5">
            <Plus className="w-4 h-4 text-emerald-400" /> Open New Bank Account
          </h4>

          <select
            value={newBankId}
            onChange={(e) => setNewBankId(e.target.value)}
            className="w-full min-h-[40px] bg-zinc-900 border border-zinc-700 rounded-xl px-3 text-xs text-white"
          >
            {banks.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.country} · {b.currency})
              </option>
            ))}
          </select>

          <input
            type="text"
            required
            placeholder="Account Holder Full Name"
            value={newHolderName}
            onChange={(e) => setNewHolderName(e.target.value)}
            className="w-full min-h-[40px] bg-zinc-900 border border-zinc-700 rounded-xl px-3 text-xs text-white"
          />

          <input
            type="password"
            required
            placeholder="Independent Bank Password (6+ chars, separate from game)"
            value={newBankPassword}
            onChange={(e) => setNewBankPassword(e.target.value)}
            className="w-full min-h-[40px] bg-zinc-900 border border-zinc-700 rounded-xl px-3 text-xs text-white"
          />

          <div className="grid grid-cols-2 gap-2">
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              required
              placeholder="4-Digit PIN"
              value={newPin4}
              onChange={(e) => setNewPin4(e.target.value.replace(/\D/g, '').slice(0, 4))}
              className="min-h-[40px] bg-zinc-900 border border-zinc-700 rounded-xl px-3 text-xs text-white font-mono"
            />
            <input
              type="number"
              min={0}
              placeholder="Opening Deposit (Optional)"
              value={newInitDeposit}
              onChange={(e) => setNewInitDeposit(e.target.value)}
              className="min-h-[40px] bg-zinc-900 border border-zinc-700 rounded-xl px-3 text-xs text-white font-mono"
            />
          </div>

          <p className="text-[10px] text-zinc-400">
            Initial deposit transfers atomically from your primary wallet. Passwords &amp; PINs are scrypt-hashed server-side.
          </p>

          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-xs cursor-pointer"
          >
            {busy ? 'Encrypting Credentials & Issuing Account...' : 'Create Bank Account'}
          </button>
        </form>
      )}

      {/* SECTION 4: LEGACY SAVINGS VAULTS, LOAN REPAYMENT & FX CORRIDOR */}
      {section === 'vaults' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-1.5">
            {(['NGN', 'CAD'] as const).map((cur) => (
              <button
                key={cur}
                type="button"
                onClick={() => setVaultCountry(cur)}
                className={`py-2 rounded-xl text-xs font-black border cursor-pointer ${
                  vaultCountry === cur
                    ? 'bg-emerald-500 text-zinc-950 border-emerald-400'
                    : 'bg-zinc-900 text-zinc-300 border-zinc-700'
                }`}
              >
                {cur === 'NGN' ? '🇳🇬 Nigeria Vaults' : '🇨🇦 Canada Vaults'}
              </button>
            ))}
          </div>

          {vaultCountry === 'NGN' ? (
            <div className="bg-zinc-950/90 border border-zinc-800 rounded-2xl p-3.5 space-y-3">
              <div className="flex justify-between text-xs">
                <span className="text-zinc-400">Saved NGN Vault:</span>
                <span className="font-mono font-black text-emerald-300">
                  {formatNairaFromKobo(userProfile?.savingsNgnKobo, userProfile?.savingsBalanceNGN || 0)}
                </span>
              </div>
              <input
                type="number"
                value={savingsAmount}
                onChange={(e) => setSavingsAmount(Number(e.target.value))}
                className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white font-mono"
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const amt = Number(savingsAmount);
                    const curKobo = parseMinorString(userProfile?.ngnKobo, moneyNGN);
                    const amtKobo = majorToMinor(amt);
                    if (!Number.isFinite(amt) || amt <= 0 || curKobo < amtKobo) {
                      onShowToast('Insufficient liquid NGN funds.');
                      return;
                    }
                    const srv = await executeServerSavings({ currency: 'NGN', action: 'deposit', amount: amt });
                    if (srv.error && srv.apiAvailable !== false && !srv.error.includes('Auth required') && !srv.error.includes('not initialized')) {
                      onShowToast(srv.error);
                      return;
                    }
                    if (userProfile) {
                      const nextNgn = srv.account?.ngnKobo || subtractMinorUnits(curKobo, amtKobo);
                      const nextSav = srv.account?.savingsNgnKobo || addMinorUnits(parseMinorString(userProfile.savingsNgnKobo, userProfile.savingsBalanceNGN || 0), amtKobo);
                      persistProfileUpdate({
                        ...userProfile,
                        ngnKobo: nextNgn,
                        savingsNgnKobo: nextSav,
                        bankNaira: minorToMajorNumber(nextNgn),
                        savingsBalanceNGN: minorToMajorNumber(nextSav),
                      });
                    }
                    onShowToast(`Locked ₦${amt.toLocaleString()} into Target Savings.`);
                  }}
                  className="py-2 rounded-xl bg-emerald-500 text-zinc-950 font-black text-xs cursor-pointer"
                >
                  Lock NGN
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const amt = Number(savingsAmount);
                    const curSav = parseMinorString(userProfile?.savingsNgnKobo, userProfile?.savingsBalanceNGN || 0);
                    const amtKobo = majorToMinor(amt);
                    if (!Number.isFinite(amt) || amt <= 0 || curSav < amtKobo) {
                      onShowToast('Insufficient saved NGN balance.');
                      return;
                    }
                    const srv = await executeServerSavings({ currency: 'NGN', action: 'withdraw', amount: amt });
                    if (srv.error && srv.apiAvailable !== false && !srv.error.includes('Auth required') && !srv.error.includes('not initialized')) {
                      onShowToast(srv.error);
                      return;
                    }
                    if (userProfile) {
                      const nextNgn = srv.account?.ngnKobo || addMinorUnits(parseMinorString(userProfile.ngnKobo, moneyNGN), amtKobo);
                      const nextSav = srv.account?.savingsNgnKobo || subtractMinorUnits(curSav, amtKobo);
                      persistProfileUpdate({
                        ...userProfile,
                        ngnKobo: nextNgn,
                        savingsNgnKobo: nextSav,
                        bankNaira: minorToMajorNumber(nextNgn),
                        savingsBalanceNGN: minorToMajorNumber(nextSav),
                      });
                    }
                    onShowToast(`Withdrew ₦${amt.toLocaleString()} from Savings.`);
                  }}
                  className="py-2 rounded-xl bg-zinc-800 border border-emerald-500/40 text-emerald-300 font-black text-xs cursor-pointer"
                >
                  Withdraw
                </button>
              </div>

              {(userProfile?.loanBalanceNGN || 0) > 0 && (
                <div className="pt-3 border-t border-zinc-800 space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-amber-300 font-bold">Starter Loan Remaining:</span>
                    <span className="font-mono font-black text-rose-400">
                      {`₦${formatFullNumberDigits(userProfile?.loanBalanceNGN || 0)}`}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      placeholder="Repay amount..."
                      value={repayLoanAmount || ''}
                      onChange={(e) => setRepayLoanAmount(Number(e.target.value))}
                      className="flex-1 bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-1.5 text-xs text-white font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const loan = userProfile?.loanBalanceNGN || 0;
                        const toPay = Math.min(loan, repayLoanAmount > 0 ? repayLoanAmount : loan);
                        if (toPay <= 0 || !debitNGNProfile(toPay, { loanBalanceNGN: Math.max(0, loan - toPay) })) {
                          onShowToast('Insufficient funds for loan repayment.');
                          return;
                        }
                        onShowToast(`Repaid ₦${formatFullNumberDigits(toPay)} toward starter loan.`);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-amber-500 text-zinc-950 font-black text-xs cursor-pointer"
                    >
                      Repay
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-zinc-950/90 border border-zinc-800 rounded-2xl p-3.5 space-y-3">
              <div className="flex justify-between text-xs">
                <span className="text-zinc-400">TFSA CAD Savings:</span>
                <span className="font-mono font-black text-red-300">
                  {formatCadFromCents(userProfile?.savingsCadCents, userProfile?.savingsCAD || 0)}
                </span>
              </div>
              <input
                type="number"
                value={cadSavingsAmount}
                onChange={(e) => setCadSavingsAmount(Number(e.target.value))}
                className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white font-mono"
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const amt = Number(cadSavingsAmount);
                    const curCents = parseMinorString(userProfile?.cadCents, userProfile?.bankCAD || 0);
                    const amtCents = majorToMinor(amt);
                    if (!Number.isFinite(amt) || amt <= 0 || curCents < amtCents) {
                      onShowToast('Insufficient CAD chequing funds.');
                      return;
                    }
                    const srv = await executeServerSavings({ currency: 'CAD', action: 'deposit', amount: amt });
                    if (srv.error && srv.apiAvailable !== false && !srv.error.includes('Auth required') && !srv.error.includes('not initialized')) {
                      onShowToast(srv.error);
                      return;
                    }
                    if (userProfile) {
                      const nextCad = srv.account?.cadCents || subtractMinorUnits(curCents, amtCents);
                      const nextSav = srv.account?.savingsCadCents || addMinorUnits(parseMinorString(userProfile.savingsCadCents, userProfile.savingsCAD || 0), amtCents);
                      persistProfileUpdate({
                        ...userProfile,
                        cadCents: nextCad,
                        savingsCadCents: nextSav,
                        bankCAD: minorToMajorNumber(nextCad),
                        savingsCAD: minorToMajorNumber(nextSav),
                      });
                    }
                    onShowToast(`Locked $${amt.toLocaleString()} CAD into TFSA.`);
                  }}
                  className="py-2 rounded-xl bg-red-600 text-white font-black text-xs cursor-pointer"
                >
                  Lock CAD
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const amt = Number(cadSavingsAmount);
                    const curSav = parseMinorString(userProfile?.savingsCadCents, userProfile?.savingsCAD || 0);
                    const amtCents = majorToMinor(amt);
                    if (!Number.isFinite(amt) || amt <= 0 || curSav < amtCents) {
                      onShowToast('Insufficient saved CAD.');
                      return;
                    }
                    const srv = await executeServerSavings({ currency: 'CAD', action: 'withdraw', amount: amt });
                    if (srv.error && srv.apiAvailable !== false && !srv.error.includes('Auth required') && !srv.error.includes('not initialized')) {
                      onShowToast(srv.error);
                      return;
                    }
                    if (userProfile) {
                      const nextCad = srv.account?.cadCents || addMinorUnits(parseMinorString(userProfile.cadCents, userProfile.bankCAD || 0), amtCents);
                      const nextSav = srv.account?.savingsCadCents || subtractMinorUnits(curSav, amtCents);
                      persistProfileUpdate({
                        ...userProfile,
                        cadCents: nextCad,
                        savingsCadCents: nextSav,
                        bankCAD: minorToMajorNumber(nextCad),
                        savingsCAD: minorToMajorNumber(nextSav),
                      });
                    }
                    onShowToast(`Withdrew $${amt.toLocaleString()} CAD from TFSA.`);
                  }}
                  className="py-2 rounded-xl bg-zinc-800 border border-red-500/40 text-red-300 font-black text-xs cursor-pointer"
                >
                  Withdraw
                </button>
              </div>
            </div>
          )}

          {/* Direct Primary NGN <-> CAD FX Corridor */}
          <div className="bg-zinc-950/90 border border-zinc-800 rounded-2xl p-3.5 space-y-2.5">
            <div className="text-xs font-black text-white flex items-center gap-1.5">
              <ArrowRightLeft className="w-4 h-4 text-emerald-400" /> Direct Primary FX Corridor
            </div>
            <div className="grid grid-cols-2 gap-1 text-[10px] font-bold bg-zinc-900 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setFxDirection('ngn_to_cad')}
                className={`py-1 rounded-lg cursor-pointer ${fxDirection === 'ngn_to_cad' ? 'bg-emerald-500 text-zinc-950 font-black' : 'text-zinc-400'}`}
              >
                NGN ➔ CAD
              </button>
              <button
                type="button"
                onClick={() => setFxDirection('cad_to_ngn')}
                className={`py-1 rounded-lg cursor-pointer ${fxDirection === 'cad_to_ngn' ? 'bg-red-600 text-white font-black' : 'text-zinc-400'}`}
              >
                CAD ➔ NGN
              </button>
            </div>
            <input
              type="number"
              value={fxAmount}
              onChange={(e) => setFxAmount(Number(e.target.value))}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white font-mono"
            />
            <button
              type="button"
              onClick={async () => {
                const amt = Number(fxAmount);
                if (!Number.isFinite(amt) || amt <= 0) {
                  onShowToast('Enter a valid exchange amount.');
                  return;
                }
                const srv = await executeServerFxExchange({
                  direction: fxDirection === 'ngn_to_cad' ? 'NGN_TO_CAD' : 'CAD_TO_NGN',
                  amount: amt,
                });
                if (srv.error && srv.apiAvailable !== false && !srv.error.includes('Auth required') && !srv.error.includes('not initialized')) {
                  onShowToast(srv.error);
                  return;
                }
                const targetAmt =
                  fxDirection === 'ngn_to_cad'
                    ? Math.round((amt / CAD_TO_NGN_RATE) * 100) / 100
                    : Math.floor(amt * CAD_TO_NGN_RATE);
                onCurrencyExchange?.({
                  direction: fxDirection,
                  sourceAmount: amt,
                  targetAmount: targetAmt,
                  receipts: srv.account?.receipts || userProfile?.receipts || [],
                  ngnKobo: srv.account?.ngnKobo,
                  cadCents: srv.account?.cadCents,
                });
                await fetchBankState();
                onShowToast('FX conversion settled!');
              }}
              className="w-full min-h-[40px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-xs cursor-pointer"
            >
              Convert Now ($1 CAD = ₦{CAD_TO_NGN_RATE})
            </button>
          </div>
        </div>
      )}

      {/* BANK PASSWORD & PIN ACTIVATION / LOGIN MODAL */}
      {authModalAcct && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <form
            onSubmit={handleActivateOrLogin}
            className="w-full max-w-sm bg-zinc-950 border border-emerald-500/50 rounded-3xl p-5 space-y-3 shadow-2xl"
          >
            <div className="space-y-1">
              <span className="text-[10px] font-mono uppercase text-emerald-400 font-bold">
                {authModalAcct.bankName} · #{authModalAcct.accountNumber}
              </span>
              <h4 className="text-sm font-black text-white">
                {authModalAcct.credentialsConfigured ? 'Bank Account Sign In' : 'Activate Bank Security'}
              </h4>
              <p className="text-[11px] text-zinc-400">
                {authModalAcct.credentialsConfigured
                  ? 'Enter your dedicated bank password to unlock this account.'
                  : 'Create an independent bank password (6+ chars) and 4-digit PIN for transfers.'}
              </p>
            </div>

            {!authModalAcct.credentialsConfigured && (
              <input
                type="text"
                required
                placeholder="Account Holder Full Name"
                value={setupHolderInput}
                onChange={(e) => setSetupHolderInput(e.target.value)}
                className="w-full min-h-[40px] bg-zinc-900 border border-zinc-700 rounded-xl px-3 text-xs text-white"
              />
            )}

            <input
              type="password"
              required
              placeholder="Independent Bank Password"
              value={authPasswordInput}
              onChange={(e) => setAuthPasswordInput(e.target.value)}
              className="w-full min-h-[40px] bg-zinc-900 border border-zinc-700 rounded-xl px-3 text-xs text-white"
            />

            {!authModalAcct.credentialsConfigured && (
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                required
                placeholder="Choose 4-Digit Transfer PIN"
                value={setupPinInput}
                onChange={(e) => setSetupPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="w-full min-h-[40px] bg-zinc-900 border border-emerald-500/50 rounded-xl px-3 text-xs text-white font-mono tracking-[0.4em]"
              />
            )}

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setAuthModalAcct(null)}
                className="min-h-[42px] rounded-xl bg-zinc-900 text-zinc-300 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[42px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-black cursor-pointer"
              >
                {busy
                  ? 'Verifying...'
                  : authModalAcct.credentialsConfigured
                  ? 'Sign In'
                  : 'Activate'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
