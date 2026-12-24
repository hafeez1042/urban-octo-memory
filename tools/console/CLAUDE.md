# CLAUDE.md

A local console for Claude Code. Every project runs it straight from `main` with `npx`, so a mistake here reaches
all of them at once.

## How to work with me

- Answer short and simple. Do what was asked, nothing extra.
- Sure about it → do it. Not sure and it is hard to undo → ask one short question.

## Where things are

| Folder | What |
|---|---|
| `server/` | tasks, pipeline, chats, Azure DevOps, MCP; plain Node, no framework |
| `web/` | the screens |
| `ui/` | their look: shadcn/ui `primitives`, `patterns` made of them, colours in `styles/tokens.css` |
| `shared/types.ts` | what the server sends and the screens show |
| `tests/`, `web/tests/`, `ui/tests/`, `e2e/` | against the built program, a fake Claude and a fake Azure DevOps |
| `dist/` | what projects run |

## Before every commit

```bash
pnpm bundle && pnpm lint && pnpm check-types && pnpm test && pnpm test:e2e
```

Commit `dist/` too; CI fails when it does not match the code.

## Rules

- `dependencies` stays empty: everything is bundled. No script may be called `build`, `prepare` or `install`, because
  npm would then install all packages in every project that uses this.
- Works in any project: never rely on its package manager, folders or files being there.
- Works on Windows too: no shell syntax, paths through `node:path`, folders removed with retries.
- The server listens on `127.0.0.1` only, checks Host, Origin and `Sec-Fetch-Site`, and every body has a strict schema.
  The access token never leaves it. Text from Claude, logs and Azure DevOps is never rendered as HTML.
- A screen has one main action. Others are in the ⋯ menu; deleting asks first and names the item. No side bar, no
  text that explains the interface, no button "just in case". It works with the keyboard, at 360 pixels, light and dark.
- Files stay under 300 lines, functions under 90. Colours come from `tokens.css`. `fetch` only in `web/src/api/client.ts`.
- A bug gets a test that fails without the fix. Never skip, loosen or delete a test to get green.
