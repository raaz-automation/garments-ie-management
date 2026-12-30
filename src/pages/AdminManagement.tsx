import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  AlertTriangle,
  CheckCircle2,
  LockKeyhole,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCog,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';

import { supabase } from '../lib/supabase';

type Profile = {
  id: string;
  full_name: string | null;
  email: string | null;
  role: string;
  account_status: string;
  created_at: string;
};

type Operation =
  | 'PROMOTE'
  | 'DEMOTE'
  | 'DEACTIVATE'
  | 'REACTIVATE';

type Filter = 'ALL' | 'ACTIVE' | 'INACTIVE';

type PendingAction = {
  user: Profile;
  operation: Operation;
};

type Props = {
  isBn?: boolean;
  onChanged?: () => void;
};

const eligibleRoles = [
  { value: 'IE_MANAGER', label: 'IE Manager' },
  { value: 'IE_OFFICER', label: 'IE Officer' },
  { value: 'SUPERVISOR', label: 'Supervisor' },
  { value: 'HR', label: 'Human Resources' },
  { value: 'MANAGEMENT', label: 'Management' },
  { value: 'VIEWER', label: 'Viewer' },
];

const inputStyle =
  'w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-100';

const secondaryButton =
  'rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-50';

const actionButton =
  'rounded-lg border px-3 py-2 text-[10px] font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-35';

const PAGE_SIZE = 500;

function getErrorMessage(
  error: unknown,
  fallback: string
): string {
  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof error.message === 'string'
  ) {
    return error.message;
  }

  return fallback;
}

