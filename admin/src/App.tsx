import { useEffect, useState } from 'react';
import { can, currentUser, setSignedOutHandler, signIn, signOut, Staff } from './api';
import { useLang, useT } from './i18n';
import Board from './pages/Board';
import Executors from './pages/Executors';
import Jobs from './pages/Jobs';
import PlaceComments from './pages/PlaceComments';
import Places from './pages/Places';
import Services from './pages/Services';
import Summary from './pages/Summary';
import Tariffs from './pages/Tariffs';

type Page = 'summary' | 'board' | 'jobs' | 'executors' | 'tariffs' | 'places' | 'comments' | 'services';
const pageFromHash = (): Page => {
  const h = location.hash.replace('#/', '').split('?')[0]; // `#/jobs?phone=…` comes from the taxi operator's call card
  return h === 'jobs' || h === 'board' || h === 'places' || h === 'services' || h === 'executors' || h === 'tariffs' || h === 'comments' ? h : 'summary';
};

export default function App() {
  const [user, setUser] = useState<Staff | null>(currentUser());
  const [page, setPage] = useState<Page>(pageFromHash());
  const t = useT();
  const { lang, setLang } = useLang();

  useEffect(() => {
    setSignedOutHandler(() => setUser(null));
    const onHash = () => setPage(pageFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  if (!user) return <Login onDone={setUser} />;

  const nav: [Page, string, string][] = [
    ['summary', t('Сводка', 'Umumiy'), 'superapp.manage'],
    ['board', t('Объявления и новости', 'E’lon va yangiliklar'), 'board.manage'],
    ['jobs', t('Заявки на услуги', 'Xizmat arizalari'), 'superapp.manage'],
    ['executors', t('Исполнители', 'Ijrochilar'), 'superapp.manage'],
    ['tariffs', t('Тарифы на грузовые', 'Yuk tariflari'), 'superapp.manage'],
    ['places', t('Места', 'Joylar'), 'places.manage'],
    ['comments', t('Отзывы о местах', 'Joylar haqida fikrlar'), 'places.manage'],
    ['services', t('Услуги на главной', 'Bosh sahifa xizmatlari'), 'superapp.manage'],
  ];
  const allowed = nav.filter(([, , permission]) => can(permission));
  const current = allowed.some(([key]) => key === page) ? page : allowed[0]?.[0];

  return (
    <div className="shell">
      <aside>
        <div className="brand">TARVUZ</div>
        <div className="brand-sub">admin</div>
        <nav>
          {allowed.map(([key, label]) => (
            <a key={key} href={`#/${key}`} className={key === current ? 'on' : ''}>
              {label}
            </a>
          ))}
        </nav>
        <div className="who">
          <div>{user.fullName}</div>
          <div className="row">
            <button className="link" onClick={() => setLang(lang === 'ru' ? 'uz' : 'ru')}>
              {lang === 'ru' ? 'O‘zbekcha' : 'Русский'}
            </button>
            <button className="link" onClick={signOut}>
              {t('Выйти', 'Chiqish')}
            </button>
          </div>
        </div>
      </aside>
      <main>
        {current === 'summary' && <Summary />}
        {current === 'board' && <Board />}
        {current === 'jobs' && <Jobs />}
        {current === 'executors' && <Executors />}
        {current === 'tariffs' && <Tariffs />}
        {current === 'places' && <Places />}
        {current === 'comments' && <PlaceComments />}
        {current === 'services' && <Services />}
        {!current && <p className="muted">{t('У этого логина нет разделов.', 'Bu login uchun bo‘limlar yo‘q.')}</p>}
      </main>
    </div>
  );
}

function Login({ onDone }: { onDone: (u: Staff) => void }) {
  const t = useT();
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onDone(await signIn(login.trim(), password));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <form onSubmit={submit} className="card">
        <div className="brand">TARVUZ</div>
        <p className="muted">{t('Админка суперапп', 'Superapp adminkasi')}</p>
        <label>
          {t('Логин', 'Login')}
          <input value={login} onChange={(e) => setLogin(e.target.value)} autoComplete="username" required autoFocus />
        </label>
        <label>
          {t('Пароль', 'Parol')}
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="primary" disabled={busy}>
          {t('Войти', 'Kirish')}
        </button>
      </form>
    </div>
  );
}
