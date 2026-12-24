import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { LibraryChange } from '@shared/types'
import { LibraryDb } from './db'
import { Library } from './library'

/**
 * 起動中に iCloud for Windows が置いた画像は、フォルダ監視の通知が来ないことがある。
 * そのときでも「更新」(refresh) で差分を取り直せることを確かめる。
 */

let base: string
let root: string
let db: LibraryDb
let library: Library

function waitForScan(target: Library): Promise<void> {
  return new Promise((resolve) => {
    const listener = (progress: { scanning: boolean }): void => {
      if (progress.scanning) return
      target.off('indexProgress', listener)
      resolve()
    }
    target.on('indexProgress', listener)
  })
}

/** 監視の通知が届かない状態を作る (iCloud のプレースホルダーで起きうる) */
function stopWatching(target: Library): void {
  const internal = target as unknown as { watcher: { close(): void } | null }
  internal.watcher?.close()
  internal.watcher = null
}

beforeEach(async () => {
  base = await fsp.mkdtemp(path.join(os.tmpdir(), 'image-viewer-refresh-'))
  root = path.join(base, 'library')
  await fsp.mkdir(root, { recursive: true })
  await fsp.writeFile(path.join(root, 'IMG_0001.HEIC'), Buffer.alloc(16, 1))
  await fsp.writeFile(path.join(root, 'IMG_0002.HEIC'), Buffer.alloc(16, 1))
  db = new LibraryDb(path.join(base, 'library.db'))
  library = new Library(db)
  const scanned = waitForScan(library)
  await library.setRoot(root)
  await scanned
})

afterEach(async () => {
  await library.stop()
  db.close()
  await fsp.rm(base, { recursive: true, force: true })
})

describe('Library.refresh', () => {
  it('監視が拾わなかった追加と削除を取り直す', async () => {
    stopWatching(library)
    const rootId = library.currentRootId!
    expect([...db.allRelPaths(rootId).keys()].sort()).toEqual(['IMG_0001.HEIC', 'IMG_0002.HEIC'])

    await fsp.writeFile(path.join(root, 'IMG_0003.HEIC'), Buffer.alloc(16, 1))
    await fsp.rm(path.join(root, 'IMG_0001.HEIC'))

    const changes: LibraryChange[] = []
    library.on('change', (change) => changes.push(change))
    const result = await library.refresh()

    expect(result).toEqual({ added: 1, removed: 1 })
    expect([...db.allRelPaths(rootId).keys()].sort()).toEqual(['IMG_0002.HEIC', 'IMG_0003.HEIC'])
    // 一覧 (renderer) へも伝わる
    expect(changes.some((change) => change.added.length === 1)).toBe(true)
    expect(changes.some((change) => change.removed.length === 1)).toBe(true)
  })

  it('最後に走査を終えた時刻を覚えている (ウィンドウ復帰時の間引きに使う)', async () => {
    const before = library.lastSyncTime
    expect(before).toBeGreaterThan(0)
    await new Promise((resolve) => setTimeout(resolve, 5))
    await library.refresh()
    expect(library.lastSyncTime).toBeGreaterThan(before)
  })

  it('走査中は重ねて走らせない', async () => {
    await fsp.writeFile(path.join(root, 'IMG_0004.HEIC'), Buffer.alloc(16, 1))
    const first = library.refresh()
    expect(library.isIndexing).toBe(true)
    expect(await library.refresh()).toBeNull()
    expect(await first).not.toBeNull()
  })

  it('ライブラリを開いていなければ何もしない', async () => {
    await library.close()
    expect(await library.refresh()).toBeNull()
  })
})
