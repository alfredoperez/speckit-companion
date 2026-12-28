/** @jest-environment jsdom */
import * as vscode from 'vscode';
import { tempProjects, TempProjects } from '../../../core/__tests__/helpers/projects';
import { ProcessCreateProvider } from '../processCreateProvider';
import type { ExtensionToProcessCreate } from '../../../protocol/processCreate';

jest.mock('../../../extension',() => ({ getAIProvider: jest.fn() }));

let projects: TempProjects;
let draft: unknown;

const field = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

function type(id: string, text: string): void {
    field<HTMLInputElement>(id).value = text;
    field(id).dispatchEvent(new Event('input'));
}

/** Joins the real New bug page to its real script. */
function openForm(existingSlugs: string[] = []): void {
    const root = projects.make('api', '.specify');
    projects.open(root);
    new ProcessCreateProvider({ subscriptions: [], extensionUri: vscode.Uri.file('/ext') } as unknown as vscode.ExtensionContext).show('bug', root);
    const { webview } = (vscode.window.createWebviewPanel as jest.Mock).mock.results.slice(-1)[0].value;
    document.body.innerHTML = /<body>([\s\S]*)<\/body>/.exec(webview.html)![1];
    (globalThis as { vscode?: unknown }).vscode = { postMessage: jest.fn(), getState: () => draft, setState: (next: unknown) => { draft = next; } };
    document.dispatchEvent(new Event('DOMContentLoaded'));
    const data: ExtensionToProcessCreate = { type: 'init', kind: 'bug', assistantName: 'Claude Code', existingSlugs };
    window.dispatchEvent(new MessageEvent('message', { data }));
}

const saveLine = () => field('savesTo').parentElement!.textContent!.trim();

beforeAll(() => { jest.requireActual('../../../../webview/src/process-create/index'); });

beforeEach(() => {
    projects = tempProjects();
    draft = undefined;
});

afterEach(() => projects.dispose());

describe('the folder a bug is saved in', () => {
    it('shows as one line made from the text, with no field', () => {
        openForm();
        type('mainText', 'The sidebar count stays at 3');
        expect(saveLine()).toBe('Sends to Claude Code. Saves to .specify/bugs/the-sidebar-count-stays Change');
        expect(field('slugField').hidden).toBe(true);
        expect(field<HTMLButtonElement>('submitBtn').disabled).toBe(false);
    });

    it('opens its field by itself when the name is taken, and says so', () => {
        openForm(['login-loop']);
        type('mainText', 'Login loop');
        expect(field('slugField').hidden).toBe(false);
        expect(field('slugMessage').textContent).toBe('A bug named login-loop already exists.');
        expect(field<HTMLButtonElement>('submitBtn').disabled).toBe(true);
    });

    // Last: the script keeps an opened field for as long as its page lives, and the tests share one.
    it('opens its field on Change, with the name selected', () => {
        openForm();
        type('mainText', 'The sidebar count stays at 3');
        field('changeSlug').click();
        expect(field('slugField').hidden).toBe(false);
        expect(field('savesTo').hidden).toBe(true);
        expect(document.activeElement).toBe(field('slug'));
        type('slug', 'sidebar-count');
        type('mainText', 'Something else');
        expect(field<HTMLInputElement>('slug').value).toBe('sidebar-count');
    });
});
