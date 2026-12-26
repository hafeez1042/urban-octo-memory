# /story: write or read a work item

Uses the tracker connected through MCP (Azure DevOps or Jira). None connected → write the story in the chat.

- `$ARGUMENTS` is an id → fetch it and show title, description and acceptance criteria.
- `$ARGUMENTS` is a description → draft it, ask for approval, then create it.

```
Title
As a <person>, I want <goal>, so that <benefit>.
Acceptance criteria: 3 to 6, testable, including one failure case and who may do it
Out of scope: only if it could be misread
```
