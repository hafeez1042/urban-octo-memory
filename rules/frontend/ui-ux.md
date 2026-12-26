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

## What goes where

- **List:** title and the one action on top, then search and filters, the table, the pager under it. A count or
  total is of what is shown.
- **Detail:** name, status and the one action on top, then what it contains, then its history. Facts about it
  (owner, dates, links) in a narrow column on the right, under the rest on a phone.
- **Form:** one column, in the order people think of it. Two fields side by side only when they belong together
  (first and last name). Buttons at the bottom right, Cancel left of the main one.
- **Dialog:** one question, or one or two fields. More than that is a page.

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

## Names

The same thing has the same name on every page. `ExampleTask` shows them.

| Where | Say | Not |
|---|---|---|
| List title, navigation | the plural noun: "Orders" | "Order list", "Manage orders" |
| Button that opens the form | "New order" | "Add", "+" |
| Form title | "New order", "Edit order" | "Order form" |
| Form buttons | "Create order", "Save changes", "Cancel" | "Submit", "OK", "Yes" |
| While it works | "Creating…", "Saving…", "Deleting…" | a spinner without words |
| Deleting | menu "Delete", question "Delete “name”?", button "Delete order" | "Are you sure?" |
| Field label | the noun: "Title", "Due date" | "Enter the title", a placeholder as the label |
| Status | one word: "Open", "Done" | a sentence |
| Empty list | "No orders yet"; after a search "No matching orders" | "No data", "Nothing here" |
| Link | where it goes: "View order" | "Click here", "Read more" |

## Controls

| The person | Use | Not |
|---|---|---|
| picks one of two to five | radio buttons, the usual one selected | a select |
| picks one of many | a select that says what: "Choose a country" | "Select…" |
| picks several | checkboxes | |
| turns on something that works at once | a switch | a checkbox |
| turns on something saved with the form | a checkbox | a switch |
| writes more than a line | a textarea | |
| goes somewhere | a link, also when it looks like a button (`Button asChild`) | |
| looks at the same thing another way | tabs, six at most | tabs for steps |

- Every field has its label above it. Mark the optional ones, not the required ones.
- A field is as wide as what goes in it: short for a postcode, long for an address.
- A status is one or two words and cannot be pressed. A date goes through `lib/format`, never an ISO string.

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

A toast is a few words about what just worked ("Order saved"). Never for a field error, and never for something
the person has to read or decide. An empty list says what is missing and what to do next.

## Look

- Only tokens from `packages/ui/src/styles/tokens.css` and Tailwind's scale. Rebrand there.
- shadcn primitives from `packages/ui/src/primitives`. Need another? Add it from shadcn, not a new library.
- White space separates. No card inside a card, no gradients, no decoration, no icon that adds nothing.
- Colour means something: red error, amber attention, green done, blue in progress. Always with text.
- No dashboards or charts unless asked. If a number does not lead to an action, leave it out.

## Detail

Lint refuses what it can see: sizes off Tailwind's scale, gradients, bold, capitals, italics, wide tracking,
`transition-all`, looping animation, emoji, exclamation marks, "Submit", "OK" and "Click here", a second icon set.
The rest is yours:

- **Spacing:** less space inside a group than between groups. Same things, same size: one row height, one gap,
  one padding.
- **Type:** two or three sizes on a page. `font-medium` or `font-semibold` marks what matters.
- **Numbers:** right-aligned in a column with `tabular-nums`, one format through `lib/format`. A change says
  against what: "+12% vs last month".
- **Icons:** lucide, `size-4`, the colour of the text beside them. Alone only where everyone knows them (⋯, back,
  close), with an `aria-label`.
- **Motion:** only a change of state moves, and the page works without it.

## Accessible and responsive

Works from 360px, by keyboard, in light and dark. Real buttons, links, labels and headings. Add each new page to
`e2e/layout.spec.ts`, which checks this.

## Before you say it is done

Open it, take a screenshot at desktop and phone width, and look at it. Then remove one thing.
