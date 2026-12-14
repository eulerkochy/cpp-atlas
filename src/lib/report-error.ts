/** Where "Report an error" links open: a prefilled issue on the public repository. */
const ISSUES_NEW = "https://github.com/eulerkochy/cpp-atlas/issues/new";

/**
 * A new-issue URL naming the page and item being reported. `path` is a site
 * path ("/quiz#trap-x"); only it and the label go into the URL, nothing
 * about the reader.
 */
export function reportErrorHref(label: string, path: string): string {
  const params = new URLSearchParams({
    title: `Error in ${label}`,
    labels: "content-error",
    body: [
      `Page: https://cppatlas.com${path}`,
      "",
      "What is wrong:",
      "",
      "What it should say (with a standard clause or compiler output if you have one):",
      "",
    ].join("\n"),
  });
  return `${ISSUES_NEW}?${params.toString()}`;
}
