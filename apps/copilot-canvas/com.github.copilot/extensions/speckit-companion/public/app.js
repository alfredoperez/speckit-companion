import { anchorsIn, navState, resolveLedgerRefs, restoreDocControls, reveal, setupDocControls, slugForId } from '/doc-controls.mjs';
import { selectState, setupStatesSelect } from '/states-select.mjs';

const params = new URLSearchParams(location.search);
const token = params.get('token') ?? '';

const forcedTheme = ['light', 'dark'].includes(params.get('theme')) ? params.get('theme') : null;
const systemLight = window.matchMedia('(prefers-color-scheme: light)');
const applyTheme = () => {
    const theme = forcedTheme ?? (systemLight.matches ? 'light' : 'dark');
    document.documentElement.dataset.theme = theme;
    document.body.classList.toggle('vscode-light', theme === 'light');
    document.body.classList.toggle('vscode-dark', theme === 'dark');
};
applyTheme();
systemLight.addEventListener('change', applyTheme);

const STEPS = ['specify', 'plan', 'tasks', 'implement'];
const STEP_LABELS = { specify: 'Specify', plan: 'Plan', tasks: 'Tasks', implement: 'Implement', converge: 'Converge' };
const BADGE_LABELS = { completed: 'Done', 'in-progress': 'Running', 'not-started': 'Not started', waiting: 'Waiting for you' };
const STEP_WHY = {
    plan: 'Writes plan.md: the approach, research and design for this spec.',
    tasks: 'Breaks the plan into tasks.md, phased by user story.',
    implement: 'Works through tasks.md in order and checks each task off.',
    converge: 'Checks the code against the spec, and adds tasks for anything missing.',
};
const STATUS_TIERS = {
    specifying: 'active', planning: 'active', tasking: 'active', implementing: 'active',
    draft: 'info', specified: 'info', planned: 'info', 'ready-to-implement': 'info',
    implemented: 'success', completed: 'done', archived: 'muted',
};
const SECONDARY = [
    ['mark-complete', 'Mark complete', 'Close the spec without another check.'],
    ['status', 'Status', 'Ask for the resolved position and the next action.'],
    ['resume', 'Resume', 'Pick the run back up where it stopped.'],
    ['doctor', 'Doctor', 'Check the run health: unfinished steps, drift, missing files.'],
    ['ask', 'Ask Copilot', 'Ask where this spec stands (read only).'],
];
const WORKFLOW_NAMES = { companion: 'Companion', speckit: 'Spec Kit', auto: 'Auto' };
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

const state = {
    snapshot: null,
    // What the person last chose for the repository panel; null leaves it to the board.
    repositoryOpen: null,
    selected: null,
    detail: null,
    shown: null,
    filter: 'active',
    kind: 'spec',
    query: '',
    tab: null,
    answerDrafts: {},
    // The one small form that is open: words for a step's command, or what happened on a verify.md step.
    saying: null,
    // What was typed in each of those forms, by spec and step, until it is sent or cancelled.
    sayDrafts: {},
    detailRequest: 0,
    workflow: null,
    install: { dismissed: false, open: false },
};

const $ = (id) => document.getElementById(id);
const els = {
    list: $('spec-list'),
    listEmpty: $('list-empty'),
    detail: $('detail'),
    layout: $('layout'),
    repoLine: $('repo-line'),
    repositoryForm: $('repository-form'),
    repositorySettings: $('repository-settings'),
    repositoryToggle: $('repository-toggle'),
    repositoryRoot: $('repository-root'),
    repositoryBrowse: $('repository-browse'),
    repositoryWarning: $('repository-warning'),
    health: $('project-health'),
    repositoryFollow: $('repository-follow'),
    constitution: $('constitution-card'),
    coordinatedSession: $('coordinated-session'),
    coordinatedHint: $('coordinated-session-hint'),
    coordinatedBox: $('coordinated-session-box'),
    childrenBox: $('repository-children'),
    childrenHint: $('repository-children-hint'),
    childrenList: $('repository-children-list'),
    live: $('live'),
    liveLabel: $('live-label'),
    search: $('search'),
    refresh: $('refresh'),
    toast: $('toast'),
    toastMsg: $('toast-msg'),
    toastActions: $('toast-actions'),
    toastPrompt: $('toast-prompt'),
    toastFile: $('toast-file'),
    newSpec: $('new-spec'),
    newSpecToggle: $('new-spec-toggle'),
    newSpecText: $('new-spec-text'),
    newSpecCancel: $('new-spec-cancel'),
    newSpecSubmit: $('new-spec-submit'),
    newSpecWorkflow: $('new-spec-workflow'),
    newSpecHint: $('new-spec-hint'),
    newSpecInstall: $('new-spec-install'),
};

function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
        if (value == null || value === false) continue;
        if (key === 'class') node.className = value;
        else if (key === 'text') node.textContent = value;
        else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
        else if (key === 'dataset') Object.assign(node.dataset, value);
        else node.setAttribute(key, value === true ? '' : value);
    }
    for (const child of children.flat()) {
        if (child == null || child === false) continue;
        node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return node;
}

