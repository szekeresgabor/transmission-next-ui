import { execFileSync } from "node:child_process"
import { existsSync } from "node:fs"
import { homedir } from "node:os"
import { join, resolve } from "node:path"
import { setTimeout as wait } from "node:timers/promises"
import { parseArgs } from "node:util"
import { installation, inspectBuild } from "./web-install.mjs"

const id = "org.m0k.transmission"
const command = (program, args) => execFileSync(program, args, {
  encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 10000,
}).trim()
function optional(program, args) {
  try {
    return command(program, args)
  } catch {
    return ""
  }
}

function application(path) {
  const candidates = path ? [resolve(path)] : [
    "/Applications/Transmission.app", join(homedir(), "Applications/Transmission.app"),
    ...optional("/usr/bin/mdfind", ["kMDItemCFBundleIdentifier == '" + id + "'"]).split("\n").filter(Boolean),
  ]
  for (const app of candidates) {
    const plist = join(app, "Contents/Info.plist")
    const field = key => optional("/usr/bin/plutil", ["-extract", key, "raw", "-o", "-", plist])
    if (field("CFBundleIdentifier") === id && existsSync(join(app, "Contents/MacOS/Transmission"))) {
      const embedded = field("TNUIWebSHA256")
        ? inspectBuild(join(app, "Contents/Resources/public_html"))
        : null
      return { app, version: field("CFBundleShortVersionString"), embedded }
    }
  }
  throw new Error("Cannot locate Transmission. Use --app /path/to/Transmission.app.")
}

async function restart(app) {
  // Ask the selected running app to quit normally. Never force-quit a transfer.
  const query = quit => command("/usr/bin/osascript", ["-l", "JavaScript", "-e", `
    ObjC.import('AppKit')
    function run(argv) {
      const running = $.NSRunningApplication.runningApplicationsWithBundleIdentifier('${id}')
      const count = Number(String(running.count))
      if (count === 0) return "stopped"
      const app = running.objectAtIndex(0)
      if (count !== 1 || ObjC.unwrap(app.bundleURL.path) !== argv[0]) return "conflict"
      if (argv[1] === "quit" && !app.terminate) return "denied"
      return "running"
    }`, app, quit ? "quit" : "poll"])
  let result = query(true)
  for (let i = 0; i < 90 && result === "running"; i++) {
    await wait(500)
    result = query(false)
  }
  if (result !== "stopped") throw new Error("Could not quit the selected app safely. Close it and retry.")
  command("/usr/bin/open", ["-g", app])
  await wait(2000)
}

async function checkServer(base, active, previous, action, restarted) {
  const request = (path, options) => fetch(base + path, {
    signal: AbortSignal.timeout(4000), redirect: "error", cache: "no-store", ...options,
  })
  let web
  try {
    web = await request("web/index.html?check=" + Date.now())
  } catch {
    if (restarted || action === "update") throw new Error("Cannot verify the local Transmission server.")
    return "Not verified. Start Transmission and check Remote Access, then run ./status.sh."
  }
  if ([401, 403].includes(web.status)) {
    return "Verification restricted by authentication or access rules. Check the UI in an authorized browser."
  }
  if (!web.ok) throw new Error("Web verification failed (HTTP " + web.status + ").")
  const html = await web.text()
  if ((active && html !== active.html) || (!active && previous && html === previous.html)) {
    if (!restarted && (!previous || !active)) return "Restart Transmission to switch the web root, then run ./status.sh."
    throw new Error("The running server did not return the expected frontend.")
  }
  console.log(active ? "Verified the installed frontend." : "The default web interface responded.")
  try {
    const headers = { "Content-Type": "application/json" }
    const post = data => request("rpc", { method: "POST", headers, body: JSON.stringify(data) })
    const session = { method: "session-get", arguments: { fields: ["version", "rpc-version"] } }
    let rpc = await post(session)
    if (rpc.status === 409) {
      const token = rpc.headers.get("X-Transmission-Session-Id")
      if (!token) throw new Error()
      headers["X-Transmission-Session-Id"] = token
      rpc = await post(session)
    }
    if (!rpc.ok) throw new Error()
    const result = await rpc.json()
    if (result.result !== "success") throw new Error()
    console.log("Session RPC verified.")
    if (!active) return
    const groups = await post({ jsonrpc: "2.0", id: 1, method: "macos_groups", params: { action: "get" } })
    const body = await groups.json()
    if (groups.ok && body.id === 1 && Array.isArray(body.result?.groups) &&
        Array.isArray(body.result.assignments) && typeof body.result.revision === "string") {
      console.log("Native Groups RPC verified.")
    } else {
      console.log("Native Groups unavailable. Standard Transmission controls remain available.")
    }
  } catch {
    return "RPC verification incomplete. Check authentication and access in Transmission."
  }
}

