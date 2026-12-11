import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Input, Field } from '../components/ui';
import { Logo } from '../components/common';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { useTheme } from '../theme/ThemeContext';
import { ApiError } from '../lib/api';
import { Sun, Moon, Languages, Wifi } from 'lucide-react';

export default function Login() {
  const { login } = useAuth();
  const { t, lang, setLang } = useI18n();
  const { theme, toggle } = useTheme();
  const nav = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(username.trim(), password);
      nav('/dashboard');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('common.error'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      {/* Brand panel */}
      <div className="hidden lg:flex flex-col justify-between bg-gradient-to-br from-primary-700 to-primary p-12 text-white">
        <Logo withText />
        <div className="space-y-4 max-w-md">
          <h2 className="text-3xl font-bold leading-tight">{t('login.subtitle')}</h2>
          <p className="text-green-50/90">
            {lang === 'vi'
              ? 'Cổng quản trị tập trung: thiết bị, màn hình trực tiếp và Account — an toàn, phân quyền rõ ràng.'
              : 'A unified console for devices, live screen and accounts — secure and role-aware.'}
          </p>
        </div>
        <div className="flex items-center gap-2 text-sm text-green-50/80">
          <Wifi className="h-4 w-4" /> {t('login.lan')}
        </div>
      </div>

      {/* Form */}
      <div className="flex flex-col items-center justify-center p-6 relative">
        <div className="absolute top-4 right-4 flex gap-1">
          <button onClick={() => setLang(lang === 'vi' ? 'en' : 'vi')} className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800">
            <Languages className="h-4 w-4" /> {lang.toUpperCase()}
          </button>
          <button onClick={toggle} className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Toggle theme">
            {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </button>
        </div>

        <form onSubmit={submit} className="w-full max-w-sm space-y-5">
          <div className="lg:hidden flex justify-center mb-2"><Logo /></div>
          <div>
            <h1 className="text-2xl font-bold">{t('login.title')}</h1>
            <p className="text-sm muted mt-1">{t('login.subtitle')}</p>
          </div>

          {error && <div className="rounded-lg bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 px-4 py-3 text-sm text-red-700 dark:text-red-300">{error}</div>}

          <Field label={t('login.username')}>
            <Input value={username} onChange={(e) => setUsername(e.target.value)} autoFocus autoComplete="username" required />
          </Field>
          <Field label={t('login.password')}>
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
          </Field>
          <Button type="submit" loading={loading} className="w-full">{t('login.submit')}</Button>
        </form>
      </div>
    </div>
  );
}
