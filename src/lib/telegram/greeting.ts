/** Bot-side texts (sent to Telegram users, not part of the web UI i18n). */
export type BotLocale = "en" | "ru" | "kk";

export function pickLocale(languageCode?: string | null): BotLocale {
  const code = (languageCode ?? "").toLowerCase().slice(0, 2);
  return code === "en" || code === "kk" ? code : "ru";
}

const GREETINGS: Record<BotLocale, string> = {
  en: "Hello! Thanks for writing to us. A manager will reply shortly. We store your name and messages only to consult you about courses; you can ask us to delete them at any time.",
  ru: "Здравствуйте! Спасибо, что написали нам. Менеджер ответит в ближайшее время. Мы храним ваше имя и сообщения только для консультации по курсам; вы можете попросить нас удалить их в любой момент.",
  kk: "Сәлеметсіз бе! Бізге жазғаныңызға рахмет. Менеджер жақын арада жауап береді. Атыңыз бен хабарламаларыңыз тек курстар бойынша кеңес беру үшін сақталады; оларды кез келген уақытта жоюды сұрай аласыз.",
};

export const greetingFor = (locale: BotLocale) => GREETINGS[locale];
