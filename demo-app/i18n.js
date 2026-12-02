// Interface strings for the assistant in the four languages Israeli shoppers
// use most. Catalog data (product names, policies) stays in the store's own
// language, as on real sites; Claude answers in the chosen language.
export const LANGS = {
  he: { label: "עברית", dir: "rtl" },
  ar: { label: "العربية", dir: "rtl" },
  ru: { label: "Русский", dir: "ltr" },
  en: { label: "English", dir: "ltr" },
};

const S = {
  he: {
    launchTitle: "צריכים עזרה?", launchSub: "נוי, עוזרת קניות AI",
    hints: ["נוי, עוזרת קניות AI", "איזה מזגן מתאים לי?", "משווה דגמים בשבילכם", "בודקת אם זה נכנס לנישה", "אפשר גם לדבר איתי 🎙️"],
    headTitle: "נוי · עוזרת קניות", statusIdle: "עונה תוך שניות", statusAI: "AI · מחוברת לקטלוג", statusOff: "מצב חיפוש · בלי AI כרגע", statusAgent: "נציג/ה מחובר/ת לשיחה",
    hello: "היי, אני נוי", helloSub: "אני מכירה כל מוצר בחנות: מידות, מלאי, מחירים, אחריות ומשלוחים. שאלו אותי כל דבר.",
    talkingAbout: "מדברים על", askAbout: "שאלות מהירות על המוצר:",
    disclaimer: "נוי היא עוזרת AI. המחירים והמלאי נלקחים מהקטלוג; לפני רכישה כדאי לוודא בדף המוצר.",
    placeholder: "שאלו את נוי כל דבר…", foot: "Enter לשליחה · Shift+Enter לשורה חדשה · Esc לסגירה",
    thinking: "נוי חושבת…", searching: "מחפשת בקטלוג…", searchMode: "מצב חיפוש",
    add: "לסל", inCart: "✓ בסל", ask: "שאלה", inStock: "במלאי", pickup: "באיסוף", top: "המלצה שלי",
    fullCompare: "להשוואה המלאה ←", price: "מחיר", rating: "דירוג", warranty: "אחריות", energy: "חשמל/שנה",
    restart: "להתחיל מחדש", wizDone: "✨ ההתאמות הכי טובות בשבילכם:", wizNone: "לא מצאתי התאמה בתקציב הזה. נסו תקציב גבוה יותר.",
    order: "הזמנה", humanTitle: "מעבירה לנציג אנושי", humanWait: "מחפשת נציג פנוי… זמן המתנה משוער: עד 2 דקות.", humanHours: "שעות פעילות: א'-ה' 8:00–20:00, ו' 8:00–13:00", humanSummary: "הסיכום שהנציג יקבל", copy: "העתקת הסיכום", copied: "הועתק",
    agentJoined: (n) => `${n} הצטרף/ה לשיחה`, agentLeft: "הנציג/ה החזיר/ה אותך לנוי. אני כאן 🙂", agentTyping: "נציג/ה כותב/ת…", noAgent: "כל הנציגים עסוקים כרגע. אפשר לכתוב לנו בוואטסאפ ונחזור אליך:",
    attach: "תמונה מצורפת · נוי תזהה את המכשיר ותמצא תחליף", imgOnlyAI: "זיהוי תמונות עובד כשנוי מחוברת ל-Claude. בינתיים, כתבו לי מה המכשיר ואמצא תחליף 🙂",
    stopped: "עצרתי. במה עוד אפשר לעזור?", voiceOn: "נוי תקריא את התשובות בקול", newChat: "שיחה חדשה", expand: "הגדלה", close: "סגירה", lang: "שפה",
    cartBar: (n, t) => `🛒 ${n} בסל · ${t}`, freeShipLeft: (x) => `עוד ${x} למשלוח חינם`, freeShipOk: "משלוח חינם ✓",
    teaserWho: "נוי · עוזרת קניות AI",
    tiles: [["🧭", "עזרו לי לבחור", "עזרו לי לבחור"], ["❄️", "איזה מזגן מתאים?", "איזה מזגן מתאים לחדר שלי?"], ["⇄", "השוואת דגמים", "אני מתלבט בין דגמים, תשווי לי"], ["🔥", "מבצעים עכשיו", "מה המבצעים הכי שווים עכשיו?"], ["📦", "איפה ההזמנה שלי?", "איפה ההזמנה שלי?"], ["🧑‍💼", "נציג אנושי", "אני רוצה לדבר עם נציג"]],
    fbMore: ["תציעי משהו אחר", "לדבר עם נציג"],
  },
  ar: {
    launchTitle: "بحاجة إلى مساعدة؟", launchSub: "نوي، مساعدة تسوّق ذكية",
    hints: ["نوي، مساعدة تسوّق ذكية", "أي مكيّف يناسبني؟", "أقارن الموديلات من أجلك", "أتحقق إن كان يدخل في المكان", "يمكنك التحدث معي 🎙️"],
    headTitle: "نوي · مساعدة التسوّق", statusIdle: "ترد خلال ثوانٍ", statusAI: "AI · متصلة بالكتالوج", statusOff: "وضع البحث · بدون AI حالياً", statusAgent: "ممثل خدمة متصل بالمحادثة",
    hello: "مرحباً، أنا نوي", helloSub: "أعرف كل منتج في المتجر: المقاسات، المخزون، الأسعار، الضمان والتوصيل. اسألوني أي شيء.",
    talkingAbout: "نتحدث عن", askAbout: "أسئلة سريعة عن المنتج:",
    disclaimer: "نوي مساعدة ذكاء اصطناعي. الأسعار والمخزون من الكتالوج؛ يُنصح بالتحقق في صفحة المنتج قبل الشراء.",
    placeholder: "اسألوا نوي أي شيء…", foot: "Enter للإرسال · Shift+Enter لسطر جديد · Esc للإغلاق",
    thinking: "نوي تفكر…", searching: "أبحث في الكتالوج…", searchMode: "وضع البحث",
    add: "للسلة", inCart: "✓ في السلة", ask: "سؤال", inStock: "متوفر", pickup: "استلام", top: "توصيتي",
    fullCompare: "← المقارنة الكاملة", price: "السعر", rating: "التقييم", warranty: "الضمان", energy: "كهرباء/سنة",
    restart: "البدء من جديد", wizDone: "✨ أفضل الخيارات لكم:", wizNone: "لم أجد خياراً ضمن هذه الميزانية.",
    order: "طلب", humanTitle: "أحوّلك إلى ممثل خدمة", humanWait: "أبحث عن ممثل متاح… وقت الانتظار المتوقع: حتى دقيقتين.", humanHours: "ساعات العمل: الأحد-الخميس 8:00–20:00، الجمعة 8:00–13:00", humanSummary: "الملخص الذي سيستلمه الممثل", copy: "نسخ الملخص", copied: "تم النسخ",
    agentJoined: (n) => `${n} انضم/ت إلى المحادثة`, agentLeft: "أعادك الممثل إلى نوي. أنا هنا 🙂", agentTyping: "الممثل يكتب…", noAgent: "جميع الممثلين مشغولون الآن. راسلونا عبر واتساب:",
    attach: "صورة مرفقة · ستتعرف نوي على الجهاز", imgOnlyAI: "التعرف على الصور يعمل عندما تكون نوي متصلة بـ Claude. اكتبوا لي اسم الجهاز 🙂",
    stopped: "توقفت. كيف يمكنني المساعدة؟", voiceOn: "ستقرأ نوي الإجابات بصوت عالٍ", newChat: "محادثة جديدة", expand: "تكبير", close: "إغلاق", lang: "اللغة",
    cartBar: (n, t) => `🛒 ${n} في السلة · ${t}`, freeShipLeft: (x) => `${x} إضافية للتوصيل المجاني`, freeShipOk: "توصيل مجاني ✓",
    teaserWho: "نوي · مساعدة تسوّق ذكية",
    tiles: [["🧭", "ساعدوني في الاختيار", "عزرو لي لبحور"], ["❄️", "أي مكيّف يناسبني؟", "أي مكيّف يناسب غرفتي؟"], ["⇄", "مقارنة موديلات", "قارني لي بين الموديلات"], ["🔥", "العروض الآن", "ما أفضل العروض الآن؟"], ["📦", "أين طلبي؟", "أين طلبي؟"], ["🧑‍💼", "ممثل خدمة", "أريد التحدث مع ممثل"]],
    fbMore: ["اقترحي شيئاً آخر", "التحدث مع ممثل"],
  },
  ru: {
    launchTitle: "Нужна помощь?", launchSub: "Ной, AI-консультант",
    hints: ["Ной, AI-консультант", "Какой кондиционер мне нужен?", "Сравню модели за вас", "Проверю, влезет ли в нишу", "Можно говорить голосом 🎙️"],
    headTitle: "Ной · консультант", statusIdle: "Отвечает за секунды", statusAI: "AI · подключена к каталогу", statusOff: "Режим поиска · без AI", statusAgent: "Оператор в чате",
    hello: "Привет, я Ной", helloSub: "Я знаю каждый товар магазина: размеры, наличие, цены, гарантию и доставку. Спрашивайте!",
    talkingAbout: "Говорим о", askAbout: "Быстрые вопросы о товаре:",
    disclaimer: "Ной — AI-ассистент. Цены и наличие берутся из каталога; перед покупкой проверьте страницу товара.",
    placeholder: "Спросите Ной о чём угодно…", foot: "Enter — отправить · Shift+Enter — новая строка · Esc — закрыть",
    thinking: "Ной думает…", searching: "Ищу в каталоге…", searchMode: "Режим поиска",
    add: "В корзину", inCart: "✓ В корзине", ask: "Вопрос", inStock: "В наличии", pickup: "Самовывоз", top: "Мой выбор",
    fullCompare: "Полное сравнение →", price: "Цена", rating: "Рейтинг", warranty: "Гарантия", energy: "Эл-во/год",
    restart: "Начать заново", wizDone: "✨ Лучшие варианты для вас:", wizNone: "Ничего не нашлось в этом бюджете.",
    order: "Заказ", humanTitle: "Перевожу на оператора", humanWait: "Ищу свободного оператора… ожидание до 2 минут.", humanHours: "Часы работы: вс-чт 8:00–20:00, пт 8:00–13:00", humanSummary: "Сводка для оператора", copy: "Скопировать сводку", copied: "Скопировано",
    agentJoined: (n) => `${n} подключился(-ась) к чату`, agentLeft: "Оператор вернул вас к Ной. Я здесь 🙂", agentTyping: "Оператор печатает…", noAgent: "Все операторы заняты. Напишите нам в WhatsApp:",
    attach: "Фото прикреплено · Ной определит прибор", imgOnlyAI: "Распознавание фото работает, когда Ной подключена к Claude. Напишите, что за прибор 🙂",
    stopped: "Остановилась. Чем ещё помочь?", voiceOn: "Ной будет читать ответы вслух", newChat: "Новый чат", expand: "Развернуть", close: "Закрыть", lang: "Язык",
    cartBar: (n, t) => `🛒 ${n} в корзине · ${t}`, freeShipLeft: (x) => `ещё ${x} до бесплатной доставки`, freeShipOk: "Бесплатная доставка ✓",
    teaserWho: "Ной · AI-консультант",
    tiles: [["🧭", "Помогите выбрать", "עזרו לי לבחור"], ["❄️", "Какой кондиционер?", "Какой кондиционер подойдёт для моей комнаты?"], ["⇄", "Сравнить модели", "Сравни для меня модели"], ["🔥", "Акции", "Какие сейчас лучшие акции?"], ["📦", "Где мой заказ?", "Где мой заказ?"], ["🧑‍💼", "Оператор", "Хочу поговорить с оператором"]],
    fbMore: ["Предложи другое", "Позвать оператора"],
  },
  en: {
    launchTitle: "Need help?", launchSub: "Noy, AI shopping assistant",
    hints: ["Noy, AI shopping assistant", "Which AC do I need?", "I'll compare models for you", "I check if it fits your space", "You can talk to me 🎙️"],
    headTitle: "Noy · Shopping assistant", statusIdle: "Replies in seconds", statusAI: "AI · connected to the catalog", statusOff: "Search mode · AI unavailable", statusAgent: "An agent joined the chat",
    hello: "Hi, I'm Noy", helloSub: "I know every product in the store: sizes, stock, prices, warranty and delivery. Ask me anything.",
    talkingAbout: "Talking about", askAbout: "Quick questions about this product:",
    disclaimer: "Noy is an AI assistant. Prices and stock come from the catalog; please confirm on the product page before buying.",
    placeholder: "Ask Noy anything…", foot: "Enter to send · Shift+Enter for a new line · Esc to close",
    thinking: "Noy is thinking…", searching: "Searching the catalog…", searchMode: "Search mode",
    add: "Add", inCart: "✓ Added", ask: "Ask", inStock: "In stock", pickup: "Pickup", top: "My pick",
    fullCompare: "Full comparison →", price: "Price", rating: "Rating", warranty: "Warranty", energy: "Power/yr",
    restart: "Start over", wizDone: "✨ Your best matches:", wizNone: "Nothing in that budget. Try a higher one.",
    order: "Order", humanTitle: "Connecting you to an agent", humanWait: "Finding an available agent… estimated wait: up to 2 minutes.", humanHours: "Hours: Sun–Thu 8:00–20:00, Fri 8:00–13:00", humanSummary: "Summary the agent will receive", copy: "Copy summary", copied: "Copied",
    agentJoined: (n) => `${n} joined the chat`, agentLeft: "The agent handed you back to Noy. I'm here 🙂", agentTyping: "Agent is typing…", noAgent: "All agents are busy right now. Message us on WhatsApp:",
    attach: "Photo attached · Noy will identify the appliance", imgOnlyAI: "Photo search works when Noy is connected to Claude. Tell me what the appliance is 🙂",
    stopped: "Stopped. How else can I help?", voiceOn: "Noy will read answers aloud", newChat: "New chat", expand: "Expand", close: "Close", lang: "Language",
    cartBar: (n, t) => `🛒 ${n} in cart · ${t}`, freeShipLeft: (x) => `${x} more for free delivery`, freeShipOk: "Free delivery ✓",
    teaserWho: "Noy · AI shopping assistant",
    tiles: [["🧭", "Help me choose", "עזרו לי לבחור"], ["❄️", "Which AC fits?", "Which AC fits my room?"], ["⇄", "Compare models", "Compare models for me"], ["🔥", "Deals now", "What are the best deals right now?"], ["📦", "Where's my order?", "Where is my order?"], ["🧑‍💼", "Human agent", "I want to talk to an agent"]],
    fbMore: ["Suggest something else", "Talk to an agent"],
  },
};
S.ar.tiles[0][2] = "עזרו לי לבחור";

