import { createSync, pathsFor } from "./runtime.mjs"
import { reconcile } from "./storage.mjs"

const instance = Symbol.for("magpie.dora.sync.v1")

export default async function DoraPlugin() {
  if (!globalThis[instance]) {
    const sync = createSync(pathsFor(), reconcile)
    const timer = setInterval(sync, 1500)
    timer.unref()
    globalThis[instance] = timer
    // On disable or uninstall, Magpie restores the control file before stopping the host.
    process.once("exit", sync)
    sync()
  }
  return {}
}
