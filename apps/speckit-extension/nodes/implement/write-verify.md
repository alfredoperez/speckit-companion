---
id: write-verify
name: Write the hand check, without stopping
kind: author
command: implement
writes: verify.md
reads: [implement-exec-usb]
---
**Write `<feature_directory>/verify.md` for a person to use later, and keep going.** Green tests prove what the code does, not that the thing works, so hand over a click-through. One check per acceptance check in `plan.md` that a person can see, in the order a person would do them, each as `- [ ] **Do:** … **See:** …` with the action and the result kept apart, every path starting from a state the reader can reach, the boring paths included. Add a `## What did not work` heading, left empty.

Do not stop and do not ask: the person runs it after the build. Name `verify.md` in your final summary as the one thing left for them.
