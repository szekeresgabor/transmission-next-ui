import { afterEach, expect, it, vi } from "vitest"
import { rpc } from "./rpc-client"

const originalFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = originalFetch })

function respond(payload: object) {
  const mock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
    const { id } = JSON.parse(String(init?.body))
    return Response.json({ jsonrpc: "2.0", id, ...payload })
  })
  globalThis.fetch = mock
  return mock
}

it("retries the 409 handshake once and preserves the legacy 4.0 session shape", async () => {
  const mock = respond({ result: "success", arguments: { "rpc-version": 17 } })
  mock.mockResolvedValueOnce(new Response(null, { status: 409, headers: { "X-Transmission-Session-Id": "test-token" } }))
  expect(await rpc.getSession()).toEqual({ "rpc-version": 17 })
  expect(mock).toHaveBeenCalledTimes(2)
  expect(mock.mock.calls[1][1]?.headers).toMatchObject({ "X-Transmission-Session-Id": "test-token" })
  expect(JSON.parse(String(mock.mock.calls[1][1]?.body)).method).toBe("session-get")
})

it("detects stock servers and never retries a grouped add without its group", async () => {
  const mock = respond({ error: { code: -32601, message: "Method not found" } })
  expect(await rpc.nativeGroups({ action: "get" })).toBeNull()
  await expect(rpc.addTorrent({ filename: "magnet:?xt=test", macGroup: { group: 0, revision: "r1" },
    "download-dir": "/Test" })).rejects.toThrow("unavailable")
  expect(mock.mock.calls.map(([, request]) => JSON.parse(String(request?.body)).method))
    .toEqual(["macos_groups", "macos_torrent_add"])
})

it("sends a native file add with selection and returns a duplicate without a second write", async () => {
  const mock = respond({ result: { torrent_duplicate: { hash_string: "abc", name: "test", id: 1 } } })
  const result = await rpc.addTorrent({ metainfo: "YWJj", "files-wanted": [0], "files-unwanted": [1],
    macGroup: { group: -1, revision: "r2" }, "download-dir": "/Test", paused: true })
  expect(result["torrent-duplicate"]?.hashString).toBe("abc")
  expect(mock).toHaveBeenCalledOnce()
  expect(JSON.parse(String(mock.mock.calls[0][1]?.body)).params).toEqual({ group: -1, revision: "r2",
    metainfo: "YWJj", download_dir: "/Test", paused: true, files_wanted: [0], files_unwanted: [1] })
})

it("rejects stale changes and unexpected response IDs", async () => {
  respond({ error: { code: -32602, data: { error_string: "Groups changed" } } })
  await expect(rpc.nativeGroups({ action: "assign", revision: "old", group: 1, hashes: ["abc"] }))
    .rejects.toThrow("Groups changed")
  respond({ id: -1, result: { groups: [], assignments: [], revision: "x" } })
  await expect(rpc.nativeGroups({ action: "get" })).rejects.toThrow("Unexpected RPC response")
})
