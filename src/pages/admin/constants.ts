
import {
  Activity,
  ClipboardList,
  Factory,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  UserCog,
  Users,
} from 'lucide-react';

import type { PageId } from './types';

export const roles = [
  'ADMIN',
  'IE_MANAGER',
  'IE_OFFICER',
  'SUPERVISOR',
  'HR',
  'MANAGEMENT',
  'VIEWER',
] as const;

export const pages = [
  {
    id: 'overview',
    en: 'Overview',
    bn: 'ওভারভিউ',
    icon: LayoutDashboard,
  },
  {
    id: 'factories',
    en: 'Factory Management',
    bn: 'ফ্যাক্টরি ব্যবস্থাপনা',
    icon: Factory,
  },
  {
    id: 'users',
    en: 'User Management',
    bn: 'ইউজার ব্যবস্থাপনা',
    icon: Users,
  },
  {
    id: 'approvals',
    en: 'User Approvals',
    bn: 'ইউজার অনুমোদন',
    icon: ShieldCheck,
  },
  {
    id: 'admins',
    en: 'Admin Management',
    bn: 'অ্যাডমিন ব্যবস্থাপনা',
    icon: UserCog,
  },
  {
    id: 'permissions',
    en: 'Permissions',
    bn: 'পারমিশন',
    icon: ClipboardList,
  },
  {
    id: 'audit',
    en: 'Audit Logs',
    bn: 'অডিট লগ',
    icon: Activity,
  },
  {
    id: 'settings',
    en: 'System Settings',
    bn: 'সিস্টেম সেটিংস',
    icon: Settings,
  },
] as const;

export const implementedPages: readonly PageId[] = [
  'overview',
  'factories',
  'users',
  'approvals',
  'admins',
  'permissions',
];

export const storageKey = 'garments-ie-admin-active-page';

export const inputClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-100';

export const primaryClass =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50';

export const secondaryClass =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50';

export const dangerClass =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-semibold text-red-600 transition hover:border-red-300 hover:bg-red-100 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50';

export const cardClass =
  'rounded-2xl border border-slate-200 bg-white shadow-sm';
