---
id: cite-fields
name: Cite constrained fields
summary: Points the task that builds a field with a rule to that field in the data model.
kind: author
command: tasks
reads: []
---
**Cite every constrained field in a task that builds it.** This applies only when `data-model.md` exists. A field is constrained when the data model makes it required, sets a length, limits its values, or gives it any other validation rule, and a rule its type carries counts too (a type that is not optional, a fixed set of values). Name each one as `data-model.md` plus its exact `Entity.field`, for example `(data-model.md Todo.starred, Todo.text)`, in the description of at least one task that writes the code, before the ` · ` and the file path. A citation is a reference, not a file the phase owns, so it may appear under several phases. A test task does not count, and neither does the field's name alone. A constrained field this change leaves as it is goes in the task that edits its entity. Cite and stop: the rule's text stays in the data model. Before you finish, walk the data model's fields once and add any citation that is missing.