async function main() {
  const action = process.argv[2]
  const { values } = parseArgs({ args: process.argv.slice(3), options: {
    app: { type: "string" }, port: { type: "string" }, "dry-run": { type: "boolean" },
    verbose: { type: "boolean" }, help: { type: "boolean" }, restart: { type: "boolean" },
  } })
  if (!["install", "update", "status", "uninstall"].includes(action)) throw new Error("Unknown operation.")
  if (values.help) {
    console.log("Usage: ./" + action + ".sh [--app PATH] [--port NUMBER] [--dry-run] [--verbose] [--help]" +
      (action === "status" ? "" : " [--restart]"))
    console.log("Manage the current user's web UI. Dry runs skip writes and network checks.")
    console.log("Use --restart to quit and reopen Transmission normally. Backups are retained.")
    return
  }
  if (process.platform !== "darwin" || process.getuid() === 0) throw new Error("Run as a regular macOS user.")
  if (action === "status" && values.restart) throw new Error("Status is read-only.")
  const { app, version, embedded } = application(values.app)
  const port = values.port ?? (optional("/usr/bin/defaults", ["read", id, "RPCPort"]) || "9091")
  if (!/^\d{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535) throw new Error("Invalid port.")
  const base = "http://127.0.0.1:" + Number(port) + "/transmission/"
  console.log("Transmission " + version + " · " + base + "web/")
  const support = join(homedir(), "Library/Application Support")
  for (const variable of ["CLUTCH_HOME", "TRANSMISSION_WEB_HOME", "TRANSMISSION_HOME"]) {
    if (process.env[variable] || optional("/bin/launchctl", ["getenv", variable])) {
      throw new Error(variable + " overrides the standard install path. No changes were made.")
    }
  }
  const install = installation(support, join(support, "Transmission"))
  const previous = install.current()
  if (embedded) console.log("Bundled Transmission Next UI " + embedded.fingerprint.slice(0, 12))
  if (previous) console.log("User web override " + previous.source.slice(0, 12))
  if (!previous && !embedded) console.log("No managed web UI installed.")
  if (values.verbose) console.log({ app, web: install.web, backups: install.backups })
  if (action === "install" || action === "update") {
    if (!/^4\.[01]\./.test(version)) throw new Error("Unverified Transmission version. Expected 4.0.x or 4.1.x.")
    if (!previous && !embedded && action === "update") throw new Error("Run ./install.sh first.")
    const [major, minor] = process.versions.node.split(".").map(Number)
    if (!(major >= 24 || (major === 22 && minor >= 13))) throw new Error("Use Node.js 22.13+ (22.x) or 24+.")
    const pnpm = optional("pnpm", ["--version"])
    if (!/^(10|11)\./.test(pnpm)) throw new Error("Install pnpm 10 or 11.")
    console.log("Build with Node " + process.versions.node + " and pnpm " + pnpm + " using pnpm-lock.yaml.")
    if (!values["dry-run"]) {
      for (const args of [["install", "--frozen-lockfile", "--ignore-scripts"], ["run", "build"]]) {
        execFileSync("pnpm", args, { stdio: "inherit", env: { ...process.env, VITE_APP_DEMO: "false" } })
      }
    }
  }
  if (values["dry-run"]) {
    console.log("Dry run: " + action + " at " + install.web + (values.restart ? " and restart Transmission." : "."))
    return
  }
  const verify = async active => {
    if (values.restart) await restart(app)
    const warning = await checkServer(base, active ?? embedded, previous, action, values.restart)
    if (warning) {
      console.warn(warning)
      process.exitCode = 2
    }
  }
  if (action === "status") {
    await verify(previous)
  } else if (embedded && !previous && action === "uninstall") {
    console.log("No user override to remove. The app includes Next UI. Restore the original app to use its original UI.")
  } else if (embedded && !previous && inspectBuild(resolve("dist")).fingerprint === embedded.fingerprint) {
    console.log("The embedded UI is current. No override needed.")
    await verify(embedded)
  } else {
    await install.change(action === "update" && !previous && embedded ? "install" : action, resolve("dist"), verify)
    console.log(action === "uninstall" ? "Managed web link removed. Backups retained." : "Web files installed.")
  }
}

main().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
