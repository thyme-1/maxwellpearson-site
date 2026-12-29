// Adds a fingerprint of each file's contents to its link, like styles.css?v=1a2b3c4d, so browsers
// never pair a new page with an old saved stylesheet.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

for (const [page, files] of [["index.html", ["css/styles.css", "js/main.js", "assets/favicon.svg"]], ["projects/index.html", ["css/styles.css", "assets/favicon.svg"]]]) {
  let html = readFileSync(page, "utf8");
  for (const file of files) {
    const version = createHash("sha256").update(readFileSync(file)).digest("hex").slice(0, 8);
    const link = new RegExp(`"((?:\\.\\./)?)${file.replaceAll(".", "\\.")}(\\?v=\\w+)?"`, "g");
    if (!link.test(html)) throw new Error(`${page} has no link to ${file}`);
    html = html.replace(link, `"$1${file}?v=${version}"`);
  }
  writeFileSync(page, html);
}