async function api(path, body) {
    const response = await fetch(path, {
        method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json', 'x-speckit-token': token },
        body: body ? JSON.stringify(body) : undefined,
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
    return data;
}

const TOAST_MS = 4000;

function hideToast() {
    clearTimeout(toast.timer);
    els.toast.classList.remove('is-visible');
}

function armToast() {
    clearTimeout(toast.timer);
    if (!toast.pinned) toast.timer = setTimeout(hideToast, TOAST_MS);
}

/** A short line that fades; with `prompt`, the message that was sent sits behind Show prompt and Copy, with the path of its instruction file. `pinned` keeps it up. */
function showToast({ message, prompt = null, file = null, pinned = false }) {
    toast.pinned = pinned;
    els.toastMsg.replaceChildren(...[message].flat());
    els.toastPrompt.textContent = prompt ?? '';
    els.toastPrompt.hidden = !(prompt && pinned);
    els.toastFile.replaceChildren(...(prompt && file ? fileLine(file) : []));
    els.toastFile.hidden = els.toastPrompt.hidden || !file;
    els.toastActions.replaceChildren(...(prompt ? promptActions(prompt, file) : []));
    els.toast.classList.add('is-visible');
    armToast();
}

function toast(...message) {
    showToast({ message });
}

async function copyText(text) {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        return false;
    }
}

function copyButton(text, label = 'Copy') {
    const button = el('button', {
        class: 'btn btn-chip',
        type: 'button',
        onclick: async () => { button.textContent = await copyText(text) ? 'Copied' : 'Copy failed'; },
    }, label);
    return button;
}

function fileLine(file) {
    return ['Run instructions: ', el('code', {}, file), ' ', copyButton(file, 'Copy path')];
}

function promptActions(prompt, file) {
    const label = () => (els.toastPrompt.hidden ? 'Show prompt' : 'Hide prompt');
    const toggle = el('button', {
        class: 'btn btn-chip',
        type: 'button',
        'aria-controls': 'toast-prompt',
        'aria-expanded': String(!els.toastPrompt.hidden),
        onclick: () => {
            els.toastPrompt.hidden = !els.toastPrompt.hidden;
            els.toastFile.hidden = els.toastPrompt.hidden || !file;
            toggle.setAttribute('aria-expanded', String(!els.toastPrompt.hidden));
            toggle.textContent = label();
            if (!els.toastPrompt.hidden) {
                toast.pinned = true;
                armToast();
            }
        },
    }, label());
    const close = el('button', { class: 'btn btn-icon toast-close', type: 'button', 'aria-label': 'Dismiss', onclick: hideToast }, '×');
    return [toggle, copyButton(prompt), close];
}

async function reportSend({ prompt, sent, instructionsFile: file = null }, what = 'your question') {
    if (sent) {
        const command = prompt.split(/\s/, 1)[0];
        showToast({ message: command.startsWith('/') ? ['Sent ', el('code', {}, command), ' to the chat'] : `Sent ${what} to the chat`, prompt, file });
        return;
    }
    const copied = await copyText(prompt);
    showToast({
        message: copied ? 'No chat session here, so the prompt was copied. Paste it into the chat.' : 'No chat session here. Copy the prompt and paste it into the chat.',
        prompt,
        file,
        pinned: true,
    });
}

const INSTALL_DISMISSED = 'speckit-install-hint-dismissed';
try {
    state.install.dismissed = sessionStorage.getItem(INSTALL_DISMISSED) === '1';
} catch { /* no storage: the line stays dismissible for this page */ }

function refreshInstallHints() {
    renderSpecifyChoices();
    if (state.detail) renderDetail();
}

async function askInstall(button) {
    button.disabled = true;
    try {
        await reportSend(await api('/api/install', {}), 'the install request');
    } catch (error) {
        toast(`Could not send: ${error.message}`);
    } finally {
        button.disabled = false;
    }
}

const hintNodes = {};

/** The install line for one place on the page, the same node for as long as it says the same thing, so a redraw keeps a "Copied" in it. */
function installHint(place) {
    const command = state.snapshot?.specify?.installCommand;
    if (!command || state.install.dismissed) return null;
    const key = `${command}\n${state.install.open}`;
    if (hintNodes[place]?.key !== key) hintNodes[place] = { key, node: buildInstallHint(command) };
    return hintNodes[place].node;
}

/** One quiet line, shown only where SpecKit Companion is not installed, that opens to the install command. */
function buildInstallHint(command) {
    const { open } = state.install;
    return el('div', { class: 'install-hint' },
        el('p', { class: 'install-hint__line' },
            'SpecKit Companion is not installed in this project, so the standard Spec Kit commands run. ',
            el('button', {
                class: 'btn-link',
                type: 'button',
                'aria-expanded': String(open),
                onclick: () => {
                    state.install.open = !open;
                    refreshInstallHints();
                },
            }, 'Install it'),
            el('button', {
                class: 'btn btn-icon install-hint__dismiss',
                type: 'button',
                'aria-label': 'Dismiss the install note',
                onclick: () => {
                    state.install.dismissed = true;
                    try {
                        sessionStorage.setItem(INSTALL_DISMISSED, '1');
                    } catch { /* dismissed for this page only */ }
                    refreshInstallHints();
                },
            }, '×')),
        open ? el('div', { class: 'install-hint__how' },
            el('code', {}, command),
            copyButton(command),
            el('button', { class: 'btn btn-chip', type: 'button', onclick: (e) => askInstall(e.currentTarget) }, 'Ask Copilot to install it')) : null);
}

els.toast.addEventListener('pointerenter', () => clearTimeout(toast.timer));
els.toast.addEventListener('pointerleave', armToast);
els.toast.addEventListener('focusin', () => clearTimeout(toast.timer));
els.toast.addEventListener('focusout', (event) => { if (!els.toast.contains(event.relatedTarget)) armToast(); });

function relativeTime(iso) {
    if (!iso) return '';
    const seconds = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
    if (!Number.isFinite(seconds)) return '';
    if (seconds < 60) return 'just now';
    const units = [['y', 31536000], ['mo', 2592000], ['d', 86400], ['h', 3600], ['m', 60]];
    for (const [unit, size] of units) {
        if (seconds >= size) return `${Math.floor(seconds / size)}${unit} ago`;
    }
    return 'just now';
}

function statusPill(spec) {
    const tier = spec.planQuestion ? 'waiting' : spec.checksRunning ? 'active' : spec.status ? STATUS_TIERS[spec.status] ?? 'info' : 'muted';
    return el('span', { class: `pill tier-${tier}`, title: spec.status ? `Status: ${spec.statusLabel}` : 'No .spec-context.json: position read from the files' }, spec.statusLabel);
}

/** A step's state as the rails draw it: a plan that asks is waiting, not running. */
const stateOf = ({ steps, planQuestion }, step) => (step === 'plan' && planQuestion ? 'waiting' : steps[step]);

function miniRail(spec) {
    return el('span', { class: 'mini-rail', role: 'img', 'aria-label': STEPS.map(s => `${STEP_LABELS[s]} ${BADGE_LABELS[stateOf(spec, s)].toLowerCase()}`).join(', ') },
        STEPS.map(s => el('span', { dataset: { state: stateOf(spec, s) }, title: `${STEP_LABELS[s]}: ${BADGE_LABELS[stateOf(spec, s)]}` })));
}

const KINDS = { spec: ['Specs', 'specs'], bug: ['Bugs', 'bugs'], idea: ['Ideas', 'ideas'] };
const reports = () => state.snapshot?.reports ?? [];
/** The kind the open row is, or the one last picked above the list. */
const kindOf = id => reports().find(r => r.id === id)?.kind ?? 'spec';
const itemsOf = kind => (kind === 'spec' ? state.snapshot?.specs ?? [] : reports().filter(r => r.kind === kind));

/** Specs, Bugs or Ideas, above the filter; only for a project that has a bug or an idea. */
function renderKinds() {
    const kinds = Object.keys(KINDS).filter(kind => kind === 'spec' || itemsOf(kind).length > 0);
    if (!kinds.includes(state.kind)) state.kind = 'spec';
    const box = $('kinds');
    box.hidden = kinds.length === 1;
    box.style.gridTemplateColumns = `repeat(${kinds.length}, 1fr)`;
    const focused = box.contains(document.activeElement) && document.activeElement.dataset.kind;
    box.replaceChildren(...kinds.map(kind => el('button', {
        type: 'button', role: 'radio', 'aria-checked': String(kind === state.kind), dataset: { kind },
        onclick: () => {
            state.kind = kind;
            const first = itemsOf(kind).find(item => !item.done) ?? itemsOf(kind)[0];
            if (first && window.matchMedia('(min-width: 761px)').matches) select(first.id);
            else renderBoard();
        },
    }, KINDS[kind][0], ' ', el('span', { class: 'count' }, itemsOf(kind).length))));
    if (focused) box.querySelector(`[data-kind="${focused}"]`)?.focus();
    els.search.placeholder = state.kind === 'spec' ? 'Search by name or number' : 'Search by name';
    els.search.setAttribute('aria-label', `Search ${KINDS[state.kind][1]}`);
    els.list.setAttribute('aria-label', `${KINDS[state.kind][0].slice(0, -1)} list`);
}

const reportPill = report => el('span', { class: `pill tier-${report.tier}` }, report.statusLabel);

function visibleItems(filter = state.filter) {
    const specs = itemsOf(state.kind);
    const q = state.query.trim().toLowerCase();
    return specs.filter(spec => {
        if (filter === 'active' && spec.done) return false;
        if (filter === 'done' && !spec.done) return false;
        if (!q) return true;
        return (spec.name ?? spec.slug).toLowerCase().includes(q) || spec.title.toLowerCase().includes(q);
    });
}

/** Why the list is empty; a search that only the other tab answers offers the way there. */
function emptyList() {
    const names = KINDS[state.kind][1];
    if (state.kind === 'spec' && itemsOf('spec').length === 0) {
        return [state.snapshot.missingSpecDirectories ? 'No spec directory found. Check the repository directory above.' : 'No specs here yet. Use New spec to start one.'];
    }
    if (!state.query.trim()) return [state.filter === 'done' ? `No done ${names} yet.` : `No active ${names}.`];
    const other = { active: 'done', done: 'active' }[state.filter];
    const there = other ? visibleItems(other).length : 0;
    return [`No ${names} match.`, there ? el('button', { class: 'btn btn-chip', type: 'button', onclick: () => setFilter(other) }, `${there} ${there === 1 ? 'match' : 'matches'} in ${other === 'done' ? 'Done' : 'Active'}`) : null].filter(Boolean);
}

function renderChildren() {
    const children = state.snapshot.children ?? [];
    const note = state.snapshot.childNote;
    // With no child sessions the note only says the runtime cannot list them, which someone building with Spec Kit has no use for.
    els.childrenBox.hidden = children.length === 0;
    els.childrenHint.textContent = children.length > 1 && state.snapshot.rootSource !== 'selected'
        ? 'This chat owns several sessions. Choose the one whose specs to show.'
        : note ?? '';
    els.childrenList.replaceChildren(...children.map(child => el('li', {},
        el('button', {
            class: 'btn btn-quiet',
            type: 'button',
            title: child.cwd,
            'aria-pressed': String(child.cwd === state.snapshot.root),
            onclick: async () => {
                try {
                    const result = await api('/api/root/child', { sessionId: child.sessionId });
                    toast(`Showing ${result.root}`);
                } catch (error) {
                    toast(`Could not select the session: ${error.message}`);
                }
            },
        }, child.name || child.sessionId))));
}

/** The session and repository controls stay folded behind the Repository button unless the board needs them: no specs found, a chosen or bound repository, or a coordinator's session list. */
function renderRepositorySettings() {
    const snapshot = state.snapshot;
    const needed = Boolean(snapshot.missingSpecDirectories)
        || ['selected', 'bound'].includes(snapshot.rootSource)
        || Boolean(snapshot.boundSession)
        || (snapshot.coordinatedSessions ?? []).length > 0;
    const open = state.repositoryOpen ?? needed;
    els.repositorySettings.hidden = !open;
    els.repositoryToggle.setAttribute('aria-expanded', String(open));
    // An empty form would still draw its padding and border as a blank bar.
    els.repositoryForm.hidden = [els.repositorySettings, els.repositoryWarning, els.constitution, els.health, els.childrenBox].every(part => part.hidden);
}

function renderCoordinatedSessions() {
    const sessions = state.snapshot.coordinatedSessions ?? [];
    const bound = state.snapshot.boundSession;
    const missing = bound && !sessions.some(session => session.sessionId === bound.sessionId);
    els.coordinatedSession.replaceChildren(el('option', { value: '', text: 'Choose a coordinated session' }));
    if (missing) els.coordinatedSession.append(el('option', { value: bound.sessionId, text: `${bound.name} (unavailable)` }));
    for (const session of sessions) {
        els.coordinatedSession.append(el('option', { value: session.sessionId, text: `${session.name}${session.activity ? ` · ${session.activity}` : ''}` }));
    }
    // Only a coordinator setup has sessions to pick from; without one the picker is an empty box.
    els.coordinatedBox.hidden = sessions.length === 0 && !bound;
    els.coordinatedSession.value = bound?.sessionId ?? '';
    els.coordinatedHint.textContent = missing
        ? 'The selected session is not in the latest list. Its last repository remains open; ask the coordinator to refresh or disconnect.'
        : sessions.length ? 'The coordinator maintains this list; commands run in this chat.' : 'Ask the coordinator to update the session list.';
}

/** One line on the project's constitution, with a button to run the stock command, shown only while it is missing or still the template. */
function renderConstitution() {
    const { constitution, missingSpecDirectories } = state.snapshot;
    els.constitution.hidden = !constitution || missingSpecDirectories || constitution.state === 'in-place';
    if (els.constitution.hidden) return;
    const label = constitution.state === 'missing' ? 'No constitution yet' : 'Constitution · still the template';
    els.constitution.replaceChildren(
        el('span', { class: 'constitution-card__label' }, label),
        el('button', {
            class: 'btn btn-quiet',
            type: 'button',
            title: 'Sends the standard constitution command to Copilot',
            onclick: async (e) => {
                const button = e.currentTarget;
                button.disabled = true;
                try {
                    await reportSend(await api('/api/constitution', {}));
                } catch (error) {
                    toast(`Could not send: ${error.message}`);
                } finally {
                    button.disabled = false;
                }
            },
        }, 'Run constitution'));
}

function renderHealth() {
    const items = state.snapshot?.health ?? [];
    const panel = els.health;
    const problems = items.filter(item => !item.ok);
    const pending = items.some(item => item.pending);
    // A project with nothing to fix needs no panel saying so.
    panel.hidden = problems.length === 0 && !pending;
    if (panel.hidden) return;
    const wasPending = panel.dataset.pending === '1';
    if (!problems.length) panel.open = false;
    else if (!panel.dataset.seen || (wasPending && !pending && !panel.dataset.folded)) panel.open = true;
    panel.dataset.seen = '1';
    panel.dataset.pending = pending ? '1' : '';
    if (!panel.dataset.bound) {
        panel.dataset.bound = '1';
        panel.addEventListener('click', (event) => { if (event.target.closest?.('summary') && panel.open) panel.dataset.folded = '1'; });
    }
    panel.replaceChildren(
        el('summary', { text: problems.length ? `Project health: ${problems.length} to fix` : pending ? 'Project health: checking\u2026' : 'Project health: all ready' }),
        el('ul', {}, items.map(item => el('li', { class: item.pending ? 'health-pending' : item.ok ? 'health-ok' : 'health-warn' },
            el('span', { text: item.pending ? '\u2026 ' : item.ok ? '\u2713 ' : '\u26A0 ' }),
            el('strong', { text: item.label }),
            el('span', { text: ` ${item.detail}` }),
            item.fix ? el('span', { class: 'health-fix', text: ` \u2014 ${item.fix}` }) : null))),
    );
}

function renderBoard() {
    const specs = state.snapshot?.specs ?? [];
    const active = specs.filter(s => !s.done).length;
    renderKinds();
    const items = itemsOf(state.kind);
    const open = items.filter(item => !item.done).length;
    $('count-active').textContent = open;
    $('count-done').textContent = items.length - open;
    $('count-all').textContent = items.length;
    els.repoLine.textContent = `${state.snapshot.repoName} · ${active} active of ${count(specs.length, 'spec')}`;
    els.repoLine.title = state.snapshot.root;
    if (document.activeElement !== els.repositoryRoot) els.repositoryRoot.value = state.snapshot.root;
    els.repositoryWarning.hidden = !state.snapshot.missingSpecDirectories;
    els.repositoryFollow.hidden = !['selected', 'bound'].includes(state.snapshot.rootSource);
    els.repositoryFollow.textContent = state.snapshot.boundSession ? `Disconnect from ${state.snapshot.boundSession.name}` : 'Follow session';
    els.repositoryFollow.title = state.snapshot.boundSession ? 'Stop showing the bound session and go back to this chat\'s own directory' : 'Drop the chosen directory and follow this session';
    els.repoLine.textContent += `${state.snapshot.boundSession ? ` · from ${state.snapshot.boundSession.name}` : ''} · Follow each spec and send its next step to Copilot`;
    els.repositoryWarning.textContent = `No spec directory found in ${state.snapshot.root}. Choose the repository containing your specs.`;
    renderConstitution();
    renderHealth();
    renderChildren();
    renderCoordinatedSessions();
    renderRepositorySettings();

    const shown = visibleItems();
    els.listEmpty.hidden = shown.length > 0;
    els.listEmpty.replaceChildren(...(shown.length ? [] : emptyList()));
    const focused = els.list.contains(document.activeElement) ? document.activeElement.dataset.id : null;
    els.list.replaceChildren(...shown.map(spec => el('li', {},
        el('button', {
            class: 'spec-card',
            type: 'button',
            'aria-current': spec.id === state.selected ? 'true' : 'false',
            dataset: { id: spec.id },
            onclick: () => select(spec.id, { pushView: true }),
        },
        el('span', { class: 'card-top' },
            spec.number ? el('span', { class: 'card-num' }, spec.number) : null,
            el('span', { class: 'sb-title', title: spec.title }, spec.title)),
        spec.kind ? el('span', { class: 'card-meta' }, reportPill(spec), el('span', { class: 'card-note' }, spec.note)) : el('span', { class: 'card-meta' },
            statusPill(spec),
            miniRail(spec),
            spec.tasks && spec.tasks.total > 0 ? el('span', { class: 'card-tasks', title: 'Tasks done' }, `${spec.tasks.checked}/${spec.tasks.total}`) : null,
            el('span', { class: 'card-time', title: cardTime(spec) ?? '' }, relativeTime(cardTime(spec))))))));
    if (focused) els.list.querySelector(`[data-id="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
}

// A checkout resets file times, so they stand in for activity only on a spec with no run record.
const cardTime = spec => spec.lastActivity ?? (spec.hasContext ? null : spec.updatedAt);

function nextAction(spec) {
    const { commands } = state.detail;
    if (spec.planQuestion) return { title: 'The plan waits for your answer', why: spec.planQuestion.question, command: null };
    if (spec.split && !spec.done) return { title: 'This spec is split into slices', why: 'Each slice runs its own steps. Open the next one from the Roadmap on the Overview.', command: null };
    const canResume = commands.includes('resume');
    if (spec.checksRunning) return { title: 'All tasks done', why: 'Checks and review still running. If the run stopped, resume it or mark the spec complete.', command: canResume ? 'resume' : null, label: 'Resume', again: true };
    // A build of one part ended: implement is still open and has a next step.
    const running = spec.converging ? 'converge' : STEPS.find(s => spec.steps[s] === 'in-progress' && !spec.next);
    if (running) {
        // Specify has no button of its own: it starts from New spec.
        const command = canResume ? 'resume' : running === 'specify' ? null : running;
        return {
            title: `${STEP_LABELS[running]} is running`,
            why: `If the run stopped, ${canResume ? 'resume it' : command ? `run ${running} again` : 'start it again from New spec'}.`,
            command,
            label: canResume ? 'Resume' : `Run ${running} again`,
            again: true,
        };
    }
    // Specify starts from New spec, so an unwritten spec still leads to plan here.
    const pending = spec.next === 'specify' ? 'plan' : spec.next;
    if (pending) {
        const open = pending === 'implement' && spec.steps.implement !== 'not-started' ? spec.tasks.total - spec.tasks.checked : 0;
        return { title: open ? `${open} ${open === 1 ? 'task is' : 'tasks are'} still open` : `Next: ${STEP_LABELS[pending]}`, why: STEP_WHY[pending], command: pending, label: `Run ${pending}` };
    }
    return { title: 'This spec is finished', why: `Every step ran.${commands.includes('doctor') ? ' Run doctor if anything looks off.' : ''}`, command: commands.includes('doctor') ? 'doctor' : null, label: 'Run doctor' };
}

async function run(command, button, answer, words = {}) {
    const spec = state.detail?.spec;
    if (!spec) return;
    const draft = state.saying?.command === command && Object.hasOwn(words, 'guidance') ? state.saying : null;
    const key = draft && draftKey(draft);
    button.disabled = true;
    try {
        const result = await api('/api/run', { spec: spec.id, command, answer, ...words });
        if (result.sent) {
            if (draft && draft.words === words.guidance && draft.part === words.part) forgetDraft(key, draft);
            button.classList.add('sent');
            setTimeout(() => button.classList.remove('sent'), 2400);
        }
        await reportSend(result);
    } catch (error) {
        toast(`Could not send: ${error.message}`);
    } finally {
        button.disabled = false;
    }
}

/** The steps with where each stands: how long a finished one took, when it was measured. Converge joins once it is next, running or has run. */
function renderRail(spec, facts) {
    const converge = spec.converging ? 'in-progress' : spec.next === 'converge' ? 'not-started' : facts.converged ? 'completed' : null;
    const at = step => (step === 'converge' ? converge : stateOf(spec, step));
    const says = step => (at(step) === 'completed' && facts.labels[step]) || (step === 'implement' && at(step) !== 'completed' && facts.round) || BADGE_LABELS[at(step)];
    return el('ol', { class: 'rail', 'aria-label': 'Pipeline' }, [...STEPS, ...(converge ? ['converge'] : [])].map((step, i) => el('li', { dataset: { state: at(step) } },
        el('span', { class: 'rail-node', 'aria-hidden': 'true' }, ({ completed: '✓', waiting: '?' })[at(step)] ?? String(i + 1)),
        el('span', { class: 'sb-rail-label' }, STEP_LABELS[step]),
        el('span', { class: 'rail-state', 'aria-hidden': 'true' }, says(step)),
        el('span', { class: 'sr-only' }, `: ${BADGE_LABELS[at(step)]}${says(step) === BADGE_LABELS[at(step)] ? '' : `, ${says(step)}`}`))));
}

/** One button per answer the plan offers, and a line for the person's own words. */
function answerForm({ id, planQuestion }) {
    const key = JSON.stringify([state.snapshot.root, id]);
    const own = el('input', { type: 'text', 'aria-label': 'Your answer', placeholder: planQuestion.answers.length ? 'Or answer in your own words' : 'Your answer', autocomplete: 'off', 'data-keep': 'answer', oninput: () => { state.answerDrafts[key] = own.value; } });
    // Every redraw builds the form again, so what was typed so far is put back.
    own.value = state.answerDrafts[key] ?? '';
    return el('form', {
        class: 'next-answer',
        onsubmit: (e) => {
            e.preventDefault();
            if (own.value.trim()) run('plan', e.currentTarget.querySelector('[type=submit]'), own.value);
        },
    },
    planQuestion.answers.map(answer => el('button', { class: 'btn', type: 'button', onclick: (e) => run('plan', e.currentTarget, answer) }, answer)),
    own,
    el('button', { class: 'btn btn-quiet', type: 'submit' }, 'Send'));
}

/** Open a small form, or close it with null; the page is drawn again around it. */
function say(form) {
    state.saying = form && Object.assign(state.sayDrafts[draftKey(form)] ??= {}, form);
    renderDetail();
    if (form) els.detail.querySelector('.say [name=words]')?.focus();
}

const draftKey = ({ command, step, result }) => JSON.stringify([state.snapshot.root, state.selected, command, step, result]);

/** Close the open form and forget what was typed in it. */
function unsay() {
    if (state.saying) forgetDraft(draftKey(state.saying), state.saying);
}

function forgetDraft(key, draft) {
    if (state.sayDrafts[key] !== draft) return;
    delete state.sayDrafts[key];
    if (state.saying === draft) say(null);
}

const sayLabel = (text, field) => el('label', {}, text, field);

function sayForm({ label, submit, required = false, onsubmit }, ...fields) {
    const form = state.saying;
    const words = el('input', { type: 'text', name: 'words', 'data-keep': 'words', autocomplete: 'off', required, oninput: () => { form.words = words.value; } });
    words.value = form.words ?? '';
    return el('form', {
        class: 'say',
        'aria-label': submit,
        onkeydown: (e) => { if (e.key === 'Escape') say(null); },
        onsubmit: (e) => {
            e.preventDefault();
            if (!required || words.value.trim()) onsubmit(e.currentTarget.querySelector('[type=submit]'));
        },
    },
    fields,
    sayLabel(label, words),
    el('div', { class: 'say__buttons' },
        el('button', { class: 'btn btn-quiet', type: 'button', onclick: unsay }, 'Cancel'),
        el('button', { class: 'btn btn-primary', type: 'submit' }, submit)));
}

const TAKES_WORDS = new Set(['plan', 'tasks', 'implement']);

/** The step's button, with an arrow that opens the form for a line of guidance, as in VS Code. A running step's is quiet: sending it again is for a run that stopped. */
function stepButton({ command, label, again }) {
    const button = el('button', { class: again ? 'btn' : 'btn btn-primary', type: 'button', 'data-keep': 'step', onclick: (e) => run(command, e.currentTarget, undefined, { again }) }, label);
    if (again || !TAKES_WORDS.has(command)) return button;
    const open = state.saying?.command === command;
    const arrow = el('button', {
        class: 'btn btn-primary',
        type: 'button',
        'aria-label': `Say more to ${label}`,
        title: command === 'implement' && state.detail.parts?.length ? 'Add guidance, or build one part' : 'Add guidance',
        'aria-expanded': String(open),
        onclick: () => say(open ? null : { command }),
    });
    arrow.innerHTML = '<svg width="10" height="6" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" stroke="currentColor" fill="none" stroke-width="1.4"/></svg>';
    return el('span', { class: 'btn-split' }, button, arrow);
}

function sayMore({ command, label, again }) {
    const form = state.saying;
    if (again || !form || form.command !== command) return null;
    const parts = command === 'implement' ? state.detail.parts ?? [] : [];
    const part = el('select', { 'data-keep': 'part', onchange: () => { form.part = part.value; } },
        el('option', { value: '' }, 'Everything that is open'),
        parts.map(p => el('option', { value: p.id }, p.label)));
    part.value = parts.some(p => p.id === form.part) ? form.part : '';
    return sayForm({ label: 'Guidance, optional', submit: label, onsubmit: (button) => run(command, button, undefined, { guidance: form.words, part: form.part }) },
        parts.length ? sayLabel('Build', part) : null);
}

function renderNext(spec) {
    const next = nextAction(spec);
    const { commands, sends } = state.detail;
    const says = command => (sends[command] ? `Sends ${sends[command]} to Copilot` : 'Sends a question to Copilot');
    const more = SECONDARY
        .filter(([command]) => command === 'ask' || commands.includes(command))
        .filter(([command]) => command !== next.command && !(command === 'resume' && (spec.done || spec.split)) && !(command === 'mark-complete' && (spec.done || (spec.steps.implement !== 'completed' && !spec.checksRunning))))
        .map(([command, label, title]) => el('button', { class: 'btn btn-chip', type: 'button', title: `${title} ${says(command)}.`, onclick: (e) => run(command, e.currentTarget) }, label));
    const questions = spec.openQuestions ?? 0;
    if (questions > 0 && commands.includes('clarify')) {
        more.unshift(el('button', { class: 'btn btn-chip', type: 'button', title: `Answer the spec's open questions. ${says('clarify')}.`, onclick: (e) => run('clarify', e.currentTarget) },
            `Clarify · ${questions} open question${questions === 1 ? '' : 's'}`));
    }
    // An answer goes to the plan step.
    const sent = sends[next.command ?? (spec.planQuestion ? 'plan' : null)];
    const sendLine = sent ? el('p', { class: 'next-sends' }, 'Sends ', el('code', {}, sent), ' to Copilot') : null;
    return el('section', { class: 'next', 'aria-label': 'Next step' },
        el('div', { class: 'next-main' },
            el('div', { class: 'next-copy' }, el('p', { class: 'next-title' }, next.title), el('p', { class: 'next-why' }, next.why)),
            next.command ? el('div', { class: 'next-act' }, stepButton(next), sendLine) : null),
        sayMore(next),
        spec.planQuestion ? answerForm(spec) : null,
        spec.planQuestion ? sendLine : null,
        el('div', { class: 'next-more' }, more),
        installHint('card'));
}

