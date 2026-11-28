import { addDays } from "./dates";
import type { ChatMsg, ContactFacts, CourseRef, ExtractOutput, Lang, LeadOutput, NlqOutput, QueryId, SummaryOutput } from "./schemas";
import type { GroupSeats } from "./context";

/**
 * Deterministic offline "AI". Used when there is no ANTHROPIC_API_KEY, when AI_DEMO_MODE=mock,
 * and as the heuristic fallback when a live call fails. Pure functions: easy to explain and to test.
 */

const money = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
const lastInbound = (msgs: ChatMsg[]) => [...msgs].reverse().find((m) => m.direction === "in")?.body ?? "";
const clientText = (msgs: ChatMsg[]) => msgs.filter((m) => m.direction === "in").map((m) => m.body).join("\n");
const snippet = (s: string, n = 60) => (s.length > n ? `${s.slice(0, n).trim()}...` : s);
const escapeRx = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// ---------------------------------------------------------------- intent / keywords
// Note: \b does not work with Cyrillic in JS, so word starts are matched loosely.
const RX = {
  price: /цен|стоим|сколько|прайс|price|cost|how much|баға|қанша|құны/i,
  trial: /пробн|trial|сынақ/i,
  schedule: /расписан|когда|во сколько|schedule|when|кесте|қашан|уақыт/i,
  enroll: /записа|записы|зарегистр|хочу на|enrol|sign up|register|жазыл|қалаймын|тіркел/i,
  pay: /оплат|купить|заплат|pay|buy|төле|сатып/i,
  complaint: /жалоб|недовол|ужас|плохо|complain|terrible|шағым|жаман/i,
  cold: /дорого|подумаю|потом|не нужно|не актуально|not interested|too expensive|maybe later|қымбат|ойланамын|кейін/i,
  // "мест" only at a word start (места / место), so "вместе" does not match.
  seats: /(^|[^а-яё])мест|свободн|осталось|набор|орын|seat|place|spot|availab|vacanc/i,
};

function detectIntent(text: string): LeadOutput["intent"] {
  if (RX.complaint.test(text)) return "complaint";
  if (RX.pay.test(text) || RX.enroll.test(text)) return "enroll";
  if (RX.trial.test(text)) return "trial_request";
  if (RX.price.test(text)) return "price_inquiry";
  if (RX.schedule.test(text)) return "schedule_question";
  return text.trim() ? "info_request" : "other";
}

const ALIASES: RegExp[] = [
  /английск|english|ағылшын/i,
  /математ|math/i,
  /программ|python|coding|кодинг|бағдарлам/i,
  /робот|robot/i,
  /русск|russian|орыс/i,
  /шахмат|chess/i,
];

/** Match a course by full name, by a 5-letter stem of any name word, or by a topic alias (english / math / python ...). Also returns the regex that matched. */
function matchCourse(text: string, courses: CourseRef[]): { course: CourseRef; rx: RegExp } | null {
  for (const c of courses) {
    const name = c.name.toLowerCase();
    if (text.toLowerCase().includes(name)) return { course: c, rx: new RegExp(escapeRx(name), "i") };
    const stems = name.split(/[^a-zа-яёәғқңөұүһі0-9]+/i).filter((w) => w.length >= 5).map((w) => w.slice(0, 5));
    for (const st of stems) if (text.toLowerCase().includes(st)) return { course: c, rx: new RegExp(escapeRx(st), "i") };
    for (const a of ALIASES) if (a.test(text) && a.test(c.name)) return { course: c, rx: a };
  }
  return null;
}
const mentionedCourse = (text: string, courses: CourseRef[]) => matchCourse(text, courses)?.course ?? null;

