/**
 * The contract's Adminium: the BUILT server of an Adminium checkout (`ADMINIUM_REPO`), booted by its own e2e script on one
 * engine, and this repo's `manifest.json` and sample packed as an operator uploads them. Everything is spoken over HTTP,
 * as the dashboard and the studio's screens speak it: nothing reaches into the server's modules. Tests only.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { bundle, fetchablePorts, type Bundle as Packed, type ContractEngine } from "@adminiumjs/app-kit/testing";

export { until } from "@adminiumjs/app-kit/testing";
export type Engine = ContractEngine;

const REPO = fileURLToPath(new URL("../..", import.meta.url));

export const ADMINIUM_REPO = process.env["ADMINIUM_REPO"] ?? "";
const E2E_SERVER = join(ADMINIUM_REPO, "apps", "e2e", "scripts", "e2e-server.mjs");

/** Why the contract cannot run here, or null when it can. */
export function missing(): string | null {
  if (ADMINIUM_REPO === "") return "ADMINIUM_REPO is not set";
  if (!existsSync(join(ADMINIUM_REPO, "apps", "server", "dist", "app.js"))) return `no built server in ${ADMINIUM_REPO} (pnpm turbo run build --filter=@adminium/e2e...)`;
  if (!existsSync(join(ADMINIUM_REPO, "apps", "dashboard", "dist", "index.html"))) return `no built dashboard in ${ADMINIUM_REPO}`;
  if (!existsSync(E2E_SERVER)) return `no e2e server script in ${ADMINIUM_REPO}`;
  return null;
}

/** The engines this run can reach: SQLite always, the others with their URLs. `CONTRACT_ENGINES=postgres` runs only those. */
const ONLY = (process.env["CONTRACT_ENGINES"] ?? "").split(",").filter((x) => x !== "");
const wanted = (engine: Engine) => ONLY.length === 0 || ONLY.includes(engine);
export const ENGINES: [Engine, boolean][] = [
  ["sqlite", wanted("sqlite")],
  ["postgres", wanted("postgres") && (process.env["TEST_POSTGRES_URL"] ?? "") !== ""],
  ["mysql", wanted("mysql") && (process.env["TEST_MYSQL_URL"] ?? "") !== ""],
];

/** The Adminium release of the checkout the contract boots. */
export function serverVersion(): string {
  return (JSON.parse(readFileSync(join(ADMINIUM_REPO, "apps", "server", "package.json"), "utf8")) as { version: string }).version;
}

export type Bundle = Packed & { key: string; version: string };

/** The release a checkout becomes, where it is built before its number moved: the app's floor is then this too. */
const RELEASE = process.env["CONTRACT_ENGINE_RELEASE"];

