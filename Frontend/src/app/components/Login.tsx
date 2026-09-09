import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { Mail, Lock, ArrowLeft, KeyRound } from 'lucide-react';
import { login } from '@/app/services/authApi';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Button } from '@/app/components/ui/button';
import { useForceLightTheme } from '@/theme/useForceLightTheme';

export default function Login() {
    useForceLightTheme();
    const [mode, setMode] = useState<'login' | 'forgot' | 'verify' | 'reset' | 'cooldown'>('login');
    
    // Login State
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const navigate = useNavigate();
    const [error, setError] = useState('');
    const [signingIn, setSigningIn] = useState(false);

    // Reset State
    const [resetEmail, setResetEmail] = useState('');
    const [resetCode, setResetCode] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [countdown, setCountdown] = useState(0);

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

    const handleLoginSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setSigningIn(true);
        try {
            const data = await login(email, password);
            localStorage.setItem('user', JSON.stringify(data.user));
            navigate('/dashboard');
        } catch (err: any) {
            setError(err.message || 'Invalid email or password');
            console.error('Login error:', err);
        } finally {
            setSigningIn(false);
        }
    };

    const handleForgotSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        if (!resetEmail) {
            setError('Please enter your email address');
            return;
        }
        // Mock sending code
        setMode('verify');
    };

    const handleVerifySubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        if (resetCode.length !== 6) {
            setError('Please enter a valid 6-digit code');
            return;
        }
        setMode('reset');
    };

    const handleResetSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        if (newPassword !== confirmPassword) {
            setError('Passwords do not match');
            return;
        }
        if (newPassword.length < 6) {
            setError('Password must be at least 6 characters');
            return;
        }
        setCountdown(10);
        setMode('cooldown');
    };

    return (
        <div className="light" style={{ colorScheme: 'light' }}>
            <div className="min-h-screen flex items-center justify-center bg-background px-6 py-12">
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
                            globalerp
                        </span>
                    </div>

                    <div className="bg-card rounded-card border border-border shadow-raised px-8 py-10">
                        {mode === 'login' && (
                            <>
                                <div className="mb-6">
                                    <h1 className="text-page-title text-foreground">Sign in</h1>
                                    <p className="text-caption text-muted-foreground mt-1">Welcome back. Enter your details to continue.</p>
                                </div>

                                <form onSubmit={handleLoginSubmit} className="space-y-6">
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
                                            <Input
                                                id="password"
                                                type="password"
                                                value={password}
                                                onChange={(e) => setPassword(e.target.value)}
                                                placeholder="Enter your password"
                                                className="pl-9"
                                                required
                                            />
                                        </div>
                                    </div>

                                    <Button type="submit" className="w-full" disabled={signingIn}>
                                        {signingIn ? 'Signing in...' : 'Sign in'}
                                    </Button>
                                </form>
                            </>
                        )}

                        {mode === 'forgot' && (
                            <>
                                <div className="mb-6">
                                    <button onClick={() => { setError(''); setMode('login'); }} className="flex items-center text-caption text-muted-foreground hover:text-foreground mb-4">
                                        <ArrowLeft className="w-3.5 h-3.5 mr-1" /> Back to login
                                    </button>
                                    <h1 className="text-page-title text-foreground">Forgot Password</h1>
                                    <p className="text-caption text-muted-foreground mt-1">Enter your email and we'll send you a 6-digit reset code.</p>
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

                                    <Button type="submit" className="w-full">
                                        Send Code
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

                                    <Button type="submit" className="w-full">
                                        Verify Code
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

                                    <Button type="submit" className="w-full">
                                        Save Password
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
                                    Your password has been successfully saved. It is currently syncing across servers.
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
