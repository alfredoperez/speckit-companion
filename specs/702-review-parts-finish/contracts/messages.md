# Message changes

Both are additions; existing senders keep working.

| Message | Change |
|---|---|
| `runDocRefinement` | Optional `ids: string[]`. When given, only pending comments with those ids are sent and marked applied. |
| `verifyResult` | `result` also takes `'skip'`. The host asks for a reason and writes it under `## Skipped` in verify.md. |

verify.md shape for a skipped step:

```markdown
- [ ] **Do:** Open a link with `?filter=done`. **See:** Only the link's filter is applied.

## Skipped

- **Step 2:** No board with a shared link on this machine.
```
