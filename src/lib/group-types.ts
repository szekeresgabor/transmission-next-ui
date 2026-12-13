// Transmission's native, allowlisted predicate schema. Numeric values are
// NSCompoundPredicateType and NSComparisonPredicate constants.
export type GroupRule =
  | { Type: "Compound"; Compound: number; Subpredicates: GroupRule[] }
  | { Type: "Comparison"; KeyPath: string; Modifier: number; Operator: number; Options: number; Value: string }

export interface NativeGroup {
  id: number
  name: string
  color: string
  directory: string | null
  automatic: boolean
  rule?: GroupRule | null
}

export interface GroupSnapshot {
  revision: string
  groups: NativeGroup[]
  assignments: { hash: string; group: number }[]
}

type Fields = Pick<NativeGroup, "name" | "directory" | "color"> & { rule?: GroupRule | null; automatic?: boolean }
export type GroupChange =
  | ({ action: "create" } & Fields)
  | ({ action: "update"; group: number } & Fields)
  | { action: "delete"; group: number }
  | { action: "move"; group: number; position: number }
  | { action: "assign"; group: number; hashes: string[] }

export type GroupRequest = { action: "get" } | (GroupChange & { revision: string })
