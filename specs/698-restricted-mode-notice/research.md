# Research

**Decision**: The manifest declares limited support for untrusted folders, and activation stops at one gate until trust is granted.
**Rationale**: limited support is the only way VS Code keeps the icon. One gate in front of everything means no reader of project files has to check trust for itself.
**Alternatives considered**: list specs read-only before trust. It needs every read, setting and watcher checked against a hostile folder, and the issue only asks for an explanation.

**Decision**: The notice is a welcome message on the Specs view, with a button that runs VS Code's own `workbench.trust.manage`.
**Rationale**: the view already explains its other empty states this way. No new panel or command is needed.
**Alternatives considered**: a pop-up message. It shows once and leaves the icon unexplained.

**Decision**: The gate registers an empty list for the Specs view.
**Rationale**: VS Code hides a welcome message when a view has a message of its own, and a view with no list gets "There is no data provider registered". An empty list avoids that. It is released when trust is granted, so the real list can take the view.
**Alternatives considered**: no list at all. It depends on when VS Code adds that message.

**Decision**: Every command gets `"enablement": "isWorkspaceTrusted"`, and a manifest test holds new ones to it.
**Rationale**: a command that is off is left out of the Command Palette and greyed in menus. The one shortcut needs the same condition of its own, because enablement does not reach shortcuts.
**Alternatives considered**: conditions on each menu entry. There are far more of them, and the palette would still offer the rest.
