import {
  cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync,
  renameSync, rmdirSync, symlinkSync, unlinkSync, writeFileSync,
} from "node:fs"
import { basename, dirname, join, relative } from "node:path"
import { createHash, randomUUID } from "node:crypto"

const stat = path => lstatSync(path, { throwIfNoEntry: false })
const hash = data => createHash("sha256").update(data).digest("hex")

// Never follow a symlink inside a build or a user-managed configuration directory.
function checkDirectory(path) {
  const info = stat(path)
  if (info && (!info.isDirectory() || info.uid !== process.getuid())) {
    throw new Error("Expected a user-owned directory: " + path)
  }
}

function digest(directory) {
  const files = {}
  function walk(dir) {
    for (const name of readdirSync(dir).sort()) {
      const file = join(dir, name)
      const info = lstatSync(file)
      if (info.isDirectory()) walk(file)
      else if (info.isFile()) files[relative(directory, file)] = hash(readFileSync(file))
      else throw new Error("Build contains an unexpected link or special file.")
    }
  }
  checkDirectory(directory)
  walk(directory)
  return hash(JSON.stringify(files))
}

export function inspectBuild(directory) {
  const fingerprint = digest(directory)
  const html = readFileSync(join(directory, "index.html"), "utf8")
  const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(match => match[1])
  if (!refs.some(s => s.endsWith(".js")) || !refs.some(s => s.endsWith(".css"))) {
    throw new Error("The frontend entry point is missing production assets.")
  }
  for (const ref of [...refs, "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png"]) {
    if (!/^(?:\.\/)?[\w./-]+$/.test(ref) || ref.startsWith("/") || ref.includes("..")) {
      throw new Error("Unexpected non-local asset reference.")
    }
    const info = stat(join(directory, ref))
    if (!info?.isFile() || !info.size) throw new Error("Missing frontend asset: " + ref)
  }
  return { fingerprint, html }
}

export function installation(support, config) {
  const storage = join(support, "Transmission Next UI")
  const backups = join(storage, "backups")
  const web = join(config, "public_html")
  const lock = join(storage, ".operation")
  function current() {
    for (const dir of [support, config, storage, backups]) checkDirectory(dir)
    const info = stat(web)
    if (!info) return null
    if (info.isSymbolicLink() && info.uid === process.getuid()) {
      const path = readlinkSync(web)
      const release = dirname(path)
      if (dirname(release) === backups && /^\d{13}-[\da-f-]{36}$/.test(basename(release))
          && path === join(release, "web")) {
        checkDirectory(release)
        const manifest = join(release, "release.json")
        if (stat(manifest)?.isFile()) {
          const saved = JSON.parse(readFileSync(manifest, "utf8"))
          const build = inspectBuild(path)
          if (build.fingerprint === saved.fingerprint) return { ...build, path, source: saved.source }
        }
      }
    }
    throw new Error("Existing or changed public_html detected. It was left untouched.")
  }

  // A directory lock prevents two installers switching the live link at the same time.
  async function change(action, source, verify) {
    const initial = current()
    if (!initial && action === "uninstall") return
    if (!initial && action === "update") throw new Error("Run ./install.sh first.")
    if (!existsSync(config)) throw new Error("Open Transmission once to create its configuration directory.")
    mkdirSync(storage, { recursive: true, mode: 0o700 })
    mkdirSync(lock, { mode: 0o700 })
    try {
      if (current()?.path !== initial?.path) throw new Error("Installation changed. Try again.")
      if (action === "uninstall") {
        unlinkSync(web)
        try {
          await verify(null)
        } catch (error) {
          symlinkSync(initial.path, web)
          throw error
        }
        return
      }
      const build = inspectBuild(source)
      if (initial?.source === build.fingerprint) {
        await verify(initial)
        return
      }

      // Each previous release is already a complete offline backup.
      const release = join(backups, Date.now() + "-" + randomUUID())
      const next = join(release, "web")
      mkdirSync(release, { recursive: true, mode: 0o700 })
      cpSync(source, next, { recursive: true })
      if (digest(next) !== build.fingerprint) throw new Error("Staging verification failed.")
      // Transmission gives HTML a 24-hour expiry. Retain the previous build's hashed assets.
      if (initial) {
        const previous = join(initial.path, "assets")
        for (const asset of readdirSync(previous)) {
          const file = join(previous, asset)
          const target = join(next, "assets", asset)
          if (!existsSync(target) && stat(file).isFile() && Date.now() - stat(file).mtimeMs < 86400000) {
            cpSync(file, target, { preserveTimestamps: true })
          }
        }
      }
      const { fingerprint } = inspectBuild(next)
      writeFileSync(join(release, "release.json"), JSON.stringify({ fingerprint, source: build.fingerprint }))
      const switchTo = (target, expected) => {
        if (current()?.path !== expected) throw new Error("Web root changed during installation.")
        if (!target) {
          unlinkSync(web)
        } else if (!expected) {
          symlinkSync(target, web)
        } else {
          const temporary = join(config, ".next-ui-" + randomUUID())
          symlinkSync(target, temporary)
          try {
            renameSync(temporary, web)
          } finally {
            if (stat(temporary)) unlinkSync(temporary)
          }
        }
      }
      switchTo(next, initial?.path)
      try {
        await verify(current())
      } catch (error) {
        switchTo(initial?.path, next)
        throw error
      }
    } finally {
      rmdirSync(lock)
    }
  }
  return { current, change, web, backups }
}
