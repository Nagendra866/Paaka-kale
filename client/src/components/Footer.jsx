import React from 'react';
import { Link } from 'react-router-dom';
import { Sprout, ShieldCheck, Clock, MapPin, Lock } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="bg-forest-900 text-millet-100 mt-20 no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10">
          <div className="md:col-span-2">
            <div className="flex items-center gap-2.5 mb-4">
              <div className="w-9 h-9 rounded-full bg-turmeric-500 text-white flex items-center justify-center">
                <Sprout className="w-5 h-5" />
              </div>
              <div>
                <span className="font-display text-2xl font-semibold text-white block leading-none">
                  Paka Kale
                </span>
                <span className="text-[10px] uppercase tracking-[0.2em] text-turmeric-400 font-semibold">
                  Pure Siridhanya Wellness Drinks
                </span>
              </div>
            </div>
            <p className="text-sm text-forest-200 max-w-md leading-relaxed">
              Handcrafted daily using all five positive Siridhanya millets — Foxtail, Little, Kodo,
              Barnyard, and Browntop. Fermented overnight in small earthenware batches for living
              gut health, balanced energy, and pure traditional flavor.
            </p>
            <div className="flex flex-wrap gap-4 mt-5 text-xs text-forest-200">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-turmeric-400" />
                Fresh batches 6 AM – 8 PM
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-turmeric-400" />
                Indiranagar, Bengaluru
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-turmeric-400" />
                100% Unrefined &amp; Zero Preservatives
              </span>
            </div>
          </div>

          <div>
            <h4 className="font-semibold text-white text-sm mb-3">Quick Links</h4>
            <ul className="space-y-2 text-sm text-forest-200">
              <li>
                <Link to="/" className="hover:text-turmeric-400 transition-colors">
                  Explore Drinks Menu
                </Link>
              </li>
              <li>
                <Link to="/orders" className="hover:text-turmeric-400 transition-colors">
                  Track My Order
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-turmeric-400 transition-colors">
                  Customer Login
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-semibold text-white text-sm mb-3">Store Access</h4>
            <p className="text-xs text-forest-200 leading-relaxed mb-3">
              Staff and store owners sign in through a separate protected administrator portal.
            </p>
            <Link
              to="/admin/login"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-forest-800 border border-forest-700 hover:border-turmeric-400 text-xs font-semibold text-millet-50 transition-colors"
            >
              <Lock className="w-3.5 h-3.5 text-turmeric-400" />
              Staff / Admin Portal
            </Link>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-forest-800 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-forest-200/80">
          <span>© {new Date().getFullYear()} Paka Kale Siridhanya Drinks. Crafted with positive millets.</span>
          <span>Secure OTP-verified deliveries • Direct UPI &amp; Bank Transfer supported.</span>
        </div>
      </div>
    </footer>
  );
}
