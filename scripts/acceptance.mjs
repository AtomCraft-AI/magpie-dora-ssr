import assert from "node:assert/strict"
import { Database } from "bun:sqlite"
import { mkdtempSync, mkdirSync, existsSync, realpathSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { pathsFor } from "../runtime.mjs"
import { fixture, initializeDora } from "./fixture.mjs"

const exe = Bun.which(process.platform === "win32" ? "magpie.exe" : "magpie")
assert(exe, "Install the Magpie desktop CLI first")
const folder = dirname(realpathSync(exe))
for (const name of ["data", ".portable"]) {
  assert(!existsSync(join(folder, name)), "Use installed Magpie, not a portable profile")
}
const root = mkdtempSync(join(tmpdir(), "dora-acceptance-"))
const pkg = resolve(process.argv[2] || join(import.meta.dir, ".."))
const { server, calls } = fixture()
const probe = Bun.listen({ hostname: "127.0.0.1", port: 0, socket: { data() {} } })
const addr = "127.0.0.1:" + probe.port
probe.stop()
const env = {
  ...process.env, HOME: root, USERPROFILE: root,
  APPDATA: join(root, "AppData", "Roaming"), LOCALAPPDATA: join(root, "AppData", "Local"),
  XDG_DATA_HOME: join(root, ".local", "share"), XDG_STATE_HOME: join(root, ".state"),
  XDG_CONFIG_HOME: join(root, ".config"), XDG_CACHE_HOME: join(root, ".cache"),
  MAGPIE_BUN: process.execPath, MAGPIE_ADDR: addr, MAGPIE_TEST_SANDBOX: root,
  MAGPIE_NO_ACCOUNTS: "1", MAGPIE_NO_KEYCHAIN: "1", MAGPIE_NO_HANDOVER: "1",
  MAGPIE_NO_INSTALL: "1", MAGPIE_NO_SHORTCUT: "1", MAGPIE_NO_STATS: "1",
}
const opts = { cwd: root, env, stdin: "ignore", stderr: "ignore", stdout: "ignore", windowsHide: true }
async function run(...args) {
  const child = Bun.spawn([exe, ...args], { ...opts, cwd: pkg, timeout: 60000 })
  assert.equal(await child.exited, 0, "magpie " + args.join(" ") + " failed")
}
async function waitFor(what, condition) {
  const deadline = Date.now() + 30000
  while (!await condition()) {
    if (Date.now() > deadline) throw new Error("Timed out waiting for " + what)
    await Bun.sleep(200)
  }
}

const { database, control } = pathsFor(root, env)
const config = join(env.XDG_CONFIG_HOME, "magpie")
mkdirSync(config, { recursive: true })
mkdirSync(dirname(database), { recursive: true })
writeFileSync(join(config, "providers.json"), JSON.stringify({
  providers: [{ id: "fixture", name: "Fixture", key: "fixture-only",
    chat: "http://127.0.0.1:" + server.port + "/v1", models: ["cedar", "maple"] }],
}))
const db = new Database(database)
let service
try {
  initializeDora(db)
  db.exec("INSERT INTO LLMConfig(name,url,model,api_key) VALUES('Original','local','mine','fixture')")
  const rows = () => db.query("SELECT * FROM LLMConfig ORDER BY model").all()
  const original = rows()
  await run("plugin", "add", ".")
  await run("dora", "provider", "magpie")
  assert(existsSync(control), "Magpie did not write the sandbox connection")
  service = Bun.spawn([exe, "serve"], opts)
  const catalog = () => fetch("http://" + addr + "/v1/models", { signal: AbortSignal.timeout(5000) })
    .then(r => r.ok, () => false)
  await waitFor("Magpie gateway", catalog)
  await waitFor("Dora model list", () => rows().length === 3)
  for (const id of ["cedar", "maple"]) {
    const row = rows().find(r => r.name === "Magpie · fixture/" + id)
    assert(row, "Missing model " + id)
    assert.equal(row.url, "http://" + addr + "/v1/chat/completions")
    const res = await fetch(row.url, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(15000),
      headers: { "content-type": "application/json", authorization: "Bearer " + row.api_key },
      body: JSON.stringify({ model: row.model, messages: [{ role: "user", content: "test" }] }),
    })
    assert.equal(res.status, 200)
    assert((await res.json()).choices[0].message.content.endsWith(id + "."))
  }
  assert.deepEqual(calls, ["cedar", "maple"])
  await run("dora", "disconnect")
  await waitFor("disconnect", () => rows().length === 1)
  assert.deepEqual(rows(), original)
  await run("dora", "provider", "magpie")
  await waitFor("reconnect", () => rows().length === 3)
  await run("plugin", "off", pkg)
  await waitFor("catalog refresh", catalog)
  await waitFor("disable", () => rows().length === 1)
  assert.deepEqual(rows(), original)
  console.log("PASS · Magpie installation, two routed requests, disconnect, reconnect and disable")
} finally {
  service?.kill()
  if (service) await service.exited
  server.stop(true)
  db.close()
}
