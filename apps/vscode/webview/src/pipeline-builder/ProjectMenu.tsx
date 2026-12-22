// The project name in the header, and the list of open projects it switches between.
import { BuilderProject, needsBuild } from '../../../src/protocol/pipeline';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { Menu, MenuOption } from './Menu';

export interface ProjectMenuProps {
    projects: BuilderProject[];
    project: string;
    onSelect: (root: string) => void;
    onOpen?: () => void;
    defaultOpen?: boolean;
}

function row({ root, name, buildState }: BuilderProject, project: string): MenuOption {
    const waiting = buildState !== undefined && needsBuild(buildState);
    return {
        id: root,
        label: name,
        note: buildState ? 'SpecKit Companion' : 'Stock Spec Kit',
        checked: root === project,
        trail: waiting ? 'not built' : buildState && 'built',
        waiting,
    };
}

export function ProjectMenu({ projects, project, onSelect, onOpen, defaultOpen }: ProjectMenuProps) {
    const root = useRef<HTMLDivElement>(null);
    // Choosing here replaced the page, so the keyboard comes back to where it was.
    useLayoutEffect(() => {
        if (!root.current || document.body.dataset.fromMenu === undefined) { return; }
        delete document.body.dataset.fromMenu;
        root.current.querySelector<HTMLButtonElement>('.pb-menu-trigger')?.focus();
    });
    const current = projects.find(({ root }) => root === project);
    if (projects.length < 2 || !current) { return null; }
    return (
        <div class="builder-workflow builder-project" ref={root}>
            <Menu
                class="builder-workflow-current"
                trigger={<span class="builder-project-name">{current.name}</span>}
                label={`Project: ${current.name}`}
                title="The project this board shows and builds"
                options={projects.map(each => row(each, project))}
                defaultOpen={defaultOpen}
                onOpen={onOpen}
                onPick={root => root !== project && onSelect(root)} />
        </div>
    );
}
