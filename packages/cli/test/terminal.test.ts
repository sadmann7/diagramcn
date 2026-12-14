import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { quoteArgument, stripControl } from "../src/terminal.js";

describe("stripControl", () => {
  test("drops escape sequences and keeps line breaks", () => {
    assert.equal(stripControl("a\u001b[2Jb\r\n\tc"), "a[2Jb\n\tc");
  });
});

describe("quoteArgument", () => {
  test("only quotes what a shell would act on", () => {
    assert.equal(quoteArgument("@radix-ui/react-slot"), "@radix-ui/react-slot");
    assert.equal(quoteArgument("zod@^4"), "'zod@^4'");
    assert.equal(quoteArgument("a;curl $(id)"), "'a;curl $(id)'");
    assert.equal(quoteArgument("it's"), "'it'\\''s'");
  });
});
