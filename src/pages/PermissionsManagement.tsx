import { useCallback, useEffect, useMemo, useState } from 'react';
import { Fragment } from 'react';
import type { FormEvent, ReactNode } from 'react';
import {
  AlertCircle, CheckCircle2, Clock3, Filter, KeyRound, LockKeyhole,
  RefreshCw, Search, ShieldCheck, ShieldX, UserRound, X, Factory,
  Layers, ListTree, ChevronDown, ClipboardCheck, ArrowRight,
  Eye, Settings2, Info, Check, Building2, RotateCcw, Trash2,
} from 'lucide-react';
import { supabase } from '../lib/supabase';

type Props = { isBn?: boolean; onChanged?: () => void };
type Profile = { id: string; full_name: string; email: string | null; role: string; account_status: string };
type FactoryRow = { id: string; factory_code: string; factory_name: string; is_active: boolean };
type Unit = { id: string; factory_id: string; unit_code: string; unit_name: string; is_active: boolean };
type Line = { id: string; unit_id: string; line_code: string; line_name: string; is_active: boolean };
type Permission = {
  id: string; user_id: string; factory_id: string; unit_id: string | null; line_id: string | null;
  module_key: string; action_key: string; granted_by: string | null; granted_at: string;
  expires_at: string | null; is_active: boolean; reason: string | null;
  revoked_at: string | null; revoked_by: string | null;
};
type Status = 'ACTIVE' | 'REVOKED' | 'EXPIRED';
type ScopeMode = 'factory' | 'unit' | 'line';
type Scope = { factoryId: string; unitId: string | null; lineId: string | null; label: string };
type Option = { id: string; label: string; code?: string };
type Job = { scope: Scope; moduleKey: string; actionKey: string };
type DeleteMode = 'single' | 'bulk' | 'user' | 'unit' | 'line' | 'user_factory_unit';
type DeleteResult = { success?: boolean; deleted_count?: number; mode?: string; message?: string; deleted_ids?: string[] };
type IconType = typeof KeyRound;

const CATALOG = [
  { key: 'dashboard', label: 'Dashboard', actions: ['view'] },
  { key: 'operator_master', label: 'Operator Master', actions: ['view', 'create', 'edit', 'delete'] },
  { key: 'process_master', label: 'Process Master', actions: ['view', 'create', 'edit', 'delete', 'approve'] },
  { key: 'production_entry', label: 'Production Entry', actions: ['view', 'create', 'edit', 'delete'] },
  { key: 'efficiency_analysis', label: 'Efficiency Analysis', actions: ['view'] },
  { key: 'skill_matrix', label: 'Skill Matrix', actions: ['view'] },
  { key: 'manpower_planning', label: 'Manpower Planning', actions: ['view', 'create', 'edit'] },
  { key: 'reports', label: 'Reports', actions: ['view', 'export'] },
] as const;
const LIMIT = 1000, PAGE_SIZE = 10, BATCH_LIMIT = 500;
const input = 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 disabled:bg-slate-100';
const label = 'mb-2 block text-xs font-semibold text-slate-600';
const primary = 'inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50';
const secondary = 'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50';
const danger = 'inline-flex items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50';
const natural = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
const unique = (v: string[]) => Array.from(new Set(v));
const alphaSuffix = (value: string): string | null => {
  const match = value.trim().match(/([A-Z]+)$/i);
  return match ? match[1].toUpperCase() : null;
};
const alphaRank = (value: string): number => [...value].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
const err = (e: unknown) => typeof e === 'object' && e !== null && 'message' in e && typeof e.message === 'string' ? e.message : 'Unexpected error occurred.';
const date = (v: string | null) => { if (!v) return '—'; const d = new Date(v); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString(); };
const status = (p: Permission, now: number): Status => !p.is_active ? 'REVOKED' : p.expires_at && new Date(p.expires_at).getTime() <= now ? 'EXPIRED' : 'ACTIVE';
const badge = (s: Status) => s === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : s === 'EXPIRED' ? 'bg-amber-50 text-amber-700 ring-amber-200' : 'bg-rose-50 text-rose-700 ring-rose-200';
const fname = (f: FactoryRow) => `${f.factory_name} (${f.factory_code})`;
const uname = (u: Unit) => `${u.unit_name} (${u.unit_code})`;
const lname = (l: Line) => `${l.line_name} (${l.line_code})`;
// Compact, truthful summary for a unit-wide permission. A line-specific permission
// must always display its exact line; never infer a wider range from one line ID.
cexport const unitLineRangeLabel = (allLines: Line[], unitId: string): string | null => {
  const unitLines = allLines.filter(line => line.is_active && line.unit_id === unitId)
    .sort((a, b) => natural(a.line_code, b.line_code));
  if (unitLines.length < 2) return null;
  const suffixes = unitLines.map(line => alphaSuffix(line.line_code) ?? alphaSuffix(line.line_name));
  if (suffixes.some(value => !value)) return null;
  const ranks = suffixes.map(value => alphaRank(value!));
  if (ranks.some((rank, index) => index > 0 && rank !== ranks[index - 1] + 1)) return null;
  const first = unitLines[0], last = unitLines[unitLines.length - 1];
  const firstSuffix = suffixes[0]!, lastSuffix = suffixes[suffixes.length - 1]!;
  const namePrefix = first.line_name.replace(/\s*[A-Z]+\s*$/i, '').trim() || 'Line';
  return `${namePrefix} ${firstSuffix}–${lastSuffix} (${first.line_code} to ${last.line_code})`;
};
const actionLabel = (a: string) => a.charAt(0).toUpperCase() + a.slice(1);
const actions = ['view', 'create', 'edit', 'delete', 'approve', 'export'];

