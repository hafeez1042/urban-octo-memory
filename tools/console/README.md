# pm-console

A page on your own computer for working on a project with Claude Code.

- **Tasks** are built, reviewed, tested and fixed by Claude, several at a time, each on its own branch
- **Chats**: every conversation held in the project, also those from the terminal
- **Settings**: Azure DevOps (work items, push, pull requests), MCP servers, test commands

It cannot be reached from the network or the internet.

## Use it in a project

Needs Node 22, git and [Claude Code](https://code.claude.com), signed in. Add to the project's `package.json`:

```json
"scripts": { "console": "npx --yes --allow-git=root github:hafeez-ccs/pm-console" }
```

Then run `pnpm console` and open the address it prints. Every start takes the newest version, so all projects
use the same one. While this repository is private, you need to be signed in to GitHub in git.

| What | Where |
|---|---|
| Rules Claude follows | the project's `CLAUDE.md` |
| Test commands | those in the project's `package.json` (build, lint, types, tests), unless you choose others in Settings |
| Tasks, logs, settings, the access token | `.pm/console/` in the project, which git ignores |
| The folder of each task | `<project>-worktrees/`, next to the project |

Tasks are built and reviewed side by side, and tested one after the other. Each has ten ports of its own, from
`E2E_PORT`. The project's git hooks run with every commit; what they refuse, Claude fixes.

## Change it

```bash
pnpm install
pnpm bundle     # builds dist/, which is what projects run
pnpm start      # opens this repository in it
pnpm lint && pnpm check-types && pnpm test && pnpm test:e2e
```

Commit `dist/` together with the change. What is on `main` is what every project gets.
