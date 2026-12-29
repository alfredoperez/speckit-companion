/**
 * SpecKit Companion - Spec Editor Webview
 * Main entry point for the spec editor webview
 */

import type {
    VSCodeApi,
    SpecEditorToExtensionMessage,
    ExtensionToSpecEditorMessage,
    SpecEditorWebviewState,
    AttachedImageUI,
    ProjectChoice,
    WorkflowChosenAs,
    WorkflowDefinition
} from './types';
import { promptFromDataset } from '../../../src/protocol/installBannerBody';
import { escapeIsForFind } from '../shared/findBox';
import { canSubmit, isOverLimit, shouldShowCharCount, isMacPlatform, MAX_CHARS, projectWorkflowLine } from './submitGate';

// Get VS Code API
declare const vscode: VSCodeApi;

const SUBMIT_MODIFIER = isMacPlatform(navigator.platform, navigator.userAgent) ? 'Cmd' : 'Ctrl';

function keyboardHintsHtml(): string {
    return `<kbd>${SUBMIT_MODIFIER}</kbd>+<kbd>Enter</kbd> to submit • <kbd>Esc</kbd> to cancel`;
}

// State
let attachedImages: AttachedImageUI[] = [];
let isSubmitting = false;
let workflowList: WorkflowDefinition[] = [];
// The pre-selected default workflow — the baseline `chosenAs` compares against.
let preselectedWorkflow = 'speckit';
// Set by the "Try Companion for this spec" affordance; cleared by any ordinary
// selection change so a later manual pick reports honestly.
let trialActive = false;
// A workflow the person picked, kept when another project offers it too.
let pickedWorkflow: string | undefined;

// ============================================
// DOM Elements
// ============================================

function getElements() {
    return {
        textarea: document.getElementById('specContent') as HTMLTextAreaElement,
        charCount: document.getElementById('charCount') as HTMLElement,
        errorContainer: document.getElementById('error-container') as HTMLElement,
        thumbnails: document.getElementById('thumbnails') as HTMLElement,
        sizeInfo: document.getElementById('sizeInfo') as HTMLElement,
        loadingOverlay: document.getElementById('loadingOverlay') as HTMLElement,
        app: document.getElementById('app') as HTMLElement,
        submitBtn: document.getElementById('submitBtn') as HTMLButtonElement,
        autoBtn: document.getElementById('autoBtn') as HTMLButtonElement,
        cancelBtn: document.getElementById('cancelBtn') as HTMLButtonElement,
        attachImageBtn: document.getElementById('attachImageBtn') as HTMLButtonElement,
        workflowSelector: document.getElementById('workflowSelector') as HTMLElement,
        workflowChoices: document.getElementById('workflowChoices') as HTMLSelectElement,
        workflowPitch: document.getElementById('workflowPitch') as HTMLElement,
        projectSelector: document.getElementById('projectSelector') as HTMLElement,
        projectChoices: document.getElementById('projectChoices') as HTMLSelectElement,
        installBannerSlot: document.getElementById('installBannerSlot') as HTMLElement,
        commandButtonsContainer: document.getElementById('commandButtons') as HTMLElement,
        keyboardHints: document.getElementById('keyboardHints') as HTMLElement,
        assistantName: document.getElementById('assistantName') as HTMLElement,
        srStatus: document.getElementById('sr-status') as HTMLElement
    };
}

function announce(message: string): void {
    const { srStatus } = getElements();
    if (srStatus) {
        srStatus.textContent = message;
    }
}

// Get selected workflow (the checked choice card's radio)
function getSelectedWorkflow(): string {
    const picker = document.getElementById('workflowChoices') as HTMLSelectElement | null;
    return picker?.value || workflowList[0]?.name || 'speckit';
}

// How the current selection was made — computed at submit time.
function getChosenAs(): WorkflowChosenAs {
    const selected = getSelectedWorkflow();
    if (trialActive && selected === 'companion') return 'trial';
    return selected === preselectedWorkflow ? 'default' : 'picked';
}