// ---------------------------------------------------------------- reply (feature a)
export const FALLBACK_REPLY: Record<Lang, string> = {
  ru: "Здравствуйте! Спасибо за обращение. Подскажите, пожалуйста, возраст ребёнка и какое направление вас интересует — мы всё расскажем и предложим удобное время.",
  kk: "Сәлеметсіз бе! Хабарласқаныңыз үшін рахмет. Баланың жасын және қандай бағыт қызықтыратынын айтыңызшы — барлығын түсіндіріп, қолайлы уақыт ұсынамыз.",
  en: "Hello! Thank you for getting in touch. Could you tell us your child's age and which subject you are interested in? We will explain everything and suggest a convenient time.",
};

/** Answer "are there free places?" from the live group_availability() numbers. */
function seatsReply(lang: Lang, text: string, courses: CourseRef[], groups: GroupSeats[]): string {
  const course = mentionedCourse(text, courses);
  const relevant = (course ? groups.filter((g) => g.course_id === course.id) : groups).slice(0, 3);
  const L = {
    ru: {
      hi: "Здравствуйте! ",
      line: (g: GroupSeats) =>
        `«${g.group_name}»${g.schedule ? ` (${g.schedule})` : ""}: ${g.free_seats > 0 ? `свободных мест — ${g.free_seats}` : "мест нет, можем записать в лист ожидания"}`,
      none: course ? `Сейчас по курсу «${course.name}» нет открытых групп, но мы можем записать вас в лист ожидания. ` : "Сейчас нет открытых групп. ",
      ask: "Записать вас на бесплатное пробное занятие?",
    },
    kk: {
      hi: "Сәлеметсіз бе! ",
      line: (g: GroupSeats) =>
        `«${g.group_name}»${g.schedule ? ` (${g.schedule})` : ""}: ${g.free_seats > 0 ? `бос орын — ${g.free_seats}` : "бос орын жоқ, күту тізіміне жаза аламыз"}`,
      none: course ? `Қазір «${course.name}» курсы бойынша ашық топ жоқ, бірақ күту тізіміне жаза аламыз. ` : "Қазір ашық топтар жоқ. ",
      ask: "Сізді тегін сынақ сабаққа жазайық па?",
    },
    en: {
      hi: "Hello! ",
      line: (g: GroupSeats) =>
        `"${g.group_name}"${g.schedule ? ` (${g.schedule})` : ""}: ${g.free_seats > 0 ? `${g.free_seats} free seat${g.free_seats === 1 ? "" : "s"}` : "full, we can add you to the waiting list"}`,
      none: course ? `There are no open groups for "${course.name}" right now, but we can add you to the waiting list. ` : "There are no open groups right now. ",
      ask: "Shall we book you a free trial lesson?",
    },
  }[lang];
  if (!relevant.length) return L.hi + L.none + L.ask;
  return `${L.hi}${relevant.map(L.line).join("; ")}. ${L.ask}`;
}

