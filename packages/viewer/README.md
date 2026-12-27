# speckit-viewer

The SpecKit Companion spec viewer as a library, for any host: the data contract, the markdown renderer and derivations, the stylesheet, the Preact view and a `<speckit-viewer>` custom element. Published on npm as [`speckit-viewer`](https://www.npmjs.com/package/speckit-viewer). How to embed the element: [speckit-companion.dev/docs/viewer-library](https://speckit-companion.dev/docs/viewer-library).

```sh
npm install speckit-viewer
```

## Entry points

- `speckit-viewer/contract`: the `.spec-context.json`, navigation-state, viewer-state and message types, with Zod schemas. `ViewerAction` is everything the view asks its host for.
- `speckit-viewer/core`: `renderMarkdown`, the derivations the viewer draws from, and `buildNavState`. No framework, no DOM.
- `speckit-viewer/node`: what takes the spec's files or git to tell, for a host that runs in Node. `factsOf` builds the element's `facts`.
- `speckit-viewer/view`: the Preact view, shipped as TypeScript source only. To import it, add `source` to your bundler's resolve conditions and compile its JSX with Preact (`jsxImportSource: 'preact'`). `App` is the shell; `setActionHandler` receives every `ViewerAction`; `ViewerSlotsContext` lets a host add its own parts (banners, footer, report pages, install banner).
- `speckit-viewer/node/bugs/bugReports` and `speckit-viewer/node/ideas/ideaReports`: `readBugReports` and `readIdeaReports` list a project's bugs and ideas. `readReportPanel` in `speckit-viewer/node/reports/reportPanel` reads one, with its page and next steps, and `ReportPage` from `/view` draws that page.
- `speckit-viewer/element`: registers `<speckit-viewer>`, one ES module with Preact and highlight.js inside.
- `speckit-viewer/styles/viewer.css`, then one theme (`themes/vscode.css`, `themes/light.css`, `themes/dark.css` or `themes/ap-ui.css`), and `highlight/github-dark.css` for code colours.

## Two ways to plug in

**The element**, for any page or framework:

```ts
import 'speckit-viewer/element';
import 'speckit-viewer/styles/highlight/github-dark.css';
import 'speckit-viewer/styles/viewer.css';
import 'speckit-viewer/styles/themes/light.css';

const viewer = document.querySelector('speckit-viewer');
viewer.record = specContext;          // the .spec-context.json, or null
viewer.documents = documents;          // SpecDocument[]: core and action steps, related documents
viewer.currentDoc = 'spec';
viewer.content = specMarkdown;         // the open document's text; null while you read it
viewer.tasksMarkdown = tasksMarkdown;  // tasks.md, for Covered, Planned or Untested beside each requirement; null without one
viewer.addEventListener('speckit-action', (event) => {
    if (event.detail.type === 'stepperClick') viewer.content = read(event.detail.phase);
});
```

A spec can extend or replace an earlier one. To show the whole chain and the earlier decisions, build `links` from every spec's record and answer `openSpecFolder`:

```ts
import { linksOf } from 'speckit-viewer/core/specLineage';

// specs: { name: '002-sync', path: 'specs/002-sync', record }[], where record is the parsed .spec-context.json or null.
// The last argument turns a recorded folder into one place, such as its real path, or undefined when nothing is there.
viewer.links = linksOf('specs/002-sync', specs, (folder) => realPathFromProjectRoot(folder));
```

`links` is plain JSON, so a server can build it and a page can set it. Left `null`, the chain shows only the folders the open record names, as text.

What converge found, which checks are out of date, which document changed since its review and the question a plan stopped at take the spec's files and git to tell. A Node process builds them as `facts`, also plain JSON:

```ts
import { factsOf } from 'speckit-viewer/node';

viewer.facts = await factsOf(projectRoot, specDir, record);
```

Left `null`, the viewer shows none of them. Build it again when the record, a document or the code changes. Set it to `null` when you show another spec, so the last one's facts don't stay on screen.

An id in the text opens the document that defines it. Say what each document defines with `defines: definedIds(text)` (from `speckit-viewer/core/definedIds`) on its `SpecDocument`; without it, an id goes to the document that usually holds its kind.

The element moves between documents itself and emits every action. Children with `slot="actions"` show above the rail and stay outside the viewer's styles. One viewer per page.

**The Preact view**, for a host that owns its state (the VS Code extension): set the signals from `/view`, call `setActionHandler`, and render `App` inside `ViewerSlotsContext.Provider`.

## Events

The element is for reading. It sends these as `speckit-action` events, with the action in `event.detail`:

| `type` | Payload | The reader |
| --- | --- | --- |
| `stepperClick` | `phase` | Pressed a step in the rail |
| `switchDocument` | `documentType` | Opened another document |
| `overviewChosen` | | Opened the Overview |
| `openFile` | `filename`, `line?` | Pressed a file name |
| `openSpecFolder` | `folder` | Pressed a linked spec |

The Preact view passes the same objects to `setActionHandler`, and these too, because its host can act on a spec:

| `type` | Payload | The reader |
| --- | --- | --- |
| `answerPlan` | `answer?` | Answered the question a plan stopped at. Without `answer`, ask for their own words. |
| `reviewChoice` | `field`, `choice`, `lineNum`, `lineContent`, `text?` | Pressed Keep, Overrule or Answer on a decision. Overrule or Answer without `text`: ask for their words. |
| `pickOption` | `option`, `lineNum`, `lineContent` | Picked an option on the decision card |
| `verifyResult` | `step`, `result`, `lineNum`, `note?` | Marked a check by hand as pass, fail or skip, or cleared the mark (`none`). Fail or skip without `note`: ask for their words. |
| `fixFailedSteps` | | Pressed Fix failed steps under the checks by hand |
| `reportAction` | `id` | Approved (`bug.approve`) or rejected (`bug.reject`) a bug workflow that waits for a person |
| `clarify` | `command?` | Pressed the open questions |
| `openIdea` | `folder` | Pressed the idea a spec came from |
| `showTerminal` | | Asked for the terminal of a run |
| `resumeRun`, `completeSpec`, `setStatus` | | Pressed a button on the notice about a run that went quiet |
| `runDocRefinement` | `doc`, `ids?` | Asked to apply the comments on a document |

A host that adds its own parts through `ViewerSlotsContext` can send the rest of `ViewerAction`, such as `footerAction` or `addComment`. `speckit-viewer/contract` types them all.

## Build

`npm run build -w speckit-viewer` writes `dist/`: the CommonJS contract and core, declarations in `dist/types`, the styles, and `dist/element/index.js`. `node packages/viewer/tests/element/element.check.mjs` loads the element alone in headless Chrome and checks the rail, the slot, highlighting, navigation, events and that nothing comes from a CDN. `npm run storybook -w speckit-viewer` shows the element on a demo spec, one story per theme.

## Release

Add a changeset (`npx changeset`) with each change. `/publish-viewer` runs `npx changeset version` and pushes a `speckit-viewer-v<version>` tag; `.github/workflows/publish-viewer.yml` publishes from that tag with npm provenance.
