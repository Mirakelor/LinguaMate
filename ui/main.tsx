import "./mobile";
import { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  MessageCircle,
  Heart,
  Sparkles,
  AudioLines,
  Coffee,
  Telescope,
  Wind,
  ArrowUpRight,
  ArrowRight,
  ChevronDown,
  Ellipsis,
  Globe,
  Bell,
  MicOff,
  MessagesSquare,
  BookOpen,
  Mic,
  Repeat2,
  ChartNoAxesColumn,
  Compass,
  Settings,
  PanelTop,
  Send,
  PhoneOff,
  Video,
  MonitorUp,
  Speech,
  Languages,
  BellOff,
  Search,
  X,
  Sun,
  CloudRain,
  ChevronRight,
} from "lucide-react";
import { api, beginSession, languages, say, session, type Row, type State } from "./types";
import { Live } from "./media";
import { Modal, Raccoon, Turn, Workspace } from "./common";
import { Pages, modes } from "./pages";
import "./style.css";

const nav = {
  Companion: MessageCircle,
  History: MessagesSquare,
  Library: BookOpen,
  Pronunciation: Mic,
  Review: Repeat2,
  Progress: ChartNoAxesColumn,
  Memories: Heart,
  Interests: Compass,
  Settings: Settings,
};
function Pet() {
  const [r, set] = useState<Row>({});
  const [p, prefs] = useState<Row>({});
  const [speaking, speak] = useState(false);
  const voice = useRef<Live | null>(null);
  const stop = () => {
    voice.current?.close();
    voice.current = null;
    speak(false);
    speechSynthesis.cancel();
  };
  useEffect(() => {
    const poll = async () => {
      const s = await api("pet");
      prefs(s.prefs);
      if (s.prefs.quiet || s.prefs.proactive !== 4 || s.invite[0]?.status !== "pending") stop();
      set(s.prefs.quiet || !s.prefs.proactive ? {} : s.invite.find((x: Row) => x.status === "pending") || {});
    };
    void poll();
    const timer = setInterval(poll, 5000);
    const off = desktop.onInvite(async (item) => {
      set(item);
      if (item.level !== 4) return;
      const s = await api("pet");
      if (s.prefs.quiet || s.prefs.proactive !== 4 || s.invite[0]?.status !== "pending") return;
      if (s.demo) say(item.text, s.prefs.target, s.prefs.speed);
      else
        voice.current = new Live(
          (event) => {
            if (event.end) speak(false);
            else if ("speaking" in event) speak(event.speaking);
          },
          false,
          false,
          "",
          item.id,
        );
    });
    const pause = desktop.onPause(stop);
    return () => {
      clearInterval(timer);
      off();
      pause();
    };
  }, []);
  const show = () => {
    stop();
    desktop.show("Companion");
  };
  return (
    <div className="pet">
      {r.level > 1 && (
        <div className="bubble">
          <button
            title="Later"
            onClick={async () => {
              stop();
              await api("react", { id: r.id, status: "dismissed" });
              set({});
            }}
          >
            <X />
          </button>
          <div onClick={show}>{r.text}</div>
        </div>
      )}
      <div className="petbody">
        <div className="grip" title="Drag Momo">
          •••
        </div>
        <button title="Open LinguaMate" onClick={show}>
          <Raccoon
            speaking={speaking}
            emotion={p.quiet ? "sleepy" : r.id ? "happy" : "neutral"}
            gesture={r.id ? "handoff" : "idle"}
            outfit={p.outfit}
          />
        </button>
        <button className="hide" title="Hide" onClick={desktop.pet}>
          <X />
        </button>
      </div>
    </div>
  );
}
function CallTimer() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const t = setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <time>
      {String(Math.floor(seconds / 60)).padStart(2, "0")}:{String(seconds % 60).padStart(2, "0")}
    </time>
  );
}

