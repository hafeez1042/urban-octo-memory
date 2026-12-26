# /build: build the whole plan, interactively

Follow `.claude/agents/build.md` in **interactive** mode. Arguments: `$ARGUMENTS`
(`--plan <path> --schema <path> --ui <path>`; ask for what is missing in `.pm/config.json`).

It continues from `.pm/`. For an unattended run that waits out usage limits, use `pnpm autobuild`.
