import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ShoppingBag, User, LogOut, ShieldCheck, Package, Sprout, Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';

export default function Navbar() {
  const { user, logout } = useAuth();
  const { totals, setIsOpen } = useCart();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (path) =>
    path === '/' ? location.pathname === '/' : location.pathname.startsWith(path);

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    navigate('/');
  };

  const navLinkClass = (path) =>
    `text-sm font-medium transition-colors px-3 py-1.5 rounded-full ${
      isActive(path)
        ? 'bg-forest-800 text-millet-50'
        : 'text-forest-800 hover:bg-forest-100/70'
    }`;

  return (
    <header className="sticky top-0 z-40 bg-millet-100/90 backdrop-blur-md border-b border-millet-200/80 no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Brand */}
        <Link to="/" className="flex items-center gap-2.5 group shrink-0">
          <div className="w-9 h-9 rounded-full bg-forest-800 text-millet-50 flex items-center justify-center shadow-sm group-hover:bg-forest-700 transition-colors">
            <Sprout className="w-5 h-5" />
          </div>
          <div className="leading-tight">
            <span className="font-display text-xl font-semibold tracking-tight text-forest-900 block">
              Paka Kale
            </span>
            <span className="text-[10px] uppercase tracking-[0.18em] text-turmeric-600 font-semibold block -mt-0.5">
              Siridhanya Drinks
            </span>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-1.5">
          <Link to="/" className={navLinkClass('/')}>
            Drinks Menu
          </Link>
          {user && (
            <Link to="/orders" className={navLinkClass('/orders')}>
              <span className="inline-flex items-center gap-1.5">
                <Package className="w-3.5 h-3.5" />
                My Orders
              </span>
            </Link>
          )}
          {user?.role === 'admin' && (
            <Link to="/admin" className={navLinkClass('/admin')}>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                Admin Panel
              </span>
            </Link>
          )}
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setIsOpen(true)}
            className="relative inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white border border-millet-300 text-forest-900 text-sm font-semibold hover:border-forest-600 hover:shadow-soft transition-all"
            aria-label="Open cart"
          >
            <ShoppingBag className="w-4 h-4 text-forest-800" />
            <span className="hidden sm:inline">Cart</span>
            {totals.count > 0 && (
              <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-turmeric-500 text-white text-xs font-bold tabular-nums">
                {totals.count}
              </span>
            )}
          </button>

          {user ? (
            <div className="hidden md:flex items-center gap-2 pl-2 border-l border-millet-300">
              <div className="text-right leading-tight">
                <div className="text-xs font-semibold text-forest-900 flex items-center gap-1 justify-end">
                  {user.name.split(' ')[0]}
                  {user.role === 'admin' && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-turmeric-100 text-turmeric-600 font-bold uppercase">
                      Admin
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-forest-600">{user.email}</div>
              </div>
              <button
                onClick={handleLogout}
                title="Logout"
                className="p-2 rounded-full text-forest-700 hover:bg-forest-100 hover:text-forest-900 transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <Link
              to="/login"
              className="hidden md:inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-forest-800 text-millet-50 text-sm font-semibold hover:bg-forest-700 transition-colors shadow-sm"
            >
              <User className="w-4 h-4" />
              Sign In
            </Link>
          )}

          {/* Mobile toggle */}
          <button
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden p-2 rounded-full bg-white border border-millet-300 text-forest-900"
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu */}
      {mobileOpen && (
        <div className="md:hidden border-t border-millet-200 bg-millet-50 px-4 py-4 space-y-2 shadow-lg">
          <Link
            to="/"
            onClick={() => setMobileOpen(false)}
            className="block px-4 py-2.5 rounded-xl text-sm font-medium text-forest-900 hover:bg-forest-100"
          >
            Drinks Menu
          </Link>
          {user && (
            <Link
              to="/orders"
              onClick={() => setMobileOpen(false)}
              className="block px-4 py-2.5 rounded-xl text-sm font-medium text-forest-900 hover:bg-forest-100"
            >
              My Orders & Tracking
            </Link>
          )}
          {user?.role === 'admin' && (
            <Link
              to="/admin"
              onClick={() => setMobileOpen(false)}
              className="block px-4 py-2.5 rounded-xl text-sm font-medium text-forest-900 hover:bg-forest-100"
            >
              Admin Dashboard
            </Link>
          )}
          <div className="pt-2 border-t border-millet-200">
            {user ? (
              <div className="flex items-center justify-between px-4 py-2">
                <div>
                  <div className="text-sm font-semibold text-forest-900">{user.name}</div>
                  <div className="text-xs text-forest-600">{user.email}</div>
                </div>
                <button
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-50 text-rose-700 text-xs font-semibold"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Logout
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                onClick={() => setMobileOpen(false)}
                className="block text-center px-4 py-2.5 rounded-full bg-forest-800 text-millet-50 text-sm font-semibold"
              >
                Sign In / Create Account
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
