"use client"

import * as React from "react"
import {
  Check,
  Clipboard,
  FileIcon,
  FileUp,
  FolderOpen,
  Link,
  LoaderCircle,
  Plus,
  Trash2,
} from "lucide-react"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "sonner"
import { rpc } from "@/lib/rpc-client"
import { useI18n } from "@/lib/i18n-context"
import { cn } from "@/lib/utils"
import { useNativeGroups } from "@/lib/native-groups"
import { GroupPicker } from "@/components/torrents/group-picker"
import { validDownloadPath } from "@/components/torrents/group-move"
import { LocationInput } from "@/components/location-input"
import { formatSize } from "@/lib/formatters"
import { TorrentFileSelector } from "@/components/torrents/torrent-file-selector"
import {
  parseTorrentMetainfo,
  type TorrentMetainfo,
} from "@/lib/torrent-metainfo"

interface AddTorrentDialogProps {
  children: React.ReactNode
  onSuccess?: () => void
}

interface TorrentUpload {
  id: string
  file: File
  metainfo?: TorrentMetainfo
  selectedFileIndexes: number[]
  metainfoParsed: boolean
}

const toBase64 = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.readAsDataURL(file)
    reader.onload = () => {
      const result = reader.result as string
      const b64 = result.split(",")[1]
      resolve(b64)
    }
    reader.onerror = reject
  })

