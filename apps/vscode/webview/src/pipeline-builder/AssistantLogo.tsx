/** The mark of an assistant, by the id Spec Kit gives it; its first letter when no mark ships with the extension. */
const COLOURED: Record<string, string> = { claude: 'claude', gemini: 'gemini', qwen: 'qwen' };
/** One colour, so each has a file per theme. */
const PLAIN: Record<string, string> = {
    copilot: 'copilot', codex: 'codex', opencode: 'opencode', 'cursor-agent': 'cursor', windsurf: 'windsurf',
};

export function isDarkTheme(): boolean {
    const theme = document.body.classList;
    return theme.contains('vscode-dark')
        || (theme.contains('vscode-high-contrast') && !theme.contains('vscode-high-contrast-light'));
}

/** A file under `assets/icons/providers/`. */
export function logoFile(id: string, dark: boolean): string | undefined {
    if (COLOURED[id]) { return `${COLOURED[id]}.svg`; }
    return PLAIN[id] && `${PLAIN[id]}-${dark ? 'dark' : 'light'}.svg`;
}

export function AssistantLogo({ id, name }: { id: string; name: string }) {
    const base = document.body.dataset.logos;
    const file = logoFile(id, isDarkTheme());
    return base && file
        ? <img class="pb-su-logo" src={`${base}/${file}`} alt="" width="20" height="20" />
        : <span class="pb-su-logo" aria-hidden="true">{name.charAt(0)}</span>;
}
