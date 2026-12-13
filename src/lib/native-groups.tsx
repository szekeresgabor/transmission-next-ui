import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react"
import { rpc } from "@/lib/rpc-client"
import type { GroupSnapshot, GroupChange } from "./group-types"
export type { NativeGroup, GroupSnapshot, GroupChange } from "./group-types"

interface NativeGroups {
  snapshot: GroupSnapshot | null
  refresh: () => Promise<void>
  change: (op: GroupChange) => Promise<void>
}

const Groups = createContext<NativeGroups>({
  snapshot: null,
  refresh: async () => {},
  change: async () => { throw new Error("Native groups unavailable") },
})

// eslint-disable-next-line react-refresh/only-export-components
export function useNativeGroups() {
  return useContext(Groups)
}

export function NativeGroupsProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<GroupSnapshot | null>(null)
  const generation = useRef(0)
  const supported = useRef<boolean | undefined>(undefined)
  const invalidate = useCallback(() => ++generation.current, [])
  const refresh = useCallback(async () => {
    const current = ++generation.current
    try {
      if (!supported.current) {
        const session = await rpc.getSession()
        if (current !== generation.current) return
        if (session["rpc-version"] < 18 || !rpc.nativeGroups) {
          supported.current = false
          setSnapshot(null)
          return
        }
      }
      const result = await rpc.nativeGroups({ action: "get" })
      if (current !== generation.current) return
      supported.current = result !== null
      setSnapshot(result)
    } catch {
      if (current === generation.current) setSnapshot(null)
    }
  }, [])

  useEffect(() => {
    const update = () => { if (!document.hidden) void refresh() }
    update()
    const timer = window.setInterval(() => {
      if (supported.current !== false) update()
    }, 5000)
    document.addEventListener("visibilitychange", update)
    return () => {
      invalidate()
      clearInterval(timer)
      document.removeEventListener("visibilitychange", update)
    }
  }, [refresh, invalidate])

  const change = useCallback(async (op: GroupChange) => {
    if (!snapshot) throw new Error("Native groups unavailable")
    ++generation.current
    try {
      const result = await rpc.nativeGroups({ ...op, revision: snapshot.revision })
      if (!result) throw new Error("Native groups unavailable")
      ++generation.current
      setSnapshot(result)
    } catch (error) {
      await refresh()
      throw error
    }
  }, [snapshot, refresh])

  return <Groups.Provider value={{ snapshot, refresh, change }}>{children}</Groups.Provider>
}
