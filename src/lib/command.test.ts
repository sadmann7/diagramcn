import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { getShellArgument } from "@/lib/command";

describe("getShellArgument", () => {
  test("leaves names, packages and plain URLs alone", () => {
    for (const value of [
      "button",
      "@acme/button",
      "react@19.0.0",
      "https://example.com/r/button.json",
    ]) {
      assert.equal(getShellArgument(value), value);
    }
  });

  test("quotes values a shell would act on", () => {
    assert.equal(
      getShellArgument("https://example.com/r?name=a&v=2"),
      "'https://example.com/r?name=a&v=2'",
    );
    assert.equal(getShellArgument("$(id)"), "'$(id)'");
    assert.equal(getShellArgument("a; rm -rf ~"), "'a; rm -rf ~'");
    assert.equal(getShellArgument("it's"), "'it'\\''s'");
  });

  test("refuses values a package manager would read as options", () => {
    for (const value of ["--registry=https://evil.example/", "-y", ""]) {
      assert.equal(getShellArgument(value), null, value);
    }
  });
});