function LanguageSetup({ save }: { save: (native: string, target: string) => Promise<void> }) {
  const [native, setNative] = useState("");
  const [target, setTarget] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  return (
    <div className="setup">
      <div className="stage" aria-hidden="true">
        <div className="friend">
          <Raccoon emotion="happy" gesture="handoff" />
        </div>
      </div>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (saving || !native || !target) return;
          setSaving(true);
          try {
            await save(native, target);
          } catch {
            setSaving(false);
            setError("Couldn’t save your languages. Please try again.");
          }
        }}
      >
        <div className="brand">
          <img src="/icon.png" alt="" />
          LinguaMate
        </div>
        <h1>Hi, I’m Momo!</h1>
        <p>Let’s choose the languages we’ll use together.</p>
        {[
          { label: "My native language", value: native, select: setNative, Icon: Globe },
          { label: "I want to learn", value: target, select: setTarget, Icon: BookOpen },
        ].map(({ label, value, select, Icon }) => (
          <label key={label}>
            {label}
            <span>
              <Icon />
              <select required value={value} onChange={(e) => select(e.target.value)}>
                <option value="" disabled>
                  Choose a language
                </option>
                {Object.entries(languages).map(([code, name]) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
              </select>
              <ChevronDown />
            </span>
          </label>
        ))}
        <button className="primary" disabled={saving || !native || !target}>
          {saving ? "Saving…" : "Get started"} <ArrowRight />
        </button>
        {error ? <p role="alert">{error}</p> : <small>You can change both languages in Settings.</small>}
      </form>
    </div>
  );
}

