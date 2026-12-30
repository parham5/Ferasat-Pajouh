import type { Locale } from "@/content/levels";

export type Article = {
  slug: string;
  categoryFa: string;
  categoryEn: string;
  date: string;
  minutes: number;
  titleFa: string;
  titleEn: string;
  excerptFa: string;
  excerptEn: string;
  bodyFa: string[];
  bodyEn: string[];
};

/** Editorial articles written for the platform. They describe language learning in general, not claims about the academy. */
export const ARTICLES: Article[] = [
  {
    slug: "english-or-turkish",
    categoryFa: "راهنمای انتخاب",
    categoryEn: "Choosing a language",
    date: "2026-11-20",
    minutes: 4,
    titleFa: "انگلیسی یا ترکی استانبولی؟ از هدف شروع کنید",
    titleEn: "English or Turkish? Start from your goal",
    excerptFa: "پیش از انتخاب زبان، روشن کنید که می‌خواهید با آن چه کاری انجام دهید. هدف، مسیر و سطح شروع را تعیین می‌کند.",
    excerptEn: "Before picking a language, decide what you want to do with it. The goal shapes the path and the starting level.",
    bodyFa: [
      "انتخاب زبان معمولاً با یک پرسش ساده شروع می‌شود: می‌خواهم با این زبان چه کار کنم؟ اگر مقصدتان دانشگاه، کار در شرکت‌های بین‌المللی یا خواندن منابع تخصصی است، انگلیسی انتخاب طبیعی است. اگر به تجارت با ترکیه، سفرهای مکرر یا تحصیل در آنجا فکر می‌کنید، ترکی استانبولی سرمایه‌گذاری مستقیم‌تری است.",
      "نکتهٔ مهم این است که «سطح شروع» را با «هدف» اشتباه نگیریم. کسی که چند سال انگلیسی خوانده اما هرگز صحبت نکرده، ممکن است در خواندن سطح B1 باشد و در شنیداری A2. به همین دلیل در آموزشگاه فراست‌پژوه، پیش از ثبت‌نام، تعیین سطح و گفت‌وگوی کوتاه با مدرس انجام می‌شود تا نقطهٔ شروع واقعی مشخص شود.",
      "اگر هر دو زبان را دوست دارید، می‌توانید هم‌زمان بخوانید، به شرطی که در سطح‌های متفاوت باشید. یادگیری دو زبان از یک سطح، به‌ویژه در هفته‌های اول، باعث تداخل واژه‌ها و ساختارها می‌شود.",
      "در پایان، هشت تا دوازده هفتهٔ اول را به ساختن عادت اختصاص دهید: هر روز چند دقیقه گوش دادن و بلند تکرار کردن، بیش از یک جلسهٔ طولانی در هفته اثر دارد.",
    ],
    bodyEn: [
      "Choosing a language usually starts with one simple question: what will I do with it? If your destination is university, work at an international company or reading specialist sources, English is the natural choice. If you picture trade with Turkey, frequent trips or studying there, Istanbul Turkish is a more direct investment.",
      "The key is not to confuse your goal with your starting level. Someone who studied English for years but never spoke may read at B1 and listen at A2. That is why Ferasat Pajouh begins with a placement check and a short conversation with a teacher, so the real starting point is clear.",
      "If you like both languages, you can study them at the same time provided you are at different levels. Starting two languages from the same level, especially in the first weeks, makes words and structures interfere.",
      "Finally, give the first eight to twelve weeks to building a habit: a few minutes of listening and repeating aloud every day does more than one long weekly session.",
    ],
  },
  {
    slug: "cefr-levels-in-plain-language",
    categoryFa: "سطح‌ها",
    categoryEn: "Levels",
    date: "2026-11-08",
    minutes: 5,
    titleFa: "شش سطح CEFR به زبان ساده",
    titleEn: "The six CEFR levels in plain language",
    excerptFa: "A1 تا C2 فقط نام شش کلاس نیستند؛ هر سطح توصیف می‌کند که زبان‌آموز در پایان چه کاری را می‌تواند انجام دهد.",
    excerptEn: "A1 to C2 are not just six class names; each level describes what a learner can actually do at the end.",
    bodyFa: [
      "چارچوب مرجع اروپا (CEFR) زبان‌آموزان را بر اساس کاری که می‌توانند انجام دهند دسته‌بندی می‌کند، نه بر اساس تعداد واژه یا کتابی که خوانده‌اند. سطح A1 یعنی می‌توانید خودتان را معرفی کنید و پرسش‌های بسیار ساده بپرسید. A2 یعنی از عهدهٔ موقعیت‌های روزمره مثل خرید، سفر و معرفی خانواده برمی‌آیید.",
      "در B1 می‌توانید دربارهٔ تجربه‌ها، رؤیاها و نظرهایتان توضیح بدهید و در سفرها بیشتر مشکلات را حل کنید. B2 یعنی می‌توانید دربارهٔ موضوع‌های گوناگون با روانی نسبی گفت‌وگو کنید و متن‌های تخصصی را بفهمید. C1 و C2 برای استفادهٔ انعطاف‌پذیر و دقیق از زبان در کار، دانشگاه و متون پیچیده‌اند.",
      "هر سطح در کلاس‌های ما با چهار مهارت خواندن، نوشتن، گفتن و شنیدن سنجیده می‌شود. ممکن است در یک مهارت جلوتر باشید؛ کارنامهٔ تحلیلی پایان ترم دقیقاً همین تفاوت‌ها را نشان می‌دهد تا مسیر بعدی روشن باشد.",
      "برای رسیدن به سطح بعد، فقط گذراندن جلسه‌ها کافی نیست. تمرین‌های نوشتاری و صوتی، تکالیف و آزمون‌های کلاسی به شما نشان می‌دهند که آیا آمادهٔ ارتقا هستید یا باید روی مهارت خاصی بیشتر کار کنید.",
    ],
    bodyEn: [
      "The Common European Framework classifies learners by what they can do, not by how many words or books they have covered. A1 means you can introduce yourself and ask very simple questions. A2 means you can handle everyday situations such as shopping, travel and describing your family.",
      "At B1 you can explain experiences, dreams and opinions and solve most problems on a trip. B2 means you can converse fairly fluently on many topics and understand specialist texts. C1 and C2 describe flexible, precise use of the language at work, university and in complex texts.",
      "In our classes every level is assessed across four skills: reading, writing, speaking and listening. You may be ahead in one skill; the end-of-term analytical report card shows exactly these differences so the next step is clear.",
      "To move up, attending sessions is not enough on its own. Written and audio practice, assignments and in-class exams show whether you are ready to progress or need to work more on a particular skill.",
    ],
  },
  {
    slug: "daily-speaking-habits",
    categoryFa: "مهارت گفتاری",
    categoryEn: "Speaking",
    date: "2026-10-25",
    minutes: 3,
    titleFa: "پنج عادت روزانه برای تقویت مکالمه",
    titleEn: "Five daily habits for stronger speaking",
    excerptFa: "مکالمه از حفظ کردن جمله ساخته نمی‌شود؛ از تکرار کوتاه، روزانه و هدفمند ساخته می‌شود.",
    excerptEn: "Conversation is not built by memorising sentences; it is built by short, daily, focused repetition.",
    bodyFa: [
      "اول: بلند بخوانید. متن کوتاهی را انتخاب کنید و سه بار با صدای بلند بخوانید؛ بار سوم سرعت را کمی بیشتر کنید. این تمرین دهان و گوش شما را با ریتم زبان آشنا می‌کند.",
      "دوم: صدای خود را ضبط کنید. روزی سی ثانیه دربارهٔ کارهای همان روز حرف بزنید و گوش دهید. بیشتر زبان‌آموزان از شنیدن صدای خود فرار می‌کنند، اما همین کار کوتاه سریع‌ترین راه پیدا کردن اشتباه‌های تکراری است.",
      "سوم: واژه را در جمله یاد بگیرید. به‌جای فهرست واژه، سه جملهٔ کوتاه با واژهٔ تازه بسازید و بلند بگویید. جمله‌ها را در دفتر شخصی پلتفرم بنویسید تا بعداً مرور شوند.",
      "چهارم: سایه‌گویی کنید. یک قطعهٔ صوتی کوتاه را پخش کنید و هم‌زمان با گوینده آرام تکرار کنید. لازم نیست همهٔ واژه‌ها را بشنوید؛ هدف تقلید آهنگ و سرعت است.",
      "پنجم: اشتباه را جشن بگیرید. در هر جلسه دست‌کم یک بار چیزی بگویید که مطمئن نیستید درست است. تصحیح شدن در کلاس، دقیقاً همان جایی است که یادگیری اتفاق می‌افتد.",
    ],
    bodyEn: [
      "One: read aloud. Pick a short text and read it out loud three times; on the third pass go a little faster. This tunes your mouth and ear to the rhythm of the language.",
      "Two: record yourself. Speak for thirty seconds each day about what you did, then listen. Most learners avoid hearing their own voice, yet this tiny habit is the fastest way to find repeating mistakes.",
      "Three: learn words inside sentences. Instead of a word list, make three short sentences with a new word and say them aloud. Keep them in the platform's personal notebook so you can review later.",
      "Four: shadow a recording. Play a short audio clip and repeat softly along with the speaker. You do not need to catch every word; copying the melody and pace is the goal.",
      "Five: celebrate mistakes. In every session say at least one thing you are not sure is correct. Being corrected in class is exactly where learning happens.",
    ],
  },
  {
    slug: "listening-without-travel",
    categoryFa: "مهارت شنیداری",
    categoryEn: "Listening",
    date: "2026-10-10",
    minutes: 4,
    titleFa: "تمرین شنیداری بدون سفر به خارج",
    titleEn: "Listening practice without travelling abroad",
    excerptFa: "برای شنیدن نیاز به سفر نیست. با منابع کوتاه و تکرار هدفمند می‌توانید گوش خود را تربیت کنید.",
    excerptEn: "You do not need a trip to train your ear. Short resources and focused repetition are enough.",
    bodyFa: [
      "بسیاری از زبان‌آموزان فکر می‌کنند فقط در محیط زبان می‌توان شنیداری را تقویت کرد. واقعیت این است که گوش با تکرار کوتاه و توجه به جزئیات تربیت می‌شود. یک فایل یک‌دقیقه‌ای که پنج بار با هدف‌های متفاوت شنیده شود، از یک ساعت پخش بی‌هدف مؤثرتر است.",
      "بار اول فقط موضوع کلی را بگیرید. بار دوم ببینید آیا کلمه‌های آشنا را می‌شناسید. بار سوم متن پیاده‌شده را بخوانید. بار چهارم هم‌زمان با گوینده تکرار کنید و بار پنجم بدون نگاه کردن به متن، خلاصهٔ آنچه شنیده‌اید را بگویید.",
      "در پلتفرم، فایل‌های صوتی کلاس و تمرین‌های شنیداری در بخش محتوای آموزشی هر کلاس قرار می‌گیرند. با گوش دادن به فایل‌های کوتاه و ثبت تمرین، پیشرفت شما در برابر مسیر یادگیری شخصی‌تان نمایش داده می‌شود.",
      "اگر جایی از فایل را نمی‌فهمید، مکث کنید و حدس بزنید. حدس زدن فعال، ذهن را برای شنیدن بار بعد آماده‌تر می‌کند تا اینکه فوراً سراغ ترجمه بروید.",
    ],
    bodyEn: [
      "Many learners assume listening only improves in a country where the language is spoken. In fact the ear is trained by short repetition and attention to detail. One minute of audio heard five times with five different aims does more than an hour of passive playing.",
      "First time: catch the general topic. Second: notice which words you recognise. Third: read the transcript. Fourth: repeat along with the speaker. Fifth: without looking, summarise what you heard.",
      "On the platform, class audio files and listening exercises live in each class's learning materials. Listening to short files and logging your practice shows your progress against your personal learning roadmap.",
      "When a passage escapes you, pause and guess. Active guessing prepares your brain for the next listen better than reaching for a translation straight away.",
    ],
  },
];

