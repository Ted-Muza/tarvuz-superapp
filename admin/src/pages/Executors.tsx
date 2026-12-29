import { FormEvent, useEffect, useState } from 'react';
import { api } from '../api';
import { useT } from '../i18n';
import { CATS, FREIGHT, KINDS, MACHINERY, MASTERS, money, SPECIAL } from '../market';

type Status = 'PENDING' | 'APPROVED' | 'BLOCKED';
type Executor = { id: string; name: string; about: string | null; vehicle: string | null; kinds: string[]; categories: string[]; status: Status; rejectReason: string | null; ratingSum: number; ratingCount: number; phone: string | null; accountName: string | null; createdAt: string };
type Job = { id: string; kind: string; category: string; description: string; address: string; toAddress: string | null; price: string | null; status: string; createdAt: string; offerCount: number; client: { name: string | null; phone: string | null } | null };

/**
 * The people who do the work: masters, freight drivers, machinery owners, intercity drivers. Nobody sees requests or
 * can publish machinery and trips until approved here. Below the list: the requests that are open right now.
 */
export default function Executors() {
  const t = useT();
  const [status, setStatus] = useState<Status>('PENDING');
  const [list, setList] = useState<Executor[] | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const fail = (e: unknown) => setError(e instanceof Error ? e.message : 'Error');

  const load = () => {
    api
      .get<Executor[]>(`/market/admin/executors?status=${status}`)
      .then((l) => {
        setList(l);
        setError(null);
      })
      .catch(fail);
    api.get<Job[]>('/market/admin/jobs').then(setJobs).catch(() => {});
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(load, [status]);

  // ── a new executor added by staff: approved at once ──
  const [adding, setAdding] = useState(false);
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [vehicle, setVehicle] = useState('');
  const [about, setAbout] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [saved, setSaved] = useState<string | null>(null);
  const toggle = (key: string) => setPicked((old) => (old.includes(key) ? old.filter((x) => x !== key) : [...old, key]));
  /** Which service a speciality belongs to: the server keeps both. */
  const kindOf = (key: string) => (key === 'trip' ? 'TRIP' : FREIGHT.includes(key) ? 'YUK' : MACHINERY.includes(key) ? 'TEXNIKA' : 'USTA');

  async function add(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(null);
    if (!picked.length) return setError(t('Отметьте, что делает исполнитель', 'Ijrochi nima qilishini belgilang'));
    setBusy('new');
    try {
      await api.post('/market/admin/executors', {
        phone,
        name: name.trim(),
        kinds: [...new Set(picked.map(kindOf))],
        categories: picked,
        ...(vehicle.trim() ? { vehicle: vehicle.trim() } : {}),
        ...(about.trim() ? { about: about.trim() } : {}),
      });
      setSaved(t(`Добавлен: ${name.trim()}. Он входит в Tarvuz Pro по этому номеру (код придёт по СМС) и видит заявки.`, `Qo‘shildi: ${name.trim()}. U Tarvuz Pro’ga shu raqam bilan kiradi (kod SMS orqali keladi) va arizalarni ko‘radi.`));
      setPhone('');
      setName('');
      setVehicle('');
      setAbout('');
      setPicked([]);
      if (status === 'APPROVED') load();
      else setStatus('APPROVED');
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
    }
  }
  const boxes = (title: string, keys: string[]) => (
    <div>
      <div className="muted small" style={{ fontWeight: 800, marginBottom: 4 }}>{title}</div>
      <div className="row wrap">
        {keys.map((k) => (
          <button type="button" key={k} className={picked.includes(k) ? 'tab on' : 'tab'} onClick={() => toggle(k)}>
            {CATS[k] ? t(...CATS[k]) : k}
          </button>
        ))}
      </div>
    </div>
  );

  async function set(e: Executor, next: Status) {
    let rejectReason: string | undefined;
    if (next === 'BLOCKED') {
      rejectReason = window.prompt(t('Почему отказано? Исполнитель увидит эту причину.', 'Nega rad etildi? Ijrochi bu sababni ko‘radi.'))?.trim();
      if (!rejectReason) return;
    }
    setBusy(e.id);
    try {
      await api.patch(`/market/admin/executors/${e.id}`, { status: next, rejectReason });
      load();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
    }
  }

  const tabs: [Status, string][] = [
    ['PENDING', t('Ждут проверки', 'Tekshiruvda')],
    ['APPROVED', t('Работают', 'Ishlamoqda')],
    ['BLOCKED', t('Отклонены и заблокированы', 'Rad etilgan va bloklangan')],
  ];
  const waiting = jobs.filter((j) => j.status === 'OPEN');

  return (
    <>
      <h1>{t('Исполнители', 'Ijrochilar')}</h1>
      <p className="muted">{t('Перед одобрением позвоните исполнителю и убедитесь, что он настоящий: клиенты пускают его в дом и доверяют груз.', 'Tasdiqlashdan oldin ijrochiga qo‘ng‘iroq qiling va uning haqiqiyligiga ishonch hosil qiling: mijozlar uni uyiga kiritadi va yukini ishonadi.')}</p>
      <div className="tabs">
        {tabs.map(([key, label]) => (
          <button key={key} className={status === key ? 'tab on' : 'tab'} onClick={() => setStatus(key)}>
            {label}
          </button>
        ))}
      </div>
      {error && <p className="error">{error}</p>}
      {saved && <p className="ok">{saved}</p>}
      {!adding ? (
        <button className="primary" onClick={() => setAdding(true)} style={{ marginBottom: 12 }}>
          {t('+ Добавить исполнителя', '+ Ijrochi qo‘shish')}
        </button>
      ) : (
        <form onSubmit={add} className="card form" style={{ maxWidth: 760 }}>
          <strong>{t('Новый исполнитель', 'Yangi ijrochi')}</strong>
          <p className="muted small">
            {t(
              'Добавляйте того, кого знаете сами: он начнёт работать сразу, без проверки. Заявки он получает в приложении Tarvuz Pro, куда входит по этому номеру телефона.',
              'O‘zingiz tanigan odamni qo‘shing: u tekshiruvsiz darhol ishlay boshlaydi. Arizalarni Tarvuz Pro ilovasida oladi, unga shu telefon raqami bilan kiradi.',
            )}
          </p>
          <div className="row wrap" style={{ alignItems: 'flex-end', gap: 12 }}>
            <label>
              {t('Телефон', 'Telefon')}
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+998 90 123 45 67" inputMode="tel" required />
            </label>
            <label>
              {t('Имя (видят клиенты)', 'Ismi (mijozlar ko‘radi)')}
              <input value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={60} required />
            </label>
            <label>
              {t('Машина (если есть)', 'Mashina (bo‘lsa)')}
              <input value={vehicle} onChange={(e) => setVehicle(e.target.value)} maxLength={80} placeholder="Cobalt 01 A 123 BC" />
            </label>
          </div>
          {boxes(t('Особые услуги', 'Maxsus xizmatlar'), SPECIAL)}
          {boxes(t(...KINDS.USTA), MASTERS)}
          {boxes(t(...KINDS.YUK), FREIGHT)}
          <label>
            {t('О себе (необязательно)', 'O‘zi haqida (ixtiyoriy)')}
            <input value={about} onChange={(e) => setAbout(e.target.value)} maxLength={500} />
          </label>
          <div className="row">
            <button className="primary" disabled={busy === 'new'}>
              {t('Добавить', 'Qo‘shish')}
            </button>
            <button type="button" onClick={() => setAdding(false)}>
              {t('Закрыть', 'Yopish')}
            </button>
          </div>
        </form>
      )}
      {list?.length === 0 && <p className="muted">{t('Пусто.', 'Bo‘sh.')}</p>}
      <div className="grid">
        {list?.map((e) => (
          <div key={e.id} className="card">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <strong>{e.name}</strong>
              <span className="badge">{e.ratingCount ? `★ ${(e.ratingSum / e.ratingCount).toFixed(1)} · ${e.ratingCount}` : t('без оценок', 'bahosiz')}</span>
            </div>
            <div className="muted">
              {e.phone ? <a href={`tel:${e.phone}`}>{e.phone}</a> : '—'}
              {e.accountName ? ` · ${e.accountName}` : ''}
            </div>
            <div style={{ marginTop: 8 }}>
              {e.kinds.map((k) => (
                <span key={k} className="badge green" style={{ marginRight: 6 }}>
                  {KINDS[k] ? t(...KINDS[k]) : k}
                </span>
              ))}
            </div>
            <div className="muted" style={{ marginTop: 6 }}>{e.categories.map((c) => (CATS[c] ? t(...CATS[c]) : c)).join(', ')}</div>
            {e.vehicle && <div style={{ marginTop: 6 }}>{e.vehicle}</div>}
            {e.about && <div style={{ marginTop: 6, whiteSpace: 'pre-wrap' }}>{e.about}</div>}
            {e.rejectReason && <div className="error" style={{ marginTop: 6 }}>{e.rejectReason}</div>}
            <div className="row actions">
              {e.status !== 'APPROVED' && (
                <button className="primary" disabled={busy === e.id} onClick={() => set(e, 'APPROVED')}>
                  {t('Одобрить', 'Tasdiqlash')}
                </button>
              )}
              {e.status !== 'BLOCKED' && (
                <button className="danger" disabled={busy === e.id} onClick={() => set(e, 'BLOCKED')}>
                  {e.status === 'PENDING' ? t('Отклонить', 'Rad etish') : t('Заблокировать', 'Bloklash')}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      <h2 style={{ marginTop: 28 }}>{t('Открытые заявки клиентов', 'Mijozlarning ochiq buyurtmalari')}</h2>
      <p className="muted">{t('Если на заявку никто не отвечает — позвоните клиенту и помогите найти исполнителя.', 'Buyurtmaga hech kim javob bermasa — mijozga qo‘ng‘iroq qilib, ijrochi topishga yordam bering.')}</p>
      {waiting.length === 0 && <p className="muted">{t('Сейчас открытых заявок нет.', 'Hozir ochiq buyurtma yo‘q.')}</p>}
      {waiting.length > 0 && (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>{t('Когда', 'Qachon')}</th>
                <th>{t('Услуга', 'Xizmat')}</th>
                <th>{t('Что нужно', 'Nima kerak')}</th>
                <th>{t('Адрес', 'Manzil')}</th>
                <th>{t('Цена', 'Narx')}</th>
                <th>{t('Ответов', 'Javoblar')}</th>
                <th>{t('Клиент', 'Mijoz')}</th>
              </tr>
            </thead>
            <tbody>
              {waiting.map((j) => (
                <tr key={j.id}>
                  <td>{new Date(j.createdAt).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</td>
                  <td>{`${KINDS[j.kind] ? t(...KINDS[j.kind]) : j.kind} · ${CATS[j.category] ? t(...CATS[j.category]) : j.category}`}</td>
                  <td>{j.description}</td>
                  <td>{j.toAddress ? `${j.address} → ${j.toAddress}` : j.address}</td>
                  <td>{money(j.price)}</td>
                  <td>{j.price != null ? '—' : <span className={j.offerCount ? 'badge green' : 'badge red'}>{j.offerCount}</span>}</td>
                  <td>{j.client?.phone ? <a href={`tel:${j.client.phone}`}>{j.client.phone}</a> : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
