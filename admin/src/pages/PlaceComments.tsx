import { useEffect, useState } from 'react';
import { api } from '../api';
import { useT } from '../i18n';

type Status = 'PENDING' | 'PUBLISHED' | 'REJECTED';
type Row = { id: string; text: string; rating: number | null; status: Status; updatedAt: string; placeId: string; placeName: string | null; authorName: string | null; authorPhone: string | null };

/**
 * What clients wrote about the town's places. Nobody else sees a comment until it is approved here: a place is
 * somebody's shop or clinic. Reject insults, advertising and what cannot be checked ("they steal") — not plain criticism.
 */
export default function PlaceComments() {
  const t = useT();
  const [status, setStatus] = useState<Status>('PENDING');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const fail = (e: unknown) => setError(e instanceof Error ? e.message : 'Error');

  const load = () => {
    api
      .get<Row[]>(`/places/comments/admin?status=${status}`)
      .then((l) => {
        setRows(l);
        setError(null);
      })
      .catch(fail);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(load, [status]);

  async function act(id: string, fn: () => Promise<unknown>) {
    setBusy(id);
    try {
      await fn();
      load();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  }

  const tabs: [Status, string][] = [
    ['PENDING', t('На проверке', 'Tekshiruvda')],
    ['PUBLISHED', t('Опубликованы', 'Chop etilgan')],
    ['REJECTED', t('Отклонены', 'Rad etilgan')],
  ];

  return (
    <>
      <h1>{t('Отзывы о местах', 'Joylar haqida fikrlar')}</h1>
      <p className="muted">
        {t(
          'Отзыв виден всем только после одобрения. Отклоняйте оскорбления, рекламу и обвинения, которые нельзя проверить; обычную критику оставляйте.',
          'Fikr faqat tasdiqlangach hammaga ko‘rinadi. Haqorat, reklama va tekshirib bo‘lmaydigan ayblovlarni rad eting; oddiy tanqidni qoldiring.',
        )}
      </p>
      <div className="tabs">
        {tabs.map(([key, label]) => (
          <button key={key} className={status === key ? 'tab on' : 'tab'} onClick={() => setStatus(key)}>
            {label}
          </button>
        ))}
      </div>
      {error && <p className="error">{error}</p>}
      {rows?.length === 0 && <p className="muted">{t('Пусто.', 'Bo‘sh.')}</p>}
      <div className="grid">
        {rows?.map((r) => (
          <div key={r.id} className="card">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <strong>{r.placeName ?? '—'}</strong>
              {r.rating != null && <span className="badge green">{'★'.repeat(r.rating)}</span>}
            </div>
            <div style={{ marginTop: 8, whiteSpace: 'pre-wrap' }}>{r.text}</div>
            <div className="muted" style={{ marginTop: 8 }}>
              {r.authorName ?? t('Клиент', 'Mijoz')}
              {r.authorPhone ? ` · ${r.authorPhone}` : ''} · {new Date(r.updatedAt).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
            </div>
            <div className="row actions">
              {r.status !== 'PUBLISHED' && (
                <button className="primary" disabled={busy === r.id} onClick={() => act(r.id, () => api.patch(`/places/comments/${r.id}`, { status: 'PUBLISHED' }))}>
                  {t('Одобрить', 'Tasdiqlash')}
                </button>
              )}
              {r.status !== 'REJECTED' && (
                <button disabled={busy === r.id} onClick={() => act(r.id, () => api.patch(`/places/comments/${r.id}`, { status: 'REJECTED' }))}>
                  {r.status === 'PUBLISHED' ? t('Снять', 'Olib tashlash') : t('Отклонить', 'Rad etish')}
                </button>
              )}
              <button
                className="danger"
                disabled={busy === r.id}
                onClick={() => window.confirm(t('Удалить отзыв совсем?', 'Fikr butunlay o‘chirilsinmi?')) && act(r.id, () => api.delete(`/places/comments/${r.id}`))}
              >
                {t('Удалить', 'O‘chirish')}
              </button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
