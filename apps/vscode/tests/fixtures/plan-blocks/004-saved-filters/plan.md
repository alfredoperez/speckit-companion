# Implementation Plan: Saved filters

## Review this first

- **Decide:** Store filters in local storage, in the URL, or on the server.
- **Riskiest file:** `src/board/filterState.ts`
- **Must not break:** Deep links that already carry a filter query.

## Summary

Keep the active filters across reloads.

- **Option A (recommended):** Local storage. One key per board, read on mount. Costs: filters stay on one machine.

```mermaid
flowchart LR
  Board -->|mount| Store[(localStorage)]
  Store --> Filters
```

- **Option B:** URL query. Filters ride in the link. Costs: long links and a noisy history.

```mermaid
flowchart LR
  Board --> URL[?filter=...]
  URL --> Filters
```

- **Option C:** Server table. Filters follow the person. Costs: an API, a migration and a login check.

```mermaid
flowchart LR
  Board --> API --> DB[(filters)]
```

## Verify

- [ ] **Do:** Set two filters and reload the board. **See:** Both filters are still applied.
- [ ] **Do:** Open a link with `?filter=done`. **See:** Only the link's filter is applied.
