// Optional local browser check. All requests are intercepted, including the RPC handshake.
const { webkit, devices } = require("playwright")
const { join } = require("node:path")
const { mkdirSync } = require("node:fs")
const assert = require("node:assert/strict")

const dist = process.argv[2] || "dist"
const output = process.argv[3]
const origin = "http://transmission.invalid"
const home = origin + "/transmission/web/"
const torrent = {
  id: 1, name: "Coastal walks • Summer edition", hashString: "a".repeat(40),
  totalSize: 3450000000, percentDone: 0.63, rateDownload: 2500000, rateUpload: 88000,
  queuePosition: 0, status: 4, eta: 510, downloadDir: "/Volumes/Archive/Travel", labels: ["Summer"],
  uploadedEver: 310000000, downloadedEver: 2173500000, uploadRatio: 0.14,
  addedDate: 1764583200, peersConnected: 9, peersSendingToUs: 5, peersGettingFromUs: 3,
  files: [{ name: "Walks.mov", length: 3450000000, bytesCompleted: 2173500000 }],
  fileStats: [{ wanted: true, priority: 0 }], trackers: [], peers: [], trackerStats: [],
}
const groups = {
  revision: "mock", assignments: [{ hash: torrent.hashString, group: 4 }],
  groups: [
    { id: 4, name: "Travel", color: "#3e83be", directory: torrent.downloadDir, automatic: false },
    { id: 1, name: "Nature", color: "#409554", directory: "/Volumes/Archive/Nature", automatic: true },
    { id: 2, name: "Documentaries", color: "#f69b40", directory: null, automatic: false },
    { id: 3, name: "Music", color: "#947bd1", directory: null, automatic: false },
    { id: 5, name: "Audiobooks", color: "#dd536e", directory: null, automatic: false },
  ],
}
const responses = {
  "session-get": { "rpc-version": 19, "rpc-version-semver": "6.0.1", version: "4.1.5", "download-dir": "/Volumes/Archive" },
  "torrent-get": { torrents: [torrent] },
  "session-stats": {
    torrentCount: 1, activeTorrentCount: 1, pausedTorrentCount: 0,
    downloadSpeed: torrent.rateDownload, uploadSpeed: torrent.rateUpload,
    "current-stats": { uploadedBytes: 12000000, downloadedBytes: 180000000 },
    "cumulative-stats": { uploadedBytes: 500000000, downloadedBytes: 7500000000 },
  },
  "free-space": { "size-bytes": 53000000000, total_size: 100000000000 },
}

