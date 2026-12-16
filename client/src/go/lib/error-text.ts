/**
 * The server's error messages are mostly English (a few hundred of them). A customer reads Uzbek or Russian, so the ones he can
 * actually run into — checkout, sign-in codes, promo codes, bonus points, the order chat, cancelling — are shown in both
 * languages, Uzbek first (the same "uz · ru" form the server uses for the messages it already writes in both). Any other message
 * is shown as the server wrote it.
 */
const TEXTS: [RegExp, string][] = [
  // checkout
  [/^Choose the delivery point on the map/i, "Yetkazib berish nuqtasini xaritada tanlang · Выберите точку доставки на карте"],
  [/^Minimum order for this branch is/i, "Bu filial uchun minimal buyurtma summasidan kam · Сумма заказа меньше минимальной для этого заведения"],
  [/^Branch is not open|^The restaurant is closed at the chosen time/i, "Restoran hozir yopiq · Ресторан сейчас закрыт"],
  [/is not available$/i, "Mahsulot hozircha mavjud emas · Блюдо сейчас недоступно"],
  [/^This partner does not offer pickup/i, "Bu restoran olib ketishni taklif qilmaydi · Ресторан не предлагает самовывоз"],
  [/^scheduledAt must be at least|^Invalid scheduledAt/i, "Buyurtma vaqti noto'g'ri — kamida 30 daqiqadan keyingisini tanlang · Неверное время заказа — выберите не раньше чем через 30 минут"],
  [/^scheduledAt cannot be more than/i, "Buyurtmani 7 kundan ortiq oldin berib bo'lmaydi · Заказ нельзя оформить больше чем на 7 дней вперёд"],
  [/does not belong to this restaurant|is not sold at this branch/i, "Mahsulot bu restoranga tegishli emas · Блюдо не относится к этому ресторану"],
  [/^Not enough bonus points/i, "Bonus ballar yetarli emas — ular boshqa buyurtmada ishlatildi · Недостаточно бонусных баллов — они только что потрачены на другой заказ"],
  // promo codes
  [/^Invalid or inactive promo code/i, "Promokod noto'g'ri yoki faol emas · Промокод недействителен"],
  [/^This promo code is not active yet/i, "Promokod hali faol emas · Промокод ещё не действует"],
  [/^This promo code has expired/i, "Promokod muddati tugagan · Срок действия промокода истёк"],
  [/^This promo code has reached its usage limit/i, "Promokod limiti tugagan · Лимит использования промокода исчерпан"],
  [/^You have already used this promo code/i, "Bu promokoddan allaqachon foydalangansiz · Вы уже использовали этот промокод"],
  [/^Minimum order for this code is/i, "Promokod uchun buyurtma summasi yetarli emas · Сумма заказа мала для этого промокода"],
  // sign-in
  [/^Invalid phone number format/i, "Telefon raqami noto'g'ri · Неверный номер телефона"],
  [/^Please wait before requesting another code/i, "Yangi kodni so'rashdan oldin biroz kuting · Подождите немного перед новым кодом"],
  [/^Could not send the SMS code/i, "SMS-kodni yuborib bo'lmadi, keyinroq urinib ko'ring · Не удалось отправить SMS-код, попробуйте позже"],
  [/^Code expired or not requested/i, "Kod eskirgan yoki so'ralmagan — yangisini so'rang · Код устарел или не запрашивался — запросите новый"],
  [/^Incorrect code/i, "Kod noto'g'ri · Неверный код"],
  [/^Too many attempts — request a new code/i, "Urinishlar ko'p — yangi kod so'rang · Слишком много попыток — запросите новый код"],
  [/^Too many failed sign-in attempts/i, "Kirishga urinishlar ko'p, keyinroq urinib ko'ring · Слишком много неудачных попыток входа, попробуйте позже"],
  // order, chat, cancel
  [/^The restaurant has already confirmed this order/i, "Restoran buyurtmani tasdiqlagan — endi bekor qilib bo'lmaydi, qo'llab-quvvatlashga murojaat qiling · Ресторан уже подтвердил заказ — отменить нельзя, обратитесь в поддержку"],
  [/^Messaging is only available while the delivery is in progress/i, "Yozishmalar faqat yetkazib berish vaqtida mavjud · Чат доступен только во время доставки"],
  [/^This order has no courier assigned yet/i, "Buyurtmaga hali kuryer biriktirilmagan · Курьер ещё не назначен"],
  [/^Message cannot be empty/i, "Xabar bo'sh bo'lishi mumkin emas · Сообщение не может быть пустым"],
  [/^Not your order|^Not your delivery/i, "Bu sizning buyurtmangiz emas · Это не ваш заказ"],
  [/^This account is no longer active/i, "Akkaunt endi faol emas · Аккаунт больше не активен"],
];

export function localizeApiMessage(message: string): string {
  const text = String(message ?? '');
  for (const [pattern, localized] of TEXTS) if (pattern.test(text)) return localized;
  return text;
}
