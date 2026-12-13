import * as React from "react"
import { toast } from "sonner"
import { parseTorrentLabel, serializeTorrentLabel } from "@/lib/torrent-labels"
import { rpc } from "@/lib/rpc-client"
import { useI18n } from "@/lib/i18n-context"
import {
  buildEditTorrentSetArgs,
  createInitialEditTorrentFormState,
  EDIT_TORRENT_FIELDS,
  mapTorrentToEditTorrentFormState,
  type EditTorrentDialogTorrent,
  type EditTorrentFormState,
} from "@/lib/edit-torrent-form"

export function useEditTorrentForm(
  torrent: EditTorrentDialogTorrent,
  onSuccess?: () => void
) {
  const { t } = useI18n()
  const [open, setOpen] = React.useState(false)
  const [form, setForm] = React.useState<EditTorrentFormState>(() => createInitialEditTorrentFormState(torrent))
  const original = React.useRef<{ form: EditTorrentFormState; labels: string[] } | null>(null)
  const [isLoading, setIsLoading] = React.useState(false)
  const [isFetching, setIsFetching] = React.useState(false)

  React.useEffect(() => {
    if (!open) return

    let active = true
    original.current = null
    setIsFetching(true)
    setForm(createInitialEditTorrentFormState(torrent))

    const fetchTorrentDetails = async () => {
      try {
        const data = await rpc.getTorrents(EDIT_TORRENT_FIELDS, [torrent.id])
        const details = data.torrents[0]

        if (active && details) {
          const loaded = mapTorrentToEditTorrentFormState(torrent, details)
          original.current = { form: loaded, labels: details.labels ?? [] }
          setForm(loaded)
        }
      } catch (err) {
        console.error("Failed to fetch torrent details:", err)
      } finally {
        if (active) {
          setIsFetching(false)
        }
      }
    }

    fetchTorrentDetails()

    return () => {
      active = false
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, torrent.downloadDir, torrent.id, torrent.name])

  const updateField = React.useCallback(<K extends keyof EditTorrentFormState>(
    key: K,
    value: EditTorrentFormState[K]
  ) => {
    setForm(prev => ({ ...prev, [key]: value }))
  }, [])

  const toggleField = React.useCallback((
    key: "moveData" | "downloadLimited" | "uploadLimited" | "honorsSessionLimits"
  ) => {
    setForm(prev => ({ ...prev, [key]: !prev[key] }))
  }, [])

  const handleSubmit = React.useCallback(async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)

    try {
      if (!original.current) throw new Error("Torrent details unavailable")
      const { form: initial, labels } = original.current
      const previous = buildEditTorrentSetArgs(initial)
      const changes = buildEditTorrentSetArgs(form)
      for (const key of Object.keys(changes) as (keyof typeof changes)[]) {
        if (JSON.stringify(previous[key]) === JSON.stringify(changes[key])) delete changes[key]
      }
      if (changes.labels || changes.trackerList !== undefined) {
        const { torrents: [latest] } = await rpc.getTorrents(["labels", "trackerList"], [torrent.id])
        if (!latest || (changes.labels && JSON.stringify(latest.labels ?? []) !== JSON.stringify(labels)) ||
            (changes.trackerList !== undefined && (latest.trackerList ?? "") !== initial.trackerList)) {
          throw new Error("Torrent changed while editing")
        }
        if (changes.labels) {
          changes.labels = [...labels.filter(raw => form.labels.includes(parseTorrentLabel(raw))),
            ...form.labels.filter(label => !initial.labels.includes(label)).map(serializeTorrentLabel)]
        }
      }
      if (form.name !== initial.name) {
        await rpc.renameTorrentPath(torrent.id, initial.name, form.name)
      }

      if (form.location !== initial.location) {
        if (!form.location.trim()) throw new Error("Missing download folder")
        await rpc.setTorrentLocation([torrent.id], form.location, form.moveData)
      }

      if (Object.keys(changes).length) await rpc.setTorrent([torrent.id], changes)

      toast.success(t("common.edit_success", "Torrent updated successfully"))
      setOpen(false)
      onSuccess?.()
    } catch (error) {
      console.error("Failed to update torrent:", error)
      toast.error(t("common.edit_failed", "Failed to update torrent"))
    } finally {
      setIsLoading(false)
    }
  }, [form, onSuccess, t, torrent])

  return {
    open,
    setOpen,
    form,
    updateField,
    toggleField,
    handleSubmit,
    isLoading,
    isFetching,
  }
}
