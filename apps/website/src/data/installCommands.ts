// The install commands and links, shared by the launchpad and the three Install
// pages so one path cannot drift from another.

export const MARKETPLACE = 'https://marketplace.visualstudio.com/items?itemName=alfredoperez.speckit-companion';

export const OPEN_IN_VSCODE = 'vscode:extension/alfredoperez.speckit-companion';

// The full --from URL form, verbatim. The short catalog form does not work,
// because Spec Kit does not install a community extension by name.
export const COMPANION_COMMAND =
  'specify extension add companion --from https://github.com/alfredoperez/speckit-companion/releases/download/companion-latest/companion.zip --force';

// The latest released specify-cli.
export const SPEC_KIT_COMMAND = 'uv tool install --force specify-cli';
