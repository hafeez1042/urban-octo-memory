# /review: review the current change

Scope: `$ARGUMENTS`, else uncommitted changes including new files, else this branch against `main`.

Lint already checks layers, naming of exports, sizes, colours, direct `fetch` and the look of generated screens
(off-scale sizes, gradients, emoji, "Submit"). Look for what it cannot see:

1. **Correct:** does it do what was asked, also with empty, huge, repeated and simultaneous input?
2. **Secure:** run the `security-check` skill if API, data, auth, config or dependencies changed.
3. **Data:** type, contract, model and migration agree; `down` works; right pagination; no query in a loop.
4. **Screens:** `rules/frontend/ui-ux.md`: one main action, nothing unnecessary, all states, the names from its
   table, even spacing.
5. **Simple:** duplicate code, unused code, code for later, a dependency that is not needed.
6. **Tests:** a missing test for a new rule, route or flow; anything skipped or loosened.

Read the whole file before judging. Report only real problems, worst first:
`file:line, what goes wrong, the fix`. End with **PASS** or **FAIL**. No praise, no list of passed checks.
