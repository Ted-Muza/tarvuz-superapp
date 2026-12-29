import { FormEvent, useEffect, useState } from 'react';
import { api } from '../api';
import { useT } from '../i18n';
import { CATS, FREIGHT, KINDS, MASTERS, money, SPECIAL } from '../market';

type Contact = { name: string | null; phone: string | null };
type Job = { id: string; kind: string; category: string; description: string; address: string; toAddress: string | null; scheduledAt: string | null; price: string | null; status: string; createdAt: string; offerCount: number; client: Contact | null };
type Executor = { id: string; name: string; vehicle: string | null; rating: number | null; ratingCount: number; phone: string | null };
type Detail = Job & { offers: { id: string; price: string; note: string | null; executor: Executor | null }[]; executor: Executor | null };

/** The caller's number the taxi operator's call card put into the address: `#/jobs?phone=+998901234567`. */
const phoneFromAddress = () => (new URLSearchParams(location.hash.split('?')[1] ?? '').get('phone') ?? '').replace(/[^\d+]/g, '').slice(0, 16);
const when = (v: string) => new Date(v).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/**
 * Requests for services taken by phone (1057). The operator writes down what the caller needs — a master, a freight car,
 * a sober driver, a jump start, Father Frost — and the request goes to the executors in Tarvuz Pro exactly like one made
 * in the app. A caller without the app cannot pick an offer himself: the operator does it here and tells him the name
 * and the phone of the executor.
 */
