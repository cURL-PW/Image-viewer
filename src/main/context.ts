import { BrowserWindow } from 'electron'
import { LAST_ROOT_KEY } from './settings'
import { listPlaceholders } from './win-placeholders'
import type { LibraryDb } from './db'
import type { ImportTarget } from '@shared/types'
import type { Library } from './library'
import type { ResolvedImage } from './protocol'
import type { SettingsStore } from './settings'
import type { CloudGuard } from './cloud-guard'
import { debugLog } from './debug-log'
import type { DebugLog } from './debug-log'
import type { DerivedImageCache } from './image-cache'
import type { TaggerService } from './tagger/service'
import type { ImportServer } from './import-server'

export interface AppContext {
  db: LibraryDb
  library: Library
  thumbs: DerivedImageCache
  /** HEIC など、ブラウザが直接表示できない形式の表示用トランスコード */
  display: DerivedImageCache
  settings: SettingsStore
  guard: CloudGuard
  tagger: TaggerService
  /** ファイルに触れた操作の記録 (設定画面から参照・停止できる) */
  log: DebugLog
  /** ブラウザ拡張から画像を受け取る受け口 (設定で有効にしたときだけ開く) */
  importServer: ImportServer
  resolve: (id: number) => ResolvedImage | null
}

/** クラウド判定をルートごとに覚えておくための設定キー。 */
export function cloudModeKey(rootPath: string): string {
  return `cloud_mode:${rootPath}`
}

/** 取り込み先をルートごとに覚えておくための設定キー。 */
export function importTargetKey(rootPath: string): string {
  return `import_target:${rootPath}`
}

/** そのルートの取り込み先。未設定なら Imported フォルダ */
export function loadImportTarget(db: LibraryDb, rootPath: string): ImportTarget {
  return db.getSetting(importTargetKey(rootPath)) === 'root' ? 'root' : 'imported'
}

/**
 * ルートフォルダを開く。
 *
 * 走査は `setRoot` の中で即座に始まり、その走査自体が `fs.stat` でファイルを開く
 * (= クラウドではダウンロードが走る) ため、**門番の状態を決めてから**開くこと。
 * 以前クラウドと判定したフォルダは、また数枚落として確かめ直さずに済むよう記憶を復元する。
 */
export async function openRoot(ctx: AppContext, rootPath: string): Promise<number> {
  const remembered = ctx.db.getSetting(cloudModeKey(rootPath)) === '1'
  debugLog().log({
    kind: 'open-root',
    decision: remembered ? 'blocked' : 'allowed',
    target: rootPath,
    note: remembered ? '前回クラウドと判定したフォルダ' : ''
  })
  ctx.guard.reset(remembered)

  const rootId = await ctx.library.setRoot(rootPath)
  ctx.db.setSetting(LAST_ROOT_KEY, String(rootId))
  ctx.tagger.notifyLibraryChanged()

  // 属性から未ダウンロードの一覧を作る。列挙はファイルのデータを読まないので
  // ダウンロードは起きない。走査と並行して進め、できあがったら門番へ渡す。
  void refreshPlaceholderIndex(ctx, rootPath)
  return rootId
}

/** 開いているライブラリを閉じ、何も開いていない状態にする。 */
export async function closeRoot(ctx: AppContext): Promise<void> {
  await ctx.library.close()
  ctx.guard.reset(false)
  ctx.guard.setPlaceholderIndex(null)
  ctx.db.setSetting(LAST_ROOT_KEY, '')
  ctx.tagger.notifyLibraryChanged()
}

/**
 * ファイル属性による未ダウンロード一覧を作り直す。
 * Windows 以外や PowerShell が使えない環境では null になり、
 * 「遅さの回路遮断器」だけで守る従来の動作へフォールバックする。
 */
export async function refreshPlaceholderIndex(
  ctx: AppContext,
  rootPath: string,
  { partial = true }: { partial?: boolean } = {}
): Promise<void> {
  const paths = await listPlaceholders(rootPath, {
    // 9 万件の列挙は数十秒かかる。終わるまで 1 枚も弾けない状態にしないよう、
    // 途中経過をそのつど門番へ渡す。作り直し (更新) のときは前の一覧が使えるので、
    // 途中経過で置き換えると既知の未ダウンロードを取りこぼす。終わってから差し替える
    onProgress: partial
      ? (partialPaths) => {
          if (ctx.library.currentRootPath !== rootPath) return
          ctx.guard.setPlaceholderIndex(partialPaths, false)
        }
      : undefined
  })
  // 待っている間にフォルダが切り替わっていたら捨てる
  if (ctx.library.currentRootPath !== rootPath) return
  ctx.guard.setPlaceholderIndex(paths)
  ctx.tagger.notifyLibraryChanged()
}

/** ウィンドウに戻ったとき、前回の走査からこれだけ経っていれば取り直す */
export const FOCUS_REFRESH_INTERVAL = 3 * 60 * 1000

let placeholderRefresh: Promise<void> | null = null

/**
 * 開いているライブラリの差分を取り直す (更新ボタン・F5・ウィンドウ復帰時)。
 *
 * 起動中に iCloud などが置いた画像は、監視の通知が来ないことがある。差分走査で拾い、
 * 新しく見つかったものがあれば未ダウンロードの一覧も作り直す (一覧に無いと
 * 「ダウンロード済み」とみなしてサムネイル生成が実体を取りに行ってしまうため)。
 */
export async function refreshRoot(
  ctx: AppContext,
  reason: 'manual' | 'focus'
): Promise<boolean> {
  const rootPath = ctx.library.currentRootPath
  if (!rootPath) return false
  if (reason === 'focus') {
    const last = ctx.library.lastSyncTime
    if (last === 0 || Date.now() - last < FOCUS_REFRESH_INTERVAL) return false
  }
  debugLog().log({ kind: 'refresh', target: rootPath, note: reason })
  const result = await ctx.library.refresh()
  if (!result) return false
  if (result.added > 0 && !placeholderRefresh) {
    placeholderRefresh = refreshPlaceholderIndex(ctx, rootPath, { partial: false })
      .catch((error) => console.error('[library] 未ダウンロード一覧の作り直しに失敗', error))
      .finally(() => {
        placeholderRefresh = null
      })
  }
  return true
}

/** 開いている全ウィンドウへイベントを送る。 */
export function broadcast(channel: string, payload: unknown): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) window.webContents.send(channel, payload)
  }
}

/** 設定に合わせて受け口を開く / 閉じる */
export async function applyImportServerSettings(ctx: AppContext): Promise<void> {
  const { browserImport, browserImportPort } = ctx.settings.get()
  if (browserImport) await ctx.importServer.start(browserImportPort)
  else await ctx.importServer.stop()
}