const shownProject = () => getElements().projectChoices.value || undefined;

/** What every way of submitting sends, with the project the form shows. */
function submission() {
    const { textarea } = getElements();
    return {
        content: textarea.value,
        images: attachedImages.map(img => img.id),
        workflow: getSelectedWorkflow(),
        chosenAs: getChosenAs(),
        project: shownProject(),
    };
}

// ============================================
// Character Count
// ============================================

function updateCharCount(): void {
    const { textarea, charCount } = getElements();
    const count = textarea.value.length;
    const over = isOverLimit(textarea.value, MAX_CHARS);

    charCount.classList.toggle('sr-only', !shouldShowCharCount(count, MAX_CHARS));
    charCount.classList.remove('warning', 'error');

    if (over) {
        charCount.classList.add('error');
        charCount.textContent = `Over limit — ${count.toLocaleString()} / ${MAX_CHARS.toLocaleString()} (remove ${(count - MAX_CHARS).toLocaleString()} characters)`;
    } else {
        charCount.classList.add('warning');
        charCount.textContent = `${count.toLocaleString()} / ${MAX_CHARS.toLocaleString()}`;
    }
}

function updateSubmitState(): void {
    const { textarea, submitBtn, autoBtn } = getElements();
    const disabled = isSubmitting || !canSubmit(textarea.value, MAX_CHARS);
    if (submitBtn) {
        submitBtn.disabled = disabled;
    }
    if (autoBtn) {
        autoBtn.disabled = disabled;
    }
}

// ============================================
// Error Display
// ============================================

function showError(message: string): void {
    const { errorContainer } = getElements();
    errorContainer.innerHTML = `
        <div class="error-message">
            <button class="close-btn" type="button" aria-label="Dismiss error">×</button>
            ${escapeHtml(message)}
        </div>
    `;
    const closeBtn = errorContainer.querySelector('.close-btn') as HTMLButtonElement | null;
    if (closeBtn) {
        closeBtn.addEventListener('click', () => clearError());
        closeBtn.focus();
    }
}

function clearError(): void {
    const { errorContainer } = getElements();
    errorContainer.innerHTML = '';
}