async function smoke() {
  const browser = await webkit.launch()
  if (output) mkdirSync(output, { recursive: true })
  try {
    const page = await browser.newPage({ ...devices["iPhone 13"], deviceScaleFactor: 1, colorScheme: "light" })
    page.setDefaultTimeout(5000)
    const errors = []
    page.on("pageerror", e => errors.push(e.message))
    await page.route("**/*", route => {
      const request = route.request()
      const url = new URL(request.url())
      if (url.origin === origin && url.pathname === "/transmission/rpc") {
        if (!request.headers()["x-transmission-session-id"]) {
          return route.fulfill({ status: 409, headers: { "X-Transmission-Session-Id": "mock" } })
        }
        const { method, id, params, tag } = request.postDataJSON()
        if (method === "macos_groups" && params.action === "get") {
          return route.fulfill({ json: { id, jsonrpc: "2.0", result: groups } })
        }
        if (Object.hasOwn(responses, method)) {
          return route.fulfill({ json: { result: "success", arguments: responses[method], tag } })
        }
      }
      if (url.href.startsWith(home) && request.method() === "GET") {
        const path = url.pathname.slice("/transmission/web/".length) || "index.html"
        if (/^[\w./-]+$/.test(path) && !path.includes("..")) return route.fulfill({ path: join(dist, path) })
      }
      errors.push("Unexpected request " + url.pathname)
      return route.abort()
    })
    async function check(name) {
      await page.evaluate(() => document.fonts.ready)
      assert.deepEqual(errors, [])
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, name)
      if (output) await page.screenshot({ path: join(output, name + ".png"), animations: "disabled" })
      console.log("WebKit passed", name)
    }
    async function checkGroupRows() {
      const picker = page.getByRole("group", { name: "Transmission group", exact: true })
      const rect = await picker.boundingBox()
      const buttons = await picker.getByRole("button").evaluateAll(items => items.map(item => {
        const { left, right, width, top } = item.getBoundingClientRect()
        return { left, right, width, top }
      }))
      assert.equal(buttons.length, groups.groups.length + 2)
      for (let i = 0; i < buttons.length; i += 2) {
        const [left, right] = buttons.slice(i, i + 2)
        assert.ok(Math.abs(left.left - rect.x) < 1)
        assert.ok(Math.abs((right ?? left).right - rect.x - rect.width) < 1)
        if (right) {
          assert.equal(left.top, right.top)
          assert.ok(Math.abs(left.width - right.width) < 1)
        }
      }
    }
    await page.goto(home)
    await page.getByText(torrent.name, { exact: true }).first().waitFor()
    await page.getByRole("button", { name: /^All groups/ }).waitFor()
    await check("list")
    await checkGroupRows()
    await page.getByRole("button", { name: "Filters" }).click()
    await page.getByRole("dialog").waitFor()
    await check("filters")
    await page.keyboard.press("Escape")
    await page.getByRole("dialog").waitFor({ state: "hidden" })
    await page.locator('[data-sidebar="trigger"]').click()
    await page.getByRole("dialog").waitFor()
    await check("navigation")
    const menu = page.getByRole("dialog")
    for (const [label, route] of [["Active", "/active"], ["Active", "/active"], ["Settings", "/settings"], ["All Torrents", "/"]]) {
      if (!await menu.isVisible()) await page.locator('[data-sidebar="trigger"]').click()
      await menu.getByRole("link", { name: label, exact: true }).click()
      await menu.waitFor({ state: "hidden" })
      await page.waitForURL(home + "#" + route)
    }
    await page.getByText(torrent.name, { exact: true }).first().waitFor()
    await page.setViewportSize({ width: 375, height: 667 })
    await check("compact")
    await checkGroupRows()
    await page.setViewportSize({ width: 390, height: 750 })
    await page.getByRole("button", { name: "Add Torrent", exact: true }).click()
    const dialog = page.getByRole("dialog")
    await checkGroupRows()
    await dialog.getByRole("button", { name: "Nature" }).click()
    await dialog.locator("input").evaluateAll(inputs => inputs.map(input => input.value))
      .then(values => assert.ok(values.includes(groups.groups[1].directory)))
    await check("add-group")
    await page.keyboard.press("Escape")
    await dialog.waitFor({ state: "hidden" })
    await page.getByRole("button", { name: "Choose theme" }).click()
    await page.getByRole("menuitemradio", { name: "Dark" }).click()
    await page.locator("html.dark").waitFor()
    await page.goto(home + "#/settings")
    await page.getByRole("button", { name: "Groups", exact: true }).click()
    await page.getByText(groups.groups[1].directory, { exact: true }).first().waitFor()
    await check("groups-dark")
    await page.getByRole("button", { name: "Edit group Travel" }).click()
    await page.getByRole("button", { name: "Add automatic rule" }).click()
    await page.getByLabel("Match text").fill("coast")
    await check("rule-dark")
    await page.keyboard.press("Escape")
    await dialog.waitFor({ state: "hidden" })
    await page.goto(home + "#/torrents/detail?id=1")
    await page.getByText(torrent.name, { exact: true }).first().waitFor()
    await check("detail-dark")
    await page.setViewportSize({ width: 844, height: 390 })
    await check("landscape")
  } finally {
    await browser.close()
  }
}

smoke().catch(error => {
  console.error(error)
  process.exitCode = 1
})
