import { useEffect, useState } from 'react';
import { api, cities, City } from '../api';
import { useT } from '../i18n';
import { CATS, FREIGHT, money, SPECIAL } from '../market';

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

  // ── the price of a visit: Father Frost, a sober driver, a jump start ──
  const [service, setService] = useState(SPECIAL[0]);
  const [serviceCity, setServiceCity] = useState('');
  const [servicePrice, setServicePrice] = useState('');
  const [saved, setSaved] = useState<string | null>(null);
  const freightList = list.filter((x) => !SPECIAL.includes(x.category));
  const serviceList = list.filter((x) => SPECIAL.includes(x.category));

  async function savePrice(e: React.FormEvent) {
    e.preventDefault();
    setSaved(null);
    try {
      await api.put('/market/admin/tariffs', { category: service, ...(serviceCity ? { cityId: serviceCity } : {}), base: Number(servicePrice), perKm: 0 });
      setSaved(t(`Цена сохранена: ${t(...CATS[service])} — ${money(servicePrice)}. Клиент увидит её в приложении сразу.`, `Narx saqlandi: ${t(...CATS[service])} — ${money(servicePrice)}. Mijoz uni ilovada darhol ko‘radi.`));
      setServicePrice('');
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
      <h1>{t('Цены услуг', 'Xizmat narxlari')}</h1>
      <p className="muted">
        {t(
          'Цена одного визита: Дед Мороз, трезвый водитель, прикурить авто. Клиент видит её в приложении до заказа, заявку берёт первый свободный исполнитель. Если цены нет, исполнители сами предлагают цену, а клиент выбирает.',
          'Bir tashrif narxi: Qorbobo, hushyor haydovchi, mashinani o‘t oldirish. Mijoz uni ilovada buyurtmadan oldin ko‘radi, arizani birinchi bo‘sh ijrochi oladi. Narx bo‘lmasa, ijrochilar o‘zi narx taklif qiladi, mijoz tanlaydi.',
        )}
      </p>
      {saved && <p className="ok">{saved}</p>}
      <form onSubmit={savePrice} className="card form">
        <div className="row" style={{ flexWrap: 'wrap', alignItems: 'flex-end', gap: 12 }}>
          <label>
            {t('Услуга', 'Xizmat')}
            <select value={service} onChange={(e) => setService(e.target.value)}>
              {SPECIAL.map((k) => (
                <option key={k} value={k}>
                  {t(...CATS[k])}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t('Город', 'Shahar')}
            <select value={serviceCity} onChange={(e) => setServiceCity(e.target.value)}>
              <option value="">{t('Все города', 'Barcha shaharlar')}</option>
              {cityList.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t('Цена визита, сум', 'Tashrif narxi, so‘m')}
            <input type="number" min={1000} step={1000} value={servicePrice} onChange={(e) => setServicePrice(e.target.value)} required />
          </label>
        </div>
        <button className="primary">{t('Сохранить цену', 'Narxni saqlash')}</button>
      </form>
      {serviceList.length > 0 && (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>{t('Услуга', 'Xizmat')}</th>
                <th>{t('Город', 'Shahar')}</th>
                <th>{t('Цена визита', 'Tashrif narxi')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {serviceList.map((x) => (
                <tr key={x.id}>
                  <td>{CATS[x.category] ? t(...CATS[x.category]) : x.category}</td>
                  <td>{cityName(x.cityId)}</td>
                  <td className="price">{money(x.base)}</td>
                  <td>
                    <button
                      className="link"
                      onClick={() => {
                        setService(x.category);
                        setServiceCity(x.cityId);
                        setServicePrice(String(Number(x.base)));
                      }}
                    >
                      {t('Изменить', 'O‘zgartirish')}
                    </button>{' '}
                    <button className="link" onClick={() => remove(x)}>
                      {t('Убрать цену', 'Narxni olib tashlash')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h1 style={{ marginTop: 32 }}>{t('Тарифы на грузовые', 'Yuk tashish tariflari')}</h1>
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

      {freightList.length === 0 ? (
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
              {freightList.map((x) => (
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