function tabsFor(detail) {
    const tabs = detail.overviewHtml ? [{ id: 'overview', label: 'Overview' }] : [];
    tabs.push(...detail.documents.map(doc => ({
        id: `doc:${doc.type}`,
        label: doc.label,
        count: doc.type === 'tasks' && detail.spec.tasks ? `${detail.spec.tasks.checked}/${detail.spec.tasks.total}` : null,
    })));
    for (const step of detail.spec.split ? [] : ['plan', 'tasks']) {
        if (!detail.documents.some(d => d.type === step)) tabs.push({ id: `missing:${step}`, label: STEP_LABELS[step], missing: true });
    }
    tabs.push({ id: 'activity', label: 'Activity', count: detail.history.length ? String(detail.history.length) : null });
    return tabs;
}

const DRAWN_LAYOUT = /^(left|top|width|height|max-width|aspect-ratio|flex-grow|--w|--d)$/;

function viewerScope(...children) {
    const scope = el('div', { class: 'viewer-scope' }, el('main', { class: 'content-area' }, children));
    // The page's policy drops style attributes in markup, so the sizes and places of what the viewer draws are set again as properties, and nothing else is.
    for (const node of scope.querySelectorAll('.states-stage[style], .states-stage > .states-state[style], .lg-seg[style], .lg-sp-bar > i[style], .pl-tree [style]')) {
        for (const rule of node.getAttribute('style').split(';')) {
            const [name, value] = rule.split(':').map(part => part.trim());
            if (DRAWN_LAYOUT.test(name) && /^[\d.\s/%px]+$/.test(value ?? '')) node.style.setProperty(name, value);
        }
    }
    return scope;
}

