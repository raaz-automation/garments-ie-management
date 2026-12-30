
import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import {
  ShieldCheck,
  Factory,
  Eye,
  EyeOff,
  Globe,
  Loader2,
  ArrowLeft,
} from 'lucide-react';
import './AuthPage.css';

type AuthMode = 'signin' | 'signup' | 'forgot' | 'reset';
type Language = 'en' | 'bn';

export default function AuthPage() {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [language, setLanguage] = useState<Language>('en');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const bn = language === 'bn';

  // Detect and validate Supabase password recovery session
  useEffect(() => {
    let mounted = true;

    const checkRecoverySession = async () => {
      const params = new URLSearchParams(window.location.search);
      const hashParams = new URLSearchParams(
        window.location.hash.replace(/^#/, '')
      );

      const isRecovery =
        params.get('type') === 'recovery' ||
        hashParams.get('type') === 'recovery';

      if (!isRecovery) return;

      const { data, error: sessionError } =
        await supabase.auth.getSession();

      if (!mounted) return;

      if (sessionError || !data.session) {
        setMode('forgot');
        setError(
          bn
            ? 'Recovery Link মেয়াদোত্তীর্ণ অথবা Invalid। নতুন Link নিন।'
            : 'Password recovery session is invalid or expired. Please request a new reset link.'
        );
        return;
      }

      setMode('reset');
      setPassword('');
      setConfirmPassword('');
      setError('');
      setMessage(
        bn ? 'নতুন Password সেট করুন।' : 'Set your new password.'
      );
    };

    void checkRecoverySession();

    return () => {
      mounted = false;
    };
  }, []);

  function clearMessages() {
    setError('');
    setMessage('');
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    clearMessages();
    setLoading(true);

    try {
      if (mode === 'signup') {
        if (!fullName.trim()) {
          throw new Error('Please enter your full name.');
        }

        if (password.length < 8) {
          throw new Error('Password must be at least 8 characters.');
        }

        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              full_name: fullName.trim(),
            },
            emailRedirectTo: `${window.location.origin}/`,
          },
        });

        if (error) throw error;

        setPassword('');

        setMessage(
          data.session
            ? 'Account created. Your account is awaiting Admin approval.'
            : 'Registration successful. Please check your email and confirm your account.'
        );
      }

      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (error) throw error;

        setMessage(
          'Sign in successful. Your account access is being checked.'
        );
      }

      if (mode === 'forgot') {
        if (!email.trim()) {
          throw new Error('Please enter your registered email.');
        }

        const { error } = await supabase.auth.resetPasswordForEmail(
          email.trim(),
          {
            redirectTo: `${window.location.origin}/?type=recovery`,
          }
        );

        if (error) throw error;

        setMessage(
          'If an account exists for this email, a password reset link has been sent.'
        );
      }

      if (mode === 'reset') {
        if (password.length < 8) {
          throw new Error('Password must be at least 8 characters.');
        }

        if (password !== confirmPassword) {
          throw new Error('Passwords do not match.');
        }

        const { data: sessionData, error: sessionError } =
          await supabase.auth.getSession();

        if (sessionError || !sessionData.session) {
          throw new Error(
            'Recovery session expired. Please request a new reset link.'
          );
        }

        const { error } = await supabase.auth.updateUser({
          password,
        });

        if (error) throw error;

        setPassword('');
        setConfirmPassword('');
        setMode('signin');

        window.history.replaceState(
          {},
          document.title,
          window.location.pathname
        );

        setMessage(
          bn
            ? 'Password সফলভাবে পরিবর্তন হয়েছে। এখন Sign In করুন।'
            : 'Password updated successfully. Please sign in.'
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Something went wrong. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }

  const title =
    mode === 'signin'
      ? bn ? 'স্বাগতম' : 'Sign in'
      : mode === 'signup'
        ? bn ? 'নতুন Account তৈরি করুন' : 'Create account'
        : mode === 'forgot'
          ? bn ? 'Password Recovery' : 'Forgot Password'
          : bn ? 'নতুন Password' : 'Reset Password';

  return (
    <main className="auth-page">
      <section className="auth-brand">
        <div className="brand-logo">
          <Factory size={28} />
        </div>

        <div className="brand-content">
          <span className="brand-label">
            GARMENTS IE MANAGEMENT
          </span>

          <h1>
            Intelligent
            <br />
            Industrial
            <br />
            Engineering
          </h1>

          <p>
            {bn
              ? 'একটি আধুনিক ও সমন্বিত Garments IE Management Platform।'
              : 'A modern and integrated Garments IE Management Platform.'}
          </p>

          <div className="brand-features">
            <span>01 / Skill Matrix</span>
            <span>02 / Production Efficiency</span>
            <span>03 / IE Performance</span>
          </div>
        </div>

        <div className="brand-footer">
          Enterprise IE Management System
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-topbar">
          <span>
            <ShieldCheck size={17} />
            Secure Access
          </span>

          <button
            type="button"
            className="language-button"
            onClick={() =>
              setLanguage(language === 'en' ? 'bn' : 'en')
            }
          >
            <Globe size={17} />
            {language === 'en' ? 'বাংলা' : 'English'}
          </button>
        </div>

        <div className="auth-card">
          <div className="auth-heading">
            <span className="eyebrow">
              {mode === 'signin'
                ? 'WELCOME BACK'
                : mode === 'signup'
                  ? 'CREATE YOUR ACCOUNT'
                  : 'ACCOUNT SECURITY'}
            </span>

            <h2>{title}</h2>

            <p>
              {mode === 'signin'
                ? 'Enter your email and password to continue.'
                : mode === 'signup'
                  ? 'Register to request access to the platform.'
                  : mode === 'forgot'
                    ? 'Enter your registered email to receive a reset link.'
                    : 'Choose a new secure password for your account.'}
            </p>
          </div>

          {mode === 'signin' || mode === 'signup' ? (
            <div className="auth-tabs">
              <button
                type="button"
                className={mode === 'signin' ? 'active' : ''}
                onClick={() => {
                  setMode('signin');
                  clearMessages();
                }}
              >
                Sign In
              </button>

              <button
                type="button"
                className={mode === 'signup' ? 'active' : ''}
                onClick={() => {
                  setMode('signup');
                  clearMessages();
                }}
              >
                Sign Up
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="language-button"
              onClick={() => {
                setMode('signin');
                clearMessages();
              }}
            >
              <ArrowLeft size={16} />
              Back to Sign In
            </button>
          )}

          <form onSubmit={handleSubmit}>
            {mode === 'signup' && (
              <label className="auth-field">
                <span>Full Name</span>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  autoComplete="name"
                  required
                />
              </label>
            )}

            {mode !== 'reset' && (
              <label className="auth-field">
                <span>Email Address</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  autoComplete="email"
                  required
                />
              </label>
            )}

            {mode !== 'forgot' && (
              <label className="auth-field">
                <span>
                  {mode === 'reset' ? 'New Password' : 'Password'}
                </span>

                <div className="password-input">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    autoComplete={
                      mode === 'signin'
                        ? 'current-password'
                        : 'new-password'
                    }
                    minLength={8}
                    required
                  />

                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? (
                      <EyeOff size={18} />
                    ) : (
                      <Eye size={18} />
                    )}
                  </button>
                </div>
              </label>
            )}

            {mode === 'reset' && (
              <label className="auth-field">
                <span>Confirm New Password</span>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm your new password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
              </label>
            )}

            {mode === 'signin' && (
              <div style={{ textAlign: 'right', marginBottom: 18 }}>
                <button
                  type="button"
                  className="forgot-link"
                  onClick={() => {
                    setMode('forgot');
                    clearMessages();
                  }}
                >
                  Forgot Password?
                </button>
              </div>
            )}

            {error && (
              <div className="auth-alert error" role="alert">
                {error}
              </div>
            )}

            {message && (
              <div className="auth-alert success" role="status">
                {message}
              </div>
            )}

            <button
              type="submit"
              className="auth-submit"
              disabled={loading}
            >
              {loading ? (
                <>
                  <Loader2 size={18} className="spin" />
                  Processing...
                </>
              ) : mode === 'signin'
                ? 'Sign In'
                : mode === 'signup'
                  ? 'Create Account'
                  : mode === 'forgot'
                    ? 'Send Reset Link'
                    : 'Update Password'}
            </button>
          </form>

          <p className="auth-security">
            <ShieldCheck size={16} />
            Protected by secure authentication
          </p>
        </div>

        <footer className="auth-copyright">
          © 2026 Garments IE Management System
        </footer>
      </section>
    </main>
  );
}
