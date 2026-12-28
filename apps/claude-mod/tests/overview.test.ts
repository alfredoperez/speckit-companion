import { expect, test } from 'claude-code/testing'
import { bandParts, nextStepLine, overviewModel } from '../hooks/board.js'
import { buildSpecRow } from '../hooks/vendor/board-rules.mjs'
import { DEMO_SPECS } from './fixtures/demo-specs.js'
import { PANE, ROOT, project, startSession } from './harness.ts'

const FULL = {
  ...JSON.parse(DEMO_SPECS['specs/_03_demo-living/.spec-context.json']),
  intent: 'Export any list as a CSV file',
  approach: 'One pure serializer, called from the list toolbar',
  size: 'normal',
  expectations: ['Excel files', 'Scheduled exports'],
  decisions: [{ decision: 'Stream the rows', why: 'A large list must not be held in memory', rejected: 'Building one string' }, 'Quote every field'],
  verified: [
    { what: 'unit suite', command: 'npm test', exitCode: 0, result: '\u001b[1m212 passed\u001b[22m, 0 failed' },
    { what: 'type-check', command: 'npm run compile', exitCode: 2, result: '3 errors' },
    { what: 'manual export', result: 'Failed on a list of 10,000 rows' },
    'Opened the file in a spreadsheet',
  ],
  concerns: [{ note: 'Not tried on Windows line endings', step: 'implement' }, 'Dates use the browser locale'],
  coverage: { 'FR-001': { tasks: ['T001'], tests: ['csv.test.ts'] }, 'FR-002': { tasks: ['T002'] }, 'FR-003': { tasks: ['T003'], tests: 'a.test.ts, b.test.ts' } },
}
const SECTIONS = ['Intent', 'Approach', 'Scope', 'Decisions', 'Checks', 'Concerns']
const living = (ctx: any) => ({ ...DEMO_SPECS, 'specs/_03_demo-living/.spec-context.json': JSON.stringify(ctx) })
const follow = { store: new Map([['follow:' + ROOT, 'specs/_03_demo-living']]) }

test('shows every part of a full record, in order', async ($, on) => {
  project(on, living(FULL), follow)
  await startSession($)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'tab-overview' })
  for (const title of SECTIONS) expect((await ui.find({ type: 'Text', text: title.toUpperCase() })).props.bold).toBe(true)
  expect((await ui.find({ type: 'Text', text: 'CHECKS' })).props.color).toBe('success')
  expect(await ui.find({ type: 'Text', text: 'Export any list as a CSV file' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: 'One pure serializer, called from the list toolbar' })).toBeDefined()
  expect((await ui.find({ type: 'Text', text: 'Size: normal · Workflow: speckit-companion' })).props.dimColor).toBe(true)
  expect(await ui.find({ type: 'Text', text: '- Scheduled exports' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: '- Stream the rows' })).toBeDefined()
  expect((await ui.find({ type: 'Text', text: '  because A large list must not be held in memory' })).props.dimColor).toBe(true)
  expect(await ui.find({ type: 'Text', text: '- Quote every field' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: '  212 passed, 0 failed' })).toBeDefined()
  expect((await ui.find({ type: 'Text', text: 'failed (exit 2)' })).props.color).toBe('error')
  expect((await ui.find({ type: 'Text', text: /^failed$/ })).props.color).toBe('error')
  expect(await ui.find({ type: 'Text', text: '- Not tried on Windows line endings' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: 'Requirements: 2/3 covered' })).toBeDefined()

  const model = overviewModel(buildSpecRow({ id: 'specs/_03_demo-living', ctx: FULL, specText: null, files: {}, tasksText: null, updatedAt: null }), FULL)
  expect(model.verified.map((v: any) => v.failed)).toEqual([false, true, true, false])
  expect(model.empty).toBe(false)
  expect(overviewModel({ workflow: 'companion' }, { ...FULL, workflow_name: 'turbo' }).facts).toContain('Workflow: turbo')
})

test('counts requirements and checks as the Overview does, and names the ones in doubt', async ($, on) => {
  const coverage = {
    'FR-001': { tests: ['src/here.test.ts::renders'] },
    'FR-002': { tests: ['src/gone.test.ts'] },
    'FR-003': { tests: ['src/here.test.ts'], weak: true },
    'FR-004': { assumes: 'the server sorts' },
    'FR-005': { tasks: ['T001'] },
  }
  const ran = { source: 'derived', command: 'npm test' }
  const verified = [{ ...ran, what: 'unit', exitCode: 0 }, { ...ran, what: 'types', exitCode: 2 }, { what: 'by eye' }]
  project(on, { ...living({ ...FULL, coverage, verified }), 'src/here.test.ts': 'x' }, follow)
  await startSession($)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'tab-overview' })
  expect(await ui.find({ type: 'Text', text: 'Requirements: 4/5 covered · 1 with a test not found · 1 weak · 1 assumed' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: '1 failed · 1 passed · 1 reported' })).toBeDefined()
})

