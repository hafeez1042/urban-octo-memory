---
name: ui-ux
description: Use before creating or changing any screen, page, form, table, dialog, wizard, navigation or button in this repo, and when asked to improve or review how something looks or works. Keeps every UI simple, standard and consistent.
---

# UI and UX

1. Read `rules/frontend/ui-ux.md` and `rules/frontend/code.md`.
2. In one sentence, say what the person comes to this page to do. Pick the page type from the table.
3. Write the flow: where they come from, the one main action, where they land after. If it needs a page type that is
   not in the table, a side bar, or a new library, ask first.
4. Build it from `packages/ui/src/patterns`. A new entity starts with `pnpm scaffold`, which includes the screens.
5. Add the page to `frontend/web/e2e/layout.spec.ts` and write its spec.
6. Run it and take screenshots at 1280 and 375 pixels wide, in light and dark. Look at them:

- [ ] The main action is obvious within a second, and there is only one
- [ ] No text explains the interface, no button is there "just in case"
- [ ] Row actions are in the ⋯ menu; delete asks and names the item
- [ ] Loading, empty, error, no permission and very long text all look right
- [ ] Everything works with the keyboard, and Back does what is expected
- [ ] It looks like the other pages: same spacing, words and positions

7. Remove whatever is not needed, then run the checks.
