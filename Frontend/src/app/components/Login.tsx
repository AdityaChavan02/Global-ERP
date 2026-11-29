import { APP_NAME } from "../config/brand";
import { LanguageSwitch } from "../i18n/LanguageSwitch";
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { Mail, Lock, ArrowLeft, KeyRound, ShieldCheck } from 'lucide-react';
import { login, forgotPassword, verifyResetCode, resetPassword, setNewPassword as setNewPasswordApi, type LoginResponse } from '@/app/services/authApi';
import { passkeySetup, passkeySignIn, passkeysWork } from '@/app/services/passkeyApi';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { SecretInput } from '@/app/components/ui/secret-input';
import PinSignIn from '@/app/components/PinSignIn';
import InstallHint from '@/app/components/InstallHint';
import { hasPinHere, rememberDeviceForPin } from '@/app/services/pinApi';
import { Button } from '@/app/components/ui/button';
import { useForceLightTheme } from '@/theme/useForceLightTheme';

type Mode = 'login' | 'forgot' | 'verify' | 'reset' | 'cooldown' | 'first-login' | 'mfa-setup' | 'mfa-codes' | 'passkey';

/** A stored session whose password change is still pending lands straight
 *  on the first-login screen instead of flashing the login form first. */
function initialModeFromStorage(): Mode {
    try {
        const raw = localStorage.getItem('user');
        if (raw && JSON.parse(raw).must_change_password) return 'first-login';
    } catch { /* fall through */ }
    return 'login';
}

