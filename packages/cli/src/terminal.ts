// Everything but tabs and newlines, so registry text can't move the cursor,
// recolor output or hide lines.
// oxlint-disable-next-line no-control-regex
const controlPattern = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g;

export function print(text: string) {
  console.log(stripControl(text));
}

export function stripControl(text: string) {
  return text.replace(controlPattern, "");
}

/** Quotes an argument for a printed command when a shell would act on it. */
export function quoteArgument(value: string) {
  return /^[\w@%+=:,./-]+$/.test(value)
    ? value
    : `'${value.replaceAll("'", "'\\''")}'`;
}
