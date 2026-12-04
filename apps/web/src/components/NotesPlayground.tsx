import { useId, useState } from "react";
import type { Note } from "@pint/contracts";
import { api } from "../api";
import { Badge, Feedback, JsonResult, useAction } from "./explorer";

export function NotesPlayground() {
  const inputId = useId();
  const [text, setText] = useState("");
  const [id, setId] = useState("");
  const action = useAction<Note | void>();
  return (
    <article className="storage-card">
      <div className="section-heading">
        <h3>Notes</h3>
        <Badge kind="real">Real persistence</Badge>
      </div>
      <code>persistence.documents.notes</code>
      <p>
        Part of Storage examples. Each operation delegates to shared document
        persistence.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void action.run(async () => {
            const note = await api.createNote(text);
            setId(note.id);
            return note;
          }, "Note created.");
        }}
      >
        <label htmlFor={`${inputId}-text`}>Note text</label>
        <textarea
          disabled={action.busy}
          id={`${inputId}-text`}
          required
          maxLength={2000}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="A sample research note…"
        />
        <button disabled={action.busy || !text.trim()}>Create note</button>
      </form>
      <label htmlFor={`${inputId}-id`}>Note ID</label>
      <input
        disabled={action.busy}
        id={`${inputId}-id`}
        maxLength={100}
        value={id}
        onChange={(event) => setId(event.target.value)}
        placeholder="Returned when you create a note"
      />
      <div className="actions">
        <button
          className="secondary"
          disabled={action.busy || !id.trim()}
          onClick={() =>
            void action.run(async () => {
              const note = await api.getNote(id);
              setText(note.text);
              return note;
            }, "Note read.")
          }
        >
          Read note
        </button>
        <button
          className="secondary"
          disabled={action.busy || !id.trim() || !text.trim()}
          onClick={() =>
            void action.run(() => api.updateNote(id, text), "Note updated.")
          }
        >
          Update note
        </button>
        <button
          className="danger text-button"
          disabled={action.busy || !id.trim()}
          onClick={() =>
            void action.run(() => api.deleteNote(id), "Note deleted.")
          }
        >
          Delete note
        </button>
      </div>
      <Feedback {...action} />
      <JsonResult value={action.result} label="Document response" />
    </article>
  );
}
