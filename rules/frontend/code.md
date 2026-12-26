# Web code

```
src/features/<feature>/<Feature>Page.tsx   screens; components/ beside them
src/queries, src/mutations                 one hook file per entity
src/services                               one class per API resource, extends AbstractService
src/lib/http.ts                            the only place that calls fetch
src/hooks                                  useQuery, useCursorQuery, useListQuery, useMutation, useListParams, useOrigin
src/routes/AppRoutes.tsx                   routes and navigation, each behind a permission
```

- Component → hook → service → http. Components never import a service.
- Use the wrappers in `src/hooks`, not `@tanstack/react-query`. Mutations refresh their entity's queries.
- Types and form schemas come from `@repo/types`; do not write them again. Forms: react-hook-form + the contract,
  `showError` for what the server refuses. An edit sends only what was changed (`changedFields`), so it never undoes
  what a colleague saved in the meantime.
- Back links and "after saving" go through `useOrigin`: people return to the same search and page.
- Never show placeholder data as if it were real.
- Props interface `IOrderTableProps`. Split a component when it does two jobs.
- Features do not import each other. Shared by two → `packages/ui` (looks) or `src/hooks` (behaviour).
- Context is for things that rarely change, such as the signed-in person.
