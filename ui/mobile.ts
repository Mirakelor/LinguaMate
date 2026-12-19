import type { Row } from "./types";
declare global {
  interface Window {
    LMNative?: {
      speak: (text: string, language: string, speed: number) => void;
      saveFile: (name: string, blob: string) => void;
      article: (url: string) => void;
      notifications: () => void;
      quit: () => void;
      hasKeys: () => boolean;
      saveKeys: (keys: string) => boolean;
    };
  }
}
const native = window.LMNative;
if (native) {
  const bridge: typeof desktop = {
    mobile: true,
    device: async () => ({ packaged: true, secure: true, loginSupported: false, hasKeys: native.hasKeys() }),
    keys: async (keys: Row | null) => {
      if (!native.saveKeys(JSON.stringify(keys))) throw Error("Could not save service keys.");
    },
    saveFile: (name, data) =>
      new Promise((resolve) => {
        const chunks = [];
        for (let i = 0; i < data.length; i += 24576)
          chunks.push(btoa(String.fromCharCode(...data.subarray(i, i + 24576))));
        window.addEventListener("lm-save", (e) => resolve((e as CustomEvent<boolean>).detail), {
          once: true,
        });
        native.saveFile(name, chunks.join(""));
      }),
    onPause: (fn) => {
      window.addEventListener("lm-pause", fn);
      return () => window.removeEventListener("lm-pause", fn);
    },
    onPage: () => () => {},
    onInvite: () => () => {},
    ready: () => {},
    show: () => {},
    pet: () => {},
    login: async () => ({ loginSupported: false }),
    quit: () => native.quit(),
    article: (url) => native.article(url),
  };
  Object.defineProperty(window, "desktop", { value: bridge });
}
