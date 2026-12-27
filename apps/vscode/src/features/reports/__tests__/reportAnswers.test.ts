import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { buildAnswerPrompt, sentAnswersOf, stageReportAnswer } from '../reportAnswers';

describe('stageReportAnswer', () => {
    let root: string;

    beforeEach(() => {
        root = fs.mkdtempSync(path.join(os.tmpdir(), 'report-answers-'));
    });

    afterEach(() => {
        fs.rmSync(root, { recursive: true, force: true });
    });

    const answer = (question: string, text: string) =>
        stageReportAnswer(root, { kind: 'bug', slug: 'total-wrong', document: 'assessment', question, answer: text });

    it('returns the workspace-relative path with forward slashes', () => {
        const staged = answer('Since when?', 'Since the March release.');

        expect(staged).toMatch(/^\.speckit-companion\/report-answers\/bug-total-wrong-assessment-[0-9a-f]{8}\.md$/);
        expect(fs.existsSync(path.join(root, ...staged.split('/')))).toBe(true);
    });

    it('keeps an answer the assistant has not read yet when a second one is sent', () => {
        const first = answer('Since when?', 'Since the March release.');
        const staged = answer('Who asked?', 'Support, twice.');

        expect(fs.readFileSync(path.join(root, first), 'utf8')).toContain('Since the March release.');

        expect(fs.readFileSync(path.join(root, staged), 'utf8')).toBe('## Question\nWho asked?\n\n## Answer\nSupport, twice.\n\n');
    });

    it('still knows an answer after the page was closed, for a day, and only for its own item', () => {
        const documents = ['assessment', 'fix'];
        answer('Since when?', 'Since March.\n\nMaybe earlier.');
        stageReportAnswer(root, { kind: 'bug', slug: 'total-wrong-again', document: 'fix', question: 'Who asked?', answer: 'Support.' });

        expect(sentAnswersOf(root, 'bug', 'total-wrong', documents)).toEqual({ 'since when': 'Since March.\n\nMaybe earlier.' });
        expect(sentAnswersOf(root, 'bug', 'total-wrong', documents, Date.now() + 25 * 60 * 60 * 1000)).toEqual({});
    });

    it('refuses to write through a cache folder that links outside the project', () => {
        const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'outside-'));
        fs.symlinkSync(outside, path.join(root, '.speckit-companion'));

        expect(() => answer('Since when?', 'March.')).toThrow(/outside the project/);
        expect(fs.readdirSync(outside)).toEqual([]);
    });

    it('writes the ignore file once and leaves a later edit to it alone', () => {
        const ignore = path.join(root, '.speckit-companion', '.gitignore');
        answer('Since when?', 'March.');
        expect(fs.readFileSync(ignore, 'utf8')).toBe('*\n');

        fs.writeFileSync(ignore, '*\n!keep.md\n');
        answer('Who asked?', 'Support.');

        expect(fs.readFileSync(ignore, 'utf8')).toBe('*\n!keep.md\n');
    });
});

describe('buildAnswerPrompt', () => {
    const target = { kind: 'idea', folder: '.specify/assessments/x', document: 'intake', staged: '.speckit-companion/report-answers/a.md', reviseDecision: true } as const;

    it('names the document by its project-relative path and never starts a stage', () => {
        const prompt = buildAnswerPrompt({ ...target, kind: 'bug' });

        expect(prompt).toContain('Update .specify/assessments/x/intake.md');
        expect(prompt).not.toMatch(/^\/|slug=/);
        expect(prompt).not.toContain('decision.md');
    });

    it('names every document that asks the question, and decision.md once', () => {
        const prompt = buildAnswerPrompt({ ...target, alsoIn: ['research', 'decision'] });

        expect(prompt).toContain('Update .specify/assessments/x/intake.md, .specify/assessments/x/research.md and .specify/assessments/x/decision.md so the');
        expect(prompt.match(/decision\.md/g)).toHaveLength(1);
    });

    it('asks an idea to revise decision.md only when it exists', () => {
        expect(buildAnswerPrompt(target)).toContain('revise .specify/assessments/x/decision.md');
        expect(buildAnswerPrompt({ ...target, reviseDecision: false })).not.toContain('decision.md');
    });
});
