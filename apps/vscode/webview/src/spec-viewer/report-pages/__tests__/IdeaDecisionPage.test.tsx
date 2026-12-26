/**
 * @jest-environment jsdom
 */

import * as fs from 'fs';
import * as path from 'path';
import { render } from 'preact';
import { buildIdeaDecision } from '../../../../../src/features/reports/ideaDecision';
import type { IdeaDecision } from '../../../../../src/features/reports/reportPageModel';
import { IdeaDecisionPage } from '../IdeaDecisionPage';

const FIXTURES = path.resolve(__dirname, '../../../../../tests/fixtures');

function fixture(set: string, slug: string): IdeaDecision {
    const text = fs.readFileSync(path.join(FIXTURES, set, '.specify/assessments', slug, 'decision.md'), 'utf8');
    const decision = buildIdeaDecision(text);
    if (!decision) {
        throw new Error(`no decision built for ${slug}`);
    }
    return decision;
}

function renderPage(decision: IdeaDecision): HTMLDivElement {
    const container = document.createElement('div');
    render(<IdeaDecisionPage decision={decision} />, container);
    return container;
}

function headingIds(container: HTMLElement): string[] {
    return Array.from(container.querySelectorAll('h2')).map(h => h.id);
}

describe('IdeaDecisionPage', () => {
    describe('the lead', () => {
        it('opens with the verdict and the first sentence, as the document words them', () => {
            const lead = renderPage({ verdict: 'go', opening: '**Go.**', lead: 'It reuses `prefs.js`.', scorecard: [] }).querySelector('p.rp-lead');
            expect(lead?.querySelector('strong')?.textContent).toBe('Go.');
            expect(lead?.textContent).toBe('Go. It reuses prefs.js.');
            expect(lead?.querySelector('code, .file-ref')).not.toBeNull();
        });

        it('adds no verdict the rationale does not state', () => {
            expect(renderPage({ verdict: 'go', scorecard: [] }).querySelector('.rp-lead')).toBeNull();
        });

        it('renders no title and no meta line', () => {
            const container = renderPage(fixture('report-pages', 'saved-filters'));
            expect(container.querySelector('h1, .rp-meta')).toBeNull();
        });
    });

    describe('the rationale', () => {
        it('renders the rest of the rationale as paragraphs after the lead', () => {
            const container = renderPage({ verdict: 'go', lead: 'Lead.', rationale: 'One.\n\nTwo with **bold**.', scorecard: [] });
            const paragraphs = Array.from(container.querySelectorAll('p:not(.rp-lead)')).map(p => p.textContent);
            expect(paragraphs).toEqual(['One.', 'Two with bold.']);
            expect(container.firstElementChild?.className).toBe('rp-lead');
        });
    });

    describe('the scorecard', () => {
        it('renders one row per criterion with the rating as a mark and a word', () => {
            const container = renderPage(fixture('report-pages', 'bulk-archive'));
            expect(container.querySelector('h2#scorecard')?.textContent).toBe('Scorecard');
            const rows = Array.from(container.querySelectorAll('ul.rp-score > li'));
            expect(rows).toHaveLength(6);
            expect(rows[0].firstElementChild?.textContent).toBe('Problem validity');
            const ratings = rows.map(row => row.querySelector('.rp-score__rating'));
            expect(ratings.map(rating => rating?.textContent)).toEqual(['Adequate', 'Weak', 'Unknown', 'Adequate', 'Adequate', 'Weak']);
            expect(ratings.slice(0, 3).map(rating => rating?.querySelector('.lg-dot')?.className)).toEqual(['lg-dot lg-dot--neutral', 'lg-dot lg-dot--warn', 'lg-dot lg-dot--todo']);
            expect(rows[1].lastElementChild?.textContent).toContain('Nothing was measured.');
        });

        it('renders a row with no rating without a rating element', () => {
            const container = renderPage({ verdict: 'go', scorecard: [{ criterion: 'Fit', reason: 'Matches <b>.' }] });
            const row = container.querySelector('ul.rp-score > li');
            expect(row?.querySelector('.rp-score__rating')).toBeNull();
            expect(row?.children).toHaveLength(2);
            expect(row?.querySelector('b')).toBeNull();
            expect(row?.textContent).toBe('FitMatches <b>.');
        });

        it('renders a row with only a criterion', () => {
            const row = renderPage({ verdict: 'go', scorecard: [{ criterion: 'Fit' }] }).querySelector('ul.rp-score > li');
            expect(row?.children).toHaveLength(1);
        });
    });

    describe('the closing section', () => {
        it('renders the handoff as a definition list for a go', () => {
            const container = renderPage(fixture('report-pages', 'saved-filters'));
            expect(headingIds(container)).toEqual(['scorecard', 'handoff']);
            expect(container.querySelector('h2#handoff')?.textContent).toBe('Handoff');
            const rows = Array.from(container.querySelectorAll('dl.rp-defs > div'));
            expect(rows.map(row => row.querySelector('dt')?.textContent)).toEqual([
                'Problem',
                'Chosen approach',
                'In scope',
                'Out of scope',
                'Success metrics',
                'Carried-forward open questions',
            ]);
            expect(rows[0].querySelector('dd > p')?.textContent).toContain('People who work the orders list');
            expect(rows[3].querySelector('dd')?.textContent).toBe('team sharing, a default filter on page load, saved filters on other lists.');
            expect(Array.from(rows[5].querySelectorAll('dd > p'), p => p.textContent)).toEqual([
                'Which relative date forms are needed beyond "older than N days"?',
                'Is a limit of twenty saved filters per person acceptable?',
            ]);
            expect(rows[5].querySelector('button')).toBeNull();
        });

        it('renders the blocking questions and the stage to revisit for a needs-clarification', () => {
            const container = renderPage(fixture('report-pages', 'bulk-archive'));
            expect(headingIds(container)).toEqual(['scorecard', 'what-is-blocking']);
            const heading = container.querySelector('h2#what-is-blocking');
            expect(heading?.textContent).toBe('What is blocking 3');
            const list = heading?.nextElementSibling;
            expect(list?.querySelectorAll('.rp-question__answer')).toHaveLength(3);
            expect(Array.from(list?.querySelectorAll('.rp-question__text') ?? []).map(el => el.textContent)).toEqual([
                'Is the orders list slow because of the number of rows rendered or because of the query, measured on the real data?',
                'Does the requester want old orders out of view, or only a faster page?',
                'Must archived orders stay in the monthly export?',
            ]);
            expect(list?.nextElementSibling?.textContent).toBe('Revisit the Research stage.');
            expect(container.textContent).not.toContain('NEEDS CLARIFICATION');
        });

        it('leaves the revisit sentence out when no stage is set', () => {
            const container = renderPage({
                verdict: 'needs-clarification',
                scorecard: [],
                closing: { verdict: 'needs-clarification', questionsHtml: '<ul><li>Who asked?</li></ul>', questionCount: 1 },
            });
            expect(container.textContent).not.toContain('Revisit the');
            expect(container.querySelectorAll('ul > li')).toHaveLength(1);
        });

        it('renders the revisit trigger for a kill', () => {
            const container = renderPage(fixture('idea-reports', 'shared-lists'));
            expect(headingIds(container)).toEqual(['scorecard', 'revisit-trigger']);
            const heading = container.querySelector('h2#revisit-trigger');
            expect(heading?.textContent).toBe('Revisit trigger');
            expect(heading?.nextElementSibling?.textContent).toContain('Reopen from /speckit-assess-intake if a real requester appears');
            expect(container.querySelector('.rp-lead')?.textContent).toBe(
                'Kill, for now. The decisive reason is that no one is on record as needing this.'
            );
        });

        it('shows the closing text from the rationale when a kill has no revisit trigger', () => {
            const container = renderPage(fixture('report-pages', 'dark-mode-export'));
            expect(headingIds(container)).toEqual(['scorecard', 'why-it-stopped']);
            expect(container.querySelector('h2#why-it-stopped')?.nextElementSibling?.textContent).toContain('there is nothing to theme');
            expect(container.querySelector('.rp-lead')?.textContent).toBe('Kill. Nobody has asked for dark exports.');
            expect(container.textContent?.match(/nothing to theme/g)).toHaveLength(1);
        });
    });

    describe('a missing part', () => {
        it('renders only its facts and the lead for a decision with nothing else', () => {
            const container = renderPage(fixture('idea-reports', 'member-badges'));
            expect(container.children).toHaveLength(2);
            expect(container.querySelector('h2, ul, dl')).toBeNull();
            expect(container.querySelector('.rp-strip')?.textContent).toBe('Go2026-10-03 · member-badges · reviewed intake.md');
            expect(container.querySelector('.rp-lead')?.textContent).toBe('Go. Three requesters, a small change, and no constitution conflict.');
        });

        it('renders no empty section for an empty closing', () => {
            const closings: IdeaDecision['closing'][] = [
                { verdict: 'go', fields: [] },
                { verdict: 'needs-clarification', questionCount: 0 },
                { verdict: 'kill', trigger: '  ' },
            ];
            for (const closing of closings) {
                const container = renderPage({ verdict: closing!.verdict, scorecard: [], closing });
                expect(container.querySelector('h2, ul, dl')).toBeNull();
            }
        });

        it('renders the heading and the revisit sentence without an empty list', () => {
            const container = renderPage({
                verdict: 'needs-clarification',
                scorecard: [],
                closing: { verdict: 'needs-clarification', questionCount: 0, revisit: 'problem' },
            });
            expect(container.querySelector('ul')).toBeNull();
            expect(container.querySelector('h2#what-is-blocking + p')?.textContent).toBe('Revisit the Problem stage.');
        });
    });

    describe('hostile text', () => {
        it('renders markup in report text as text', () => {
            const container = renderPage({
                verdict: 'go',
                lead: '<img src=x onerror=1>',
                scorecard: [{ criterion: '<script>x</script>', reason: '"><img src=x>' }],
                closing: { verdict: 'go', fields: [{ term: '<i>Term</i>', text: '<img src=x>' }] },
            });
            expect(container.querySelector('img, script, i')).toBeNull();
            expect(container.querySelector('dt')?.textContent).toBe('<i>Term</i>');
        });
    });

    describe('the full go fixture', () => {
        it('says no long sentence twice', () => {
            const container = renderPage(fixture('report-pages', 'saved-filters'));
            const blocks = Array.from(container.querySelectorAll('p, li > span, dt, h2')).map(el => el.textContent ?? '');
            const sentences = blocks
                .flatMap(block => block.split(/(?<=[.!?])\s+/))
                .map(sentence => sentence.trim())
                .filter(sentence => sentence.length > 30);
            expect(sentences.length).toBeGreaterThan(10);
            expect(new Set(sentences).size).toBe(sentences.length);
        });
    });
});

describe('specs made from this idea', () => {
    afterEach(() => {
        delete (globalThis as { vscode?: unknown }).vscode;
    });

    it('lists each spec and opens it on click', () => {
        const postMessage = jest.fn();
        (globalThis as { vscode?: unknown }).vscode = { postMessage };
        const container = document.createElement('div');
        render(<IdeaDecisionPage decision={{ verdict: 'go', scorecard: [] }} specs={[{ name: 'Saved filters', path: '/w/specs/042-saved-filters/spec.md' }]} />, container);
        expect(container.querySelector('h2#specs-from-this-idea')?.textContent).toBe('Specs made from this idea');
        const link = container.querySelector<HTMLButtonElement>('.rp-specs__link');
        expect(link?.textContent).toBe('Saved filters');
        link?.click();
        expect(postMessage).toHaveBeenCalledWith({ type: 'openFile', filename: '/w/specs/042-saved-filters/spec.md' });
    });

    it('says nothing when no spec came from the idea', () => {
        const container = document.createElement('div');
        render(<IdeaDecisionPage decision={{ verdict: 'go', scorecard: [] }} />, container);
        expect(container.querySelector('#specs-from-this-idea')).toBeNull();
    });
});