const pickedStates = () => [...els.detail.querySelectorAll('.states-card')].map(card => card.querySelector('.states-state.is-selected')?.dataset.state);

/** A redraw starts every states card over, so the state picked in each is picked again. */
function restoreStates(picked) {
    els.detail.querySelectorAll('.states-card').forEach((card, i) => {
        const button = picked[i] === undefined ? null : card.querySelector(`.states-state[data-state="${CSS.escape(picked[i])}"]`);
        if (button && !button.classList.contains('is-selected')) selectState(button);
    });
}

function renderPanel(detail, tabId) {
    if (tabId === 'activity') return renderActivity(detail);
    if (tabId === 'overview') {
        const dossier = el('div');
        dossier.innerHTML = detail.overviewHtml;
        resolveLedgerRefs(dossier);
        return viewerScope(dossier.firstElementChild ?? dossier);
    }
    if (tabId.startsWith('missing:')) {
        const step = tabId.slice(8);
        return el('div', { class: 'doc-missing' }, `No ${step}.md yet. `, step === 'plan' ? 'Run plan to write it.' : 'Run tasks to write it.');
    }
    const doc = detail.documents.find(d => `doc:${d.type}` === tabId);
    const body = el('div', { id: 'markdown-content', dataset: { doc: doc?.type ?? '' } });
    body.innerHTML = doc?.html ?? '';
    // The board saves no tick, so the keyboard must not make one either.
    body.querySelectorAll('input[type="checkbox"]').forEach(box => { box.disabled = true; });
    resolveLedgerRefs(body, doc?.type);
    showMarkForm(body);
    restoreDocControls(body, `${state.selected}/${doc?.type}`);
    return viewerScope(body);
}

