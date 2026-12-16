# Tarvuz — суперапп

Одно приложение для клиента: такси, доставка и услуги (мастера, грузовые, спецтехника, межгород, объявления).

```
Суперапп Tarvuz (client/, Expo)
 ├─ вход по СМС, профиль ─────────→ бэкенд Tarvuz Go (api.tarvuzgo.uz)   ← общий аккаунт клиента
 ├─ Yetkazib berish (доставка) ───→ открывает приложение Tarvuz Go (если нет — его страницу в магазине)
 ├─ Taksi ────────────────────────→ посредник Tarvuz Taxi (mmm.tarvuztaxi.uz) → Такси-Мастер
 └─ Usta, Yuk, Texnika, … ────────→ этап 2 (бэкенд Tarvuz Services)
```

- Такси остаётся в Такси-Мастере: операторы, TMDriver и отдельное приложение Tarvuz Taxi не меняются.
- Клиент входит один раз, по номеру телефона через Tarvuz Go. Сессию такси приложение получает обменом
  сессии Tarvuz Go: `POST /api/login/tarvuz` у посредника такси (см. `docs/taxi-bridge.md`).
- Отдельные приложения Tarvuz Go и Tarvuz Taxi продолжают работать как есть.

## Что готово (этап 1, каркас)

| Экран | Файл | Как работает |
|---|---|---|
| Главная | `client/app/index.tsx` | Плитки Taksi и Yetkazib berish, сетка услуг |
| Вход | `client/app/login.tsx` | Код из СМС через Tarvuz Go (`/auth/client/otp/*`) |
| Такси | `client/app/taxi/index.tsx` | Подача по геолокации или поиску, «Куда» необязательно, цены по тарифам, заказ |
| Заказ такси | `client/app/taxi/[id].tsx` | Статус каждые 5 с, машина и водитель, звонок, отмена |
| Доставка | `client/src/openTarvuzGo.ts` | Плитка открывает приложение Tarvuz Go (`tarvuzgo://`), а если его нет — Google Play или App Store |
| Услуги | `client/app/service/[kind].tsx` | Страница «Tez kunda» |

## Дальше

1. Карта в такси (как в Tarvuz Taxi: OpenStreetMap, машины рядом).
2. Иконка и заставка Tarvuz из брендбука.
3. Этап 2: бэкенд услуг и приложение исполнителей Tarvuz Pro.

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