test('leaves out each part the record does not have', async ($, on) => {
  // The living demo's own record has an intent and a workflow, and nothing else for this tab.
  project(on, { ...DEMO_SPECS }, follow)
  await startSession($)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'tab-overview' })
  expect(await ui.find({ type: 'Text', text: 'INTENT' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: 'Workflow: speckit-companion' })).toBeDefined()
  for (const title of SECTIONS.slice(1)) expect(await ui.find({ type: 'Text', text: title.toUpperCase() })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /^Requirements:/ })).toBeUndefined()

  const row = buildSpecRow({ id: 'specs/x', ctx: FULL, specText: null, files: {}, tasksText: null, updatedAt: null })
  const drop = (key: string) => overviewModel(row, { ...FULL, [key]: undefined })
  expect(drop('intent').intent).toBe(null)
  expect(drop('approach').approach).toBe(null)
  expect(drop('expectations').expectations).toEqual([])
  expect(drop('decisions').decisions).toEqual([])
  expect(drop('verified').verified).toEqual([])
  expect(drop('concerns').concerns).toEqual([])
  expect(overviewModel(row, { ...FULL, concerns: [{ note: 'Solved one', resolved: { how: 'x' } }, 'Open one'] }).concerns).toEqual(['Open one'])
  expect(drop('coverage').requirements).toBe(null)
  expect(overviewModel({ ...row, workflow: null }, { ...FULL, size: undefined }).facts).toBe(null)
  expect(overviewModel({ ...row, workflow: null }, { status: 'specified', history: [] }).empty).toBe(true)
})

test('cuts one long item at 400 characters and keeps every item of a long list', async () => {
  const ctx = { concerns: Array.from({ length: 60 }, (_, i) => `Concern ${i} ` + 'x'.repeat(i === 0 ? 900 : 5)) }
  const model = overviewModel(buildSpecRow({ id: 'specs/x', ctx, specText: null, files: {}, tasksText: null, updatedAt: null }), ctx)
  expect(model.concerns.length).toBe(60)
  expect(model.concerns[0].length).toBe(400)
  expect(model.concerns[0].endsWith('…')).toBe(true)
  expect(model.concerns[1]).toBe('Concern 1 xxxxx')
})

test('a spec with no record gets an Overview from its files, and the model of the record stays empty', async ($, on) => {
  project(on, { 'specs/042-export-csv/spec.md': '# Feature Specification: Export CSV\n\n**Input**: User description: "Export any list as CSV"\n' })
  await startSession($)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'tab-overview' })
  expect(await ui.find({ type: 'Text', text: 'Export any list as CSV' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /The run record is missing/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: 'INTENT' })).toBeUndefined()
  expect(overviewModel(buildSpecRow({ id: 'specs/x', ctx: null, specText: null, files: {}, tasksText: null, updatedAt: null }), null)).toBe(null)
})

test('the overview names the source, the review depth and who decided', async () => {
  const model = overviewModel({ workflow: 'speckit-companion' }, {
    ...FULL,
    source: '#931',
    risk: { tier: 'high', computed: 'normal', reasons: ['touches auth'], raised: { tier: 'high', reason: 'payments code', by: 'ai', at: '2026-11-23T00:00:00Z' } },
    decisions: [{ decision: 'Stream the rows', by: 'you' }],
  })
  expect(model.facts).toContain('Source: #931')
  expect(model.facts).toContain('Review depth: high')
  expect(model.decisions[0].decision).toBe('Stream the rows (decided by you)')
})

test('shows the specs linked to this one, the amendments, who checked and what is in doubt', async ($, on) => {
  const ctx = {
    ...FULL,
    extends: 'specs/001-lists/',
    amendments: [{ what: 'Drop Excel' }, { what: 'Quote every field' }],
    requirements_check: { ran: 'worker' },
    least_sure: 'Very long lists',
  }
  project(on, {
    ...living(ctx),
    'specs/001-lists/spec.md': '# Lists\n',
    'specs/001-lists/.spec-context.json': JSON.stringify({ specName: 'lists', status: 'completed', history: [] }),
    'specs/009-export-again/spec.md': '# Export again\n',
    'specs/009-export-again/.spec-context.json': JSON.stringify({ specName: 'export again', status: 'planned', supersedes: '_03_demo-living', history: [] }),
  }, follow)
  await startSession($)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'tab-overview' })
  expect(await ui.find({ type: 'Text', text: 'SPEC CHAIN' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: '- 001 Lists' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: '- 009 Export Again' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /\(this spec\)/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Amended 2 times, last: Quote every field/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: 'Requirements check: Reported as done by a second assistant that did not write the code.' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: 'Least sure about: Very long lists' })).toBeDefined()
})

test('says a plan waits for an answer instead of naming the next step', () => {
  const ctx = { workflow: 'speckit-companion', currentStep: 'plan', status: 'planned', history: [] }
  const row = buildSpecRow({ id: 'specs/001-a', ctx, specText: '# A', files: { spec: 'spec.md', plan: 'plan.md' }, tasksText: null, planText: '- **Decide:** [NEEDS CLARIFICATION: Which store?]', updatedAt: null })
  expect(nextStepLine(row, ctx)).toBe('The plan waits for your answer: Which store?')
  expect(bandParts(row, ctx, null, null).map((p: any) => p.text)).toEqual(['Plan waits for your answer'])
})

test('the overview lists the slices of a split change, and marks the open one', () => {
  const slice = (n: string, name: string, status: string) => ({ folder: `specs/${n}`, name, status, isSpec: true, parent: 'specs/010-checkout' })
  const roadmap = { open: 'specs/012-refund', parent: { folder: 'specs/010-checkout', name: 'Checkout' }, slices: [slice('011-pay', 'Pay', 'completed'), slice('012-refund', 'Refund', 'planned')] }
  const model = overviewModel({ workflow: null }, { status: 'planned', history: [] }, { roadmap })
  expect(model.empty).toBe(false)
  expect(model.roadmap).toEqual({
    count: '1 of 2 done',
    lines: [
      { text: 'Part of Checkout', open: false },
      { text: '011 Pay · completed', open: false },
      { text: '012 Refund (this spec) · planned', open: true },
    ],
  })
})
