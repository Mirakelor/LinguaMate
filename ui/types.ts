export type Row = Record<string, any>;
export type State = {
  needsSetup: boolean;
  demo: boolean;
  prefs: Row;
  weather: Row;
  warning: string;
  issues: Row[];
  calendar: Row[];
  speech: boolean;
  turn: Row[];
  memory: Row[];
  topic: Row[];
  news: Row[];
  card: Row[];
  invite: Row[];
  stats: Row;
  coaching: Row;
  due: string[];
};
declare global {
  const Mascot: { create: (el: HTMLElement) => Row; OUTFITS: string[] };
  const desktop: {
    device: () => Promise<Row>;
    login: (value: boolean) => Promise<Row>;
    keys: (keys: Row | null) => Promise<void>;
    saveFile: (name: string, bytes: Uint8Array) => Promise<boolean>;
    mobile?: boolean;
    ready: () => void;
    show: (page?: string) => void;
    pet: () => void;
    quit: () => void;
    article: (url: string) => void;
    onPage: (fn: (page: string) => void) => () => void;
    onInvite: (fn: (item: Row) => void) => () => void;
    onPause: (fn: () => void) => () => void;
  };
}
export async function api(action: string, body: Row = {}) {
  const r = await fetch("/api/" + action, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok) throw Error(data.error || "Service unavailable");
  return data;
}
export const languages: Record<string, string> = {
  en: "English",
  zh: "Chinese",
  ja: "Japanese",
  ko: "Korean",
  fr: "French",
  de: "German",
  es: "Spanish",
  pt: "Portuguese",
  it: "Italian",
  ru: "Russian",
  tr: "Turkish",
  el: "Greek",
  id: "Indonesian",
  ms: "Malay",
};
export let session = crypto.randomUUID();
export function beginSession() {
  session = crypto.randomUUID();
}
export function say(text: string, lang: string, speed = 1) {
  if (window.LMNative) return window.LMNative.speak(text, lang, speed);
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  u.rate = speed;
  speechSynthesis.speak(u);
}
