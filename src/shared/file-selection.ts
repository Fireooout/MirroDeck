import type { RemoteFileEntry } from './types'

export interface SelectionModifiers {
  ctrlOrMeta?: boolean
  shift?: boolean
  checkbox?: boolean
}

export type SelectAllState = 'none' | 'partial' | 'all'

export interface SelectionSummary {
  totalCount: number
  fileCount: number
  dirCount: number
  totalFileBytes: number
}

export function computeRowSelection(
  orderedPaths: string[],
  currentSelected: ReadonlySet<string>,
  anchorPath: string | null,
  clickedPath: string,
  modifiers: SelectionModifiers = {}
): { selected: Set<string>; anchor: string | null } {
  const { ctrlOrMeta = false, shift = false, checkbox = false } = modifiers

  if (shift && anchorPath !== null) {
    const anchorIdx = orderedPaths.indexOf(anchorPath)
    const clickedIdx = orderedPaths.indexOf(clickedPath)
    if (anchorIdx !== -1 && clickedIdx !== -1) {
      const start = Math.min(anchorIdx, clickedIdx)
      const end = Math.max(anchorIdx, clickedIdx)
      const next = ctrlOrMeta ? new Set(currentSelected) : new Set<string>()
      for (let i = start; i <= end; i++) {
        next.add(orderedPaths[i])
      }
      return { selected: next, anchor: anchorPath }
    }
  }

  if (checkbox || ctrlOrMeta) {
    const next = new Set(currentSelected)
    if (next.has(clickedPath)) {
      next.delete(clickedPath)
    } else {
      next.add(clickedPath)
    }
    return { selected: next, anchor: clickedPath }
  }

  return { selected: new Set([clickedPath]), anchor: clickedPath }
}

export function getSelectAllState(
  visiblePaths: string[],
  selected: ReadonlySet<string>
): SelectAllState {
  if (visiblePaths.length === 0) return 'none'
  let count = 0
  for (const p of visiblePaths) {
    if (selected.has(p)) count++
  }
  if (count === 0) return 'none'
  if (count === visiblePaths.length) return 'all'
  return 'partial'
}

export function summarizeSelection(
  entries: RemoteFileEntry[],
  selected: ReadonlySet<string>
): SelectionSummary {
  let totalCount = 0
  let fileCount = 0
  let dirCount = 0
  let totalFileBytes = 0

  for (const entry of entries) {
    if (!selected.has(entry.path)) continue
    totalCount++
    if (entry.isDirectory || entry.isSymlink) {
      dirCount++
    } else {
      fileCount++
      totalFileBytes += entry.size
    }
  }

  return { totalCount, fileCount, dirCount, totalFileBytes }
}
