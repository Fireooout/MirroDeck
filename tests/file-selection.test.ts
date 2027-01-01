import { describe, expect, it } from 'vitest'
import type { RemoteFileEntry } from '../src/shared/types'
import {
  computeRowSelection,
  getSelectAllState,
  summarizeSelection
} from '../src/shared/file-selection'

describe('file-selection helpers', () => {
  const paths = ['/a', '/b', '/c', '/d', '/e']

  it('handles plain single click selection', () => {
    const first = computeRowSelection(paths, new Set(['/a', '/b']), '/a', '/c')
    expect([...first.selected]).toEqual(['/c'])
    expect(first.anchor).toBe('/c')
  })

  it('handles Ctrl/Meta and checkbox toggles', () => {
    const add = computeRowSelection(paths, new Set(['/a']), '/a', '/c', { ctrlOrMeta: true })
    expect([...add.selected].sort()).toEqual(['/a', '/c'])
    expect(add.anchor).toBe('/c')

    const remove = computeRowSelection(paths, add.selected, add.anchor, '/a', { checkbox: true })
    expect([...remove.selected]).toEqual(['/c'])
    expect(remove.anchor).toBe('/a')
  })

  it('handles Shift forward/backward range selection and Shift+Ctrl union', () => {
    const fwd = computeRowSelection(paths, new Set(['/b']), '/b', '/d', { shift: true })
    expect([...fwd.selected]).toEqual(['/b', '/c', '/d'])
    expect(fwd.anchor).toBe('/b')

    const bwd = computeRowSelection(paths, fwd.selected, '/d', '/b', { shift: true })
    expect([...bwd.selected]).toEqual(['/b', '/c', '/d'])
    expect(bwd.anchor).toBe('/d')

    const union = computeRowSelection(paths, new Set(['/a']), '/c', '/e', {
      shift: true,
      ctrlOrMeta: true
    })
    expect([...union.selected].sort()).toEqual(['/a', '/c', '/d', '/e'])
    expect(union.anchor).toBe('/c')
  })

  it('falls back to single select when Shift has no valid anchor', () => {
    const res = computeRowSelection(paths, new Set(['/a']), '/missing', '/c', { shift: true })
    expect([...res.selected]).toEqual(['/c'])
    expect(res.anchor).toBe('/c')
  })

  it('computes select-all state accurately', () => {
    expect(getSelectAllState([], new Set(['/a']))).toBe('none')
    expect(getSelectAllState(paths, new Set())).toBe('none')
    expect(getSelectAllState(paths, new Set(['/a', '/c']))).toBe('partial')
    expect(getSelectAllState(paths, new Set(paths))).toBe('all')
    expect(getSelectAllState(['/a', '/b'], new Set(['/a', '/b', '/outside']))).toBe('all')
  })

  it('summarizes mixed file and directory selection bytes cleanly', () => {
    const entries: RemoteFileEntry[] = [
      {
        name: 'Photos',
        path: '/Photos',
        isDirectory: true,
        isSymlink: false,
        size: 4096,
        modified: '2026-01-01 10:00',
        permissions: 'drwxrwx--x'
      },
      {
        name: 'link',
        path: '/link',
        isDirectory: false,
        isSymlink: true,
        size: 100,
        modified: '2026-01-01 10:00',
        permissions: 'lrwxrwxrwx'
      },
      {
        name: 'a.jpg',
        path: '/a.jpg',
        isDirectory: false,
        isSymlink: false,
        size: 1200,
        modified: '2026-01-01 10:00',
        permissions: '-rw-rw----'
      },
      {
        name: 'b.mp4',
        path: '/b.mp4',
        isDirectory: false,
        isSymlink: false,
        size: 3800,
        modified: '2026-01-01 10:00',
        permissions: '-rw-rw----'
      }
    ]

    expect(summarizeSelection(entries, new Set(['/Photos', '/link', '/a.jpg', '/b.mp4']))).toEqual({
      totalCount: 4,
      fileCount: 2,
      dirCount: 2,
      totalFileBytes: 5000
    })
  })
})
