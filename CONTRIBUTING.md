# Contributing Guide

Thank you for investing your time in contributing to diagramcn.

If you have any questions, feel free to reach out to [@sadmann17](https://x.com/sadmann17).

## Project Structure

- `apps/web`: the site. `src/app/(registry)` has the item, canvas and changes pages, `src/lib/registry` fetches and resolves items, and `src/lib/tracking` stores and compares their versions.
- `packages/cli`: the `diagramcn` CLI.
- `packages/db`: the Drizzle schema, client and migrations.
- `packages/ui`: shadcn/ui components.
- `packages/config`: shared TypeScript config.

## Getting started

### Clone the project

```shell
git clone https://github.com/sadmann7/diagramcn
cd diagramcn
```

### Create a new branch

```shell
git checkout -b sadman/add-kickflip
```

### Install dependencies

```shell
pnpm install
```

### Start the dev server

```shell
pnpm dev
```

Version history, sync and saved canvases need Postgres; everything else works without it. The [README](README.md#change-tracking) covers setting it up.

### Check your changes

```shell
pnpm check
pnpm test
pnpm build
```

### Commit your changes

When committing your changes, use the following format:

```text
<type>(<scope>): <description>
```

**Types:**

- `feat` : a new feature
- `fix` : a bug fix
- `refactor` : code change that is neither a feature nor a bug fix
- `perf` : performance improvement
- `style` : formatting, missing semicolons, etc. (no logic change)
- `test` : adding or updating tests
- `docs` : documentation changes only
- `chore` : build process, dependency updates, tooling
- `ci` : continuous integration changes

**Scope:**
Scope your commit to the part of the codebase that is affected, for example `web`, `canvas`, `tracking`, `cli`, `db`, `ui`, `ci`, or `deps`.

Examples:

```shell
git commit -m "fix(registry): accept namespaced items in the add command"
git commit -m "feat(canvas): collapse every item from the toolbar"
```

### Create a pull request

When you're finished pushing your changes, open a pull request. Its title uses the same format, since pull requests are squash-merged.