// ── add-ons, packed from a checkout as their release packs them ─────────────
/** One or more checkouts of the add-ons (`a:b`): each package is taken from the first that has it built. */
const ADD_ON_REPOS = (process.env["ADD_ONS_REPO"] ?? "").split(":").filter((x) => x !== "");
const addOnDir = (key: string): string | null =>
  ADD_ON_REPOS.map((repo) => join(repo, "packages", key)).find((dir) => {
    if (!existsSync(join(dir, "manifest.json")) || !existsSync(join(dir, "dist"))) return false;
    const slots = (JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")) as { addOn?: { slots?: { client?: string }[] } }).addOn?.slots ?? [];
    return [...slots.map((x) => x.client), ...(existsSync(join(dir, "src", "server.ts")) ? ["dist/server.js"] : [])].every((file) => file === undefined || existsSync(join(dir, file)));
  }) ?? null;
/** Why the checks that need these add-ons cannot run, or null. */
export function missingAddOns(...keys: string[]): string | null {
  const absent = keys.filter((key) => addOnDir(key) === null);
  return absent.length === 0 ? null : `ADD_ONS_REPO has no built ${absent.join(", ")}`;
}
/** An add-on at the version this app asks for: a checkout carries the release's code before its number. */
export function addOnBundle(key: string): Bundle {
  const dir = addOnDir(key)!;
  const app = JSON.parse(readFileSync(join(REPO, "manifest.json"), "utf8")) as { addOns: { suggests: { key: string; range: string }[] } };
  const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as Record<string, unknown> & { name: string; version: string; files: string[] };
  const version = app.addOns.suggests.find((x) => x.key === key)?.range.replace(/^\D+/, "") ?? pkg.version;
  const files: Record<string, Buffer> = {};
  const add = (path: string): void => {
    const at = join(dir, path);
    if (!existsSync(at)) return;
    if (statSync(at).isDirectory()) for (const name of readdirSync(at)) add(join(path, name));
    else files[relative(dir, at)] = readFileSync(at);
  };
  pkg.files.forEach(add);
  const { devDependencies: _dev, scripts: _scripts, ...shipped } = pkg;
  files["package.json"] = Buffer.from(JSON.stringify({ ...shipped, name: pkg.name.replace(/^@adminium\//, "@adminiumjs/"), version }));
  files["manifest.json"] = Buffer.from(JSON.stringify({ ...(JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")) as object), version }));
  return { ...bundle(files), key, version };
}

/**
 * This repo's app: its manifest, its words, its sample and a stand-in page for each side; `version` packs it as a later one, and
 * `edit` changes the manifest first (a forged entry the install must refuse).
 */
export function appBundle(options: { version?: string; edit?: (manifest: Record<string, unknown>) => void } = {}): Bundle {
  // `CONTRACT_MANIFEST` names another file: the same app for an Adminium that does not know every word of it yet.
  const manifest = JSON.parse(readFileSync(process.env["CONTRACT_MANIFEST"] ?? join(REPO, "manifest.json"), "utf8")) as { key: string; version: string; sampleData?: { file: string } };
  if (RELEASE !== undefined) (manifest as unknown as { compatibility: { minAdminiumVersion: string } }).compatibility.minAdminiumVersion = RELEASE;
  options.edit?.(manifest as unknown as Record<string, unknown>);
  const version = options.version ?? manifest.version;
  const files: Record<string, Buffer> = {
    "package.json": Buffer.from(JSON.stringify({ name: `@adminiumjs/app-${manifest.key}`, version })),
    "manifest.json": Buffer.from(`${JSON.stringify({ ...manifest, version }, null, 2)}\n`),
    "staff/index.html": Buffer.from('<!doctype html><html><body data-app="fitness-staff"></body></html>'),
    "customer/index.html": Buffer.from('<!doctype html><html><body data-app="fitness-customer"></body></html>'),
    // Adminium reads which skins fit from the file beside the page.
    "customer/skin-contract.json": readFileSync(join(REPO, "public", "skin-contract.json")),
  };
  // The words, as `adminium-app publish` packs them: what an owner can change in Adminium's Translations.
  for (const path of readdirSync(join(REPO, "translations"), { recursive: true, encoding: "utf8" })) {
    if (path.endsWith(".json")) files[`translations/${path.split(sep).join("/")}`] = readFileSync(join(REPO, "translations", path));
  }
  if (manifest.sampleData !== undefined) files[manifest.sampleData.file] = readFileSync(join(REPO, manifest.sampleData.file));
  return { ...bundle(files), key: manifest.key, version };
}

/** The example skin as a studio uploads its own; `edit` changes `skin.json` first, and `key` names it another's. */
export function skinBundle(options: { key?: string; edit?: (skin: { slots: Record<string, { c: unknown[] }> }) => void } = {}): Bundle {
  const at = join(REPO, "skins", "harbour");
  const manifest = JSON.parse(readFileSync(join(at, "manifest.json"), "utf8")) as { key: string; version: string; addOn: { skin: { assets: string[] } } };
  manifest.key = options.key ?? manifest.key;
  const skin = JSON.parse(readFileSync(join(at, "skin.json"), "utf8")) as { slots: Record<string, { c: unknown[] }> };
  options.edit?.(skin);
  const files = Object.fromEntries(manifest.addOn.skin.assets.map((path) => [path, readFileSync(join(at, path))]));
  return { ...bundle({ ...files, "manifest.json": Buffer.from(JSON.stringify(manifest)), "skin.json": Buffer.from(JSON.stringify(skin)) }), key: manifest.key, version: manifest.version };
}

export interface Server {
  base: string;
  /** The e2e server's mail sink: `GET ${sink}/messages` lists what Adminium sent. */
  sink: string;
  log(): string;
  /** Set the server's clock to `at` (epoch ms); it runs on from there. */
  setClock(at: number): Promise<void>;
  stop(): Promise<void>;
}

/** Boot the built Adminium on one engine; resolves once it serves. It takes four ports from `port`. */
export async function boot(engine: Engine, port: number, database: string, extraEnv: Record<string, string> = {}): Promise<Server> {
  fetchablePorts(port, 4, `the ${engine} server`);
  const clockFile = join(tmpdir(), `fitness-contract-clock-${String(port)}`);
  const preload = (file: string) => `--import=${new URL(`./${file}`, import.meta.url).href}`;
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    // Packed from a checkout, an add-on has no catalogue to vouch for its bytes: a developer's server runs it by name.
    ADMINIUM_ADD_ON_DEV_TRUST: "offers,forms,holiday-calendars,earnings",
    CONTRACT_CLOCK_FILE: clockFile,
    NODE_OPTIONS: [process.env["NODE_OPTIONS"] ?? "", ...(extraEnv["CONTRACT_NOW"] === undefined ? [] : [preload("clock.mjs")]), ...(RELEASE === undefined ? [] : [preload("engine-release.mjs")])].join(" ").trim(),
    ...extraEnv,
    NODE_ENV: "test",
    E2E_ENGINE: engine,
    E2E_PORT: String(port),
    E2E_SMTP_PORT: String(port + 1),
    E2E_SINK_PORT: String(port + 2),
    E2E_FAKE_LLM_PORT: String(port + 3),
    E2E_DATABASE: database,
  };
  const child: ChildProcess = spawn(process.execPath, [E2E_SERVER], { cwd: join(ADMINIUM_REPO, "apps", "e2e"), env, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  child.stdout?.on("data", (chunk: Buffer) => (log += chunk.toString()));
  child.stderr?.on("data", (chunk: Buffer) => (log += chunk.toString()));
  const base = `http://127.0.0.1:${String(port)}`;
  const deadline = Date.now() + 180_000;
  for (;;) {
    if (child.exitCode !== null) throw new Error(`the ${engine} server exited:\n${log.slice(-4000)}`);
    try {
      if ((await fetch(`${base}/api/v1/healthz`)).ok) break;
    } catch {
      // not listening yet
    }
    if (Date.now() > deadline) {
      child.kill("SIGKILL");
      throw new Error(`the ${engine} server never answered:\n${log.slice(-4000)}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return {
    base,
    sink: `http://127.0.0.1:${String(port + 2)}`,
    log: () => log,
    setClock: async (at) => {
      const turn = randomUUID();
      writeFileSync(clockFile, `${String(at)} runs ${turn}`);
      child.kill("SIGUSR2");
      const giveUpAt = Date.now() + 30_000;
      for (;;) {
        if (existsSync(`${clockFile}.done`) && readFileSync(`${clockFile}.done`, "utf8") === turn) return;
        if (Date.now() > giveUpAt) throw new Error(`the ${engine} server did not take the new clock`);
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
    },
    stop: () =>
      new Promise<void>((resolve) => {
        // `CONTRACT_LOG` names a file for what the server said.
        if (process.env["CONTRACT_LOG"] !== undefined) writeFileSync(process.env["CONTRACT_LOG"], log);
        if (child.exitCode !== null) return resolve();
        child.once("exit", () => resolve());
        child.kill("SIGTERM");
        setTimeout(() => child.kill("SIGKILL"), 5_000);
      }),
  };
}

export interface Reply<T = unknown> {
  status: number;
  body: T;
  code: string | undefined;
  details: Record<string, unknown>;
}

/** A caller: the operator (a session cookie) or a stranger's browser. */
export class Caller {
  private cookie = "";
  private csrf = "";
  readonly base: string;
  private readonly headers: Record<string, string>;
  constructor(base: string, headers: Record<string, string> = {}) {
    this.base = base;
    this.headers = headers;
  }

  async send<T = unknown>(method: string, path: string, body?: unknown): Promise<Reply<T>> {
    for (let attempt = 0; ; attempt += 1) {
      const res = await fetch(`${this.base}${path}`, {
        method,
        headers: {
          ...this.headers,
          ...(this.cookie === "" ? {} : { cookie: this.cookie }),
          ...(this.csrf === "" || method === "GET" ? {} : { "x-adminium-csrf": this.csrf }),
          ...(body === undefined ? {} : Buffer.isBuffer(body) ? { "content-type": "application/octet-stream" } : { "content-type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: Buffer.isBuffer(body) ? new Uint8Array(body) : JSON.stringify(body) }),
      });
      const set = res.headers.getSetCookie?.() ?? [];
      if (set.length > 0) this.cookie = set.map((c) => c.split(";")[0]).join("; ");
      if (res.status === 429 && attempt < 6) {
        const said = /in (\d+) seconds?/.exec(await res.clone().text())?.[1];
        await new Promise((resolve) => setTimeout(resolve, said === undefined ? 5_000 : (Number(said) + 1) * 1_000));
        continue;
      }
      const text = await res.text();
      let parsed: unknown = text;
      try {
        parsed = text === "" ? null : JSON.parse(text);
      } catch {
        // not JSON
      }
      const error = (parsed as { error?: { code?: string; details?: Record<string, unknown> } } | null)?.error;
      return { status: res.status, body: parsed as T, code: error?.code, details: error?.details ?? {} };
    }
  }

  async signIn(email: string, password: string): Promise<void> {
    ok(await this.post("/api/v1/auth/login", { email, password }));
    this.csrf = ok(await this.get<{ data: { csrfToken: string } }>("/api/v1/bootstrap")).data.csrfToken;
  }

  /** Sign in as a member of staff whose roles open only the app's own screens: their CSRF token comes with the staff surface's config, not the dashboard's bootstrap. */
  async signInToScreens(email: string, password: string, app = "fitness"): Promise<void> {
    ok(await this.post("/api/v1/auth/login", { email, password }));
    this.csrf = ok(await this.get<{ csrfToken: string }>(`/apps/${app}/staff/surface-config.json`)).csrfToken;
  }

  /** Set up a second factor, as the staff side sends a person to: until then their role grants nothing but the app's screens. */
  async setUpSecondFactor(password: string, at = Date.now()): Promise<string> {
    const { secret } = ok(await this.post<{ data: { secret: string } }>("/api/v1/auth/2fa/enroll", { password })).data;
    ok(await this.post("/api/v1/auth/2fa/activate", { code: totp(secret, at) }));
    return secret;
  }

  /** What a browser signed in as this caller sends with a request: its session cookie, and its CSRF token on a write. */
  sessionHeaders(method = "GET"): Record<string, string> {
    return { ...(this.cookie === "" ? {} : { cookie: this.cookie }), ...(this.csrf === "" || method.toUpperCase() === "GET" ? {} : { "x-adminium-csrf": this.csrf }) };
  }

  /** A `fetch` that goes to this server as this caller, for a same-origin client (the staff port's session transport). */
  fetcher(): typeof fetch {
    return (async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const headers = new Headers(init.headers);
      for (const [k, v] of Object.entries(this.headers)) headers.set(k, v);
      if (this.cookie !== "") headers.set("cookie", this.cookie);
      const res = await fetch(url.startsWith("/") ? `${this.base}${url}` : url, { ...init, headers });
      const set = res.headers.getSetCookie?.() ?? [];
      if (set.length > 0) this.cookie = set.map((c) => c.split(";")[0]).join("; ");
      return res;
    }) as typeof fetch;
  }

  get = <T = unknown>(path: string) => this.send<T>("GET", path);
  post = <T = unknown>(path: string, body?: unknown) => this.send<T>("POST", path, body ?? {});
  patch = <T = unknown>(path: string, body: unknown) => this.send<T>("PATCH", path, body);
  put = <T = unknown>(path: string, body: unknown) => this.send<T>("PUT", path, body);
  delete = <T = unknown>(path: string) => this.send<T>("DELETE", path);
}

/** Expect a status, and hand back the body. */
export function ok<T>(reply: Reply<T>, status = 200): T {
  if (reply.status !== status) throw new Error(`expected ${String(status)}, got ${String(reply.status)}: ${JSON.stringify(reply.body).slice(0, 1500)}`);
  return reply.body;
}

/** RFC 4648 base32, as an authenticator app reads a secret. */
function base32(text: string): Buffer {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const ch of text.replace(/=+$/, "").toUpperCase()) bits += alphabet.indexOf(ch).toString(2).padStart(5, "0");
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

/** The six-digit code an authenticator shows now (RFC 6238: SHA-1, 30 seconds), as Adminium checks it. */
export function totp(secret: string, at = Date.now()): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
  const mac = createHmac("sha1", base32(secret)).update(counter).digest();
  const offset = mac[mac.length - 1]! & 0x0f;
  const n = (mac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return String(n).padStart(6, "0");
}
