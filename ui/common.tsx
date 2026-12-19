import { createContext, useContext, useEffect, useRef, useState } from "react";
import { Bookmark, Languages, Mic, Volume2, X } from "lucide-react";
import { capture, microphone, release } from "./media";
import { api, say, session, type Row, type State } from "./types";
import "../asset/mascot.js";
import "../asset/mascot.css";

export const Workspace = createContext<{
  s: State;
  change: (action: string, data?: Row) => Promise<any>;
  notify: (text: string) => void;
  go: (page: string) => void;
  open: (data: Row | null) => void;
  page: string;
  live: boolean;
}>(null!);
export const useApp = () => useContext(Workspace);
export function time(at: number) {
  return new Date(at * 1000).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
export function Raccoon({ emotion = "neutral", outfit = "none", gesture = "idle", speaking = false }) {
  const el = useRef<HTMLDivElement>(null),
    m = useRef<Row>(null);
  useEffect(() => {
    m.current = Mascot.create(el.current!);
    return () => m.current?.destroy();
  }, []);
  useEffect(() => {
    m.current!.setOutfit(outfit).setGesture(gesture).setEmotion(emotion).setSpeaking(speaking);
  }, [emotion, outfit, gesture, speaking]);
  return <div ref={el} className="momo" />;
}
export function Actions({
  text,
  context = "",
  detail,
  category = "expression",
  saved = false,
  language,
}: {
  text: string;
  context?: string;
  detail?: Row;
  category?: string;
  saved?: boolean;
  language?: string;
}) {
  const { s, change, open, notify } = useApp();
  return (
    <span className="actions">
      <button title="Listen" onClick={() => say(text, language || s.prefs.target)}>
        <Volume2 />
      </button>
      <button title="Practice" onClick={() => open({ practice: text })}>
        <Mic />
      </button>
      {!saved && (
        <button
          className={s.card.some((c) => c.lang === s.prefs.target && c.text === text) ? "saved" : ""}
          title="Save"
          onClick={async () => {
            await change("save", { text, category, context, detail });
            notify("Saved · " + text);
          }}
        >
          <Bookmark />
        </button>
      )}
    </span>
  );
}
export function Words({ text, bad = [] }: { text: string; bad?: string[] }) {
  const { open, s } = useApp();
  const words = new Intl.Segmenter(s.prefs.target, { granularity: "word" }).segment(text);
  return (
    <span>
      {Array.from(words, (w) =>
        w.isWordLike ? (
          <span
            key={w.index}
            className={"word " + (bad.includes(w.segment.toLowerCase()) ? "weak" : "")}
            onClick={() => open({ word: getSelection()?.toString().trim() || w.segment, context: text })}
          >
            {w.segment}
          </span>
        ) : (
          w.segment
        ),
      )}
    </span>
  );
}
function Scores({ scores }: { scores: Row }) {
  if (!Object.keys(scores).length) return null;
  return (
    <div className="scores">
      {Object.entries(scores).map(([key, n]) => (
        <span key={key}>
          {key} <strong>{n}</strong>
        </span>
      ))}
    </div>
  );
}
function Assessment({ r, compact = false }: { r: Row; compact?: boolean }) {
  const { open } = useApp(),
    a = r.acoustic;
  return (
    <>
      {a.notice && <p>{a.notice}</p>}
      {a.scores && (
        <>
          <Scores scores={a.scores} />
          <details open={!compact}>
            <summary>Word and sound scores</summary>
            <small>{a.heard}</small>
            <div className="row wrap">
              {a.words.map((w: Row, i: number) => (
                <button
                  key={i}
                  className={(w.score != null && w.score < 75) || w.issue !== "None" ? "weak" : ""}
                  onClick={() =>
                    open({ word: w.text, context: r.text, clip: r.recorded ? r.id : null, detailPhone: w })
                  }
                >
                  {w.text} {w.score}{" "}
                  {w.phones
                    .filter((p: Row) => p.score < 75)
                    .map((p: Row) => "/" + p.phone + "/")
                    .join(" ")}
                </button>
              ))}
            </div>
          </details>
        </>
      )}
      {r.recorded && <audio controls src={"/audio/" + r.id} />}
    </>
  );
}
export function Turn({ r }: { r: Row }) {
  const { s, page, change } = useApp();
  const [translated, setTranslated] = useState(false);
  const n = r.notes;
  const user = r.role === "user";
  const show =
    s.prefs.feedback !== "ask" &&
    (page !== "Companion" || (s.prefs.mode !== "companion" && s.prefs.feedback === "now" && !n.sensitive));
  return (
    <article className={"turn " + (user ? "user" : "")}>
      <div className="row between">
        <small>
          {r.reference ? "Practice" : user ? "You" : r.interpret ? "Translation" : "Momo"} {time(r.at)}
        </small>
        <span className="actions">
          {n.translation && (
            <button
              title={translated ? "Hide translation" : "Show translation"}
              aria-pressed={translated}
              onClick={() => setTranslated(!translated)}
            >
              <Languages />
            </button>
          )}
          <Actions text={r.text} language={r.language} />
        </span>
      </div>
      <div className="sentence">
        <Words
          text={r.text}
          bad={r.acoustic.words
            ?.filter((w: Row) => w.score != null && w.score < 75)
            .map((w: Row) => w.text.toLowerCase())}
        />
      </div>
      {translated && n.translation && <div className="muted">{n.translation}</div>}
      {r.failed && <button onClick={() => change("resend", { id: r.id })}>No reply · Retry message</button>}
      {n.error && <button onClick={() => change("retry", { id: r.id })}>{n.error}</button>}
      {r.pending && <small>Preparing feedback…</small>}
      {(n.highlight ||
        n.native ||
        n.correction ||
        n.explanation ||
        Object.keys(n.scores || {}).length > 0 ||
        r.recorded ||
        r.acoustic.scores ||
        r.acoustic.notice) && (
        <details open={show && user}>
          <summary>{user ? "Speaking notes" : "Phrase to keep"}</summary>
          <Assessment r={r} compact={page === "Companion"} />
          <Scores scores={n.scores || {}} />
          {[
            ["correction", "Correction"],
            ["native", "Natural"],
            ["informal", "Casual"],
            ["advanced", "Advanced"],
            ["highlight", "Highlight"],
          ]
            .filter(
              ([key], i, all) =>
                n[key] &&
                (key === "highlight" || n[key] !== r.text) &&
                !all.slice(0, i).some(([previous]) => n[key] === n[previous]),
            )
            .map(
              ([key, label]) =>
                n[key] && (
                  <div key={key} className="suggest">
                    <small>{label}</small>
                    <Words text={n[key]} />
                    <Actions text={n[key]} context={r.text} />
                  </div>
                ),
            )}
          {n.grammar?.length > 0 && n.correction && <small>{n.grammar.join(" · ")}</small>}
          {n.explanation && <p>{n.explanation}</p>}
          {n.usage_note && (
            <p>
              <b>When to use it</b> · {n.usage_note}
            </p>
          )}
        </details>
      )}
      {page !== "Companion" && (
        <button className="subtle" onClick={() => change("delete", { id: r.id })}>
          Delete message
        </button>
      )}
    </article>
  );
}
function Dictionary({ data }: { data: Row }) {
  const { word, context, clip, detailPhone: w } = data;
  const [d, set] = useState<Row | null>(null);
  const { s } = useApp();
  useEffect(() => {
    let active = true;
    set(null);
    api("lookup", { text: word, context })
      .then((v) => {
        if (active) set(v);
      })
      .catch((e) => set({ meaning: e.message }));
    return () => {
      active = false;
    };
  }, [word, context]);
  return (
    <>
      <h2>{word}</h2>
      <div className="row">
        <b>{d?.ipa}</b>
        <Actions
          text={word}
          context={context}
          detail={d ?? undefined}
          category={word.includes(" ") ? "expression" : "word"}
        />
        <button onClick={() => say(word, s.prefs.target, 0.65)}>Slow</button>
      </div>
      {w && (
        <>
          <h4>Sound scores</h4>
          <Scores
            scores={Object.fromEntries(
              w.phones.map((p: Row, i: number) => [i + 1 + " · /" + p.phone + "/", p.score]),
            )}
          />
        </>
      )}
      {clip && (
        <button
          onClick={() => {
            const a = new Audio("/audio/" + clip);
            a.currentTime = w.offset;
            a.onplaying = () => setTimeout(() => a.pause(), w.duration * 1000);
            void a.play();
          }}
        >
          Play my recording
        </button>
      )}
      {context && <blockquote>{context}</blockquote>}
      {d ? (
        <>
          <h3>{d.meaning}</h3>
          <p>{d.definition}</p>
          {d.senses?.length > 0 && <p>Other meanings {d.senses.join(" · ")}</p>}
          {d.example && (
            <>
              <h4>Example</h4>
              <Words text={d.example} />
              <Actions text={d.example} context={word} />
            </>
          )}
          {d.pairs?.length > 0 && (
            <>
              <h4>Common pairings</h4>
              {d.pairs.map((x: string) => (
                <div key={x}>
                  {x}
                  <Actions text={x} context={word} />
                </div>
              ))}
            </>
          )}
          {d.contrast && (
            <>
              <h4>Similar words</h4>
              <p>{d.contrast}</p>
            </>
          )}
          {d.mouth && (
            <>
              <h4>How to say it</h4>
              <p>{d.mouth}</p>
            </>
          )}
        </>
      ) : (
        <p>Looking it up…</p>
      )}
    </>
  );
}
function Practice({ text }: { text: string }) {
  const { s, change, notify, live, go, open } = useApp();
  const [rec, setRec] = useState(false);
  const stop = useRef<(discard?: boolean) => void>(() => {});
  const [waiting, setWaiting] = useState(false);
  const past = s.turn.filter((r) => r.reference === text);
  useEffect(() => {
    const end = () => {
      stop.current(true);
      setRec(false);
    };
    const off = desktop.onPause(end);
    return () => {
      off();
      end();
    };
  }, []);
  async function start() {
    if (rec) {
      stop.current();
      return;
    }
    setWaiting(true);
    const frames: number[] = [];
    let stream: MediaStream | undefined,
      cancelled = false;
    stop.current = () => {
      release(stream);
      cancelled = true;
    };
    try {
      stream = await microphone();
      if (cancelled) {
        release(stream);
        return;
      }
      const close = await capture(stream, (pcm) => {
        for (const v of new Uint8Array(pcm.buffer)) frames.push(v);
      });
      if (cancelled) {
        close();
        release(stream);
        return;
      }
      const timer = setTimeout(() => stop.current(), 29500);
      stop.current = async (discard = false) => {
        stop.current = () => {};
        clearTimeout(timer);
        release(stream);
        close();
        setRec(false);
        if (discard) return;
        let raw = "";
        for (let i = 0; i < Math.min(960000, frames.length); i += 8000)
          raw += String.fromCharCode(...frames.slice(i, i + 8000));
        await change("practice", { pcm: btoa(raw), text, session });
      };
      setRec(true);
    } catch {
      release(stream);
      notify("Microphone unavailable");
    } finally {
      setWaiting(false);
    }
  }
  return (
    <>
      <h2>Listen and repeat</h2>
      <blockquote>{text}</blockquote>
      <div className="row">
        <button onClick={() => say(text, s.prefs.target)}>Listen</button>
        <button onClick={() => say(text, s.prefs.target, 0.65)}>Slow</button>
        {live ? (
          <small>End your call before recording.</small>
        ) : !s.prefs.assess ? (
          <button
            onClick={() => {
              open(null);
              go("Settings");
            }}
          >
            Set up scoring
          </button>
        ) : (
          <button disabled={waiting} className="primary" onClick={start}>
            {rec ? "Stop and score" : "Record"}
          </button>
        )}
      </div>
      {past.slice(0, 5).map((r) => (
        <article key={r.id}>
          <small>{time(r.at)}</small>
          <Assessment r={r} />
          {!Object.keys(r.acoustic).length && "Scoring…"}
        </article>
      ))}
    </>
  );
}
export function Modal({ data }: { data: Row }) {
  const { open } = useApp();
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") open(null);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);
  return (
    <div
      className="veil"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) open(null);
      }}
    >
      <section className="modal">
        <button className="close" title="Close" onClick={() => open(null)}>
          <X />
        </button>
        {data.practice ? <Practice text={data.practice} /> : <Dictionary data={data} />}
      </section>
    </div>
  );
}
