import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useI18n } from "@/lib/i18n-context"
import { useNativeGroups } from "@/lib/native-groups"
import type { Torrent } from "@/lib/rpc-types"
import { GroupPicker } from "./group-picker"
import { moveGroupData, validDownloadPath } from "./group-move"

interface GroupChangeDialogProps {
  torrents: Torrent[]
  onClose: () => void
  onSuccess: () => void
}

export function GroupChangeDialog({ torrents, onClose, onSuccess }: GroupChangeDialogProps) {
  const { t } = useI18n()
  const { snapshot, change, refresh } = useNativeGroups()
  const [selection, setSelection] = useState<{ group: number; revision: string } | null>(null)
  const [move, setMove] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<Torrent[]>([])
  const [error, setError] = useState("")
  const stale = selection && selection.revision !== snapshot?.revision
  const destination = snapshot?.groups.find(group => group.id === selection?.group)?.directory
  const canMove = !!destination && validDownloadPath(destination) && torrents.some(torrent => torrent.downloadDir !== destination)
  const apply = async () => {
    if (!snapshot || !selection || stale || busy || !torrents.length || (move && !canMove)) return
    setBusy(true)
    setError("")
    try {
      await change({ action: "assign", group: selection.group, hashes: torrents.map(torrent => torrent.hashString) })
      const failures = move && destination ? await moveGroupData(torrents, destination) : []
      onSuccess()
      if (failures.length) {
        setFailed(failures)
      } else {
        toast.success(t("groups.changed", "Group updated"))
        onClose()
      }
    } catch {
      setError(t("groups.changeFailed", "Could not confirm the group change. Check Transmission and try again."))
      await refresh().catch(() => undefined)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !busy) onClose() }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t("groups.change", "Change group")} ({torrents.length})</DialogTitle>
          <DialogDescription className="break-all">
            {torrents.length === 1 ? torrents[0].name : t("groups.selected", "Apply to the selected torrents.")}
          </DialogDescription>
        </DialogHeader>
        {failed.length ? (
          <div role="alert">
            <p>{t("groups.moveFailed", "Group updated. These moves could not be verified. Check the files in Transmission before retrying.")}</p>
            <ul className="mt-2 list-inside list-disc break-all text-sm">
              {failed.map(torrent => <li key={torrent.hashString}>{torrent.name}</li>)}
            </ul>
          </div>
        ) : (
          <fieldset disabled={busy} className="min-w-0 space-y-3">
            {snapshot && <GroupPicker groups={snapshot.groups} value={stale ? null : selection?.group ?? null}
              onChange={group => {
                if (group !== null) setSelection({ group, revision: snapshot.revision })
                setError("")
                setMove(false)
              }} />}
            {(!snapshot || stale) && <p role="alert">{t("groups.stale", "Groups changed or became unavailable. Select a group again.")}</p>}
            {canMove ? (
              <label className="flex min-h-11 items-center gap-3 text-sm">
                <input type="checkbox" className="size-5" checked={move} onChange={e => setMove(e.target.checked)} />
                {t("groups.moveData", "Also move downloaded files to the group folder")}
              </label>
            ) : <p className="text-sm text-muted-foreground">{t("groups.noMove", "Files will stay in their current folders.")}</p>}
            {move && canMove && (
              <div className="space-y-2 break-all rounded-xl bg-muted p-3 text-sm">
                <strong>{t("groups.moveFrom", "Current download folders")}</strong>
                {[...new Set(torrents.map(torrent => torrent.downloadDir))].map(dir => <p key={dir}>{dir}</p>)}
                <strong>{t("groups.moveTo", "Move to")}</strong>
                <p>{destination}</p>
                <p>{t("groups.moveNote", "Incomplete files may be in Transmission’s temporary folder. A failed move can stop the torrent. Its new group will be kept.")}</p>
              </div>
            )}
            {error && <p role="alert">{error}</p>}
          </fieldset>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={onClose}>
            {failed.length ? t("groups.close", "Close") : t("common.cancel", "Cancel")}
          </Button>
          {!failed.length && <Button disabled={busy || !selection || !!stale || !snapshot || (move && !canMove)} onClick={apply}>
            {move ? t("groups.confirmMove", "Confirm and move files") : t("groups.apply", "Apply group")}
          </Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