export function mockReply(lang: Lang, messages: ChatMsg[], courses: CourseRef[], groups: GroupSeats[] = []): string {
  const last = lastInbound(messages);
  if (RX.seats.test(last)) return seatsReply(lang, clientText(messages), courses, groups);
  const intent = detectIntent(last);
  const course = mentionedCourse(clientText(messages), courses) ?? courses[0] ?? null;
  const T = {
    ru: {
      hi: "Здравствуйте! ",
      price: (c: CourseRef) => `Курс «${c.name}» стоит ${money(c.price_kzt)} ₸ в месяц. `,
      trial: "Можем записать вас на бесплатное пробное занятие. Какой день и время вам удобны?",
      schedule: "Занятия проходят 2–3 раза в неделю, расписание подберём под вас. Какое время удобно — утро, день или вечер?",
      enroll: "Конечно, запишем! Подскажите возраст ребёнка и удобный день для первого занятия.",
      complaint: "Приносим извинения за неудобства. Расскажите, пожалуйста, что произошло — мы обязательно разберёмся.",
      info: "Спасибо за вопрос! Подскажите возраст ребёнка и направление — и я подробно расскажу.",
    },
    kk: {
      hi: "Сәлеметсіз бе! ",
      price: (c: CourseRef) => `«${c.name}» курсының бағасы айына ${money(c.price_kzt)} ₸. `,
      trial: "Сізді тегін сынақ сабаққа жаза аламыз. Қай күн және қандай уақыт қолайлы?",
      schedule: "Сабақтар аптасына 2–3 рет өтеді, кестені сізге байланысты таңдаймыз. Қай уақыт қолайлы — таңертең, түсте немесе кешке?",
      enroll: "Әрине, жазамыз! Баланың жасын және алғашқы сабаққа қолайлы күнді айтыңызшы.",
      complaint: "Қолайсыздық үшін кешіріңіз. Не болғанын жазыңызшы, міндетті түрде шешеміз.",
      info: "Сұрағыңызға рахмет! Баланың жасын және бағытын айтыңызшы, егжей-тегжейлі жауап беремін.",
    },
    en: {
      hi: "Hello! ",
      price: (c: CourseRef) => `The "${c.name}" course costs ${money(c.price_kzt)} KZT per month. `,
      trial: "We can book you a free trial lesson. Which day and time suit you?",
      schedule: "Classes run 2-3 times a week and we will fit the schedule to you. Which time works best - morning, afternoon or evening?",
      enroll: "Of course, let's get you enrolled! Please tell us your child's age and a convenient day for the first lesson.",
      complaint: "We are sorry for the inconvenience. Please tell us what happened and we will sort it out.",
      info: "Thanks for your question! Tell us your child's age and the subject and we will give you the details.",
    },
  }[lang];

  switch (intent) {
    case "price_inquiry":
      return T.hi + (course ? T.price(course) : "") + T.trial;
    case "trial_request":
      return T.hi + T.trial;
    case "schedule_question":
      return T.hi + T.schedule;
    case "enroll":
      return T.hi + (course ? T.price(course) : "") + T.enroll;
    case "complaint":
      return T.complaint;
    default:
      return T.hi + T.info;
  }
}

// ---------------------------------------------------------------- lead temperature (feature c)
const LEAD_TEXT: Record<Lang, { reason: Record<LeadOutput["temperature"], string>; action: Record<LeadOutput["intent"], string> }> = {
  ru: {
    reason: {
      hot: "Клиент готов записаться или оплатить — явная мотивация.",
      warm: "Клиент интересуется условиями, но ещё не принял решение.",
      cold: "Нет признаков интереса или клиент откладывает решение.",
    },
    action: {
      enroll: "Предложить дату первого занятия и создать сделку.",
      price_inquiry: "Отправить цену и предложить бесплатное пробное занятие.",
      trial_request: "Забронировать пробное занятие на удобное время.",
      schedule_question: "Отправить расписание и уточнить удобное время.",
      complaint: "Позвонить клиенту и предложить решение.",
      info_request: "Уточнить возраст и направление, предложить пробное.",
      other: "Задать уточняющий вопрос и продолжить диалог.",
    },
  },
  kk: {
    reason: {
      hot: "Клиент жазылуға немесе төлеуге дайын — нақты мотивация бар.",
      warm: "Клиент шарттарға қызығушылық танытты, бірақ әлі шешім қабылдаған жоқ.",
      cold: "Қызығушылық белгісі жоқ немесе клиент шешімді кейінге қалдыруда.",
    },
    action: {
      enroll: "Алғашқы сабақ күнін ұсынып, мәміле жасаңыз.",
      price_inquiry: "Бағаны жіберіп, тегін сынақ сабақты ұсыныңыз.",
      trial_request: "Қолайлы уақытқа сынақ сабағын жазыңыз.",
      schedule_question: "Кестені жіберіп, қолайлы уақытты нақтылаңыз.",
      complaint: "Клиентке хабарласып, шешім ұсыныңыз.",
      info_request: "Бала жасы мен бағытын нақтылап, сынақ сабақты ұсыныңыз.",
      other: "Нақтылаушы сұрақ қойып, сөйлесуді жалғастырыңыз.",
    },
  },
  en: {
    reason: {
      hot: "The client is ready to enrol or pay - clear buying intent.",
      warm: "The client is interested in the terms but has not decided yet.",
      cold: "No signs of interest, or the client is postponing the decision.",
    },
    action: {
      enroll: "Propose a first-lesson date and create a deal.",
      price_inquiry: "Send the price and offer a free trial lesson.",
      trial_request: "Book the trial lesson at a convenient time.",
      schedule_question: "Send the schedule and ask for a convenient time.",
      complaint: "Call the client and offer a solution.",
      info_request: "Ask for the child's age and subject, offer a trial.",
      other: "Ask a clarifying question and keep the dialogue going.",
    },
  },
};