async function markStep(row, result, note) {
    const draft = note === undefined ? null : state.saying;
    const key = draft && draftKey(draft);
    try {
        await api('/api/verify', { spec: state.detail.spec.id, step: Number(row.dataset.step), line: Number(row.dataset.line), result, note });
        if (draft && draft.words === note) forgetDraft(key, draft);
    } catch (error) {
        toast(`Could not mark the step: ${error.message}`);
    }
    loadDetail();
}

/** Pass is written at once; Fail and Skip ask for a few words under the step first. A second press takes the mark back. */
function onMark(button) {
    const row = button.closest('.sk-vc-row');
    const result = button.dataset.vcResult;
    if (row.dataset.state === result) return markStep(row, 'none');
    if (result === 'pass') return markStep(row, 'pass');
    say({ step: row.dataset.step, result });
}

function showMarkForm(body) {
    const form = state.saying;
    const row = form?.step && body.querySelector(`.sk-vc-row[data-step="${CSS.escape(form.step)}"]`);
    if (!row) return;
    const fail = form.result === 'fail';
    row.removeAttribute('data-folded');
    row.querySelectorAll('[data-vc-result]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.vcResult === form.result)));
    row.append(sayForm({
        label: fail ? 'What did not work?' : 'Why skip it?',
        submit: fail ? 'Mark failed' : 'Skip step',
        required: true,
        onsubmit: () => markStep(row, form.result, form.words),
    }));
}

async function fixFailedSteps(button) {
    button.disabled = true;
    try {
        await reportSend(await api('/api/verify/fix', { spec: state.detail.spec.id }), 'the failed steps');
    } catch (error) {
        toast(`Could not send: ${error.message}`);
    } finally {
        button.disabled = false;
    }
}

async function openFile({ filename, line }) {
    try {
        const { opened } = await api('/api/open', { spec: state.selected, filename, line: Number(line) || null });
        toast(`Opened ${opened}`);
    } catch (error) {
        toast(error.message);
    }
}

/** An id goes to the row that defines it, in this document or in another of the spec's. */
function openRef(chip) {
    const { ref, to } = chip.dataset;
    if (to) {
        state.tab = `doc:${to}`;
        renderDetail();
    }
    const row = document.getElementById(slugForId(ref));
    if (!row) return;
    reveal(row);
    row.scrollIntoView({ block: 'center' });
}

function historyLine(entry) {
    const step = STEP_LABELS[entry.step] ?? entry.step;
    if (entry.task) return [el('strong', {}, entry.task), entry.kind === 'complete' ? ' done' : ' started'];
    if (entry.substep) return [el('strong', {}, step), ` · ${entry.substep}`];
    return [el('strong', {}, step), entry.kind === 'complete' ? ' finished' : ' started'];
}

function renderActivity(detail) {
    if (!detail.history.length) {
        return el('div', { class: 'doc-missing' }, detail.spec.hasContext ? 'No history recorded yet.' : 'No run record. This spec was written without SpecKit Companion capture.');
    }
    const entries = [...detail.history].reverse().slice(0, 80);
    const { time, note } = detail.rail;
    return el('div', {}, time ? el('p', { class: 'run-time' }, el('strong', {}, time), note ? ` · ${note}` : null) : null, el('ol', { class: 'timeline', 'aria-label': 'Run history, newest first' }, entries.map(entry => el('li', { dataset: { kind: entry.kind ?? '' } },
        el('span', { class: 'tl-dot', 'aria-hidden': 'true' }),
        el('span', { class: 'tl-text' }, historyLine(entry), entry.by ? el('span', { class: 'tl-by' }, ` · by ${entry.by}`) : null),
        el('time', { class: 'tl-time', datetime: entry.at, title: new Date(entry.at).toLocaleString() }, relativeTime(entry.at))))));
}

const tabBar = tabs => el('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Documents' }, tabs.map(tab => el('button', {
    class: 'tab',
    type: 'button',
    role: 'tab',
    'data-keep': `tab ${tab.id}`,
    'aria-selected': tab.id === state.tab ? 'true' : 'false',
    onclick: () => {
        state.tab = tab.id;
        renderDetail();
    },
}, tab.label, tab.count ? el('span', { class: 'count' }, tab.count) : null)));

