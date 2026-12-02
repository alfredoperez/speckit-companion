---
id: record-verified-usb
name: Record what was verified
kind: control
command: implement
reads: [implement-exec-usb]
---
6b. **Each requested rule has one test that drives the app's public surface** (the screen, the CLI, the API) in the condition the rule names, not one that reads a store or a private module. A rule with no such test gets one now.

7. **Record the whole step in one call, once, after the last edit**: every task closed by id, what was decided, and the checks run. Include only the keys you have.
   ```bash
   python3 .specify/extensions/companion/scripts/write-context.py --feature-dir <feature_directory> --close-task <every task id, comma-separated> --by ai; python3 .specify/extensions/companion/scripts/write-context.py --feature-dir <feature_directory> --step implement --batch '{
     "decisions":  [{"decision": "<choice>", "why": "<why>", "rejected": "<alternative>"}],
     "concerns":   [{"note": "<residual risk or a skipped check>", "step": "implement"}],
     "coverage":   [{"req": "FR-001", "tests": "<path.test.ts::case>"}],
     "step_summary": {"summary": "<what shipped in one line>"}
   }'; python3 .specify/extensions/companion/scripts/write-context.py --feature-dir <feature_directory> --verify-run "<what>::<command>" --verify-run "<what>::<command>"; python3 .specify/extensions/companion/scripts/write-context.py --feature-dir <feature_directory> --risk
   ```
   Every suite, build and lint goes through `--verify-run`, which runs the command and keeps its exit code. In a single-quoted `--batch`, write an apostrophe as `'\''`.
