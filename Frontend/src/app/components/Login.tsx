import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { Mail, Lock } from 'lucide-react';
import { login } from '@/app/services/authApi';

export default function Login() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const navigate = useNavigate();

    const [error, setError] = useState('');

    useEffect(() => {
        const user = localStorage.getItem('user');
        if (user) {
            const parsedUser = JSON.parse(user);
            if (parsedUser?.department_id === 'dept-export') {
                navigate('/export-dashboard');
            } else if (parsedUser?.department_id === 'dept-admin') {
                navigate('/admin-dashboard');
            } else if (parsedUser?.department_id === 'dept-procurement') {
                navigate('/procurement-dashboard');
            } else if (parsedUser?.department_id === 'dept-finance' || parsedUser?.department_id === 'dept-fin') {
                navigate('/finance-dashboard');
            } else if (parsedUser?.department_id === 'dept-structural') {
                navigate('/structural-dashboard');
            } else if (parsedUser?.department_id === 'dept-pmg') {
                navigate('/pmg-dashboard');
            } else if (parsedUser?.department_id === 'dept-delivery') {
                navigate('/delivery-head-dashboard');
            } else {
                navigate('/chat');
            }
        }
    }, [navigate]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        try {
            const data = await login(email, password);
            console.log('Login successful:', data);
            localStorage.setItem('user', JSON.stringify(data.user));
            navigate(data.redirect_to || '/chat');
        } catch (err: any) {
            setError(err.message || 'Invalid email or password');
            console.error('Login error:', err);
        }
    };


    return (
        <div className="light" style={{ colorScheme: 'light' }}>
            <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-blue-100">
                <div className="w-full max-w-md px-6">
                    <div className="bg-white rounded-2xl shadow-xl p-8">
                        {/* Header */}
                        <div className="flex flex-col items-center mb-8">
                            <div className="mb-6">
                                <span
                                    style={{
                                        fontFamily: 'Squada One, sans-serif',
                                        color: '#010073',
                                        fontSize: '3rem',
                                        letterSpacing: '0.05em',
                                        lineHeight: 1,
                                    }}
                                >
                                    globalerp
                                </span>
                            </div>
                            <h1 className="text-3xl font-bold text-gray-900 mb-2">Welcome Back</h1>
                            <p className="text-gray-600">Sign in to your AI assistant</p>
                        </div>

                        {/* Form */}
                        <form onSubmit={handleSubmit} className="space-y-6">
                            {/* Error Message */}
                            {error && (
                                <div className="bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-lg text-sm text-center">
                                    {error}
                                </div>
                            )}
                            {/* Email Input */}
                            <div>
                                <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-2">
                                    Email
                                </label>
                                <div className="relative">
                                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                                    <input
                                        id="email"
                                        type="email"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        placeholder="Enter your email"
                                        className="w-full pl-11 pr-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                        required
                                    />
                                </div>
                            </div>

                            {/* Password Input */}
                            <div>
                                <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-2">
                                    Password
                                </label>
                                <div className="relative">
                                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                                    <input
                                        id="password"
                                        type="password"
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        placeholder="Enter your password"
                                        className="w-full pl-11 pr-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                        required
                                    />
                                </div>
                            </div>

                            {/* Login Button */}
                            <button
                                type="submit"
                                className="w-full bg-blue-600 text-white py-3 rounded-lg hover:bg-blue-700 transition-colors duration-200 font-medium"
                            >
                                Sign In
                            </button>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    );
}
