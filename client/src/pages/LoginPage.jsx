import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Sprout, User, ArrowRight, Loader2, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function LoginPage() {
  const [mode, setMode] = useState('login'); // login | register
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const { login, register } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectTo = searchParams.get('redirect') || '/';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user =
        mode === 'login'
          ? await login(email, password)
          : await register({ name, email, phone, password });
      showToast(
        `Welcome${mode === 'register' ? ' to Paka Kale' : ' back'}, ${user.name.split(' ')[0]}!`
      );
      navigate(redirectTo);
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const quickCustomerLogin = async () => {
    setError('');
    setSubmitting(true);
    try {
      const user = await login('priya@example.com', 'Customer@123');
      showToast(`Signed in as ${user.name}`);
      navigate(redirectTo);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <div className="bg-white rounded-3xl border border-millet-200 shadow-elevated overflow-hidden grid grid-cols-1 md:grid-cols-12">
        {/* Visual column */}
        <div className="md:col-span-5 relative bg-forest-900 text-millet-50 p-8 flex flex-col justify-between min-h-[260px]">
          <img
            src="/images/drink-ambali.jpg"
            alt="Foxtail Millet Ambali"
            className="absolute inset-0 w-full h-full object-cover opacity-30"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-forest-900 via-forest-900/75 to-forest-900/40" />

          <div className="relative z-10 flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-turmeric-500 text-white flex items-center justify-center">
              <Sprout className="w-5 h-5" />
            </div>
            <span className="font-display text-2xl font-semibold">Paka Kale</span>
          </div>

          <div className="relative z-10 space-y-3">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold leading-tight text-white">
              Order fresh, pay directly, verify with OTP.
            </h2>
            <p className="text-xs sm:text-sm text-forest-100 leading-relaxed">
              Sign in as a customer to order Siridhanya positive millet drinks, pay via UPI or
              bank transfer, and track every order live until OTP-verified delivery.
            </p>
          </div>
        </div>

        {/* Form column */}
        <div className="md:col-span-7 p-6 sm:p-10">
          {/* Tabs */}
          <div className="inline-flex p-1 rounded-full bg-millet-100 border border-millet-200 mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`px-5 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all ${
                mode === 'login' ? 'bg-forest-800 text-millet-50 shadow-sm' : 'text-forest-700'
              }`}
            >
              Customer Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`px-5 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all ${
                mode === 'register' ? 'bg-forest-800 text-millet-50 shadow-sm' : 'text-forest-700'
              }`}
            >
              Create Account
            </button>
          </div>

          <h1 className="font-display text-2xl font-semibold text-forest-900">
            {mode === 'login' ? 'Welcome back' : 'Join Paka Kale Wellness'}
          </h1>
          <p className="text-xs sm:text-sm text-forest-600 mt-1 mb-6">
            {mode === 'login'
              ? 'Access your basket, payments, and live Siridhanya order tracker.'
              : 'Create your account in seconds to start ordering fresh millet drinks.'}
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-forest-800 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Kavya Rao"
                    className="w-full px-4 py-2.5 rounded-xl border border-millet-300 text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-forest-800 mb-1">
                    WhatsApp / Mobile Number
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98450 00000"
                    className="w-full px-4 py-2.5 rounded-xl border border-millet-300 text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-semibold text-forest-800 mb-1">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-4 py-2.5 rounded-xl border border-millet-300 text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-forest-800 mb-1">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'Minimum 6 characters' : 'Enter your password'}
                className="w-full px-4 py-2.5 rounded-xl border border-millet-300 text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
              />
            </div>

            {error && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-full bg-forest-800 hover:bg-forest-700 disabled:opacity-60 text-millet-50 font-semibold text-sm flex items-center justify-center gap-2 shadow-soft transition-colors"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  {mode === 'login' ? 'Sign In' : 'Create Account'}
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* Customer-only demo button + subtle admin portal link */}
          <div className="mt-7 pt-6 border-t border-millet-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <button
              type="button"
              disabled={submitting}
              onClick={quickCustomerLogin}
              className="px-4 py-2.5 rounded-full bg-millet-50 border border-millet-300 hover:border-forest-600 text-left transition-all inline-flex items-center justify-center gap-2 text-xs font-semibold text-forest-900"
            >
              <User className="w-3.5 h-3.5 text-forest-700" />
              Try Demo Customer Account
            </button>

            <Link
              to="/admin/login"
              className="inline-flex items-center justify-center gap-1.5 text-xs font-medium text-forest-600 hover:text-forest-900"
            >
              <Lock className="w-3.5 h-3.5" />
              Store Admin Login →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
