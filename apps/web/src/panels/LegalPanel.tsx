import type { LegalModuleDescriptor } from "@pint/contracts";
import { api } from "../api";
import {
  Badge,
  Feedback,
  JsonResult,
  ResourceState,
  useAction,
  useResource,
} from "../components/explorer";

export function LegalPanel() {
  const modules = useResource(api.legalModules);
  const inspect = useAction<LegalModuleDescriptor>();
  return (
    <>
      <div className="section-heading">
        <h2>Module registry</h2>
        <Badge kind="placeholder">Placeholder</Badge>
      </div>
      <p className="section-description">
        A home for the team's future legal criteria. These entries reserve
        space; module content, structure, and evaluation remain undefined.
      </p>
      <ResourceState {...modules} />
      <div className="module-list">
        {modules.data?.map((module, index) => (
          <article className="module-row" key={module.id}>
            <span className="module-number">0{index + 1}</span>
            <div>
              <h3>{module.title}</h3>
              <p>{module.description}</p>
              <code>{module.id}</code>
            </div>
            <button
              className="text-button"
              disabled={inspect.busy}
              onClick={() =>
                void inspect.run(
                  () => api.legalModule(module.id),
                  "Module descriptor loaded.",
                )
              }
              aria-label={`Inspect ${module.title}`}
            >
              Inspect ↗
            </button>
          </article>
        ))}
      </div>
      {modules.data?.length === 0 && (
        <p className="empty">No module descriptors registered.</p>
      )}
      <Feedback {...inspect} />
      <JsonResult value={inspect.result} label="Module descriptor" />
    </>
  );
}
