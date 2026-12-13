import { NativeRuleEditor } from "./native-rule-editor"
import { useRef, useState } from "react"
import { ChevronDown, ChevronUp, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { useI18n } from "@/lib/i18n-context"
import { useNativeGroups, type NativeGroup } from "@/lib/native-groups"

type Groups = ReturnType<typeof useNativeGroups>
type Editor = { revision: string } & (
  | { action: "create" }
  | { action: "update" | "delete"; group: NativeGroup }
)

export function NativeGroupSettings() {
  const { snapshot, refresh, change } = useNativeGroups()
  const { t } = useI18n()
  const [editor, setEditor] = useState<Editor | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const opener = useRef<HTMLButtonElement | null>(null)
  const addButton = useRef<HTMLButtonElement | null>(null)

  const open = (button: HTMLButtonElement, next: Editor) => {
    opener.current = button
    setError("")
    setEditor(next)
  }

  const run = async (operation: () => Promise<void>) => {
    setBusy(true)
    setError("")
    try {
      await operation()
      setEditor(null)
    } catch {
      setError(t("groups.actionFailed", "Could not confirm the changes. Refresh groups and check Transmission before trying again."))
    } finally {
      setBusy(false)
    }
  }

  const counts = new Map<number, number>()
  for (const { group } of snapshot?.assignments ?? []) {
    counts.set(group, (counts.get(group) ?? 0) + 1)
  }

  return (
    <Card className="bg-card/60 shadow-xl backdrop-blur-md" aria-busy={busy}>
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-xl">{t("groups.title", "Groups")}</CardTitle>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost" size="icon" className="size-11"
              aria-label={t("groups.reload", "Refresh groups")}
              disabled={busy} onClick={() => run(refresh)}
            >
              <RefreshCw />
            </Button>
            {snapshot && (
              <Button
                ref={addButton} className="h-11" disabled={busy}
                onClick={e => open(e.currentTarget, { action: "create", revision: snapshot.revision })}
              >
                <Plus /> {t("groups.new", "New group")}
              </Button>
            )}
          </div>
        </div>
        <CardDescription>
          {snapshot
            ? t("groups.description", "Changes apply directly to Transmission on your Mac. For automatic assignment, the first matching group wins.")
            : t("groups.unavailable", "Groups are unavailable. Check your connection and make sure the Mac is running the Transmission build with Groups support.")}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {!editor && error && <p role="alert" className="mb-3 text-destructive">{error}</p>}
        {snapshot && (snapshot.groups.length === 0 ? (
          <p className="rounded-xl border border-dashed p-6 text-center text-muted-foreground">
            {t("groups.empty", "No groups yet. Create a group to give new downloads a default folder.")}
          </p>
        ) : (
          <ol className="divide-y border-t">
            {snapshot.groups.map((group, index) => {
              const { id, name, directory, automatic, color } = group
              const move = (position: number) => run(() => change({ action: "move", group: id, position }))
              return (
                <li key={id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <span className="mt-1 size-4 shrink-0 rounded-full ring-1 ring-foreground/10" style={{ backgroundColor: color }} />
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium [overflow-wrap:anywhere]">{name}</span>
                        <span className="rounded-full bg-muted px-2 text-xs tabular-nums">
                          <span className="sr-only">{t("groups.torrentCount", "Torrent count")} </span>
                          {counts.get(id) ?? 0}
                        </span>
                        {automatic && (
                          <span className="rounded-md bg-primary/10 px-2 py-0.5 text-xs text-primary">
                            {t("groups.autoRule", "Automatic rules")}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                        {directory ?? t("groups.defaultFolder", "Default download folder")}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-1 self-end sm:self-center">
                    <Button
                      variant="ghost" size="icon" className="size-11"
                      aria-label={t("groups.moveUp", "Move up") + " " + name}
                      disabled={busy || index === 0} onClick={() => move(index - 1)}
                    >
                      <ChevronUp />
                    </Button>
                    <Button
                      variant="ghost" size="icon" className="size-11"
                      aria-label={t("groups.moveDown", "Move down") + " " + name}
                      disabled={busy || index === snapshot.groups.length - 1} onClick={() => move(index + 1)}
                    >
                      <ChevronDown />
                    </Button>
                    <Button
                      variant="ghost" size="icon" className="size-11"
                      aria-label={t("groups.editGroup", "Edit group") + " " + name}
                      disabled={busy} onClick={e => open(e.currentTarget, { action: "update", revision: snapshot.revision, group })}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost" size="icon" className="size-11 text-destructive"
                      aria-label={t("groups.deleteGroup", "Delete group") + " " + name}
                      disabled={busy} onClick={e => open(e.currentTarget, { action: "delete", revision: snapshot.revision, group })}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </li>
              )
            })}
          </ol>
        ))}
      </CardContent>
      {editor && (
        <GroupEditor
          editor={editor} busy={busy} error={error}
          stale={editor.revision !== snapshot?.revision}
          save={op => run(() => change(op))}
          close={() => { setError(""); setEditor(null) }}
          restoreFocus={() => (opener.current?.isConnected ? opener.current : addButton.current)?.focus()}
        />
      )}
    </Card>
  )
}

function GroupEditor({ editor, busy, error, stale, save, close, restoreFocus }: {
  editor: Editor
  busy: boolean
  error: string
  stale: boolean
  save: Groups["change"]
  close: () => void
  restoreFocus: () => void
}) {
  const { t } = useI18n()
  const group = editor.action === "create" ? null : editor.group
  const [name, setName] = useState(group?.name ?? "")
  const [color, setColor] = useState(group?.color ?? "#007aff")
  const [directory, setDirectory] = useState(group?.directory ?? "")
  const [rule, setRule] = useState(group?.rule ?? null)
  const [automatic, setAutomatic] = useState(group?.automatic ?? false)
  const deleting = editor.action === "delete"
  const invalidPath = directory !== "" && (
    !directory.startsWith("/") || directory.split("/").some(part => part === "." || part === "..")
    || /\p{Cc}/u.test(directory) || directory.length > 4096
  )
  const invalidName = !name.trim() || name.trim().length > 128 || /\p{Cc}/u.test(name)
  const disabled = busy || stale || (!deleting && (invalidName || invalidPath))
  const title = deleting ? t("groups.deleteGroup", "Delete group")
    : group ? t("groups.editGroup", "Edit group") : t("groups.new", "New group")

  const submit = () => {
    if (disabled) return
    const values = { name: name.trim(), color, directory: directory || null,
      ...(rule !== (group?.rule ?? null) || automatic !== (group?.automatic ?? false) ? { rule, automatic } : {}) }
    if (editor.action === "delete") return save({ action: "delete", group: editor.group.id })
    if (editor.action === "update") return save({ action: "update", group: editor.group.id, ...values })
    return save({ action: "create", ...values })
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !busy) close() }}>
      <DialogContent
        className="max-h-[85dvh] overflow-y-auto overscroll-contain p-5"
        onCloseAutoFocus={e => { e.preventDefault(); restoreFocus() }}
      >
        <DialogHeader className="pr-6">
          <DialogTitle className="[overflow-wrap:anywhere]">{title}{deleting && ` “${name}”?`}</DialogTitle>
          <DialogDescription>
            {deleting
              ? t("groups.deleteWarning", "This removes the group and its rules from Transmission on your Mac. Torrents become ungrouped. Files stay where they are.")
              : t("groups.editHint", "The download folder applies to new torrents. Existing files stay where they are.")}
          </DialogDescription>
        </DialogHeader>
        <form className="grid min-w-0 gap-4" onSubmit={e => { e.preventDefault(); void submit() }}>
          {!deleting && (
            <fieldset disabled={busy || stale} className="grid min-w-0 gap-4 text-sm">
              <div className="flex gap-3">
                <label className="grid min-w-0 flex-1 gap-1.5">
                  {t("groups.groupName", "Group name")}
                  <Input
                    className="h-11" value={name} onChange={e => setName(e.target.value)}
                    required maxLength={128} aria-invalid={name !== "" && invalidName}
                  />
                </label>
                <label className="grid gap-1.5">
                  {t("groups.groupColor", "Color")}
                  <Input
                    className="h-11 w-16 cursor-pointer p-1" type="color"
                    value={color} onChange={e => setColor(e.target.value)}
                  />
                </label>
              </div>
              <div>
                <label className="grid gap-1.5">
                  {t("groups.groupFolder", "Download folder")}
                  <Input
                    className="h-11" value={directory} onChange={e => setDirectory(e.target.value)}
                    placeholder={t("groups.defaultFolder", "Default download folder")}
                    maxLength={4096} aria-invalid={invalidPath} aria-describedby="group-directory-hint"
                    autoCapitalize="none" autoCorrect="off" spellCheck={false}
                  />
                </label>
                <p id="group-directory-hint" className={invalidPath ? "mt-1 text-destructive" : "mt-1 text-xs text-muted-foreground"}>
                  {invalidPath
                    ? t("groups.invalidEditorPath", "Enter an absolute Mac path without . or .. segments or control characters.")
                    : t("groups.folderHint", "Leave blank to use Transmission’s default download folder.")}
                </p>
              </div>
              {group?.automatic && !group.rule ? (
                <p className="rounded-lg bg-muted p-3 text-sm">
                  {t("groups.autoHint", "Automatic rules are active. Edit these rules in Transmission on your Mac.")}
                </p>
              ) : <NativeRuleEditor rule={rule} automatic={automatic} change={(next, enabled) => {
                setRule(next)
                setAutomatic(enabled)
              }} />}
            </fieldset>
          )}
          {(stale || error) && (
            <p role="alert" className="text-sm text-destructive">
              {stale ? t("groups.staleEditor", "Groups changed or became unavailable. Close this dialog and refresh groups.") : error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" className="h-11" variant="outline" disabled={busy} onClick={close}>
              {t("groups.cancel", "Cancel")}
            </Button>
            <Button type="submit" className="h-11" variant={deleting ? "destructive" : "default"} disabled={disabled}>
              {deleting ? title : t("groups.saveGroup", "Save group")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
