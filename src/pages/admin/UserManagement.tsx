
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  CheckCircle2,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';

import { supabase } from '../../lib/supabase';

import type { Lang, UserRow } from './types';

import {
  cardClass,
  inputClass,
  primaryClass,
  secondaryClass,
  roles,
} from './constants';

import {
  errorText,
  rpcFailure,
  rpcSucceeded,
} from './helpers';

import Status from './components/Status';
import Notice from './components/Notice';

export default function UserManagement({
  lang,
  approvalsOnly,
  onChanged,
}: {
  lang: Lang;
  approvalsOnly: boolean;
  onChanged: () => void;
}) {
  const bn = lang === 'bn';

  const t = (en: string, bangla: string) =>
    bn ? bangla : en;

  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [selected, setSelected] = useState<UserRow | null>(null);
  const [assignedRole, setAssignedRole] = useState<string>('VIEWER');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const { data, error: queryError } = await supabase
        .from('profiles')
        .select(
          'id,full_name,email,phone,role,account_status,preferred_language,created_at',
        )
        .order('created_at', { ascending: false });

      if (queryError) throw queryError;

      setUsers((data ?? []) as UserRow[]);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const pendingCount = users.filter(
    (user) => user.account_status === 'PENDING',
  ).length;

  const activeCount = users.filter(
    (user) => user.account_status === 'ACTIVE',
  ).length;

  const filteredUsers = useMemo(() => {
    const term = search.trim().toLowerCase();

    return users.filter((user) => {
      if (
        approvalsOnly &&
        user.account_status !== 'PENDING'
      ) return false;

      if (
        !approvalsOnly &&
        statusFilter !== 'ALL' &&
        user.account_status !== statusFilter
      ) return false;

      if (
        roleFilter !== 'ALL' &&
        user.role !== roleFilter
      ) return false;

      return [
        user.full_name,
        user.email ?? '',
        user.phone ?? '',
        user.role,
        user.account_status,
      ]
        .join(' ')
        .toLowerCase()
        .includes(term);
    });
  }, [users, search, statusFilter, roleFilter, approvalsOnly]);

  function openApproval(user: UserRow) {
    setSelected(user);
    setAssignedRole('VIEWER');
    setReason('');
    setError('');
    setSuccess('');
  }

  async function approveUser() {
    if (!selected || saving) return;

    setError('');
    setSuccess('');

    if (selected.account_status !== 'PENDING') {
      setError(
        t(
          'This account is not pending.',
          'এই অ্যাকাউন্ট Pending নয়।',
        ),
      );
      return;
    }

    if (reason.trim().length < 5) {
      setError(
        t(
          'Enter an approval reason of at least 5 characters.',
          'অনুমোদনের কারণ কমপক্ষে ৫ অক্ষরে লিখুন।',
        ),
      );
      return;
    }

    setSaving(true);

    try {
      const { data, error: rpcError } = await supabase.rpc(
        'approve_user_account',
        {
          p_target_user_id: selected.id,
          p_assigned_role: assignedRole,
          p_reason: reason.trim(),
        },
      );

      if (rpcError) throw rpcError;

      if (!rpcSucceeded(data)) {
        throw new Error(rpcFailure(data));
      }

      setSelected(null);
      setReason('');

      setSuccess(
        t(
          'Account approved successfully. Configure permissions separately.',
          'অ্যাকাউন্ট সফলভাবে অনুমোদিত হয়েছে। আলাদাভাবে পারমিশন নির্ধারণ করুন।',
        ),
      );

      await loadUsers();
      onChanged();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          {
            label: t('Registered Users', 'নিবন্ধিত ইউজার'),
            value: users.length,
            icon: Users,
            style: 'bg-blue-50 text-blue-600',
          },
          {
            label: t('Pending Approval', 'অনুমোদনের অপেক্ষায়'),
            value: pendingCount,
            icon: ShieldCheck,
            style: 'bg-amber-50 text-amber-600',
          },
          {
            label: t('Active Accounts', 'সক্রিয় অ্যাকাউন্ট'),
            value: activeCount,
            icon: CheckCircle2,
            style: 'bg-emerald-50 text-emerald-600',
          },
        ].map((item) => {
          const Icon = item.icon;

          return (
            <div key={item.label} className={`${cardClass} p-5`}>
              <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${item.style}`}>
                <Icon size={20} />
              </div>

              <div className="mt-4 text-2xl font-bold text-slate-900">
                {loading ? '...' : item.value}
              </div>

              <div className="mt-1 text-xs text-slate-500">
                {item.label}
              </div>
            </div>
          );
        })}
      </div>

      <Notice
        error={error}
        success={success}
        onClose={() => {
          setError('');
          setSuccess('');
        }}
      />

      <section className={cardClass}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {approvalsOnly
                ? t('Pending Registration Requests', 'অপেক্ষমাণ নিবন্ধন অনুরোধ')
                : t('User Directory', 'ইউজার তালিকা')}
            </h3>

            <p className="mt-1 text-xs text-slate-400">
              {approvalsOnly
                ? t(
                    'Review new registrations before granting access.',
                    'অ্যাক্সেস দেওয়ার আগে নতুন নিবন্ধন যাচাই করুন।',
                  )
                : t(
                    'View registered accounts, roles and status.',
                    'নিবন্ধিত অ্যাকাউন্ট, রোল ও স্ট্যাটাস দেখুন।',
                  )}
            </p>
          </div>

          <button
            type="button"
            className={secondaryClass}
            disabled={loading || saving}
            onClick={() => void loadUsers()}
          >
            <RefreshCw
              size={15}
              className={loading ? 'animate-spin' : ''}
            />
            {t('Refresh', 'রিফ্রেশ')}
          </button>
        </div>

        <div className="grid gap-3 border-b border-slate-100 p-4 md:grid-cols-3">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 px-3">
            <Search size={16} className="text-slate-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('Search users...', 'ইউজার খুঁজুন...')}
              className="w-full bg-transparent py-3 text-sm outline-none"
            />
          </div>

          <select
            aria-label="Filter by role"
            className={inputClass}
            value={roleFilter}
            onChange={(event) => setRoleFilter(event.target.value)}
          >
            <option value="ALL">{t('All Roles', 'সব রোল')}</option>
            <option value="PENDING">PENDING</option>
            {roles.map((role) => (
              <option key={role} value={role}>{role}</option>
            ))}
          </select>

          {!approvalsOnly && (
            <select
              aria-label="Filter by account status"
              className={inputClass}
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="ALL">{t('All Statuses', 'সব স্ট্যাটাস')}</option>
              <option value="PENDING">PENDING</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="INACTIVE">INACTIVE</option>
            </select>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left">
            <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="p-4">{t('User', 'ইউজার')}</th>
                <th className="p-4">{t('Role', 'রোল')}</th>
                <th className="p-4">{t('Status', 'স্ট্যাটাস')}</th>
                <th className="p-4">{t('Registered', 'নিবন্ধন')}</th>
                <th className="p-4 text-right">{t('Action', 'অ্যাকশন')}</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="p-10 text-center text-sm text-slate-400">
                    {t('Loading users...', 'ইউজার লোড হচ্ছে...')}
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-10 text-center text-sm text-slate-400">
                    {approvalsOnly
                      ? t('No pending accounts found.', 'কোনো Pending অ্যাকাউন্ট পাওয়া যায়নি।')
                      : t('No users found.', 'কোনো ইউজার পাওয়া যায়নি।')}
                  </td>
                </tr>
              ) : (
                filteredUsers.map((user) => (
                  <tr key={user.id} className="transition hover:bg-slate-50">
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-blue-700">
                          {(user.full_name || user.email || 'U')
                            .charAt(0)
                            .toUpperCase()}
                        </div>

                        <div className="min-w-0">
                          <div className="font-semibold text-slate-800">
                            {user.full_name || 'Unnamed User'}
                          </div>

                          <div className="mt-1 break-all text-xs text-slate-400">
                            {user.email || '—'}
                          </div>

                          {user.phone && (
                            <div className="mt-1 text-xs text-slate-400">
                              {user.phone}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="p-4">
                      <span className="rounded-lg bg-blue-50 px-2 py-1 text-[10px] font-bold text-blue-700">
                        {user.role}
                      </span>
                    </td>

                    <td className="p-4">
                      <Status value={user.account_status} />
                    </td>

                    <td className="p-4 text-xs text-slate-500">
                      {user.created_at
                        ? new Date(user.created_at).toLocaleDateString(
                            bn ? 'bn-BD' : 'en-GB',
                          )
                        : '—'}
                    </td>

                    <td className="p-4 text-right">
                      {user.account_status === 'PENDING' ? (
                        <button
                          type="button"
                          className={primaryClass}
                          disabled={saving}
                          onClick={() => openApproval(user)}
                        >
                          <ShieldCheck size={14} />
                          {t('Review', 'যাচাই')}
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">
                          {t('View only', 'শুধু দেখা')}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="border-t border-slate-100 p-4 text-xs text-slate-400">
          {t('Showing', 'দেখানো হচ্ছে')} {filteredUsers.length}
        </div>
      </section>

      {selected && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="approval-title"
            className="w-full max-w-lg rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 p-5">
              <div>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <ShieldCheck size={22} />
                </div>

                <h3 id="approval-title" className="mt-3 text-lg font-bold text-slate-900">
                  {t('Approve User Account', 'ইউজার অ্যাকাউন্ট অনুমোদন')}
                </h3>

                <p className="mt-1 text-xs text-slate-400">
                  {t(
                    'Verify identity and assign the appropriate role.',
                    'পরিচয় যাচাই করে উপযুক্ত রোল নির্ধারণ করুন।',
                  )}
                </p>
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setSelected(null);
                  setError('');
                }}
                aria-label="Close"
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
              >
                <X size={20} />
              </button>
            </div>

            <form
              className="space-y-4 p-5"
              onSubmit={(event) => {
                event.preventDefault();
                void approveUser();
              }}
            >
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-sm font-bold text-slate-800">
                  {selected.full_name || 'Unnamed User'}
                </div>

                <div className="mt-1 break-all text-xs text-slate-500">
                  {selected.email || '—'}
                </div>

                <div className="mt-3">
                  <Status value={selected.account_status} />
                </div>
              </div>

              <label className="block text-xs font-semibold text-slate-700">
                {t('Assigned Role', 'নির্ধারিত রোল')} *

                <select
                  required
                  disabled={saving}
                  value={assignedRole}
                  onChange={(event) => setAssignedRole(event.target.value)}
                  className={`${inputClass} mt-2`}
                >
                  {roles.map((role) => (
                    <option key={role} value={role}>{role}</option>
                  ))}
                </select>
              </label>

              {assignedRole === 'ADMIN' && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800">
                  {t(
                    'ADMIN is a privileged role. Confirm that this person is authorized before approving.',
                    'ADMIN একটি উচ্চ ক্ষমতাসম্পন্ন রোল। অনুমোদনের আগে ব্যক্তির কর্তৃত্ব নিশ্চিত করুন।',
                  )}
                </div>
              )}

              <label className="block text-xs font-semibold text-slate-700">
                {t('Approval Reason', 'অনুমোদনের কারণ')} *

                <textarea
                  required
                  minLength={5}
                  maxLength={500}
                  rows={3}
                  disabled={saving}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder={t(
                    'Enter the verified business reason...',
                    'যাচাইকৃত অনুমোদনের কারণ লিখুন...',
                  )}
                  className={`${inputClass} mt-2 resize-none`}
                />
              </label>

              <div className="rounded-xl bg-blue-50 p-3 text-xs leading-5 text-blue-800">
                {t(
                  'Approval activates the account. Factory, unit, line and module permissions must be managed separately.',
                  'Approval অ্যাকাউন্ট সক্রিয় করবে। Factory, Unit, Line ও Module Permission আলাদাভাবে নির্ধারণ করতে হবে।',
                )}
              </div>

              {error && (
                <div role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-700">
                  {error}
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  className={secondaryClass}
                  disabled={saving}
                  onClick={() => {
                    setSelected(null);
                    setError('');
                  }}
                >
                  {t('Cancel', 'বাতিল')}
                </button>

                <button type="submit" className={primaryClass} disabled={saving}>
                  {saving && <RefreshCw size={14} className="animate-spin" />}
                  {saving
                    ? t('Approving...', 'অনুমোদন হচ্ছে...')
                    : t('Confirm Approval', 'অনুমোদন নিশ্চিত করুন')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
