# /commit-pr: commit and open a pull request

1. `/review`. Fix what it finds.
2. `pnpm build && pnpm lint && pnpm check-types && pnpm test && pnpm test:e2e:changed`. Red → stop and show the output.
3. On `main` → create `feat/<short-name>` (or `fix/`).
4. Look at `git status`. Stage by name; never secrets, logs or unrelated files.
5. Commit: `feat(<scope>): <what changes for the person>`, body only if the why is not obvious.
   Work item id from `$ARGUMENTS`: Azure DevOps `AB#123`, Jira `PROJ-123`.
6. Push and open the pull request: `gh pr create` for GitHub, `az repos pr create` for Azure DevOps. Body: what changed,
   how to check it, screenshots for UI, and `Claude session: $CLAUDE_CODE_SESSION_ID` so a later session can resume it.
7. Print the link.
