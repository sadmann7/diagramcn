# Review

diagramcn fetches any shadcn registry item a visitor points it at, on the server, stores its versions, and shows them in the browser. Its CLI merges those versions into people's projects. Failure means an item that won't load, a canvas that misstates an item's files or conflicts, a sync that drops someone's edits, or a crafted registry that runs script on diagramcn.com, a command in someone's shell, or makes the server fetch something it shouldn't.

## Checks

- `pnpm check` (lint, format and types) and `pnpm test`. The rate-limit tests need `DATABASE_URL`.
- `pnpm build` when anything under `apps/web` changes.

## What to look for

- **Untrusted registry data.** Every string in a registry item comes from a URL someone else controls. It reaches the page as text, never as HTML; `dangerouslySetInnerHTML` and `innerHTML` with registry content are findings unless the content is escaped first. Commands people copy quote it (`getShellSpecifier`, `quoteArgument`), and the CLI prints it without control characters.
- **Server-side fetches.** Pages and API routes fetch URLs from the request and from `registryDependencies`. They all go through `fetchPublicJson`, and `resolveRegistryGraph` caps how many one request follows. A change that widens what they fetch, follows more redirects, or returns more of the upstream response is a finding.
- **Work per request.** A registry file can be up to 1 MB of anything. Patterns and diffs that run on it stay linear or have a timeout.
- **Merges.** `diagramcn sync` never writes over a local file upstream didn't ship at the installed version, and never guesses the installed version when the closest match is the latest. Items in an unknown style fail instead of falling back to another one.
- **Schema drift.** `apps/web/src/lib/validations/registry.ts` and `registry/styles.ts` are hand-kept copies of shadcn's registry schema and style list. A field, item type or style shadcn accepts and these don't breaks real registries; compare with upstream when touching them.
- **Command parsing.** `parseAddInput` turns a pasted `shadcn add` command into items. Namespaced items (`@acme/button`), URLs and other package managers should resolve or fail with a clear message, not fetch the wrong item.
- **Mobile and dark mode.** Item pages, the canvas and its panels work at phone width and in both themes.

## Skip

- Formatting and lint-enforced style.
- `pnpm-lock.yaml`, `packages/ui/src/components` (shadcn/ui primitives) and `packages/db/drizzle` (generated migrations).

## Format

- Start with a count: `N important, N nit, N pre-existing`. Say plainly when nothing needs fixing.
- Every finding gives `file:line` and the input or state that breaks.
- At most three nits.