export function strings(lang) { return S[lang] || S.he; }

// Product-specific quick questions, shown when the chat opens on a product page.
// Each item: [label in the UI language, query sent to the brain (Hebrew for the offline brain)].
const PQ = {
  ac: [["לאיזה גודל חדר הוא מתאים?", "Room size?", "Для какой площади?", "لأي مساحة غرفة؟", 'איזה גודל מזגן לחדר של 20 מ"ר?'], ["כמה עולה בחשמל?", "Power cost?", "Сколько потребляет?", "كم يكلف كهرباء؟", "כמה זה עולה בחשמל?"], ["כמה עולה התקנה?", "Installation cost?", "Сколько стоит установка?", "كم تكلفة التركيب؟", "כמה עולה התקנה?"]],
  washers: [["נכנס לנישה שלי?", "Will it fit?", "Влезет в нишу?", "هل يدخل في المكان؟", "זה נכנס לנישה 60 85 60?"], ["מתאים למשפחה של 5?", "For a family of 5?", "Для семьи из 5?", "مناسبة لعائلة من 5؟", "מכונת כביסה למשפחה של 5"], ["יש מבצע עם מייבש?", "Dryer bundle?", "Есть комплект с сушкой?", "عرض مع مجفف؟", "יש מבצע חבילה?"]],
  dryers: [["נכנס לנישה שלי?", "Will it fit?", "Влезет в нишу?", "هل يدخل في المكان؟", "זה נכנס לנישה 60 85 60?"], ["כמה עולה בחשמל?", "Power cost?", "Сколько потребляет?", "كم يكلف كهرباء؟", "כמה זה עולה בחשמל?"], ["יש מבצע עם מכונה?", "Washer bundle?", "Комплект со стиралкой?", "عرض مع غسالة؟", "יש מבצע חבילה?"]],
  fridges: [["נכנס למקום שלי?", "Will it fit?", "Поместится?", "هل يدخل في المكان؟", "זה נכנס לנישה 70 180 70?"], ["יש מצב שבת?", "Shabbat mode?", "Есть режим шаббат?", "وضع السبت؟", "יש לו מצב שבת?"], ["כמה עולה בחשמל?", "Power cost?", "Сколько потребляет?", "كم يكلف كهرباء؟", "כמה זה עולה בחשמל?"]],
  tv: [["מאיזה מרחק לצפות?", "Viewing distance?", "С какого расстояния?", "من أي مسافة؟", "טלוויזיה למרחק 3 מטר"], ["כמה עולה תלייה?", "Wall-mount cost?", "Стоимость монтажа?", "تكلفة التعليق؟", "כמה עולה התקנה?"], ["יש מבצע עם סאונדבר?", "Soundbar bundle?", "Комплект с саундбаром?", "عرض مع ساوندبار؟", "יש מבצע חבילה?"]],
};
const PQ_COMMON = [["מתי יגיע אליי?", "When will it arrive?", "Когда доставят?", "متى يصل؟", "מתי זה יגיע?"], ["השוואה לחלופה", "Compare to alternative", "Сравнить с аналогом", "مقارنة ببديل", "השווי לחלופה"], ["יש זול יותר?", "Anything cheaper?", "Есть дешевле?", "هل يوجد أرخص؟", "יש משהו זול יותר?"], ["אחריות?", "Warranty?", "Гарантия?", "الضمان؟", "מה האחריות?"], ["תוסיפי לסל", "Add to cart", "Добавь в корзину", "أضيفي للسلة", "תוסיף לסל"]];
export function productQuestions(category, lang) {
  const idx = { he: 0, en: 1, ru: 2, ar: 3 }[lang] ?? 0;
  return [...(PQ[category] || []), ...PQ_COMMON].slice(0, 6).map((r) => [r[idx], r[4]]);
}