function escapeHtml(text: string): string {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// ============================================
// Loading State
// ============================================

function setLoading(loading: boolean): void {
    const { loadingOverlay, commandButtonsContainer, app } = getElements();
    isSubmitting = loading;

    loadingOverlay.style.display = loading ? 'flex' : 'none';
    loadingOverlay.setAttribute('aria-hidden', loading ? 'false' : 'true');
    if (app) {
        app.setAttribute('aria-busy', loading ? 'true' : 'false');
    }
    if (loading) {
        announce('Creating your spec…');
    }
    updateSubmitState();
    if (commandButtonsContainer) {
        commandButtonsContainer.querySelectorAll('button').forEach(btn => {
            (btn as HTMLButtonElement).disabled = loading;
        });
    }
}

// ============================================
// Image Attachments
// ============================================

function updateThumbnails(): void {
    const { thumbnails } = getElements();

    if (attachedImages.length === 0) {
        thumbnails.innerHTML = '';
        return;
    }

    // Built via DOM APIs (not innerHTML) so a filename containing quotes/markup
    // can't break out of an attribute or inject into the webview — `escapeHtml`
    // (textContent→innerHTML) does not escape attribute quotes.
    thumbnails.replaceChildren();
    for (const img of attachedImages) {
        const wrap = document.createElement('div');
        wrap.className = 'image-thumbnail';
        wrap.dataset.id = img.id;

        const thumb = document.createElement('img');
        thumb.src = img.thumbnailUri;
        thumb.alt = img.originalName;
        wrap.appendChild(thumb);

        const name = document.createElement('span');
        name.className = 'image-name';
        name.textContent = img.originalName;
        wrap.appendChild(name);

        const remove = document.createElement('button');
        remove.className = 'remove-btn';
        remove.type = 'button';
        remove.dataset.id = img.id;
        remove.setAttribute('aria-label', `Remove image ${img.originalName}`);
        remove.textContent = '×';
        remove.addEventListener('click', (e) => {
            e.stopPropagation();
            if (remove.dataset.id) {
                removeImage(remove.dataset.id);
            }
        });
        wrap.appendChild(remove);

        thumbnails.appendChild(wrap);
    }
}

function removeImage(id: string): void {
    vscode.postMessage({ type: 'removeImage', imageId: id });
}

function handleImageFile(file: File): void {
    // Validate file type
    const validTypes = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
    if (!validTypes.includes(file.type)) {
        showError(`Unsupported image format: ${file.type}. Use PNG, JPG, GIF, or WebP.`);
        return;
    }

    // Validate size (2MB limit)
    const maxSize = 2 * 1024 * 1024;
    if (file.size > maxSize) {
        showError(`Image too large: ${(file.size / (1024 * 1024)).toFixed(1)}MB. Maximum is 2MB.`);
        return;
    }

    // Read and send to extension
    const reader = new FileReader();
    reader.onload = (e) => {
        const dataUri = e.target?.result as string;
        if (dataUri) {
            vscode.postMessage({
                type: 'attachImage',
                name: file.name,
                size: file.size,
                dataUri
            });
        }
    };
    reader.onerror = () => {
        showError('Failed to read image file');
    };
    reader.readAsDataURL(file);
}

// ============================================
// Draft Persistence
// ============================================

let saveTimeout: number | undefined;

function saveDraft(): void {
    if (saveTimeout) {
        clearTimeout(saveTimeout);
    }

    saveTimeout = window.setTimeout(() => {
        const { textarea } = getElements();
        const state: SpecEditorWebviewState = {
            content: textarea.value,
            cursorPosition: textarea.selectionStart,
            attachedImageIds: attachedImages.map(img => img.id),
            workflow: pickedWorkflow,
            lastSaved: Date.now()
        };
        vscode.setState(state);
    }, 300); // Debounce 300ms
}

function restoreDraft(): void {
    const state = vscode.getState<SpecEditorWebviewState>();
    pickedWorkflow = state?.workflow;
    if (state?.content) {
        const { textarea } = getElements();
        textarea.value = state.content;

        // Restore cursor position
        if (state.cursorPosition !== undefined) {
            textarea.selectionStart = state.cursorPosition;
            textarea.selectionEnd = state.cursorPosition;
        }

        updateCharCount();
    }
}

function applyPrefill(content: string, replace = false): void {
    const { textarea } = getElements();
    if (textarea.value === content) return;
    if (!replace && textarea.value.trim()) {
        vscode.postMessage({ type: 'confirmPrefill' });
        return;
    }
    textarea.value = content;
    updateCharCount();
    updateSubmitState();
    saveDraft();
}

function cancel(): void {
    // The spec is already on its way, so there is nothing left to discard.
    if (isSubmitting) return;
    vscode.postMessage({ type: 'cancel', typed: getElements().textarea.value.trim().length > 0 });
}

// ============================================
// Event Handlers
// ============================================

function setupEventListeners(): void {
    const elements = getElements();

    // Text input
    elements.textarea.addEventListener('input', () => {
        updateCharCount();
        updateSubmitState();
        saveDraft();
    });

    // Submit button
    elements.submitBtn.addEventListener('click', () => {
        if ((document.getElementById('submitBtn') as HTMLButtonElement | null)?.dataset.installs === 'true') {
            vscode.postMessage({ type: 'installSpecKitExtension', project: shownProject() });
            return;
        }
        if (isSubmitting || !canSubmit(elements.textarea.value, MAX_CHARS)) return;
        clearError();
        vscode.postMessage({
            type: 'submit',
            ...submission()
        });
    });

    // Auto button — build the whole spec hands-off via the auto orchestrator.
    elements.autoBtn?.addEventListener('click', () => {
        if (isSubmitting || !canSubmit(elements.textarea.value, MAX_CHARS)) return;
        clearError();
        vscode.postMessage({
            type: 'submitAuto',
            ...submission()
        });
    });

    // Cancel button
    elements.cancelBtn.addEventListener('click', () => {
        cancel();
    });

    // Install banner actions (server-rendered, present only when the spec-kit
    // extension is missing). data-action → the matching webview→extension message.
    elements.installBannerSlot.addEventListener('click', (e) => {
        const installBanner = document.getElementById('install-banner');
        if (!installBanner || !(e.target instanceof Element)) { return; }
        const el = e.target.closest('[data-action]');
        const action = el?.getAttribute('data-action');
        const prompt = promptFromDataset(installBanner);
        if (action === 'installSpecKitExtension') {
            vscode.postMessage({ type: 'installSpecKitExtension', prompt, project: shownProject() });
        } else if (action === 'openReadme') {
            vscode.postMessage({ type: 'openReadme' });
        } else if (action === 'dismissInstallBanner') {
            installBanner.remove();
            vscode.postMessage({ type: 'dismissInstallBanner', prompt });
        }
    });

    elements.projectChoices.addEventListener('change', () => {
        vscode.postMessage({ type: 'chooseProject', root: elements.projectChoices.value });
        announce(`Project ${elements.projectChoices.selectedOptions[0]?.textContent}. Workflow shows its choices.`);
    });
    elements.workflowChoices.addEventListener('change', () => {
        trialActive = false;
        pickedWorkflow = elements.workflowChoices.value;
        saveDraft();
        renderWorkflowPitch(workflowList);
        updateCommandButtons(getSelectedWorkflow());
    });

    // Attach image button
    elements.attachImageBtn.addEventListener('click', () => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/png,image/jpeg,image/gif,image/webp';
        input.multiple = true;
        input.onchange = (e) => {
            const files = (e.target as HTMLInputElement).files;
            if (files) {
                Array.from(files).forEach(handleImageFile);
            }
        };
        input.click();
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
        if (escapeIsForFind(e)) return;

        // Ctrl/Cmd + Enter to submit
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault();
            if (!isSubmitting && canSubmit(elements.textarea.value, MAX_CHARS)) {
                clearError();
                vscode.postMessage({
                    type: 'submit',
                    ...submission()
                });
            }
        }

        // Escape to cancel
        if (e.key === 'Escape') {
            e.preventDefault();
            cancel();
        }
    });

    // Clipboard paste for images
    document.addEventListener('paste', (e) => {
        const items = e.clipboardData?.items;
        if (!items) return;

        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            if (item.type.startsWith('image/')) {
                e.preventDefault();
                const file = item.getAsFile();
                if (file) {
                    handleImageFile(file);
                }
                break;
            }
        }
    });
}

