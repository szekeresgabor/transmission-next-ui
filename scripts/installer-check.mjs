import { test } from "node:test"
import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync, readdirSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { installation } from "./web-install.mjs"

function setup(t) {
  const root = mkdtempSync(join(tmpdir(), "tnui-check-"))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const config = join(root, "Transmission")
  const source = join(root, "build")
  mkdirSync(config)
  mkdirSync(join(source, "assets"), { recursive: true })
  for (const file of ["assets/a.js", "assets/b.css", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png"]) {
    writeFileSync(join(source, file), "fixture")
  }
  writeFileSync(join(source, "index.html"), '<script src="./assets/a.js"></script><link href="./assets/b.css">')
  return { ...installation(root, config), source }
}

const ok = async () => {}
const fail = async () => { throw new Error("verification failed") }

test("install and removal are idempotent and updates retain old builds", async t => {
  const { current, change, source, backups } = setup(t)
  await change("install", source, ok)
  const first = current()
  await change("install", source, ok)
  assert.deepEqual(current(), first)
  writeFileSync(join(source, "assets/a.js"), "new")
  await change("update", source, ok)
  assert.notEqual(current().source, first.source)
  assert.equal(readdirSync(backups).length, 2)
  await change("uninstall", null, ok)
  await change("uninstall", null, ok)
  assert.equal(current(), null)
  assert.equal(readdirSync(backups).length, 2)
})

test("verification errors restore the previous link for every operation", async t => {
  const { current, change, source } = setup(t)
  await assert.rejects(change("install", source, fail), /verification failed/)
  assert.equal(current(), null)
  await change("install", source, ok)
  const first = current()
  writeFileSync(join(source, "assets/a.js"), "replacement")
  for (const action of ["update", "uninstall"]) {
    await assert.rejects(change(action, source, fail), /verification failed/)
    assert.deepEqual(current(), first)
  }
})

test("refuses foreign web roots and links inside a build", async t => {
  const { change, source, web } = setup(t)
  symlinkSync(source, join(source, "loop"))
  await assert.rejects(change("install", source, ok), /unexpected link/)
  mkdirSync(web)
  await assert.rejects(change("install", source, ok), /left untouched/)
})

test("refuses to remove a changed installation", async t => {
  const { change, current, source } = setup(t)
  await change("install", source, ok)
  writeFileSync(join(current().path, "assets/a.js"), "personal")
  await assert.rejects(change("uninstall", null, ok), /left untouched/)
})
