---
id: check-requirements-usb
name: Check the requirements against the code
kind: gate
command: implement
reads: [implement-exec-usb]
---
6a. At `simple` size (`.spec-context.json` → `size`), skip this check. Otherwise **hand one worker three things and nothing else**: the Functional Requirements from `spec.md` word for word, the diff of this run (new files included), and the project's conventions. No plan, no task list, no account of your approach.

Ask for one line per requirement, judged as written: **`met`** (name the code), **`missing`**, or **`at risk`** (something does it and something else can undo it; name both, and say whether a test covers the real screen).

**An `at risk` or a `missing` closes with a test or with code, never with an argument.** Write the test under the conditions the requirement names. On a host without subagents, do the same check yourself from only those three things and say so.