function StatusBadge({
  status,
  isBn,
}: {
  status: string;
  isBn: boolean;
}) {
  const active = status === 'ACTIVE';
  const inactive = status === 'INACTIVE';

  const style = active
    ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
    : inactive
      ? 'bg-red-50 text-red-700 ring-red-200'
      : 'bg-amber-50 text-amber-700 ring-amber-200';

  const label = active
    ? isBn ? 'সক্রিয়' : 'ACTIVE'
    : inactive
      ? isBn ? 'নিষ্ক্রিয়' : 'INACTIVE'
      : status;

  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold ring-1 ${style}`}
    >
      {label}
    </span>
  );
}

function StatCard({
  label,
  value,
  icon: Icon,
  color,
  loading,
}: {
  label: string;
  value: number;
  icon: typeof Users;
  color: 'blue' | 'green' | 'red' | 'indigo';
  loading: boolean;
}) {
  const styles = {
    blue: {
      icon: 'bg-blue-50 text-blue-600',
      value: 'text-slate-900',
    },
    green: {
      icon: 'bg-emerald-50 text-emerald-600',
      value: 'text-emerald-600',
    },
    red: {
      icon: 'bg-red-50 text-red-600',
      value: 'text-red-600',
    },
    indigo: {
      icon: 'bg-indigo-50 text-indigo-600',
      value: 'text-indigo-600',
    },
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {label}
          </p>

          <p
            className={`mt-2 text-3xl font-bold tracking-tight ${styles[color].value}`}
          >
            {loading ? '—' : value}
          </p>
        </div>

        <div
          className={`rounded-xl p-3 ${styles[color].icon}`}
        >
          <Icon size={23} />
        </div>
      </div>
    </div>
  );
}

export default function AdminManagement({
  isBn = false,
  onChanged,
}: Props) {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [currentUserId, setCurrentUserId] = useState('');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [authorized, setAuthorized] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('ALL');

  const [pendingAction, setPendingAction] =
    useState<PendingAction | null>(null);

  const [newRole, setNewRole] = useState('VIEWER');
  const [reason, setReason] = useState('');
  const [confirmIdentity, setConfirmIdentity] =
    useState(false);

  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const t = (en: string, bn: string) =>
    isBn ? bn : en;

  const loadProfiles = useCallback(async (): Promise<boolean> => {
    setLoading(true);
    setError('');

    let accessVerified = false;

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;

      if (!user) {
        throw new Error('Authenticated session not found.');
      }

      const {
        data: isActiveAdmin,
        error: adminError,
      } = await supabase.rpc('is_active_admin');

      if (adminError) throw adminError;

      if (isActiveAdmin !== true) {
        throw new Error(
          'Active administrator access required.'
        );
      }

      accessVerified = true;

      let allProfiles: Profile[] = [];
      let from = 0;

      while (true) {
        const {
          data,
          error: profileError,
        } = await supabase
          .from('profiles')
          .select(
            'id, full_name, email, role, account_status, created_at'
          )
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .range(from, from + PAGE_SIZE - 1);

        if (profileError) throw profileError;

        const rows = (data ?? []) as Profile[];

        allProfiles = allProfiles.concat(rows);

        if (rows.length < PAGE_SIZE) break;

        from += PAGE_SIZE;
      }

      setAuthorized(true);
      setCurrentUserId(user.id);
      setProfiles(allProfiles);

      return true;
    } catch (err) {
      if (!accessVerified) {
        setAuthorized(false);
        setCurrentUserId('');
        setProfiles([]);
      }

      setError(
        getErrorMessage(
          err,
          'Unable to load administrator accounts.'
        )
      );

      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProfiles();
  }, [loadProfiles]);

  const administrators = useMemo(
    () =>
      profiles.filter(
        (profile) => profile.role === 'ADMIN'
      ),
    [profiles]
  );

  const activeAdmins = useMemo(
    () =>
      administrators.filter(
        (profile) =>
          profile.account_status === 'ACTIVE'
      ),
    [administrators]
  );

  const inactiveAdmins = useMemo(
    () =>
      administrators.filter(
        (profile) =>
          profile.account_status === 'INACTIVE'
      ),
    [administrators]
  );

  const eligibleUsers = useMemo(
    () =>
      profiles.filter(
        (profile) =>
          profile.role !== 'ADMIN' &&
          profile.role !== 'PENDING' &&
          profile.account_status === 'ACTIVE'
      ),
    [profiles]
  );

  const normalizedSearch = search
    .trim()
    .toLowerCase();

  const matchesSearch = useCallback(
    (profile: Profile) => {
      if (!normalizedSearch) return true;

      return [
        profile.full_name ?? '',
        profile.email ?? '',
        profile.role,
      ].some((value) =>
        value.toLowerCase().includes(normalizedSearch)
      );
    },
    [normalizedSearch]
  );

  const visibleAdmins = useMemo(
    () =>
      administrators.filter(
        (profile) =>
          matchesSearch(profile) &&
          (filter === 'ALL' ||
            profile.account_status === filter)
      ),
    [administrators, matchesSearch, filter]
  );

  const visibleCandidates = useMemo(
    () => eligibleUsers.filter(matchesSearch),
    [eligibleUsers, matchesSearch]
  );

  const openAction = (
    user: Profile,
    operation: Operation
  ) => {
    if (!authorized || loading || saving) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    setError('');
    setSuccess('');
    setNewRole('VIEWER');
    setReason('');
    setConfirmIdentity(false);
    setPendingAction({ user, operation });
  };

  const closeAction = useCallback(() => {
    if (saving) return;

    setPendingAction(null);
    setReason('');
    setConfirmIdentity(false);
    setError('');
  }, [saving]);

  useEffect(() => {
    if (!pendingAction) return;

    const frame = requestAnimationFrame(() => {
      cancelRef.current?.focus();
    });

    const handleKeyDown = (
      event: KeyboardEvent
    ) => {
      if (event.key === 'Escape' && !saving) {
        event.preventDefault();
        closeAction();
      }

      if (
        event.key === 'Tab' &&
        dialogRef.current
      ) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), select:not([disabled]), textarea:not([disabled]), input:not([disabled])'
          )
        );

        if (focusable.length === 0) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (
          event.shiftKey &&
          document.activeElement === first
        ) {
          event.preventDefault();
          last.focus();
        } else if (
          !event.shiftKey &&
          document.activeElement === last
        ) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener(
      'keydown',
      handleKeyDown
    );

    return () => {
      cancelAnimationFrame(frame);

      document.removeEventListener(
        'keydown',
        handleKeyDown
      );

      if (!saving) {
        previousFocusRef.current?.focus();
      }
    };
  }, [pendingAction, saving, closeAction]);

  const executeAction = async () => {
    if (!pendingAction || saving || !authorized) {
      return;
    }

    if (pendingAction.user.id === currentUserId) {
      setError(
        t(
          'You cannot modify your own administrator account.',
          'নিজের অ্যাডমিন অ্যাকাউন্ট পরিবর্তন করতে পারবেন না।'
        )
      );
      return;
    }

    if (reason.trim().length < 5) {
      setError(
        t(
          'Enter a reason of at least 5 characters.',
          'কমপক্ষে ৫ অক্ষরের কারণ লিখুন।'
        )
      );
      return;
    }

    if (!confirmIdentity) {
      setError(
        t(
          'Confirm the selected account first.',
          'প্রথমে নির্বাচিত অ্যাকাউন্ট নিশ্চিত করুন।'
        )
      );
      return;
    }

    const { operation, user } = pendingAction;

    const destructive =
      operation === 'DEMOTE' ||
      operation === 'DEACTIVATE';

    if (
      destructive &&
      activeAdmins.length <= 1 &&
      user.role === 'ADMIN' &&
      user.account_status === 'ACTIVE'
    ) {
      setError(
        t(
          'The last active administrator cannot be removed or deactivated.',
          'শেষ সক্রিয় অ্যাডমিনকে অপসারণ বা নিষ্ক্রিয় করা যাবে না।'
        )
      );
      return;
    }

    setSaving(true);
    setError('');
    setSuccess('');

    try {
      const {
        data,
        error: rpcError,
      } = await supabase.rpc(
        'manage_admin_account',
        {
          p_target_user_id: user.id,
          p_operation: operation,
          p_new_role:
            operation === 'DEMOTE'
              ? newRole
              : null,
          p_reason: reason.trim(),
        }
      );

      if (rpcError) throw rpcError;

      if (data !== true) {
        throw new Error(
          'The database did not confirm the operation.'
        );
      }

      setPendingAction(null);
      setReason('');
      setConfirmIdentity(false);

      const refreshed = await loadProfiles();

      setSuccess(
        refreshed
          ? t(
              'Administrator account updated successfully.',
              'অ্যাডমিন অ্যাকাউন্ট সফলভাবে আপডেট হয়েছে।'
            )
          : t(
              'Operation succeeded, but the directory could not be refreshed. Please refresh manually.',
              'পরিবর্তন সফল হয়েছে, কিন্তু তালিকা আপডেট হয়নি। অনুগ্রহ করে রিফ্রেশ করুন।'
            )
      );

      try {
        onChanged?.();
      } catch {
        // The database operation has already succeeded.
      }
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          'Administrator operation failed.'
        )
      );
    } finally {
      setSaving(false);
    }
  };

  const formatDate = (value: string) => {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return '—';
    }

    return new Intl.DateTimeFormat(
      isBn ? 'bn-BD' : 'en-GB',
      {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }
    ).format(date);
  };

  const getInitial = (profile: Profile) =>
    (profile.full_name || profile.email || 'U')
      .charAt(0)
      .toUpperCase();

  const getActionTitle = (
    operation: Operation
  ) => {
    const labels: Record<
      Operation,
      [string, string]
    > = {
      PROMOTE: [
        'Promote to ADMIN',
        'অ্যাডমিন পদে উন্নীত করুন',
      ],
      DEMOTE: [
        'Remove ADMIN Role',
        'অ্যাডমিন রোল অপসারণ',
      ],
      DEACTIVATE: [
        'Deactivate ADMIN',
        'অ্যাডমিন নিষ্ক্রিয় করুন',
      ],
      REACTIVATE: [
        'Reactivate ADMIN',
        'অ্যাডমিন পুনরায় সক্রিয় করুন',
      ],
    };

    return t(...labels[operation]);
  };

  const getDisabledReason = (
    isSelf: boolean,
    isLastActive: boolean
  ) => {
    if (isSelf) {
      return t(
        'You cannot modify your own administrator account.',
        'নিজের অ্যাডমিন অ্যাকাউন্ট পরিবর্তন করতে পারবেন না।'
      );
    }

    if (isLastActive) {
      return t(
        'The last active administrator is protected.',
        'শেষ সক্রিয় অ্যাডমিন সুরক্ষিত।'
      );
    }

    return '';
  };

  return (
    <div className="space-y-6 pb-10">

      {/* HEADER */}

      <div className="relative overflow-hidden rounded-3xl bg-[#142343] p-6 text-white shadow-lg md:p-8">
        <div className="pointer-events-none absolute -right-12 -top-16 h-64 w-64 rounded-full bg-blue-500/10 blur-3xl" />

        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="rounded-2xl bg-white/10 p-4 ring-1 ring-white/15">
              <ShieldCheck size={28} />
            </div>

            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-blue-300">
                {t(
                  'Security Administration',
                  'নিরাপত্তা প্রশাসন'
                )}
              </p>

              <h2 className="mt-1 text-2xl font-bold tracking-tight">
                {t(
                  'Admin Management',
                  'অ্যাডমিন ব্যবস্থাপনা'
                )}
              </h2>

              <p className="mt-1 text-xs text-slate-300">
                {t(
                  'Control administrator access and account security.',
                  'অ্যাডমিন অ্যাক্সেস ও অ্যাকাউন্ট নিরাপত্তা নিয়ন্ত্রণ করুন।'
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadProfiles()}
            disabled={loading || saving}
            className="flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-semibold transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw
              size={15}
              className={loading ? 'animate-spin' : ''}
            />

            {t('Refresh', 'রিফ্রেশ')}
          </button>
        </div>
      </div>

      {/* NOTIFICATIONS */}

      {success && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700"
        >
          <CheckCircle2 size={19} className="shrink-0" />

          <span className="flex-1">{success}</span>

          <button
            type="button"
            onClick={() => setSuccess('')}
            aria-label={t('Dismiss', 'বন্ধ করুন')}
            className="rounded-lg p-1 hover:bg-emerald-100"
          >
            <X size={17} />
          </button>
        </div>
      )}

      {error && !pendingAction && (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <AlertTriangle size={19} className="shrink-0" />

          <span className="flex-1">{error}</span>

          <button
            type="button"
            onClick={() => setError('')}
            aria-label={t('Dismiss', 'বন্ধ করুন')}
            className="rounded-lg p-1 hover:bg-red-100"
          >
            <X size={17} />
          </button>
        </div>
      )}

      {/* SUMMARY CARDS */}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t(
            'Total Administrators',
            'মোট অ্যাডমিন'
          )}
          value={administrators.length}
          icon={Users}
          color="blue"
          loading={loading}
        />

        <StatCard
          label={t(
            'Active Administrators',
            'সক্রিয় অ্যাডমিন'
          )}
          value={activeAdmins.length}
          icon={ShieldCheck}
          color="green"
          loading={loading}
        />

        <StatCard
          label={t(
            'Inactive Administrators',
            'নিষ্ক্রিয় অ্যাডমিন'
          )}
          value={inactiveAdmins.length}
          icon={LockKeyhole}
          color="red"
          loading={loading}
        />

        <StatCard
          label={t(
            'Eligible Users',
            'যোগ্য ইউজার'
          )}
          value={eligibleUsers.length}
          icon={UserPlus}
          color="indigo"
          loading={loading}
        />
      </div>

      {/* SEARCH AND FILTER */}

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:flex-row md:items-center md:justify-between">
        <div className="flex flex-1 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-100 md:max-w-md">
          <Search
            size={17}
            className="shrink-0 text-slate-400"
          />

          <input
            type="search"
            value={search}
            onChange={(event) =>
              setSearch(event.target.value)
            }
            aria-label={t(
              'Search users',
              'ইউজার খুঁজুন'
            )}
            placeholder={t(
              'Search name, email or role...',
              'নাম, ইমেইল অথবা রোল খুঁজুন...'
            )}
            className="w-full bg-transparent text-sm text-slate-800 outline-none"
          />

          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label={t(
                'Clear search',
                'সার্চ মুছুন'
              )}
              className="rounded p-1 hover:bg-slate-200"
            >
              <X
                size={16}
                className="text-slate-400"
              />
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              ['ALL', 'All', 'সব'],
              ['ACTIVE', 'Active', 'সক্রিয়'],
              ['INACTIVE', 'Inactive', 'নিষ্ক্রিয়'],
            ] as const
          ).map(([value, en, bn]) => (
            <button
              type="button"
              key={value}
              onClick={() => setFilter(value)}
              aria-pressed={filter === value}
              className={`rounded-xl px-4 py-2.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                filter === value
                  ? 'bg-[#142343] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {t(en, bn)}
            </button>
          ))}
        </div>
      </div>

      {/* ADMIN DIRECTORY */}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 p-5">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              {t(
                'Administrator Directory',
                'অ্যাডমিন তালিকা'
              )}
            </h3>

            <p className="mt-1 text-xs text-slate-400">
              {t(
                'Manage existing administrator accounts.',
                'বিদ্যমান অ্যাডমিন অ্যাকাউন্ট পরিচালনা করুন।'
              )}
            </p>
          </div>

          <span className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700">
            {visibleAdmins.length}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] text-left">
            <thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-4">
                  {t('Administrator', 'অ্যাডমিন')}
                </th>

                <th className="px-5 py-4">
                  {t('Role', 'রোল')}
                </th>

                <th className="px-5 py-4">
                  {t('Status', 'অবস্থা')}
                </th>

                <th className="px-5 py-4">
                  {t('Registered', 'নিবন্ধিত')}
                </th>

                <th className="px-5 py-4 text-right">
                  {t('Actions', 'অ্যাকশন')}
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-12 text-center text-sm text-slate-400"
                  >
                    {t(
                      'Loading administrator accounts...',
                      'অ্যাডমিন অ্যাকাউন্ট লোড হচ্ছে...'
                    )}
                  </td>
                </tr>
              ) : !authorized ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-12 text-center text-sm text-red-500"
                  >
                    {t(
                      'Administrator data is unavailable.',
                      'অ্যাডমিন তথ্য পাওয়া যাচ্ছে না।'
                    )}
                  </td>
                </tr>
              ) : visibleAdmins.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-12 text-center text-sm text-slate-400"
                  >
                    {t(
                      'No matching administrator accounts.',
                      'কোনো অ্যাডমিন অ্যাকাউন্ট পাওয়া যায়নি।'
                    )}
                  </td>
                </tr>
              ) : (
                visibleAdmins.map((profile) => {
                  const isSelf =
                    profile.id === currentUserId;

                  const isLastActive =
                    profile.account_status === 'ACTIVE' &&
                    activeAdmins.length <= 1;

                  const destructiveDisabled =
                    saving ||
                    loading ||
                    isSelf ||
                    isLastActive;

                  const disabledReason =
                    getDisabledReason(
                      isSelf,
                      isLastActive
                    );

                  return (
                    <tr
                      key={profile.id}
                      className="transition hover:bg-slate-50"
                    >
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-sm font-bold text-blue-700">
                            {getInitial(profile)}
                          </div>

                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold text-slate-800">
                                {profile.full_name ||
                                  t(
                                    'Unnamed User',
                                    'নামহীন ইউজার'
                                  )}
                              </span>

                              {isSelf && (
                                <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[9px] font-bold text-blue-600">
                                  {t('YOU', 'আপনি')}
                                </span>
                              )}

                              {isLastActive && (
                                <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[9px] font-bold text-amber-700">
                                  {t(
                                    'PROTECTED',
                                    'সুরক্ষিত'
                                  )}
                                </span>
                              )}
                            </div>

                            <p className="mt-1 text-[11px] text-slate-400">
                              {profile.email || '—'}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-2.5 py-1 text-[10px] font-bold text-indigo-700">
                          <ShieldCheck size={12} />
                          ADMIN
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <StatusBadge
                          status={profile.account_status}
                          isBn={isBn}
                        />
                      </td>

                      <td className="px-5 py-4 text-xs text-slate-500">
                        {formatDate(profile.created_at)}
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-2">
                          {profile.account_status ===
                            'ACTIVE' && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  openAction(
                                    profile,
                                    'DEMOTE'
                                  )
                                }
                                disabled={destructiveDisabled}
                                title={
                                  disabledReason ||
                                  t(
                                    'Remove ADMIN role',
                                    'অ্যাডমিন রোল অপসারণ'
                                  )
                                }
                                className={`${actionButton} border-amber-200 text-amber-700 hover:bg-amber-50`}
                              >
                                {t('Demote', 'ডিমোট')}
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  openAction(
                                    profile,
                                    'DEACTIVATE'
                                  )
                                }
                                disabled={destructiveDisabled}
                                title={
                                  disabledReason ||
                                  t(
                                    'Deactivate account',
                                    'অ্যাকাউন্ট নিষ্ক্রিয় করুন'
                                  )
                                }
                                className={`${actionButton} border-red-200 text-red-600 hover:bg-red-50`}
                              >
                                {t(
                                  'Deactivate',
                                  'নিষ্ক্রিয়'
                                )}
                              </button>
                            </>
                          )}

                          {profile.account_status ===
                            'INACTIVE' && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  openAction(
                                    profile,
                                    'REACTIVATE'
                                  )
                                }
                                disabled={
                                  saving ||
                                  loading ||
                                  isSelf
                                }
                                title={
                                  getDisabledReason(
                                    isSelf,
                                    false
                                  ) ||
                                  t(
                                    'Reactivate account',
                                    'অ্যাকাউন্ট সক্রিয় করুন'
                                  )
                                }
                                className={`${actionButton} border-emerald-200 text-emerald-700 hover:bg-emerald-50`}
                              >
                                {t(
                                  'Reactivate',
                                  'সক্রিয় করুন'
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  openAction(
                                    profile,
                                    'DEMOTE'
                                  )
                                }
                                disabled={
                                  saving ||
                                  loading ||
                                  isSelf
                                }
                                title={
                                  getDisabledReason(
                                    isSelf,
                                    false
                                  ) ||
                                  t(
                                    'Remove ADMIN role',
                                    'অ্যাডমিন রোল অপসারণ'
                                  )
                                }
                                className={`${actionButton} border-amber-200 text-amber-700 hover:bg-amber-50`}
                              >
                                {t('Demote', 'ডিমোট')}
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3 text-[11px] text-slate-500">
          <LockKeyhole
            size={14}
            className="shrink-0 text-blue-500"
          />

          {t(
            'Self-management and removal of the last active ADMIN are blocked.',
            'নিজের অ্যাকাউন্ট পরিবর্তন এবং শেষ সক্রিয় ADMIN অপসারণ নিষিদ্ধ।'
          )}
        </div>
      </section>
            {/* PROMOTION DIRECTORY */}

            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 p-5">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              {t(
                'Eligible Users for ADMIN Promotion',
                'অ্যাডমিন পদে উন্নীত করার যোগ্য ইউজার'
              )}
            </h3>

            <p className="mt-1 text-xs text-slate-400">
              {t(
                'Active non-Admin accounts. Final eligibility is verified by the database.',
                'সক্রিয় নন-অ্যাডমিন অ্যাকাউন্ট। চূড়ান্ত যোগ্যতা Database যাচাই করবে।'
              )}
            </p>
          </div>

          <div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600">
            <UserPlus size={20} />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[750px] text-left">
            <thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-4">
                  {t('User', 'ইউজার')}
                </th>

                <th className="px-5 py-4">
                  {t('Current Role', 'বর্তমান রোল')}
                </th>

                <th className="px-5 py-4">
                  {t('Status', 'অবস্থা')}
                </th>

                <th className="px-5 py-4 text-right">
                  {t('Action', 'অ্যাকশন')}
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-5 py-12 text-center text-sm text-slate-400"
                  >
                    {t(
                      'Loading users...',
                      'ইউজার লোড হচ্ছে...'
                    )}
                  </td>
                </tr>
              ) : !authorized ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-5 py-12 text-center text-sm text-red-500"
                  >
                    {t(
                      'User data is unavailable.',
                      'ইউজার তথ্য পাওয়া যাচ্ছে না।'
                    )}
                  </td>
                </tr>
              ) : visibleCandidates.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-5 py-12 text-center text-sm text-slate-400"
                  >
                    {t(
                      'No matching active non-Admin accounts.',
                      'কোনো সক্রিয় নন-অ্যাডমিন অ্যাকাউন্ট পাওয়া যায়নি।'
                    )}
                  </td>
                </tr>
              ) : (
                visibleCandidates.map((profile) => (
                  <tr
                    key={profile.id}
                    className="transition hover:bg-slate-50"
                  >
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-sm font-bold text-indigo-700">
                          {getInitial(profile)}
                        </div>

                        <div>
                          <p className="text-xs font-bold text-slate-800">
                            {profile.full_name ||
                              t(
                                'Unnamed User',
                                'নামহীন ইউজার'
                              )}
                          </p>

                          <p className="mt-1 text-[11px] text-slate-400">
                            {profile.email || '—'}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="px-5 py-4">
                      <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-600">
                        {profile.role.replaceAll(
                          '_',
                          ' '
                        )}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      <StatusBadge
                        status={profile.account_status}
                        isBn={isBn}
                      />
                    </td>

                    <td className="px-5 py-4 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          openAction(
                            profile,
                            'PROMOTE'
                          )
                        }
                        disabled={
                          saving ||
                          loading ||
                          !authorized ||
                          profile.id === currentUserId
                        }
                        className="inline-flex items-center gap-2 rounded-xl bg-[#142343] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <UserPlus size={15} />

                        {t(
                          'Promote to ADMIN',
                          'অ্যাডমিন করুন'
                        )}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* SECURITY INFORMATION */}

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-blue-100 bg-blue-50 p-5">
          <div className="flex items-center gap-3 text-blue-800">
            <ShieldCheck size={21} />

            <h4 className="text-sm font-bold">
              {t(
                'Last Administrator Protection',
                'শেষ অ্যাডমিন সুরক্ষা'
              )}
            </h4>
          </div>

          <p className="mt-3 text-xs leading-6 text-blue-700">
            {t(
              'The last active ADMIN cannot be demoted or deactivated. The database remains the final authority.',
              'শেষ সক্রিয় ADMIN-কে ডিমোট বা নিষ্ক্রিয় করা যাবে না। Database চূড়ান্তভাবে এই নিয়ম নিয়ন্ত্রণ করবে।'
            )}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-3 text-slate-800">
            <UserCog size={21} />

            <h4 className="text-sm font-bold">
              {t(
                'Auditable Account Changes',
                'অডিটযোগ্য অ্যাকাউন্ট পরিবর্তন'
              )}
            </h4>
          </div>

          <p className="mt-3 text-xs leading-6 text-slate-500">
            {t(
              'Administrative changes are processed through the secured database function with the selected account, operation and reason.',
              'নির্বাচিত অ্যাকাউন্ট, অপারেশন ও কারণসহ নিরাপদ Database function-এর মাধ্যমে প্রশাসনিক পরিবর্তন সম্পন্ন হয়।'
            )}
          </p>
        </div>
      </div>

      {/* CONFIRMATION MODAL */}

      {pendingAction && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (
              event.target === event.currentTarget &&
              !saving
            ) {
              closeAction();
            }
          }}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-action-title"
            aria-describedby="admin-action-description"
            className="my-auto w-full max-w-lg rounded-2xl bg-white shadow-2xl"
          >
            {/* MODAL HEADER */}

            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <div className="flex items-center gap-3">
                <div
                  className={`rounded-xl p-3 ${
                    pendingAction.operation ===
                      'PROMOTE' ||
                    pendingAction.operation ===
                      'REACTIVATE'
                      ? 'bg-blue-50 text-blue-600'
                      : 'bg-amber-50 text-amber-600'
                  }`}
                >
                  {pendingAction.operation ===
                  'PROMOTE' ? (
                    <UserPlus size={23} />
                  ) : pendingAction.operation ===
                    'REACTIVATE' ? (
                    <ShieldCheck size={23} />
                  ) : (
                    <UserMinus size={23} />
                  )}
                </div>

                <div>
                  <h3
                    id="admin-action-title"
                    className="text-sm font-bold text-slate-900"
                  >
                    {getActionTitle(
                      pendingAction.operation
                    )}
                  </h3>

                  <p
                    id="admin-action-description"
                    className="mt-1 text-[11px] text-slate-400"
                  >
                    {t(
                      'Confirm the account operation.',
                      'অ্যাকাউন্ট পরিবর্তন নিশ্চিত করুন।'
                    )}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={closeAction}
                disabled={saving}
                aria-label={t(
                  'Close',
                  'বন্ধ করুন'
                )}
                className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <X size={20} />
              </button>
            </div>

            {/* MODAL CONTENT */}

            <div className="space-y-4 p-5">
              {/* TARGET ACCOUNT */}

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {t(
                    'Target Account',
                    'নির্বাচিত অ্যাকাউন্ট'
                  )}
                </p>

                <p className="mt-2 text-sm font-bold text-slate-900">
                  {pendingAction.user.full_name ||
                    t(
                      'Unnamed User',
                      'নামহীন ইউজার'
                    )}
                </p>

                <p className="mt-1 text-xs text-slate-500">
                  {pendingAction.user.email || '—'}
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-white px-2.5 py-1 text-[10px] font-bold text-slate-600 ring-1 ring-slate-200">
                    {pendingAction.user.role}
                  </span>

                  <StatusBadge
                    status={
                      pendingAction.user
                        .account_status
                    }
                    isBn={isBn}
                  />
                </div>
              </div>

              {/* OPERATION WARNING */}

              <div
                className={`flex gap-3 rounded-xl border p-3 ${
                  pendingAction.operation ===
                    'PROMOTE' ||
                  pendingAction.operation ===
                    'REACTIVATE'
                    ? 'border-blue-200 bg-blue-50'
                    : 'border-amber-200 bg-amber-50'
                }`}
              >
                <AlertTriangle
                  size={19}
                  className={`shrink-0 ${
                    pendingAction.operation ===
                      'PROMOTE' ||
                    pendingAction.operation ===
                      'REACTIVATE'
                      ? 'text-blue-600'
                      : 'text-amber-600'
                  }`}
                />

                <p
                  className={`text-xs leading-5 ${
                    pendingAction.operation ===
                      'PROMOTE' ||
                    pendingAction.operation ===
                      'REACTIVATE'
                      ? 'text-blue-800'
                      : 'text-amber-800'
                  }`}
                >
                  {pendingAction.operation ===
                  'PROMOTE'
                    ? t(
                        'This user will receive the ADMIN role. Confirm that this person is authorized to receive administrative access.',
                        'এই ইউজার ADMIN রোল পাবে। প্রশাসনিক অ্যাক্সেস দেওয়ার আগে ব্যক্তির অনুমোদন নিশ্চিত করুন।'
                      )
                    : pendingAction.operation ===
                        'DEMOTE'
                      ? t(
                          'This account will lose the ADMIN role. Existing granular permissions may remain unless separately revoked.',
                          'এই অ্যাকাউন্টের ADMIN রোল চলে যাবে। আলাদাভাবে বাতিল না করলে বিদ্যমান granular permissions থেকে যেতে পারে।'
                        )
                      : pendingAction.operation ===
                          'DEACTIVATE'
                        ? t(
                            'This ADMIN account will become inactive and lose active ADMIN access.',
                            'এই ADMIN অ্যাকাউন্ট নিষ্ক্রিয় হবে এবং সক্রিয় ADMIN অ্যাক্সেস হারাবে।'
                          )
                        : t(
                            'This ADMIN account will become active again and regain ADMIN access.',
                            'এই ADMIN অ্যাকাউন্ট পুনরায় সক্রিয় হবে এবং ADMIN অ্যাক্সেস ফিরে পাবে।'
                          )}
                </p>
              </div>

              {/* NEW ROLE */}

              {pendingAction.operation ===
                'DEMOTE' && (
                <div>
                  <label
                    htmlFor="admin-new-role"
                    className="mb-2 block text-xs font-bold text-slate-700"
                  >
                    {t(
                      'New Role',
                      'নতুন রোল'
                    )}{' '}
                    <span className="text-red-500">
                      *
                    </span>
                  </label>

                  <select
                    id="admin-new-role"
                    value={newRole}
                    disabled={saving}
                    onChange={(event) =>
                      setNewRole(
                        event.target.value
                      )
                    }
                    className={inputStyle}
                  >
                    {eligibleRoles.map((role) => (
                      <option
                        key={role.value}
                        value={role.value}
                      >
                        {role.label}
                      </option>
                    ))}
                  </select>

                  <p className="mt-1 text-[10px] leading-5 text-slate-400">
                    {t(
                      'The selected role will replace ADMIN.',
                      'নির্বাচিত রোলটি ADMIN-এর পরিবর্তে সেট হবে।'
                    )}
                  </p>
                </div>
              )}

              {/* REASON */}

              <div>
                <label
                  htmlFor="admin-reason"
                  className="mb-2 block text-xs font-bold text-slate-700"
                >
                  {t(
                    'Reason for Change',
                    'পরিবর্তনের কারণ'
                  )}{' '}
                  <span className="text-red-500">
                    *
                  </span>
                </label>

                <textarea
                  id="admin-reason"
                  rows={3}
                  maxLength={500}
                  value={reason}
                  disabled={saving}
                  onChange={(event) =>
                    setReason(event.target.value)
                  }
                  placeholder={t(
                    'Enter the reason for this administrative change...',
                    'এই প্রশাসনিক পরিবর্তনের কারণ লিখুন...'
                  )}
                  className={`${inputStyle} resize-none`}
                />

                <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-slate-400">
                  <span>
                    {t(
                      'Minimum 5 characters',
                      'কমপক্ষে ৫ অক্ষর'
                    )}
                  </span>

                  <span
                    className={
                      reason.trim().length >= 5
                        ? 'font-semibold text-emerald-600'
                        : ''
                    }
                  >
                    {reason.trim().length}/500
                  </span>
                </div>
              </div>

              {/* IDENTITY CONFIRMATION */}

              <label
                className={`flex items-start gap-3 rounded-xl border p-3 transition ${
                  confirmIdentity
                    ? 'border-blue-200 bg-blue-50'
                    : 'border-slate-200'
                } ${
                  saving
                    ? 'cursor-not-allowed opacity-60'
                    : 'cursor-pointer hover:bg-slate-50'
                }`}
              >
                <input
                  type="checkbox"
                  checked={confirmIdentity}
                  disabled={saving}
                  onChange={(event) =>
                    setConfirmIdentity(
                      event.target.checked
                    )
                  }
                  className="mt-0.5 h-4 w-4 shrink-0 accent-blue-600"
                />

                <span className="text-xs leading-5 text-slate-600">
                  {t(
                    'I have verified the selected account and understand this change.',
                    'আমি নির্বাচিত অ্যাকাউন্ট যাচাই করেছি এবং এই পরিবর্তনের বিষয়টি বুঝেছি।'
                  )}
                </span>
              </label>

              {/* MODAL ERROR */}

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs leading-5 text-red-700"
                >
                  <AlertTriangle
                    size={16}
                    className="mt-0.5 shrink-0"
                  />

                  <span>{error}</span>
                </div>
              )}

              {/* MODAL FOOTER */}

              <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-4">
                <button
                  ref={cancelRef}
                  type="button"
                  onClick={closeAction}
                  disabled={saving}
                  className={secondaryButton}
                >
                  {t('Cancel', 'বাতিল')}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    void executeAction()
                  }
                  disabled={
                    saving ||
                    !authorized ||
                    reason.trim().length < 5 ||
                    !confirmIdentity
                  }
                  className={`inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold text-white transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-50 ${
                    pendingAction.operation ===
                      'DEACTIVATE' ||
                    pendingAction.operation ===
                      'DEMOTE'
                      ? 'bg-red-600 hover:bg-red-700'
                      : 'bg-blue-600 hover:bg-blue-700'
                  }`}
                >
                  {saving && (
                    <RefreshCw
                      size={14}
                      className="animate-spin"
                    />
                  )}

                  {saving
                    ? t(
                        'Processing...',
                        'প্রসেস হচ্ছে...'
                      )
                    : t(
                        'Confirm Operation',
                        'পরিবর্তন নিশ্চিত করুন'
                      )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}