function Section({ number, title, description, icon: Icon, children }: { number: string; title: string; description: string; icon: IconType; children: ReactNode }) {
  return <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
    <div className="mb-5 flex items-start gap-3"><div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600"><Icon size={20}/></div><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className="text-[10px] font-bold uppercase tracking-wider text-blue-600">Step {number}</span><h4 className="text-base font-bold text-slate-900">{title}</h4></div><p className="mt-1 text-xs leading-5 text-slate-500">{description}</p></div></div>{children}
  </section>;
}
function Picker({ title, options, value, onChange, disabled = false, children, icon: Icon = Layers, isBn = false }: { title: string; options: Option[]; value: string[]; onChange: (v: string[]) => void; disabled?: boolean; children?: ReactNode; icon?: IconType; isBn?: boolean }) {
  const [query, setQuery] = useState('');
  const visible = options.filter(o => `${o.label} ${o.code ?? ''}`.toLowerCase().includes(query.trim().toLowerCase()));
  const all = visible.length > 0 && visible.every(o => value.includes(o.id));
  const selectedCount = options.filter(o => value.includes(o.id)).length;
  return <fieldset disabled={disabled} className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 disabled:opacity-55">
    <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><Icon size={17} className="text-blue-600"/><span className="text-sm font-bold text-slate-800">{title}</span><span className="rounded-md bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-600">{selectedCount}/{options.length}</span></div><div className="flex gap-3 text-xs font-semibold"><button type="button" className="text-blue-600 hover:underline" onClick={() => onChange(all ? value.filter(v => !visible.some(o => o.id === v)) : unique([...value, ...visible.map(o => o.id)]))}>{all ? (isBn ? 'সব বাদ' : 'Clear visible') : (isBn ? 'সব নির্বাচন' : 'Select all')}</button><button type="button" className="text-slate-500 hover:text-slate-800" onClick={() => onChange([])}>{isBn ? 'বাদ দিন' : 'Clear'}</button></div></div>
    <div className="relative mt-3"><Search size={15} className="absolute left-3 top-3 text-slate-400"/><input aria-label={`Search ${title}`} className={`${input} !py-2 pl-9`} placeholder={isBn ? 'খুঁজুন...' : 'Search...'} value={query} onChange={e => setQuery(e.target.value)}/></div>
    {children && <div className="mt-3">{children}</div>}
    <div className="mt-3 max-h-56 space-y-1 overflow-y-auto pr-1">{visible.map(o => { const checked = value.includes(o.id); return <label key={o.id} className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm transition ${checked ? 'border-blue-200 bg-blue-50/70 text-blue-800' : 'border-transparent text-slate-700 hover:border-slate-200 hover:bg-slate-50'}`}><input type="checkbox" className="h-4 w-4 shrink-0 accent-blue-600" checked={checked} onChange={e => onChange(e.target.checked ? unique([...value, o.id]) : value.filter(v => v !== o.id))}/><span className="min-w-0 flex-1 break-words">{o.label}</span>{checked && <Check size={15} className="shrink-0 text-blue-600"/>}</label>; })}{!visible.length && <p className="rounded-lg bg-slate-50 p-4 text-center text-xs text-slate-400">{options.length ? 'No matching records.' : 'No available records.'}</p>}</div>
  </fieldset>;
}
function Stat({ title, value, description, icon: Icon, color }: { title: string; value: number; description: string; icon: IconType; color: string }) {
  return <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-start justify-between gap-2"><div><p className="text-xs font-semibold text-slate-500">{title}</p><p className="mt-3 text-3xl font-bold tracking-tight text-slate-900">{value}</p><p className="mt-2 text-xs text-slate-400">{description}</p></div><div className={`rounded-xl p-3 ${color}`}><Icon size={21}/></div></div></div>;
}

export default function PermissionsManagement({ isBn = false, onChanged }: Props) {
  const t = (en: string, bn: string) => isBn ? bn : en;
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [factories, setFactories] = useState<FactoryRow[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [userId, setUserId] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [userOpen, setUserOpen] = useState(false);
  const [factoryIds, setFactoryIds] = useState<string[]>([]);
  const [unitIds, setUnitIds] = useState<string[]>([]);
  const [lineIds, setLineIds] = useState<string[]>([]);
  const [moduleIds, setModuleIds] = useState<string[]>([]);
  const [selectedPairs, setSelectedPairs] = useState<string[]>([]);
  const [mode, setMode] = useState<ScopeMode>('line');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [expiry, setExpiry] = useState('');
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<{ ok: number; failed: string[]; remaining: number } | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | Status>('ALL');
  const [userFilter, setUserFilter] = useState('');
  const [factoryFilter, setFactoryFilter] = useState('');
  const [page, setPage] = useState(1);
  const [selectedPermissionIds, setSelectedPermissionIds] = useState<string[]>([]);
  const [expandedGroupKeys, setExpandedGroupKeys] = useState<string[]>([]);
  const [now, setNow] = useState(Date.now());
  const [selected, setSelected] = useState<Permission | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [revoking, setRevoking] = useState(false);

  // Permanent-delete dialog state. All calls are routed through the secured 017F RPC wrappers.
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteMode, setDeleteMode] = useState<DeleteMode>('single');
  const [deletePermission, setDeletePermission] = useState<Permission | null>(null);
  const [deletePermissionIds, setDeletePermissionIds] = useState<string[]>([]);
  const [deleteUserId, setDeleteUserId] = useState('');
  const [deleteFactoryId, setDeleteFactoryId] = useState('');
  const [deleteUnitId, setDeleteUnitId] = useState('');
  const [deleteLineId, setDeleteLineId] = useState('');
  const [deleteReason, setDeleteReason] = useState('');
  const [deletePhrase, setDeletePhrase] = useState('');
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true); else setLoading(true);
    setLoadError(null);
    try {
      const admin = await supabase.rpc('is_active_admin');
      if (admin.error) throw admin.error;
      if (admin.data !== true) throw new Error('Active ADMIN access is required.');
      const [p, f, u, l, r] = await Promise.all([
        supabase.from('profiles').select('id, full_name, email, role, account_status').order('full_name').limit(LIMIT),
        supabase.from('factories').select('id, factory_code, factory_name, is_active').order('factory_name').limit(LIMIT),
        supabase.from('sewing_units').select('id, factory_id, unit_code, unit_name, is_active').order('unit_name').limit(LIMIT),
        supabase.from('production_lines').select('id, unit_id, line_code, line_name, is_active').order('line_name').limit(LIMIT),
        supabase.from('user_permissions').select('id, user_id, factory_id, unit_id, line_id, module_key, action_key, granted_by, granted_at, expires_at, is_active, reason, revoked_at, revoked_by', { count: 'exact' }).order('granted_at', { ascending: false }).limit(LIMIT),
      ]);
      for (const x of [p, f, u, l, r]) if (x.error) throw x.error;
      setProfiles((p.data ?? []) as Profile[]); setFactories((f.data ?? []) as FactoryRow[]); setUnits((u.data ?? []) as Unit[]); setLines((l.data ?? []) as Line[]); setPermissions((r.data ?? []) as Permission[]); setCount(r.count ?? 0); setNow(Date.now());
      if (manual) setNotice({ type: 'success', message: isBn ? 'Permission data রিফ্রেশ হয়েছে।' : 'Permission data refreshed.' });
    } catch (e) { setLoadError(err(e)); } finally { setLoading(false); setRefreshing(false); }
  }, [isBn]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 60000); return () => window.clearInterval(timer); }, []);

  const pm = useMemo(() => new Map(profiles.map(x => [x.id, x])), [profiles]);
  const fm = useMemo(() => new Map(factories.map(x => [x.id, x])), [factories]);
  const um = useMemo(() => new Map(units.map(x => [x.id, x])), [units]);
  const lm = useMemo(() => new Map(lines.map(x => [x.id, x])), [lines]);
  const eligible = profiles.filter(p => p.account_status === 'ACTIVE' && p.role !== 'ADMIN' && p.role !== 'PENDING');
  const selectedUser = eligible.find(p => p.id === userId);
  const visibleUsers = eligible.filter(p => `${p.full_name} ${p.email ?? ''} ${p.role}`.toLowerCase().includes(userSearch.toLowerCase()));
  const factoryOptions = factories.filter(f => f.is_active).sort((a, b) => natural(fname(a), fname(b))).map(f => ({ id: f.id, label: fname(f), code: f.factory_code }));
  const availableUnits = units.filter(u => u.is_active && factoryIds.includes(u.factory_id) && fm.get(u.factory_id)?.is_active).sort((a, b) => natural(uname(a), uname(b)));
  const availableLines = lines.filter(l => l.is_active && unitIds.includes(l.unit_id) && availableUnits.some(u => u.id === l.unit_id)).sort((a, b) => natural(a.line_code, b.line_code));
  const unitOptions = availableUnits.map(u => ({ id: u.id, label: `${fname(fm.get(u.factory_id)!)} / ${uname(u)}`, code: u.unit_code }));
  const lineOptions = availableLines.map(l => { const u = um.get(l.unit_id)!; return { id: l.id, label: `${fname(fm.get(u.factory_id)!)} / ${uname(u)} / ${lname(l)}`, code: l.line_code }; });
  const pairKey = (moduleKey: string, actionKey: string) => `${moduleKey}::${actionKey}`;
  const pairs = CATALOG.filter(m => moduleIds.includes(m.key)).flatMap(m => m.actions.filter(a => selectedPairs.includes(pairKey(m.key, a))).map(a => ({ moduleKey: m.key, actionKey: a })));
  const scopes = useMemo<Scope[]>(() => {
    if (mode === 'factory') return factories.filter(f => f.is_active && factoryIds.includes(f.id)).map(f => ({ factoryId: f.id, unitId: null, lineId: null, label: fname(f) }));
    if (mode === 'unit') return availableUnits.map(u => ({ factoryId: u.factory_id, unitId: u.id, lineId: null, label: `${fname(fm.get(u.factory_id)!)} / ${uname(u)}` }));
    return availableLines.filter(l => lineIds.includes(l.id)).map(l => { const u = um.get(l.unit_id)!; return { factoryId: u.factory_id, unitId: u.id, lineId: l.id, label: `${fname(fm.get(u.factory_id)!)} / ${uname(u)} / ${lname(l)}` }; });
  }, [mode, factories, factoryIds, availableUnits, availableLines, lineIds, fm, um]);
  const jobs: Job[] = scopes.flatMap(scope => pairs.map(p => ({ scope, ...p })));
  const stats = permissions.reduce((a, p) => { a.total++; a[status(p, now)]++; return a; }, { total: 0, ACTIVE: 0, REVOKED: 0, EXPIRED: 0 });
  const filtered = permissions.filter(p => {
    if (statusFilter !== 'ALL' && status(p, now) !== statusFilter) return false;
    if (userFilter && p.user_id !== userFilter) return false;
    if (factoryFilter && p.factory_id !== factoryFilter) return false;
    const q = search.trim().toLowerCase(); if (!q) return true;
    const user = pm.get(p.user_id), f = fm.get(p.factory_id), u = p.unit_id ? um.get(p.unit_id) : undefined, l = p.line_id ? lm.get(p.line_id) : undefined;
    return [p.id, p.module_key, p.action_key, p.reason, user?.full_name, user?.email, f?.factory_name, f?.factory_code, u?.unit_name, u?.unit_code, l?.line_name, l?.line_code].filter(Boolean).join(' ').toLowerCase().includes(q);
  });
  // Group permissions into one directory row per user + factory + unit.
  // Line scope is intentionally hidden in this directory; each underlying permission
  // remains an individual record for selection, revoke and permanent delete.
  const grouped = useMemo(() => {
    const map = new Map<string, Permission[]>();
    for (const permission of filtered) {
      const key = [permission.user_id, permission.factory_id, permission.unit_id ?? 'FACTORY'].join('::');
      const items = map.get(key) ?? [];
      items.push(permission);
      map.set(key, items);
    }
    return Array.from(map.entries()).map(([key, items]) => ({
      key,
      items: items.sort((a, b) => natural(a.module_key, b.module_key) || natural(a.action_key, b.action_key)),
    }));
  }, [filtered]);
  useEffect(() => setPage(1), [search, statusFilter, userFilter, factoryFilter]);
  const pages = Math.max(1, Math.ceil(grouped.length / PAGE_SIZE));
  const safePage = Math.min(page, pages);
  const visible = grouped.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const visiblePermissionIds = visible.flatMap(group => group.items.map(item => item.id));
  const profileName = (id: string) => { const p = pm.get(id); return p?.full_name || p?.email || id; };
  const reset = () => { setUserId(''); setUserSearch(''); setUserOpen(false); setFactoryIds([]); setUnitIds([]); setLineIds([]); setModuleIds([]); setSelectedPairs([]); setMode('line'); setFrom(''); setTo(''); setExpiry(''); setReason(''); setConfirmed(false); };
  const toggleModule = (id: string) => { const next = moduleIds.includes(id) ? moduleIds.filter(x => x !== id) : [...moduleIds, id]; setModuleIds(next); if (!next.includes(id)) setSelectedPairs(old => old.filter(k => !k.startsWith(`${id}::`))); setConfirmed(false); };
  const togglePair = (moduleKey: string, actionKey: string) => { const key = pairKey(moduleKey, actionKey); setSelectedPairs(old => old.includes(key) ? old.filter(x => x !== key) : [...old, key]); setConfirmed(false); };
  const toggleActionForSelectedModules = (actionKey: string) => { const keys = CATALOG.filter(m => moduleIds.includes(m.key) && (m.actions as readonly string[]).includes(actionKey)).map(m => pairKey(m.key, actionKey)); const allSelected = keys.length > 0 && keys.every(k => selectedPairs.includes(k)); setSelectedPairs(old => allSelected ? old.filter(k => !keys.includes(k)) : unique([...old, ...keys])); setConfirmed(false); };
  const range = () => {
    setConfirmed(false);
    const a = alphaSuffix(from), b = alphaSuffix(to);
    if (!a || !b) { setNotice({ type: 'error', message: 'Enter alphabetic line names such as A and F, or Line A and Line F.' }); return; }
    const start = alphaRank(a), end = alphaRank(b);
    if (start > end) { setNotice({ type: 'error', message: 'Invalid line range. The starting line must come before the ending line.' }); return; }
    const matched = availableLines.filter(line => { const letter = alphaSuffix(line.line_code) ?? alphaSuffix(line.line_name); if (!letter) return false; const rank = alphaRank(letter); return rank >= start && rank <= end; });
    if (!matched.length) { setNotice({ type: 'error', message: 'No active alphabetic line codes match this range.' }); return; }
    setLineIds(matched.map(line => line.id)); setNotice(null);
  };
  const grant = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); if (submitting) return; setNotice(null); setResult(null);
    if (loadError || !eligible.some(p => p.id === userId) || !jobs.length) { setNotice({ type: 'error', message: 'Select an active non-ADMIN user, scope, module and compatible action.' }); return; }
    if (jobs.length > BATCH_LIMIT) { setNotice({ type: 'error', message: `Maximum ${BATCH_LIMIT} records per submission.` }); return; }
    if (reason.trim().length < 5 || !confirmed) { setNotice({ type: 'error', message: 'Enter at least 5 characters for the reason and confirm the review.' }); return; }
    let expiresAt: string | null = null;
    if (expiry) { const d = new Date(expiry); if (Number.isNaN(d.getTime()) || d.getTime() <= Date.now()) { setNotice({ type: 'error', message: 'Expiry must be in the future.' }); return; } expiresAt = d.toISOString(); }
    setSubmitting(true); setProgress(0); let ok = 0; const failed: string[] = []; let attempted = 0;
    try {
      for (const j of jobs) {
        attempted++;
        try {
          const { data, error } = await supabase.rpc('grant_user_permission', { p_user_id: userId, p_factory_id: j.scope.factoryId, p_unit_id: j.scope.unitId, p_line_id: j.scope.lineId, p_module_key: j.moduleKey, p_action_key: j.actionKey, p_expires_at: expiresAt, p_reason: reason.trim() });
          if (error) throw error;
          if (data === false || (data && typeof data === 'object' && 'success' in data && data.success === false)) throw new Error('Server rejected this permission grant.');
          ok++;
        } catch (e) { const message = err(e); failed.push(`${j.scope.label} / ${j.moduleKey} / ${j.actionKey}: ${message}`); if (/jwt|session|unauthorized|not authorized|network|fetch|timeout|permission denied/i.test(message)) break; }
        setProgress(attempted);
      }
      const remaining = jobs.length - attempted;
      setResult({ ok, failed, remaining });
      await load(true);
      if (ok) onChanged?.();
      setNotice({ type: failed.length || remaining ? 'error' : 'success', message: failed.length || remaining ? `Confirmed: ${ok}; failed or unconfirmed: ${failed.length}; not attempted: ${remaining}. Verify the directory before retrying.` : `${ok} permission request(s) confirmed.` });
      if (!failed.length && !remaining) { reset(); setResult({ ok, failed: [], remaining: 0 }); } else setConfirmed(false);
    } finally { setSubmitting(false); }
  };
  const revoke = async () => {
    if (!selected || revoking || revokeReason.trim().length < 5) return;
    setRevoking(true); setNotice(null);
    try {
      const { data, error } = await supabase.rpc('revoke_user_permission', { p_permission_id: selected.id, p_reason: revokeReason.trim() });
      if (error) throw error;
      if (data !== true) throw new Error('Server did not confirm revocation.');
      setSelected(null); setRevokeReason(''); await load(true); onChanged?.();
      setNotice({ type: 'success', message: 'Permission revoked successfully.' });
    } catch (e) { setNotice({ type: 'error', message: err(e) }); } finally { setRevoking(false); }
  };

  const openDelete = (kind: DeleteMode, permission: Permission | null = null) => {
    setDeleteMode(kind); setDeletePermission(permission);
    setDeletePermissionIds(kind === 'bulk' ? [...selectedPermissionIds] : []);
    setDeleteUserId(kind === 'single' ? permission?.user_id ?? '' : '');
    setDeleteFactoryId(permission?.factory_id ?? '');
    setDeleteUnitId(permission?.unit_id ?? '');
    setDeleteLineId(permission?.line_id ?? '');
    setDeleteReason(''); setDeletePhrase(''); setDeleteOpen(true); setNotice(null);
  };
  const closeDelete = () => {
    if (deleting) return;
    setDeleteOpen(false); setDeletePermission(null); setDeleteReason(''); setDeletePhrase('');
  };
  const deleteDescription = {
    single: 'Only this exact permission record will be permanently deleted.',
    bulk: `Only the ${deletePermissionIds.length} permission record(s) you selected in the directory will be permanently deleted. No other permission records will be affected.`,
    user: 'ALL permission records for this user across every factory, unit and line will be permanently deleted.',
    unit: 'ALL permission records for ALL users in this unit will be permanently deleted.',
    line: 'ALL permission records for ALL users assigned to this line will be permanently deleted.',
    user_factory_unit: 'Only this user’s permission records for the selected factory and unit will be permanently deleted.',
  }[deleteMode];
  const expectedPhrase = deleteMode === 'single' ? 'DELETE' : deleteMode === 'bulk' ? 'DELETE SELECTED PERMISSIONS' : 'DELETE PERMISSIONS';
  const executePermanentDelete = async () => {
    if (deleting || deleteReason.trim().length < 5 || deletePhrase !== expectedPhrase) return;
    if (deleteMode === 'single' && !deletePermission) return;
    if (deleteMode === 'bulk' && (!deletePermissionIds.length || deletePermissionIds.length > 500)) return;
    if (deleteMode === 'user' && !deleteUserId) return;
    if (deleteMode === 'unit' && !deleteUnitId) return;
    if (deleteMode === 'line' && !deleteLineId) return;
    if (deleteMode === 'user_factory_unit' && (!deleteUserId || !deleteFactoryId || !deleteUnitId)) return;
    setDeleting(true); setNotice(null);
    try {
      let rpcName = '';
      let args: Record<string, string | null> = {};
      if (deleteMode === 'single') {
        rpcName = 'permanently_delete_permission';
        args = { p_permission_id: deletePermission!.id, p_reason: deleteReason.trim() };
      } else if (deleteMode === 'bulk') {
        // Each selected row uses the secured single-record RPC and receives its own audit entry.
        let deleted = 0;
        const failures: string[] = [];
        for (const permissionId of deletePermissionIds) {
          const { data: itemData, error: itemError } = await supabase.rpc('permanently_delete_permission', { p_permission_id: permissionId, p_reason: deleteReason.trim() });
          if (itemError) { failures.push(`${permissionId}: ${err(itemError)}`); break; }
          const item = itemData as unknown as DeleteResult | null;
          if (!item || item.success !== true) { failures.push(`${permissionId}: ${item?.message || 'Deletion was not confirmed.'}`); break; }
          deleted += Number(item.deleted_count ?? 0);
        }
        setDeleteOpen(false); setDeletePermission(null); setDeletePermissionIds([]); setSelectedPermissionIds([]); setDeleteReason(''); setDeletePhrase('');
        await load(true); onChanged?.();
        setNotice({ type: failures.length ? 'error' : 'success', message: failures.length ? `${deleted} selected permission record(s) deleted before the first failure. Remaining selected records were not attempted. ${failures[0]}` : `${deleted} selected permission record(s) permanently deleted. Each record was written to the database audit log.` });
        return;
      } else if (deleteMode === 'user') {
        rpcName = 'permanently_delete_user_permissions';
        args = { p_user_id: deleteUserId, p_reason: deleteReason.trim() };
      } else if (deleteMode === 'unit') {
        rpcName = 'permanently_delete_unit_permissions';
        args = { p_unit_id: deleteUnitId, p_reason: deleteReason.trim() };
      } else if (deleteMode === 'line') {
        rpcName = 'permanently_delete_line_permissions';
        args = { p_line_id: deleteLineId, p_reason: deleteReason.trim() };
      } else {
        rpcName = 'permanently_delete_user_factory_unit_permissions';
        args = { p_user_id: deleteUserId, p_factory_id: deleteFactoryId, p_unit_id: deleteUnitId, p_reason: deleteReason.trim() };
      }
      const { data, error } = await supabase.rpc(rpcName, args);
      if (error) throw error;
      const payload = data as unknown as DeleteResult | null;
      if (!payload || payload.success !== true) throw new Error(payload?.message || 'Database did not confirm permanent deletion.');
      const deleted = Number(payload.deleted_count ?? 0);
      setDeleteOpen(false); setDeletePermission(null); setDeleteReason(''); setDeletePhrase('');
      await load(true); onChanged?.();
      setNotice({ type: 'success', message: `${deleted} permission record(s) permanently deleted. Audit log should contain the deletion details.` });
    } catch (e) {
      setNotice({ type: 'error', message: err(e) });
    } finally { setDeleting(false); }
  };

  const deleteUnitsForFactory = units.filter(u => u.factory_id === deleteFactoryId);
  const deleteUserOptions = profiles.filter(p => p.role !== 'ADMIN' && p.role !== 'PENDING').sort((a, b) => natural(profileName(a.id), profileName(b.id)));
  const deleteCanSubmit =
    deleteReason.trim().length >= 5 && deletePhrase === expectedPhrase &&
    (deleteMode === 'single' ? !!deletePermission :
      deleteMode === 'bulk' ? deletePermissionIds.length > 0 && deletePermissionIds.length <= 500 :
      deleteMode === 'user' ? !!deleteUserId :
      deleteMode === 'unit' ? !!deleteUnitId :
      deleteMode === 'line' ? !!deleteLineId :
      !!deleteUserId && !!deleteFactoryId && !!deleteUnitId);

  if (loading) return <div className="flex min-h-[360px] items-center justify-center gap-3 rounded-2xl border bg-white text-slate-500"><RefreshCw className="animate-spin text-blue-600"/> {t('Loading permission data...', 'Permission data লোড হচ্ছে...')}</div>;

  return <div className="space-y-6">
    <header className="flex flex-wrap items-center justify-between gap-4"><div className="flex items-center gap-4"><div className="rounded-2xl bg-blue-600 p-3 text-white"><KeyRound size={25}/></div><div><p className="text-xs font-bold uppercase tracking-widest text-blue-600">Access Control Center</p><h2 className="mt-1 text-2xl font-bold text-slate-900">{t('Permissions Management', 'পারমিশন ব্যবস্থাপনা')}</h2><p className="mt-1 text-sm text-slate-500">{t('Manage granular factory, unit, line, module and action access.', 'ফ্যাক্টরি, ইউনিট, লাইন, মডিউল ও অ্যাকশন অ্যাক্সেস পরিচালনা করুন।')}</p></div></div><button className={secondary} disabled={refreshing || submitting || deleting} onClick={() => void load(true)}><RefreshCw size={17} className={refreshing ? 'animate-spin' : ''}/>{t('Refresh', 'রিফ্রেশ')}</button></header>
    {loadError && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"><strong>Unable to load permission data</strong><p className="mt-2">{loadError}</p><p className="mt-2">Resolve the access or database error before managing permissions.</p><button className={`${secondary} mt-3`} onClick={() => void load(true)}>Retry</button></div>}
    {notice && <div role="status" className={`flex items-start gap-3 rounded-xl border p-4 text-sm ${notice.type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-800'}`}>{notice.type === 'success' ? <CheckCircle2 size={20}/> : <AlertCircle size={20}/>}<p className="flex-1">{notice.message}</p><button aria-label="Dismiss" onClick={() => setNotice(null)}><X size={18}/></button></div>}
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Stat title={t('Total Permissions','মোট পারমিশন')} value={stats.total} description={t('Loaded records','লোড হওয়া রেকর্ড')} icon={KeyRound} color="bg-blue-50 text-blue-600"/><Stat title={t('Active Permissions','সক্রিয় পারমিশন')} value={stats.ACTIVE} description={t('Not revoked or expired','বর্তমানে কার্যকর')} icon={ShieldCheck} color="bg-emerald-50 text-emerald-600"/><Stat title={t('Revoked Permissions','বাতিল পারমিশন')} value={stats.REVOKED} description={t('Inactive records','নিষ্ক্রিয় রেকর্ড')} icon={ShieldX} color="bg-rose-50 text-rose-600"/><Stat title={t('Expired Permissions','মেয়াদোত্তীর্ণ')} value={stats.EXPIRED} description={t('Expiry time passed','মেয়াদ শেষ হয়েছে')} icon={Clock3} color="bg-amber-50 text-amber-600"/></div>
    {count > permissions.length && <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">Showing {permissions.length} of {count} permission records. Directory filters and statistics apply only to loaded records.</p>}

    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 bg-gradient-to-r from-blue-50/70 to-white p-5 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-4"><div className="flex items-center gap-3"><div className="rounded-xl bg-blue-600 p-3 text-white"><LockKeyhole size={22}/></div><div><h3 className="text-lg font-bold text-slate-900">{t('Bulk Grant Permissions','একাধিক পারমিশন প্রদান')}</h3><p className="mt-1 text-xs text-slate-500">{t('Configure and review multiple access permissions in one submission.','একবারে একাধিক অ্যাক্সেস পারমিশন নির্ধারণ ও যাচাই করুন।')}</p></div></div><span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-blue-700 ring-1 ring-blue-100"><ShieldCheck size={14}/> Secure access</span></div></div>
      <form onSubmit={grant} className="space-y-5 bg-slate-50/50 p-4 sm:p-6">
        <Section number="01" title={t('Select User','ব্যবহারকারী নির্বাচন')} description={t('Choose an active non-admin account.','একটি সক্রিয় নন-অ্যাডমিন অ্যাকাউন্ট নির্বাচন করুন।')} icon={UserRound}>
          <div className="relative"><label className={label} htmlFor="perm-user">{t('User account *','ব্যবহারকারীর অ্যাকাউন্ট *')}</label><button id="perm-user" type="button" aria-expanded={userOpen} className={`${input} flex items-center justify-between gap-3 text-left`} disabled={submitting || !!loadError} onClick={() => setUserOpen(!userOpen)}><span className="flex min-w-0 items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600"><UserRound size={18}/></span><span className="min-w-0"><span className="block truncate font-semibold">{selectedUser?.full_name || selectedUser?.email || t('Search and select a user','ব্যবহারকারী নির্বাচন করুন')}</span><span className="block truncate text-xs text-slate-400">{selectedUser ? `${selectedUser.role} · ${selectedUser.email ?? ''}` : t('Active accounts only','শুধু সক্রিয় অ্যাকাউন্ট')}</span></span></span><ChevronDown size={18} className="shrink-0 text-slate-400"/></button>{userOpen && <div className="absolute z-30 mt-2 w-full rounded-xl border border-slate-200 bg-white p-3 shadow-xl"><div className="relative"><Search size={17} className="absolute left-3 top-3 text-slate-400"/><input autoFocus className={`${input} pl-9`} placeholder="Search name, email or role..." value={userSearch} onChange={e => setUserSearch(e.target.value)}/></div><div className="mt-2 max-h-56 overflow-y-auto">{visibleUsers.map(p => <button key={p.id} type="button" className="flex w-full items-center justify-between gap-2 rounded-lg p-3 text-left hover:bg-blue-50" onClick={() => { setUserId(p.id); setUserOpen(false); setUserSearch(''); setConfirmed(false); }}><span className="min-w-0"><span className="block truncate text-sm font-semibold text-slate-800">{p.full_name || p.email}</span><span className="block truncate text-xs text-slate-500">{p.role} · {p.email}</span></span>{userId === p.id && <Check size={17} className="text-blue-600"/>}</button>)}{!visibleUsers.length && <p className="p-3 text-center text-xs text-slate-400">No matching active users.</p>}</div><button type="button" className="mt-2 text-xs text-slate-500" onClick={() => setUserOpen(false)}>Close</button></div>}</div>
        </Section>
        <Section number="02" title={t('Organizational Scope','প্রাতিষ্ঠানিক অ্যাক্সেস সীমা')} description={t('Choose the level of factory, unit or line access.','ফ্যাক্টরি, ইউনিট অথবা লাইন অ্যাক্সেস নির্বাচন করুন।')} icon={Building2}>
          <div className="grid gap-3 sm:grid-cols-3">{([{ v:'factory', title:'Factory-wide', desc:'All units and lines', icon:Factory }, { v:'unit', title:'Unit-wide', desc:'Selected sewing units', icon:Layers }, { v:'line', title:'Specific lines', desc:'Selected lines only', icon:ListTree }] as const).map(({v,title,desc,icon:Icon}) => <label key={v} className={`relative flex cursor-pointer flex-col gap-2 rounded-xl border p-4 transition ${mode === v ? 'border-blue-500 bg-blue-50/70 ring-1 ring-blue-500' : 'border-slate-200 bg-white hover:border-blue-300'}`}><input className="absolute right-3 top-3 h-4 w-4 accent-blue-600" type="radio" name="scope" checked={mode === v} disabled={submitting} onChange={() => { setMode(v); setUnitIds([]); setLineIds([]); setConfirmed(false); }}/><Icon size={23} className={mode === v ? 'text-blue-600' : 'text-slate-400'}/><span className="text-sm font-bold text-slate-800">{title}</span><span className="text-xs text-slate-500">{desc}</span></label>)}</div>
          <div className="mt-4 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-800"><Info size={16} className="shrink-0"/><span>Factory-wide or unit-wide access may include future child records, subject to server-side scope rules.</span></div>
          <div className="mt-4 grid gap-4 lg:grid-cols-2"><Picker title="Factories" icon={Factory} isBn={isBn} options={factoryOptions} value={factoryIds} disabled={submitting || !!loadError} onChange={v => { setFactoryIds(v); setUnitIds([]); setLineIds([]); setConfirmed(false); }}/>{mode !== 'factory' && <Picker title="Sewing Units" icon={Layers} isBn={isBn} options={unitOptions} value={unitIds} disabled={submitting || !!loadError || !factoryIds.length} onChange={v => { setUnitIds(v); setLineIds([]); setConfirmed(false); }}/>}</div>
          {mode === 'line' && <div className="mt-4"><Picker title="Production Lines" icon={ListTree} isBn={isBn} options={lineOptions} value={lineIds} disabled={submitting || !!loadError || !unitIds.length} onChange={v => { setLineIds(v); setConfirmed(false); }}><div className="rounded-lg bg-slate-50 p-3"><p className="mb-2 text-xs font-semibold text-slate-600">Select alphabetic line range (e.g. Line A to Line F)</p><div className="flex flex-wrap gap-2"><input aria-label="From line" className={`${input} !w-28 !py-2`} placeholder="Line A" value={from} onChange={e => setFrom(e.target.value)}/><input aria-label="To line" className={`${input} !w-28 !py-2`} placeholder="Line F" value={to} onChange={e => setTo(e.target.value)}/><button type="button" className={secondary} onClick={range}>Apply Range</button></div><p className="mt-2 text-xs text-slate-400">Matches alphabetic line names and codes across selected active units.</p></div></Picker></div>}
        </Section>
        <Section number="03" title={t('Module & Action Permissions','মডিউল ও অ্যাকশন পারমিশন')} description={t('Choose a preset or configure supported actions in the matrix.','প্রিসেট অথবা ম্যাট্রিক্স থেকে অ্যাকশন নির্বাচন করুন।')} icon={Settings2}>
          <div className="grid gap-3 sm:grid-cols-2"><button type="button" disabled={submitting} className={secondary + ' !justify-start !p-4'} onClick={() => { setModuleIds(CATALOG.map(m => m.key)); setSelectedPairs(CATALOG.filter(m => (m.actions as readonly string[]).includes('view')).map(m => pairKey(m.key, 'view'))); setConfirmed(false); }}><Eye size={22} className="text-blue-600"/><span className="text-left"><span className="block font-bold">Viewer — View Only</span><span className="mt-1 block text-xs font-normal text-slate-400">All modules · Read-only access</span></span></button><button type="button" disabled={submitting || !moduleIds.length} className={secondary + ' !justify-start !p-4'} onClick={() => { setSelectedPairs(unique([...selectedPairs.filter(k => moduleIds.some(id => k.startsWith(`${id}::`))), ...CATALOG.filter(m => moduleIds.includes(m.key)).flatMap(m => [...m.actions].map(a => pairKey(m.key, a)))])); setConfirmed(false); }}><ShieldCheck size={22} className="text-blue-600"/><span className="text-left"><span className="block font-bold">Full Function — Selected Modules</span><span className="mt-1 block text-xs font-normal text-slate-400">All supported actions in selected modules</span></span></button></div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2"><div><h5 className="text-sm font-bold text-slate-800">Permission Matrix</h5><p className="mt-1 text-xs text-slate-500">{moduleIds.length} of {CATALOG.length} modules selected · {pairs.length} compatible pairs</p></div><div className="flex gap-3 text-xs font-semibold"><button type="button" className="text-blue-600" disabled={submitting} onClick={() => { setModuleIds(CATALOG.map(m => m.key)); setConfirmed(false); }}>Select modules</button><button type="button" className="text-slate-500" disabled={submitting} onClick={() => { setModuleIds([]); setSelectedPairs([]); setConfirmed(false); }}>Clear</button></div></div>
          <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200"><table className="w-full min-w-[620px] text-sm"><thead className="bg-slate-50"><tr><th className="px-4 py-3 text-left text-xs font-semibold text-slate-500">MODULE</th>{actions.map(a => { const available = CATALOG.some(m => moduleIds.includes(m.key) && (m.actions as readonly string[]).includes(a)); return <th key={a} className="px-2 py-3 text-center"><label className={`flex cursor-pointer flex-col items-center gap-1 text-[11px] font-semibold ${available ? 'text-slate-600' : 'text-slate-300'}`}><span>{actionLabel(a)}</span><input aria-label={`Toggle ${a} for selected modules`} type="checkbox" className="h-4 w-4 accent-blue-600" disabled={submitting || !available} checked={CATALOG.filter(m => moduleIds.includes(m.key) && (m.actions as readonly string[]).includes(a)).every(m => selectedPairs.includes(pairKey(m.key, a)))} onChange={() => toggleActionForSelectedModules(a)}/></label></th>; })}</tr></thead><tbody className="divide-y divide-slate-100">{CATALOG.map(m => { const active = moduleIds.includes(m.key); return <tr key={m.key} className={active ? 'bg-blue-50/30' : 'hover:bg-slate-50'}><td className="px-4 py-3"><label className="flex cursor-pointer items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-blue-600" disabled={submitting} checked={active} onChange={() => toggleModule(m.key)}/><span className="font-semibold text-slate-700">{m.label}</span></label></td>{actions.map(a => { const supported = (m.actions as readonly string[]).includes(a); return <td key={a} className="px-2 py-3 text-center">{supported ? <button type="button" disabled={submitting} aria-label={`${m.label} ${a}`} title={`${m.label} ${actionLabel(a)}`} className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${active && selectedPairs.includes(pairKey(m.key, a)) ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-400'}`} onClick={() => { if (!active) setModuleIds(old => [...old, m.key]); togglePair(m.key, a); }}>{active && selectedPairs.includes(pairKey(m.key, a)) ? <Check size={17}/> : <span className="text-xs">+</span>}</button> : <span className="text-slate-300">—</span>}</td>; })}</tr>; })}</tbody></table></div>
          <p className="mt-3 flex items-start gap-2 text-xs leading-5 text-slate-500"><Info size={15} className="shrink-0"/>Each module-action cell is independent. Column headers can bulk-toggle that action for the selected modules. Full Function does not grant ADMIN access.</p>
          <div className="mt-5 grid gap-4 md:grid-cols-3"><div><label className={label} htmlFor="perm-expiry">Expiry Date & Time</label><input id="perm-expiry" type="datetime-local" className={input} value={expiry} disabled={submitting} onChange={e => { setExpiry(e.target.value); setConfirmed(false); }}/><p className="mt-1 text-xs text-slate-400">Optional; uses local timezone.</p></div><div className="md:col-span-2"><label className={label} htmlFor="perm-reason">Reason *</label><textarea id="perm-reason" rows={3} maxLength={500} className={input} value={reason} disabled={submitting} onChange={e => { setReason(e.target.value); setConfirmed(false); }} placeholder="Approved production data entry responsibility" required/></div></div>
        </Section>
        <Section number="04" title={t('Review & Confirm','যাচাই ও নিশ্চিতকরণ')} description={t('Verify the exact scope and compatible action count before granting.','পারমিশন দেওয়ার আগে অ্যাক্সেস ও অ্যাকশন যাচাই করুন।')} icon={ClipboardCheck}>
          <div className="grid gap-3 sm:grid-cols-3">{[{title:'Selected scopes',value:scopes.length},{title:'Compatible pairs',value:pairs.length},{title:'Permission requests',value:jobs.length}].map((s,i) => <div key={s.title} className={`rounded-xl border p-4 ${i===2 ? 'border-blue-200 bg-blue-50' : 'border-slate-200 bg-white'}`}><p className="text-xs font-semibold text-slate-500">{s.title}</p><p className={`mt-2 text-2xl font-bold ${i===2 ? 'text-blue-700' : 'text-slate-900'}`}>{s.value}</p></div>)}</div>
          <div className="mt-4 rounded-xl border border-slate-200 p-4"><div className="flex items-center justify-between gap-2"><span className="text-sm font-bold text-slate-800">Selected scope</span><span className="rounded-full bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700">{mode === 'factory' ? 'Factory-wide' : mode === 'unit' ? 'Unit-wide' : 'Specific lines'}</span></div><div className="mt-2 max-h-36 overflow-y-auto">{scopes.map(s => <p key={`${s.factoryId}-${s.unitId}-${s.lineId}`} className="border-b border-slate-100 py-2 text-xs text-slate-600 last:border-0">{s.label}</p>)}{!scopes.length && <p className="py-3 text-xs text-slate-400">No scope selected.</p>}</div><div className="mt-3 flex max-h-32 flex-wrap gap-2 overflow-y-auto">{pairs.map(p => <span key={`${p.moduleKey}-${p.actionKey}`} className="rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">{CATALOG.find(m => m.key === p.moduleKey)?.label} / {actionLabel(p.actionKey)}</span>)}{!pairs.length && <span className="text-xs text-slate-400">No compatible actions selected.</span>}</div></div>
          <p className="mt-3 text-xs text-slate-500">Maximum {BATCH_LIMIT} requests. Each request uses the existing secured RPC separately.</p>{jobs.length > BATCH_LIMIT && <p className="mt-2 text-sm text-rose-700">Reduce selection before submitting.</p>}
          <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-blue-200 bg-blue-50/50 p-4 text-sm text-blue-900"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-blue-600" checked={confirmed} disabled={submitting} onChange={e => setConfirmed(e.target.checked)}/><span>I reviewed the selected scopes and actions and confirm this grant request.</span></label>
          {submitting && <div role="status" className="mt-4"><div className="flex justify-between text-xs text-slate-600"><span>Processing permissions...</span><span>{progress} / {jobs.length}</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-600 transition-all" style={{width:`${jobs.length ? progress/jobs.length*100 : 0}%`}}/></div></div>}
        </Section>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5"><p className="flex items-center gap-2 text-xs text-slate-500"><ShieldCheck size={16} className="text-blue-600"/> Server-side permission validation</p><div className="flex gap-3"><button type="button" className={secondary} disabled={submitting} onClick={() => { reset(); setResult(null); setNotice(null); }}><RotateCcw size={16}/> Reset</button><button type="submit" className={primary} disabled={submitting || !!loadError || !confirmed || !jobs.length || jobs.length > BATCH_LIMIT}>{submitting ? <RefreshCw size={17} className="animate-spin"/> : <ShieldCheck size={17}/>} {submitting ? 'Granting…' : 'Grant Permissions'}<ArrowRight size={16}/></button></div></div>
      </form>
    </section>

    {result && <section className="rounded-2xl border border-slate-200 bg-white p-5"><h3 className="flex items-center gap-2 font-bold text-slate-900"><ClipboardCheck size={20} className="text-blue-600"/>Batch Result</h3><div className="mt-4 grid gap-3 sm:grid-cols-3"><div className="rounded-lg bg-emerald-50 p-4 text-sm text-emerald-800">Confirmed <strong className="block text-xl">{result.ok}</strong></div><div className="rounded-lg bg-rose-50 p-4 text-sm text-rose-800">Failed / unconfirmed <strong className="block text-xl">{result.failed.length}</strong></div><div className="rounded-lg bg-slate-50 p-4 text-sm text-slate-700">Not attempted <strong className="block text-xl">{result.remaining}</strong></div></div>{result.failed.length > 0 && <div className="mt-3 max-h-48 space-y-1 overflow-auto text-xs text-rose-700">{result.failed.map((f,i) => <p key={i}>{f}</p>)}</div>}<p className="mt-3 text-xs text-amber-700">Batch requests are not atomic. A failed or interrupted request may need verification before retrying.</p></section>}

    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_12px_40px_-24px_rgba(15,23,42,0.28)]">
      <div className="relative overflow-hidden border-b border-slate-200 bg-gradient-to-br from-slate-950 via-[#142747] to-blue-900 px-5 py-6 sm:px-7">
        <div className="pointer-events-none absolute -right-10 -top-20 h-64 w-64 rounded-full bg-blue-400/10 blur-3xl" />
        <div className="pointer-events-none absolute right-1/4 top-10 h-36 w-36 rounded-full bg-cyan-300/10 blur-2xl" />
        <div className="relative flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-cyan-200 shadow-inner"><ShieldCheck size={24}/></div>
            <div className="min-w-0">
              <div className="mb-1 flex flex-wrap items-center gap-2"><span className="text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-200">Access governance</span><span className="rounded-full border border-emerald-300/25 bg-emerald-300/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-200">Admin control</span></div>
              <h3 className="text-xl font-bold tracking-tight text-white sm:text-2xl">{t('Permission Directory','পারমিশন তালিকা')}</h3>
              <p className="mt-1 max-w-2xl text-xs leading-5 text-blue-100/75">{t('Review, revoke or permanently delete permission records.','পারমিশন পর্যালোচনা, বাতিল অথবা স্থায়ীভাবে মুছুন।')}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:min-w-[390px]">
            <div className="rounded-xl border border-white/10 bg-white/[0.08] px-3 py-3 backdrop-blur-sm"><p className="text-[9px] font-semibold uppercase tracking-wider text-blue-100/70">Scope groups</p><p className="mt-1 text-2xl font-bold tabular-nums text-white">{grouped.length}</p></div>
            <div className="rounded-xl border border-white/10 bg-white/[0.08] px-3 py-3 backdrop-blur-sm"><p className="text-[9px] font-semibold uppercase tracking-wider text-blue-100/70">Total records</p><p className="mt-1 text-2xl font-bold tabular-nums text-white">{filtered.length}</p></div>
            <div className="col-span-2 rounded-xl border border-emerald-300/15 bg-emerald-300/[0.08] px-3 py-3 sm:col-span-1"><p className="text-[9px] font-semibold uppercase tracking-wider text-emerald-100/70">Active permissions</p><p className="mt-1 text-2xl font-bold tabular-nums text-emerald-200">{filtered.filter(p => status(p, now) === 'ACTIVE').length}</p></div>
          </div>
        </div>
      </div>

      <div className="space-y-4 bg-slate-50/70 p-4 sm:p-5">
        <div className="flex flex-col gap-3 2xl:flex-row 2xl:items-center 2xl:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] font-semibold text-slate-600"><Layers size={14} className="text-blue-600"/>{grouped.length} groups · {filtered.length} records</span>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-700"><CheckCircle2 size={14}/>{filtered.filter(p => status(p, now) === 'ACTIVE').length} active</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={`${danger} !rounded-lg !px-3 !py-2 !text-xs`} disabled={!!loadError || deleting || !selectedPermissionIds.length || selectedPermissionIds.length > 500} onClick={() => openDelete('bulk')}><Trash2 size={14}/>Delete Selected <span className="rounded-md bg-white/15 px-1.5 py-0.5 tabular-nums">{selectedPermissionIds.length}</span></button>
            <button type="button" className={`${secondary} !rounded-lg !px-3 !py-2 !text-xs`} disabled={!selectedPermissionIds.length || deleting} onClick={() => setSelectedPermissionIds([])}><X size={13}/>Clear selection</button>
            <details className="relative">
              <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-blue-300 hover:text-blue-700"><Settings2 size={14}/>Scope delete options<ChevronDown size={14}/></summary>
              <div className="absolute right-0 z-30 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-2 shadow-2xl">
                <p className="px-2 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">Permanent deletion by scope</p>
                <button type="button" className="w-full rounded-lg px-3 py-2.5 text-left text-xs font-medium text-slate-700 transition hover:bg-rose-50 hover:text-rose-700" disabled={!!loadError || deleting} onClick={() => openDelete('user')}>Delete all permissions for one user</button>
                <button type="button" className="w-full rounded-lg px-3 py-2.5 text-left text-xs font-medium text-slate-700 transition hover:bg-rose-50 hover:text-rose-700" disabled={!!loadError || deleting} onClick={() => openDelete('user_factory_unit')}>Delete one user's permissions in one unit</button>
                <button type="button" className="w-full rounded-lg px-3 py-2.5 text-left text-xs font-medium text-slate-700 transition hover:bg-rose-50 hover:text-rose-700" disabled={!!loadError || deleting} onClick={() => openDelete('unit')}>Delete all users' permissions in one unit</button>
                <button type="button" className="w-full rounded-lg px-3 py-2.5 text-left text-xs font-medium text-slate-700 transition hover:bg-rose-50 hover:text-rose-700" disabled={!!loadError || deleting} onClick={() => openDelete('line')}>Delete all users' permissions on one line</button>
              </div>
            </details>
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <div className="relative"><Search size={15} className="absolute left-3 top-3 text-slate-400"/><input aria-label="Search permissions" type="search" className={`${input} !rounded-xl !border-slate-200 !bg-white !py-2.5 pl-9 !text-xs shadow-sm`} placeholder="Search user, scope, module…" value={search} onChange={e => setSearch(e.target.value)}/></div>
          <select aria-label="Filter status" className={`${input} !rounded-xl !bg-white !py-2.5 !text-xs shadow-sm`} value={statusFilter} onChange={e => setStatusFilter(e.target.value as 'ALL' | Status)}><option value="ALL">All statuses</option><option value="ACTIVE">Active</option><option value="REVOKED">Revoked</option><option value="EXPIRED">Expired</option></select>
          <select aria-label="Filter user" className={`${input} !rounded-xl !bg-white !py-2.5 !text-xs shadow-sm`} value={userFilter} onChange={e => setUserFilter(e.target.value)}><option value="">All users</option>{profiles.map(p => <option key={p.id} value={p.id}>{profileName(p.id)}</option>)}</select>
          <select aria-label="Filter factory" className={`${input} !rounded-xl !bg-white !py-2.5 !text-xs shadow-sm`} value={factoryFilter} onChange={e => setFactoryFilter(e.target.value)}><option value="">All factories</option>{factories.map(f => <option key={f.id} value={f.id}>{fname(f)}</option>)}</select>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <button type="button" className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 transition hover:text-blue-700" onClick={() => { setSearch(''); setStatusFilter('ALL'); setUserFilter(''); setFactoryFilter(''); }}><Filter size={13}/>Clear filters</button>
          <p className="inline-flex items-center gap-1.5 text-[11px] text-slate-500"><CheckCircle2 size={13} className="text-blue-600"/>{selectedPermissionIds.length} selected · Up to 500 records across pages</p>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[940px] table-fixed text-left text-xs">
              <colgroup><col className="w-11"/><col className="w-[17%]"/><col className="w-[20%]"/><col className="w-[31%]"/><col className="w-[13%]"/><col className="w-[18%]"/></colgroup>
              <thead className="bg-slate-100/80 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500"><tr>
                <th className="px-3 py-3"><input aria-label="Select all permission records on this page" type="checkbox" className="h-4 w-4 rounded accent-blue-600" checked={visiblePermissionIds.length > 0 && visiblePermissionIds.every(id => selectedPermissionIds.includes(id))} onChange={e => setSelectedPermissionIds(e.target.checked ? unique([...selectedPermissionIds, ...visiblePermissionIds]) : selectedPermissionIds.filter(id => !visiblePermissionIds.includes(id)))}/></th>
                {['User / Account','Factory / Unit','Module / Action','Status','Records'].map(h => <th key={h} className="px-3 py-3">{h}</th>)}
              </tr></thead>
              <tbody className="divide-y divide-slate-100">
                {!visible.length ? <tr><td colSpan={6} className="px-4 py-16 text-center text-slate-500"><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100"><KeyRound size={23} className="text-slate-400"/></div><p className="mt-3 font-semibold text-slate-700">No matching permissions</p><p className="mt-1 text-xs text-slate-400">Try adjusting your search or filters.</p></td></tr> : visible.map(group => {
                  const first = group.items[0];
                  const f = fm.get(first.factory_id), u = first.unit_id ? um.get(first.unit_id) : undefined;
                  const user = pm.get(first.user_id);
                  const groupIds = group.items.map(item => item.id);
                  const selectedCount = groupIds.filter(id => selectedPermissionIds.includes(id)).length;
                  const allGroupSelected = selectedCount === groupIds.length;
                  const isExpanded = expandedGroupKeys.includes(group.key);
                  const moduleGroups = new Map<string, { moduleKey: string; actions: Map<string, number> }>();
                  for (const item of group.items) {
                    const entry = moduleGroups.get(item.module_key) ?? { moduleKey: item.module_key, actions: new Map<string, number>() };
                    entry.actions.set(item.action_key, (entry.actions.get(item.action_key) ?? 0) + 1);
                    moduleGroups.set(item.module_key, entry);
                  }
                  const statusCounts = group.items.reduce((acc, item) => { acc[status(item, now)] += 1; return acc; }, { ACTIVE: 0, REVOKED: 0, EXPIRED: 0 } as Record<Status, number>);
                  return <Fragment key={group.key}>
                    <tr className="align-top transition-colors hover:bg-blue-50/35">
                      <td className="px-3 py-4"><input aria-label={`Select all ${group.items.length} permissions in this user and unit scope`} title={`Select ${group.items.length} permission records`} type="checkbox" className="h-4 w-4 rounded accent-blue-600" checked={allGroupSelected} ref={el => { if (el) el.indeterminate = selectedCount > 0 && !allGroupSelected; }} onChange={e => setSelectedPermissionIds(old => e.target.checked ? unique([...old, ...groupIds]) : old.filter(id => !groupIds.includes(id)))}/></td>
                      <td className="px-3 py-4"><div className="flex min-w-0 items-start gap-2.5"><div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><UserRound size={17}/></div><div className="min-w-0"><div className="truncate font-bold text-slate-800" title={profileName(first.user_id)}>{profileName(first.user_id)}</div><div className="mt-1 break-all text-[10px] leading-4 text-slate-500">{user?.email || first.user_id}</div>{user?.role && <span className={`mt-1.5 inline-flex rounded-md px-1.5 py-1 text-[9px] font-bold tracking-wide ${user.role === 'ADMIN' ? 'bg-violet-50 text-violet-700' : 'bg-slate-100 text-slate-600'}`}>{user.role}</span>}</div></div></td>
                      <td className="px-3 py-4"><div className="flex items-start gap-2"><Building2 size={15} className="mt-0.5 shrink-0 text-blue-600"/><div className="min-w-0"><div className="font-bold leading-4 text-slate-800" title={f ? fname(f) : first.factory_id}>{f ? fname(f) : first.factory_id}</div>{first.unit_id ? <div className="mt-1 text-[10px] leading-4 text-slate-500" title={u ? uname(u) : first.unit_id}>{u ? uname(u) : first.unit_id}</div> : <div className="mt-1 inline-flex rounded-md bg-indigo-50 px-1.5 py-1 text-[9px] font-semibold text-indigo-700">Factory-wide access</div>}</div></div></td>
                      <td className="px-3 py-4"><div className="space-y-2">{Array.from(moduleGroups.values()).sort((a,b) => natural(a.moduleKey,b.moduleKey)).map(module => <div key={module.moduleKey} className="rounded-lg border border-slate-100 bg-slate-50/70 px-2.5 py-2"><div className="mb-1 font-bold capitalize text-slate-700">{module.moduleKey.replaceAll('_',' ')}</div><div className="flex flex-wrap gap-1">{Array.from(module.actions.entries()).sort((a,b) => natural(a[0],b[0])).map(([action, count]) => <span key={action} className="inline-flex items-center gap-1 rounded-md border border-blue-100 bg-blue-50 px-1.5 py-1 text-[9px] font-bold text-blue-700">{actionLabel(action)}{count > 1 && <span className="rounded bg-white px-1 text-[9px] text-blue-600">×{count}</span>}</span>)}</div></div>)}</div></td>
                      <td className="px-3 py-4"><div className="flex flex-col items-start gap-1.5">{statusCounts.ACTIVE > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-[9px] font-bold text-emerald-700"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500"/>{statusCounts.ACTIVE} Active</span>}{statusCounts.REVOKED > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-1 text-[9px] font-bold text-rose-700"><span className="h-1.5 w-1.5 rounded-full bg-rose-500"/>{statusCounts.REVOKED} Revoked</span>}{statusCounts.EXPIRED > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-1 text-[9px] font-bold text-amber-700"><span className="h-1.5 w-1.5 rounded-full bg-amber-500"/>{statusCounts.EXPIRED} Expired</span>}</div></td>
                      <td className="px-3 py-4"><div className="flex flex-col items-start gap-2"><div><span className="text-lg font-bold tabular-nums text-slate-900">{group.items.length}</span><span className="ml-1 text-[10px] text-slate-500">records</span></div><button type="button" className="inline-flex items-center gap-1.5 rounded-lg border border-blue-100 bg-blue-50 px-2.5 py-2 text-[10px] font-bold text-blue-700 transition hover:border-blue-300 hover:bg-blue-100" onClick={() => setExpandedGroupKeys(old => isExpanded ? old.filter(key => key !== group.key) : [...old, group.key])}>{isExpanded ? 'Hide records' : 'View records'}<ChevronDown size={13} className={`transition-transform ${isExpanded ? 'rotate-180' : ''}`}/></button></div></td>
                    </tr>
                    {isExpanded && <tr className="bg-slate-50/80"><td colSpan={6} className="px-4 py-4"><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-600">Individual permission records</p><p className="mt-1 text-[10px] text-slate-500">{group.items.length} records · Select, revoke or permanently delete individually.</p></div><span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[10px] font-semibold text-slate-600">{selectedCount} selected</span></div><div className="space-y-2">{group.items.map(item => { const st = status(item, now); return <div key={item.id} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm md:grid-cols-[minmax(0,1.5fr)_minmax(0,2fr)_auto] md:items-center"><div className="flex min-w-0 items-start gap-2.5"><input aria-label={`Select ${item.module_key} ${item.action_key} permission`} title={item.id} type="checkbox" className="mt-1 h-3.5 w-3.5 shrink-0 accent-blue-600" checked={selectedPermissionIds.includes(item.id)} onChange={e => setSelectedPermissionIds(old => e.target.checked ? unique([...old, item.id]) : old.filter(id => id !== item.id))}/><div className="min-w-0"><div className="font-bold capitalize text-slate-800">{item.module_key.replaceAll('_',' ')} <span className="text-slate-400">/</span> {item.action_key}</div><div className="mt-1.5 flex flex-wrap items-center gap-2"><span className={`rounded-full px-2 py-1 text-[9px] font-bold ${badge(st)}`}>{st}</span><span className="text-[10px] text-slate-500">Granted: {date(item.granted_at)}</span><span className="text-[10px] text-slate-500">Expiry: {item.expires_at ? date(item.expires_at) : 'Never'}</span></div></div></div><div className="min-w-0 space-y-1 text-[10px] leading-4 text-slate-500">{item.granted_by && <div>Granted by: {profileName(item.granted_by)}</div>}{item.revoked_by && <div>Revoked by: {profileName(item.revoked_by)} · {date(item.revoked_at)}</div>}{item.reason && <div className="truncate" title={item.reason}>Reason: {item.reason}</div>}<div className="truncate font-mono text-[9px] text-slate-300" title={item.id}>ID: {item.id}</div></div><div className="flex items-center gap-2"><button type="button" title="Revoke this permission" className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-2 text-[10px] font-bold text-rose-700 transition hover:bg-rose-50 disabled:opacity-40" disabled={st !== 'ACTIVE' || !!loadError || submitting || deleting} onClick={() => { setSelected(item); setRevokeReason(''); setNotice(null); }}><ShieldX size={13}/>Revoke</button><button type="button" aria-label="Permanently delete permission" title="Permanently delete this permission record" className="inline-flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50 p-2 text-rose-700 transition hover:bg-rose-100 disabled:opacity-50" disabled={!!loadError || submitting || deleting} onClick={() => openDelete('single', item)}><Trash2 size={14}/></button></div></div>; })}</div></td></tr>}
                  </Fragment>;
                })}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-3"><p className="text-[11px] text-slate-500">Page <strong className="text-slate-700">{safePage}</strong> of {pages} · {visible.length} scope groups shown</p><div className="flex items-center gap-2"><button type="button" className={`${secondary} !rounded-lg !px-3 !py-2 !text-xs`} disabled={safePage <= 1} onClick={() => setPage(safePage-1)}><ArrowRight size={13} className="rotate-180"/>Previous</button><button type="button" className={`${secondary} !rounded-lg !px-3 !py-2 !text-xs`} disabled={safePage >= pages} onClick={() => setPage(safePage+1)}>Next<ArrowRight size={13}/></button></div></div>
        </div>
      </div>
    </section>

    <div className="grid gap-4 lg:grid-cols-2"><div className="rounded-2xl border bg-white p-5"><h3 className="flex items-center gap-2 font-bold"><LockKeyhole size={20} className="text-blue-600"/>Default Deny Access</h3><p className="mt-2 text-sm text-slate-500">This screen creates no implicit access. Each module must enforce server-side authorization.</p></div><div className="rounded-2xl border bg-white p-5"><h3 className="flex items-center gap-2 font-bold"><ShieldCheck size={20} className="text-emerald-600"/>Controlled Permission Changes</h3><p className="mt-2 text-sm text-slate-500">Grant, revoke and permanent delete use secured database RPCs. Permanent deletion records its audit details in the database transaction.</p></div></div>

    {selected && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4"><div role="dialog" aria-modal="true" aria-labelledby="revoke-title" className="w-full max-w-lg rounded-2xl bg-white shadow-2xl"><div className="flex items-center justify-between border-b p-5"><h3 id="revoke-title" className="flex items-center gap-2 text-lg font-bold"><ShieldX className="text-rose-600"/>Revoke Permission</h3><button type="button" aria-label="Close" disabled={revoking} onClick={() => { setSelected(null); setRevokeReason(''); }}><X size={20}/></button></div><div className="space-y-4 p-5"><div className="rounded-xl bg-slate-50 p-4 text-sm"><p className="font-bold">{profileName(selected.user_id)}</p><p className="mt-1">{selected.module_key} / {selected.action_key}</p><p className="mt-2 text-xs text-slate-500">{fm.get(selected.factory_id) ? fname(fm.get(selected.factory_id)!) : selected.factory_id}</p>{selected.unit_id && <p className="text-xs text-slate-500">{um.get(selected.unit_id) ? uname(um.get(selected.unit_id)!) : selected.unit_id}</p>}{selected.line_id && <p className="text-xs text-slate-500">{lm.get(selected.line_id) ? lname(lm.get(selected.line_id)!) : selected.line_id}</p>}</div><div><label className={label} htmlFor="revoke-reason">Revoke Reason *</label><textarea id="revoke-reason" autoFocus rows={4} maxLength={500} className={input} value={revokeReason} disabled={revoking} onChange={e => setRevokeReason(e.target.value)}/></div><p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">This changes the permission to revoked; it does not permanently delete the record.</p></div><div className="flex justify-end gap-3 border-t p-5"><button type="button" className={secondary} disabled={revoking} onClick={() => { setSelected(null); setRevokeReason(''); }}>Cancel</button><button type="button" className="rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50" disabled={revoking || revokeReason.trim().length < 5} onClick={() => void revoke()}>{revoking ? 'Revoking…' : 'Confirm Revoke'}</button></div></div></div>}

    {deleteOpen && <div className="fixed inset-0 z-[110] flex items-center justify-center overflow-y-auto bg-slate-950/70 p-4"><div role="dialog" aria-modal="true" aria-labelledby="delete-title" className="my-6 w-full max-w-2xl rounded-2xl bg-white shadow-2xl">
      <div className="flex items-center justify-between border-b p-5"><div><h3 id="delete-title" className="flex items-center gap-2 text-lg font-bold text-rose-700"><Trash2 size={20}/>Permanent Permission Deletion</h3><p className="mt-1 text-xs text-slate-500">ACTIVE ADMIN only · irreversible action</p></div><button type="button" aria-label="Close" disabled={deleting} onClick={closeDelete}><X size={20}/></button></div>
      <div className="space-y-4 p-5">
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"><strong>Warning: permanent deletion</strong><p className="mt-1">{deleteDescription}</p><p className="mt-2 text-xs">This action deletes permission rows only. It does not delete users, factories, units, lines, operators or production data. Database audit logging is performed by the secured RPC.</p></div>
        {deleteMode !== 'single' && deleteMode !== 'bulk' && <div><label className={label}>Deletion scope</label><select className={input} value={deleteMode} disabled={deleting} onChange={e => { const v = e.target.value as DeleteMode; setDeleteMode(v); setDeletePhrase(''); }}><option value="user">Delete ALL permissions of one user (every factory/unit/line)</option><option value="user_factory_unit">Delete ONE user's permissions in ONE factory + unit</option><option value="unit">Delete ALL users' permissions in ONE unit</option><option value="line">Delete ALL users' permissions on ONE line</option></select></div>}
        {deleteMode === 'bulk' && <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-4"><p className="font-bold text-slate-800">{deletePermissionIds.length} selected permission record(s)</p><p className="mt-1 text-xs text-slate-600">Only the checked rows will be processed (maximum 500 per batch). Each deletion is separately audited. If a request fails partway through, earlier deletions remain completed and later rows will not be attempted.</p><div className="mt-3 max-h-36 space-y-1 overflow-y-auto text-xs text-slate-600">{permissions.filter(p => deletePermissionIds.includes(p.id)).map(p => <p key={p.id}>{profileName(p.user_id)} — {p.module_key} / {p.action_key} — {fm.get(p.factory_id)?.factory_name ?? p.factory_id}</p>)}</div></div>}
        {deleteMode === 'single' && deletePermission && <div className="rounded-xl border border-slate-200 p-4 text-sm"><p className="font-bold">{profileName(deletePermission.user_id)}</p><p className="mt-1">{deletePermission.module_key} / {deletePermission.action_key}</p><p className="mt-1 text-xs text-slate-500">{fm.get(deletePermission.factory_id) ? fname(fm.get(deletePermission.factory_id)!) : deletePermission.factory_id}{deletePermission.unit_id ? ` / ${um.get(deletePermission.unit_id) ? uname(um.get(deletePermission.unit_id)!) : deletePermission.unit_id}` : ''}{deletePermission.line_id ? ` / ${lm.get(deletePermission.line_id) ? lname(lm.get(deletePermission.line_id)!) : deletePermission.line_id}` : ''}</p><p className="mt-1 break-all text-[11px] text-slate-400">Permission ID: {deletePermission.id}</p></div>}
        {(deleteMode === 'user' || deleteMode === 'user_factory_unit') && <div><label className={label}>Target user *</label><select className={input} value={deleteUserId} disabled={deleting} onChange={e => setDeleteUserId(e.target.value)}><option value="">Select user</option>{deleteUserOptions.map(p => <option key={p.id} value={p.id}>{profileName(p.id)} · {p.role}</option>)}</select></div>}
        {deleteMode === 'user_factory_unit' && <div className="grid gap-3 sm:grid-cols-2"><div><label className={label}>Factory *</label><select className={input} value={deleteFactoryId} disabled={deleting} onChange={e => { setDeleteFactoryId(e.target.value); setDeleteUnitId(''); }}><option value="">Select factory</option>{factories.map(f => <option key={f.id} value={f.id}>{fname(f)}</option>)}</select></div><div><label className={label}>Unit *</label><select className={input} value={deleteUnitId} disabled={deleting || !deleteFactoryId} onChange={e => setDeleteUnitId(e.target.value)}><option value="">Select unit</option>{deleteUnitsForFactory.map(u => <option key={u.id} value={u.id}>{uname(u)}</option>)}</select></div></div>}
        {deleteMode === 'unit' && <div><label className={label}>Unit *</label><select className={input} value={deleteUnitId} disabled={deleting} onChange={e => setDeleteUnitId(e.target.value)}><option value="">Select unit</option>{units.map(u => <option key={u.id} value={u.id}>{fname(fm.get(u.factory_id) ?? { factory_name: 'Unknown', factory_code: '—' } as FactoryRow)} / {uname(u)}</option>)}</select></div>}
        {deleteMode === 'line' && <div className="grid gap-3 sm:grid-cols-2"><div><label className={label}>Factory</label><select className={input} value={deleteFactoryId} disabled={deleting} onChange={e => { setDeleteFactoryId(e.target.value); setDeleteUnitId(''); setDeleteLineId(''); }}><option value="">All factories</option>{factories.map(f => <option key={f.id} value={f.id}>{fname(f)}</option>)}</select></div><div><label className={label}>Unit</label><select className={input} value={deleteUnitId} disabled={deleting} onChange={e => { setDeleteUnitId(e.target.value); setDeleteLineId(''); }}><option value="">All units</option>{units.filter(u => !deleteFactoryId || u.factory_id === deleteFactoryId).map(u => <option key={u.id} value={u.id}>{uname(u)}</option>)}</select></div><div className="sm:col-span-2"><label className={label}>Production line *</label><select className={input} value={deleteLineId} disabled={deleting} onChange={e => setDeleteLineId(e.target.value)}><option value="">Select line</option>{lines.filter(l => (!deleteUnitId || l.unit_id === deleteUnitId) && (!deleteFactoryId || um.get(l.unit_id)?.factory_id === deleteFactoryId)).map(l => <option key={l.id} value={l.id}>{um.get(l.unit_id) ? `${uname(um.get(l.unit_id)!)} / ` : ''}${lname(l)}</option>)}</select></div></div>}
        <div><label className={label}>Reason for permanent deletion *</label><textarea rows={3} maxLength={500} className={input} value={deleteReason} disabled={deleting} onChange={e => setDeleteReason(e.target.value)} placeholder="Document the administrative reason (minimum 5 characters)."/></div>
        <div><label className={label}>Type {expectedPhrase} to confirm *</label><input className={input} value={deletePhrase} disabled={deleting} onChange={e => setDeletePhrase(e.target.value)} placeholder={expectedPhrase}/></div>
        {deleteMode === 'bulk' && <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">Bulk deletion sends one secured delete request per selected record. If a later request fails, previously completed deletions cannot be rolled back.</p>}
        <p className="text-xs text-slate-500">The database re-checks ACTIVE ADMIN authorization. If the RPC fails, the transaction will not report success.</p>
      </div>
      <div className="flex flex-wrap justify-end gap-3 border-t p-5"><button type="button" className={secondary} disabled={deleting} onClick={closeDelete}>Cancel</button><button type="button" className={danger} disabled={deleting || !deleteCanSubmit || !!loadError} onClick={() => void executePermanentDelete()}>{deleting ? <RefreshCw size={16} className="animate-spin"/> : <Trash2 size={16}/>} {deleting ? 'Deleting…' : 'Permanently Delete'}</button></div>
    </div></div>}
  </div>;
}
