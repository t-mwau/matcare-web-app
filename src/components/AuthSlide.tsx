import React, { useState, useEffect } from 'react';
import {
  Mail,
  Lock,
  User as UserIcon,
  Calendar,
  HeartPulse,
  Phone,
  LogOut,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  auth,
  googleProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut,
  updateProfile,
} from '../lib/firebase';
import type { UserProfile } from '../types/matcare';

interface AuthSlideProps {
  user: User | null;
  profile: UserProfile;
  onSaveProfile: (updated: UserProfile) => Promise<void>;
  onNavigateHome: () => void;
  onRefreshUser: () => Promise<void>;
}

export const AuthSlide: React.FC<AuthSlideProps> = ({
  user,
  profile,
  onSaveProfile,
  onNavigateHome,
  onRefreshUser,
}) => {
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [formState, setFormState] = useState<UserProfile>(profile);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSavedMsg, setProfileSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    setFormState(profile);
  }, [profile]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthNotice(null);
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      setAuthNotice('Signed in with Google. Your maternal records are linked to your account.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google sign-in could not complete.';
      setAuthError(msg);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);
    if (!email.trim() || !password.trim()) {
      setAuthError('Please enter both your email address and password.');
      return;
    }
    setAuthLoading(true);
    try {
      if (authMode === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (fullName.trim()) {
          await updateProfile(cred.user, { displayName: fullName.trim() });
        }
        await sendEmailVerification(cred.user);
        setAuthNotice(
          'Account created! A verification link has been sent to your email address. Verify your email to enable cloud sync.'
        );
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        setAuthNotice('Welcome back! Your Matcare profile is active.');
      }
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : 'Authentication failed.';
      if (raw.includes('auth/operation-not-allowed')) {
        setAuthError(
          'Email/Password sign-in is not yet enabled in Firebase Console. Use "Continue with Google" below or enable Email/Password under Authentication > Sign-in method in Firebase Console.'
        );
      } else {
        setAuthError(raw);
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleResetPassword = async () => {
    setAuthError(null);
    setAuthNotice(null);
    if (!email.trim()) {
      setAuthError('Enter your email address first so we can send a password reset link.');
      return;
    }
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setAuthNotice(`Password reset link sent to ${email.trim()}.`);
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Unable to send reset email.');
    }
  };

  const handleResendVerification = async () => {
    if (!user) return;
    setAuthError(null);
    try {
      await sendEmailVerification(user);
      setAuthNotice(`Verification email sent to ${user.email}. Click "Check Verification" once confirmed.`);
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Unable to send verification email.');
    }
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileSavedMsg(null);
    try {
      await onSaveProfile(formState);
      setProfileSavedMsg('Personal & pregnancy details saved.');
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Unable to save profile details.');
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <section className="space-y-8">
      <div className="border-b border-rose-200/70 dark:border-rose-900/40 pb-6">
        <p className="text-xs font-medium text-[#B91C5C] dark:text-[#F472B6] mb-2">
          Account & Personal Health Profile
        </p>
        <h1 className="text-3xl md:text-4xl font-semibold text-[#23141B] dark:text-[#FAF2F5] tracking-tight">
          One platform, a more supported pregnancy journey
        </h1>
        <p className="mt-2 text-sm md:text-base text-[#5C4450] dark:text-[#D9C6CE] max-w-2xl leading-relaxed">
          Link your Google account or email address to securely preserve your prenatal dashboard, schedule, test records, and MatCare AI history across sessions.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5 bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl p-6 space-y-5">
          {!user ? (
            <>
              <div className="flex items-center gap-1 p-1 bg-rose-50/80 dark:bg-[#2A1921] rounded-xl border border-rose-100 dark:border-rose-900/40">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setAuthError(null);
                  }}
                  className={`flex-1 py-2 px-3 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    authMode === 'login'
                      ? 'bg-white dark:bg-[#3A222E] text-[#9D174D] dark:text-white shadow-xs'
                      : 'text-[#6B4E5C] dark:text-[#CBB5C0]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('register');
                    setAuthError(null);
                  }}
                  className={`flex-1 py-2 px-3 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    authMode === 'register'
                      ? 'bg-white dark:bg-[#3A222E] text-[#9D174D] dark:text-white shadow-xs'
                      : 'text-[#6B4E5C] dark:text-[#CBB5C0]'
                  }`}
                >
                  Create Account
                </button>
              </div>

              <button
                type="button"
                disabled={authLoading}
                onClick={handleGoogleSignIn}
                className="w-full flex items-center justify-center gap-3 py-2.5 px-4 rounded-xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-[#26171F] text-[#23141B] dark:text-[#FAF2F5] text-sm font-semibold hover:bg-rose-50 dark:hover:bg-[#321E28] transition-colors cursor-pointer disabled:opacity-60"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.8 9.1-9.2 0-.6-.1-1.1-.2-1.6H12z"
                  />
                </svg>
                Continue with Google Personal Data
              </button>

              <div className="relative flex items-center py-1">
                <div className="grow border-t border-rose-100 dark:border-rose-900/40" />
                <span className="px-3 text-xs text-[#7D606E] dark:text-[#B59AA7]">or use email address</span>
                <div className="grow border-t border-rose-100 dark:border-rose-900/40" />
              </div>

              <form onSubmit={handleEmailAuth} className="space-y-4">
                {authMode === 'register' && (
                  <div>
                    <label className="block text-xs font-medium text-[#5C4450] dark:text-[#D9C6CE] mb-1.5">
                      Full Name
                    </label>
                    <div className="relative">
                      <UserIcon className="w-4 h-4 text-[#9D174D] dark:text-[#F472B6] absolute left-3.5 top-3" />
                      <input
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Amina Wanjiku"
                        className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm text-[#23141B] dark:text-[#FAF2F5] focus:outline-none focus:ring-2 focus:ring-[#D6286E]"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[#5C4450] dark:text-[#D9C6CE] mb-1.5">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#9D174D] dark:text-[#F472B6] absolute left-3.5 top-3" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="mother@example.com"
                      required
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm text-[#23141B] dark:text-[#FAF2F5] focus:outline-none focus:ring-2 focus:ring-[#D6286E]"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-medium text-[#5C4450] dark:text-[#D9C6CE]">Password</label>
                    {authMode === 'login' && (
                      <button
                        type="button"
                        onClick={handleResetPassword}
                        className="text-xs text-[#B91C5C] dark:text-[#F472B6] hover:underline cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#9D174D] dark:text-[#F472B6] absolute left-3.5 top-3" />
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      minLength={6}
                      required
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm text-[#23141B] dark:text-[#FAF2F5] focus:outline-none focus:ring-2 focus:ring-[#D6286E]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#D6286E] text-white text-sm font-semibold hover:bg-[#B91C5C] transition-colors cursor-pointer disabled:opacity-60"
                >
                  {authLoading
                    ? 'Connecting...'
                    : authMode === 'login'
                    ? 'Sign In with Email'
                    : 'Register & Link Email'}
                </button>
              </form>
            </>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-4 pb-4 border-b border-rose-100 dark:border-rose-900/40">
                <div>
                  <p className="text-xs text-[#7D606E] dark:text-[#B59AA7]">Signed In Account</p>
                  <h2 className="text-xl font-semibold text-[#23141B] dark:text-[#FAF2F5]">
                    {user.displayName || profile.displayName}
                  </h2>
                  <p className="text-sm text-[#5C4450] dark:text-[#D9C6CE] mt-0.5">{user.email}</p>
                </div>
                <ShieldCheck className="w-6 h-6 text-[#D6286E] shrink-0" />
              </div>

              {user.emailVerified ? (
                <div className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Email verified · Cloud pregnancy sync active</span>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 space-y-2.5">
                  <div className="flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Verify your email address ({user.email}) to activate persistent cloud saving across devices.
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={onRefreshUser}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-900 text-white text-xs font-medium cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Check Verification
                    </button>
                    <button
                      type="button"
                      onClick={handleResendVerification}
                      className="px-3 py-1.5 rounded-lg border border-amber-400 text-amber-900 dark:text-amber-200 text-xs font-medium cursor-pointer"
                    >
                      Resend Email
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={onNavigateHome}
                  className="px-4 py-2 rounded-xl bg-[#D6286E] text-white text-sm font-semibold hover:bg-[#B91C5C] transition-colors cursor-pointer"
                >
                  Open Maternal Home
                </button>
                <button
                  type="button"
                  onClick={() => signOut(auth)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-rose-200 dark:border-rose-800 text-sm font-medium text-[#5C4450] dark:text-[#D9C6CE] hover:bg-rose-50 dark:hover:bg-[#2A1921] transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out
                </button>
              </div>
            </div>
          )}

          {authError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}
          {authNotice && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authNotice}</span>
            </div>
          )}
        </div>

        <form
          onSubmit={handleProfileSubmit}
          className="lg:col-span-7 bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl p-6 space-y-5"
        >
          <div className="border-b border-rose-100 dark:border-rose-900/40 pb-4">
            <h2 className="text-xl font-semibold text-[#23141B] dark:text-[#FAF2F5]">
              Maternal & Emergency Details
            </h2>
            <p className="text-xs text-[#6B4E5C] dark:text-[#CBB5C0] mt-1">
              Used to personalize your pregnancy week tracker, symptom scanner, and emergency shortcuts.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#5C4450] dark:text-[#D9C6CE] mb-1.5">
                Display Name
              </label>
              <input
                type="text"
                value={formState.displayName}
                onChange={(e) => setFormState({ ...formState, displayName: e.target.value })}
                maxLength={120}
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm text-[#23141B] dark:text-[#FAF2F5]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5C4450] dark:text-[#D9C6CE] mb-1.5">
                Linked Email
              </label>
              <input
                type="email"
                value={formState.email}
                onChange={(e) => setFormState({ ...formState, email: e.target.value })}
                maxLength={254}
                placeholder="mother@example.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm text-[#23141B] dark:text-[#FAF2F5]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5C4450] dark:text-[#D9C6CE] mb-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#D6286E]" />
                  Estimated Due Date
                </span>
              </label>
              <input
                type="date"
                value={formState.dueDate || ''}
                onChange={(e) => setFormState({ ...formState, dueDate: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm text-[#23141B] dark:text-[#FAF2F5]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5C4450] dark:text-[#D9C6CE] mb-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <HeartPulse className="w-3.5 h-3.5 text-[#D6286E]" />
                  Gestational Week (1–42)
                </span>
              </label>
              <input
                type="number"
                min={1}
                max={42}
                value={formState.gestationalWeeks ?? 24}
                onChange={(e) =>
                  setFormState({ ...formState, gestationalWeeks: Number(e.target.value) || 1 })
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm text-[#23141B] dark:text-[#FAF2F5] font-mono-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5C4450] dark:text-[#D9C6CE] mb-1.5">
                Blood Type
              </label>
              <select
                value={formState.bloodType || 'O+'}
                onChange={(e) => setFormState({ ...formState, bloodType: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm text-[#23141B] dark:text-[#FAF2F5]"
              >
                {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'Unknown'].map((bt) => (
                  <option key={bt} value={bt}>
                    {bt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5C4450] dark:text-[#D9C6CE] mb-1.5">
                Primary OB / Midwife
              </label>
              <input
                type="text"
                value={formState.primaryDoctorName || ''}
                onChange={(e) => setFormState({ ...formState, primaryDoctorName: e.target.value })}
                maxLength={120}
                placeholder="Dr. Grace Muthoni"
                className="w-full px-3.5 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm text-[#23141B] dark:text-[#FAF2F5]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5C4450] dark:text-[#D9C6CE] mb-1.5">
                Emergency Contact Name
              </label>
              <input
                type="text"
                value={formState.emergencyContactName || ''}
                onChange={(e) => setFormState({ ...formState, emergencyContactName: e.target.value })}
                maxLength={120}
                placeholder="Partner or Family Member"
                className="w-full px-3.5 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm text-[#23141B] dark:text-[#FAF2F5]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5C4450] dark:text-[#D9C6CE] mb-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-[#D6286E]" />
                  Emergency Contact Phone
                </span>
              </label>
              <input
                type="tel"
                value={formState.emergencyContactPhone || ''}
                onChange={(e) => setFormState({ ...formState, emergencyContactPhone: e.target.value })}
                maxLength={40}
                placeholder="+254 700 000 000"
                className="w-full px-3.5 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm text-[#23141B] dark:text-[#FAF2F5] font-mono-nums"
              />
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-4">
            <span className="text-xs text-[#6B4E5C] dark:text-[#CBB5C0]">
              {user?.emailVerified
                ? 'Saves directly to your protected Matcare cloud profile.'
                : 'Saved in current session; sign in with Google or verified email for cloud sync.'}
            </span>
            <button
              type="submit"
              disabled={savingProfile}
              className="px-5 py-2.5 rounded-xl bg-[#D6286E] text-white text-sm font-semibold hover:bg-[#B91C5C] transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {savingProfile ? 'Saving...' : 'Save User Details'}
            </button>
          </div>

          {profileSavedMsg && (
            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">{profileSavedMsg}</p>
          )}
        </form>
      </div>
    </section>
  );
};
