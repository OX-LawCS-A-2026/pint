# Future source adapters

Reserve source-specific Polymarket and Kalshi integrations here. The current
source catalogue is metadata in `../index.ts`; market examples live separately
in `../fixtures.ts` and are entirely synthetic.

This scaffold does not choose provider APIs, authentication, ingestion cadence,
normalisation, or caching. Agree these before implementing an adapter. Future
adapters should stay behind the data-layer boundary; Core and capabilities
should not depend on provider SDKs. Receive persistence through composition when
storage is needed.
