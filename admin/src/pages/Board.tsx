import { useEffect, useState } from 'react';
import { api, assetUrl } from '../api';
import { useT } from '../i18n';

type Status = 'PENDING' | 'PUBLISHED' | 'REJECTED' | 'CLOSED';
type Post = {
  id: string;
  kind: 'LISTING' | 'NEWS';
  status: Status;
  category: string;
  title: string;
  body: string;
  price: string | null;
  photos: string[];
  showPhone: boolean;
  rejectReason: string | null;
  createdAt: string;
  reportCount: number;
  reportReasons: string[];
  author: { firstName?: string | null; lastName?: string | null; phone?: string | null } | null;
};

const NEWS: [string, string, string][] = [
  ['roads', 'Дороги', 'Yo‘llar'],
  ['utilities', 'Свет и газ', 'Svet va gaz'],
  ['events', 'События', 'Tadbirlar'],
  ['lost_found', 'Потеряно-найдено', 'Topildi-yo‘qoldi'],
  ['weather', 'Погода', 'Ob-havo'],
  ['other', 'Другое', 'Boshqa'],
];

/**
 * Classifieds and news that clients sent wait here: nobody else sees a post until it is published on this page.
 * Staff also write the town news here; those go out at once.
 */
export default function Board() {
  const t = useT();
  const [status, setStatus] = useState<Status>('PENDING');
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [form, setForm] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState('events');

  const fail = (e: unknown) => setError(e instanceof Error ? e.message : 'Error');
  const load = () => {
    setPosts(null);
    api
      .get<Post[]>(`/board/admin?status=${status}`)
      .then((list) => {
        setPosts(list);
        setError(null);
      })
      .catch(fail);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(load, [status]);

  async function act(p: Post, next: 'PUBLISHED' | 'REJECTED' | 'CLOSED') {
    let rejectReason: string | undefined;
    if (next === 'REJECTED') {
      rejectReason = window.prompt(t('Почему отклонено? Автор увидит эту причину.', 'Nega rad etildi? Muallif bu sababni ko‘radi.'))?.trim();
      if (!rejectReason) return;
    }
    setBusy(p.id);
    try {
      await api.patch(`/board/admin/${p.id}`, { status: next, rejectReason });
      load();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  }

  async function remove(p: Post) {
    if (!window.confirm(t('Удалить запись совсем?', 'Yozuv butunlay o‘chirilsinmi?'))) return;
    setBusy(p.id);
    try {
      await api.delete(`/board/admin/${p.id}`);
      load();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  }

  async function publishNews(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.post('/board/admin', { kind: 'NEWS', category, title, body });
      setTitle('');
      setBody('');
      setForm(false);
      if (status === 'PUBLISHED') load();
      else setStatus('PUBLISHED');
    } catch (err) {
      fail(err);
    }
  }

  const tabs: [Status, string][] = [
    ['PENDING', t('Ждут проверки', 'Tekshiruvda')],
    ['PUBLISHED', t('Опубликованы', 'Chiqarilgan')],
    ['REJECTED', t('Отклонены', 'Rad etilgan')],
    ['CLOSED', t('Закрыты', 'Yopilgan')],
  ];

  return (
    <>
      <div className="head">
        <h1>{t('Объявления и новости', 'E’lon va yangiliklar')}</h1>
        <button className="primary" onClick={() => setForm((v) => !v)}>
          {t('Написать новость', 'Yangilik yozish')}
        </button>
      </div>
      <p className="muted">{t('Записи клиентов видны другим только после публикации здесь.', 'Mijozlar yozuvlari shu yerda chiqarilgandan keyingina boshqalarga ko‘rinadi.')}</p>

      {form && (
        <form onSubmit={publishNews} className="card form">
          <label>
            {t('Рубрика', 'Rukn')}
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {NEWS.map(([key, ru, uz]) => (
                <option key={key} value={key}>
                  {t(ru, uz)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t('Заголовок', 'Sarlavha')}
            <input value={title} onChange={(e) => setTitle(e.target.value)} required minLength={3} maxLength={100} />
          </label>
          <label>
            {t('Текст', 'Matn')}
            <textarea value={body} onChange={(e) => setBody(e.target.value)} required minLength={5} maxLength={3000} rows={5} />
          </label>
          <button className="primary">{t('Опубликовать', 'Chiqarish')}</button>
        </form>
      )}

      <div className="tabs">
        {tabs.map(([key, label]) => (
          <button key={key} className={status === key ? 'tab on' : 'tab'} onClick={() => setStatus(key)}>
            {label}
          </button>
        ))}
      </div>

      {error && <p className="error">{error}</p>}
      {!posts && !error && <p className="muted">{t('Загрузка…', 'Yuklanmoqda…')}</p>}
      {posts?.length === 0 && <p className="muted empty">{t('Здесь пусто', 'Bu yerda hech narsa yo‘q')}</p>}

      <div className="grid">
        {posts?.map((p) => (
          <div key={p.id} className="card">
            <div className="row wrap">
              <span className={`badge ${p.kind === 'NEWS' ? 'green' : ''}`}>{p.kind === 'NEWS' ? t('Новость', 'Yangilik') : t('Объявление', 'E’lon')}</span>
              <span className="badge">{p.category}</span>
              {p.reportCount > 0 && (
                <span className="badge red">
                  {t('Жалоб', 'Shikoyat')}: {p.reportCount}
                </span>
              )}
            </div>
            {p.photos.length > 0 && (
              <div className="photos">
                {p.photos.map((src) => (
                  <a key={src} href={assetUrl(src)} target="_blank" rel="noreferrer">
                    <img src={assetUrl(src)} alt="" />
                  </a>
                ))}
              </div>
            )}
            <h3>{p.title}</h3>
            <p className="pre">{p.body}</p>
            {p.price != null && <p className="price">{Number(p.price).toLocaleString('ru-RU')} so‘m</p>}
            <p className="muted small">
              {p.author
                ? `${[p.author.firstName, p.author.lastName].filter(Boolean).join(' ') || t('Без имени', 'Ismsiz')} · ${p.author.phone ?? ''}${p.showPhone ? ` · ${t('телефон виден', 'telefon ko‘rinadi')}` : ''}`
                : t('Написано сотрудником', 'Xodim yozgan')}
              {' · '}
              {new Date(p.createdAt).toLocaleString('ru-RU')}
            </p>
            {p.reportReasons.length > 0 && (
              <p className="muted small">
                {t('Жалобы', 'Shikoyatlar')}: {p.reportReasons.join(' | ')}
              </p>
            )}
            {p.rejectReason && (
              <p className="muted small">
                {t('Причина отказа', 'Rad etish sababi')}: {p.rejectReason}
              </p>
            )}
            <div className="row wrap actions">
              {p.status !== 'PUBLISHED' && (
                <button className="primary" disabled={busy === p.id} onClick={() => act(p, 'PUBLISHED')}>
                  {t('Опубликовать', 'Chiqarish')}
                </button>
              )}
              {p.status === 'PENDING' && (
                <button disabled={busy === p.id} onClick={() => act(p, 'REJECTED')}>
                  {t('Отклонить', 'Rad etish')}
                </button>
              )}
              {p.status === 'PUBLISHED' && (
                <button disabled={busy === p.id} onClick={() => act(p, 'CLOSED')}>
                  {t('Снять', 'Olib tashlash')}
                </button>
              )}
              <button className="danger" disabled={busy === p.id} onClick={() => remove(p)}>
                {t('Удалить', 'O‘chirish')}
              </button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
