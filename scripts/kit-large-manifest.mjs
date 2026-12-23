// SPDX-License-Identifier: MIT
/**
 * Runs after an install, for the release only. The app kit at 0.4.14 reads the last released package through a program's
 * output and takes 1 MiB of it at most; this app's manifest is larger, so `adminium-app publish` stopped with ENOBUFS.
 * It gives that read 64 MiB. Nothing of it is in the app. Any other version of the kit is left alone: remove this file
 * and the `postinstall` line when the kit is raised.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const kit = new URL("../node_modules/@adminiumjs/app-kit/", import.meta.url);
const file = new URL("dist/cli/io.js", kit);
if (existsSync(file) && JSON.parse(readFileSync(new URL("package.json", kit), "utf8")).version === "0.4.14") {
  const [from, to] = ["encoding: 'utf8', stdio: 'pipe' }", "encoding: 'utf8', stdio: 'pipe', maxBuffer: 67108864 }"];
  const code = readFileSync(file, "utf8");
  if (code.includes(from)) writeFileSync(file, code.replace(from, to));
}
