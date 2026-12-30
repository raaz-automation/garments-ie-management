
import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import AuthPage from '../pages/AuthPage';
import AdminDashboard from '../pages/AdminDashboard';
import IEDashboard from '../pages/IEDashboard';

type Profile = {
  id: string;
  full_name: string;
  email: string | null;
  role: string;
  account_status: string;
  preferred_language: string;
};

export default function AuthGate() {
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState('');

  const params = new URLSearchParams(window.location.search);
  const hashParams = new URLSearchParams(
    window.location.hash.replace(/^#/, ''),
  );

  const isPasswordRecovery =
    params.get('type') === 'recovery' ||
    hashParams.get('type') === 'recovery';

  useEffect(() => {
    let mounted = true;
    let requestId = 0;

    const loadProfile = async (userId: string) => {
      const currentRequest = ++requestId;

      if (mounted) {
        setError('');
        setLoading(current => current || !profile);
      }

      const { data, error: profileError } = await supabase
        .from('profiles')
        .select(
          'id, full_name, email, role, account_status, preferred_language',
        )
        .eq('id', userId)
        .maybeSingle();

      if (!mounted || currentRequest !== requestId) return;

      if (profileError || !data) {
        setError('Your account profile could not be verified.');
        setProfile(null);
      } else {
        setError('');
        setProfile(data as Profile);
      }

      setLoading(false);
    };

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;

      if (event === 'SIGNED_OUT') {
        requestId++;
        setProfile(null);
        setError('');
        setLoading(false);
        return;
      }

      if (event === 'TOKEN_REFRESHED') return;

      if (
        event === 'INITIAL_SESSION' ||
        event === 'SIGNED_IN' ||
        event === 'USER_UPDATED'
      ) {
        const userId = session?.user?.id;

        if (!userId) {
          requestId++;
          setProfile(null);
          setLoading(false);
          return;
        }

        Promise.resolve().then(() => {
          if (mounted) {
            void loadProfile(userId);
          }
        });
      }
    });

    return () => {
      mounted = false;
      requestId++;
      subscription.unsubscribe();
    };
  }, []);

  const signOut = async () => {
    const { error: signOutError } = await supabase.auth.signOut();

    if (signOutError) {
      setError(signOutError.message);
      return;
    }

    setProfile(null);
    setError('');
    setLoading(false);
  };

  if (isPasswordRecovery) {
    return <AuthPage />;
  }

  if (loading && !profile) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 p-6">
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-slate-700 border-t-blue-400" />
          <p className="text-sm text-slate-300">
            Verifying account access...
          </p>
        </div>
      </main>
    );
  }

  if (!profile) {
    return (
      <>
        <AuthPage />
        {error && (
          <p
            role="alert"
            className="text-center text-sm text-red-600"
          >
            {error}
          </p>
        )}
      </>
    );
  }

  if (profile.account_status !== 'ACTIVE') {
    const messages: Record<string, string> = {
      PENDING: 'Your account is waiting for Admin approval.',
      REJECTED: 'Your account registration has been rejected.',
      INACTIVE: 'Your account is currently inactive.',
    };

    return (
      <main className="grid min-h-screen place-items-center bg-slate-100 p-6">
        <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <h2 className="text-xl font-bold text-slate-800">
            Account Access
          </h2>
          <p className="mt-4 text-sm leading-6 text-slate-600">
            {messages[profile.account_status] ??
              'Your account access is not available.'}
          </p>
          <p className="mt-3 text-sm text-slate-500">
            Account Status:{' '}
            <strong>{profile.account_status}</strong>
          </p>
          <button
            onClick={signOut}
            className="mt-6 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"
          >
            Sign Out
          </button>
        </section>
      </main>
    );
  }

  if (profile.role === 'ADMIN') {
    return <AdminDashboard onSignOut={signOut} />;
  }

  if (profile.role === 'IE_OFFICER') {
    return (
      <IEDashboard
        userId={profile.id}
        fullName={profile.full_name}
        email={profile.email}
        language={profile.preferred_language}
        onSignOut={signOut}
      />
    );
  }

  return (
    <main className="grid min-h-screen place-items-center bg-slate-100 p-6">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <h2 className="text-xl font-bold text-slate-800">
          Role Dashboard Not Available
        </h2>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          Your account is active, but a dashboard for your assigned role
          has not been implemented yet.
        </p>
        <p className="mt-3 text-sm text-slate-500">
          Role: <strong>{profile.role}</strong>
        </p>
        <button
          onClick={signOut}
          className="mt-6 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"
        >
          Sign Out
        </button>
      </section>
    </main>
  );
}
