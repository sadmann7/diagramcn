import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, test } from "node:test";

import {
  getPackageManager,
  getRegistryStyle,
  type Project,
  renderVersion,
} from "../src/project.js";

async function createDir(files: Record<string, string>) {
  const dir = await mkdtemp(path.join(tmpdir(), "diagramcn-test-"));
  for (const [file, content] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(dir, file)), { recursive: true });
    await writeFile(path.join(dir, file), content);
  }
  return dir;
}

/** A project whose "shadcn" writes one file at `output`. */
async function createProject(output: string): Promise<Project> {
  const cwd = await createDir({
    "components.json": "{}",
    "fake-shadcn.cjs": `const fs = require("node:fs"), path = require("node:path");
const file = ${JSON.stringify(output)};
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, "content");`,
  });
  return {
    cwd,
    dlx: [process.execPath, path.join(cwd, "fake-shadcn.cjs")],
    install: [],
    configFiles: ["components.json"],
    layoutDirs: [],
    style: "base-nova",
  };
}

describe("renderVersion", () => {
  test("returns what shadcn wrote, without the copied config", async () => {
    const project = await createProject("components/ui/button.tsx");
    const files = await renderVersion(project, "https://example.com/a.json");
    assert.deepEqual([...files], [["components/ui/button.tsx", "content"]]);
  });

  test("refuses files a monorepo config puts in another package", async () => {
    const project = await createProject("../../packages/ui/src/button.tsx");
    await assert.rejects(
      renderVersion(project, "https://example.com/a.json"),
      /outside of it. Run sync in the package that holds the component/,
    );
  });
});

describe("getPackageManager", () => {
  test("finds the lockfile at the workspace root", async () => {
    const root = await createDir({
      "pnpm-lock.yaml": "",
      "packages/ui/package.json": "{}",
    });
    const { install } = await getPackageManager(path.join(root, "packages/ui"));
    assert.deepEqual(install, ["pnpm", "add"]);
  });

  test("adds packages with yarn when the project uses it", async () => {
    const { install } = await getPackageManager(
      await createDir({ "yarn.lock": "" }),
    );
    assert.deepEqual(install, ["yarn", "add"]);
  });
});

describe("getRegistryStyle", () => {
  test("maps Tailwind v4 new-york and default projects to new-york-v4", () => {
    assert.equal(getRegistryStyle({ style: "new-york" }), "new-york-v4");
    assert.equal(
      getRegistryStyle({ style: "default", tailwind: { config: "" } }),
      "new-york-v4",
    );
    assert.equal(getRegistryStyle({}), "new-york-v4");
  });

  test("keeps the legacy styles on Tailwind v3", () => {
    assert.equal(
      getRegistryStyle({
        style: "new-york",
        tailwind: { config: "tailwind.config.ts" },
      }),
      "new-york",
    );
  });

  test("passes newer styles through", () => {
    assert.equal(getRegistryStyle({ style: "radix-nova" }), "radix-nova");
    assert.equal(getRegistryStyle({ style: "base-lyra" }), "base-lyra");
  });
});
