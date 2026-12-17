import L from 'leaflet';
import { useEffect, useRef, useState } from 'react';
import { api, cities, City } from '../api';
import { useT } from '../i18n';

type Place = { id: string; name: string; note: string | null; latitude: number; longitude: number; cityId: string | null; isActive: boolean; source: string | null; city?: { name: string } | null };
type Job = { state: 'idle' | 'running' | 'done' | 'failed'; result?: unknown; error?: string };

/** The places of the town that the app's search finds ("Joylar"): add, switch off, delete, load the public ones from OpenStreetMap. */
export default function Places() {
  const t = useT();
  const [cityList, setCityList] = useState<City[]>([]);
  const [cityId, setCityId] = useState('');
  const [q, setQ] = useState('');
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [job, setJob] = useState<Job | null>(null);
  const [adding, setAdding] = useState(false);

  const fail = (e: unknown) => setError(e instanceof Error ? e.message : 'Error');
  const load = () => {
    const params = [cityId && `cityId=${cityId}`, q.trim() && `q=${encodeURIComponent(q.trim())}`].filter(Boolean).join('&');
    api
      .get<Place[]>(`/places/admin${params ? `?${params}` : ''}`)
      .then((list) => {
        setPlaces(list);
        setError(null);
      })
      .catch(fail);
  };

  useEffect(() => {
    cities().then(setCityList);
    api.get<Job>('/places/import-osm').then(setJob).catch(() => {});
  }, []);
  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cityId, q]);
  // while a load from the map is running, ask how it goes; when it ends, show the new places
  useEffect(() => {
    if (job?.state !== 'running') return;
    const timer = setInterval(() => {
      api
        .get<Job>('/places/import-osm')
        .then((j) => {
          setJob(j);
          if (j.state !== 'running') load();
        })
        .catch(() => {});
    }, 3000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job?.state]);

  async function importOsm() {
    if (!cityId) return setError(t('Сначала выберите город', 'Avval shaharni tanlang'));
    try {
      setJob(await api.post<Job>('/places/import-osm', { cityId }));
    } catch (e) {
      fail(e);
    }
  }

  async function toggle(p: Place) {
    try {
      await api.patch(`/places/${p.id}`, { isActive: !p.isActive });
      load();
    } catch (e) {
      fail(e);
    }
  }

  async function remove(p: Place) {
    if (!window.confirm(`${t('Удалить', 'O‘chirilsinmi')}: ${p.name}?`)) return;
    try {
      await api.delete(`/places/${p.id}`);
      load();
    } catch (e) {
      fail(e);
    }
  }

  const city = cityList.find((c) => c.id === cityId);

  return (
    <>
      <div className="head">
        <h1>{t('Места', 'Joylar')}</h1>
        <div className="row">
          <button onClick={importOsm} disabled={job?.state === 'running'}>
            {job?.state === 'running' ? t('Загружается…', 'Yuklanmoqda…') : t('Загрузить из карты', 'Xaritadan yuklash')}
          </button>
          <button className="primary" onClick={() => setAdding((v) => !v)}>
            {t('Добавить место', 'Joy qo‘shish')}
          </button>
        </div>
      </div>
      <p className="muted">
        {t('Эти места находит поиск в приложении; нажатие вызывает такси туда. «Загрузить из карты» добавляет школы, аптеки, банки и мечети города из OpenStreetMap.', 'Bu joylarni ilovadagi qidiruv topadi; bosilganda o‘sha yerga taksi chaqiriladi. «Xaritadan yuklash» shaharning maktab, dorixona, bank va masjidlarini OpenStreetMap’dan qo‘shadi.')}
      </p>
      {job?.state === 'failed' && <p className="error">{t('Загрузка не удалась', 'Yuklash amalga oshmadi')}: {job.error}</p>}
      {job?.state === 'done' && <p className="ok">{t('Загрузка из карты завершена', 'Xaritadan yuklash tugadi')}</p>}

      <div className="row filters">
        <select value={cityId} onChange={(e) => setCityId(e.target.value)}>
          <option value="">{t('Все города', 'Barcha shaharlar')}</option>
          {cityList.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <input placeholder={t('Поиск по названию', 'Nomi bo‘yicha qidirish')} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {adding && (
        <AddPlace
          city={city}
          onDone={() => {
            setAdding(false);
            load();
          }}
          onError={fail}
        />
      )}
      {error && <p className="error">{error}</p>}
      {!places && !error && <p className="muted">{t('Загрузка…', 'Yuklanmoqda…')}</p>}
      {places?.length === 0 && <p className="muted empty">{t('Мест нет. Выберите город и нажмите «Загрузить из карты».', 'Joylar yo‘q. Shaharni tanlab, «Xaritadan yuklash»ni bosing.')}</p>}

      {!!places?.length && (
        <table>
          <thead>
            <tr>
              <th>{t('Название', 'Nomi')}</th>
              <th>{t('Пояснение', 'Izoh')}</th>
              <th>{t('Город', 'Shahar')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {places.map((p) => (
              <tr key={p.id} className={p.isActive ? '' : 'off'}>
                <td>
                  {p.name} {p.source === 'osm' && <span className="badge">OSM</span>}
                </td>
                <td className="muted">{p.note}</td>
                <td className="muted">{p.city?.name}</td>
                <td className="right">
                  <button onClick={() => toggle(p)}>{p.isActive ? t('Выключить', 'O‘chirib qo‘yish') : t('Включить', 'Yoqish')}</button>
                  <button className="danger" onClick={() => remove(p)}>
                    {t('Удалить', 'O‘chirish')}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

/** A new place: its name, what makes it recognisable, and its point — set by a click on the map. */
function AddPlace({ city, onDone, onError }: { city?: City; onDone: () => void; onError: (e: unknown) => void }) {
  const t = useT();
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [point, setPoint] = useState<[number, number] | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!box.current) return;
    // Bo‘ka when no city is chosen
    const centre: [number, number] = [city?.centerLat ?? 40.811, city?.centerLng ?? 69.198];
    const map = L.map(box.current).setView(centre, city?.zoom ?? 14);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
    let dot: L.CircleMarker | null = null;
    map.on('click', (e: L.LeafletMouseEvent) => {
      setPoint([e.latlng.lat, e.latlng.lng]);
      dot?.remove();
      dot = L.circleMarker(e.latlng, { radius: 9, color: '#e8194b', fillColor: '#e8194b', fillOpacity: 0.9 }).addTo(map);
    });
    return () => {
      map.remove();
    };
  }, [city]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!point) return onError(new Error(t('Нажмите на карту, чтобы указать точку', 'Nuqtani ko‘rsatish uchun xaritani bosing')));
    try {
      await api.post('/places', { name: name.trim(), note: note.trim() || null, latitude: point[0], longitude: point[1], ...(city ? { cityId: city.id } : {}) });
      onDone();
    } catch (err) {
      onError(err);
    }
  }

  return (
    <form onSubmit={save} className="card form">
      <label>
        {t('Название', 'Nomi')}
        <input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={120} />
      </label>
      <label>
        {t('Пояснение (как узнать место)', 'Izoh (joyni qanday tanish mumkin)')}
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
      </label>
      <div className="map" ref={box} />
      <p className="muted small">{point ? `${point[0].toFixed(5)}, ${point[1].toFixed(5)}` : t('Нажмите на карту, чтобы указать точку', 'Nuqtani ko‘rsatish uchun xaritani bosing')}</p>
      <button className="primary">{t('Сохранить', 'Saqlash')}</button>
    </form>
  );
}
