
import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Check,
  ChevronDown,
  ClipboardList,
  Factory,
  Gauge,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldAlert,
  Users,
  Workflow,
  X,
  ArrowLeft,
} from 'lucide-react';

import { useUserPermissions } from '../hooks/useUserPermissions';
import OperatorMaster from './ie/OperatorMaster';

type Props = {
  userId: string;
  fullName: string;
  email: string | null;
  language?: string;
  onSignOut: () => void;
};

const ALL_LINES = '__ALL_LINES__';

const MODULES = [
  { key: 'dashboard', en: 'Dashboard', bn: 'ড্যাশবোর্ড', description: 'Your IE workspace overview', icon: LayoutDashboard },
  { key: 'operator_master', en: 'Operator Master', bn: 'অপারেটর মাস্টার', description: 'Operator information and records', icon: Users },
  { key: 'process_master', en: 'Process & SMV Master', bn: 'প্রসেস ও SMV মাস্টার', description: 'Process definitions and SMV records', icon: Workflow },
  { key: 'production_entry', en: 'Production Entry', bn: 'প্রোডাকশন এন্ট্রি', description: 'Operator-wise process production records', icon: ClipboardList },
  { key: 'efficiency_analysis', en: 'Efficiency Analysis', bn: 'দক্ষতা বিশ্লেষণ', description: 'Production efficiency analysis', icon: Gauge },
  { key: 'skill_matrix', en: 'Skill Matrix', bn: 'স্কিল ম্যাট্রিক্স', description: 'Operation-wise operator skill grades', icon: Activity },
  { key: 'manpower_planning', en: 'Manpower Planning', bn: 'ম্যানপাওয়ার প্ল্যানিং', description: 'Line-wise manpower planning', icon: Factory },
  { key: 'reports', en: 'Reports', bn: 'রিপোর্ট', description: 'IE reports and data exports', icon: BarChart3 },
] as const;

const ACTION_LABELS: Record<string, { en: string; bn: string }> = {
  view: { en: 'View', bn: 'দেখুন' },
  create: { en: 'Create', bn: 'তৈরি' },
  edit: { en: 'Edit', bn: 'সম্পাদনা' },
  delete: { en: 'Delete', bn: 'ডিলিট' },
  approve: { en: 'Approve', bn: 'অনুমোদন' },
  export: { en: 'Export', bn: 'এক্সপোর্ট' },
};