// Offline-brain phrases that are commonly shown, translated.
const OFF = {
  en: [[/^היי! 😊 אני נוי\. מה מחפשים היום\?$/, "Hi! 😊 I'm Noy. What are you looking for today?"], [/^לא מצאתי בדיוק את זה/, "I couldn't find exactly that 🤔 Try other words, pick a category, or let me guide you."], [/^אין בעיה, מעבירה אתכם לנציג/, "No problem, I'm connecting you to an agent. They'll get a summary of our chat."], [/^בכיף! כמה שאלות קצרות/, "Sure! A few quick questions and I'll find your best match 👇"], [/^בשמחה! אם צריך עוד משהו/, "My pleasure! I'm here if you need anything else."]],
  ru: [[/^היי! 😊 אני נוי\. מה מחפשים היום\?$/, "Привет! 😊 Я Ной. Что ищем сегодня?"], [/^לא מצאתי בדיוק את זה/, "Не нашла именно это 🤔 Попробуйте другие слова или выберите категорию."], [/^אין בעיה, מעבירה אתכם לנציג/, "Без проблем, перевожу на оператора. Он получит сводку нашего чата."], [/^בכיף! כמה שאלות קצרות/, "С радостью! Пара вопросов — и подберу лучшее 👇"], [/^בשמחה! אם צריך עוד משהו/, "Пожалуйста! Если что-то ещё — я здесь."]],
  ar: [[/^היי! 😊 אני נוי\. מה מחפשים היום\?$/, "مرحباً! 😊 أنا نوي. عمّ تبحثون اليوم؟"], [/^לא מצאתי בדיוק את זה/, "لم أجد ذلك بالضبط 🤔 جرّبوا كلمات أخرى أو اختاروا فئة."], [/^אין בעיה, מעבירה אתכם לנציג/, "لا مشكلة، أحوّلك إلى ممثل خدمة وسيستلم ملخص المحادثة."], [/^בכיף! כמה שאלות קצרות/, "بكل سرور! بضعة أسئلة قصيرة وسأجد الأنسب لكم 👇"], [/^בשמחה! אם צריך עוד משהו/, "بكل سرور! أنا هنا إن احتجتم شيئاً آخر."]],
};
export function translateOffline(text, lang) {
  for (const [re, tr] of OFF[lang] || []) if (re.test(text)) return tr;
  return text;
}