export function AddTorrentDialog({
  children,
  onSuccess,
}: AddTorrentDialogProps) {
  const [open, setOpen] = React.useState(false)
  const { snapshot, refresh } = useNativeGroups()
  const [selection, setSelection] = React.useState<{ group: number; revision: string } | null>(null)
  const [manualPath, setManualPath] = React.useState<string | null>(null)
  const [defaultPath, setDefaultPath] = React.useState("")
  const stale = selection && selection.revision !== snapshot?.revision
  const groupPath = snapshot?.groups.find(group => group.id === selection?.group)?.directory
  const location = manualPath ?? (groupPath || defaultPath)
  const [feedback, setFeedback] = React.useState("")
  const [files, setFiles] = React.useState<TorrentUpload[]>([])
  const [magnetLink, setMagnetLink] = React.useState("")
  const [isDragging, setIsDragging] = React.useState(false)
  const [isAdding, setIsAdding] = React.useState(false)
  const [startImmediately, setStartImmediately] = React.useState(true)

  const fileInputRef = React.useRef<HTMLInputElement>(null)
  // IDs are local to this dialog; avoid secure-context-only crypto APIs.
  const nextUploadId = React.useRef(0)
  const { t } = useI18n()

  const addFiles = (selectedFiles: File[]) => {
    const torrentFiles = selectedFiles.filter((file) =>
      file.name.toLowerCase().endsWith(".torrent"),
    )
    if (selectedFiles.length > torrentFiles.length) {
      toast.error(
        t("common.unsupported_file_type", "Please select a .torrent file"),
      )
    }
    if (torrentFiles.length === 0) {
      return
    }

    const uploads = torrentFiles.map((file) => ({
      id: `upload-${nextUploadId.current++}`,
      file,
      selectedFileIndexes: [],
      metainfoParsed: false,
    }))

    if (uploads.length === 0) return
    setFiles((prev) => [...prev, ...uploads])

    uploads.forEach(async (upload) => {
      try {
        const metainfo = parseTorrentMetainfo(
          new Uint8Array(await upload.file.arrayBuffer()),
        )
        setFiles((prev) =>
          prev.map((item) =>
            item.id === upload.id
              ? {
                  ...item,
                  metainfo,
                  selectedFileIndexes: metainfo.files.map((file) => file.index),
                  metainfoParsed: true,
                }
              : item,
          ),
        )
      } catch (error) {
        console.error(`Failed to parse ${upload.file.name}:`, error)
        setFiles((prev) =>
          prev.map((item) =>
            item.id === upload.id
              ? {
                  ...item,
                  metainfoParsed: true,
                }
              : item,
          ),
        )
      }
    })
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    addFiles(Array.from(e.target.files || []))
    // Reset input value to allow selecting same file again
    if (fileInputRef.current) fileInputRef.current.value = ""
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(true)
  }

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)

    addFiles(Array.from(e.dataTransfer.files))
  }

  const removeFile = (id: string) => {
    setFiles((prev) => prev.filter((file) => file.id !== id))
  }

  const setUploadFileSelection = (uploadId: string, indexes: number[]) => {
    setFiles((prev) =>
      prev.map((upload) =>
        upload.id === uploadId
          ? { ...upload, selectedFileIndexes: indexes }
          : upload,
      ),
    )
  }

  const resetDialog = () => {
    setFiles([])
    setMagnetLink("")
    setManualPath(null)
    setDefaultPath("")
    setSelection(null)
    setFeedback("")
    setIsAdding(false)
  }

  const handleOpenChange = (nextOpen: boolean) => {
    if (isAdding) return
    setOpen(nextOpen)
    if (nextOpen) void refresh().catch(() => undefined)
    if (!nextOpen) resetDialog()
  }

  const handleSubmit = async () => {
    if (files.length === 0 && !magnetLink) {
      toast.error(t("common.no_input", "No torrent or magnet link provided"))
      return
    }

    if (
      files.some(
        (file) => file.metainfo && file.selectedFileIndexes.length === 0,
      )
    ) {
      toast.error(
        t(
          "common.select_at_least_one_file",
          "Select at least one file from each torrent",
        ),
      )
      return
    }

    if (isAdding || stale) return
    if ((location || manualPath !== null) && !validDownloadPath(location)) {
      setFeedback(t("groups.invalidPath", "Enter an absolute Mac folder path without . or .. segments."))
      return
    }
    const links = magnetLink.split(/[\n\r]+/).map(link => link.trim()).filter(Boolean)
    if (links.some(link => {
      try {
        const url = new URL(link)
        if (url.protocol === "magnet:") return !url.searchParams.has("xt")
        return !["https:", "http:"].includes(url.protocol) || !!url.username || !!url.password
      } catch {
        return true
      }
    })) {
      setFeedback(t("groups.invalidLink", "Use one magnet link or HTTP(S) torrent URL per line."))
      return
    }

    setIsAdding(true)
    setFeedback("")
    const failedLinks: string[] = []
    const failedFiles: TorrentUpload[] = []
    let added = 0
    let duplicates = 0
    for (const item of [...links, ...files]) {
      try {
        const args: Parameters<typeof rpc.addTorrent>[0] = {
          paused: !startImmediately,
          ...(location && { "download-dir": location }),
          ...(selection && { macGroup: selection }),
        }
        if (typeof item === "string") {
          args.filename = item
        } else {
          args.metainfo = await toBase64(item.file)
          if (item.metainfo) {
            const selected = new Set(item.selectedFileIndexes)
            const unwanted = item.metainfo.files.filter(file => !selected.has(file.index)).map(file => file.index)
            if (unwanted.length) args["files-unwanted"] = unwanted
          }
        }
        const result = await rpc.addTorrent(args)
        if (result["torrent-duplicate"]) duplicates++
        else if (result["torrent-added"]) added++
        else throw new Error("Missing add result")
      } catch {
        if (typeof item === "string") failedLinks.push(item)
        else failedFiles.push(item)
      }
    }
    setIsAdding(false)
    if (selection || snapshot) void refresh().catch(() => undefined)
    if (added) onSuccess?.()
    const failed = failedLinks.length + failedFiles.length
    if (failed || duplicates) {
      const summary = t("groups.addSummary", { added, duplicates, failed }, "Added {added} · Already present {duplicates} · Unconfirmed {failed}")
      if (failed) {
        setFiles(failedFiles)
        setMagnetLink(failedLinks.join("\n"))
        setFeedback(summary + ". " + t("groups.reviewAdd", "Check Transmission before retrying the remaining items."))
        return
      }
      toast.info(summary)
    } else {
      toast.success(t("common.add_success", "Torrent added successfully"))
    }
    setOpen(false)
    resetDialog()
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-2xl p-4 gap-3 sm:p-8 sm:gap-6 border-none bg-background shadow-2xl overflow-hidden! flex flex-col max-h-[calc(100dvh-2rem)]">
        <DialogHeader className="gap-2 shrink-0">
          <DialogTitle className="text-2xl font-medium tracking-tight">
            {t("common.add_torrent", "Add Torrent")}
          </DialogTitle>
          <DialogDescription className="hidden sm:block text-base font-medium opacity-70">
            {t(
              "common.add_torrent_desc",
              "Upload a .torrent file or paste a magnet link to start downloading.",
            )}
          </DialogDescription>
        </DialogHeader>

        <div inert={isAdding} className="flex min-h-0 flex-col gap-3 [&>*]:shrink-0 sm:gap-6 overflow-y-auto px-1">
          {(snapshot || selection) && (
            <div className="min-w-0 space-y-2">
              <p className="text-sm font-semibold">{t("groups.picker", "Transmission group")}</p>
              <GroupPicker groups={snapshot?.groups ?? []} value={stale ? null : selection?.group ?? null}
                defaultLabel={t("groups.automatic", "Automatic")}
                onChange={group => {
                  setSelection(group === null || !snapshot ? null : { group, revision: snapshot.revision })
                  setManualPath(null)
                  setFeedback("")
                }} />
              {stale && <p role="alert">{t("groups.stale", "Groups changed or became unavailable. Select a group again.")}</p>}
            </div>
          )}
          {magnetLink.trim() === "" && (
            <div className="space-y-4 animate-in fade-in slide-in-from-top-2 duration-300">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-medium uppercase tracking-widest text-muted-foreground/60">
                  <FileUp className="h-3.5 w-3.5" />{" "}
                  {t("common.torrent_file", "Torrent Files")}
                </div>
                {files.length > 0 && (
                  <span className="text-xs font-medium text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                    {files.length} {t("common.files", "files")}
                  </span>
                )}
              </div>

              <input
                type="file"
                ref={fileInputRef}
                className="hidden"
                accept=".torrent"
                multiple
                onChange={handleFileChange}
              />

              {files.length === 0 ? (
                <div
                  role="button"
                  tabIndex={0}
                  onKeyDown={e => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault()
                      fileInputRef.current?.click()
                    }
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  className={cn(
                    "border-2 border-dashed rounded-3xl p-3 sm:p-10 flex sm:flex-col items-center justify-center gap-2 sm:gap-4 transition-all cursor-pointer group",
                    isDragging
                      ? "border-primary bg-primary/10 scale-[0.98] shadow-inner"
                      : "border-muted-foreground/20 hover:border-primary/40 hover:bg-primary/5",
                  )}
                >
                  <div
                    className={cn(
                      "size-10 sm:size-16 shrink-0 rounded-full flex items-center justify-center transition-all duration-500",
                      isDragging
                        ? "bg-primary text-primary-foreground scale-110 rotate-12"
                        : "bg-muted text-muted-foreground group-hover:scale-110 group-hover:bg-primary/10 group-hover:text-primary",
                    )}
                  >
                    <FileUp className="h-8 w-8" />
                  </div>
                  <div className="text-center">
                    <p className="text-sm font-medium">
                      {isDragging
                        ? t("common.release_to_drop", "Release to drop files")
                        : t("common.drop_file", "Drop your files here")}
                    </p>
                    <p className="text-xs text-muted-foreground font-medium mt-1">
                      {t(
                        "common.file_support_desc",
                        "Supports .torrent files up to 10MB",
                      )}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="grid gap-2">
                    {files.map((upload) => {
                      return (
                        <div
                          key={upload.id}
                          className="overflow-hidden rounded-lg border border-muted/30 bg-muted/20"
                        >
                          <div className="flex items-center justify-between gap-3 p-3 group/file">
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <div className="h-9 w-9 rounded-lg bg-background flex items-center justify-center text-muted-foreground group-hover/file:text-primary transition-colors shrink-0">
                                <FileIcon className="h-4 w-4" />
                              </div>
                              <div className="flex flex-col min-w-0">
                                <span className="text-sm font-medium break-all whitespace-normal leading-tight">
                                  {upload.file.name}
                                </span>
                                <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">
                                  {formatSize(upload.file.size)}
                                  {upload.metainfo &&
                                    ` · ${upload.metainfo.files.length} ${t("common.files", "files")}`}
                                </span>
                              </div>
                            </div>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 shrink-0"
                              onClick={() => removeFile(upload.id)}
                              title={t("common.remove", "Remove")}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>

                          {!upload.metainfo && !upload.metainfoParsed && (
                            <div className="flex items-center gap-2 border-t border-muted/30 px-4 py-3 text-xs text-muted-foreground">
                              <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                              {t(
                                "common.reading_torrent_files",
                                "Reading file list...",
                              )}
                            </div>
                          )}

                          {upload.metainfo && (
                            <TorrentFileSelector
                              files={upload.metainfo.files.map((torrentFile) => ({
                                index: torrentFile.index,
                                name: torrentFile.path,
                                length: torrentFile.length,
                                bytesCompleted: 0,
                              }))}
                              selectedFileIndexes={upload.selectedFileIndexes}
                              onSelectionChange={(indexes) =>
                                setUploadFileSelection(upload.id, indexes)
                              }
                            />
                          )}
                        </div>
                      )
                    })}
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full rounded-2xl border-dashed border-2 py-6 hover:bg-primary/5 hover:border-primary/40 text-muted-foreground hover:text-primary transition-all"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Plus className="mr-2 h-4 w-4" />{" "}
                    {t("common.add_more", "Add More Files")}
                  </Button>
                </div>
              )}
            </div>
          )}

          {magnetLink.trim() === "" && files.length === 0 && (
            <div className="relative animate-in fade-in duration-500">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-muted/50" />
              </div>
              <div className="relative flex justify-center text-xs uppercase tracking-widest font-medium text-muted-foreground bg-background px-4">
                {t("common.or", "Or")}
              </div>
            </div>
          )}

          {files.length === 0 && (
            <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
              <div className="flex items-center gap-2 text-sm font-medium uppercase tracking-widest text-muted-foreground/60">
                <Link className="h-3.5 w-3.5" />{" "}
                {t("groups.links", "Magnet links or torrent URLs")}
              </div>
              <div className="relative group">
                <Textarea
                  aria-label={t("groups.links", "Magnet links or torrent URLs")}
                  value={magnetLink}
                  onChange={(e) => setMagnetLink(e.target.value)}
                  placeholder={t(
                    "common.magnet_placeholder",
                    "Paste magnet links here (one per line)...",
                  )}
                  className="min-h-20 sm:min-h-[120px] pl-4 pr-14 py-4 rounded-2xl bg-muted/30 border-none transition-all focus-visible:ring-2 focus-visible:ring-primary/20 font-mono text-base sm:text-xs w-full resize-none no-scrollbar"
                />
                <Button
                  variant="ghost"
                  size="icon"
                  className="absolute right-2 bottom-2 h-10 w-10 rounded-xl text-muted-foreground hover:text-primary hover:bg-primary/10 transition-all font-sans"
                  title={t("common.paste_clipboard", "Paste from clipboard")}
                  onClick={async () => {
                    try {
                      const text = await navigator.clipboard.readText()
                      setMagnetLink((prev) =>
                        prev ? `${prev}\n${text}` : text,
                      )
                    } catch {
                      setFeedback(t("groups.paste", "Clipboard unavailable. Paste directly into the link field."))
                    }
                  }}
                >
                  <Clipboard className="h-5 w-5" />
                </Button>
              </div>
            </div>
          )}

          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-medium uppercase tracking-widest text-muted-foreground/60">
              <FolderOpen className="h-3.5 w-3.5" />{" "}
              {t("common.save_location", "Save Location")}
            </div>
            <LocationInput
              value={location}
              onDefault={setDefaultPath}
              placeholder={t("groups.defaultFolder", "Transmission default folder")}
              onChange={setManualPath}
              className="h-14 rounded-2xl bg-muted/30 border-none transition-all focus-visible:ring-2 focus-visible:ring-primary/20 font-medium text-sm"
              menuClassName="w-[300px] sm:w-[400px]"
            />
            {location && <p className="break-all text-xs text-muted-foreground">{location}</p>}
          </div>
        </div>

        {feedback && <p role="alert" className="text-sm text-destructive">{feedback}</p>}
        <DialogFooter className="flex-col sm:flex-row sm:justify-between gap-1 sm:gap-4 pt-1 sm:pt-4 border-t border-muted/20 shrink-0">
          <button type="button" role="checkbox" aria-checked={startImmediately} disabled={isAdding}
            className="flex min-h-11 items-center gap-2 text-xs font-medium text-muted-foreground cursor-pointer select-none"
            onClick={() => setStartImmediately(!startImmediately)}
          >
            <div
              className={cn(
                "h-5 w-5 rounded-md border flex items-center justify-center transition-colors",
                startImmediately
                  ? "bg-primary border-primary text-primary-foreground"
                  : "border-muted-foreground/30 hover:border-primary/50",
              )}
            >
              {startImmediately && <Check className="h-3 w-3" />}
            </div>
            {t("common.start_immediately", "Start immediately")}
          </button>
          <div className="flex gap-3 justify-end">
            <Button
              variant="ghost"
              className="h-11 rounded-xl font-medium px-6"
              disabled={isAdding}
              onClick={() => handleOpenChange(false)}
            >
              {t("common.cancel", "Cancel")}
            </Button>
            <Button
              className="h-11 rounded-xl font-medium px-8 shadow-lg shadow-primary/20"
              disabled={
                isAdding || !!stale ||
                (files.length === 0 && !magnetLink.trim()) || files.some(file => !file.metainfoParsed) ||
                files.some(
                  (file) =>
                    file.metainfo && file.selectedFileIndexes.length === 0,
                )
              }
              onClick={handleSubmit}
            >
              {isAdding
                ? t("common.adding", "Adding...")
                : t("common.add_torrent", "Add Torrent")}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
