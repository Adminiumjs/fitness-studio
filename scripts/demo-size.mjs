/**
 * What the demo costs a visitor of the website, gzipped: the first look (the page, what it links, and every script those
 * import at once, with the demo's own start), held to a limit so it never grows unnoticed. The other screens and
 * languages load when they are opened.
 *
 *   node scripts/demo-size.mjs [folder] [limit in KiB]
 */
import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { gzipSync } from "node:zlib";

const [folder = "dist", limit = "400"] = process.argv.slice(2);
const assets = join(folder, "assets");
const files = readdirSync(assets);
const seen = new Set();
const take = (name) => {
  if (seen.has(name) || !files.includes(name)) return;
  seen.add(name);
  if (!name.endsWith(".js")) return;
  for (const [, to] of readFileSync(join(assets, name), "utf8").matchAll(/(?:from|import)\s*"\.\/([^"]+\.js)"/g)) take(to);
};
const page = readFileSync(join(folder, "index.html"), "utf8");
for (const [, to] of page.matchAll(/(?:src|href)="[^"]*\/assets\/([^"]+)"/g)) take(basename(to));
for (const name of files) if (/^(boot|bridge|MemberApp|CustomerApp|member|MyClasses)-.*\.(js|css)$/.test(name)) take(name);
const kib = (names) => names.reduce((n, name) => n + gzipSync(readFileSync(join(assets, name))).length, 0) / 1024;
const first = kib([...seen]);
const whole = kib(files.filter((f) => /\.(js|css)$/.test(f)));
console.log(`the demo: ${first.toFixed(0)} KiB for the first look (limit ${limit}), ${whole.toFixed(0)} KiB with every screen and language`);
if (first > Number(limit)) {
  console.error("the demo is over its limit: load what the first look does not need when it is opened");
  process.exit(1);
}