// ============================================
// Workflow Selector
// ============================================


function showProjects(projects: ProjectChoice[], project?: string): void {
    const { projectSelector, projectChoices } = getElements();
    projectChoices.replaceChildren(...projects.map(({ root, name }) => new Option(name, root, false, root === project)));
    projectSelector.style.display = projects.length > 1 ? 'flex' : 'none';
}

function initWorkflows(workflows: WorkflowDefinition[], defaultWorkflow?: string): void {
    const { workflowSelector, workflowChoices } = getElements();

    // Store for later lookup
    workflowList = workflows;
    trialActive = false;

    // A single-workflow list keeps hiding the chooser entirely
    if (workflows.length <= 1) {
        workflowSelector.style.display = 'none';
        updateCommandButtons(workflows[0]?.name || 'speckit');
        return;
    }

    preselectedWorkflow =
        (defaultWorkflow && workflows.some(wf => wf.name === defaultWorkflow))
            ? defaultWorkflow
            : workflows[0].name;
    const selected = workflows.some(wf => wf.name === pickedWorkflow && wf.installed) ? pickedWorkflow : preselectedWorkflow;

    // A dropdown, not a stack of cards. Two workflows took ~230px of height to
    // express one either/or and pushed the Feature Brief below the fold. Built
    // via DOM APIs (not innerHTML) so user-authored names and descriptions can't
    // break out of an attribute.
    workflowChoices.replaceChildren();
    for (const wf of workflows) {
        const option = document.createElement('option');
        option.value = wf.name;
        // A dropdown row cannot hold a badge, so the not-installed state is said
        // in the option's own text; the banner below repeats it as a badge.
        option.textContent = wf.installed === false
            ? `${wf.displayName} — install to enable`
            : wf.displayName;
        option.selected = wf.name === selected;
        workflowChoices.appendChild(option);
    }
    renderWorkflowPitch(workflows);

    workflowSelector.style.display = 'flex';

    // Update command buttons for initial selection
    updateCommandButtons(getSelectedWorkflow());
}