export function mockLead(lang: Lang, messages: ChatMsg[]): LeadOutput {
  const text = clientText(messages);
  const last = lastInbound(messages);
  const intent = detectIntent(last || text);
  let temperature: LeadOutput["temperature"] = "warm";
  if (!text.trim() || RX.cold.test(last)) temperature = "cold";
  else if (intent === "enroll" || intent === "trial_request" || RX.pay.test(text)) temperature = "hot";
  return { temperature, intent, reason: LEAD_TEXT[lang].reason[temperature], next_action: LEAD_TEXT[lang].action[intent] };
}

// ---------------------------------------------------------------- contact summary (feature d)
export function mockSummary(lang: Lang, messages: ChatMsg[], facts: ContactFacts): SummaryOutput {
  const left = facts.groups.reduce((s, g) => s + g.lessons_left, 0);
  const recent = facts.attendance.slice(0, 4);
  const missed = recent.filter((a) => !a.present).length;
  const lastPay = facts.payments[0];
  const last = snippet(lastInbound(messages) || "-");
  const groupNames = facts.groups.map((g) => g.group).join(", ");

  const L = {
    ru: {
      b1: `Последнее обращение клиента: «${last}».`,
      b2: facts.groups.length ? `Осталось занятий: ${left} (${groupNames}).` : "Пока не записан ни в одну группу.",
      b3: recent.length ? `Посещаемость: пропущено ${missed} из последних ${recent.length} занятий.` : "Данных о посещаемости пока нет.",
      low: `Осталось мало занятий: ${left}`,
      miss: `Пропущено ${missed} из ${recent.length} занятий`,
      pay: lastPay ? `Последняя оплата: ${money(lastPay.amount_kzt)} ₸` : "Оплат нет",
      none: "Лишних рисков не видно",
    },
    kk: {
      b1: `Клиенттің соңғы хабарласуы: «${last}».`,
      b2: facts.groups.length ? `Қалған сабақ: ${left} (${groupNames}).` : "Күні бүгін ешбір топқа жазылмаған.",
      b3: recent.length ? `Қатысу: соңғы ${recent.length} сабақтан ${missed} сабақ қалып қойған.` : "Қатысу туралы дерек әзірге жоқ.",
      low: `Сабақ аз қалды: ${left}`,
      miss: `${recent.length} сабақтан ${missed} сабақ қалып қойды`,
      pay: lastPay ? `Соңғы төлем: ${money(lastPay.amount_kzt)} ₸` : "Төлемдер жоқ",
      none: "Қосымша қауіп көрінбейді",
    },
    en: {
      b1: `Client's latest message: "${last}".`,
      b2: facts.groups.length ? `Lessons left: ${left} (${groupNames}).` : "Not enrolled in any group yet.",
      b3: recent.length ? `Attendance: missed ${missed} of the last ${recent.length} lessons.` : "No attendance data yet.",
      low: `Only ${left} lessons left`,
      miss: `Missed ${missed} of ${recent.length} lessons`,
      pay: lastPay ? `Last payment: ${money(lastPay.amount_kzt)} KZT` : "No payments",
      none: "No extra risk signals",
    },
  }[lang];

  // Churn heuristic over hard facts only: few lessons left, missed classes, no payments.
  const signals: string[] = [];
  let score = 0;
  if (facts.groups.length && left <= 2) {
    score += left <= 0 ? 2 : 1;
    signals.push(L.low);
  }
  if (missed >= 1) {
    score += missed >= 2 ? 2 : 1;
    signals.push(L.miss);
  }
  if (!lastPay) score += 1;
  signals.push(L.pay);
  if (score === 0) signals.push(L.none);
  const churn_risk: SummaryOutput["churn_risk"] = score >= 3 ? "high" : score >= 1 ? "medium" : "low";
  return { bullets: [L.b1, L.b2, L.b3], churn_risk, signals };
}

