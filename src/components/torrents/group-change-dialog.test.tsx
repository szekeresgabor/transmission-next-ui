import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, expect, test, vi } from "vitest"
import { I18nProvider } from "@/lib/i18n-context"
import type { Torrent } from "@/lib/rpc-types"
import { GroupChangeDialog } from "./group-change-dialog"
import { validDownloadPath } from "./group-move"

const rpc = vi.hoisted(() => ({ setTorrentLocation: vi.fn(), getTorrents: vi.fn() }))
const change = vi.hoisted(() => vi.fn())
vi.mock("@/lib/rpc-client", () => ({ rpc }))
vi.mock("@/lib/native-groups", () => ({ useNativeGroups: () => ({
  snapshot: {
    revision: "v1",
    groups: [{ id: 0, name: "Group A", directory: "/target", color: "#ffffff", automatic: false }],
    assignments: [],
  },
  change,
  refresh: async () => undefined,
}) }))

const first = { hashString: "a", name: "One", downloadDir: "/old", status: 4, error: 0 } as Torrent
const second = { ...first, hashString: "b", name: "Two", status: 6 }

beforeEach(() => {
  vi.clearAllMocks()
  render(<I18nProvider>
    <GroupChangeDialog torrents={[first, second]} onClose={vi.fn()} onSuccess={vi.fn()} />
  </I18nProvider>)
})

test("assigns native groups by hash without touching labels or folders", async () => {
  await userEvent.click(screen.getByRole("button", { name: "Group A" }))
  await userEvent.click(screen.getByRole("button", { name: "Apply group" }))
  expect(change).toHaveBeenCalledExactlyOnceWith({ action: "assign", group: 0, hashes: ["a", "b"] })
  expect(rpc.setTorrentLocation).not.toHaveBeenCalled()
})

test("removes a group without moving files", async () => {
  await userEvent.click(screen.getByRole("button", { name: "No group" }))
  await userEvent.click(screen.getByRole("button", { name: "Apply group" }))
  expect(change).toHaveBeenCalledExactlyOnceWith({ action: "assign", group: -1, hashes: ["a", "b"] })
  expect(rpc.setTorrentLocation).not.toHaveBeenCalled()
})

test("moves only after confirmation, verifies each destination and reports partial success", async () => {
  rpc.getTorrents
    .mockResolvedValueOnce({ torrents: [first] })
    .mockResolvedValueOnce({ torrents: [{ ...first, downloadDir: "/target" }] })
    .mockResolvedValueOnce({ torrents: [second] })
    .mockResolvedValueOnce({ torrents: [{ ...second, error: 3 }] })
  await userEvent.click(screen.getByRole("button", { name: "Group A" }))
  await userEvent.click(screen.getByRole("checkbox"))
  expect(screen.getByText("/old")).toBeVisible()
  expect(screen.getByText("/target")).toBeVisible()
  expect(rpc.setTorrentLocation).not.toHaveBeenCalled()
  await userEvent.click(screen.getByRole("button", { name: "Confirm and move files" }))
  await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Two"))
  expect(screen.getByRole("alert")).not.toHaveTextContent("One")
  expect(rpc.setTorrentLocation).toHaveBeenNthCalledWith(1, ["a"], "/target", true)
  expect(rpc.setTorrentLocation).toHaveBeenNthCalledWith(2, ["b"], "/target", true)
})

test("rejects untrusted paths", () => {
  expect(validDownloadPath("/test/with spaces")).toBe(true)
  for (const path of ["../tmp", "/a/../tmp", "/a/./tmp", "/tmp\n", "file:///tmp", ""]) {
    expect(validDownloadPath(path)).toBe(false)
  }
})