export default function Jobs() {
  const t = useT();
  const [phone, setPhone] = useState(phoneFromAddress());
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [toAddress, setToAddress] = useState('');
  const [loaders, setLoaders] = useState(0);
  const [at, setAt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [open, setOpen] = useState<Detail | null>(null);

  const freight = FREIGHT.includes(category);
  const fail = (e: unknown) => setError(e instanceof Error ? e.message : 'Error');
  const load = () => api.get<Job[]>('/market/admin/jobs').then(setJobs).catch(fail);
  const show = (id: string) => api.get<Detail>(`/market/admin/jobs/${id}`).then(setOpen).catch(fail);

  useEffect(() => {
    load();
    // a new call while this page is open: the call card changes the address, the number is typed in again
    const onHash = () => {
      const p = phoneFromAddress();
      if (!p) return;
      // another caller: nothing of the previous one stays on the form (his name would be saved to the new client)
      setPhone(p);
      setName('');
      setOpen(null);
      setDone(null);
      setError(null);
    };
    window.addEventListener('hashchange', onHash);
    const timer = window.setInterval(load, 15_000);
    return () => {
      window.removeEventListener('hashchange', onHash);
      window.clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setDone(null);
    if (!category) return setError(t('Выберите услугу', 'Xizmatni tanlang'));
    setBusy(true);
    try {
      const res = await api.post<{ id: string; price: string | null }>('/market/admin/jobs', {
        phone,
        ...(name.trim() ? { name: name.trim() } : {}),
        kind: freight ? 'YUK' : 'USTA',
        category,
        description: description.trim(),
        address: address.trim(),
        ...(freight && category !== 'loaders' && toAddress.trim() ? { toAddress: toAddress.trim() } : {}),
        ...(freight ? { loaders: Math.max(0, Math.min(10, Math.round(loaders) || 0)) } : {}),
        ...(at ? { scheduledAt: new Date(at).toISOString() } : {}),
      });
      setDone(t('Заявка отправлена исполнителям. Ответы появятся ниже.', 'Ariza ijrochilarga yuborildi. Javoblar pastda chiqadi.'));
      setName('');
      setDescription('');
      setAddress('');
      setToAddress('');
      setLoaders(0);
      setAt('');
      await load();
      show(res.id);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  async function choose(offerId: string) {
    if (!open) return;
    try {
      await api.post(`/market/admin/jobs/${open.id}/choose`, { offerId });
      await show(open.id);
      load();
    } catch (err) {
      fail(err);
    }
  }

  async function cancel(job: Job) {
    if (!window.confirm(t('Отменить эту заявку?', 'Bu arizani bekor qilasizmi?'))) return;
    try {
      await api.post(`/market/admin/jobs/${job.id}/cancel`);
      if (open?.id === job.id) setOpen(null);
      load();
    } catch (err) {
      fail(err);
    }
  }

  const label = (key: string) => (CATS[key] ? t(...CATS[key]) : key);
  const group = (title: string, keys: string[]) => (
    <optgroup label={title}>
      {keys.map((k) => (
        <option key={k} value={k}>
          {label(k)}
        </option>
      ))}
    </optgroup>
  );

  return (
    <>
      <h1>{t('Заявки на услуги', 'Xizmat arizalari')}</h1>
      <p className="muted">
        {t(
          'Клиент позвонил: запишите, что ему нужно. Заявка уйдёт исполнителям в Tarvuz Pro. Когда они назовут цену, выберите исполнителя и сообщите клиенту его имя и телефон.',
          'Mijoz qo‘ng‘iroq qildi: unga nima kerakligini yozing. Ariza Tarvuz Pro’dagi ijrochilarga boradi. Ular narx aytgach, ijrochini tanlang va mijozga uning ismi va telefonini ayting.',
        )}
      </p>
      {error && <p className="error">{error}</p>}
      {done && <p className="ok">{done}</p>}
      <form onSubmit={save} className="card form">
        <div className="row wrap" style={{ alignItems: 'flex-end', gap: 12 }}>
          <label>
            {t('Телефон клиента', 'Mijoz telefoni')}
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+998 90 123 45 67" inputMode="tel" required />
          </label>
          <label>
            {t('Имя (если назвал)', 'Ismi (aytgan bo‘lsa)')}
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
          </label>
          <label>
            {t('Услуга', 'Xizmat')}
            <select value={category} onChange={(e) => setCategory(e.target.value)} required>
              <option value="">{t('Выберите', 'Tanlang')}</option>
              {group(t('Особые', 'Maxsus'), SPECIAL)}
              {group(t(...KINDS.USTA), MASTERS)}
              {group(t(...KINDS.YUK), FREIGHT)}
            </select>
          </label>
        </div>
        <label>
          {t('Что нужно', 'Nima kerak')}
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} minLength={3} maxLength={1500} rows={3} required />
        </label>
        <div className="row wrap" style={{ alignItems: 'flex-end', gap: 12 }}>
          <label style={{ flex: 1, minWidth: 220 }}>
            {freight ? t('Откуда', 'Qayerdan') : t('Адрес', 'Manzil')}
            <input value={address} onChange={(e) => setAddress(e.target.value)} minLength={3} maxLength={200} required />
          </label>
          {freight && category !== 'loaders' && (
            <label style={{ flex: 1, minWidth: 220 }}>
              {t('Куда', 'Qayerga')}
              <input value={toAddress} onChange={(e) => setToAddress(e.target.value)} maxLength={200} required />
            </label>
          )}
        </div>
        <div className="row wrap" style={{ alignItems: 'flex-end', gap: 12 }}>
          {freight && (
            <label>
              {t('Грузчики', 'Yukchilar')}
              <input type="number" min={0} max={10} value={loaders} onChange={(e) => setLoaders(Number(e.target.value))} />
            </label>
          )}
          <label>
            {t('Когда (пусто = как можно скорее)', 'Qachon (bo‘sh = iloji boricha tezroq)')}
            <input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} />
          </label>
        </div>
        <button className="primary" disabled={busy}>
          {t('Отправить исполнителям', 'Ijrochilarga yuborish')}
        </button>
      </form>

      {open && (
        <div className="card" style={{ margin: '14px 0' }}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <strong>{`${label(open.category)} · ${open.client?.phone ?? '—'}${open.client?.name ? ` · ${open.client.name}` : ''}`}</strong>
            <button className="link" onClick={() => setOpen(null)}>
              {t('Закрыть', 'Yopish')}
            </button>
          </div>
          <div className="pre" style={{ marginTop: 6 }}>{open.description}</div>
          <div className="muted">{open.toAddress ? `${open.address} → ${open.toAddress}` : open.address}</div>
          {open.executor ? (
            <p className="ok">
              {t('Исполнитель', 'Ijrochi')}: {open.executor.name}
              {open.executor.phone ? ` · ${open.executor.phone}` : ''} · {money(open.price)}
            </p>
          ) : open.price != null ? (
            <p className="muted">{t('Цена по тарифу. Заказ возьмёт первый свободный водитель.', 'Narx tarif bo‘yicha. Buyurtmani birinchi bo‘sh haydovchi oladi.')} {money(open.price)}</p>
          ) : open.offers.length === 0 ? (
            <p className="muted">{t('Пока никто не ответил. Страница обновится сама.', 'Hozircha hech kim javob bermadi. Sahifa o‘zi yangilanadi.')}</p>
          ) : (
            <div className="scroll" style={{ marginTop: 10 }}>
              <table>
                <tbody>
                  {open.offers.map((o) => (
                    <tr key={o.id}>
                      <td className="price">{money(o.price)}</td>
                      <td>
                        {o.executor?.name ?? '—'}
                        {o.executor?.ratingCount ? ` · ★ ${o.executor.rating}` : ''}
                      </td>
                      <td>{o.executor?.phone ? <a href={`tel:${o.executor.phone}`}>{o.executor.phone}</a> : '—'}</td>
                      <td>{o.note}</td>
                      <td className="right">
                        <button className="primary" onClick={() => choose(o.id)}>
                          {t('Выбрать', 'Tanlash')}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <h2 style={{ marginTop: 24 }}>{t('Идут сейчас', 'Hozir faol')}</h2>
      {jobs?.length === 0 && <p className="muted">{t('Сейчас заявок нет.', 'Hozir ariza yo‘q.')}</p>}
      {!!jobs?.length && (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>{t('Когда', 'Qachon')}</th>
                <th>{t('Услуга', 'Xizmat')}</th>
                <th>{t('Что нужно', 'Nima kerak')}</th>
                <th>{t('Адрес', 'Manzil')}</th>
                <th>{t('Клиент', 'Mijoz')}</th>
                <th>{t('Состояние', 'Holati')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {jobs.map((j) => (
                <tr key={j.id}>
                  <td>{when(j.createdAt)}</td>
                  <td>{label(j.category)}</td>
                  <td>{j.description}</td>
                  <td>{j.toAddress ? `${j.address} → ${j.toAddress}` : j.address}</td>
                  <td>{j.client?.phone ?? '—'}</td>
                  <td>
                    {j.status === 'ASSIGNED' ? (
                      <span className="badge green">{t('Исполнитель выбран', 'Ijrochi tanlangan')}</span>
                    ) : j.status === 'EXPIRED' ? (
                      <span className="badge red">{t('Срок истёк', 'Muddati o‘tgan')}</span>
                    ) : j.price != null ? (
                      <span className="badge">{t('Ждёт водителя', 'Haydovchini kutmoqda')}</span>
                    ) : (
                      <span className={j.offerCount ? 'badge green' : 'badge red'}>{`${t('Ответов', 'Javoblar')}: ${j.offerCount}`}</span>
                    )}
                  </td>
                  <td className="right">
                    <button className="link" onClick={() => show(j.id)}>
                      {t('Открыть', 'Ochish')}
                    </button>{' '}
                    <button className="link" onClick={() => cancel(j)}>
                      {t('Отменить', 'Bekor qilish')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
