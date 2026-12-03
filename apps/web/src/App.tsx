import { useEffect, useState } from "react";
import type { Note } from "@pint/contracts";
import { MAX_OBJECT_BYTES } from "@pint/contracts";
import { api } from "./api";

export function App() {
  const [health, setHealth] = useState("Connecting…");
  const [text, setText] = useState("");
  const [note, setNote] = useState<Note>();
  const [preference, setPreference] = useState("");
  const [file, setFile] = useState<File>();
  const [uploaded, setUploaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api
      .health()
      .then(() => {
        if (active) setHealth("API connected");
      })
      .catch(() => {
        if (active) setHealth("API unavailable");
      });
    return () => {
      active = false;
    };
  }, []);
  async function run(action: () => Promise<void>, success: string) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
      setMessage(success);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Something went wrong.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main>
      <header>
        <span className="wordmark">
          pint<span>.</span>
        </span>
        <span className="health">{health}</span>
      </header>
      <section className="intro">
        <p className="eyebrow">A small starting point</p>
        <h1>
          Three ways to
          <br />
          keep something.
        </h1>
        <p>
          Try a note, a preference, and a file. Each example travels through the
          API and comes back from storage.
        </p>
      </section>
      <div className="examples" aria-busy={busy}>
        <section className="card">
          <span className="number">01 / DOCUMENT</span>
          <h2>A note</h2>
          <p>Save a thought, then read it back.</p>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void run(async () => {
                setNote(await api.createNote(text));
              }, "Note saved.");
            }}
          >
            <label htmlFor="note">Your note</label>
            <textarea
              id="note"
              value={text}
              onChange={(event) => setText(event.target.value)}
              required
              maxLength={2000}
              placeholder="Something worth remembering…"
            />
            <button disabled={busy || !text.trim()}>Save note</button>
          </form>
          {note ? (
            <div className="result">
              <p>{note.text}</p>
              <div className="actions">
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      setNote(await api.getNote(note.id));
                    }, "Note read from storage.")
                  }
                >
                  Read again
                </button>
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await api.deleteNote(note.id);
                      setNote(undefined);
                    }, "Note deleted.")
                  }
                >
                  Delete
                </button>
              </div>
            </div>
          ) : (
            <p className="empty">No note saved in this session.</p>
          )}
        </section>
        <section className="card">
          <span className="number">02 / KEY–VALUE</span>
          <h2>A preference</h2>
          <p>One key, one value. Easy to update.</p>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void run(async () => {
                await api.setPreference(preference);
              }, "Preference saved.");
            }}
          >
            <label htmlFor="preference">Demo preference</label>
            <input
              id="preference"
              value={preference}
              onChange={(event) => setPreference(event.target.value)}
              maxLength={1000}
              required
              placeholder="Your preferred setting"
            />
            <div className="actions">
              <button disabled={busy || !preference.trim()}>Save value</button>
              <button
                type="button"
                className="secondary"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    setPreference((await api.getPreference()).value);
                  }, "Preference read from storage.")
                }
              >
                Load value
              </button>
            </div>
          </form>
        </section>
        <section className="card">
          <span className="number">03 / OBJECT</span>
          <h2>A small file</h2>
          <p>Upload a file and download the same bytes.</p>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void run(async () => {
                if (!file) throw new Error("Choose a file.");
                if (file.size > MAX_OBJECT_BYTES)
                  throw new Error("Choose a file smaller than 1 MiB.");
                await api.putObject(file);
                setUploaded(true);
              }, "File uploaded.");
            }}
          >
            <label htmlFor="file">File · up to 1 MiB</label>
            <input
              id="file"
              type="file"
              onChange={(event) => {
                setFile(event.target.files?.[0]);
                setUploaded(false);
              }}
            />
            <button disabled={busy || !file}>Upload file</button>
          </form>
          {uploaded && (
            <a
              className="download"
              href="/api/objects/demo"
              download={file?.name}
            >
              Download file ↗
            </a>
          )}
        </section>
      </div>
      <div className="feedback" aria-live="polite">
        {busy && <p role="status">Working…</p>}
        {message && <p role="status">{message}</p>}
        {error && <p role="alert">{error}</p>}
      </div>
      <footer>
        Public demo · The example preference and file are shared by visitors.
      </footer>
    </main>
  );
}
