"use client"

import { GroupButton } from "./group-picker"
import type { GroupLookup } from "@/lib/torrent-list-utils"
import { Link } from "react-router-dom"
import { Card, CardContent, CardHeader, CardTitle, CardFooter, CardAction } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import {
  ArrowDown,
  ArrowUp,
  Clock,
  Pause,
  Play,
  Pencil,
  Trash2,
} from "lucide-react"
import { EditTorrentDialog } from "@/components/torrents/edit-torrent-dialog"
import { cn } from "@/lib/utils"
import { formatSpeed, formatDuration, getStatusLabel, formatSizeParts, splitSpeed } from "@/lib/formatters"
import type { Torrent } from "@/lib/rpc-types"
import { useI18n } from "@/lib/i18n-context"

interface TorrentGridViewProps {
  paginatedTorrents: Torrent[]
  selectedIds: number[]
  onToggleSelect: (id: number) => void
  onToggleSelectAll: () => void
  filteredCount: number
  lookup: GroupLookup
  onGroup?: (torrent: Torrent) => void
  onSingleAction: (id: number, action: "start" | "stop" | "remove") => void
}

export function TorrentGridView({
  paginatedTorrents,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  filteredCount,
  lookup,
  onGroup,
  onSingleAction,
}: TorrentGridViewProps) {
  const { t } = useI18n()

  return (
    <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {filteredCount > 0 && <label className="col-span-full flex min-h-11 items-center gap-2 px-2 text-sm">
        <input type="checkbox" className="size-5" checked={selectedIds.length === filteredCount} onChange={onToggleSelectAll} />
        {t("common.select_all", "Select all")} ({filteredCount})
      </label>}
      {paginatedTorrents.map((torrent) => (
        <Card
          key={torrent.id}
          className="group relative min-w-0 gap-0 md:gap-4 shadow-md border-none overflow-hidden hover:shadow-xl hover:translate-y-[-4px] transition-all duration-300 bg-sidebar/30 flex flex-col py-0"
        >
          <CardHeader className="grid-cols-[minmax(0,1fr)_auto] px-3 pb-2 pt-3 md:px-5 border-b border-muted/50 bg-background/50">
            <div className="min-w-0 space-y-1">
              <Link to={`/torrents/detail?id=${torrent.id}`} className="block group-hover:text-primary transition-colors">
                <CardTitle className="text-heading-3 line-clamp-2 [overflow-wrap:anywhere] pr-2 cursor-pointer leading-tight" title={torrent.name}>
                  {torrent.name}
                </CardTitle>
              </Link>
              {onGroup && <GroupButton group={lookup(torrent)} onClick={() => onGroup(torrent)} />}
              <div className="flex flex-wrap items-center gap-2">
                <span className={cn(
                  "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium tracking-wide transition-colors",
                  torrent.status === 4 ? "bg-green-100 text-green-800 dark:bg-green-950/30 dark:text-green-400" :
                    torrent.status === 6 ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/30 dark:text-indigo-400" :
                      torrent.status === 0 ? "bg-muted text-muted-foreground/70" :
                        "bg-blue-100 text-blue-800 dark:bg-blue-950/30 dark:text-blue-400"
                )}>
                  {t(getStatusLabel(torrent.status))}
                </span>
                {Number.isInteger(torrent.queuePosition) && <span className="text-xs text-muted-foreground" title={t("groups.queue", "Queue")}>#{torrent.queuePosition + 1}</span>}
                <span className="text-label tracking-tighter whitespace-nowrap">
                  {(() => {
                    const parts = formatSizeParts(torrent.totalSize)
                    return (
                      <>
                        {parts.value} <span className="text-[10px] opacity-60 font-medium">{parts.unit}</span>
                      </>
                    )
                  })()}
                </span>
              </div>
            </div>
            <CardAction>
              <label className="flex size-11 cursor-pointer items-center justify-center">
                <input className="size-5" type="checkbox" checked={selectedIds.includes(torrent.id)} aria-label={torrent.name} onChange={() => onToggleSelect(torrent.id)} />
              </label>
            </CardAction>
          </CardHeader>
          <CardContent className="px-3 py-3 space-y-3 md:space-y-5 md:px-5 flex-1">
            {torrent.errorString && <p className="break-all text-sm text-destructive">{torrent.errorString}</p>}
            <div className="space-y-2">
              <div className="flex justify-between text-label">
                <span>{t('common.progress')}</span>
                <span className="text-primary">{(torrent.percentDone * 100).toFixed(1)}%</span>
              </div>
              <div className="w-full bg-muted/50 rounded-full h-2.5 overflow-hidden">
                <div
                  className="bg-primary h-full rounded-full transition-all duration-1000 shadow-[0_0_10px_rgba(var(--primary),0.4)]"
                  style={{ width: `${torrent.percentDone * 100}%` }}
                ></div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <p className="text-label sr-only md:not-sr-only">{t('stats.download_speed')}</p>
                <div className="flex items-center gap-1 text-green-500 text-heading-3 whitespace-nowrap">
                  <ArrowDown className="h-3 w-3" />
                  <span className="text-numeric">
                    {(() => {
                      const parts = splitSpeed(formatSpeed(torrent.rateDownload))
                      return (
                        <>
                          {parts.value} <span className="text-sm opacity-60 ml-0.5">{parts.unit}</span>
                        </>
                      )
                    })()}
                  </span>
                </div>
              </div>
              <div className="space-y-1 text-right">
                <p className="text-label sr-only md:not-sr-only">{t('stats.upload_speed')}</p>
                <div className="flex items-center justify-end gap-1 text-blue-500 text-heading-3 whitespace-nowrap">
                  <ArrowUp className="h-3 w-3" />
                  <span className="text-numeric">
                    {(() => {
                      const parts = splitSpeed(formatSpeed(torrent.rateUpload))
                      return (
                        <>
                          {parts.value} <span className="text-sm opacity-60 ml-0.5">{parts.unit}</span>
                        </>
                      )
                    })()}
                  </span>
                </div>
              </div>
            </div>
          </CardContent>
          <CardFooter className="bg-muted/10 px-3 py-1.5 border-t border-muted/50 flex justify-between items-center mt-auto">
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Clock className="h-4 w-4" />
              <span className="text-label lowercase">{formatDuration(torrent.eta)}</span>
            </div>
            <div className="flex gap-2">
              <EditTorrentDialog torrent={torrent}>
                <Button aria-label={t("common.edit")} variant="ghost" size="icon" className="size-11 hover:bg-primary/10 hover:text-primary transition-opacity rounded-full">
                  <Pencil className="h-4 w-4" />
                </Button>
              </EditTorrentDialog>
              <Button variant="ghost" size="icon" className="size-11 text-destructive hover:bg-destructive/10 hover:text-destructive transition-opacity rounded-full" aria-label={t("common.remove")} onClick={() => onSingleAction(torrent.id, "remove")}>
                <Trash2 className="h-4 w-4" />
              </Button>
              {torrent.status !== 0 ? (
                <Button variant="outline" size="icon" className="size-11 rounded-full border-muted-foreground/20 hover:bg-orange-500/10 hover:text-orange-500 transition-all hover:scale-110" aria-label={t("common.pause")} onClick={() => onSingleAction(torrent.id, "stop")}>
                  <Pause className="h-3.5 w-3.5" />
                </Button>
              ) : (
                <Button variant="outline" size="icon" className="size-11 rounded-full border-muted-foreground/20 hover:bg-green-500/10 hover:text-green-500 transition-all hover:scale-110" aria-label={t("common.resume")} onClick={() => onSingleAction(torrent.id, "start")}>
                  <Play className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          </CardFooter>
        </Card>
      ))}
    </div>
  )
}
