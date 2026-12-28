import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldCheck, Lock, ArrowLeft, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function AdminLoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const { adminLogin } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await adminLogin(email, password);
      showToast(`Welcome to Admin Portal, ${user.name}`);
      navigate('/admin');
    } catch (err) {
      setError(err.message || 'Invalid administrator credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[75vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white rounded-3xl border border-millet-200 shadow-elevated overflow-hidden">
        <div className="bg-forest-900 text-millet-50 px-8 py-7 text-center">
          <div className="w-12 h-12 mx-auto rounded-full bg-turmeric-500 text-white flex items-center justify-center shadow-lg mb-3">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-turmeric-400">
            Restricted Access
          </div>
          <h1 className="font-display text-2xl font-semibold text-white mt-1">
            Admin Portal Sign In
          </h1>
          <p className="text-xs text-forest-200 mt-1">
            Authorized Paka Kale store owners &amp; staff only.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-8 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-forest-800 mb-1">
              Administrator Email
            </label>
            <input
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@yourdomain.com"
              className="w-full px-4 py-2.5 rounded-xl border border-millet-300 text-sm focus:outline-none focus:ring-2 focus:ring-forest-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-forest-800 mb-1">
              Administrator Password
            </label>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter admin password"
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
            className="w-full py-3 rounded-full bg-forest-900 hover:bg-forest-800 disabled:opacity-60 text-millet-50 font-semibold text-sm flex items-center justify-center gap-2 shadow-soft transition-colors"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                <Lock className="w-4 h-4" />
                Sign In to Admin Dashboard
              </>
            )}
          </button>

          <div className="pt-3 text-center">
            <Link
              to="/"
              className="inline-flex items-center gap-1 text-xs font-medium text-forest-600 hover:text-forest-900"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Customer Storefront
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
