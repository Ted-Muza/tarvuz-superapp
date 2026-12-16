/** A picture stand-in for a product that has no photo (and none could be found automatically): an emoji
 * chosen from the words of its name / comment, instead of an empty grey "ФОТО" box. Plain substring checks
 * on purpose — `\b` does not work with Cyrillic. Uzbek (Latin and Cyrillic) and Russian words. */
const RULES: [RegExp, string][] = [
  [/плов|палов|palov|\bosh\b|ош /i, '🍚'],
  [/пицц|pizza|pitsa/i, '🍕'],
  [/бургер|burger|гамбургер|чизбургер/i, '🍔'],
  [/самса|сомса|somsa|samsa|пирожк|пирог|чебурек|chebu|хинкали|манты|manti|пельмен|вареник/i, '🥟'],
  [/лагман|lag'?mon|суп|шурпа|shurva|борщ|мастава|mastava|лапша|макарон|pasta|спагетти/i, '🍜'],
  [/шашлык|shashlik|кебаб|kebab|люля|lyulya|стейк|steak|мясо|гриль|grill/i, '🍖'],
  [/курица|курин|chicken|tovuq|крыл|наггетс|nugget/i, '🍗'],
  [/рыба|рыб|fish|baliq|лосос|сёмг|семг/i, '🐟'],
  [/салат|salad|салат/i, '🥗'],
  [/хот-дог|hot.?dog|шаурма|shaurma|лаваш|lavash|донер|doner|шаверм|wrap|ролл /i, '🌯'],
  [/фри|fri\b|картофел|картошк|kartoshka|potato/i, '🍟'],
  [/чай|tea |choy|кофе|coffee|kofe|капучино|латте|американо|эспрессо|espresso/i, '☕'],
  [/кола|cola|пепси|pepsi|фанта|fanta|спрайт|sprite|лимонад|limonad|сок |juice|sharbat|вода|water|\bsuv\b|напит|drink|энергет|energy|морс/i, '🥤'],
  [/торт|cake|десерт|dessert|мороженое|морожен|muzqaymoq|пирожное|шоколад|chocolate|конфет|печенье|cookie|вафл|пончик|donut|булочк|круассан/i, '🍰'],
  [/хлеб|нон |non |батон|булк|bread|лепёшк|лепешк|лаваш|багет/i, '🍞'],
  [/молок|sut |кефир|йогурт|yogurt|qatiq|сыр|cheese|творог|сметан|масло|smetana|сливк/i, '🥛'],
  [/яйц|egg|tuxum/i, '🥚'],
  [/яблок|банан|апельсин|мандарин|арбуз|дын|виноград|груш|персик|фрукт|fruit|olma|anor|гранат|лимон/i, '🍎'],
  [/помидор|томат|огурц|морковь|лук |овощ|капуст|tomat|vegetab|перец/i, '🥕'],
  [/шампунь|мыло|порошок|гель |зубн|паста зубная|прокладк|подгузник|салфетк|бумаг|засоб|чистящ|моющ/i, '🧴'],
];

export function foodEmoji(name?: string | null, description?: string | null): string {
  const text = `${name ?? ''} ${description ?? ''} `;
  for (const [pattern, emoji] of RULES) {
    if (pattern.test(text)) return emoji;
  }
  return '🍽️';
}
