import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { getShellArgument, parseRegistryCommand } from "@/lib/command";

void describe("parseRegistryCommand", () => {
  void test("resolves names with or without a versioned add command", () => {
    for (const input of [
      "button",
      "npx shadcn add button",
      "npx shadcn@latest add button",
      "npx shadcn@latest add button --overwrite",
      "npx --yes shadcn-ui@latest add -y button",
      "pnpm dlx shadcn@4.0.0 add button",
      "yarn dlx shadcn add button",
      "bunx shadcn add button",
      "bunx --bun shadcn@latest add button",
      "bun x shadcn add button",
    ]) {
      assert.equal(
        parseRegistryCommand(input),
        "https://ui.shadcn.com/r/styles/default/button.json",
        input,
      );
    }
  });

  void test("keeps the registry and style from a URL", () => {
    const url = "https://example.com/r/base-nova/number-field.json";
    assert.equal(parseRegistryCommand(url), url);
    assert.equal(parseRegistryCommand(`npx shadcn add "${url}"`), url);
    assert.equal(parseRegistryCommand(`npx shadcn add -y ${url} -o`), url);
    assert.equal(parseRegistryCommand(`npx shadcn@latest init ${url}`), url);
    assert.equal(
      parseRegistryCommand(`bunx --bun shadcn@latest add ${url}`),
      url,
    );
  });

  void test("rejects inputs that don't identify a single item", () => {
    for (const input of [
      "@acme/button",
      "npx shadcn add @acme/button",
      "npx shadcn add button card",
      "npx shadcn add button --style nova",
      "npx shadcn add ../button",
      "https://",
      "http://example.com/r/button.json",
      "not a command",
    ]) {
      assert.equal(parseRegistryCommand(input), null, input);
    }
  });
});

void describe("getShellArgument", () => {
  void test("leaves names, packages and plain URLs alone", () => {
    for (const value of [
      "button",
      "@acme/button",
      "react@19.0.0",
      "https://example.com/r/button.json",
    ]) {
      assert.equal(getShellArgument(value), value);
    }
  });

  void test("quotes values a shell would act on", () => {
    assert.equal(
      getShellArgument("https://example.com/r?name=a&v=2"),
      "'https://example.com/r?name=a&v=2'",
    );
    assert.equal(getShellArgument("$(id)"), "'$(id)'");
    assert.equal(getShellArgument("a; rm -rf ~"), "'a; rm -rf ~'");
    assert.equal(getShellArgument("it's"), "'it'\\''s'");
  });

  void test("refuses values a package manager would read as options", () => {
    for (const value of ["--registry=https://evil.example/", "-y", ""]) {
      assert.equal(getShellArgument(value), null, value);
    }
  });
});
