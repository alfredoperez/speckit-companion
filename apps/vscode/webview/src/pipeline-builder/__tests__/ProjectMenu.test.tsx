/**
 * @jest-environment jsdom
 */
import { ProjectMenu } from '../ProjectMenu';
import type { BuilderProject } from '../../../../src/protocol/pipeline';
import { flush, mount } from './support';

const PROJECTS: BuilderProject[] = [
    { root: '/architecture', name: 'architecture' },
    { root: '/web', name: 'platform-web', buildState: 'current' },
    { root: '/mobile', name: 'platform-mobile', buildState: 'stale' },
    { root: '/libs', name: 'shared-libs', buildState: 'unconfigured' },
];

afterEach(() => { document.body.innerHTML = ''; });

it('says what each project runs and which ones wait for Build', () => {
    const host = mount(<ProjectMenu projects={PROJECTS} project="/web" onSelect={() => undefined} defaultOpen />);
    const rows = Array.from(host.querySelectorAll('.pb-menu-option'), row => ['label', 'note', 'trail']
        .map(part => row.querySelector(`.pb-menu-${part}`)?.textContent));
    expect(rows).toEqual([
        ['architecture', 'Stock Spec Kit', undefined],
        ['platform-web', 'SpecKit Companion', 'built'],
        ['platform-mobile', 'SpecKit Companion', 'not built'],
        ['shared-libs', 'SpecKit Companion', 'built'],
    ]);
    expect(host.querySelector('[aria-checked="true"] .pb-menu-label')?.textContent).toBe('platform-web');
});

it('asks for another project, and not for the one shown', async () => {
    const onSelect = jest.fn();
    const onOpen = jest.fn();
    const host = mount(<ProjectMenu projects={PROJECTS} project="/web" onSelect={onSelect} onOpen={onOpen} defaultOpen />);
    const [, web] = Array.from(host.querySelectorAll<HTMLButtonElement>('.pb-menu-option'));
    web.click();
    await flush();
    expect(onSelect).not.toHaveBeenCalled();
    host.querySelector<HTMLButtonElement>('.pb-menu-trigger')!.click();
    await flush();
    expect(onOpen).toHaveBeenCalledTimes(1);
    host.querySelectorAll<HTMLButtonElement>('.pb-menu-option')[2].click();
    expect(onSelect).toHaveBeenCalledWith('/mobile');
});

it('takes the keyboard back after a choice replaced the page', async () => {
    document.body.dataset.fromMenu = '';
    const host = mount(<ProjectMenu projects={PROJECTS} project="/web" onSelect={() => undefined} />);
    await flush();
    expect(document.activeElement).toBe(host.querySelector('.pb-menu-trigger'));
});

it('is not there with one project', () => {
    expect(mount(<ProjectMenu projects={PROJECTS.slice(1, 2)} project="/web" onSelect={() => undefined} />).textContent).toBe('');
});