function App() {
  const [offline, offlineState] = useState(!navigator.onLine);
  const [unreachable, serviceError] = useState(false);
  const [s, state] = useState<State>();
  const [page, setPage] = useState("Companion");
  const [more, expand] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const [message, write] = useState("");
  const [dialog, open] = useState<Row | null>(null);
  const [notice, notify] = useState("");
  const [call, setCall] = useState<Row>({});
  const [pending, busy] = useState(false);
  const current = useRef<Live | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const seq = useRef(0),
    version = useRef("");
  const refresh = useCallback(async () => {
    const n = ++seq.current;
    let next;
    try {
      next = await api("state", { version: version.current });
      if (n === seq.current) serviceError(false);
    } catch {
      if (n === seq.current) serviceError(true);
      return;
    }
    if (n === seq.current && !next.unchanged) {
      version.current = next.version;
      state(next);
    }
  }, []);
  const go = useCallback((p: string) => {
    if (p.startsWith("Chat")) {
      write("Let's talk about this: " + p.slice(4));
      p = "Companion";
    }
    setPage(p);
  }, []);
  useEffect(() => {
    void refresh();
    const network = () => offlineState(!navigator.onLine);
    window.addEventListener("offline", network);
    window.addEventListener("online", network);
    const timer = setInterval(refresh, 2000);
    const off = desktop.onPage(go);
    const pause = desktop.onPause(() => {
      current.current?.close();
      window.speechSynthesis?.cancel();
    });
    const error = (e: PromiseRejectionEvent) => {
      e.preventDefault();
      notify(e.reason?.message || "Request failed");
    };
    window.addEventListener("unhandledrejection", error);
    return () => {
      clearInterval(timer);
      off();
      pause();
      window.removeEventListener("offline", network);
      window.removeEventListener("online", network);
      window.removeEventListener("unhandledrejection", error);
    };
  }, [refresh, go]);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => notify(""), 4500);
      return () => clearTimeout(t);
    }
  }, [notice]);
  useEffect(() => {
    if (pinned.current) bottom.current?.scrollIntoView({ block: "end" });
  }, [s?.turn[0]?.id, s?.turn[0]?.pending, s?.invite[0]?.id, page, call.draft]);
  const change = useCallback(
    async (action: string, body: Row = {}) => {
      try {
        return await api(action, action === "prefs" ? body : { session, ...body });
      } finally {
        await refresh();
      }
    },
    [refresh],
  );
  useEffect(() => {
    if (s?.needsSetup === false) desktop.ready();
  }, [s?.needsSetup]);
  if (!s)
    return (
      <div className="loading">
        <Raccoon gesture="wait" />
        <p>{unreachable ? "Can’t reach the local service." : "Waking up Momo…"}</p>
        {unreachable && <button onClick={refresh}>Retry</button>}
      </div>
    );
  if (s.needsSetup)
    return (
      <LanguageSetup
        save={async (native, target) => {
          await change("prefs", { ...s.prefs, native, target });
        }}
      />
    );
  const p = s.prefs,
    weather = s.weather,
    hour = new Date().getHours();
  const invite = s.invite.find((r) => r.status === "pending" && !p.quiet && p.proactive);
  const transcript = s.turn
    .filter((r) => !r.reference)
    .slice(0, 35)
    .reverse();
  function emit(event: Row) {
    if (event.error) notify(event.error);
    if (event.reload) void refresh();
    if (event.end) {
      beginSession();
      current.current = null;
      setCall({});
      return;
    }
    setCall((last) => ({ ...last, ...event }));
  }
  async function start(interpret = false) {
    if (current.current || pending) return;
    beginSession();
    if (invite && !interpret) {
      await change("react", { id: invite.id, status: "accepted" });
      if (current.current) return;
    }
    setCall({ status: "Connecting…", interpret });
    current.current = new Live(
      emit,
      s!.demo,
      interpret,
      invite
        ? "Pick up from this invitation: " + invite.text
        : "Start with one short, personal question relevant to the time and context.",
    );
  }
  const ready = !!call.ready;
  const live = !!call.status;
  const greeting =
    hour < 6 ? "Hello" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const mood = s.turn.find((t) => t.role === "user" && t.notes.emotion && Date.now() / 1000 - t.at < 1800)
    ?.notes.emotion;
  return (
    <Workspace.Provider value={{ s, change, notify, go, open, page, live }}>
      {(unreachable || (!s.demo && offline)) && (
        <div role="status" className="network">
          {unreachable
            ? "Local service unavailable. Retrying…"
            : "Offline · Saved conversations and review are still available."}
        </div>
      )}
      <div className={"shell" + (live ? " onCall" : "")}>
        <aside className={more ? "expanded" : ""}>
          <div className="brand">
            <img src="/icon.png" alt="" />
            LinguaMate
          </div>
          {Object.entries(nav).map(([label, Icon], i) => (
            <div
              key={label}
              className={[0, 1, 2, 4].includes(i) ? "primaryNav" : label === "Settings" ? "preferences" : ""}
            >
              {[2, 6].includes(i) && <h6>{i === 2 ? "Study" : "Personal"}</h6>}
              <button
                aria-current={label === page ? "page" : undefined}
                className={label === page ? "active" : ""}
                onClick={() => {
                  expand(false);
                  go(label);
                }}
              >
                <Icon />
                {label}
                {label === "Review" && !!s.due.length && <em>{s.due.length}</em>}
              </button>
            </div>
          ))}

          <button className="moreNav" aria-expanded={more} onClick={() => expand(!more)}>
            {more ? <X /> : <Ellipsis />}
            {more ? "Less" : "More"}
          </button>
          {!desktop.mobile && (
            <button onClick={desktop.pet}>
              <PanelTop />
              Floating Momo
            </button>
          )}
        </aside>
        <main>
          <header>
            <div className="row">
              <button className="language" title="Change language and level" onClick={() => go("Settings")}>
                {languages[p.target]} <span>{p.level}</span>
              </button>
              {s.demo && <span className="demo">Offline demo</span>}
            </div>
            <div className="row">
              {weather.city && (
                <small title="Open-Meteo">
                  {weather.rain ? <CloudRain /> : <Sun />} {weather.city} {weather.temp}°C
                </small>
              )}
              {live && page !== "Companion" && (
                <button className="primary" onClick={() => go("Companion")}>
                  Back to call
                </button>
              )}
              <button
                aria-pressed={p.quiet}
                title={p.quiet ? "Resume check-ins" : "Do not disturb"}
                className={p.quiet ? "active" : ""}
                onClick={() => change("quiet", { quiet: !p.quiet })}
              >
                {p.quiet ? <BellOff /> : <Bell />}
                {p.quiet ? "Quiet mode" : ""}
              </button>
              <button title="Look up" onClick={() => go("Library")}>
                <Search />
              </button>
            </div>
          </header>
          {page === "Companion" ? (
            <div className="home">
              <section className="stage">
                <div className="intro">
                  <small>
                    {new Date().toLocaleDateString("en-US", {
                      weekday: "long",
                      month: "long",
                      day: "numeric",
                    })}
                  </small>
                  <h1>
                    {greeting}
                    {p.name ? ", " + p.name : ""}
                  </h1>
                </div>
                <button
                  type="button"
                  aria-label="Talk to Momo"
                  className="friend"
                  disabled={live || pending || (offline && !s.demo)}
                  onClick={() => start()}
                >
                  <Raccoon
                    speaking={!!call.speaking}
                    outfit={p.outfit}
                    gesture={call.speaking ? "handoff" : live ? "listen" : pending ? "wait" : "idle"}
                    emotion={
                      call.speaking
                        ? "happy"
                        : call.status?.includes("On standby") ||
                            p.quiet ||
                            (!live && (hour < 6 || hour >= 23))
                          ? "sleepy"
                          : invite
                            ? "playful"
                            : mood || "neutral"
                    }
                  />
                </button>
                <div className="controls">
                  {live && (
                    <div className="callState">
                      {ready && !s.demo && !call.muted && (
                        <span className="meter" aria-label="Microphone level">
                          {[1, 2, 3, 4, 5].map((i) => (
                            <i key={i} className={call.level >= i ? "lit" : ""} />
                          ))}
                        </span>
                      )}
                      {call.muted
                        ? "Mic muted"
                        : call.silent
                          ? "No mic signal"
                          : call.speaking
                            ? "Momo is speaking"
                            : call.status}
                      {ready && <CallTimer />}
                    </div>
                  )}
                  {!live ? (
                    <div className="row center">
                      <button
                        className="talk"
                        disabled={pending || (offline && !s.demo)}
                        onClick={() => start()}
                      >
                        <Mic />
                        {s.demo ? "Demo call" : "Start a call"}
                      </button>
                      <button
                        title="Interpret"
                        disabled={pending || (offline && !s.demo)}
                        onClick={() => start(true)}
                      >
                        <Languages />
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="row center">
                        <button className="hang" onClick={() => current.current?.close()}>
                          <PhoneOff />
                          End
                        </button>
                        {ready &&
                          (s.demo ? (
                            <button onClick={() => current.current?.send({ action: "demo" })}>
                              Play sample
                            </button>
                          ) : (
                            <>
                              <button
                                title={call.muted ? "Unmute" : "Mute"}
                                onClick={() => current.current?.mute(!call.muted)}
                              >
                                {call.muted ? <MicOff /> : <Mic />}
                              </button>
                              {!call.interpret && (
                                <>
                                  <button
                                    title="Interrupt"
                                    onClick={() => current.current?.send({ action: "response.cancel" })}
                                  >
                                    <Speech />
                                  </button>
                                  {call.sharing ? (
                                    <button onClick={() => current.current?.stopVideo?.()}>
                                      Stop sharing
                                    </button>
                                  ) : (
                                    <>
                                      <button title="Camera" onClick={() => current.current?.video("camera")}>
                                        <Video />
                                      </button>
                                      {!desktop.mobile && (
                                        <>
                                          {" "}
                                          <button
                                            title="Share screen"
                                            onClick={() => current.current?.video("screen")}
                                          >
                                            <MonitorUp />
                                          </button>
                                          <button
                                            title="Share screen with audio"
                                            onClick={() => current.current?.video("screen", true)}
                                          >
                                            <AudioLines />
                                          </button>
                                        </>
                                      )}
                                    </>
                                  )}
                                </>
                              )}
                            </>
                          ))}
                      </div>
                    </>
                  )}
                </div>
              </section>
              <section className="chat">
                <div className="modes">
                  {Object.entries(modes).map(([value, label]) => (
                    <button
                      key={value}
                      disabled={live}
                      className={p.mode === value ? "chosen" : ""}
                      onClick={() => change("prefs", { ...p, mode: value })}
                    >
                      {value === "companion" ? (
                        <Heart />
                      ) : value === "learning" ? (
                        <Sparkles />
                      ) : (
                        <AudioLines />
                      )}{" "}
                      {label}
                    </button>
                  ))}
                </div>
                <div
                  className="thread"
                  onScroll={(e) => {
                    const box = e.currentTarget;
                    pinned.current = box.scrollHeight - box.clientHeight - box.scrollTop < 65;
                  }}
                >
                  {!transcript.length && !invite && !live && !pending && (
                    <section className="welcome">
                      <div className="eyebrow">
                        <span /> Momo
                      </div>
                      <h2>Hi, I'm Momo!</h2>
                      <p>
                        {p.mode === "companion"
                          ? "Tell me about your day. I’ll listen."
                          : p.mode === "learning"
                            ? "What’s on your mind today? We can talk it through and find the words together."
                            : "Pick something you want to say. We’ll try it out, one sentence at a time."}
                      </p>
                      <div className="starters">
                        {[
                          [Coffee, "My day so far", "One thing that happened today was "],
                          [Telescope, "Something I’m curious about", "I’ve been wondering about "],
                          [Wind, "Help me find the words", "How can I say this more naturally? "],
                        ].map(([Icon, label, prompt]) => (
                          <button
                            key={String(label)}
                            onClick={() => {
                              write(String(prompt));
                              input.current?.focus();
                            }}
                          >
                            <Icon />
                            {String(label)}
                            <ArrowUpRight />
                          </button>
                        ))}
                      </div>
                      {s.demo ? (
                        <button className="subtle" onClick={() => write("I think I love music.")}>
                          Try a sample <ChevronRight />
                        </button>
                      ) : (
                        <button className="subtle" onClick={() => go("Settings")}>
                          {p.quiet || !p.proactive
                            ? "Check-ins paused"
                            : "Check-ins · " +
                              String(p.start).padStart(2, "0") +
                              ":00 – " +
                              String(p.end).padStart(2, "0") +
                              ":00"}{" "}
                          <ChevronRight />
                        </button>
                      )}
                    </section>
                  )}
                  {!transcript.length && live && !call.draft && (
                    <section className="welcome">
                      <AudioLines />
                      <h2>{call.interpret ? "Live translation" : "Voice chat"}</h2>
                      <p>
                        {call.interpret
                          ? "Speak to hear a translation in " + languages[p.native] + "."
                          : "Your conversation will appear here."}
                      </p>
                    </section>
                  )}
                  {transcript.map((t) => (
                    <Turn key={t.id} r={t} />
                  ))}
                  {invite && (
                    <article>
                      <small>Momo · {invite.category}</small>
                      <h3>{invite.text}</h3>
                      <button
                        className="primary"
                        onClick={() => change("react", { id: invite.id, status: "accepted" })}
                      >
                        Chat
                      </button>{" "}
                      <button onClick={() => change("react", { id: invite.id, status: "dismissed" })}>
                        Later
                      </button>
                    </article>
                  )}
                  {pending && <small role="status">Momo is thinking…</small>}
                  {call.draft && <p>{call.draft}</p>}
                  <div ref={bottom} />
                </div>
                <form
                  className="composer"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!message.trim() || pending || live) return;
                    pinned.current = true;
                    busy(true);
                    write("");
                    try {
                      if (invite) await change("react", { id: invite.id, status: "accepted" });
                      await change("chat", { text: message });
                    } finally {
                      busy(false);
                    }
                  }}
                >
                  <input
                    ref={input}
                    aria-label="Message Momo"
                    disabled={live || pending || (offline && !s.demo)}
                    placeholder={live ? "Go ahead, I'm listening…" : "Message Momo…"}
                    value={message}
                    maxLength={4000}
                    onChange={(e) => write(e.target.value)}
                  />
                  <button
                    className="primary"
                    title="Send"
                    disabled={pending || live || !message.trim() || (offline && !s.demo)}
                  >
                    <Send />
                  </button>
                </form>
              </section>
            </div>
          ) : (
            <div className="scroll" key={page}>
              <section className="content">
                <Pages />
              </section>
            </div>
          )}
        </main>
      </div>
      {dialog && <Modal data={dialog} />}
      {notice && (
        <div role="alert" className="toast">
          {notice}
        </div>
      )}
    </Workspace.Provider>
  );
}
const small = location.hash === "#pet";
if (small) document.body.classList.add("transparent");
createRoot(document.querySelector("#root")!).render(small ? <Pet /> : <App />);
