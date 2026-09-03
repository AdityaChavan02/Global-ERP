import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { Mail, Lock } from 'lucide-react';
import { login } from '@/app/services/authApi';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Button } from '@/app/components/ui/button';
import { useForceLightTheme } from '@/theme/useForceLightTheme';

export default function Login() {
    useForceLightTheme();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const navigate = useNavigate();

    const [error, setError] = useState('');

    useEffect(() => {
        const user = localStorage.getItem('user');
        if (user) {
            navigate('/dashboard');
        }
    }, [navigate]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        try {
            const data = await login(email, password);
            localStorage.setItem('user', JSON.stringify(data.user));
            navigate('/dashboard');
        } catch (err: any) {
            setError(err.message || 'Invalid email or password');
            console.error('Login error:', err);
        }
    };


    return (
        <div className="light" style={{ colorScheme: 'light' }}>
            <div className="min-h-screen flex items-center justify-center bg-muted px-6 py-12">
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
                        <div className="mb-6">
                            <h1 className="text-page-title text-foreground">Sign in</h1>
                            <p className="text-caption text-muted-foreground mt-1">Welcome back. Enter your details to continue.</p>
                        </div>

                        <form onSubmit={handleSubmit} className="space-y-6">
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
                                        onChange={(e) => setEmail(e.target.value)}
                                        placeholder="you@company.com"
                                        className="pl-9"
                                        required
                                    />
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="password">Password</Label>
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

                            <Button type="submit" className="w-full">
                                Sign in
                            </Button>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    );
}
