/**
 * `npm run sample`: write everything made from the manifest and the sample builder.
 *
 *   seeds/fitness-studio.sample.json   the bundle an operator adds from Adminium
 *   db/schema.sql, db/seed.sql         the same tables and rows as PostgreSQL files
 *
 * `src/data/sample.test.ts` fails when one is out of date.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { buildSample, SAMPLE_FILE } from "../src/data/sample.ts";
import { schemaSql, seedSql, type ManifestTables } from "../src/data/sample-sql.ts";

const root = join(import.meta.dirname, "..");
const manifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8")) as ManifestTables;
const bundle = buildSample();
mkdirSync(join(root, "seeds"), { recursive: true });
writeFileSync(join(root, SAMPLE_FILE), `${JSON.stringify(bundle)}\n`);
writeFileSync(join(root, "db", "schema.sql"), schemaSql(manifest));
writeFileSync(join(root, "db", "seed.sql"), seedSql(bundle, manifest));
console.info(`wrote ${SAMPLE_FILE}: ${String(bundle.tables.length)} tables, ${String(bundle.tables.reduce((n, t) => n + t.rows.length, 0))} rows`);
