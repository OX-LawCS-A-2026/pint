import { api } from "../api";
import {
  Badge,
  JsonResult,
  ResourceState,
  useResource,
} from "../components/explorer";

export function PersistencePanel() {
  const storage = useResource(api.persistence);
  return (
    <>
      <div className="section-heading">
        <h2>One shared storage interface</h2>
        <Badge kind="real">Real persistence</Badge>
      </div>
      <p className="section-description">
        Ports, resource catalogue, and Azure adapters live together in one
        persistence component. Inspect the available resources below.
      </p>
      <ResourceState {...storage} />
      {storage.data && (
        <>
          <div className="module-list">
            {storage.data.resources.map((resource) => (
              <article className="module-row" key={resource.path}>
                <div className="source-mark" aria-hidden="true">
                  ↗
                </div>
                <div>
                  <h3>{resource.path}</h3>
                  <p>
                    {resource.store} · {resource.operations.join(" / ")}
                  </p>
                  <code>{resource.resource}</code>
                </div>
              </article>
            ))}
          </div>
          <JsonResult value={storage.data} label="Persistence catalogue" />
        </>
      )}
      <div className="note-block">
        <h3>Try the Storage examples capability</h3>
        <p>
          Its notes, preferences, and file operations demonstrate how a
          capability calls the shared persistence service. API health and this
          catalogue do not check storage connectivity.
        </p>
        <a className="download" href="#capabilities/storage-examples">
          Open Storage examples ↗
        </a>
      </div>
    </>
  );
}
