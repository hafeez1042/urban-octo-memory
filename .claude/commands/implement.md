# /implement: from request to reviewed code

Input `$ARGUMENTS`: a work item id (read it with `/story`) or a description.

1. **Plan.** Read the rules for what will change and look for existing code. Show at most ten lines: what the person
   will be able to do, entities, screens with their page type, permissions and scope, open questions.
   **Stop for approval.**
2. **Build.** New entity → `/scaffold`. Screens → `ui-ux` skill. API or data → `security-check` skill.
   Tests are part of the work.
3. **Check.** `pnpm build && pnpm lint && pnpm check-types && pnpm test && pnpm test:e2e:changed`. Fix causes until green.
4. **Show.** What changed, screenshots of new screens, test results, anything not done. Do not commit yet.
   **Stop for approval.**
5. **Finish.** `/commit-pr`.
