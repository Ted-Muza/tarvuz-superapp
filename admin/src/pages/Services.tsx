import { useEffect, useState } from 'react';
import { api, cities, City } from '../api';
import { useT } from '../i18n';

type State = 'LIVE' | 'SOON' | 'HIDDEN';
type Data = { kinds: string[]; defaults: Record<string, State>; rules: { kind: string; cityId: string; state: State }[] };

const NAMES: Record<string, [string, string]> = {
  taxi: ['Такси', 'Taksi'],
  delivery: ['Доставка', 'Yetkazish'],
  places: ['Места', 'Joylar'],
  elonlar: ['Объявления', 'E’lonlar'],
  yangiliklar: ['Новости района', 'Tuman yangiliklari'],
  usta: ['Мастер', 'Usta'],
  yuk: ['Грузовые', 'Yuk tashish'],
  texnika: ['Спецтехника', 'Maxsus texnika'],
  shaharlararo: ['Межгород', 'Shaharlararo'],
  qorbobo: ['Дед Мороз (сезонная)', 'Qorbobo (mavsumiy)'],
  hushyor: ['Трезвый водитель', 'Hushyor haydovchi'],
  quvvat: ['Прикурить авто', 'Mashinani o‘t oldirish'],
};

/**
 * What the app's home screen shows, per city: works / "coming soon" / hidden. A city's own setting wins over the one
 * for every city.
 */
export default function Services() {
  const t = useT();
  const [data, setData] = useState<Data | null>(null);
  const [cityList, setCityList] = useState<City[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = () =>
    api
      .get<Data>('/superapp/admin/services')
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((e) => setError(e.message));
  useEffect(() => {
    load();
    cities().then(setCityList);
  }, []);

  const label = (s: State) => (s === 'LIVE' ? t('Работает', 'Ishlaydi') : s === 'SOON' ? t('Скоро', 'Tez kunda') : t('Скрыто', 'Yashirilgan'));

  async function set(kind: string, cityId: string, state: string) {
    try {
      await api.put('/superapp/admin/services', { kind, ...(cityId ? { cityId } : {}), state });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
    }
  }

  if (!data) return error ? <p className="error">{error}</p> : <p className="muted">{t('Загрузка…', 'Yuklanmoqda…')}</p>;
  const rule = (kind: string, cityId: string) => data.rules.find((r) => r.kind === kind && r.cityId === cityId)?.state;
  const columns: [string, string][] = [['', t('Все города', 'Barcha shaharlar')], ...cityList.map((c): [string, string] => [c.id, c.name])];

  return (
    <>
      <h1>{t('Услуги на главной', 'Bosh sahifa xizmatlari')}</h1>
      <p className="muted">
        {t('Настройка города важнее настройки «Все города». Изменение видно в приложении в течение минуты, обновлять приложение не нужно. Такси, доставка и места показываются только в состоянии «Работает».', 'Shahar sozlamasi «Barcha shaharlar»dan ustun. O‘zgarish ilovada bir daqiqa ichida ko‘rinadi, ilovani yangilash shart emas. Taksi, yetkazish va joylar faqat «Ishlaydi» holatida ko‘rinadi.')}
      </p>
      {error && <p className="error">{error}</p>}
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>{t('Услуга', 'Xizmat')}</th>
              {columns.map(([id, name]) => (
                <th key={id}>{name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.kinds.map((kind) => (
              <tr key={kind}>
                <td>{NAMES[kind] ? t(...NAMES[kind]) : kind}</td>
                {columns.map(([cityId]) => {
                  const own = rule(kind, cityId);
                  const inherited = cityId ? (rule(kind, '') ?? data.defaults[kind]) : data.defaults[kind];
                  return (
                    <td key={cityId}>
                      <select className={`state ${own ?? 'none'}`} value={own ?? 'DEFAULT'} onChange={(e) => set(kind, cityId, e.target.value)}>
                        <option value="DEFAULT">
                          {cityId ? t('Как везде', 'Hamma joydagidek') : t('По умолчанию', 'Standart')}: {label(inherited)}
                        </option>
                        <option value="LIVE">{label('LIVE')}</option>
                        <option value="SOON">{label('SOON')}</option>
                        <option value="HIDDEN">{label('HIDDEN')}</option>
                      </select>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
