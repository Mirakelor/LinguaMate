import { useEffect, useState } from "react";
import { api, type Row } from "./types";
import { useApp } from "./common";
import { seal, unseal } from "./backup";

export function DataSettings() {
  const { s, notify, live } = useApp();
  const [task, choose] = useState("");
  const [password, pass] = useState("");
  const [word, confirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [backup, file] = useState<File | null>(null);
  function reset(next = "") {
    choose(next);
    confirm("");
    pass("");
    file(null);
  }
  async function run() {
    setBusy(true);
    try {
      if (task === "export" || task === "backup") {
        const encrypted = task === "backup";
        const raw = await api("export", { audio: encrypted });
        const bytes = new TextEncoder().encode(JSON.stringify(raw));
        const saved = await desktop.saveFile(
          encrypted ? "LinguaMate.lmbackup" : "LinguaMate.json",
          encrypted ? await seal(bytes, password) : bytes,
        );
        if (saved) notify("File saved");
      } else {
        if (task === "restore" && !backup) throw Error("Choose a backup first.");
        const payload =
          task === "restore"
            ? await unseal(new Uint8Array(await backup!.arrayBuffer()), password)
            : undefined;
        await api(task, { confirm: task, backup: payload });
        location.reload();
        return;
      }
      reset();
    } catch (error) {
      notify((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const destructive = task === "restore" || task === "erase";
  return (
    <article>
      <h3>My data</h3>
      <p>
        Manages the entire {s.demo ? "demo" : "live"} profile in all languages. Service keys are kept
        separately.
      </p>
      <div className="row wrap">
        {Object.entries({
          export: "Export JSON",
          backup: "Encrypted backup",
          restore: "Restore backup",
          erase: "Erase profile",
        }).map(([key, label]) => (
          <button
            type="button"
            key={key}
            className={task === key ? "chosen" : ""}
            disabled={busy || live}
            onClick={() => reset(key)}
          >
            {label}
          </button>
        ))}
      </div>
      {task && (
        <div className="dataAction">
          {task === "export" && (
            <p>The readable file contains personal data. It excludes recordings and calendar files.</p>
          )}
          {task === "restore" && (
            <input
              type="file"
              accept=".lmbackup,application/octet-stream"
              onChange={(e) => file(e.target.files?.[0] || null)}
            />
          )}
          {(task === "backup" || task === "restore") && (
            <>
              <p>
                The backup includes saved audio and imported calendar data. Keep your passphrase safe. It
                cannot be recovered.
              </p>
              <label>
                Passphrase
                <input
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => pass(e.target.value)}
                  placeholder="At least 12 characters"
                />
              </label>
            </>
          )}
          {destructive && (
            <>
              <p>
                This permanently {task === "erase" ? "deletes" : "replaces"} the current profile, including
                conversations, recordings, memories and study history. This cannot be undone.
              </p>
              <label>
                Type {task.toUpperCase()} to confirm
                <input value={word} onChange={(e) => confirm(e.target.value)} />
              </label>
            </>
          )}
          <button
            type="button"
            disabled={
              busy || live || (destructive && word !== task.toUpperCase()) || (task === "restore" && !backup)
            }
            className="primary"
            onClick={run}
          >
            {busy
              ? "Working…"
              : task === "erase"
                ? "Erase permanently"
                : task === "restore"
                  ? "Replace profile"
                  : "Save file"}
          </button>{" "}
          <button type="button" disabled={busy} onClick={() => reset()}>
            Cancel
          </button>
        </div>
      )}
    </article>
  );
}

export function DeviceSettings() {
  const { notify, live } = useApp();
  const [device, update] = useState<Row>();
  const [keys, set] = useState({ moss: "", azure: "", region: "eastasia" });
  useEffect(() => {
    desktop.device().then(update);
  }, []);
  if (!device?.packaged) return null;
  return (
    <article>
      <h3>On this device</h3>
      {device.loginSupported && (
        <label>
          Start in background at login
          <input
            type="checkbox"
            checked={device.login}
            onChange={async (e) => update(await desktop.login(e.target.checked))}
          />
        </label>
      )}
      <h4>Service keys</h4>
      {device.secure ? (
        <>
          <p>
            Stored using system protection. Saving replaces your current keys. Quit and reopen to apply
            changes.
          </p>
          {(["moss", "azure", "region"] as const).map((k) => (
            <label key={k}>
              {
                { moss: "MOSS API key", azure: "Azure Speech key (optional)", region: "Azure Speech region" }[
                  k
                ]
              }
              <input
                autoComplete="off"
                type={k === "region" ? "text" : "password"}
                value={keys[k]}
                onChange={(e) => set({ ...keys, [k]: e.target.value.trim() })}
              />
            </label>
          ))}
          <button
            type="button"
            disabled={!keys.moss || live}
            onClick={async () => {
              await desktop.keys(keys);
              update(await desktop.device());
              set({ ...keys, moss: "", azure: "" });
              notify("Saved. Restart LinguaMate to connect.");
            }}
          >
            Save keys
          </button>{" "}
          {device.hasKeys && (
            <button
              type="button"
              disabled={live}
              onClick={async () => {
                if (confirm("Remove the saved service keys on this device?")) {
                  await desktop.keys(null);
                  update(await desktop.device());
                  notify("Keys removed. Restart to enter demo mode.");
                }
              }}
            >
              Forget keys
            </button>
          )}
        </>
      ) : (
        <p>Secure key storage is unavailable. Unlock your system keyring and restart the app.</p>
      )}
    </article>
  );
}
