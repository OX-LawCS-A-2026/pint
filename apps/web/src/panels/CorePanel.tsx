import { api } from "../api";
import {
  Badge,
  JsonResult,
  ResourceState,
  useResource,
} from "../components/explorer";

export function CorePanel() {
  const core = useResource(api.core);
  return (
    <>
      <div className="section-heading">
        <h2>The future coordinator</h2>
        <Badge kind="placeholder">Not implemented</Badge>
      </div>
      <p className="section-description">
        This is where the main algorithm will live. The scaffold defines its
        boundaries while the team works out how signals should be calculated.
      </p>
      <ResourceState {...core} />
      {core.data && (
        <>
          <div className="core-map">
            <div>
              <span className="eyebrow">Available dependencies</span>
              <ul>
                {core.data.dependencies.map((dependency) => (
                  <li key={dependency}>{dependency}</li>
                ))}
              </ul>
            </div>
            <span className="map-arrow" aria-hidden="true">
              →
            </span>
            <div className="core-node">
              <span className="eyebrow">Core</span>
              <h3>{core.data.title}</h3>
              <p>Algorithm to be defined</p>
            </div>
          </div>
          <div className="note-block">
            <h3>Space to build, when we're ready.</h3>
            <p>{core.data.description}</p>
          </div>
          <JsonResult value={core.data} label="Core descriptor" />
        </>
      )}
    </>
  );
}
