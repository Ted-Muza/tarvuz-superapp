# Tarvuz — суперапп

Одно приложение для клиента: такси, доставка и услуги (мастера, грузовые, спецтехника, межгород, объявления).

```
Суперапп Tarvuz (client/, Expo)
 ├─ вход по СМС, профиль ─────────→ бэкенд Tarvuz Go (api.tarvuzgo.uz)   ← общий аккаунт клиента
 ├─ Yetkazib berish (доставка) ───→ экраны Tarvuz Go внутри суперапп → бэкенд Tarvuz Go
 ├─ Taksi ────────────────────────→ посредник Tarvuz Taxi (mmm.tarvuztaxi.uz) → Такси-Мастер
 └─ Usta, Yuk, Texnika, … ────────→ этап 2: модуль услуг в бэкенде Tarvuz Go (docs/services.md)
```

- Такси остаётся в Такси-Мастере: операторы, TMDriver и отдельное приложение Tarvuz Taxi не меняются.
- Клиент входит один раз, по номеру телефона через Tarvuz Go. Сессию такси приложение получает обменом
  сессии Tarvuz Go: `POST /api/login/tarvuz` у посредника такси (см. `docs/taxi-bridge.md`).
- Отдельные приложения Tarvuz Go и Tarvuz Taxi продолжают работать как есть.
- Доставка — это клиент Tarvuz Go (`delivery-platform/mobile/client-native`), перенесённый в суперапп:
  код в `client/src/go/` (библиотеки, компоненты) и `client/app/delivery/` (экраны). Пути экранов
  переписаны на `/delivery/...`. Если в Tarvuz Go меняется клиент, те же правки переносятся сюда.

## Что готово (этап 1, каркас)

| Экран | Файл | Как работает |
|---|---|---|
| Главная | `client/app/index.tsx` | Плитки Taksi и Yetkazib berish, сетка услуг |
| Вход | `client/app/login.tsx` | Вход Tarvuz Go по коду из СМС — одна сессия на всё приложение |
| Такси | `client/app/taxi/index.tsx` | Подача по геолокации или поиску, «Куда» необязательно, цены по тарифам, заказ |
| Заказ такси | `client/app/taxi/[id].tsx` | Статус каждые 5 с, машина и водитель, звонок, отмена |
| Доставка | `client/app/delivery/` | Полный клиент Tarvuz Go: заведения, поиск, меню, корзина, оплата, заказы, профиль, адреса |
| Объявления и новости | `client/app/board/` | Лента, запись, форма с фото, «Мои»; сервер: `delivery-platform` модуль `board` |
| Услуги | `client/app/service/[kind].tsx` | Что будет в услуге, шаги заказа и как считается цена; заказать пока нельзя |

## Услуги и Tarvuz Pro

Usta, Yuk tashish, Maxsus texnika, Shaharlararo, E’lonlar, Yangiliklar работают: экраны в `client/app/market`, `client/app/pro`, `client/app/board`, сервер — модули `market`, `board`, `superapp` в `delivery-platform`. Как устроена каждая услуга и чего пока нет — `docs/services.md` (разделы 6 и 7).

Из одного кода собираются два приложения: **Tarvuz** (клиенты) и **Tarvuz Pro** (исполнители, `APP_VARIANT=pro`).

## Админка

Отдельный сайт `admin/` для admin.tarvuztaxi.uz: проверка объявлений и новостей, места, включение услуг по городам, сводка.
Как выложить и что нужно на сервере — в `admin/README.md`.

## Запуск

```
cd client
npm install
npx expo start
```

Проверка типов: `npm run typecheck`. Адреса бэкендов — в `client/app.json` → `expo.extra`.

## Сборка

- APK для теста: GitHub → Actions → «Android Tarvuz superapp» → Run workflow (на любой ветке). Push в `main` с изменениями в `client/` тоже запускает сборку.
- Для Google Play и App Store нужны те же секреты репозитория, что в `delivery-platform`
  (`ANDROID_KEYSTORE_*`, `EXPO_TOKEN`, `ASC_*`). ID пакета: `uz.tarvuz.app`.
