---
"speckit-viewer": minor
---

Files touched lists the files each task recorded in `task_summaries`, so a record no longer needs `files_modified`. The pull request number is read from `prUrl` when `prNumber` is absent, and an address that is not `http` or `https` is dropped. `progress` is gone from the record types; nothing wrote it.
