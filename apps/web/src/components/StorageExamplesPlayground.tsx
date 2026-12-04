import { useState } from "react";
import type { Preference } from "@pint/contracts";
import { MAX_OBJECT_BYTES } from "@pint/contracts";
import { api } from "../api";
import { NotesPlayground } from "./NotesPlayground";
import { Feedback, JsonResult, useAction } from "./explorer";

function PreferencesPlayground() {
  const [rowKey, setRowKey] = useState("demo");
  const [partitionKey, setPartitionKey] = useState("demo");
  const [value, setValue] = useState("");
  const action = useAction<Preference | void>();
  return (
    <article className="storage-card">
      <div className="section-heading">
        <h3>A keyed value</h3>
        <span className="eyebrow">Table Storage</span>
      </div>
      <code>persistence.keyValue.preferences</code>
      <p>Write creates or replaces a row within the selected partition.</p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void action.run(
            () => api.setPreference(partitionKey, rowKey, value),
            "Value written.",
          );
        }}
      >
        <label htmlFor="preference-partition">Partition key</label>
        <input
          disabled={action.busy}
          id="preference-partition"
          required
          pattern="[a-zA-Z0-9_-]{1,100}"
          maxLength={100}
          value={partitionKey}
          onChange={(event) => setPartitionKey(event.target.value)}
        />
        <label htmlFor="preference-key">Row key</label>
        <input
          disabled={action.busy}
          id="preference-key"
          required
          pattern="[a-zA-Z0-9_-]{1,100}"
          maxLength={100}
          value={rowKey}
          onChange={(event) => setRowKey(event.target.value)}
        />
        <label htmlFor="preference-value">Value</label>
        <input
          disabled={action.busy}
          id="preference-value"
          required
          maxLength={1000}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder="A sample setting"
        />
        <div className="actions">
          <button
            disabled={
              action.busy ||
              !partitionKey.trim() ||
              !rowKey.trim() ||
              !value.trim()
            }
          >
            Write value
          </button>
          <button
            type="button"
            className="secondary"
            disabled={action.busy || !partitionKey.trim() || !rowKey.trim()}
            onClick={() =>
              void action.run(async () => {
                const preference = await api.getPreference(
                  partitionKey,
                  rowKey,
                );
                setValue(preference.value);
                return preference;
              }, "Value read.")
            }
          >
            Read value
          </button>
          <button
            type="button"
            className="danger text-button"
            disabled={action.busy || !partitionKey.trim() || !rowKey.trim()}
            onClick={() =>
              void action.run(
                () => api.deletePreference(partitionKey, rowKey),
                "Value deleted.",
              )
            }
          >
            Delete value
          </button>
        </div>
      </form>
      <Feedback {...action} />
      <JsonResult value={action.result} label="Key-value response" />
    </article>
  );
}
function FilesPlayground() {
  const [key, setKey] = useState("demo");
  const [file, setFile] = useState<File>();
  const [availableKey, setAvailableKey] = useState<string>();
  const action = useAction<{
    key: string;
    bytes: number;
    contentType: string;
  } | void>();
  return (
    <article className="storage-card">
      <div className="section-heading">
        <h3>A file</h3>
        <span className="eyebrow">Blob Storage</span>
      </div>
      <code>persistence.objects.files</code>
      <p>
        Write or read up to 1 MiB. Existing files at the same key are replaced.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          setAvailableKey(undefined);
          void action.run(async () => {
            if (!file) throw new Error("Choose a file.");
            if (file.size > MAX_OBJECT_BYTES)
              throw new Error("Choose a file no larger than 1 MiB.");
            await api.putObject(key, file);
            setAvailableKey(key);
            return {
              key,
              bytes: file.size,
              contentType: file.type || "application/octet-stream",
            };
          }, "File written.");
        }}
      >
        <label htmlFor="file-key">File key</label>
        <input
          disabled={action.busy}
          id="file-key"
          required
          pattern="[a-zA-Z0-9_-]{1,100}"
          maxLength={100}
          value={key}
          onChange={(event) => {
            setKey(event.target.value);
            setAvailableKey(undefined);
          }}
        />
        <label htmlFor="file">File · up to 1 MiB</label>
        <input
          disabled={action.busy}
          id="file"
          type="file"
          onChange={(event) => setFile(event.target.files?.[0])}
        />
        <div className="actions">
          <button disabled={action.busy || !file || !key.trim()}>
            Write file
          </button>
          <button
            type="button"
            className="secondary"
            disabled={action.busy || !key.trim()}
            onClick={() => {
              setAvailableKey(undefined);
              void action.run(async () => {
                const blob = await api.getObject(key);
                setAvailableKey(key);
                return { key, bytes: blob.size, contentType: blob.type };
              }, "File read. Download is ready.");
            }}
          >
            Read file
          </button>
          <button
            type="button"
            className="danger text-button"
            disabled={action.busy || !key.trim()}
            onClick={() => {
              setAvailableKey(undefined);
              void action.run(() => api.deleteObject(key), "File deleted.");
            }}
          >
            Delete file
          </button>
        </div>
      </form>
      {availableKey === key && (
        <a
          className="download"
          href={api.objectUrl(key)}
          download={file?.name || key}
        >
          Download file ↗
        </a>
      )}
      <Feedback {...action} />
      <JsonResult value={action.result} label="File metadata" />
    </article>
  );
}

export function StorageExamplesPlayground() {
  return (
    <>
      <p className="section-description">
        Working examples using real Azure storage or local emulators. Records
        are shared by visitors; use sample data and keys only.
      </p>
      <div className="storage-grid">
        <NotesPlayground />
        <PreferencesPlayground />
        <FilesPlayground />
      </div>
    </>
  );
}