// Wizard copy per language (questions only; options keep their values).
export const WIZ_T = {
  en: { "מה מחפשים?": "What are you looking for?", "כמה נפשות בבית?": "How many people at home?", "מה התקציב?": "What's your budget?", "מה הכי חשוב?": "What matters most?", "לאיזה חדר?": "Which room?", "מה המרחק מהספה?": "Distance from the sofa?", "בעיקר בשביל?": "Mostly for?", "כמה נפשות?": "How many people?", "חשוב לכם?": "Important to you?", "איזה סוג?": "Which type?", "יש חיות בבית?": "Pets at home?" },
  ru: { "מה מחפשים?": "Что ищем?", "כמה נפשות בבית?": "Сколько человек в семье?", "מה התקציב?": "Какой бюджет?", "מה הכי חשוב?": "Что важнее всего?", "לאיזה חדר?": "Для какой комнаты?", "מה המרחק מהספה?": "Расстояние от дивана?", "בעיקר בשביל?": "В основном для?", "כמה נפשות?": "Сколько человек?", "חשוב לכם?": "Что важно?", "איזה סוג?": "Какой тип?", "יש חיות בבית?": "Есть питомцы?" },
  ar: { "מה מחפשים?": "عمّ تبحثون؟", "כמה נפשות בבית?": "كم شخصاً في البيت؟", "מה התקציב?": "ما الميزانية؟", "מה הכי חשוב?": "ما الأهم؟", "לאיזה חדר?": "لأي غرفة؟", "מה המרחק מהספה?": "المسافة من الكنبة؟", "בעיקר בשביל?": "لأي استخدام؟", "כמה נפשות?": "كم شخصاً؟", "חשוב לכם?": "ما المهم لكم؟", "איזה סוג?": "أي نوع؟", "יש חיות בבית?": "حيوانات أليفة؟" },
};
