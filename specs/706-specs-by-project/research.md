# Research: Group the Specs list by project

## How a row knows its project

- **Decision**: every tree row carries `projectRoot`, and `rowDir` joins the row's path to it.
- **Rationale**: two projects can share `specs/001-login`. The path alone cannot say which one to delete.
- **Alternatives considered**: absolute paths on the rows. The viewer sends rows with relative paths, and Copy Path copies them, so both would change for one project too.

## Which rows start open

- **Decision**: the window's project starts open, the others closed. With a filter on, every project that matches is open.
- **Rationale**: five open projects push the first active spec off a small sidebar. A filter asks to see the matches.
- **Alternatives considered**: all open, or all closed.

## Row ids

- **Decision**: ids name the project only when several are open.
- **Rationale**: VS Code refuses two rows with one id, and keeps what a person opened by id. One project keeps the ids it has today.

## Following Spec Kit files that come and go

- **Decision**: watch `.specify` in every open folder from `core/projectRoot.ts` and announce a change of the project list.
- **Rationale**: running `specify init` in a second folder raises no VS Code event today.
- **Alternatives considered**: reading the disk on a timer.