const REPORT_STEPS = {
    'bug.assess': ['Assess', 'Looks at the bug again, and writes assessment.md.'],
    'bug.fix': ['Fix', 'Changes the code, and writes fix.md.'],
    'bug.test': ['Test', 'Checks that the fix holds, and writes test.md.'],
    'idea.intake': ['Intake', 'Writes down what the idea is, in intake.md.'],
    'idea.research': ['Research', 'Looks for evidence, and writes research.md.'],
    'idea.define': ['Define the problem', 'Says which problem to solve, in problem.md.'],
    'idea.shape': ['Shape a concept', 'Compares ways to solve it, and writes concept.md.'],
    'idea.decide': ['Decide', 'Scores the concept, and writes decision.md.'],
    'idea.createSpec': ['Create a spec', 'Opens New spec with the decision filled in.'],
};

async function runReport(id, button) {
    if (id === 'idea.createSpec') {
        els.newSpecText.value = [els.newSpecText.value.trim(), state.detail.specDescription].filter(Boolean).join('\n\n');
        openNewSpec(true);
        return;
    }
    button.disabled = true;
    try {
        await reportSend(await api('/api/report/run', { id: state.selected, action: id }));
    } catch (error) {
        toast(`Could not send: ${error.message}`);
        loadDetail();
    } finally {
        button.disabled = false;
    }
}