/**
 * The banner under the picker.
 *
 * Two things can live here. When Companion is NOT installed, its pitch — the
 * description, the install badge and the one-spec trial — shows whatever is
 * selected: it is an install nudge, and the moment someone is writing a spec is
 * the moment it is worth reading. Once Companion is installed, picking it says which
 * workflow the project is on and opens the builder to change it. A project-defined
 * workflow shows its own description, because two custom rows with nothing
 * under them are two indistinguishable rows.
 */
function renderWorkflowPitch(workflows: WorkflowDefinition[]): void {
    const { workflowPitch, workflowChoices } = getElements();
    workflowPitch.replaceChildren();

    const companion = workflows.find(w => w.name === 'companion');
    const selected = workflows.find(w => w.name === getSelectedWorkflow());
    const isCustom = (w: WorkflowDefinition) => w.name !== 'speckit' && w.name !== 'companion';

    const body = document.createElement('div');
    body.className = 'workflow-pitch__body';

    if (companion && companion.installed === false) {
        const rocket = document.createElement('span');
        rocket.className = 'codicon codicon-rocket workflow-pitch__glyph';
        rocket.setAttribute('aria-hidden', 'true');
        workflowPitch.appendChild(rocket);

        if (companion.description) {
            const description = document.createElement('span');
            description.className = 'workflow-pitch__text';
            description.textContent = companion.description;
            body.appendChild(description);
        }
        const badge = document.createElement('span');
        badge.className = 'workflow-card-badge';
        badge.textContent = 'Install to enable';
        body.appendChild(badge);

        // Low-commitment trial: selects Companion for this one submission only —
        // nothing here ever writes the configured default.
        if (preselectedWorkflow !== 'companion') {
            const trial = document.createElement('button');
            trial.type = 'button';
            trial.className = 'workflow-card-trial';
            trial.textContent = 'Try Companion for this spec';
            trial.addEventListener('click', event => {
                event.preventDefault();
                workflowChoices.value = 'companion';
                trialActive = true;
                updateCommandButtons('companion');
            });
            body.appendChild(trial);
        }
    } else if (selected?.projectWorkflow !== undefined) {
        const text = document.createElement('span');
        text.className = 'workflow-pitch__text';
        text.textContent = projectWorkflowLine(selected.projectWorkflow);
        const change = document.createElement('button');
        change.type = 'button';
        change.className = 'workflow-card-trial';
        change.textContent = 'Change workflow';
        change.addEventListener('click', () => vscode.postMessage({ type: 'openWorkflowBuilder' }));
        body.append(text, change);
    } else if (selected && isCustom(selected) && selected.description) {
        const description = document.createElement('span');
        description.className = 'workflow-pitch__text';
        description.textContent = selected.description;
        body.appendChild(description);
    } else {
        workflowPitch.hidden = true;
        return;
    }

    workflowPitch.appendChild(body);
    workflowPitch.hidden = false;
}

function sendCommand(command: string): void {
    if (isSubmitting) return;
    const elements = getElements();
    clearError();
    vscode.postMessage({
        type: 'submitCommand',
        ...submission(),
        command
    });
}

