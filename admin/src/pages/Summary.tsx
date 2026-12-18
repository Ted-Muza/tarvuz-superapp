import { useEffect, useState } from 'react';
import { api } from '../api';
import { useT } from '../i18n';

type Numbers = { pendingPosts: number; openReports: number; publishedListings: number; publishedNews: number; places: number; clients: number; pendingExecutors?: number; executors?: number; unansweredJobs?: number; pendingComments?: number };

/** The first page: what waits for staff right now, and how much there is in the app. */
export default function Summary() {
  const t = useT();
  const [n, setN] = useState<Numbers | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<Numbers>('/superapp/admin/summary')
      .then(setN)
      .catch((e) => setError(e.message));
  }, []);

  const tiles: [string, number | undefined, boolean, string?][] = [
    [t('Ждут проверки', 'Tekshiruvni kutmoqda'), n?.pendingPosts, (n?.pendingPosts ?? 0) > 0, '#/board'],
    [t('Жалобы на опубликованное', 'Chiqarilganlarga shikoyatlar'), n?.openReports, (n?.openReports ?? 0) > 0, '#/board'],
    [t('Исполнители ждут проверки', 'Tekshiruvdagi ijrochilar'), n?.pendingExecutors, (n?.pendingExecutors ?? 0) > 0, '#/executors'],
    [t('Заявки без ответа', 'Javobsiz buyurtmalar'), n?.unansweredJobs, (n?.unansweredJobs ?? 0) > 0, '#/executors'],
    [t('Отзывы о местах на проверке', 'Tekshiruvdagi fikrlar'), n?.pendingComments, (n?.pendingComments ?? 0) > 0, '#/comments'],
    [t('Исполнителей работает', 'Ishlayotgan ijrochilar'), n?.executors, false, '#/executors'],
    [t('Объявлений в ленте', 'Lentadagi e’lonlar'), n?.publishedListings, false],
    [t('Новостей в ленте', 'Lentadagi yangiliklar'), n?.publishedNews, false],
    [t('Мест в справочнике', 'Ma’lumotnomadagi joylar'), n?.places, false, '#/places'],
    [t('Клиентов', 'Mijozlar'), n?.clients, false],
  ];

  return (
    <>
      <h1>{t('Сводка', 'Umumiy')}</h1>
      {error && <p className="error">{error}</p>}
      <div className="tiles">
        {tiles.map(([label, value, hot, href]) => {
          const body = (
            <>
              <div className="tile-n">{value ?? '—'}</div>
              <div className="tile-l">{label}</div>
            </>
          );
          return href ? (
            <a key={label} href={href} className={`tile ${hot ? 'hot' : ''}`}>
              {body}
            </a>
          ) : (
            <div key={label} className="tile">
              {body}
            </div>
          );
        })}
      </div>
    </>
  );
}
