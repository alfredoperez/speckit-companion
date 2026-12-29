import type { Meta, StoryObj } from '@storybook/preact';
import { MarkdownDoc } from './storyDoc';
// The "other" files some specs carry, pulled from real specs at build time.
import research060 from '../../../../../../specs/060-spec-context-tracking/research.md?raw';
import dataModel060 from '../../../../../../specs/060-spec-context-tracking/data-model.md?raw';
import quickstart060 from '../../../../../../specs/060-spec-context-tracking/quickstart.md?raw';
import schema060 from '../../../../../../specs/060-spec-context-tracking/contracts/spec-context.schema.json?raw';
import contract008 from '../../../../../../specs/008-spec-viewer-ux/contracts/webview-messages.md?raw';
import checklist060 from '../../../../../../specs/060-spec-context-tracking/checklists/requirements.md?raw';

/** Design-artifact files that hang off a step in the viewer's sub-rail. */
const meta: Meta<typeof MarkdownDoc> = {
    title: 'VS Code Extension/Spec Viewer/Markdown Rendering/Artifacts',
    component: MarkdownDoc,
};
export default meta;
type Story = StoryObj<typeof MarkdownDoc>;

export const Research: Story = { args: { md: research060 } };

export const DataModel: Story = { args: { md: dataModel060 } };

export const Quickstart: Story = { args: { md: quickstart060 } };

export const ContractsSchema: Story = {
    name: 'Contracts — Schema (JSON)',
    args: { md: '```json\n' + schema060 + '\n```' },
};

export const ContractsMarkdown: Story = {
    name: 'Contracts — Markdown',
    args: { md: contract008 },
};

export const Checklist: Story = { args: { md: checklist060 } };

/** Items before any heading, a wrapped item, and a third-level section with a line of its own. */
export const ChecklistWithoutSections: Story = {
    args: { md: ['# Release checklist', '', '- [x] The changelog names every change', '- [ ] The pictures show the new page', '  in light and dark', '', '### After the release', '', 'Look at the live site, not the preview.', '', '- [ ] The docs site is up'].join('\n') },
};

export const Diff: Story = {
    args: { md: ['## Fix', '', '```diff', '--- a/src/cart/totals.ts', '+++ b/src/cart/totals.ts', '-  for (let i = 1; i < items.length; i++) total += items[i].price * items[i].quantity * (1 - items[i].discount);', '+  for (const item of items) total += item.price * item.quantity * (1 - item.discount);', '   return total;', '```'].join('\n') },
};

/** Two files, each with its own tab and the colours of its own language, comments and strings included. */
export const DiffOfTwoFiles: Story = {
    args: { md: ['## Fix', '', '```diff', '--- a/src/cart/totals.ts', '+++ b/src/cart/totals.ts', '@@ -4,3 +4,4 @@', ' export function total(items: Item[]): number {', '-  // Starts at the second item.', "-  return sum(items.slice(1), 'price');", '+  // Every item counts.', "+  return sum(items, 'price') * 1.2;", ' }', '--- a/scripts/seed.py', '+++ b/scripts/seed.py', '@@ -1,2 +1,2 @@', ' def seed(count: int) -> None:', '-    print("<b>seeding</b>")', '+    print(f"seeding {count}")', '```'].join('\n') },
};
