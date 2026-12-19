import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Trash2 } from "lucide-react";
import { Actions, Turn, time, useApp, Words } from "./common";
import { DataSettings, DeviceSettings } from "./data";
import { Live } from "./media";
import { api, languages, type Row } from "./types";

export const modes = { companion: "Chat", learning: "Learn", practice: "Practice" };
const voices: Record<string, string> = {
  "": "Default voice",
  "6c3152b1-1d4f-4e49-ade3-09f447712fec": "Nuannuan",
  "6cc93520-3207-4f7a-bca9-2d560b9c306b": "Mumu",
};

export function Settings() {
  const { s, change, notify, live } = useApp();
  const [customVoice, setCustomVoice] = useState(!Object.hasOwn(voices, s.prefs.voice));
  const [p, set] = useState({ ...s.prefs });
  const preview = useRef<Live | null>(null);
  const [listening, listen] = useState(false);
  useEffect(() => {
    const stop = () => preview.current?.close();
    const off = desktop.onPause(stop);
    return () => {
      off();
      stop();
    };
  }, []);
  function audition() {
    if (preview.current) {
      preview.current.close();
      return;
    }
    listen(true);
    const { voice, speed, volume, target } = p;
    preview.current = new Live(
      (event) => {
        if (event.error) notify(event.error);
        if (event.end) {
          preview.current = null;
          listen(false);
        }
      },
      false,
      false,
      "",
      undefined,
      { voice: voice.trim(), speed, volume, target },
    );
  }
  const quiet = s.prefs.quiet;
  useEffect(() => {
    set((draft) => (draft.quiet === quiet ? draft : { ...draft, quiet }));
  }, [quiet]);
  function field(
    key: string,
    label: string,
    options?: Record<string, string> | string[],
    min = 0,
    max = 24,
    step = 1,
  ) {
    const v = p[key],
      list = Array.isArray(options) ? Object.fromEntries(options.map((x) => [x, x])) : options;
    const update = (x: any) => set({ ...p, [key]: typeof v === "number" ? Number(x) : x });
    return (
      <label>
        {label}
        {list ? (
          <select
            aria-label={label}
            disabled={live && (key === "native" || key === "target")}
            value={v}
            onChange={(e) => update(e.target.value)}
          >
            {Object.entries(list).map(([k, t]) => (
              <option key={k} value={k}>
                {t}
              </option>
            ))}
          </select>
        ) : typeof v === "boolean" ? (
          <input type="checkbox" checked={v} onChange={(e) => update(e.target.checked)} />
        ) : typeof v === "number" ? (
          <input
            type="number"
            value={v}
            min={min}
            max={max}
            step={step}
            onChange={(e) => update(e.target.value)}
          />
        ) : (
          <input maxLength={500} value={v} onChange={(e) => update(e.target.value)} />
        )}
      </label>
    );
  }
  return (
    <form
      className="settings"
      onSubmit={async (e) => {
        e.preventDefault();
        await change("prefs", { ...p, voice: p.voice.trim() });
        notify("Saved. Voice changes apply to your next call.");
        void change("refresh");
      }}
    >
      <div className="row between sticky">
        <h2>Settings</h2>
        <button className="primary">Save changes</button>
      </div>
      <article>
        <h3>Your profile</h3>
        {field("name", "Name")}
        {live && <p>End the call to change languages.</p>}
        {field("native", "Native language", languages)}
        {field("target", "Learning language", languages)}
        <p>
          Switch languages to see the conversations, saved words and progress for each one. Your memories and
          interests stay with you.
        </p>
        {field("adaptive", "Adapt vocabulary and speed to my recent scores")}
        <p>
          Current practice · {s.coaching.level} at {s.coaching.speed}×. After three scored turns, Momo can
          adjust by one level without changing your selected level.
        </p>
        {field("auto", "Match the language I speak")}
        {field("level", "Level", ["A1", "A2", "B1", "B2", "C1", "C2"])}
        {field("mode", "Conversation mode", modes)}
        {field("feedback", "Show corrections", {
          now: "While chatting",
          after: "In history",
          ask: "On request",
        })}
      </article>
      <article>
        <h3>Meet Momo</h3>
        {field("persona", "Personality")}
        {field("outfit", "Outfit", Mascot.OUTFITS)}
        <label>
          Voice
          <select
            aria-label="Voice"
            value={customVoice ? "custom" : p.voice}
            onChange={(e) => {
              const value = e.target.value;
              setCustomVoice(value === "custom");
              set({ ...p, voice: value === "custom" ? "" : value });
            }}
          >
            {Object.entries(voices).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
            <option value="custom">Custom voice…</option>
          </select>
        </label>
        {customVoice && (
          <label>
            Custom voice ID
            <input
              required
              pattern=".*\S.*"
              maxLength={500}
              value={p.voice}
              onChange={(e) => set({ ...p, voice: e.target.value })}
            />
          </label>
        )}
        {field("pace", "Turn taking", {
          auto: "Adaptive",
          normal: "Balanced",
          eager: "Eager",
          cautious: "Give me time",
        })}
        {field("speed", "Speed", undefined, 0.5, 1.5, 0.05)}
        {field("volume", "Volume (dB)", undefined, -20, 16)}
        {s.demo ? (
          <p>Voice previews need a live connection.</p>
        ) : (
          <button
            type="button"
            onClick={audition}
            disabled={live || (!listening && customVoice && !p.voice.trim())}
          >
            {listening ? "Stop preview" : "Preview voice"}
          </button>
        )}
        {field("standby", "Standby delay (5–60 s, 0 to disable)", undefined, 0, 60)}
        {field("visual", "Visual cues")}
      </article>
      <article>
        <h3>Check-ins</h3>
        {desktop.mobile ? (
          <>
            <p>
              Allow a private notification when Momo has something to share. Android controls background
              timing.
            </p>
            <button type="button" onClick={() => window.LMNative?.notifications()}>
              Allow notifications
            </button>
            {field("proactive", "Background check-ins", { "0": "Off", "2": "Notification" })}
          </>
        ) : (
          <>
            {" "}
            <p>
              Momo can check in while the main window is closed. Voice invitations are audible to people
              nearby.
            </p>
            {field("proactive", "Allow up to", {
              "0": "No check-ins",
              "1": "Wave",
              "2": "Speech bubble",
              "3": "Notification",
              "4": "Voice invitation",
            })}
          </>
        )}
        {field("quiet", "Do not disturb")}
        {field("start", "Start hour", undefined, 0, 23)}
        {field("end", "End hour")}
        {field("daily", "Daily limit", undefined, 1, 8)}
        {field("city", "Weather city (enables lookup)")}
        {field("news", "Follow interests and search for news automatically")}
        {field("calendar", "Use my imported calendar to avoid busy hours")}
        <label>
          Import calendar (.ics)
          <input
            type="file"
            accept=".ics"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) {
                await change("calendar", { text: await f.text() });
                notify("Calendar imported");
              }
            }}
          />
        </label>
        <button type="button" onClick={() => change("calendar", { text: "" })}>
          Remove calendar
        </button>
        {s.calendar.map((e, i) => (
          <p key={i}>
            {time(e.start)} · {e.text}
          </p>
        ))}
      </article>
      <article>
        <h3>Privacy</h3>
        <p>
          {s.demo
            ? "Demo calls use sample messages. Pronunciation practice uses your microphone and returns sample scores."
            : "Your models receive conversations and relevant memories, events and interests. You choose when to share audio or video. Weather uses Open-Meteo. News uses Google News."}
        </p>
        {field("remember", "Remember details from our chats")}
        {field("recordings", "Save my recordings on this device")}
        {field("assess", "Send short clips to Azure Speech for scoring")}
        <p>
          {s.demo ? "Demo" : s.speech ? "Speech configured" : "Speech not configured"} · Local SQLite stores
          chats and study records without encryption. Turning memory off keeps history and tracked interests.
        </p>
      </article>
      <DeviceSettings />
      <DataSettings />
      <button className="primary">Save changes</button>{" "}
      <button type="button" onClick={desktop.quit}>
        Quit LinguaMate
      </button>
    </form>
  );
}

