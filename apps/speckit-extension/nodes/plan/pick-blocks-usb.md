---
id: pick-blocks-usb
name: Pick the plan's blocks
kind: author
command: plan
reads: [plan-doc-usb]
---
   **Add a block to `plan.md` only where the change needs one.** Skip this at `simple` size. Decide each row, then run the command with the names that apply, or `none`, and write what it prints into `plan.md`.

   The plan draws one picture already, so there is no call-paths block, and a block adds no diagram.

   | Block | Write it when |
   |---|---|
   | `code` | one line needs a note to be understood |
   | `states` | the change adds or alters a lifecycle |
   | `screens` | the change alters what a person sees |

   ```bash
   python3 .specify/extensions/companion/scripts/plan-blocks.py --feature-dir <feature_directory> <names>
   ```
