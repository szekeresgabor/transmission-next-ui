import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import SettingsPage from "@/app/settings/page"
import { AppSettingsProvider } from "@/lib/app-settings-context"
import { I18nProvider } from "@/lib/i18n-context"
import { NativeGroupsProvider, type GroupSnapshot } from "@/lib/native-groups"
import { rpc } from "@/lib/rpc-client"
import type { Session } from "@/lib/rpc-types"

vi.mock("@/lib/rpc-client", () => ({
  rpc: { getSession: vi.fn(), setSession: vi.fn(), nativeGroups: vi.fn() },
}))

const session = {
  "rpc-version": 18,
  "alt-speed-time-enabled": false, "alt-speed-time-day": 1,
  "alt-speed-time-begin": 480, "alt-speed-time-end": 720,
  seedRatioLimited: false, seedRatioLimit: 2,
  "idle-seeding-limit": 30, "idle-seeding-limit-enabled": false,
} as Session

const snapshot: GroupSnapshot = {
  revision: "r1",
  groups: [
    { id: 9, name: "First", color: "#cccccc", directory: "/Media/First", automatic: true },
    { id: 0, name: "Last", color: "#aabbcc", directory: null, automatic: false },
  ],
  assignments: [{ hash: "a".repeat(40), group: 9 }],
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(rpc.getSession).mockResolvedValue(session)
  vi.mocked(rpc.nativeGroups).mockResolvedValue(snapshot)
})

const button = (name: string) => screen.getByRole("button", { name })

async function openSettings() {
  const user = userEvent.setup()
  render(
    <I18nProvider>
      <AppSettingsProvider>
        <NativeGroupsProvider>
          <SettingsPage />
        </NativeGroupsProvider>
      </AppSettingsProvider>
    </I18nProvider>,
  )
  await screen.findByRole("button", { name: "Groups" })
  return user
}

