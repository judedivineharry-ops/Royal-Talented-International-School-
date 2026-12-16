import { FormEvent, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import {
  apiRequest,
  getRememberedIdentifier,
  setAuthToken,
  setRememberedIdentifier,
} from '../lib/api';
import { AuthUser, INSTITUTION_NAME } from '../types/school';

const CAMPUS_HERO = '/src/assets/images/school_campus_hero_1797412024983.jpg';
const CREST_IMG = '/src/assets/images/school_crest_emblem_1797412025520.jpg';

interface AuthPortalProps {
  initialized: boolean;
  envPasscodeConfigured: boolean;
  initialNotice?: string | null;
  onAuthenticated: (user: AuthUser) => void;
  onViewPublicSite: () => void;
}

type PortalMode = 'bootstrap' | 'login' | 'passcode' | 'forgot' | 'reset';

export function AuthPortal({
  initialized,
  envPasscodeConfigured,
  initialNotice,
  onAuthenticated,
  onViewPublicSite,
}: AuthPortalProps) {
  const [mode, setMode] = useState<PortalMode>(initialized ? 'login' : 'bootstrap');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [identifier, setIdentifier] = useState(() => getRememberedIdentifier());
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passcode, setPasscode] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [rememberMe, setRememberMe] = useState(() => Boolean(getRememberedIdentifier()));
  const [showPassword, setShowPassword] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(initialNotice || null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setMode(initialized ? 'login' : 'bootstrap');
  }, [initialized]);

  useEffect(() => {
    if (initialNotice) setSuccessMsg(initialNotice);
  }, [initialNotice]);

  const switchMode = (next: PortalMode) => {
    setMode(next);
    setError(null);
    setSuccessMsg(null);
    setShowPassword(false);
  };

  const handleBootstrap = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (fullName.trim().length < 2) {
      setError('Please enter the Super Administrator full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid institutional email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/bootstrap', {
        method: 'POST',
        body: JSON.stringify({
          full_name: fullName.trim(),
          email: email.trim(),
          username: username.trim() || undefined,
          password,
          remember_me: rememberMe,
        }),
      });
      setRememberedIdentifier(rememberMe ? email.trim() : null);
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete administrator setup.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (mode === 'passcode') {
      if (!passcode.trim()) {
        setError('Please enter the server administrator passcode.');
        return;
      }
    } else {
      if (identifier.trim().length < 2) {
        setError('Please enter your institutional email or username.');
        return;
      }
      if (!password) {
        setError('Please enter your password.');
        return;
      }
    }

    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(
          mode === 'passcode'
            ? { passcode, remember_me: rememberMe }
            : { identifier: identifier.trim(), password, remember_me: rememberMe }
        ),
      });
      if (mode !== 'passcode') {
        setRememberedIdentifier(rememberMe ? identifier.trim() : null);
      }
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (identifier.trim().length < 2) {
      setError('Please enter your institutional email or username.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<{ submitted: boolean; message: string }>(
        '/api/auth/forgot-password',
        {
          method: 'POST',
          body: JSON.stringify({ identifier: identifier.trim() }),
        }
      );
      setSuccessMsg(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit password reset request.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (identifier.trim().length < 2 || !resetCode.trim()) {
      setError('Enter your email or username and the reset code issued by your administrator.');
      return;
    }
    if (password.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<{ reset: boolean; message: string }>(
        '/api/auth/reset-password',
        {
          method: 'POST',
          body: JSON.stringify({
            identifier: identifier.trim(),
            reset_code: resetCode.trim(),
            new_password: password,
          }),
        }
      );
      setPassword('');
      setConfirmPassword('');
      setResetCode('');
      setMode('login');
      setSuccessMsg(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete password reset.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] dark:bg-slate-950 grid grid-cols-1 lg:grid-cols-12">
      {/* Left Institutional Brand Panel */}
      <div className="lg:col-span-6 bg-[#0B1F3A] text-white relative overflow-hidden flex flex-col justify-between p-7 sm:p-12">
        <div className="relative z-10 flex items-center gap-3.5">
          <img
            src={CREST_IMG}
            alt="Royal Talented International School Crest"
            referrerPolicy="no-referrer"
            className="w-12 h-12 rounded-lg object-cover border border-[#C59B27]/60 bg-white shrink-0"
          />
          <div className="min-w-0">
            <div className="font-display font-bold text-sm sm:text-base tracking-wide text-white truncate">
              {INSTITUTION_NAME}
            </div>
            <div className="text-xs text-[#E5C158] truncate">
              Executive Administration, Staff, Parent &amp; Student Portal
            </div>
          </div>
        </div>

        <div className="relative z-10 my-8 lg:my-10">
          <h1 className="text-2xl sm:text-4xl font-display font-bold leading-tight text-balance">
            Unified Administration Across Nursery, Primary &amp; Secondary Schools
          </h1>
          <p className="mt-4 text-sm sm:text-base text-slate-300 max-w-lg leading-relaxed">
            Authenticated role-based access for leadership, educators, bursars, admissions
            officers, librarians, parents, and students—protecting academic and financial records.
          </p>

          <div className="mt-7 hidden sm:block rounded-xl overflow-hidden border border-white/15 aspect-[16/9] max-w-lg bg-[#132E54]">
            <img
              src={CAMPUS_HERO}
              alt="Royal Talented International School Campus"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4 pt-5 border-t border-white/15 text-xs text-slate-300">
          <span>Nursery · Primary · Junior Secondary · Senior Secondary</span>
          <button
            type="button"
            onClick={onViewPublicSite}
            className="inline-flex items-center gap-1.5 text-[#E5C158] hover:text-white font-medium transition-colors cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5" aria-hidden="true" />
            <span>View Public School Website</span>
          </button>
        </div>
      </div>

      {/* Right Authentication Form Panel */}
      <div className="lg:col-span-6 flex items-center justify-center p-5 sm:p-10 lg:p-12">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 sm:p-9">
          {/* Mobile / Compact Brand Lockup */}
          <div className="flex items-center gap-2 text-xs font-medium text-[#8F6D10] dark:text-[#E5C158] mb-2">
            <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {mode === 'bootstrap'
                ? 'Initial System Setup'
                : mode === 'passcode'
                ? 'Administrator Passcode Access'
                : mode === 'forgot'
                ? 'Account Recovery Request'
                : mode === 'reset'
                ? 'Verify Reset Code'
                : 'Staff, Parent & Student Sign In'}
            </span>
          </div>

          <h2 className="text-2xl font-display font-bold text-[#0B1F3A] dark:text-white">
            {mode === 'bootstrap'
              ? 'Claim Super Administrator Access'
              : mode === 'forgot'
              ? 'Forgot Your Password?'
              : mode === 'reset'
              ? 'Set a New Password'
              : 'Sign in to School Portal'}
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
            {mode === 'bootstrap'
              ? 'Create the primary Super Administrator credentials to unlock all modules and staff role provisioning.'
              : mode === 'forgot'
              ? 'Request a verified reset code from your Super Administrator to regain portal access.'
              : mode === 'reset'
              ? 'Enter your email or username along with the one-time reset code issued by an administrator.'
              : 'Enter your institutional email or username and password to access your authorized portal.'}
          </p>

          {initialized && (mode === 'login' || mode === 'passcode') && (
            <div className="mt-5 flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  mode === 'login'
                    ? 'bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Email / Username
              </button>
              {envPasscodeConfigured && (
                <button
                  type="button"
                  onClick={() => switchMode('passcode')}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    mode === 'passcode'
                      ? 'bg-white dark:bg-slate-900 text-[#0B1F3A] dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Admin Passcode
                </button>
              )}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mt-5 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700"
            >
              {error}
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="mt-5 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" aria-hidden="true" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Mode: Initial First-Run Super Administrator Bootstrap */}
          {mode === 'bootstrap' && (
            <form onSubmit={handleBootstrap} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Super Administrator Name
                </label>
                <input
                  required
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Dr. Evelyn Okonkwo"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B1F3A]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Institutional Email
                  </label>
                  <input
                    required
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@royaltalented.edu"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B1F3A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Admin Username
                  </label>
                  <input
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. superadmin"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B1F3A]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Create Password (min. 8 characters)
                </label>
                <div className="relative">
                  <input
                    required
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Choose a strong password"
                    className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B1F3A]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#0B1F3A] cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Confirm Password
                </label>
                <input
                  required
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B1F3A]"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-slate-300 accent-[#0B1F3A]"
                />
                <span>Keep me signed in on this trusted workstation (7 days)</span>
              </label>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-lg bg-[#0B1F3A] text-white text-sm font-semibold hover:bg-[#132E54] transition-colors disabled:opacity-60 cursor-pointer flex items-center justify-center gap-2"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#C59B27]" aria-hidden="true" />
                ) : (
                  <Lock className="w-4 h-4 text-[#C59B27]" aria-hidden="true" />
                )}
                <span>{loading ? 'Initializing System...' : 'Initialize & Enter Dashboard'}</span>
              </button>

              {envPasscodeConfigured && (
                <button
                  type="button"
                  onClick={() => switchMode('passcode')}
                  className="w-full py-2 text-xs text-slate-600 hover:text-[#0B1F3A] cursor-pointer"
                >
                  Or sign in using configured Admin Passcode
                </button>
              )}
            </form>
          )}

          {/* Mode: Passcode Sign In */}
          {mode === 'passcode' && (
            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Server Admin Passcode
                </label>
                <div className="relative">
                  <input
                    required
                    type={showPassword ? 'text' : 'password'}
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    placeholder="Enter configured administrator passcode"
                    className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B1F3A]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide passcode' : 'Show passcode'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#0B1F3A] cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-slate-300 accent-[#0B1F3A]"
                />
                <span>Remember session on this device</span>
              </label>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-lg bg-[#0B1F3A] text-white text-sm font-semibold hover:bg-[#132E54] transition-colors disabled:opacity-60 cursor-pointer flex items-center justify-center gap-2"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#C59B27]" aria-hidden="true" />
                ) : (
                  <KeyRound className="w-4 h-4 text-[#C59B27]" aria-hidden="true" />
                )}
                <span>{loading ? 'Verifying...' : 'Sign In with Passcode'}</span>
              </button>
            </form>
          )}

          {/* Mode: Standard Email or Username Sign In */}
          {mode === 'login' && (
            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Admin Email or Username
                </label>
                <input
                  required
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="staff@royaltalented.edu or username"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B1F3A]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium text-slate-700">Password</label>
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="text-xs font-medium text-[#8F6D10] hover:text-[#0B1F3A] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    required
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B1F3A]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#0B1F3A] cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-slate-300 accent-[#0B1F3A]"
                />
                <span>Remember me on this device</span>
              </label>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-lg bg-[#0B1F3A] text-white text-sm font-semibold hover:bg-[#132E54] transition-colors disabled:opacity-60 cursor-pointer flex items-center justify-center gap-2"
              >
                {loading && (
                  <Loader2 className="w-4 h-4 animate-spin text-[#C59B27]" aria-hidden="true" />
                )}
                <span>{loading ? 'Authenticating...' : 'Sign In to Management System'}</span>
              </button>
            </form>
          )}

          {/* Mode: Forgot Password Request */}
          {mode === 'forgot' && (
            <form onSubmit={handleForgotSubmit} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Admin Email or Username
                </label>
                <input
                  required
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Enter your institutional email or username"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B1F3A]"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-lg bg-[#0B1F3A] text-white text-sm font-semibold hover:bg-[#132E54] transition-colors disabled:opacity-60 cursor-pointer flex items-center justify-center gap-2"
              >
                {loading && (
                  <Loader2 className="w-4 h-4 animate-spin text-[#C59B27]" aria-hidden="true" />
                )}
                <span>{loading ? 'Submitting Request...' : 'Request Password Reset'}</span>
              </button>

              <div className="flex items-center justify-between pt-1 text-xs">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="inline-flex items-center gap-1 text-slate-600 hover:text-[#0B1F3A] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Back to Sign In</span>
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('reset')}
                  className="font-semibold text-[#8F6D10] hover:text-[#0B1F3A] hover:underline cursor-pointer"
                >
                  I have a reset code →
                </button>
              </div>
            </form>
          )}

          {/* Mode: Complete Reset with Administrator One-Time Code */}
          {mode === 'reset' && (
            <form onSubmit={handleResetPassword} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Admin Email or Username
                </label>
                <input
                  required
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="staff@royaltalented.edu or username"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B1F3A]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  One-Time Reset Code
                </label>
                <input
                  required
                  type="text"
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value)}
                  placeholder="8-character code from administrator"
                  className="w-full px-3.5 py-2.5 text-sm font-mono uppercase border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B1F3A]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  New Password (min. 8 characters)
                </label>
                <div className="relative">
                  <input
                    required
                    type={showPassword ? 'text' : 'password'}
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter new password"
                    className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B1F3A]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#0B1F3A] cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Confirm New Password
                </label>
                <input
                  required
                  type={showPassword ? 'text' : 'password'}
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B1F3A]"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-lg bg-[#0B1F3A] text-white text-sm font-semibold hover:bg-[#132E54] transition-colors disabled:opacity-60 cursor-pointer flex items-center justify-center gap-2"
              >
                {loading && (
                  <Loader2 className="w-4 h-4 animate-spin text-[#C59B27]" aria-hidden="true" />
                )}
                <span>{loading ? 'Updating Password...' : 'Reset Password & Sign In'}</span>
              </button>

              <button
                type="button"
                onClick={() => switchMode('login')}
                className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-[#0B1F3A] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Back to Sign In</span>
              </button>
            </form>
          )}

          <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Encrypted Server Session &amp; RBAC</span>
            <button
              type="button"
              onClick={onViewPublicSite}
              className="text-[#0B1F3A] dark:text-[#E5C158] font-medium hover:underline cursor-pointer"
            >
              Public School Portal →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