export default function IEDashboard({
  userId,
  fullName,
  email,
  language = 'en',
  onSignOut,
}: Props) {
  const isBn = language === 'bn';

  const [activeModule, setActiveModule] = useState('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedFactoryId, setSelectedFactoryId] = useState('');
  const [selectedUnitId, setSelectedUnitId] = useState('');
  const [selectedLineId, setSelectedLineId] = useState('');

  const {
    permissions,
    factories,
    units,
    lines,
    loading,
    error,
    hasPermission,
    refresh,
  } = useUserPermissions(userId);

  const selectedFactory = factories.find(
    factory => factory.id === selectedFactoryId,
  );

  const availableUnits = useMemo(
    () => units.filter(unit => unit.factory_id === selectedFactoryId),
    [units, selectedFactoryId],
  );

  const selectedUnit = availableUnits.find(
    unit => unit.id === selectedUnitId,
  );

  const availableLines = useMemo(
    () => lines.filter(line => line.unit_id === selectedUnitId),
    [lines, selectedUnitId],
  );

  const canSelectAllLines = permissions.some(permission =>
    permission.factory_id === selectedFactoryId &&
    (
      permission.unit_id === null ||
      (
        permission.unit_id === selectedUnitId &&
        permission.line_id === null
      )
    ),
  );

  const selectedScope = useMemo(() => {
    if (!selectedFactoryId || !selectedUnitId || !selectedLineId) {
      return undefined;
    }

    return {
      factoryId: selectedFactoryId,
      unitId: selectedUnitId,
      lineId: selectedLineId === ALL_LINES ? null : selectedLineId,
    };
  }, [selectedFactoryId, selectedUnitId, selectedLineId]);

  const scopedPermissionCount = useMemo(() => {
    if (!selectedScope) return 0;

    const effective = permissions.filter(permission =>
      hasPermission(
        permission.module_key,
        permission.action_key,
        selectedScope,
      ),
    );

    return new Set(
      effective.map(
        permission => `${permission.module_key}:${permission.action_key}`,
      ),
    ).size;
  }, [permissions, hasPermission, selectedScope]);

  useEffect(() => {
    if (!factories.length) {
      setSelectedFactoryId('');
      return;
    }

    if (!factories.some(factory => factory.id === selectedFactoryId)) {
      setSelectedFactoryId(factories[0].id);
      setSelectedUnitId('');
      setSelectedLineId('');
    }
  }, [factories, selectedFactoryId]);

  useEffect(() => {
    if (!availableUnits.length) {
      setSelectedUnitId('');
      setSelectedLineId('');
      return;
    }

    if (!availableUnits.some(unit => unit.id === selectedUnitId)) {
      setSelectedUnitId(availableUnits[0].id);
      setSelectedLineId('');
    }
  }, [availableUnits, selectedUnitId]);

  useEffect(() => {
    if (!selectedUnitId) {
      setSelectedLineId('');
      return;
    }

    if (!availableLines.length) {
      setSelectedLineId(canSelectAllLines ? ALL_LINES : '');
      return;
    }

    if (canSelectAllLines) {
      if (
        !selectedLineId ||
        (
          selectedLineId !== ALL_LINES &&
          !availableLines.some(line => line.id === selectedLineId)
        )
      ) {
        setSelectedLineId(ALL_LINES);
      }
      return;
    }

    if (!availableLines.some(line => line.id === selectedLineId)) {
      setSelectedLineId(availableLines[0].id);
    }
  }, [
    selectedUnitId,
    availableLines,
    canSelectAllLines,
    selectedLineId,
  ]);

  const availableModules = useMemo(
    () => selectedScope
      ? MODULES.filter(module =>
          hasPermission(module.key, 'view', selectedScope),
        )
      : [],
    [hasPermission, selectedScope],
  );

  const selectedModule = MODULES.find(
    module => module.key === activeModule,
  );

  const selectedModuleAllowed = availableModules.some(
    module => module.key === activeModule,
  );

  useEffect(() => {
    if (!availableModules.length) {
      setActiveModule('');
      return;
    }

    if (!availableModules.some(module => module.key === activeModule)) {
      setActiveModule(availableModules[0].key);
    }
  }, [availableModules, activeModule]);

  const getActions = (moduleKey: string) => {
    if (!selectedScope) return [];

    return permissions
      .filter(permission =>
        permission.module_key === moduleKey &&
        hasPermission(moduleKey, permission.action_key, selectedScope),
      )
      .map(permission => permission.action_key)
      .filter((action, index, array) => array.indexOf(action) === index)
      .sort();
  };

  const moduleActions = selectedModule
    ? getActions(selectedModule.key)
    : [];

  const selectModule = (moduleKey: string) => {
    setActiveModule(moduleKey);
    setMobileMenuOpen(false);
  };

  const text = {
    workspace: isBn ? 'IE ওয়ার্কস্পেস' : 'IE WORKSPACE',
    overview: isBn ? 'কাজের সারসংক্ষেপ' : 'Workspace overview',
    welcome: isBn ? 'স্বাগতম' : 'Welcome',
    modules: isBn ? 'অনুমোদিত মডিউল' : 'Authorized modules',
    permissions: isBn ? 'সক্রিয় পারমিশন' : 'Active permissions',
    access: isBn ? 'আপনার অ্যাক্সেস' : 'Your access',
    available: isBn ? 'অনুমোদিত' : 'Authorized',
    noModules: isBn
      ? 'নির্বাচিত Scope-এ কোনো Module View Permission নেই।'
      : 'No module view permission is available in the selected scope.',
    noAccess: isBn
      ? 'এই মডিউল দেখার অনুমতি আপনার নেই।'
      : 'You do not have permission to view this module.',
    loading: isBn
      ? 'পারমিশন ও Scope যাচাই করা হচ্ছে...'
      : 'Verifying permissions and authorized scopes...',
    loadError: isBn
      ? 'পারমিশন বা Factory Directory লোড করা যায়নি। নিরাপত্তার কারণে সব অ্যাক্সেস বন্ধ রাখা হয়েছে।'
      : 'Permissions or factory directory could not be loaded. All access is blocked for security.',
    retry: isBn ? 'আবার চেষ্টা করুন' : 'Try again',
    signOut: isBn ? 'সাইন আউট' : 'Sign out',
    actions: isBn ? 'অনুমোদিত কাজ' : 'Allowed actions',
    comingSoon: isBn
      ? 'এই মডিউলের কার্যক্রম পরবর্তী ধাপে যুক্ত করা হবে।'
      : 'This module will be implemented in the next development step.',
    noActions: isBn
      ? 'এই Scope-এ কোনো Action Permission নেই।'
      : 'No action permissions are assigned in this scope.',
    ieOfficer: 'IE OFFICER',
    factory: isBn ? 'ফ্যাক্টরি' : 'Factory',
    unit: isBn ? 'ইউনিট' : 'Unit',
    line: isBn ? 'লাইন' : 'Line',
    allLines: isBn ? 'ইউনিটের সব অনুমোদিত লাইন' : 'All permitted lines in unit',
    noFactory: isBn ? 'কোনো অনুমোদিত ফ্যাক্টরি নেই' : 'No authorized factory',
    noUnit: isBn ? 'কোনো অনুমোদিত ইউনিট নেই' : 'No authorized unit',
    noLine: isBn ? 'কোনো অনুমোদিত লাইন নেই' : 'No authorized line',
    scope: isBn ? 'বর্তমান কাজের Scope' : 'Current workspace scope',
    scopeRequired: isBn
      ? 'কাজ শুরু করতে অনুমোদিত Factory, Unit ও Line নির্বাচন করুন।'
      : 'Select an authorized factory, unit and line to continue.',
    back: isBn ? 'ড্যাশবোর্ডে ফিরুন' : 'Back to Dashboard',
  };

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 p-6">
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-slate-700 border-t-blue-400" />
          <p className="text-sm font-medium text-slate-200">{text.loading}</p>
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 p-6">
        <section className="w-full max-w-md rounded-2xl border border-red-900/60 bg-slate-900 p-7 text-center shadow-2xl">
          <ShieldAlert className="mx-auto mb-4 h-10 w-10 text-red-400" />
          <h1 className="text-lg font-semibold text-white">
            {isBn ? 'পারমিশন যাচাই ব্যর্থ' : 'Permission verification failed'}
          </h1>
          <p className="mt-3 text-sm leading-6 text-slate-400">
            {text.loadError}
          </p>
          <p className="mt-3 break-words text-xs text-red-300">{error}</p>
          <div className="mt-6 flex justify-center gap-3">
            <button
              onClick={() => void refresh()}
              className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-500"
            >
              {text.retry}
            </button>
            <button
              onClick={onSignOut}
              className="rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-800"
            >
              {text.signOut}
            </button>
          </div>
        </section>
      </main>
    );
  }

  const SidebarContent = () => (
    <>
      <div className="flex h-20 items-center gap-3 border-b border-white/10 px-5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/15 text-blue-300">
          <Factory size={22} />
        </div>
        <div>
          <p className="text-sm font-bold tracking-wide text-white">GARMENTS IE</p>
          <p className="mt-0.5 text-[10px] font-semibold tracking-[0.18em] text-slate-400">
            MANAGEMENT SYSTEM
          </p>
        </div>
      </div>

      <div className="px-4 pb-2 pt-6">
        <p className="px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">
          {text.workspace}
        </p>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4">
        {availableModules.map(module => {
          const Icon = module.icon;
          const active = activeModule === module.key;

          return (
            <button
              key={module.key}
              onClick={() => selectModule(module.key)}
              className={`group flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition ${
                active
                  ? 'bg-blue-600 text-white shadow-lg shadow-blue-950/30'
                  : 'text-slate-400 hover:bg-white/5 hover:text-white'
              }`}
            >
              <Icon size={18} className="shrink-0" />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">
                {isBn ? module.bn : module.en}
              </span>
              {active && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
            </button>
          );
        })}

        {!availableModules.length && (
          <p className="px-3 py-4 text-xs leading-6 text-slate-500">
            {text.noModules}
          </p>
        )}
      </nav>

      <div className="border-t border-white/10 p-4">
        <div className="mb-3 flex items-center gap-3 rounded-xl bg-white/5 p-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-500/20 text-sm font-bold text-blue-200">
            {fullName.trim().charAt(0).toUpperCase() || 'U'}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">{fullName}</p>
            <p className="truncate text-[11px] text-slate-400">{text.ieOfficer}</p>
          </div>
        </div>
        <button
          onClick={onSignOut}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-400 transition hover:bg-red-500/10 hover:text-red-300"
        >
          <LogOut size={17} />
          {text.signOut}
        </button>
      </div>
    </>
  );

  const isDashboard = activeModule === 'dashboard';

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800">
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            aria-label="Close navigation"
            onClick={() => setMobileMenuOpen(false)}
            className="absolute inset-0 bg-slate-950/60"
          />
          <aside className="relative flex h-full w-72 flex-col bg-[#101b35] shadow-2xl">
            <button
              onClick={() => setMobileMenuOpen(false)}
              className="absolute right-3 top-5 z-10 rounded-lg p-2 text-slate-300 hover:bg-white/10"
              aria-label="Close menu"
            >
              <X size={19} />
            </button>
            <SidebarContent />
          </aside>
        </div>
      )}

      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-[#101b35] lg:flex">
        <SidebarContent />
      </aside>

      <div className="min-h-screen lg:pl-64">
        <header className="sticky top-0 z-20 flex h-[72px] items-center justify-between border-b border-slate-200 bg-white/95 px-5 backdrop-blur md:px-8">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open menu"
            >
              <Menu size={21} />
            </button>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                {text.workspace}
              </p>
              <h1 className="text-base font-bold text-slate-800">
                {isDashboard
                  ? text.overview
                  : selectedModule
                    ? isBn ? selectedModule.bn : selectedModule.en
                    : text.workspace}
              </h1>
            </div>
          </div>

          <div className="hidden items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 sm:flex">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span className="text-xs font-semibold text-emerald-700">
              {text.available}
            </span>
          </div>
        </header>

        <main className="mx-auto max-w-[1500px] p-5 md:p-8">

          {/* Factory / Unit / Line Scope: available in every module */}
          <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-6">
            <div className="mb-5 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-800">{text.scope}</h2>
                <p className="mt-1 text-xs text-slate-500">{text.scopeRequired}</p>
              </div>
              <div className="rounded-xl bg-blue-50 p-3 text-blue-700">
                <Factory size={21} />
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <label className="mb-2 block text-xs font-bold text-slate-600">
                  {text.factory}
                </label>
                <div className="relative">
                  <select
                    value={selectedFactoryId}
                    onChange={event => {
                      setSelectedFactoryId(event.target.value);
                      setSelectedUnitId('');
                      setSelectedLineId('');
                    }}
                    disabled={!factories.length}
                    className="w-full appearance-none rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 pr-10 text-sm font-medium text-slate-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 disabled:opacity-60"
                  >
                    {!factories.length && <option value="">{text.noFactory}</option>}
                    {factories.map(factory => (
                      <option key={factory.id} value={factory.id}>
                        {factory.factory_code} — {factory.factory_name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={17} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                </div>
              </div>

              <div>
                <label className="mb-2 block text-xs font-bold text-slate-600">
                  {text.unit}
                </label>
                <div className="relative">
                  <select
                    value={selectedUnitId}
                    onChange={event => {
                      setSelectedUnitId(event.target.value);
                      setSelectedLineId('');
                    }}
                    disabled={!selectedFactoryId || !availableUnits.length}
                    className="w-full appearance-none rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 pr-10 text-sm font-medium text-slate-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 disabled:opacity-60"
                  >
                    {!availableUnits.length && <option value="">{text.noUnit}</option>}
                    {availableUnits.map(unit => (
                      <option key={unit.id} value={unit.id}>
                        {unit.unit_code} — {unit.unit_name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={17} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                </div>
              </div>

              <div>
                <label className="mb-2 block text-xs font-bold text-slate-600">
                  {text.line}
                </label>
                <div className="relative">
                  <select
                    value={selectedLineId}
                    onChange={event => setSelectedLineId(event.target.value)}
                    disabled={!selectedUnitId || (!availableLines.length && !canSelectAllLines)}
                    className="w-full appearance-none rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 pr-10 text-sm font-medium text-slate-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 disabled:opacity-60"
                  >
                    {canSelectAllLines && (
                      <option value={ALL_LINES}>{text.allLines}</option>
                    )}
                    {!availableLines.length && !canSelectAllLines && (
                      <option value="">{text.noLine}</option>
                    )}
                    {availableLines.map(line => (
                      <option key={line.id} value={line.id}>
                        {line.line_code} — {line.line_name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={17} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                </div>
              </div>
            </div>

            {selectedScope && selectedFactory && selectedUnit && (
              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                <span className="text-xs font-semibold text-slate-500">
                  {isBn ? 'নির্বাচিত:' : 'Selected:'}
                </span>
                <span className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800">
                  {selectedFactory.factory_code}
                </span>
                <span className="text-slate-300">/</span>
                <span className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800">
                  {selectedUnit.unit_code}
                </span>
                <span className="text-slate-300">/</span>
                <span className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800">
                  {selectedLineId === ALL_LINES
                    ? text.allLines
                    : availableLines.find(line => line.id === selectedLineId)?.line_code ?? '—'}
                </span>
                <span className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                  <Check size={14} />
                  {text.available}
                </span>
              </div>
            )}
          </section>

          {!selectedScope ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
              <ShieldAlert className="mb-3 text-amber-600" size={25} />
              <p className="text-sm font-semibold text-amber-900">
                {!factories.length ? text.noFactory : text.scopeRequired}
              </p>
            </div>
          ) : !selectedModuleAllowed || !selectedModule ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
              <ShieldAlert className="mb-3 text-amber-600" size={25} />
              <p className="text-sm font-semibold text-amber-900">{text.noAccess}</p>
            </div>
          ) : isDashboard ? (

            /* Dashboard only */
            <>
              <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#14284c] to-[#1d477d] p-6 text-white shadow-lg md:p-8">
                <div className="relative z-10 max-w-2xl">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-200">
                    {text.welcome}
                  </p>
                  <h2 className="mt-2 text-2xl font-bold md:text-3xl">{fullName}</h2>
                  <p className="mt-2 text-sm text-blue-100">{text.overview}</p>
                  {email && <p className="mt-4 text-xs text-blue-200">{email}</p>}
                </div>
                <div className="pointer-events-none absolute -right-10 -top-20 h-64 w-64 rounded-full border-[32px] border-white/5" />
                <div className="pointer-events-none absolute -bottom-28 right-28 h-64 w-64 rounded-full border-[24px] border-white/5" />
              </section>

              <section className="mt-6 grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-sm font-medium text-slate-500">{text.modules}</p>
                  <div className="mt-2 flex items-center justify-between">
                    <p className="text-3xl font-bold tabular-nums text-slate-800">
                      {availableModules.length}
                    </p>
                    <div className="rounded-xl bg-blue-50 p-3 text-blue-600">
                      <LayoutDashboard size={22} />
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-sm font-medium text-slate-500">{text.permissions}</p>
                  <div className="mt-2 flex items-center justify-between">
                    <p className="text-3xl font-bold tabular-nums text-slate-800">
                      {scopedPermissionCount}
                    </p>
                    <div className="rounded-xl bg-emerald-50 p-3 text-emerald-600">
                      <ShieldAlert size={22} />
                    </div>
                  </div>
                </div>
              </section>

              <section className="mt-8">
                <div className="mb-4">
                  <h2 className="text-lg font-bold text-slate-800">{text.access}</h2>
                  <p className="mt-1 text-sm text-slate-500">{text.modules}</p>
                </div>

                {!availableModules.length ? (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
                    <ShieldAlert className="mb-3 text-amber-600" size={25} />
                    <p className="text-sm font-semibold text-amber-900">{text.noModules}</p>
                  </div>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {availableModules.map(module => {
                      const Icon = module.icon;
                      const actions = getActions(module.key);

                      return (
                        <button
                          key={module.key}
                          onClick={() => selectModule(module.key)}
                          className="rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md"
                        >
                          <div className="flex items-start justify-between">
                            <div className="rounded-xl bg-blue-50 p-3 text-blue-700">
                              <Icon size={21} />
                            </div>
                            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                              {text.available}
                            </span>
                          </div>
                          <h3 className="mt-4 text-sm font-bold text-slate-800">
                            {isBn ? module.bn : module.en}
                          </h3>
                          <p className="mt-1 text-xs leading-5 text-slate-500">
                            {module.description}
                          </p>
                          <div className="mt-4 flex flex-wrap gap-1.5">
                            {actions.map(action => (
                              <span
                                key={action}
                                className="rounded-md bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-600"
                              >
                                {ACTION_LABELS[action]
                                  ? isBn
                                    ? ACTION_LABELS[action].bn
                                    : ACTION_LABELS[action].en
                                  : action}
                              </span>
                            ))}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            </>

          ) : (

            /* Individual module page */
            <section className="min-h-[500px]">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-3">
                    <div className="rounded-xl bg-blue-50 p-3 text-blue-700">
                      {(() => {
                        const Icon = selectedModule.icon;
                        return <Icon size={22} />;
                      })()}
                    </div>
                    <div>
                      <h2 className="text-xl font-bold text-slate-800">
                        {isBn ? selectedModule.bn : selectedModule.en}
                      </h2>
                      <p className="mt-1 text-sm text-slate-500">
                        {selectedModule.description}
                      </p>
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => selectModule('dashboard')}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:border-blue-300 hover:text-blue-700"
                >
                  <ArrowLeft size={16} />
                  {text.back}
                </button>
              </div>

              <div className="mb-5 flex flex-wrap items-center gap-2">
                {moduleActions.map(action => (
                  <span
                    key={action}
                    className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800"
                  >
                    {ACTION_LABELS[action]
                      ? isBn
                        ? ACTION_LABELS[action].bn
                        : ACTION_LABELS[action].en
                      : action}
                  </span>
                ))}
                {!moduleActions.length && (
                  <p className="text-sm text-slate-500">{text.noActions}</p>
                )}
              </div>

              {activeModule === 'operator_master' ? (
                <OperatorMaster
                  isAdmin={false}
                  scope={selectedScope}
                  lines={availableLines}
                  canCreate={moduleActions.includes('create')}
                  canEdit={moduleActions.includes('edit')}
                  isBn={isBn}
                />
              ) : (
                <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
                  <p className="text-sm leading-6 text-slate-500">
                    {text.comingSoon}
                  </p>
                </div>
              )}
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