// ---------------------------------------------------------------- extraction (feature b)
const DAY_RX: [ExtractOutput["preferred_days"][number], RegExp][] = [
  ["mon", /понедельник|monday|дүйсенбі/i],
  ["tue", /вторник|tuesday|сейсенбі/i],
  ["wed", /сред[ауы]|wednesday|сәрсенбі/i],
  ["thu", /четверг|thursday|бейсенбі/i],
  ["fri", /пятниц|friday|жұма/i],
  ["sat", /суббот|saturday|сенбі/i],
  ["sun", /воскресен|sunday|жексенбі/i],
];
const TIME_RX: [NonNullable<ExtractOutput["preferred_time"]>, RegExp][] = [
  ["morning", /утр|morning|таңертең/i],
  ["afternoon", /днём|днем|после обеда|afternoon|түстен кейін|күндіз/i],
  ["evening", /вечер|evening|кеш/i],
];

/** First sentence of the client's text that matches `rx` - used as the evidence quote. */
function sentenceWith(text: string, rx: RegExp): string | null {
  for (const s of text.split(/(?<=[.!?\n])\s*/)) if (rx.test(s)) return s.trim().slice(0, 140);
  return null;
}

export function mockExtract(messages: ChatMsg[], courses: CourseRef[]): ExtractOutput {
  const text = clientText(messages);
  const evidence: ExtractOutput["evidence"] = [];
  const note = (field: string, rx: RegExp) => {
    const quote = sentenceWith(text, rx);
    if (quote) evidence.push({ field, quote });
  };

  const found = matchCourse(text, courses);
  const course = found?.course ?? null;
  if (found) note("course_name", found.rx);

  const ageRx = /(\d{1,2})\s*(?:лет|года|год|жас|years?|y\.?o\b|yo\b)/i;
  const ageM = text.match(ageRx) ?? text.match(/(?:возраст|age|жасы|ребенку|ребёнку|сыну|дочери)\D{0,12}(\d{1,2})\b/i);
  const child_age = ageM && +ageM[1] >= 2 && +ageM[1] <= 18 ? +ageM[1] : null;
  if (child_age) note("child_age", /\d{1,2}\s*(?:лет|года|год|жас|years?|y\.?o|yo)|возраст|age|жасы|ребенку|ребёнку|сыну|дочери/i);

  const budRx = /(\d[\d\s.,]*)\s*(к(?![а-яёa-z])|тыс|k\b|тг|тенге|₸|kzt|tenge)/i;
  const budM = text.match(budRx);
  let budget_kzt: number | null = null;
  if (budM) {
    const n = parseFloat(budM[1].replace(/\s/g, "").replace(",", "."));
    const mult = /^(к|тыс|k)/i.test(budM[2]) ? 1000 : 1;
    if (!Number.isNaN(n)) budget_kzt = Math.round(n * mult);
    note("budget_kzt", budRx);
  }

  const preferred_days = DAY_RX.filter(([, rx]) => rx.test(text)).map(([d]) => d);
  if (preferred_days.length) note("preferred_days", new RegExp(DAY_RX.filter(([d]) => preferred_days.includes(d)).map(([, r]) => r.source).join("|"), "i"));

  let preferred_time: ExtractOutput["preferred_time"] = null;
  for (const [t, rx] of TIME_RX) {
    if (rx.test(text)) {
      preferred_time = t;
      note("preferred_time", rx);
      break;
    }
  }

  const phoneRx = /(?:\+?7|8)[\s\-().]*\d{3}[\s\-().]*\d{3}[\s\-.]*\d{2}[\s\-.]*\d{2}/;
  const contact_phone = text.match(phoneRx)?.[0].trim() ?? null;
  if (contact_phone) note("contact_phone", phoneRx);

  return finishExtract(
    {
      course_id: course?.id ?? null,
      course_name: course?.name ?? null,
      child_age,
      budget_kzt,
      preferred_days,
      preferred_time,
      contact_phone,
      missing_fields: [],
      evidence,
    },
    courses,
  );
}

