# /scaffold: add an entity

1. Name from `$ARGUMENTS`. If the fields are not known, ask one question: which fields, and who may see which records?
2. Decide pagination with the table in `rules/backend/data.md`.
3. Run `pnpm scaffold <Name>` or `pnpm scaffold <Name> --cursor`.
4. Replace the starter fields (title, description, completed) everywhere: type, contract, model, migration, form, table,
   tests, `e2e/fixtures`. Set `getScope()`, `getSearchQuery()` and the roles.
5. Keep "Never" in `CLAUDE.md`. Run all checks and fix until green.
6. Report in a few lines: what was added, the route, test results.
