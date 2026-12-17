import { useEffect, useState } from 'react';
import { api, cities, City } from '../api';
import { useT } from '../i18n';
import { CATS, FREIGHT, money } from '../market';

type Tariff = { id: string; category: string; cityId: string; base: string; perKm: string; loaderFee: string };

/**
 * Freight prices. With a tariff, the client sees the price before ordering (start + per km by road + per loader) and
 * the first free driver takes the order. Without one, drivers offer their own price. A city's tariff wins over the common one.
 */
export default function Tariffs() {
  const t = useT();
  const [list, setList] = useState<Tariff[]>([]);
  const [cityList, setCityList] = useState<City[]>([]);
  const [category, setCategory] = useState('damas');
  const [cityId, setCityId] = useState('');
  const [base, setBase] = useState('');
  const [perKm, setPerKm] = useState('');
  const [loaderFee, setLoaderFee] = useState('');
  const [error, setError] = useState<string | null>(null);
  const fail = (e: unknown) => setError(e instanceof Error ? e.message : 'Error');

  const load = () =>
    api
      .get<Tariff[]>('/market/admin/tariffs')
      .then((l) => {
        setList(l);
        setError(null);
      })
      .catch(fail);
  useEffect(() => {
    load();
    cities().then(setCityList);
  }, []);

  const cityName = (id: string) => (id ? (cityList.find((c) => c.id === id)?.name ?? id) : t('Все города', 'Barcha shaharlar'));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.put('/market/admin/tariffs', { category, ...(cityId ? { cityId } : {}), base: Number(base), perKm: Number(perKm), loaderFee: Number(loaderFee || 0) });
      setBase('');
      setPerKm('');
      setLoaderFee('');
      load();
    } catch (err) {
      fail(err);
    }
  }

  async function remove(x: Tariff) {
    if (!window.confirm(t('Удалить тариф? Цену снова будут предлагать водители.', 'Tarif o‘chirilsinmi? Narxni yana haydovchilar taklif qiladi.'))) return;
    try {
      await api.delete(`/market/admin/tariffs?category=${x.category}&cityId=${encodeURIComponent(x.cityId)}`);
      load();
    } catch (err) {
      fail(err);
    }
  }

  const edit = (x: Tariff) => {
    setCategory(x.category);
    setCityId(x.cityId);
    setBase(String(Number(x.base)));
    setPerKm(String(Number(x.perKm)));
    setLoaderFee(String(Number(x.loaderFee)));
  };

  return (
    <>
      <h1>{t('Тарифы на грузовые', 'Yuk tashish tariflari')}</h1>
      <p className="muted">
        {t(
          'Цена = подача + километры по дороге × цена за км + грузчики × цена грузчика. Пока тарифа нет, цену клиенту предлагают сами водители.',
          'Narx = boshlang‘ich + yo‘l bo‘yicha km × km narxi + yukchilar × yukchi narxi. Tarif bo‘lmasa, narxni haydovchilar o‘zi taklif qiladi.',
        )}
      </p>
      {error && <p className="error">{error}</p>}
      <form onSubmit={save} className="card form">
        <div className="row" style={{ flexWrap: 'wrap', alignItems: 'flex-end', gap: 12 }}>
          <label>
            {t('Машина', 'Mashina')}
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {FREIGHT.map((k) => (
                <option key={k} value={k}>
                  {t(...CATS[k])}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t('Город', 'Shahar')}
            <select value={cityId} onChange={(e) => setCityId(e.target.value)}>
              <option value="">{t('Все города', 'Barcha shaharlar')}</option>
              {cityList.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t('Подача, сум', 'Boshlang‘ich, so‘m')}
            <input type="number" min={0} step={1000} value={base} onChange={(e) => setBase(e.target.value)} required />
          </label>
          <label>
            {t('За км, сум', 'Km uchun, so‘m')}
            <input type="number" min={0} step={100} value={perKm} onChange={(e) => setPerKm(e.target.value)} required />
          </label>
          <label>
            {t('Грузчик, сум', 'Yukchi, so‘m')}
            <input type="number" min={0} step={1000} value={loaderFee} onChange={(e) => setLoaderFee(e.target.value)} />
          </label>
        </div>
        <button className="primary">{t('Сохранить тариф', 'Tarifni saqlash')}</button>
      </form>

      {list.length === 0 ? (
        <p className="muted">{t('Тарифов пока нет: цену во всех заявках предлагают водители.', 'Hozircha tarif yo‘q: barcha buyurtmalarda narxni haydovchilar taklif qiladi.')}</p>
      ) : (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>{t('Машина', 'Mashina')}</th>
                <th>{t('Город', 'Shahar')}</th>
                <th>{t('Подача', 'Boshlang‘ich')}</th>
                <th>{t('За км', 'Km uchun')}</th>
                <th>{t('Грузчик', 'Yukchi')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.map((x) => (
                <tr key={x.id}>
                  <td>{CATS[x.category] ? t(...CATS[x.category]) : x.category}</td>
                  <td>{cityName(x.cityId)}</td>
                  <td>{money(x.base)}</td>
                  <td>{money(x.perKm)}</td>
                  <td>{money(x.loaderFee)}</td>
                  <td>
                    <button className="link" onClick={() => edit(x)}>
                      {t('Изменить', 'O‘zgartirish')}
                    </button>{' '}
                    <button className="link" onClick={() => remove(x)}>
                      {t('Удалить', 'O‘chirish')}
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