export default function Login() {
    useForceLightTheme();
    const [mode, setMode] = useState<Mode>(initialModeFromStorage);

    // Login State
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const navigate = useNavigate();
    const [error, setError] = useState('');
    const [signingIn, setSigningIn] = useState(false);
    const [usePin, setUsePin] = useState(hasPinHere);
    const [needsDirectorName, setNeedsDirectorName] = useState(false);
    const [needsCode, setNeedsCode] = useState(false);
    const [totpCode, setTotpCode] = useState('');
    const [useRecovery, setUseRecovery] = useState(false);
    const [setupToken, setSetupToken] = useState('');
    const [passkeyOptions, setPasskeyOptions] = useState<unknown>(null);
    const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
    const [directorName, setDirectorName] = useState('');
    // Where a first-login password change should land once it's done -
    // the same place login() would have sent them.
    const [postLoginDestination, setPostLoginDestination] = useState('/dashboard');

    // Reset State
    const [resetEmail, setResetEmail] = useState('');
    const [resetCode, setResetCode] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [countdown, setCountdown] = useState(0);
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        const user = localStorage.getItem('user');
        if (user && mode === 'login') {
            navigate('/dashboard');
        }
    }, [navigate, mode]);

    useEffect(() => {
        if (mode === 'cooldown' && countdown > 0) {
            const timer = setTimeout(() => setCountdown(c => c - 1), 1000);
            return () => clearTimeout(timer);
        } else if (mode === 'cooldown' && countdown === 0) {
            setMode('login');
            setPassword('');
        }
    }, [mode, countdown]);

    /** Signed in by a passkey: keep the person, show recovery codes once, then the app. */
    const arrive = (data: LoginResponse) => {
        localStorage.setItem('user', JSON.stringify(data.user));
        void rememberDeviceForPin();
        if (data.recoveryCodes?.length) { setRecoveryCodes(data.recoveryCodes); setMode('mfa-codes'); return; }
        if (data.user.must_change_password) { setPostLoginDestination('/dashboard'); setMode('first-login'); return; }
        navigate('/dashboard');
    };
    const usePasskey = async (ticket: string, options: unknown) => {
        setError(''); setSigningIn(true);
        try { arrive(await passkeySignIn(ticket, options)); }
        catch (err) { setError(err instanceof Error ? err.message : 'The passkey was not accepted.'); setPasskeyOptions(null); }
        finally { setSigningIn(false); }
    };
    const createPasskey = async () => {
        setError(''); setSigningIn(true);
        try { arrive(await passkeySetup(setupToken)); }
        catch (err) { setError(err instanceof Error ? err.message : 'The passkey could not be created.'); }
        finally { setSigningIn(false); }
    };

    /** What follows a correct password or PIN. */
    const proceed = async (data: LoginResponse) => {
        if (data.code === 'MFA_SETUP_REQUIRED' && data.setupToken) {
            setSetupToken(data.setupToken); setMode('mfa-setup');
            return;
        }
        if (data.code === 'PASSKEY_REQUIRED' && data.ticket) {
            setSetupToken(data.ticket); setPasskeyOptions(data.options); setMode('passkey');
            await usePasskey(data.ticket, data.options);
            return;
        }
        localStorage.setItem('user', JSON.stringify(data.user));
        void rememberDeviceForPin();
        if (data.user.must_change_password) {
            setPostLoginDestination('/dashboard');
            setMode('first-login');
            return;
        }
        navigate('/dashboard');
    };

    const handleLoginSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setSigningIn(true);
        try {
            const data = await login(email, password, { directorName: directorName.trim() || undefined, ...(useRecovery ? { recoveryCode: totpCode.trim() } : { totpCode: totpCode.trim() }) });
            await proceed(data);
        } catch (err) {
            if (err instanceof Error && err.message.includes('Director login')) setNeedsDirectorName(true);
            if (err instanceof Error && /authenticator|recovery code|code is not right/i.test(err.message)) setNeedsCode(true);
            setError(err instanceof Error ? err.message : 'Invalid email or password');
            console.error('Login error:', err);
        } finally {
            setSigningIn(false);
        }
    };

    const handleFirstLoginSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        if (newPassword !== confirmPassword) {
            setError('Passwords do not match');
            return;
        }
        if (newPassword.length < 10) {
            setError('Password must be at least 10 characters');
            return;
        }
        setSubmitting(true);
        try {
            await setNewPasswordApi(newPassword);
            const raw = localStorage.getItem('user');
            if (raw) {
                try {
                    const user = JSON.parse(raw);
                    localStorage.setItem('user', JSON.stringify({ ...user, must_change_password: false }));
                } catch { /* leave as-is */ }
            }
            navigate(postLoginDestination);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not update your password');
        } finally {
            setSubmitting(false);
        }
    };

    const handleForgotSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        if (!resetEmail) {
            setError('Please enter your email address');
            return;
        }
        setSubmitting(true);
        try {
            await forgotPassword(resetEmail);
            setMode('verify');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not send the code');
        } finally {
            setSubmitting(false);
        }
    };

    const handleVerifySubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        if (resetCode.length !== 6) {
            setError('Please enter a valid 6-digit code');
            return;
        }
        setSubmitting(true);
        try {
            await verifyResetCode(resetEmail, resetCode);
            setMode('reset');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'That code is invalid or has expired');
        } finally {
            setSubmitting(false);
        }
    };

    const handleResetSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        if (newPassword !== confirmPassword) {
            setError('Passwords do not match');
            return;
        }
        if (newPassword.length < 10) {
            setError('Password must be at least 10 characters');
            return;
        }
        setSubmitting(true);
        try {
            await resetPassword(resetEmail, resetCode, newPassword);
            setCountdown(5);
            setMode('cooldown');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not reset your password');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="light" style={{ colorScheme: 'light' }}>
            <div className="min-h-screen flex items-center justify-center bg-background px-6 py-12">
                <LanguageSwitch className="!absolute right-4 top-4" />
                <div className="w-full max-w-[26rem]">
                    <div className="flex flex-col items-center mb-8">
                        <span
                            style={{
                                fontFamily: 'Squada One, sans-serif',
                                color: '#010073',
                                fontSize: '2.75rem',
                                letterSpacing: '0.04em',
                                lineHeight: 1,
                            }}
                        >
                            {APP_NAME}
                        </span>
                    </div>

                    <div className="bg-card rounded-card border border-border shadow-raised px-8 py-10">
                        {mode === 'login' && (
                            <>
                                <div className="mb-6">
                                    <h1 className="text-page-title text-foreground">Sign in</h1>
                                    <p className="text-caption text-muted-foreground mt-1">Welcome back. Enter your details to continue.</p>
                                </div>

                                <div role="tablist" aria-label="How to sign in" className="mb-5 grid grid-cols-2 gap-1 rounded-field bg-muted p-1">
                                    {[false, true].map((pin) => (
                                        <button key={String(pin)} type="button" role="tab" aria-selected={usePin === pin} onClick={() => { setError(''); setUsePin(pin); }}
                                            className={`min-h-10 rounded-field text-caption font-semibold ${usePin === pin ? 'bg-card text-primary shadow-sm' : 'text-muted-foreground'}`}>
                                            {pin ? 'PIN' : 'Password'}
                                        </button>
                                    ))}
                                </div>

                                {usePin ? <PinSignIn onSignedIn={proceed} /> : <form onSubmit={handleLoginSubmit} className="space-y-6">
                                    {error && (
                                        <div className="bg-crit-soft border border-crit/20 text-crit px-3 py-2.5 rounded-field text-caption">
                                            {error}
                                        </div>
                                    )}

                                    <div className="space-y-1.5">
                                        <Label htmlFor="email">Email</Label>
                                        <div className="relative">
                                            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                                            <Input
                                                id="email"
                                                type="email"
                                                value={email}
                                                onChange={(e) => { setEmail(e.target.value); setResetEmail(e.target.value); }}
                                                placeholder="you@company.com"
                                                className="pl-9"
                                                required
                                            />
                                        </div>
                                    </div>

                                    <div className="space-y-1.5">
                                        <div className="flex justify-between items-center">
                                            <Label htmlFor="password">Password</Label>
                                            <button 
                                                type="button" 
                                                onClick={() => { setError(''); setMode('forgot'); }}
                                                className="text-caption text-primary hover:underline"
                                            >
                                                Forgot password?
                                            </button>
                                        </div>
                                        <div className="relative">
                                            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                                            <SecretInput
                                                id="password"
                                                value={password}
                                                onChange={(e) => setPassword(e.target.value)}
                                                placeholder="Enter your password"
                                                className="pl-9"
                                                required
                                            />
                                        </div>
                                    </div>

                                    {needsDirectorName && (
                                        <div className="space-y-1.5">
                                            <Label htmlFor="directorName">Your name</Label>
                                            <Input
                                                id="directorName"
                                                value={directorName}
                                                onChange={(e) => setDirectorName(e.target.value)}
                                                placeholder="Which director is signing in?"
                                                required
                                            />
                                            <p className="text-caption text-muted-foreground">This login is shared. Your name is recorded on everything you do.</p>
                                        </div>
                                    )}

                                    {needsCode && (
                                        <div className="space-y-1.5">
                                            <Label htmlFor="totp">{useRecovery ? 'Recovery code' : 'Code from your authenticator app'}</Label>
                                            <Input
                                                id="totp"
                                                value={totpCode}
                                                onChange={(e) => setTotpCode(e.target.value)}
                                                placeholder={useRecovery ? 'xxxxx-xxxxx' : '6-digit code'}
                                                inputMode={useRecovery ? 'text' : 'numeric'}
                                                autoComplete="one-time-code"
                                                required
                                            />
                                            <button type="button" className="text-caption text-primary hover:underline" onClick={() => { setUseRecovery((v) => !v); setTotpCode(''); }}>
                                                {useRecovery ? 'Use my authenticator app instead' : 'I lost my phone: use a recovery code'}
                                            </button>
                                        </div>
                                    )}

                                    <Button type="submit" className="w-full" disabled={signingIn}>
                                        {signingIn ? 'Signing in...' : 'Sign in'}
                                    </Button>
                                </form>}
                                <InstallHint />
                            </>
                        )}

                        {mode === 'mfa-setup' && (
                            <>
                                <h1 className="text-page-title text-foreground mb-5">Create your passkey</h1>
                                {error && <div className="mb-4 rounded-field border border-crit/30 bg-crit-soft px-3 py-2 text-caption text-crit">{error}</div>}
                                {passkeysWork() ? (
                                    <Button className="w-full" disabled={signingIn} onClick={createPasskey}>{signingIn ? 'Waiting...' : 'Use fingerprint, face or PIN'}</Button>
                                ) : (
                                    <p className="text-body text-muted-foreground">This browser cannot make a passkey. Open the app in Chrome, Edge or Safari.</p>
                                )}
                                <button type="button" className="mt-3 w-full text-center text-caption text-primary hover:underline" onClick={() => { setError(''); setMode('login'); }}>Back to sign in</button>
                            </>
                        )}

                        {mode === 'passkey' && (
                            <>
                                <h1 className="text-page-title text-foreground mb-5">Confirm it is you</h1>
                                {error && <div className="mb-4 rounded-field border border-crit/30 bg-crit-soft px-3 py-2 text-caption text-crit">{error}</div>}
                                <Button className="w-full" disabled={signingIn} onClick={() => (passkeyOptions ? usePasskey(setupToken, passkeyOptions) : setMode('login'))}>
                                    {signingIn ? 'Waiting...' : passkeyOptions ? 'Use fingerprint, face or PIN' : 'Sign in again'}
                                </Button>
                                <button type="button" className="mt-3 w-full text-center text-caption text-primary hover:underline" onClick={() => { setError(''); setNeedsCode(true); setUseRecovery(true); setTotpCode(''); setMode('login'); }}>I lost my phone: use a recovery code</button>
                            </>
                        )}

                        {mode === 'mfa-codes' && (
                            <>
                                <div className="mb-4">
                                    <h1 className="text-page-title text-foreground">Save your recovery codes</h1>
                                    <p className="text-caption text-muted-foreground mt-1">If you lose your phone, each of these works once instead of the app code. They are shown only now. Write them down or keep them in a safe place.</p>
                                </div>
                                <ul className="grid grid-cols-2 gap-2 font-mono text-body">
                                    {recoveryCodes.map((c) => <li key={c} className="rounded-field border border-border px-3 py-1.5 text-center">{c}</li>)}
                                </ul>
                                <Button className="w-full mt-5" onClick={() => {
                                    try { const u = JSON.parse(localStorage.getItem('user') || '{}'); if (u.must_change_password) { setPostLoginDestination('/dashboard'); setMode('first-login'); return; } } catch { /* continue */ }
                                    navigate('/dashboard');
                                }}>I have saved them</Button>
                            </>
                        )}

                        {mode === 'forgot' && (
                            <>
                                <div className="mb-6">
                                    <button onClick={() => { setError(''); setMode('login'); }} className="flex items-center text-caption text-muted-foreground hover:text-foreground mb-4">
                                        <ArrowLeft className="w-3.5 h-3.5 mr-1" /> Back to login
                                    </button>
                                    <h1 className="text-page-title text-foreground">Forgot Password</h1>
                                    <p className="text-caption text-muted-foreground mt-1">Enter your email. A 6-digit code is sent to you by email, or HR is told and gives you one.</p>
                                </div>

                                <form onSubmit={handleForgotSubmit} className="space-y-6">
                                    {error && (
                                        <div className="bg-crit-soft border border-crit/20 text-crit px-3 py-2.5 rounded-field text-caption">
                                            {error}
                                        </div>
                                    )}

                                    <div className="space-y-1.5">
                                        <Label htmlFor="resetEmail">Email</Label>
                                        <div className="relative">
                                            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                                            <Input
                                                id="resetEmail"
                                                type="email"
                                                value={resetEmail}
                                                onChange={(e) => setResetEmail(e.target.value)}
                                                placeholder="you@company.com"
                                                className="pl-9"
                                                required
                                            />
                                        </div>
                                    </div>

                                    <Button type="submit" className="w-full" disabled={submitting}>
                                        {submitting ? 'Sending...' : 'Send Code'}
                                    </Button>
                                </form>
                            </>
                        )}

                        {mode === 'verify' && (
                            <>
                                <div className="mb-6">
                                    <button onClick={() => { setError(''); setMode('forgot'); }} className="flex items-center text-caption text-muted-foreground hover:text-foreground mb-4">
                                        <ArrowLeft className="w-3.5 h-3.5 mr-1" /> Back
                                    </button>
                                    <h1 className="text-page-title text-foreground">Enter Code</h1>
                                    <p className="text-caption text-muted-foreground mt-1">We sent a 6-digit code to {resetEmail}.</p>
                                </div>

                                <form onSubmit={handleVerifySubmit} className="space-y-6">
                                    {error && (
                                        <div className="bg-crit-soft border border-crit/20 text-crit px-3 py-2.5 rounded-field text-caption">
                                            {error}
                                        </div>
                                    )}

                                    <div className="space-y-1.5">
                                        <Label htmlFor="resetCode">6-Digit Code</Label>
                                        <div className="relative">
                                            <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                                            <Input
                                                id="resetCode"
                                                type="text"
                                                value={resetCode}
                                                onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                                placeholder="000000"
                                                className="pl-9 tracking-widest"
                                                required
                                            />
                                        </div>
                                    </div>

                                    <Button type="submit" className="w-full" disabled={submitting}>
                                        {submitting ? 'Verifying...' : 'Verify Code'}
                                    </Button>
                                </form>
                            </>
                        )}

                        {mode === 'reset' && (
                            <>
                                <div className="mb-6">
                                    <button onClick={() => { setError(''); setMode('login'); }} className="flex items-center text-caption text-muted-foreground hover:text-foreground mb-4">
                                        <ArrowLeft className="w-3.5 h-3.5 mr-1" /> Back to login
                                    </button>
                                    <h1 className="text-page-title text-foreground">New Password</h1>
                                    <p className="text-caption text-muted-foreground mt-1">Enter your new password below.</p>
                                </div>

                                <form onSubmit={handleResetSubmit} className="space-y-6">
                                    {error && (
                                        <div className="bg-crit-soft border border-crit/20 text-crit px-3 py-2.5 rounded-field text-caption">
                                            {error}
                                        </div>
                                    )}

                                    <div className="space-y-1.5">
                                        <Label htmlFor="newPassword">New Password</Label>
                                        <div className="relative">
                                            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                                            <Input
                                                id="newPassword"
                                                type="password"
                                                value={newPassword}
                                                onChange={(e) => setNewPassword(e.target.value)}
                                                placeholder="Enter new password"
                                                className="pl-9"
                                                required
                                            />
                                        </div>
                                    </div>

                                    <div className="space-y-1.5">
                                        <Label htmlFor="confirmPassword">Confirm Password</Label>
                                        <div className="relative">
                                            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                                            <Input
                                                id="confirmPassword"
                                                type="password"
                                                value={confirmPassword}
                                                onChange={(e) => setConfirmPassword(e.target.value)}
                                                placeholder="Confirm new password"
                                                className="pl-9"
                                                required
                                            />
                                        </div>
                                    </div>

                                    <Button type="submit" className="w-full" disabled={submitting}>
                                        {submitting ? 'Saving...' : 'Save Password'}
                                    </Button>
                                </form>
                            </>
                        )}

                        {mode === 'first-login' && (
                            <>
                                <div className="mb-6 flex flex-col items-center text-center">
                                    <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-3">
                                        <ShieldCheck className="w-6 h-6 text-primary" />
                                    </div>
                                    <h1 className="text-page-title text-foreground">Set your password</h1>
                                    <p className="text-caption text-muted-foreground mt-1">
                                        This is your first sign-in. Choose a password only you know before continuing.
                                    </p>
                                </div>

                                <form onSubmit={handleFirstLoginSubmit} className="space-y-6">
                                    {error && (
                                        <div className="bg-crit-soft border border-crit/20 text-crit px-3 py-2.5 rounded-field text-caption">
                                            {error}
                                        </div>
                                    )}

                                    <div className="space-y-1.5">
                                        <Label htmlFor="firstLoginPassword">New Password</Label>
                                        <div className="relative">
                                            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                                            <Input
                                                id="firstLoginPassword"
                                                type="password"
                                                value={newPassword}
                                                onChange={(e) => setNewPassword(e.target.value)}
                                                placeholder="At least 10 characters"
                                                className="pl-9"
                                                required
                                                autoFocus
                                            />
                                        </div>
                                    </div>

                                    <div className="space-y-1.5">
                                        <Label htmlFor="firstLoginConfirm">Confirm Password</Label>
                                        <div className="relative">
                                            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                                            <Input
                                                id="firstLoginConfirm"
                                                type="password"
                                                value={confirmPassword}
                                                onChange={(e) => setConfirmPassword(e.target.value)}
                                                placeholder="Re-enter your password"
                                                className="pl-9"
                                                required
                                            />
                                        </div>
                                    </div>

                                    <Button type="submit" className="w-full" disabled={submitting}>
                                        {submitting ? 'Saving...' : 'Continue'}
                                    </Button>
                                </form>
                            </>
                        )}

                        {mode === 'cooldown' && (
                            <div className="text-center py-6">
                                <div className="mx-auto w-12 h-12 bg-green-500/10 rounded-full flex items-center justify-center mb-4">
                                    <KeyRound className="w-6 h-6 text-green-500" />
                                </div>
                                <h1 className="text-page-title text-foreground mb-2">Password Updated</h1>
                                <p className="text-body text-muted-foreground mb-6">
                                    Your password has been reset. Sign in with your new password.
                                </p>
                                <div className="text-2xl font-mono text-primary font-semibold mb-4">
                                    00:{countdown.toString().padStart(2, '0')}
                                </div>
                                <p className="text-caption text-muted-foreground">
                                    Redirecting to login in {countdown} seconds...
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
