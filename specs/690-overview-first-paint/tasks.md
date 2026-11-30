# Tasks

- [x] **T001** Embed the viewer state as `window.__INITIAL_VIEWER_STATE__` in `generateHtml` + apps/vscode/src/features/spec-viewer/html/generator.ts
- [x] **T002** Read the viewer state in `updateContent` and pass it to `generateHtml` + apps/vscode/src/features/spec-viewer/specViewerProvider.ts
- [x] **T003** Apply the embedded viewer state before the first render + apps/vscode/webview/src/spec-viewer/index.tsx
- [x] **T004** Test FR-001 and FR-003: the page carries the state for a spec with a run and none for a spec without + apps/vscode/src/features/spec-viewer/__tests__/generator.test.ts
- [x] **T005** Test FR-002: loading the embedded state makes the Overview show with Overview selected + apps/vscode/webview/src/spec-viewer/__tests__/initialViewerState.test.tsx
