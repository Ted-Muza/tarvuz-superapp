# Админка суперапп Tarvuz

Отдельный сайт для людей, которые ведут суперапп: **admin.tarvuztaxi.uz**. Сервер у него общий с Tarvuz Go
(`api.tarvuzgo.uz`), но логины свои: войти может только рабочее место с правом `superapp.manage`
(роль `superapp_admin`). Сотрудник Tarvuz Go без этого права сюда не попадёт.

| Раздел | Что делает | Право |
|---|---|---|
| Сводка | Сколько записей ждёт проверки, жалобы, объявления, новости, места, клиенты | `superapp.manage` |
| Объявления и новости | Публикация и отклонение записей клиентов, свои новости | `board.manage` |
| Места | Справочник мест города: добавить (точка на карте), выключить, удалить, загрузить из OpenStreetMap | `places.manage` |
| Услуги на главной | Что показывает главная приложения в каждом городе: работает / скоро / скрыто | `superapp.manage` |

## Запуск у себя

```
cd admin
npm install
npm run dev
```

Адрес сервера: переменная `VITE_API_URL` (по умолчанию `https://api.tarvuzgo.uz/api/v1`).

## Как выложить на admin.tarvuztaxi.uz (Cloudflare Pages)

Сайт статический, сервер для него не нужен. Домен tarvuztaxi.uz уже в Cloudflare.

1. Cloudflare → Workers & Pages → Create → Pages → Connect to Git → репозиторий `Ted-Muza/tarvuz-superapp`.
2. Настройки сборки:
   - Production branch: `stage-1` (или `main`, когда появится)
   - Root directory: `admin`
   - Build command: `npm ci && npm run build`
   - Build output directory: `dist`
3. После первой сборки: Custom domains → `admin.tarvuztaxi.uz`.

## Что нужно на сервере Tarvuz Go

1. Слить PR `delivery-platform #113` (модули `board` и `superapp`).
2. Если на сервере задан `CORS_ALLOWED_ORIGINS`, добавить в него `https://admin.tarvuztaxi.uz` и перезапустить API.
   Без этого браузер не пустит запросы с нового адреса.
3. Создать логин: `admin.tarvuzgo.uz` → Сотрудники → новое рабочее место с ролью `superapp_admin`
   (роль создаётся сама при первом запуске сервера после слияния).
