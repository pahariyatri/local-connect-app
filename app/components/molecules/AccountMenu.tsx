'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import UserAvatar from './UserAvatar';
import { useVendorKind } from '@/hooks/useVendorKind';
import type { VendorKind } from '@/utils/vendorHome';

type Role = 'Admin' | 'Vendor' | 'User' | string;

interface AccountMenuProps {
  user: { name?: string; phone?: string; role?: Role };
  accountLabel: string;
  logoutLabel: string;
  onLogout: () => void;
}

const ROLE_LABEL: Record<string, string> = { Admin: 'Super admin', Vendor: 'Vendor', User: 'Traveler' };
const ROLE_BADGE: Record<string, string> = {
  Admin: 'bg-violet-100 text-violet-800',
  Vendor: 'bg-sky-100 text-sky-800',
  User: 'bg-emerald-100 text-emerald-800',
};

function linksFor(role: Role, kind: VendorKind | null): { href: string; label: string }[] {
  if (role === 'Admin') {
    return [
      { href: '/admin/dashboard', label: 'Admin dashboard' },
      { href: '/admin/dashboard?tab=vendors', label: 'Vendor & service queue' },
      { href: '/admin/dashboard?tab=payouts', label: 'Bookings' },
      { href: '/profile', label: 'My profile' },
    ];
  }
  if (/vendor|host|broker/i.test(role) && kind === 'agency') {
    // Travel agent (A1): requests, partners and replies; no homestay pieces.
    return [
      { href: '/vendor/requests', label: 'Requests near you' },
      { href: '/vendor/partnerships', label: 'My network' },
      { href: '/vendor/partnerships/add', label: 'Find partners' },
      { href: '/profile/vendor', label: 'Business profile' },
      { href: '/profile', label: 'My profile' },
    ];
  }
  if (/vendor|host|broker/i.test(role)) {
    return [
      { href: '/vendor/today', label: 'Today' },
      { href: '/vendor/bookings', label: 'Bookings' },
      { href: '/vendor/requests', label: 'Requests near you' },
      { href: '/vendor/partnerships', label: 'My network' },
      { href: '/vendor/services', label: 'My services' },
      { href: '/vendor/payouts', label: 'Payouts' },
      { href: '/profile', label: 'My profile' },
    ];
  }
  return [
    { href: '/bookings', label: 'My bookings' },
    { href: '/requests', label: 'My requests' },
    { href: '/profile', label: 'My profile' },
  ];
}

const maskPhone = (p?: string) => (p && p.length >= 4 ? `••••••${p.slice(-4)}` : '');

/**
 * One avatar button for every role (traveler, vendor, admin). Tapping it opens
 * a dropdown with who is signed in, role-specific shortcuts, and Log out.
 */
export default function AccountMenu({ user, accountLabel, logoutLabel, onLogout }: AccountMenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const role: Role = user.role || 'User';
  const roleKey = /vendor|host|broker/i.test(role) ? 'Vendor' : role === 'Admin' ? 'Admin' : 'User';
  const { kind } = useVendorKind(roleKey === 'Vendor');

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account menu for ${accountLabel}`}
        data-testid="header-account"
        className="flex items-center gap-1 rounded-full p-0.5 sm:pr-1.5 border border-slate-200 bg-white hover:border-emerald-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 transition-colors"
      >
        <UserAvatar name={user.name} className="w-9 h-9 rounded-full bg-emerald-600 text-white text-xs font-black" iconClassName="w-4 h-4" />
        <svg viewBox="0 0 24 24" className={`hidden sm:block w-3.5 h-3.5 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth={2.5} aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
      </button>

      {open && (
        <div
          role="menu"
          data-testid="header-account-menu"
          className="absolute right-0 mt-2 w-64 max-w-[calc(100vw-2rem)] rounded-2xl bg-white border border-slate-200 shadow-2xl shadow-slate-300/50 py-2 z-50"
        >
          <div className="px-4 pb-3 pt-1 border-b border-slate-100">
            <p className="text-sm font-bold text-slate-900 truncate">{accountLabel}</p>
            <div className="mt-1 flex items-center gap-2">
              <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${ROLE_BADGE[roleKey]}`} data-testid="header-account-role">{ROLE_LABEL[roleKey]}</span>
              {user.phone && <span className="text-xs text-slate-500">{maskPhone(user.phone)}</span>}
            </div>
          </div>
          <div className="py-1">
            {linksFor(role, kind).map((l) => (
              <Link
                key={l.href}
                href={l.href}
                role="menuitem"
                onClick={() => setOpen(false)}
                className="flex min-h-[44px] items-center px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                {l.label}
              </Link>
            ))}
          </div>
          <div className="border-t border-slate-100 pt-1">
            <button
              type="button"
              role="menuitem"
              onClick={() => { setOpen(false); onLogout(); }}
              data-testid="header-logout"
              className="flex w-full min-h-[44px] items-center px-4 text-sm font-semibold text-rose-600 hover:bg-rose-50"
            >
              {logoutLabel}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