function updateCommandButtons(workflowName: string): void {
    const { commandButtonsContainer, keyboardHints, autoBtn } = getElements();
    const workflow = workflowList.find(wf => wf.name === workflowName);
    const commands = workflow?.specifyCommands || [];

    // A workflow that is not installed cannot create anything, so the form's
    // primary action becomes the install — not a Create Spec that would only
    // downgrade to stock, and not an Auto that has no stock twin at all.
    const needsInstall = workflow?.installed === false;
    if (autoBtn) {
        autoBtn.style.display = workflow?.supportsAuto && !needsInstall ? '' : 'none';
    }
    const submitBtn = document.getElementById('submitBtn') as HTMLButtonElement | null;
    if (submitBtn) {
        submitBtn.textContent = needsInstall ? `Install ${workflow?.displayName ?? 'workflow'}` : 'Create spec';
        submitBtn.dataset.installs = needsInstall ? 'true' : '';
        if (needsInstall) submitBtn.disabled = false;
        else updateSubmitState();
    }

    if (!commandButtonsContainer) return;

    // Clear existing buttons
    commandButtonsContainer.innerHTML = '';

    if (commands.length === 0) {
        commandButtonsContainer.style.display = 'none';
        if (keyboardHints) {
            keyboardHints.innerHTML = keyboardHintsHtml();
        }
        return;
    }

    commandButtonsContainer.style.display = '';
    for (const cmd of commands) {
        const btn = document.createElement('button');
        btn.className = 'btn-secondary';
        btn.textContent = cmd.title;
        btn.disabled = isSubmitting;
        if (cmd.tooltip) {
            btn.title = cmd.tooltip;
        }
        btn.addEventListener('click', () => sendCommand(cmd.command));
        commandButtonsContainer.appendChild(btn);
    }

    if (keyboardHints) {
        keyboardHints.innerHTML = keyboardHintsHtml();
    }
}

// ============================================
// Message Handler
// ============================================

function handleMessage(event: MessageEvent): void {
    const message = event.data as ExtensionToSpecEditorMessage;

    switch (message.type) {
        case 'init':
            initWorkflows(message.workflows, message.defaultWorkflow);
            getElements().installBannerSlot.innerHTML = message.installBanner;
            getElements().assistantName.textContent = message.assistantName;
            if (message.prefill) {
                applyPrefill(message.prefill);
            }
            break;

        case 'projects':
            showProjects(message.projects, message.project);
            break;

        case 'prefill':
            applyPrefill(message.content, message.replace);
            break;

        case 'imageSaved':
            attachedImages.push({
                id: message.imageId,
                thumbnailUri: message.thumbnailUri,
                originalName: message.originalName
            });
            updateThumbnails();
            announce(`Image ${message.originalName} attached.`);
            saveDraft();
            break;

        case 'imageRemoved': {
            const removed = attachedImages.find(img => img.id === message.imageId);
            attachedImages = attachedImages.filter(img => img.id !== message.imageId);
            updateThumbnails();
            announce(removed ? `Image ${removed.originalName} removed.` : 'Image removed.');
            saveDraft();
            break;
        }

        case 'submissionStarted':
            setLoading(true);
            break;

        case 'submissionComplete':
            setLoading(false);
            break;

        case 'error':
            setLoading(false);
            showError(message.message);
            break;

        case 'restoreImages':
            attachedImages = message.images;
            updateThumbnails();
            break;
    }
}

// ============================================
// Initialization
// ============================================

document.addEventListener('DOMContentLoaded', () => {
    const { keyboardHints } = getElements();
    if (keyboardHints) {
        keyboardHints.innerHTML = keyboardHintsHtml();
    }
    setupEventListeners();
    restoreDraft();
    updateCharCount();
    updateSubmitState();

    // Listen for messages from extension
    window.addEventListener('message', handleMessage);

    // Signal ready to receive workflows
    vscode.postMessage({ type: 'ready' });
});