/** Server-side clean-up applied to BOTH mock and live output: validate course id, recompute missing fields. */
export function finishExtract(o: ExtractOutput, courses: CourseRef[]): ExtractOutput {
  const course = courses.find((c) => c.id === o.course_id) ?? null;
  const out: ExtractOutput = {
    ...o,
    course_id: course?.id ?? null,
    course_name: course?.name ?? o.course_name,
    budget_kzt: o.budget_kzt && o.budget_kzt > 0 ? o.budget_kzt : null,
    child_age: o.child_age && o.child_age > 0 && o.child_age < 100 ? o.child_age : null,
  };
  out.missing_fields = [
    !out.course_id && !out.course_name ? "course" : null,
    out.child_age == null ? "child_age" : null,
    out.budget_kzt == null ? "budget_kzt" : null,
    out.preferred_time == null && out.preferred_days.length === 0 ? "preferred_time" : null,
    !out.contact_phone ? "contact_phone" : null,
  ].filter((x): x is string => !!x);
  return out;
}

// ---------------------------------------------------------------- natural-language analytics (feature e)
export function mockNlq(question: string, today: string): NlqOutput {
  const q = question.toLowerCase();
  let query_id: QueryId = "unsupported";
  if (/отто|ушедш|ушл|уйд|уйт|уход|брос|риск|churn|leave|кет|қауіп/.test(q)) query_id = "churn_list";
  else if (/выруч|доход|оплат|revenue|income|sales|түсім|кіріс/.test(q)) query_id = "revenue_by_course";
  else if (/конверс|conversion|айналым/.test(q)) query_id = "conversion_rate";
  else if (/пробн|trial|сынақ/.test(q)) query_id = "count_trials";
  else if (/лид|заявк|обращен|lead|new client|спрос|жаңа клиент|өтінім/.test(q)) query_id = "new_leads";

  let from = addDays(today, -30);
  let to = today;
  const monday = (d: string) => addDays(d, -((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7));
  if (/прошл\p{L}* недел|last week|өткен апта/u.test(q)) {
    from = addDays(monday(today), -7);
    to = addDays(from, 6);
  } else if (/прошл\p{L}* месяц|last month|өткен ай/u.test(q)) {
    to = addDays(`${today.slice(0, 8)}01`, -1);
    from = `${to.slice(0, 8)}01`;
  } else if (/сегодня|today|бүгін/.test(q)) from = today;
  else if (/вчера|yesterday|кеше/.test(q)) from = to = addDays(today, -1);
  else if (/недел|week|апта/.test(q)) from = monday(today);
  else if (/месяц|month|\bай\b|айда/.test(q)) from = `${today.slice(0, 8)}01`;
  else if (/год|year|жыл/.test(q)) from = `${today.slice(0, 4)}-01-01`;
  return { query_id, from, to };
}
