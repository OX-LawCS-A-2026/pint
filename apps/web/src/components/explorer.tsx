import { useEffect, useState } from "react";

export function useResource<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setData(undefined);
    load()
      .then(
        (value) => {
          if (active) setData(value);
        },
        (reason: unknown) => {
          if (active) setError(errorMessage(reason));
        },
      )
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [load, attempt]);
  return {
    data,
    error,
    loading,
    retry: () => setAttempt((value) => value + 1),
  };
}
function errorMessage(reason: unknown) {
  return reason instanceof Error ? reason.message : "Something went wrong.";
}
export function useAction<T>() {
  const [result, setResult] = useState<T>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  return {
    result,
    busy,
    error,
    message,
    async run(action: () => Promise<T>, success = "Request complete.") {
      setBusy(true);
      setError("");
      setMessage("");
      setResult(undefined);
      try {
        setResult(await action());
        setMessage(success);
      } catch (reason) {
        setError(errorMessage(reason));
      } finally {
        setBusy(false);
      }
    },
  };
}
export function ResourceState({
  loading,
  error,
  retry,
}: {
  loading: boolean;
  error: string;
  retry: () => void;
}) {
  if (loading)
    return (
      <p role="status" className="empty">
        Loading…
      </p>
    );
  if (error)
    return (
      <div className="feedback">
        <p role="alert">{error}</p>
        <button className="secondary" onClick={retry}>
          Retry
        </button>
      </div>
    );
  return null;
}
export function Feedback({
  busy,
  error,
  message,
}: {
  busy: boolean;
  error: string;
  message: string;
}) {
  return (
    <div className="feedback" aria-live="polite">
      {busy && <p role="status">Working…</p>}
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
export function JsonResult({
  value,
  label = "Response",
}: {
  value: unknown;
  label?: string;
}) {
  return (
    <section className="response" aria-label={label}>
      <div className="response-heading">
        <span className="eyebrow">{label}</span>
        <span className="muted">JSON</span>
      </div>
      {value === undefined ? (
        <p className="empty">Run a request to inspect its response.</p>
      ) : (
        <pre tabIndex={0}>{JSON.stringify(value, null, 2)}</pre>
      )}
    </section>
  );
}
export function Badge({
  children,
  kind = "synthetic",
}: {
  children: React.ReactNode;
  kind?: "synthetic" | "placeholder" | "real";
}) {
  return <span className={`badge badge-${kind}`}>{children}</span>;
}
