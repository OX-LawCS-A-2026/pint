import { useEffect, useState } from "react";
import { api } from "./api";
import { DataPanel } from "./panels/DataPanel";
import { LegalPanel } from "./panels/LegalPanel";
import { CapabilitiesPanel } from "./panels/CapabilitiesPanel";
import { CorePanel } from "./panels/CorePanel";
import { PersistencePanel } from "./panels/PersistencePanel";

// Add a panel here to extend navigation; keep service forms inside their own panel.
const sections = [
  {
    id: "data",
    title: "Data layer",
    description: "Explore the sources behind the signals.",
    component: DataPanel,
  },
  {
    id: "legal",
    title: "Legal Registry",
    description: "Give the future legal framework a place to live.",
    component: LegalPanel,
  },
  {
    id: "capabilities",
    title: "Capabilities",
    description: "Small services. One responsibility each.",
    component: CapabilitiesPanel,
  },
  {
    id: "core",
    title: "Core",
    description: "A home for the algorithm that will bring it together.",
    component: CorePanel,
  },
  {
    id: "persistence",
    title: "Persistence",
    description: "Inspect the shared storage service and its named resources.",
    component: PersistencePanel,
  },
] as const;
type SectionId = (typeof sections)[number]["id"];
function currentSection(): SectionId {
  return (
    sections.find(
      (section) => section.id === window.location.hash.slice(1).split("/")[0],
    )?.id ?? "data"
  );
}
export function App() {
  const [active, setActive] = useState<SectionId>(currentSection);
  const [visited, setVisited] = useState<Set<SectionId>>(
    () => new Set([currentSection()]),
  );
  const [health, setHealth] = useState("Connecting…");
  useEffect(() => {
    // Switching workspaces should not retain the previous panel's scroll position.
    window.scrollTo(0, 0);
  }, [active]);
  useEffect(() => {
    const navigate = () => {
      const id = currentSection();
      setActive(id);
      setVisited((previous) => new Set([...previous, id]));
    };
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  useEffect(() => {
    let mounted = true;
    api.health().then(
      () => {
        if (mounted) setHealth("API connected");
      },
      () => {
        if (mounted) setHealth("API unavailable");
      },
    );
    return () => {
      mounted = false;
    };
  }, []);
  const section = sections.find((item) => item.id === active)!;
  return (
    <div className="app-shell">
      <a
        className="skip-link"
        href="#workspace"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById("workspace")?.focus();
        }}
      >
        Skip to workspace
      </a>
      <aside className="sidebar">
        <a href="#data" className="brand" aria-label="PINT home">
          <span className="brand-icon" aria-hidden="true">
            p.
          </span>
          <span>
            pint<span className="brand-dot">.</span>
          </span>
        </a>
        <div className="sidebar-caption">
          <span className="eyebrow">Group A</span>
          <p>
            Prediction markets.
            <br />
            Insider trading research.
          </p>
        </div>
        <nav aria-label="Service explorer">
          <span className="nav-label eyebrow">Explore the scaffold</span>
          {sections.map((item, index) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              aria-current={item.id === active ? "page" : undefined}
            >
              <span className="nav-number" aria-hidden="true">
                0{index + 1}
              </span>
              <span>{item.title}</span>
              <span className="nav-arrow" aria-hidden="true">
                ↗
              </span>
            </a>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <span
            className={`connection ${health === "API connected" ? "connected" : ""}`}
            role="status"
          >
            <i aria-hidden="true" />
            {health}
          </span>
          <p>
            Connection checks the API,
            <br />
            not individual storage services.
          </p>
        </div>
      </aside>
      <main id="workspace" tabIndex={-1}>
        <header className="topbar">
          <span>TEAM PLAYGROUND</span>
          <span>SCAFFOLD / 0.1</span>
        </header>
        <div className="page-intro">
          <span className="eyebrow">
            0{sections.indexOf(section) + 1} / SERVICE EXPLORER
          </span>
          <h1>
            {section.title}
            <span>.</span>
          </h1>
          <p>{section.description}</p>
        </div>
        <div className="workspace">
          {sections.map(
            ({ id, component: Panel }) =>
              visited.has(id) && (
                <div key={id} hidden={active !== id}>
                  <Panel />
                </div>
              ),
          )}
        </div>
        <footer>
          <span>Explore independently. Build together.</span>
          <span>Synthetic data · Future detection logic</span>
        </footer>
      </main>
    </div>
  );
}
