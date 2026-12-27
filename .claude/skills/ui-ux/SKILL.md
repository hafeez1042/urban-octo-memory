---
name: ui-ux
description: Use before creating or changing any screen, page, form, table, dialog, wizard, navigation or button in this repo, and when asked to improve or review how something looks or works. Keeps every UI simple, standard and consistent.
---

# UI and UX

1. Read `rules/frontend/ui-ux.md` and `rules/frontend/code.md`.
2. In one sentence, say what the person comes to this page to do. Pick the page type from the table.
3. Write the flow: where they come from, the one main action, where they land after. If it needs a page type that is
   not in the table, a side bar, or a new library, ask first.
4. Place the parts as "What goes where" says and pick each control from the Controls table. Build it from
   `packages/ui/src/patterns`. A new entity starts with `pnpm scaffold`, which includes the screens.
5. Add the page to `frontend/web/e2e/layout.spec.ts` and write its spec.
6. Run it and take screenshots at 1280 and 375 pixels wide, in light and dark. Look at them:

- [ ] The main action is obvious within a second, and there is only one
- [ ] No text explains the interface, no button is there "just in case"
- [ ] Row actions are in the ⋯ menu; delete asks and names the item
- [ ] Loading, empty, error, no permission and very long text all look right
- [ ] Everything works with the keyboard, and Back does what is expected
- [ ] It looks like the other pages: same spacing, words and positions
- [ ] Every name is the one in the Names table; numbers and dates share one format

7. Remove whatever is not needed, then run the checks.

## Improving a screen that exists

1. Take the screenshots first. List what breaks `rules/frontend/ui-ux.md`, one line each with file and line.
   Change nothing yet. A screen with nothing on the list stays as it is.
2. Fix in this order, each across the whole screen before the next: spacing, colour, icons, words, type, layout,
   states, motion. Spacing is first because everything reads differently once it is right.
3. Take the screenshots again and compare them with the list.

`/unslop` (a plugin, turned on in `.claude/settings.json`) runs the same audit with a longer list of signs. Here it
only polishes: the direction is `rules/frontend/ui-ux.md` and `tokens.css`, so no new font, colour, image, gradient or
"signature detail", no visuals pass and no story video. Where it and the rules disagree, the rules win.

The order of the passes and several lint rules follow unslop by Damir Sokolovsky (CC BY 4.0,
github.com/heydamir/unslop) and Hallmark by Together AI (MIT, github.com/Nutlope/hallmark). "What goes where" and
the Controls table follow the page templates and component guidance of Astryx by Meta (MIT,
github.com/facebook/astryx): read them there for a page type the table lacks, and build it from `packages/ui`. Astryx
itself is not installed.
