import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { GroupRule } from "@/lib/group-types"

const initial: GroupRule = { Type: "Comparison", KeyPath: "name", Modifier: 0, Operator: 99, Options: 3, Value: "" }
const select = "h-11 w-full min-w-0 rounded-lg border bg-background px-2"

function Rule({ rule, set, depth }: { rule: GroupRule; set: (value: GroupRule) => void; depth: number }) {
  if (rule.Type === "Compound") {
    const children = rule.Subpredicates
    const update = (Subpredicates: GroupRule[]) => set({ ...rule, Subpredicates })
    return <div className="grid min-w-0 gap-2">
      <select aria-label="Match conditions" className={select} value={rule.Compound}
        onChange={event => set({ ...rule, Compound: Number(event.target.value) })}>
        <option value={1}>Match all</option><option value={2}>Match any</option>
        {children.length === 1 && <option value={0}>Exclude match</option>}
      </select>
      {children.map((child, index) => <div key={index} className="grid min-w-0 gap-1 border-l-2 pl-2">
        <Rule rule={child} depth={depth + 1} set={next => update(children.map((item, i) => index === i ? next : item))} />
        {children.length > 1 && <Button variant="ghost" type="button" className="h-11" onClick={() =>
          update(children.filter((_, i) => i !== index))}>Remove condition</Button>}
      </div>)}
      {rule.Compound !== 0 && children.length < 32 && depth < 8 && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" className="h-11" onClick={() => update([...children, initial])}>Add condition</Button>
          {depth < 7 && <Button type="button" variant="outline" className="h-11" onClick={() =>
            update([...children, { Type: "Compound", Compound: 2, Subpredicates: [initial] }])}>Nest conditions</Button>}
        </div>
      )}
    </div>
  }
  return <div className="grid min-w-0 gap-2">
    <select aria-label="Match field" className={select} value={rule.KeyPath}
      onChange={event => {
        const KeyPath = event.target.value
        set({ ...rule, KeyPath, Modifier: ["name", "comment"].includes(KeyPath) ? 0 : 2 })
      }}>
      <option value="name">Torrent name</option><option value="comment">Comment</option>
      <option value="flatFileList.name">File name</option><option value="allTrackersFlat">Tracker URL</option>
    </select>
    {rule.Modifier !== 0 && <select aria-label="Match items" className={select} value={rule.Modifier}
      onChange={event => set({ ...rule, Modifier: Number(event.target.value) })}>
      <option value={2}>Any item</option><option value={1}>Every item</option>
    </select>}
    <select aria-label="Comparison" className={select} value={rule.Operator}
      onChange={event => set({ ...rule, Operator: Number(event.target.value) })}>
      <option value={99}>contains</option><option value={4}>is</option><option value={5}>is not</option>
      <option value={8}>starts with</option><option value={9}>ends with</option>
      <option value={6}>matches regular expression</option>
    </select>
    <Input aria-label="Match text" className="h-11" required maxLength={512} value={rule.Value ?? ""}
      onChange={event => set({ ...rule, Value: event.target.value })} autoCapitalize="none" autoCorrect="off" />
    <div className="flex flex-wrap gap-2">
      {["Ignore case", "Ignore accents"].map((label, index) => (
        <label key={label} className="flex min-h-11 items-center gap-2">
          <input type="checkbox" checked={!!(rule.Options & (1 << index))}
            onChange={() => set({ ...rule, Options: rule.Options ^ (1 << index) })} />{label}
        </label>
      ))}
    </div>
    {depth === 0 && <Button type="button" variant="outline" className="h-11" onClick={() =>
      set({ Type: "Compound", Compound: 1, Subpredicates: [rule, initial] })}>Add condition</Button>}
  </div>
}

export function NativeRuleEditor({ rule, automatic, change }: {
  rule: GroupRule | null; automatic: boolean; change: (rule: GroupRule | null, enabled: boolean) => void
}) {
  if (!rule) return <Button type="button" variant="outline" className="h-11"
    onClick={() => change({ Type: "Compound", Compound: 1, Subpredicates: [initial] }, true)}>Add automatic rule</Button>
  return <section className="grid min-w-0 gap-2 rounded-xl bg-muted/40 p-3">
    <label className="flex min-h-11 items-center gap-2 font-medium">
      <input type="checkbox" checked={automatic} onChange={() => change(rule, !automatic)} />Assign automatically
    </label>
    <Rule rule={rule} set={value => change(value, automatic)} depth={0} />
    <Button type="button" variant="ghost" className="h-11 text-destructive" onClick={() => change(null, false)}>Clear rule</Button>
  </section>
}