describe("Native group settings", () => {
  it("uses the Mac backend and rejects relative and parent directories", async () => {
    const user = await openSettings()
    await user.click(button("Groups"))
    await user.click(button("New group"))
    expect(button("Save group")).toBeDisabled()
    await user.type(screen.getByLabelText("Group name"), "  Blue  ")
    fireEvent.change(screen.getByLabelText("Color"), { target: { value: "#2200ee" } })
    const path = screen.getByLabelText("Download folder")
    for (const value of ["relative", "/Media/../Other"]) {
      fireEvent.change(path, { target: { value } })
      expect(button("Save group")).toBeDisabled()
    }
    fireEvent.change(path, { target: { value: "/Media/New folder" } })
    await user.click(button("Save group"))
    expect(rpc.nativeGroups).toHaveBeenLastCalledWith({
      action: "create", name: "Blue", color: "#2200ee", directory: "/Media/New folder", revision: "r1",
    })
    expect(rpc.setSession).not.toHaveBeenCalled()
  })

  it("preserves group identity and leaves native rules unchanged on rename", async () => {
    const user = await openSettings()
    await user.click(button("Groups"))
    await user.click(button("Edit group First"))
    expect(screen.getByText(/Automatic rules are active/)).toBeInTheDocument()
    await user.clear(screen.getByLabelText("Download folder"))
    await user.clear(screen.getByLabelText("Group name"))
    await user.type(screen.getByLabelText("Group name"), "Renamed")
    await user.click(button("Save group"))
    expect(rpc.nativeGroups).toHaveBeenLastCalledWith({
      action: "update", group: 9, name: "Renamed", color: "#cccccc", directory: null, revision: "r1",
    })
  })

  it("shows a newly created group from the server with its default folder", async () => {
    vi.mocked(rpc.nativeGroups).mockResolvedValueOnce({ revision: "r0", groups: [], assignments: [] })
    const user = await openSettings()
    await user.click(button("Groups"))
    expect(screen.getByText(/No groups yet/)).toBeInTheDocument()
    await user.click(button("New group"))
    await user.type(screen.getByLabelText("Group name"), "Last")
    await user.click(button("Save group"))
    expect(rpc.nativeGroups).toHaveBeenLastCalledWith({
      action: "create", name: "Last", color: "#007aff", directory: null, revision: "r0",
    })
    expect(button("Edit group Last")).toBeEnabled()
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("saves native tracker rules and can disable them without dropping their conditions", async () => {
    const user = await openSettings()
    await user.click(button("Groups"))
    await user.click(button("Edit group Last"))
    await user.click(button("Add automatic rule"))
    await user.selectOptions(screen.getByLabelText("Match field"), "allTrackersFlat")
    await user.type(screen.getByLabelText("Match text"), "example.org")
    await user.click(screen.getByLabelText("Assign automatically"))
    await user.click(button("Save group"))
    expect(rpc.nativeGroups).toHaveBeenLastCalledWith(expect.objectContaining({
      automatic: false, rule: { Type: "Compound", Compound: 1, Subpredicates: [
        { Type: "Comparison", Modifier: 2, Operator: 99, Options: 3, KeyPath: "allTrackersFlat", Value: "example.org" },
      ] },
    }))
  })

  it("moves by position independently of native IDs, including zero", async () => {
    const user = await openSettings()
    await user.click(button("Groups"))
    expect(button("Move up First")).toBeDisabled()
    expect(button("Move down Last")).toBeDisabled()
    await user.click(button("Move up Last"))
    expect(rpc.nativeGroups).toHaveBeenLastCalledWith({ action: "move", group: 0, position: 0, revision: "r1" })
  })

  it("only deletes after confirmation and retains the dialog on failure", async () => {
    const user = await openSettings()
    await user.click(button("Groups"))
    await user.click(button("Delete group First"))
    expect(screen.getByText(/Files stay where they are/)).toBeInTheDocument()
    await user.click(button("Cancel"))
    expect(rpc.nativeGroups).toHaveBeenCalledTimes(1)
    await user.click(button("Delete group First"))
    vi.mocked(rpc.nativeGroups).mockRejectedValueOnce(new Error("unavailable"))
    await user.click(button("Delete group"))
    expect(rpc.nativeGroups).toHaveBeenCalledWith({ action: "delete", group: 9, revision: "r1" })
    expect(within(screen.getByRole("dialog")).getByRole("alert")).toBeInTheDocument()
  })

  it("blocks saving after another client changes the native groups", async () => {
    const user = await openSettings()
    await user.click(button("Groups"))
    await user.click(button("Edit group Last"))
    vi.mocked(rpc.nativeGroups).mockResolvedValue({ ...snapshot, revision: "r2" })
    fireEvent(document, new Event("visibilitychange"))
    expect(await screen.findByRole("alert")).toHaveTextContent(/Groups changed/)
    expect(button("Save group")).toBeDisabled()
  })

  it("hides destructive actions when no native endpoint exists", async () => {
    vi.mocked(rpc.nativeGroups).mockResolvedValue(null)
    const user = await openSettings()
    await user.click(button("Groups"))
    expect(screen.getByText(/Groups are unavailable/)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "New group" })).toBeNull()
    vi.mocked(rpc.nativeGroups).mockResolvedValue(snapshot)
    await user.click(button("Refresh groups"))
    expect(button("New group")).toBeEnabled()
  })
})

describe("Global limits", () => {
  it("saves selected days and local clock times as a day mask and minutes since midnight", async () => {
    const user = await openSettings()
    await user.click(screen.getByRole("switch", { name: "Schedule alternative limits" }))
    expect(screen.getByLabelText("From")).toHaveValue("08:00")
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "06:05" } })
    await user.click(button("Sun"))
    expect(button("Apply Changes")).toBeDisabled()
    await user.click(button("Mon"))
    await user.click(button("Sat"))
    await user.click(button("Apply Changes"))
    await waitFor(() => expect(rpc.setSession).toHaveBeenCalledWith({
      "alt-speed-time-enabled": true, "alt-speed-time-begin": 365, "alt-speed-time-day": 66,
    }))
  })

  it("validates global seeding limits before applying", async () => {
    const user = await openSettings()
    await user.click(button("Transfers"))
    await user.click(screen.getByRole("switch", { name: "Stop seeding at ratio" }))
    fireEvent.change(screen.getByLabelText("Stop seeding at ratio", { selector: "input" }), { target: { value: "1.5" } })
    const idle = screen.getByLabelText("Stop when idle for (minutes)", { selector: "input" })
    fireEvent.change(idle, { target: { value: "0" } })
    expect(button("Apply Changes")).toBeDisabled()
    fireEvent.change(idle, { target: { value: "15" } })
    await user.click(button("Apply Changes"))
    expect(rpc.setSession).toHaveBeenCalledWith({ seedRatioLimited: true, seedRatioLimit: 1.5, "idle-seeding-limit": 15 })
  })
})
