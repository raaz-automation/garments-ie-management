
import {
  useCallback,
  useEffect,
  useState,
} from 'react';

import {
  Activity,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  ChevronRight,
  Factory,
  Globe2,
  LogOut,
  Menu,
  UserCog,
  Users,
  ShieldCheck,
  X,
} from 'lucide-react';

import { supabase } from '../lib/supabase';

import AdminManagement from './AdminManagement';
import PermissionsManagement from './PermissionsManagement';

import FactoryManagement from './admin/FactoryManagement';
import UserManagement from './admin/UserManagement';

import type {
  Lang,
  PageId,
  Props,
  Summary,
} from './admin/types';

import {
  cardClass,
  implementedPages,
  pages,
  primaryClass,
  secondaryClass,
  storageKey,
} from './admin/constants';

import {
  errorText,
  getInitialPage,
} from './admin/helpers';

import Notice from './admin/components/Notice';

/* =========================================================
   MAIN ADMIN DASHBOARD
========================================================= */

export default function AdminDashboard({
  onSignOut,
}: Props) {
  const [activePage, setActivePage] =
    useState<PageId>(getInitialPage);

  const [lang, setLang] = useState<Lang>('en');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState('');

  const bn = lang === 'bn';

  const t = (en: string, bangla: string) =>
    bn ? bangla : en;

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, activePage);
    } catch {
      // Storage may be unavailable.
    }
  }, [activePage]);

  const loadSummary = useCallback(async () => {
    setSummaryLoading(true);
    setSummaryError('');

    try {
      const { data, error: rpcError } = await supabase.rpc(
        'get_admin_dashboard_summary',
      );

      if (rpcError) throw rpcError;

      const row = Array.isArray(data) ? data[0] : data;

      if (!row) {
        throw new Error('Dashboard summary returned no data.');
      }

      setSummary({
        total_factories: Number(row.total_factories ?? 0),
        total_users: Number(row.total_users ?? 0),
        pending_users: Number(row.pending_users ?? 0),
        active_admins: Number(row.active_admins ?? 0),
      });
    } catch (err) {
      setSummaryError(errorText(err));
    } finally {
      setSummaryLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const activeItem =
    pages.find((page) => page.id === activePage) ?? pages[0];

  const ActiveIcon = activeItem.icon;
  const title = bn ? activeItem.bn : activeItem.en;

  function changePage(id: PageId) {
    setActivePage(id);
    setSidebarOpen(false);
  }

  const stats = [
    {
      key: 'total_factories',
      en: 'Total Factories',
      bn: 'মোট ফ্যাক্টরি',
      detailEn: 'Registered factories',
      detailBn: 'নিবন্ধিত ফ্যাক্টরি',
      icon: Building2,
      style: 'bg-blue-50 text-blue-600 ring-blue-100',
    },
    {
      key: 'total_users',
      en: 'Registered Users',
      bn: 'নিবন্ধিত ইউজার',
      detailEn: 'All user accounts',
      detailBn: 'সব ইউজার অ্যাকাউন্ট',
      icon: Users,
      style: 'bg-violet-50 text-violet-600 ring-violet-100',
    },
    {
      key: 'pending_users',
      en: 'Pending Approvals',
      bn: 'অনুমোদনের অপেক্ষায়',
      detailEn: 'Awaiting review',
      detailBn: 'যাচাইয়ের অপেক্ষায়',
      icon: ShieldCheck,
      style: 'bg-amber-50 text-amber-600 ring-amber-100',
    },
    {
      key: 'active_admins',
      en: 'Active Administrators',
      bn: 'সক্রিয় অ্যাডমিন',
      detailEn: 'Authorized admins',
      detailBn: 'অনুমোদিত অ্যাডমিন',
      icon: UserCog,
      style: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
    },
  ] as const;

  const description =
    activePage === 'overview'
      ? t(
          'Monitor your organization and manage IE operations.',
          'প্রতিষ্ঠান ও IE কার্যক্রম পরিচালনা করুন।',
        )
      : activePage === 'factories'
        ? t(
            'Manage factories, sewing units and production lines.',
            'ফ্যাক্টরি, সেলাই ইউনিট ও প্রোডাকশন লাইন পরিচালনা করুন।',
          )
        : activePage === 'users'
          ? t(
              'Manage registered user accounts and review their access status.',
              'নিবন্ধিত ইউজার ও অ্যাক্সেস স্ট্যাটাস পরিচালনা করুন।',
            )
          : activePage === 'approvals'
            ? t(
                'Review pending accounts and assign appropriate roles.',
                'Pending অ্যাকাউন্ট যাচাই করে উপযুক্ত রোল নির্ধারণ করুন।',
              )
            : activePage === 'admins'
              ? t(
                  'Manage privileged administrator accounts securely.',
                  'অ্যাডমিন অ্যাকাউন্ট নিরাপদে পরিচালনা করুন।',
                )
              : activePage === 'permissions'
                ? t(
                    'Control user access by factory, unit, line, module and action.',
                    'ফ্যাক্টরি, ইউনিট, লাইন, মডিউল ও অ্যাকশন অনুযায়ী ইউজার অ্যাক্সেস নিয়ন্ত্রণ করুন।',
                  )
                : t(
                    'Secure administrative module.',
                    'সুরক্ষিত প্রশাসনিক মডিউল।',
                  );

  return (
    <div className="min-h-screen bg-[#f5f7fb] text-slate-800">
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-sm lg:hidden"
        />
      )}

      {/* SIDEBAR */}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[270px] flex-col overflow-y-auto bg-[#101b35] text-white transition-transform duration-300 lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-[82px] shrink-0 items-center justify-between border-b border-white/10 px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500 shadow-lg shadow-blue-500/20">
              <Factory size={22} />
            </div>

            <div>
              <div className="text-[16px] font-bold tracking-tight">
                Garments IE
              </div>

              <div className="mt-0.5 text-[9px] font-semibold tracking-[2px] text-blue-200/70">
                MANAGEMENT SYSTEM
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-2 text-slate-400 lg:hidden"
            aria-label="Close sidebar"
          >
            <X size={19} />
          </button>
        </div>

        <div className="flex-1 px-4 pt-7">
          <div className="mb-3 px-3 text-[10px] font-bold tracking-[1.7px] text-slate-500">
            {t('MAIN MENU', 'প্রধান মেনু')}
          </div>

          <div className="mb-2 px-3 text-[10px] font-bold tracking-[1.5px] text-slate-500">
            {t('WORKSPACE', 'ওয়ার্কস্পেস')}
          </div>

          <nav aria-label="Workspace navigation" className="space-y-1">
            {pages.slice(0, 4).map((page) => {
              const Icon = page.icon;
              const selected = activePage === page.id;

              return (
                <button
                  key={page.id}
                  type="button"
                  aria-current={selected ? 'page' : undefined}
                  onClick={() => changePage(page.id)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-[11px] text-left text-[13px] font-medium transition ${
                    selected
                      ? 'bg-blue-600 text-white shadow-lg shadow-blue-950/30'
                      : 'text-slate-400 hover:bg-white/[0.07] hover:text-white'
                  }`}
                >
                  <Icon size={18} strokeWidth={1.8} />
                  <span className="flex-1">
                    {bn ? page.bn : page.en}
                  </span>
                  {selected && <ChevronRight size={15} />}
                </button>
              );
            })}
          </nav>

          <div className="mb-2 mt-7 px-3 text-[10px] font-bold tracking-[1.5px] text-slate-500">
            {t('ADMINISTRATION', 'অ্যাডমিনিস্ট্রেশন')}
          </div>

          <nav aria-label="Administration navigation" className="space-y-1">
            {pages.slice(4).map((page) => {
              const Icon = page.icon;
              const selected = activePage === page.id;

              return (
                <button
                  key={page.id}
                  type="button"
                  aria-current={selected ? 'page' : undefined}
                  onClick={() => changePage(page.id)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-[11px] text-left text-[13px] font-medium transition ${
                    selected
                      ? 'bg-blue-600 text-white shadow-lg shadow-blue-950/30'
                      : 'text-slate-400 hover:bg-white/[0.07] hover:text-white'
                  }`}
                >
                  <Icon size={18} strokeWidth={1.8} />
                  <span className="flex-1">
                    {bn ? page.bn : page.en}
                  </span>
                  {selected && <ChevronRight size={15} />}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="mt-auto border-t border-white/10 p-4">
          <div className="mb-3 flex items-center gap-3 rounded-xl bg-white/[0.06] p-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-500/20 text-sm font-bold text-blue-200">
              A
            </div>

            <div className="min-w-0 flex-1">
              <div className="truncate text-[13px] font-semibold">
                Administrator
              </div>

              <div className="mt-0.5 text-[10px] font-semibold tracking-wider text-blue-300">
                ADMIN
              </div>
            </div>

            <CheckCircle2 size={16} className="text-emerald-400" />
          </div>

          <button
            type="button"
            onClick={onSignOut}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-[13px] font-medium text-slate-400 transition hover:bg-red-500/10 hover:text-red-300"
          >
            <LogOut size={17} />
            {t('Sign Out', 'সাইন আউট')}
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT */}

      <div className="min-h-screen lg:pl-[270px]">
        {/* HEADER */}

        <header className="sticky top-0 z-30 flex h-[76px] items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xl sm:px-7 lg:px-9">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-xl border border-slate-200 p-2 text-slate-600 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu size={20} />
            </button>

            <div className="min-w-0">
              <div className="hidden items-center gap-2 text-[11px] text-slate-400 sm:flex">
                Garments IE
                <ChevronRight size={12} />
                <span className="text-slate-600">{title}</span>
              </div>

              <h1 className="truncate text-[17px] font-bold text-slate-900 sm:mt-1 sm:text-[19px]">
                {title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-4">
            <button
              type="button"
              onClick={() => setLang(bn ? 'en' : 'bn')}
              className={secondaryClass}
              title="Change language"
              aria-label="Change language"
            >
              <Globe2 size={16} />
              {bn ? 'EN' : 'বাংলা'}
            </button>

            <div className="hidden h-10 items-center gap-2 border-l border-slate-200 pl-4 sm:flex">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-blue-700">
                A
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-800">
                  Administrator
                </div>

                <div className="text-[10px] text-slate-400">
                  System Admin
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* PAGE BODY */}

        <main className="mx-auto max-w-[1600px] px-4 py-7 sm:px-7 sm:py-9 lg:px-9">
          <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[1.5px] text-blue-600">
                <span className="h-1.5 w-1.5 rounded-full bg-blue-600" />
                {t('ADMIN CONTROL CENTER', 'অ্যাডমিন কন্ট্রোল সেন্টার')}
              </div>

              <h2 className="text-[25px] font-bold tracking-tight text-slate-900 sm:text-[30px]">
                {activePage === 'overview'
                  ? t('Welcome back, Administrator', 'স্বাগতম, Administrator')
                  : title}
              </h2>

              <p className="mt-2 max-w-2xl text-[13px] leading-6 text-slate-500">
                {description}
              </p>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-slate-500">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              {t('Account active', 'অ্যাকাউন্ট সক্রিয়')}
            </div>
          </div>

          {/* FACTORY MANAGEMENT */}

          {activePage === 'factories' && (
            <FactoryManagement
              lang={lang}
              onChanged={() => void loadSummary()}
            />
          )}

          {/* USER MANAGEMENT */}

          {activePage === 'users' && (
            <UserManagement
              lang={lang}
              approvalsOnly={false}
              onChanged={() => void loadSummary()}
            />
          )}

          {/* USER APPROVALS */}

          {activePage === 'approvals' && (
            <UserManagement
              lang={lang}
              approvalsOnly
              onChanged={() => void loadSummary()}
            />
          )}

          {/* ADMIN MANAGEMENT */}

          {activePage === 'admins' && (
            <AdminManagement
              isBn={bn}
              onChanged={() => void loadSummary()}
            />
          )}

          {/* PERMISSIONS */}

          {activePage === 'permissions' && (
            <PermissionsManagement
              isBn={bn}
              onChanged={() => void loadSummary()}
            />
          )}

          {/* OVERVIEW */}

          {activePage === 'overview' && (
            <>
              <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
                {stats.map((stat) => {
                  const Icon = stat.icon;
                  const value = summary?.[stat.key];

                  return (
                    <div
                      key={stat.key}
                      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg"
                    >
                      <div className="flex items-start justify-between">
                        <div className={`flex h-11 w-11 items-center justify-center rounded-xl ring-1 ${stat.style}`}>
                          <Icon size={20} strokeWidth={1.8} />
                        </div>

                        <span className="rounded-lg bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-400">
                          {t('OVERVIEW', 'সারাংশ')}
                        </span>
                      </div>

                      <div className="mt-5 text-[28px] font-bold tracking-tight text-slate-900">
                        {summaryLoading
                          ? '...'
                          : value?.toLocaleString(bn ? 'bn-BD' : 'en-US') ?? '—'}
                      </div>

                      <div className="mt-1 text-[13px] font-semibold text-slate-700">
                        {bn ? stat.bn : stat.en}
                      </div>

                      <div className="mt-1 text-[11px] text-slate-400">
                        {bn ? stat.detailBn : stat.detailEn}
                      </div>
                    </div>
                  );
                })}
              </div>

              {summaryError && (
                <div className="mt-4">
                  <Notice
                    error={summaryError}
                    success=""
                    onClose={() => setSummaryError('')}
                  />
                </div>
              )}

              <div className="mt-7 grid gap-5 xl:grid-cols-3">
                <section className={`${cardClass} p-5 sm:p-6 xl:col-span-2`}>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-[15px] font-bold text-slate-900">
                        {t('Administration Modules', 'অ্যাডমিন মডিউলসমূহ')}
                      </h3>

                      <p className="mt-1 text-xs text-slate-400">
                        {t('Access your management areas', 'প্রয়োজনীয় মডিউল নির্বাচন করুন')}
                      </p>
                    </div>

                    <span className="rounded-lg bg-blue-50 px-2.5 py-1.5 text-[10px] font-semibold text-blue-700">
                      {pages.length} {t('MODULES', 'মডিউল')}
                    </span>
                  </div>

                  <div className="mt-5 grid gap-3 sm:grid-cols-2">
                    {pages.slice(1).map((page) => {
                      const Icon = page.icon;

                      return (
                        <button
                          key={page.id}
                          type="button"
                          onClick={() => changePage(page.id)}
                          className="group flex min-h-[76px] items-center gap-3 rounded-xl border border-slate-100 bg-white p-3.5 text-left transition hover:border-blue-200 hover:bg-blue-50/50"
                        >
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 group-hover:bg-blue-100 group-hover:text-blue-700">
                            <Icon size={19} />
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-slate-800">
                              {bn ? page.bn : page.en}
                            </div>

                            <div className="mt-1 text-[10px] text-slate-400">
                              {t('Open module', 'মডিউল খুলুন')}
                            </div>
                          </div>

                          <ArrowUpRight
                            size={16}
                            className="text-slate-300 group-hover:text-blue-600"
                          />
                        </button>
                      );
                    })}
                  </div>
                </section>

                <section className={`${cardClass} p-5 sm:p-6`}>
                  <div className="flex items-center gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                      <Activity size={18} />
                    </div>

                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        {t('System Status', 'সিস্টেম স্ট্যাটাস')}
                      </h3>

                      <p className="text-[10px] text-slate-400">
                        {t('Account information', 'অ্যাকাউন্ট তথ্য')}
                      </p>
                    </div>
                  </div>

                  <div className="mt-6 rounded-xl border border-emerald-100 bg-emerald-50/60 p-4">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 size={17} className="text-emerald-600" />

                      <span className="text-xs font-bold text-emerald-800">
                        {t('Admin account active', 'অ্যাডমিন অ্যাকাউন্ট সক্রিয়')}
                      </span>
                    </div>

                    <p className="mt-2 text-[11px] leading-5 text-emerald-800/70">
                      {t(
                        'Your account is authenticated with the ADMIN role.',
                        'আপনার ADMIN অ্যাকাউন্ট সক্রিয় রয়েছে।',
                      )}
                    </p>
                  </div>

                  <div className="mt-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-500">
                        {t('Account role', 'অ্যাকাউন্ট রোল')}
                      </span>

                      <span className="rounded-md bg-blue-50 px-2 py-1 text-[10px] font-bold text-blue-700">
                        ADMIN
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-500">
                        {t('Access status', 'অ্যাক্সেস স্ট্যাটাস')}
                      </span>

                      <span className="text-xs font-semibold text-emerald-600">
                        ACTIVE
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-500">
                        {t('Security', 'নিরাপত্তা')}
                      </span>

                      <span className="text-xs font-semibold text-slate-700">
                        Supabase Auth
                      </span>
                    </div>
                  </div>
                </section>
              </div>

              <div className="mt-6 flex flex-col justify-between gap-3 rounded-2xl border border-blue-100 bg-gradient-to-r from-blue-50 to-indigo-50 p-5 sm:flex-row sm:items-center">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-blue-700 shadow-sm">
                    <Users size={21} />
                  </div>

                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {t('Review new registrations', 'নতুন নিবন্ধন যাচাই করুন')}
                    </h3>

                    <p className="mt-1 text-xs text-slate-500">
                      {t(
                        'Approve eligible users and assign roles.',
                        'যোগ্য ইউজার অনুমোদন করে রোল নির্ধারণ করুন।',
                      )}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  className={primaryClass}
                  onClick={() => changePage('approvals')}
                >
                  {t('User Approvals', 'ইউজার অনুমোদন')}
                  <ChevronRight size={15} />
                </button>
              </div>
            </>
          )}

          {/* UNIMPLEMENTED MODULES */}

          {!implementedPages.includes(activePage) && (
            <section className={`${cardClass} p-6 sm:p-9`}>
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                <ActiveIcon size={23} />
              </div>

              <h3 className="mt-5 text-lg font-bold text-slate-900">
                {title}
              </h3>

              <p className="mt-2 max-w-xl text-sm leading-6 text-slate-500">
                {t(
                  'Database operations, server-side authorization and audit logging must be verified before enabling this module.',
                  'এই মডিউল চালুর আগে Database, Server-side Authorization ও Audit Log যাচাই করতে হবে।',
                )}
              </p>

              <div className="mt-6 inline-flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700">
                <Activity size={14} />
                {t('Module implementation pending', 'মডিউলের কাজ বাকি')}
              </div>
            </section>
          )}

          <footer className="mt-9 flex flex-col justify-between gap-2 border-t border-slate-200 pt-5 text-[10px] text-slate-400 sm:flex-row">
            <span>Garments IE Management System</span>
            <span>Enterprise Administration Workspace</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
