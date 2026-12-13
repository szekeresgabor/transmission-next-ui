import type { Torrent } from "@/lib/rpc-types"
import { useI18n } from "@/lib/i18n-context"
import type { NativeGroup } from "@/lib/native-groups"
import { cn } from "@/lib/utils"

export function GroupName({ group, wrap = false }: { group?: NativeGroup; wrap?: boolean }) {
  const { t } = useI18n()
  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-2">
      <span
        aria-hidden="true"
        className="size-3 shrink-0 rounded-full border border-foreground/20 bg-muted"
        style={{ backgroundColor: group?.color }}
      />
      <span className={wrap ? "[overflow-wrap:anywhere]" : "truncate"}>{group?.name || t("groups.none", "No group")}</span>
    </span>
  )
}

export function GroupButton({ group, onClick }: { group?: NativeGroup; onClick: () => void }) {
  const { t } = useI18n()
  return (
    <button
      type="button"
      title={t("groups.change", "Change group")}
      className="flex min-h-11 max-w-full items-center rounded-lg px-1 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground md:min-h-7"
      onClick={onClick}
    >
      <span className="sr-only">{t("groups.change", "Change group")} </span>
      <GroupName group={group} />
    </button>
  )
}

interface GroupPickerProps {
  groups: NativeGroup[]
  value: number | null
  onChange: (group: number | null) => void
  defaultLabel?: string
  counts?: ReadonlyMap<number, Torrent[]>
}

export function GroupPicker({ groups, value, onChange, defaultLabel, counts }: GroupPickerProps) {
  const { t } = useI18n()
  const choice = (id: number | null, group?: NativeGroup) => (
    <button
      type="button"
      key={id ?? "default"}
      aria-pressed={value === id}
      className={cn(
        "inline-flex min-h-11 min-w-0 items-center gap-1.5 rounded-xl border px-2.5 py-2 text-left text-[13px] font-medium hover:border-primary/60 last:odd:col-span-2 sm:grow sm:basis-40 sm:px-3 sm:text-sm",
        value === id ? "border-primary/60 bg-primary/10 text-primary" : "border-border bg-card",
      )}
      onClick={() => onChange(id)}
    >
      {id === null ? defaultLabel : <GroupName group={group} wrap />}
      {counts && <span className="ml-auto shrink-0 text-xs tabular-nums opacity-75">
        {id === null ? [...counts.values()].reduce((sum, items) => sum + items.length, 0) : counts.get(id)?.length ?? 0}
      </span>}
    </button>
  )
  return (
    <div role="group" aria-label={t("groups.picker", "Transmission group")} className="grid min-w-0 grid-cols-2 gap-1.5 sm:flex sm:flex-wrap">
      {defaultLabel && choice(null)}
      {groups.map(group => choice(group.id, group))}
      {choice(-1)}
    </div>
  )
}