function Memory() {
  const { s, change } = useApp();
  const blank = { category: "About me", text: "", when: "" };
  const [edit, set] = useState<Row>(blank);
  return (
    <>
      <h2>Memories</h2>
      <form
        className="row wrap"
        onSubmit={async (e) => {
          e.preventDefault();
          await change("memory", edit);
          set(blank);
        }}
      >
        <select value={edit.category} onChange={(e) => set({ ...edit, category: e.target.value })}>
          {Array.from(
            new Set([
              "About me",
              "Goals",
              "Habits",
              "Conversation",
              "Support",
              "Learning",
              "People",
              "Interests",
              "Recent interests",
              "Shared moments",
              "Follow-up",
              edit.category,
            ]),
          ).map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <input
          required
          value={edit.text}
          placeholder="What should Momo remember?"
          onChange={(e) => set({ ...edit, text: e.target.value })}
        />
        {edit.category === "Follow-up" && (
          <input
            required
            type="datetime-local"
            value={edit.when}
            onChange={(e) => set({ ...edit, when: e.target.value })}
          />
        )}
        <button className="primary">{edit.id ? "Save changes" : "Add memory"}</button>
        {edit.id && (
          <button type="button" onClick={() => set(blank)}>
            Cancel
          </button>
        )}
      </form>
      {!s.prefs.remember && <p>Memory is paused</p>}
      {s.memory.map((m) => (
        <article key={m.id}>
          <div className="row between">
            <small>
              {m.category} · {time(m.updated)} ·{" "}
              {m.manual ? "Added by you" : m.source ? "Message #" + m.source : "Voice request"} · Confidence{" "}
              {Math.round(m.confidence * 100)}%
            </small>
            <div>
              <button
                onClick={() =>
                  set({
                    id: m.id,
                    category: m.category,
                    text: m.text,
                    when: m.due
                      ? new Date(m.due * 1000 - new Date(m.due * 1000).getTimezoneOffset() * 60000)
                          .toISOString()
                          .slice(0, 16)
                      : "",
                  })
                }
              >
                Edit
              </button>{" "}
              <Remove id={m.id} />
            </div>
          </div>
          <h3>{m.text}</h3>
          {m.due && (
            <small>
              {m.done ? "Checked in" : "Check in on"} · {time(m.due)}
            </small>
          )}
        </article>
      ))}
      {!s.memory.length && <p>Share an interest or a future plan. You can edit what Momo remembers here.</p>}
      <h3>Check-in history</h3>
      {!s.invite.length && <p>When Momo reaches out, the invitation and your response will appear here.</p>}
      {s.invite.map((r) => (
        <article key={r.id}>
          <small>
            {time(r.at)} · {r.category} · {r.status}
          </small>
          <p>{r.text}</p>
          {r.reason}
        </article>
      ))}
    </>
  );
}
function Remove({ id }: { id: number }) {
  const { change } = useApp();
  return (
    <button title="Delete" onClick={() => change("delete", { id })}>
      <Trash2 />
    </button>
  );
}
function Interests() {
  const { s, change, go, open } = useApp();
  const [topic, set] = useState("");
  const [busy, loading] = useState(false);
  return (
    <>
      <h2>Interests</h2>
      <form
        className="row wrap"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          loading(true);
          try {
            await change("track", { text: topic });
            set("");
          } finally {
            loading(false);
          }
        }}
      >
        <input
          placeholder="What would you like to follow?"
          disabled={busy}
          value={topic}
          required
          onChange={(e) => set(e.target.value)}
        />
        <button className="primary" disabled={busy}>
          Follow
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            loading(true);
            try {
              await change("refresh");
            } finally {
              loading(false);
            }
          }}
        >
          {busy ? "Checking…" : "Refresh"}
        </button>
      </form>
      {!s.prefs.news && (
        <p>
          Updates paused. <button onClick={() => go("Settings")}>Enable news in Settings</button>
        </p>
      )}
      {s.warning && <p>{s.warning}</p>}
      {s.topic.map((t) => (
        <article key={t.id} className="row between">
          <strong>{t.text}</strong>
          <small>
            {t.automatic ? "From a memory" : "Added by you"} ·{" "}
            {t.checked ? time(t.checked) : "Not checked yet"}
          </small>
          <span>
            <button onClick={() => change("toggle", { id: t.id })}>{t.enabled ? "Pause" : "Resume"}</button>{" "}
            <Remove id={t.id} />
          </span>
        </article>
      ))}
      <h3>Latest stories</h3>
      {!s.news.length && (
        <p>
          {s.prefs.news
            ? "Follow a topic and refresh to find a conversation starter."
            : "Enable news in Settings to see stories about your interests."}
        </p>
      )}
      {s.news.map((n) => (
        <article key={n.id}>
          <small>
            {n.source} · {time(n.published)} · Headline summary
          </small>
          <h3>
            <Words text={n.text} />
          </h3>
          <p>{n.summary}</p>
          <div className="row wrap">
            {n.terms.map((term: string) => (
              <button key={term} onClick={() => open({ word: term, context: n.text })}>
                {term}
              </button>
            ))}
            {n.related?.map((v: Row) => (
              <button key={v.url} onClick={() => desktop.article(v.url)}>
                Related · {v.source}
              </button>
            ))}
            {n.url && (
              <button onClick={() => desktop.article(n.url)}>
                Source <ArrowUpRight />
              </button>
            )}
            <button onClick={() => go("Chat" + n.text)}>Discuss</button>
          </div>
        </article>
      ))}
    </>
  );
}
function LearningReport() {
  const { s, open } = useApp();
  const [report, setReport] = useState<Row | null>(null);
  const [error, setError] = useState(false);
  const [retry, refresh] = useState(0);
  useEffect(() => {
    let mounted = true;
    api("progress")
      .then((r) => {
        if (mounted) {
          setReport(r);
          setError(false);
        }
      })
      .catch(() => {
        if (mounted) setError(true);
      });
    return () => {
      mounted = false;
    };
  }, [s.turn, retry]);
  if (error) return <button onClick={() => refresh(retry + 1)}>Retry progress report</button>;
  if (!report) return <p>Preparing your report…</p>;
  return (
    <>
      <h3>Conversation recaps</h3>
      {!report.sessions.length && <p>Start a conversation to get a recap.</p>}
      {report.sessions.map((c: Row, i: number) => (
        <details className="recap" key={c.id} open={i === 0}>
          <summary>
            {time(c.at)} · {c.count} {c.count === 1 ? "turn" : "turns"} · {c.title}
          </summary>
          <div className="scores">
            {Object.entries(c.scores).map(([k, v]) => (
              <span key={k}>
                {k} <b>{String(v)}</b>
              </span>
            ))}
          </div>
          {c.highlight && <p>Keep using · {c.highlight}</p>}
          {(c.correction || c.native) && (
            <button className="recapPractice" onClick={() => open({ practice: c.correction || c.native })}>
              Practice · {c.correction || c.native}
            </button>
          )}
        </details>
      ))}
      <h3>Last 7 days</h3>
      <p>Average scores and changes from the previous 7 days.</p>
      {!report.weekly.length && <p>Scores will appear after your first practice.</p>}
      {report.weekly.map((r: Row) => (
        <div className="trend" key={r.skill}>
          <b>{r.skill}</b>
          <span>{r.samples} scored</span>
          <strong>{r.average}</strong>
          <span>{r.change == null ? "No baseline" : (r.change > 0 ? "+" : "") + r.change + " pts"}</span>
        </div>
      ))}
      <h3>Recurring grammar patterns</h3>
      {!report.grammar.length && <p>No repeated grammar issues yet.</p>}
      {report.grammar.map((r: Row) => (
        <article key={r.topic}>
          <strong>
            {r.topic} · {r.count} times
          </strong>
          <p>{r.example}</p>
          <button className="recapPractice" onClick={() => open({ practice: r.correction })}>
            Try · {r.correction}
          </button>
        </article>
      ))}
      <h3>Sound history</h3>
      {!report.sounds.length && <p>Review sounds from scored recordings here.</p>}
      {report.sounds.map((r: Row) => (
        <div key={r.phone} className="trend">
          <b>/{r.phone}/</b>
          <span>
            {r.count} of {r.samples} below 75
          </span>
          <strong>{r.recent}</strong>
          <span>{r.change == null ? "First samples" : (r.change > 0 ? "+" : "") + r.change + " pts"}</span>
        </div>
      ))}
      {report.sounds.length > 0 && (
        <p>Latest five sound scores averaged and compared with the preceding five when available.</p>
      )}
    </>
  );
}
function Progress() {
  const { s } = useApp();
  const scores: Record<string, number[]> = {};
  for (const r of [...s.turn].reverse())
    if (r.role === "user")
      for (const [k, v] of Object.entries({ ...r.notes.scores, ...r.acoustic.scores }))
        (scores[k] ??= []).push(Number(v));
  return (
    <>
      <h2>Progress</h2>
      <div className="metrics">
        {[
          ["Active days", s.stats.days],
          ["Library", s.card.length],
          ["Reviews", s.stats.reviews],
          ["Mastered", s.card.filter((c) => c.stage === 5).length],
        ].map(([k, v]) => (
          <article key={k}>
            <small>{k}</small>
            <h2>{v}</h2>
          </article>
        ))}
      </div>
      <LearningReport />
      <h3>Speaking trends</h3>
      <p>Your last 20 scores in each skill, from oldest to newest.</p>
      {Object.entries(scores).map(([k, v]) => (
        <article key={k} className="row between">
          <b>{k}</b>
          <div className="bars">
            {v.slice(-20).map((x, i) => (
              <i key={i} title={String(x)} style={{ height: x + "%" }} />
            ))}
          </div>
          Latest {v.at(-1)}
        </article>
      ))}
    </>
  );
}
function History() {
  const { s } = useApp();
  const [all, set] = useState<Row[] | null>(null);
  const [q, search] = useState("");
  useEffect(() => {
    if (s.turn.length >= 250) api("history").then(set);
    else set(null);
  }, [s.turn.length]);
  const rows =
    all && s.turn.length >= 250 ? [...s.turn, ...all.filter((r) => r.id < s.turn.at(-1)!.id)] : s.turn;
  return (
    <>
      <h2>Conversation history</h2>
      <input value={q} placeholder="Search messages" onChange={(e) => search(e.target.value)} />
      {rows
        .filter((r) => r.text.toLowerCase().includes(q.toLowerCase()))
        .map((r) => (
          <Turn key={r.id} r={r} />
        ))}
      {!rows.length && <p>Start a conversation to see it here.</p>}
    </>
  );
}
export function Pages() {
  const { s, page, open, change, go } = useApp();
  const [input, set] = useState("");
  const [reveal, flip] = useState(false);
  const [category, filter] = useState("word");
  if (page === "Settings") return <Settings />;
  if (page === "Memories") return <Memory />;
  if (page === "Interests") return <Interests />;
  if (page === "Progress") return <Progress />;
  if (page === "History") return <History />;
  if (page === "Pronunciation")
    return (
      <>
        <h2>Pronunciation</h2>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            open({ practice: input.trim() });
          }}
        >
          <input
            required
            value={input}
            onChange={(e) => set(e.target.value)}
            placeholder="Enter a word or sentence"
          />
          <button className="primary">Practice</button>
        </form>
        <h3>Sounds to practice</h3>
        {!s.issues.length && <p>Record a phrase to see which sounds deserve another try.</p>}
        {s.issues.map((a) => (
          <article key={a.phone}>
            <h3>
              /{a.phone}/ · {a.count} below 75 · Recent score {a.recent}
            </h3>
            {a.words.map((w: string) => (
              <button key={w} onClick={() => open({ practice: w })}>
                {w}
              </button>
            ))}
          </article>
        ))}
        <h3>Practice history</h3>
        {!s.prefs.assess && <button onClick={() => go("Settings")}>Enable scoring</button>}
        {s.turn
          .filter((r) => r.reference || r.acoustic.scores || r.acoustic.notice)
          .map((r) => (
            <Turn key={r.id} r={r} />
          ))}
      </>
    );
  if (page === "Review") {
    const c = s.card.filter((c) => c.due <= Date.now() / 1000).sort((a, b) => a.due - b.due)[0];
    return (
      <>
        <h2>Due today · {s.due.length}</h2>
        {c ? (
          <article className="flash">
            <h1>{c.text}</h1>
            <Actions text={c.text} saved />
            {reveal ? (
              <>
                <blockquote>{c.context}</blockquote>
                <p>{c.detail.meaning}</p>
                <button onClick={() => open({ word: c.text, context: c.context })}>Look up</button>
                <h4>How well did you remember it?</h4>
                {["Again", "Hard", "Good", "Easy"].map((label, i) => (
                  <button
                    key={label}
                    onClick={async () => {
                      await change("review", { id: c.id, rating: i + 1 });
                      flip(false);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </>
            ) : (
              <p>
                <button className="primary" onClick={() => flip(true)}>
                  Reveal context
                </button>
              </p>
            )}
          </article>
        ) : (
          <article className="flash">
            <h3>No cards due in this language.</h3>
            <p>
              {s.card.length
                ? "You’re all caught up."
                : "Save a word or phrase during a conversation to start reviewing."}
            </p>
            <button onClick={() => go("Library")}>Browse library</button>
          </article>
        )}
      </>
    );
  }
  const cards = s.card.filter(
    (c) => c.category === category && c.text.toLowerCase().includes(input.toLowerCase()),
  );
  return (
    <>
      <h2>Library</h2>
      <form
        className="row wrap"
        onSubmit={(e) => {
          e.preventDefault();
          if (input.trim()) open({ word: input });
        }}
      >
        <input placeholder="Search or look up a word" value={input} onChange={(e) => set(e.target.value)} />
        <button>Look up</button>
        <button type="button" className={category === "word" ? "primary" : ""} onClick={() => filter("word")}>
          Words
        </button>
        <button
          type="button"
          className={category === "expression" ? "primary" : ""}
          onClick={() => filter("expression")}
        >
          Expressions
        </button>
      </form>
      {!cards.length && <p>Select a word in chat or bookmark a phrase to save it here.</p>}
      {cards.map((c) => (
        <article key={c.id}>
          <div className="row between">
            <strong className="word" onClick={() => open({ word: c.text, context: c.context })}>
              {c.text}
            </strong>
            <span>
              <Actions text={c.text} saved />
              <Remove id={c.id} />
            </span>
          </div>
          <p>
            {c.detail.ipa} {c.detail.meaning}
          </p>
          {c.context && <blockquote>{c.context}</blockquote>}
          <small>
            {languages[c.lang]} ·{" "}
            {["New", "Understood", "Recognized", "With help", "Independent", "Mastered"][c.stage]} · Next
            review {time(c.due)}
          </small>
        </article>
      ))}
    </>
  );
}
