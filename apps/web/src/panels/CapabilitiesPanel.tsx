import { useEffect, useState } from "react";
import type {
  MockCapabilityDescriptor,
  CapabilityResult,
} from "@pint/contracts";
import { api } from "../api";
import { StorageExamplesPlayground } from "../components/StorageExamplesPlayground";
import {
  Badge,
  Feedback,
  JsonResult,
  ResourceState,
  useAction,
  useResource,
} from "../components/explorer";

function CapabilityForm({
  capability,
}: {
  capability: MockCapabilityDescriptor;
}) {
  const [input, setInput] = useState(capability.input.example);
  const action = useAction<CapabilityResult>();
  function execute() {
    switch (capability.id) {
      case "public-information-search":
        return api.runCapability(capability.id, { query: input });
      case "participant-profile":
        return api.runCapability(capability.id, { participantId: input });
      case "activity-summary":
        return api.runCapability(capability.id, { marketId: input });
    }
  }
  return (
    <>
      <div className="capability-detail">
        <div>
          <h3>{capability.title}</h3>
          <p>{capability.description}</p>
        </div>
        <Badge>Synthetic</Badge>
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void action.run(execute, "Mock response received.");
        }}
      >
        <label htmlFor={`input-${capability.id}`}>
          {capability.input.label}
        </label>
        <div className="request-input">
          <input
            disabled={action.busy}
            id={`input-${capability.id}`}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            required
            maxLength={capability.input.field === "query" ? 1000 : 100}
          />
          <button disabled={action.busy || !input.trim()}>
            Run mock <span aria-hidden="true">→</span>
          </button>
        </div>
      </form>
      <Feedback {...action} />
      <JsonResult value={action.result} label="Capability response" />
    </>
  );
}
export function CapabilitiesPanel() {
  const capabilities = useResource(api.capabilities);
  const [selected, setSelected] = useState(
    () => window.location.hash.split("/")[1] ?? "public-information-search",
  );
  useEffect(() => {
    const navigate = () => {
      const [section, capability] = window.location.hash.slice(1).split("/");
      if (section === "capabilities" && capability) setSelected(capability);
    };
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  const active = capabilities.data?.some((item) => item.id === selected)
    ? selected
    : capabilities.data?.[0]?.id;
  return (
    <>
      <div className="section-heading">
        <h2>Single-purpose services</h2>
        <Badge>3 mocks · 1 stored</Badge>
      </div>
      <p className="section-description">
        Try each service independently. Search, profiles, and activity summaries
        return synthetic examples. Storage examples uses real persistence for
        notes, preferences, and files.
      </p>
      <ResourceState {...capabilities} />
      {capabilities.data?.length === 0 && (
        <p className="empty">No capabilities registered.</p>
      )}
      <div className="capability-options" aria-label="Choose a capability">
        {capabilities.data?.map((item, index) => (
          <button
            className={`capability-option ${active === item.id ? "selected" : ""}`}
            key={item.id}
            onClick={() => {
              setSelected(item.id);
              window.location.hash = `capabilities/${item.id}`;
            }}
            aria-pressed={active === item.id}
          >
            <span className="eyebrow">0{index + 1}</span>
            <span>{item.title}</span>
            <span aria-hidden="true">↗</span>
          </button>
        ))}
      </div>
      {/* Keep each form mounted so switching services preserves its own input/result. */}
      {capabilities.data?.map((item) => (
        <div key={item.id} hidden={active !== item.id}>
          {item.status === "mock" ? (
            <CapabilityForm capability={item} />
          ) : (
            <StorageExamplesPlayground />
          )}
        </div>
      ))}
    </>
  );
}
