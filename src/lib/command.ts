export const packageManagers = ["pnpm", "npm", "yarn", "bun"] as const;

export function parseRegistryCommand(command: string): string | null {
  const item = command
    .trim()
    .split(/\s+/)
    .filter(
      (arg) => !["-y", "--yes", "-o", "--overwrite", "--bun"].includes(arg),
    )
    .join(" ")
    .replace(
      /^(?:npx|pnpm dlx|yarn dlx|bunx|bun x) shadcn(?:-ui)?(?:@\S+)? (?:add|init(?= ["']?https:\/\/)) /,
      "",
    )
    .replace(/^(["'])(.+)\1$/, "$2");

  if (/^[a-z0-9][a-z0-9-]*$/.test(item)) {
    return `https://ui.shadcn.com/r/styles/default/${item}.json`;
  }

  if (!/^https:\/\/[^\s"']+$/i.test(item)) return null;
  if (!URL.canParse(item)) return null;
  const url = new URL(item);
  return url.username || url.password ? null : item;
}

export function getShellArgument(value: string) {
  // Quoting can't stop a package manager reading a leading dash as an option.
  if (!value || value.startsWith("-")) return null;
  return /^[\w@%+=:,./-]+$/.test(value)
    ? value
    : `'${value.replaceAll("'", "'\\''")}'`;
}

export function getPackageManagerCommands(packageManager: string) {
  switch (packageManager) {
    case "npm":
      return {
        install: "npm install",
        dlx: "npx",
      };
    case "yarn":
      return {
        install: "yarn add",
        dlx: "yarn dlx",
      };
    case "bun":
      return {
        install: "bun add",
        dlx: "bun x",
      };
    default:
      return {
        install: "pnpm add",
        dlx: "pnpm dlx",
      };
  }
}

export function getIsPackageManagerCommand(
  content: string | null | undefined,
): boolean {
  if (!content) return false;
  const words = content.toLowerCase().split(" ");

  const startsWithPackageManager = packageManagers.some(
    (pm) => words[0] === pm,
  );

  const packageManagerCommands = [
    "add",
    "install",
    "remove",
    "rm",
    "uninstall",
    "update",
    "upgrade",
    "link",
    "unlink",
    "audit",
    "dlx",
    "create",
    "exec",
    "nx",
  ] as const;

  return (
    packageManagerCommands.some((cmd) => words.includes(cmd)) ||
    startsWithPackageManager
  );
}
