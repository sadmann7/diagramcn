import { spawn } from "node:child_process";
import {
  cp,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  stat,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

export interface Project {
  cwd: string;
  /** Command prefix that runs a package without installing it. */
  dlx: string[];
  /** Command prefix that adds packages to the project. */
  install: string[];
  /** Root files the shadcn CLI reads to decide how to transform items. */
  configFiles: string[];
  /** Directories whose existence changes where files are written. */
  layoutDirs: string[];
  /** The style `@shadcn` items are served in for this project. */
  style: string;
}

/**
 * The registry style `shadcn add` fetches for a components.json. Tailwind
 * v4 projects (no `tailwind.config`) on `new-york` or `default` get
 * `new-york-v4`; every other style is served under its own name.
 */
export function getRegistryStyle(config: {
  style?: string;
  tailwind?: { config?: string };
}) {
  const style = config.style ?? "new-york";
  const isTailwindV4 = !config.tailwind?.config;
  if ((style === "new-york" || style === "default") && isTailwindV4) {
    return "new-york-v4";
  }
  return style;
}

const configFilePattern =
  /^(components\.json|package\.json|[jt]sconfig(\..+)?\.json|.+\.config\.(js|cjs|mjs|ts|mts|cts))$/;

async function exists(file: string) {
  return stat(file).then(
    () => true,
    () => false,
  );
}

const npx = ["npx", "--yes"];

const packageManagers = [
  {
    lockFiles: ["pnpm-lock.yaml"],
    dlx: ["pnpm", "dlx"],
    install: ["pnpm", "add"],
  },
  {
    lockFiles: ["bun.lock", "bun.lockb"],
    dlx: ["bunx"],
    install: ["bun", "add"],
  },
  // Yarn 1 has no `dlx`.
  { lockFiles: ["yarn.lock"], dlx: npx, install: ["yarn", "add"] },
  { lockFiles: ["package-lock.json"], dlx: npx, install: ["npm", "install"] },
];

/** Reads the nearest lockfile, which a workspace keeps at its root. */
export async function getPackageManager(cwd: string) {
  for (let dir = cwd; ; dir = path.dirname(dir)) {
    for (const { lockFiles, dlx, install } of packageManagers) {
      for (const lockFile of lockFiles) {
        if (await exists(path.join(dir, lockFile))) return { dlx, install };
      }
    }
    if (dir === path.dirname(dir)) break;
  }
  return { dlx: npx, install: ["npm", "install"] };
}

export async function loadProject(cwd: string): Promise<Project> {
  const componentsJsonPath = path.join(cwd, "components.json");
  if (!(await exists(componentsJsonPath))) {
    throw new Error(
      `No components.json in ${cwd}. Run this in a project set up with shadcn.`,
    );
  }

  const config = JSON.parse(await readFile(componentsJsonPath, "utf8")) as {
    style?: string;
    tailwind?: { css?: string; config?: string };
  };

  const rootFiles = (await readdir(cwd)).filter((file) =>
    configFilePattern.test(file),
  );
  const extraFiles = [config.tailwind?.css, config.tailwind?.config].filter(
    (file): file is string => !!file,
  );

  const layoutDirs: string[] = [];
  for (const dir of ["src", "app", "src/app", "pages", "src/pages"]) {
    if (await exists(path.join(cwd, dir))) layoutDirs.push(dir);
  }

  return {
    cwd,
    ...(await getPackageManager(cwd)),
    configFiles: [...new Set([...rootFiles, ...extraFiles])],
    layoutDirs,
    style: getRegistryStyle(config),
  };
}

/** Names of every package in the project's package.json. */
export async function readInstalled(cwd: string) {
  try {
    const pkg = JSON.parse(
      await readFile(path.join(cwd, "package.json"), "utf8"),
    ) as Record<string, unknown>;
    return new Set(
      ["dependencies", "devDependencies", "peerDependencies"].flatMap((key) =>
        Object.keys((pkg[key] as Record<string, string> | undefined) ?? {}),
      ),
    );
  } catch {
    return new Set<string>();
  }
}

function run(command: string[], cwd: string) {
  return new Promise<void>((resolve, reject) => {
    const [bin, ...args] = command;
    if (!bin) throw new Error("Empty command");

    const child = spawn(bin, args, {
      cwd,
      stdio: ["ignore", "ignore", "pipe"],
      env: { ...process.env, CI: "1" },
    });

    let stderr = "";
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else {
        reject(
          new Error(
            `${command.join(" ")} exited with ${code}${stderr ? `:\n${stderr.trim()}` : ""}`,
          ),
        );
      }
    });
  });
}

async function listFiles(dir: string, root = dir): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(
    entries.map(async (entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        return entry.name === "node_modules" ? [] : listFiles(full, root);
      }
      return [path.relative(root, full)];
    }),
  );
  return files.flat();
}

// Levels the throwaway project sits below its temporary directory, so paths
// like `../../packages/ui` in its config stay inside that directory.
const NESTING = 8;

// Runs the real shadcn CLI against a throwaway copy of the project's config, so
// the files match what `shadcn add` writes here: same aliases, transforms and paths.
export async function renderVersion(project: Project, itemUrl: string) {
  const root = await mkdtemp(path.join(tmpdir(), "diagramcn-"));
  const dir = path.join(root, ...Array<string>(NESTING).fill("_"));

  try {
    await mkdir(dir, { recursive: true });
    for (const file of project.configFiles) {
      const source = path.join(project.cwd, file);
      if (!(await exists(source))) continue;
      const target = path.join(dir, file);
      if (path.relative(root, target).startsWith("..")) {
        throw new Error(`${file} is too far outside the project to sync`);
      }
      await mkdir(path.dirname(target), { recursive: true });
      await cp(source, target);
    }
    for (const layoutDir of project.layoutDirs) {
      await mkdir(path.join(dir, layoutDir), { recursive: true });
    }

    const copied = new Set(await listFiles(root));

    await run(
      [...project.dlx, "shadcn@latest", "add", itemUrl, "--yes", "--overwrite"],
      dir,
    );

    const files = new Map<string, string>();
    for (const file of await listFiles(root)) {
      if (copied.has(file)) continue;
      const full = path.join(root, file);
      const relative = path.relative(dir, full);
      if (relative.startsWith("..")) {
        throw new Error(
          `This project's config puts ${relative} outside of it. Run sync in the package that holds the component, e.g. --cwd packages/ui.`,
        );
      }
      files.set(relative, await readFile(full, "utf8"));
    }
    return files;
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}
