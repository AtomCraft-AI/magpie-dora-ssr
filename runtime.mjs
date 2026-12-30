import { readFileSync } from "node:fs"
import { homedir } from "node:os"
import { isAbsolute, join } from "node:path"
import { isDeepStrictEqual } from "node:util"
import { connect } from "./dora.agent.js"

export function pathsFor(home = homedir(), env = process.env, platform = process.platform) {
  let root
  if (platform === "win32") root = env.APPDATA || join(home, "AppData", "Roaming")
  if (platform === "darwin") root = join(home, "Library", "Application Support")
  if (platform === "linux") root = env.XDG_DATA_HOME || join(home, ".local", "share")
  if (!root || !isAbsolute(root)) throw new Error("Cannot locate the Dora desktop data folder")
  return {
    control: join(home, ".config", "magpie-dora", "connection.json"),
    database: join(root, "IppClub", "DoraSSR", "dora.db"),
  }
}

function decode(text) {
  if (text === null) return null
  const value = JSON.parse(text)
  if (isDeepStrictEqual(value, {})) return null
  const canonical = connect({ gateway: value, models: value?.models })
  if (!isDeepStrictEqual(value, canonical)) throw new Error("Invalid Dora connection")
  return canonical
}

export function createSync({ control, database }, reconcile, read = readFileSync, warn = console.error) {
  let applied
  let warning
  function report(message) {
    if (message && message !== warning) warn(message)
    warning = message
  }
  return function sync() {
    let text
    try {
      text = read(control, "utf8")
    } catch (error) {
      if (error.code !== "ENOENT") return report("Dora SSR: cannot read the Magpie connection file. Retrying.")
      text = null
    }
    if (applied === text) return
    let connection
    try {
      connection = decode(text)
    } catch {
      return report("Dora SSR: invalid Magpie connection file. Existing models are unchanged.")
    }
    try {
      const result = reconcile(database, connection)
      if (result.status === "waiting" && connection) {
        return report("Dora SSR: waiting for the database. Open LLM Config in the Dora Web IDE.")
      }
      applied = text
      report(result.conflicts ? "Dora SSR: kept conflicting or manually edited profiles. Check LLM Config." : "")
    } catch {
      report("Dora SSR: could not sync models. Check database access and Dora version. Retrying.")
    }
  }
}
