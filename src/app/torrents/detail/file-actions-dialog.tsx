import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { useI18n } from "@/lib/i18n-context"
import { rpc } from "@/lib/rpc-client"
import type { Torrent } from "@/lib/rpc-types"

interface FileActionsProps {
  torrent: Torrent
  fileIndex: number
  onClose: () => void
  onSuccess: () => void
}

export function FileActionsDialog({ torrent, fileIndex, onClose, onSuccess }: FileActionsProps) {
  const { t } = useI18n()
  const file = torrent.files?.[fileIndex]
  const [path, setPath] = useState(file?.name ?? "")
  const [name, setName] = useState(path.split("/").at(-1) ?? "")
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  if (!file) return null
  const parts = file.name.split("/")
  const paths = parts.map((_, index) => parts.slice(0, index + 1).join("/"))
  const valid = paths.includes(path) && name.trim() && name !== "." && name !== ".." &&
    !name.includes("/") && !name.includes("\\") && !Array.from(name).some(char => char.charCodeAt(0) < 32)
  const priority = torrent.fileStats?.[fileIndex]?.priority

  const submit = async (action: "rename" | "high" | "normal" | "low") => {
    if (busy) return
    setBusy(true)
    setFailed(false)
    try {
      if (action === "rename") {
        if (!valid) return
        const { torrents: [current] } = await rpc.getTorrents(["id", "hashString", "files"], [torrent.hashString])
        if (current?.hashString !== torrent.hashString || current.files?.[fileIndex]?.name !== file.name) {
          setFailed(true)
          return
        }
        await rpc.renameTorrentPath(current.id, path, name)
      } else {
        await rpc.setTorrent([torrent.hashString], { [`priority-${action}`]: [fileIndex] })
      }
      toast.success(t("groups.fileUpdated", "File updated"))
      onSuccess()
      onClose()
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !busy) onClose() }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("groups.fileOptions", "File options")}</DialogTitle>
          <DialogDescription className="break-all">{file.name}</DialogDescription>
        </DialogHeader>
        <fieldset disabled={busy} className="min-w-0 space-y-3">
          <legend className="text-sm font-medium">{t("details.priority", "Priority")}</legend>
          <div className="grid grid-cols-3 gap-1">
            {(["low", "normal", "high"] as const).map((level, index) => (
              <Button key={level} variant={priority === index - 1 ? "default" : "outline"}
                className="min-h-11" aria-pressed={priority === index - 1} onClick={() => submit(level)}>
                {t("common.priority_" + level)}
              </Button>
            ))}
          </div>
          <label className="block text-sm font-medium">
            {t("groups.renamePath", "File or folder to rename")}
            <select className="mt-1 h-11 w-full rounded-md border bg-background px-2 text-base" value={path}
              onChange={event => {
                setPath(event.target.value)
                setName(event.target.value.split("/").at(-1) ?? "")
              }}>
              {paths.map(path => <option key={path} value={path}>{path}</option>)}
            </select>
          </label>
          <Input className="min-h-11" value={name} onChange={event => setName(event.target.value)}
            aria-label={t("groups.newName", "New name")} />
          {failed && <p role="alert">{t("common.action_failed", "Action failed")}</p>}
          <Button className="min-h-11 w-full" disabled={!valid || name === path.split("/").at(-1)} onClick={() => submit("rename")}>
            {t("groups.rename", "Rename")}
          </Button>
        </fieldset>
      </DialogContent>
    </Dialog>
  )
}