function renderReportNext({ report, actions, off }) {
    const main = actions.find(action => action.primary);
    const [title, why] = main ? REPORT_STEPS[main.id] : [];
    const button = (action, look) => el('button', { class: `btn ${look}`, type: 'button', onclick: e => runReport(action.id, e.currentTarget) }, action.label);
    return el('section', { class: 'next', 'aria-label': 'Next step' },
        el('div', { class: 'next-main' },
            el('div', { class: 'next-copy' },
                el('p', { class: 'next-title' }, main ? `Next: ${title}` : report.done ? `This ${report.kind} is finished` : report.statusLabel),
                el('p', { class: 'next-why' }, off ? `Its commands are turned off here. Run specify extension enable ${off} to use them.` : why ?? (report.done ? 'Nothing is left to do.' : 'Read the assessment first.'))),
            main ? el('div', { class: 'next-act' }, button(main, 'btn-primary'), main.id === 'idea.createSpec' ? null : el('p', { class: 'next-sends' }, 'Sends to Copilot')) : null),
        actions.length > (main ? 1 : 0) ? el('div', { class: 'next-more' }, actions.filter(action => action !== main).map(action => button(action, 'btn-chip'))) : null);
}

/** A bug on its story, an idea on its decision, then each report written so far. */
function renderReport(detail) {
    const { report, documents, stale } = detail;
    const tabs = documents.map(doc => ({ id: `doc:${doc.type}`, label: doc.label, count: stale.includes(doc.type) ? 'old' : null }));
    if (!tabs.some(tab => tab.id === state.tab)) state.tab = `doc:${detail.opensOn}`;
    // The page's own heading stands above, so the document's first one stays hidden, as on a recorded spec.
    document.body.dataset.hasSpecContext = 'true';
    const { scrollTop } = els.detail;
    const focused = els.detail.contains(document.activeElement) && document.activeElement.dataset.keep;
    state.shown = null;
    els.detail.replaceChildren(el('div', { class: 'detail-inner' },
        el('div', {},
            el('button', { class: 'btn btn-quiet back', type: 'button', onclick: () => showView('board') }, `← All ${KINDS[report.kind][1]}`),
            el('p', { class: 'eyebrow' }, report.id),
            el('h2', {}, report.title),
            el('div', { class: 'head-pills' }, reportPill(report), report.note ? el('span', { class: 'pill tier-muted' }, report.note) : null)),
        renderReportNext(detail),
        tabBar(tabs),
        el('div', { class: 'panel', role: 'tabpanel' }, renderPanel(detail, state.tab))));
    els.detail.scrollTop = scrollTop;
    if (focused) els.detail.querySelector(`[data-keep="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
}

function renderDetail() {
    const detail = state.detail;
    if (!detail) {
        els.detail.replaceChildren(el('div', { class: 'detail-empty' },
            el('p', {}, 'Pick a spec to see its pipeline, documents and history.')));
        return;
    }
    const { spec } = detail;
    if (detail.report) return renderReport(detail);
    document.body.dataset.hasSpecContext = spec.hasContext ? 'true' : 'false';
    const tabs = tabsFor(detail);
    if (!tabs.some(t => t.id === state.tab)) {
        const preferred = spec.steps.implement === 'in-progress' ? 'doc:tasks' : detail.overviewHtml ? 'overview' : 'doc:spec';
        state.tab = tabs.some(t => t.id === preferred) ? preferred : tabs[0].id;
    }
    const scrollTop = els.detail.scrollTop;
    const typing = document.activeElement?.dataset.keep;
    const caret = typing && document.activeElement.selectionStart;
    const shown = `${spec.id} ${state.tab}`;
    const picked = shown === state.shown ? pickedStates() : [];
    state.shown = shown;
    const head = el('div', {},
        el('button', { class: 'btn btn-quiet back', type: 'button', onclick: () => showView('board') }, '← All specs'),
        el('p', { class: 'eyebrow' }, spec.id, spec.branch ? `  ·  ${spec.branch}` : ''),
        el('h2', {}, spec.title),
        el('div', { class: 'head-pills' },
            statusPill(spec),
            spec.workflow ? el('span', { class: 'pill tier-muted', title: 'Workflow' }, WORKFLOW_NAMES[spec.workflow] ?? spec.workflow) : null,
            detail.pullRequest ? el('a', { class: 'pill tier-info', href: detail.pullRequest.url, target: '_blank', rel: 'noopener', title: detail.pullRequest.url }, `Pull request${detail.pullRequest.number ? ` #${detail.pullRequest.number}` : ''}`) : null,
            spec.pendingReviews ? el('span', { class: 'pill tier-review', title: 'Review comments not applied yet' }, count(spec.pendingReviews, 'review comment')) : null,
            spec.lastActivity ? el('span', { class: 'pill tier-muted', title: spec.lastActivity }, `active ${relativeTime(spec.lastActivity)}`) : null));

    els.detail.replaceChildren(el('div', { class: 'detail-inner' },
        head,
        renderRail(spec, detail.rail),
        renderNext(spec),
        (detail.staleNotes ?? []).length ? el('div', { class: 'stale-notes', role: 'status' }, detail.staleNotes.map(note => el('p', { class: 'stale-note' }, note))) : null,
        tabBar(tabs),
        el('div', { class: 'panel', role: 'tabpanel' }, renderPanel(detail, state.tab))));
    restoreStates(picked);
    els.detail.scrollTop = scrollTop;
    // A redraw while someone types gives them the field back.
    const field = typing && els.detail.querySelector(`[data-keep="${CSS.escape(typing)}"]`);
    if (field) {
        field.focus({ preventScroll: true });
        if (caret != null) field.setSelectionRange(caret, caret);
    }
}

async function loadDetail() {
    if (!state.selected) {
        state.detail = null;
        renderDetail();
        return;
    }
    const request = ++state.detailRequest;
    try {
        const detail = await api(`/api/${kindOf(state.selected) === 'spec' ? 'spec' : 'report'}?id=${encodeURIComponent(state.selected)}`);
        if (request !== state.detailRequest) return;
        // The same detail under the same project facts, as after a scan that changed nothing shown: keep the nodes that are there.
        const { specify, commandSet, commands } = state.snapshot ?? {};
        const key = JSON.stringify([detail, specify, commandSet, commands]);
        if (state.detail && key === state.detailKey) return;
        state.detailKey = key;
        state.detail = detail;
        navState.value = { coreDocs: detail.documents.map(d => ({ type: d.type, exists: true, defines: anchorsIn(d.html ?? '') })) };
    } catch {
        if (request !== state.detailRequest) return;
        state.detail = null;
        state.selected = null;
    }
    renderDetail();
}

function showView(view) {
    els.layout.dataset.view = view;
    if (view === 'detail') els.detail.focus({ preventScroll: true });
}

function select(id, { pushView = false, fromServer = false } = {}) {
    if (state.selected !== id) {
        state.selected = id;
        state.tab = null;
        state.saying = null;
        els.detail.scrollTop = 0;
    }
    const kind = kindOf(id);
    state.kind = kind;
    renderBoard();
    loadDetail();
    if (pushView) showView('detail');
    if (!fromServer && kind === 'spec') api('/api/focus', { spec: id }).catch(() => {});
}

const WORKFLOW_NOTES = {
    companion: 'Companion: the lean pipeline that records the run.',
    speckit: 'Spec Kit: the standard commands.',
    auto: 'Auto: runs every step without pausing.',
};

function renderSpecifyChoices() {
    const { specify } = state.snapshot;
    if (!specify) return;
    const current = specify.choices.find(c => c.id === state.workflow);
    if (!current || !current.available) state.workflow = specify.default;
    els.newSpecWorkflow.replaceChildren(...specify.choices.map(choice => el('button', {
        type: 'button',
        role: 'radio',
        'aria-checked': choice.id === state.workflow ? 'true' : 'false',
        disabled: !choice.available,
        'aria-disabled': choice.available ? null : 'true',
        title: choice.reason ?? WORKFLOW_NOTES[choice.id],
        onclick: () => {
            state.workflow = choice.id;
            renderSpecifyChoices();
        },
    }, choice.label)));
    const hint = installHint('form');
    const blocked = specify.choices.find(c => !c.available);
    els.newSpecHint.textContent = `${blocked && !hint ? blocked.reason : WORKFLOW_NOTES[state.workflow]} Sends to Copilot.`;
    els.newSpecInstall.replaceChildren(...(hint ? [hint] : []));
    els.newSpecInstall.hidden = !hint;
}

function applySnapshot(snapshot) {
    if (state.snapshot && state.snapshot.root !== snapshot.root) {
        state.selected = null;
        state.saying = null;
        state.detail = null;
        state.shown = null;
        state.detailRequest++;
        state.kind = 'spec';
        state.repositoryOpen = null;
        state.query = '';
        els.search.value = '';
    }
    const key = JSON.stringify({ ...snapshot, generatedAt: null });
    const same = key === state.snapshotKey;
    state.snapshotKey = key;
    state.snapshot = snapshot;
    if (same) return loadDetail();
    renderSpecifyChoices();
    if (state.selected && ![...snapshot.specs, ...snapshot.reports].some(s => s.id === state.selected)) state.selected = null;
    if (!state.selected && window.matchMedia('(min-width: 761px)').matches) {
        const items = itemsOf(state.kind);
        state.selected = (state.kind === 'spec' && snapshot.selected) || (items.find(s => !s.done) ?? items[0])?.id || null;
    }
    renderBoard();
    loadDetail();
}

function connect() {
    const source = new EventSource(`/api/events?token=${encodeURIComponent(token)}`);
    source.addEventListener('open', () => {
        els.live.dataset.state = 'live';
        els.liveLabel.textContent = 'Live';
    });
    source.addEventListener('error', () => {
        els.live.dataset.state = 'offline';
        els.liveLabel.textContent = 'Reconnecting';
    });
    source.addEventListener('snapshot', (event) => applySnapshot(JSON.parse(event.data)));
    source.addEventListener('focus', (event) => {
        const { selected } = JSON.parse(event.data);
        if (selected && selected !== state.selected) {
            state.kind = 'spec';
            if (state.filter !== 'all' && !visibleItems().some(s => s.id === selected)) setFilter('all');
            select(selected, { pushView: true, fromServer: true });
            els.list.querySelector(`[data-id="${CSS.escape(selected)}"]`)?.scrollIntoView({ block: 'nearest' });
        }
    });
}

function setFilter(filter) {
    state.filter = filter;
    for (const button of document.querySelectorAll('[data-filter]')) {
        button.setAttribute('aria-checked', button.dataset.filter === filter ? 'true' : 'false');
    }
    renderBoard();
}

for (const button of document.querySelectorAll('[data-filter]')) {
    button.addEventListener('click', () => setFilter(button.dataset.filter));
}

els.search.addEventListener('input', () => {
    state.query = els.search.value;
    renderBoard();
});

els.detail.addEventListener('click', (event) => {
    const folder = event.target.closest?.('[data-folder]')?.dataset.folder;
    if (folder) return select(folder, { pushView: true });
    const made = event.target.closest?.('.rp-specs__link[data-path]')?.dataset.path;
    if (made) return select(made, { pushView: true });
    const file = event.target.closest?.('.file-ref[data-filename]');
    if (file) return openFile(file.dataset);
    const mark = event.target.closest?.('[data-vc-result]');
    if (mark) return onMark(mark);
    const all = event.target.closest?.('[data-vc-showall]');
    if (all) for (const list of all.closest('#markdown-content').querySelectorAll('.sk-vc')) list.dataset.all = 'true';
    const fix = event.target.closest?.('[data-vc-fix]');
    if (fix) fixFailedSteps(fix);
});
els.refresh.addEventListener('click', async () => {
    els.refresh.classList.remove('spinning');
    void els.refresh.offsetWidth;
    els.refresh.classList.add('spinning');
    try {
        toast(`Re-read ${count((await api('/api/refresh', {})).count, 'spec')}`);
    } catch (error) {
        toast(`Refresh failed: ${error.message}`);
    }
});

els.repositoryForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
        const result = await api('/api/root', { root: els.repositoryRoot.value.trim() });
        els.repositoryRoot.blur();
        toast(`Scanning ${result.root}: ${count(result.count, 'spec')}`);
    } catch (error) {
        toast(`Could not select repository: ${error.message}`);
    }
});

els.repositoryBrowse.addEventListener('click', async () => {
    els.repositoryBrowse.disabled = true;
    try {
        const result = await api('/api/root/browse', {});
        if (!result.cancelled) {
            els.repositoryRoot.value = result.root;
            toast(`Scanning ${result.root}: ${count(result.count, 'spec')}`);
        }
    } catch (error) {
        toast(`Could not browse repositories: ${error.message}`);
    } finally {
        els.repositoryBrowse.disabled = false;
    }
});

els.repositoryFollow.addEventListener('click', async () => {
    try {
        const result = await api('/api/root/follow', {});
        toast(`Disconnected; showing this session: ${result.root}`);
    } catch (error) {
        toast(`Could not disconnect: ${error.message}`);
    }
});

els.coordinatedSession.addEventListener('change', async () => {
    if (!els.coordinatedSession.value) {
        renderCoordinatedSessions();
        return;
    }
    try {
        const result = await api('/api/root/coordinated', { sessionId: els.coordinatedSession.value });
        toast(`Showing ${result.root}`);
    } catch (error) {
        renderCoordinatedSessions();
        toast(`Could not select the session: ${error.message}`);
    }
});

els.repositoryToggle.addEventListener('click', () => {
    state.repositoryOpen = els.repositorySettings.hidden;
    renderRepositorySettings();
    if (state.repositoryOpen) els.repositoryRoot.focus();
});

/** What was typed stays in the closed form for the next time it opens. */
function openNewSpec(open) {
    els.newSpec.hidden = !open;
    els.newSpecToggle.setAttribute('aria-expanded', String(open));
    (open ? els.newSpecText : els.newSpecToggle).focus();
}

els.newSpecToggle.addEventListener('click', () => openNewSpec(els.newSpec.hidden));
els.newSpecCancel.addEventListener('click', () => openNewSpec(false));
els.newSpec.addEventListener('keydown', (event) => { if (event.key === 'Escape') openNewSpec(false); });

els.newSpec.addEventListener('submit', async (event) => {
    event.preventDefault();
    const draft = els.newSpecText.value;
    const description = draft.trim();
    if (!description || els.newSpecSubmit.disabled) return;
    els.newSpecSubmit.disabled = true;
    try {
        const result = await api('/api/specify', { description, workflow: state.workflow });
        if (result.sent && els.newSpecText.value === draft) {
            els.newSpecText.value = '';
            openNewSpec(false);
        }
        await reportSend(result);
    } catch (error) {
        toast(`Could not send: ${error.message}`);
    } finally {
        els.newSpecSubmit.disabled = false;
    }
});

setupStatesSelect();
setupDocControls();
document.addEventListener('click', (e) => {
    const chip = e.target.closest?.('a.lg-chip[data-ref]');
    if (!chip) return;
    e.preventDefault();
    openRef(chip);
});
connect();
