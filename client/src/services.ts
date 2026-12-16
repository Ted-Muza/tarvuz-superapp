/**
 * Stage 2 services. Each one says how the client orders it and how its price is set — the same wording the service
 * screen shows, so the app never promises a flow the backend will not have (docs/services.md).
 */
export type ServiceKind = 'usta' | 'yuk' | 'texnika' | 'shaharlararo' | 'elonlar' | 'yangiliklar';

type Two = [uz: string, ru: string];

export type ServiceInfo = {
  kind: ServiceKind;
  /** The service works: its tile opens this screen. Without it the tile opens the "coming soon" page. */
  live?: { pathname: string; params?: Record<string, string> };
  title: Two;
  sub: Two;
  price: Two;
  categories: Two[];
  steps: Two[];
};

export const services: ServiceInfo[] = [
  {
    kind: 'usta',
    title: ['Usta', 'Мастер'],
    sub: ['Santexnik, elektrik, ta’mirlash', 'Сантехник, электрик, ремонт'],
    price: ['Narxni usta taklif qiladi, siz tanlaysiz', 'Цену предлагает мастер, вы выбираете'],
    categories: [
      ['Santexnik', 'Сантехник'],
      ['Elektrik', 'Электрик'],
      ['Maishiy texnika', 'Бытовая техника'],
      ['Ta’mirlash', 'Ремонт'],
      ['Tozalash', 'Уборка'],
    ],
    steps: [
      ['Ishni yozing va rasm qo‘shing', 'Опишите задачу и добавьте фото'],
      ['Ustalar narx va vaqtni taklif qiladi', 'Мастера предлагают цену и время'],
      ['Reyting bo‘yicha ustani tanlang', 'Выберите мастера по рейтингу и цене'],
      ['Ish tugagach ustaga to‘lang va baholang', 'Оплатите мастеру после работы и оцените'],
    ],
  },
  {
    kind: 'yuk',
    title: ['Yuk tashish', 'Грузовые'],
    sub: ['Damas, Labo, Isuzu, evakuator', 'Дамас, Лабо, Исузу, эвакуатор'],
    price: ['Shahar ichida — tarif bo‘yicha aniq narx', 'По городу — точная цена по тарифу'],
    categories: [
      ['Damas', 'Дамас'],
      ['Labo', 'Лабо'],
      ['Isuzu', 'Исузу'],
      ['Evakuator', 'Эвакуатор'],
      ['Yukchilar', 'Грузчики'],
    ],
    steps: [
      ['Mashina turi va manzillarni tanlang', 'Выберите тип машины и адреса'],
      ['Narxni oldindan ko‘rasiz', 'Цена видна до заказа'],
      ['Eng yaqin haydovchi qabul qiladi', 'Заказ берёт ближайший водитель'],
      ['Haydovchiga naqd to‘lang', 'Оплата водителю наличными'],
    ],
  },
  {
    kind: 'texnika',
    title: ['Maxsus texnika', 'Спецтехника'],
    sub: ['Ekskavator, avtokran, samosval', 'Экскаватор, автокран, самосвал'],
    price: ['Soatbay narx, egasi belgilaydi', 'Цена за час, её назначает владелец'],
    categories: [
      ['Ekskavator', 'Экскаватор'],
      ['Avtokran', 'Автокран'],
      ['Samosval', 'Самосвал'],
      ['Traktor', 'Трактор'],
    ],
    steps: [
      ['Texnika, sana va soatni tanlang', 'Выберите технику, дату и часы'],
      ['Egasi buyurtmani tasdiqlaydi', 'Владелец подтверждает заявку'],
      ['Texnika belgilangan vaqtda keladi', 'Техника приезжает в назначенное время'],
      ['Ishlagan soat bo‘yicha egasiga to‘lang', 'Оплата владельцу по отработанным часам'],
    ],
  },
  {
    kind: 'shaharlararo',
    title: ['Shaharlararo', 'Межгород'],
    sub: ['Bo‘ka ↔ Toshkent va boshqalar', 'Бука ↔ Ташкент и другие'],
    price: ['Bir o‘rin uchun qat’iy narx', 'Фиксированная цена за место'],
    categories: [
      ['Bitta o‘rin', 'Одно место'],
      ['Butun mashina', 'Машина целиком'],
      ['Posilka', 'Посылка'],
    ],
    steps: [
      ['Yo‘nalish va sanani tanlang', 'Выберите направление и дату'],
      ['Jo‘nash vaqtini tanlab, o‘rin band qiling', 'Выберите рейс и забронируйте места'],
      ['Sizni manzilingizdan olib ketadi', 'Вас забирают от вашего адреса'],
      ['Haydovchiga to‘lang', 'Оплата водителю'],
    ],
  },
  {
    kind: 'elonlar',
    live: { pathname: '/board', params: { kind: 'LISTING' } },
    title: ['E’lonlar', 'Объявления'],
    sub: ['Sotish, sotib olish, ijara', 'Купить, продать, аренда'],
    price: ['E’lon berish bepul', 'Разместить объявление бесплатно'],
    categories: [
      ['Avto', 'Авто'],
      ['Uy-joy', 'Недвижимость'],
      ['Texnika', 'Техника'],
      ['Ish', 'Работа'],
      ['Chorva', 'Животные'],
    ],
    steps: [
      ['Rasm, narx va tavsif qo‘shing', 'Добавьте фото, цену и описание'],
      ['E’lon tekshiruvdan o‘tadi', 'Объявление проходит проверку'],
      ['Xaridorlar ilova ichida yozadi', 'Покупатели пишут в чате приложения'],
    ],
  },
  {
    // A moderated town feed, not an open group chat: every post is checked before it is shown (docs/services.md).
    kind: 'yangiliklar',
    live: { pathname: '/board', params: { kind: 'NEWS' } },
    title: ['Yangiliklar', 'Новости'],
    sub: ['Shahar yangiliklari va e’lonlar', 'Новости и объявления города'],
    price: ['Xabar yuborish bepul, tekshiruvdan keyin chiqadi', 'Отправить новость бесплатно, она выходит после проверки'],
    categories: [
      ['Yo‘llar', 'Дороги'],
      ['Svet va gaz', 'Свет и газ'],
      ['Tadbirlar', 'События'],
      ['Topildi-yo‘qoldi', 'Потеряно-найдено'],
      ['Ob-havo', 'Погода'],
    ],
    steps: [
      ['Shaharda nima bo‘layotganini o‘qing', 'Читайте, что происходит в городе'],
      ['O‘zingiz xabar va rasm yuboring', 'Отправьте свою новость и фото'],
      ['Operator tekshiradi va chiqaradi', 'Оператор проверяет и публикует'],
      ['Izoh yozing, noto‘g‘ri xabarga shikoyat qiling', 'Комментируйте, жалуйтесь на неверное'],
    ],
  },
];

export function serviceByKind(kind: string | undefined): ServiceInfo | undefined {
  return services.find((s) => s.kind === kind);
}
