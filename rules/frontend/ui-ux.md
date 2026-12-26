# UI and UX

The person should know what to do without reading. When unsure, leave it out.

## Pick the page type first

| The person wants to | Page | Build with |
|---|---|---|
| find and open things | **List** | `PageHeader`, search, table, `RowMenu`, `Pager` |
| see one thing | **Detail** | `PageHeader` with back link, sections, one main action |
| add or change one thing | **Form page** | `PageHeader` with back link, `FormField`, `FormActions` |
| finish something with 3–6 dependent steps | **Wizard** | `Wizard` |
| change preferences | **Settings** | titled sections on one page, one save per section |

These are in `packages/ui/src/patterns`; `ExampleTask` shows list and form. Do not invent another layout.
Fields fit on one screen → form page, not a wizard. One or two fields → `FormDialog` is fine.

## Navigation

- Top bar only, and only when there is more than one destination. Two to six, named with nouns.
- A side bar needs more than six destinations. Ask first.
- Sub-pages have a back link, not breadcrumbs. No links to pages that do not exist yet.
- After saving, return to the list. The browser's Back button always works; search, page and tabs are in the URL.

## Buttons

- One primary button per page. In the page header on lists, bottom right on forms.
- Named by what they do: "Create order", not "Submit" or "OK". Same words everywhere for the same thing.
- Row actions go in the ⋯ menu, Delete last and red. Nothing destructive stands beside the primary button.
- Deleting asks first and names the item. Safe actions never ask.
- Not allowed → not shown. Not possible yet → the submit button stays enabled and explains what is missing.
- No Refresh, Reset, Export or Settings button that nobody asked for.

## Wizard

Steps on top, buttons at the bottom: Back left, Next right, last one named for the result ("Place order").

- Validate on Next. Finished steps can be reopened; later ones cannot be skipped to.
- Back never loses input. Last step reviews everything before saving. Nothing is saved until then.

## Text

- Title, labels and errors. No welcome text, no page descriptions, no "Here you can…", no tips.
- A hint only when a label cannot be understood alone.
- Errors say how to fix it: "Enter a title". Never codes or "Something went wrong" alone.
- Sentence case. No emoji, no exclamation marks.

## Always handle

`DataState` covers loading (skeleton), error (with Try again) and empty. The first empty list offers the primary
action, once. Saving shows progress on the button and a toast after. Field errors appear under the field, focus
goes to the first one, and input is never lost.

## Look

- Only tokens from `packages/ui/src/styles/tokens.css` and Tailwind's scale. Rebrand there.
- shadcn primitives from `packages/ui/src/primitives`. Need another? Add it from shadcn, not a new library.
- White space separates. No card inside a card, no gradients, no decoration, no icon that adds nothing.
- Colour means something: red error, amber attention, green done, blue in progress. Always with text.
- No dashboards or charts unless asked. If a number does not lead to an action, leave it out.

## Accessible and responsive

Works from 360px, by keyboard, in light and dark. Real buttons, links, labels and headings. Add each new page to
`e2e/layout.spec.ts`, which checks this.

## Before you say it is done

Open it, take a screenshot at desktop and phone width, and look at it. Then remove one thing.
