import { useCallback, useState } from "react";
import type { FixtureMarket, SourceId } from "@pint/contracts";
import { api } from "../api";
import {
  Badge,
  Feedback,
  JsonResult,
  ResourceState,
  useAction,
  useResource,
} from "../components/explorer";

export function DataPanel() {
  const sources = useResource(api.sources);
  const [source, setSource] = useState<SourceId | "">("");
  const loadMarkets = useCallback(
    () => api.markets(source || undefined),
    [source],
  );
  const markets = useResource(loadMarkets);
  const inspect = useAction<FixtureMarket>();
  return (
    <>
      <div className="section-heading">
        <h2>Source catalogue</h2>
        <Badge>Synthetic</Badge>
      </div>
      <p className="section-description">
        A boundary between the application and market providers. Source adapters
        are reserved; everything below is an invented fixture.
      </p>
      <ResourceState {...sources} />
      <div className="source-grid">
        {sources.data?.map((item) => (
          <article className="source-card" key={item.id}>
            <span className="source-mark" aria-hidden="true">
              {item.title.slice(0, 1)}
            </span>
            <div>
              <h3>{item.title}</h3>
              <p>{item.description}</p>
            </div>
            <Badge kind="placeholder">Adapter reserved</Badge>
          </article>
        ))}
      </div>
      <div className="section-heading subsection">
        <h2>Market fixtures</h2>
        <div className="inline-field">
          <label htmlFor="source">Source</label>
          <select
            id="source"
            value={source}
            onChange={(event) => {
              setSource(event.target.value as SourceId | "");
            }}
          >
            <option value="">All sources</option>
            {sources.data?.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
          </select>
        </div>
      </div>
      <ResourceState {...markets} />
      {markets.data &&
        (markets.data.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Market</th>
                  <th>Source</th>
                  <th>
                    <span className="sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {markets.data.map((market) => (
                  <tr key={market.id}>
                    <td>
                      <strong>{market.title}</strong>
                      <code>{market.id}</code>
                    </td>
                    <td className="source-name">{market.source}</td>
                    <td>
                      <button
                        className="text-button"
                        disabled={inspect.busy}
                        onClick={() =>
                          void inspect.run(
                            () => api.market(market.id),
                            "Fixture loaded.",
                          )
                        }
                        aria-label={`Inspect ${market.title}`}
                      >
                        Inspect <span aria-hidden="true">↗</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="empty">No fixtures for this source.</p>
        ))}
      <Feedback {...inspect} />
      <JsonResult value={inspect.result} label="Fixture response" />
    </>
  );
}