export function shrink() {
  return ARTICLES.map((a) => ({ slug: a.slug, titleFa: a.titleFa, titleEn: a.titleEn, categoryFa: a.categoryFa, categoryEn: a.categoryEn, date: a.date, minutes: a.minutes }));
}

export function getArticle(slug: string) {
  return ARTICLES.find((a) => a.slug === slug) ?? null;
}

/** Gallery: renders of the virtual passage. These are architectural illustrations, labelled honestly as such. */
export const GALLERY: { src: string; stop: number; captionFa: string; captionEn: string; kind: "image" }[] = [
  { src: "/plates/stop-0.webp", stop: 0, kind: "image", captionFa: "ورودی گذر — نمای سه‌بعدی", captionEn: "Passage entrance — 3D still" },
  { src: "/plates/stop-1.webp", stop: 1, kind: "image", captionFa: "طاق A1 — نمای سه‌بعدی", captionEn: "Vault A1 — 3D still" },
  { src: "/plates/stop-2.webp", stop: 2, kind: "image", captionFa: "طاق A2 — نمای سه‌بعدی", captionEn: "Vault A2 — 3D still" },
  { src: "/plates/stop-3.webp", stop: 3, kind: "image", captionFa: "طاق B1 — نمای سه‌بعدی", captionEn: "Vault B1 — 3D still" },
  { src: "/plates/stop-4.webp", stop: 4, kind: "image", captionFa: "طاق B2 — نمای سه‌بعدی", captionEn: "Vault B2 — 3D still" },
  { src: "/plates/stop-5.webp", stop: 5, kind: "image", captionFa: "طاق C1 — نمای سه‌بعدی", captionEn: "Vault C1 — 3D still" },
  { src: "/plates/stop-6.webp", stop: 6, kind: "image", captionFa: "طاق C2 — نمای سه‌بعدی", captionEn: "Vault C2 — 3D still" },
  { src: "/plates/stop-7.webp", stop: 7, kind: "image", captionFa: "حیاط آموزشگاه — نمای سه‌بعدی", captionEn: "Academy courtyard — 3D still" },
];

export function pl(locale: Locale | string, fa: string, en: string) {
  return locale === "en" ? en : fa;
}
