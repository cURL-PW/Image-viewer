/**
 * main / preload / renderer で共有する型定義。IPC の契約はここに集約する。
 */

/** WD14 の selected_tags.csv に準拠したカテゴリ番号。 */
export const TagCategory = {
  General: 0,
  Character: 4,
  Rating: 9
} as const
export type TagCategoryValue = (typeof TagCategory)[keyof typeof TagCategory]

export const SUPPORTED_EXTENSIONS = [
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.bmp',
  '.avif',
  // iPhone / iCloud の既定形式。Chromium も sharp も直接は扱えないため
  // WASM 版 libheif で復号し、表示用に変換して配信する
  '.heic',
  '.heif'
] as const

export interface ImageRecord {
  id: number
  /** ルートフォルダからの相対パス (posix 区切り) */
  relPath: string
  /** 相対ディレクトリ。ルート直下は '' */
  dirPath: string
  fileName: string
  mtime: number
  size: number
  width: number | null
  height: number | null
  /** タグ付け済みのモデル ID。null なら未スキャン */
  scannedModel: string | null
  scanError: string | null
  /** 表示上の回転 (時計回りの度数: 0 / 90 / 180 / 270)。元ファイルは変えない */
  rotation: number
  /** お気に入り (★) */
  favorite: boolean
}

export interface FolderNode {
  /** 相対ディレクトリパス。ルートは '' */
  path: string
  name: string
  /** 配下 (再帰) の画像枚数 */
  count: number
  children: FolderNode[]
}

export interface TagInfo {
  id: number
  name: string
  category: number
  /** 現在のスコープ内での出現枚数 */
  count: number
}

export interface ImageTag {
  id: number
  name: string
  category: number
  confidence: number
  /** 手で足したタグか */
  manual?: boolean
}

export type SortKey = 'path' | 'name' | 'mtime' | 'size'
export type SortOrder = 'asc' | 'desc'
export type TagMode = 'and' | 'or'

export interface ImageQuery {
  /** 相対ディレクトリ。'' でルート全体 */
  dir: string
  recursive: boolean
  includeTags: number[]
  excludeTags: number[]
  tagMode: TagMode
  sortKey: SortKey
  sortOrder: SortOrder
  /**
   * ファイル名・パスの検索語。ルートからの相対パスに部分一致 (大文字小文字は区別しない)。
   * 空白区切りで複数語を入れると、すべてを含むものに絞る
   */
  search?: string
  /** お気に入りだけに絞る */
  favoritesOnly?: boolean
}

/**
 * 保存した絞り込み条件の中身。
 * フォルダは含めない (呼び出しても今見ているフォルダのまま条件だけを当てる)
 */
export interface SavedFilterData {
  includeTags: number[]
  excludeTags: number[]
  tagMode: TagMode
  search: string
  favoritesOnly: boolean
  sortKey: SortKey
  sortOrder: SortOrder
}

/** 保存した絞り込み条件。ライブラリごとに持つ */
export interface SavedFilter {
  id: number
  name: string
  data: SavedFilterData
}

export interface QueryResult {
  /** 絞り込み結果の画像 ID を表示順に並べたもの */
  ids: number[]
}

export interface RootInfo {
  id: number
  path: string
  /** 初回走査が完了しているか */
  indexed: boolean
}

/** 登録済みライブラリ (ルートフォルダ) の一覧の 1 件 */
export interface LibraryInfo {
  id: number
  path: string
  /** 表示名 (フォルダ名) */
  name: string
  /** 取り込み済みの画像枚数 */
  count: number
  /** フォルダが今も存在するか (外付けドライブを外した等で消えることがある) */
  available: boolean
  /** 現在開いているライブラリか */
  active: boolean
}

/** 読み込み時間の記録。どの経路が遅いのかを診断で見せるために種別を持つ */
export type ReadKind = 'stat' | 'thumbnail' | 'display'

export interface ReadSample {
  kind: ReadKind
  ms: number
}

export interface PlaceholderSample {
  name: string
  size: number
  blocks: number
  verdict: boolean
}

/** 設定画面に出す診断情報。実機で何が起きているかを手作業なしで確認するためのもの */
export interface CloudDiagnostics {
  /** 未ダウンロードの写真があるフォルダとみなしているか (案内用) */
  cloudFolder: boolean
  /** 自動読み込みを実際に止めているか */
  blocked: boolean
  reason: 'placeholder' | 'slow' | 'manual' | 'remembered' | null
  alwaysRead: boolean
  /** 走査の stat も止めているか (遅すぎて実体取得が疑われる場合) */
  statBlocked: boolean
  /** ファイル属性から作った正確な一覧を使えているか */
  exactIndex: boolean
  /** その一覧に入っている未ダウンロードファイルの数 */
  indexSize: number
  platform: string
  slowReadMs: number
  /** 直近の読み込み時間 (新しい順) */
  reads: ReadSample[]
  /** 直近のプレースホルダ判定 (新しい順) */
  placeholders: PlaceholderSample[]
}

/** デバッグログの状態 (設定画面に出す) */
export interface DebugLogInfo {
  enabled: boolean
  path: string
  /** 書き出し済みのバイト数。まだ無ければ 0 */
  size: number
}

export interface DownloadProgress {
  done: number
  total: number
  current: string | null
}

export interface ScanProgress {
  /** 今回のタグ付けで処理し終えた枚数 */
  done: number
  /** 今回のタグ付けの対象枚数 (開始時点で未タグ付けだった枚数。途中で増えた分は足す) */
  total: number
  /** 現在処理中のファイル名 */
  current: string | null
  /** 使用中の実行プロバイダ */
  provider: string | null
  state: 'idle' | 'preparing' | 'running' | 'paused' | 'error'
  /** モデル準備 (ダウンロード) の進捗 0-1。準備中以外は null */
  modelProgress: number | null
  message: string | null
  /** 未ダウンロードの写真があるフォルダとみなしているか (案内を出す条件) */
  cloudFolder: boolean
  /** 自動読み込みを実際に止めているか */
  cloudBlocked: boolean
  /** なぜクラウドモードに入ったか */
  cloudReason: 'placeholder' | 'slow' | 'manual' | 'remembered' | null
  /** 未ダウンロードとして飛ばした枚数 */
  notDownloaded: number
  /** 一括ダウンロードの進捗。実行していないときは null */
  download: DownloadProgress | null
}

export interface IndexProgress {
  /** ファイル走査で見つかった枚数 */
  found: number
  scanning: boolean
}

export interface LibraryChange {
  added: number[]
  updated: number[]
  removed: number[]
  /** フォルダ構成が変わったので再取得が必要 */
  treeDirty: boolean
}

export interface AppSettings {
  /** Hugging Face のリポジトリ ID */
  modelId: string
  generalThreshold: number
  characterThreshold: number
  /** 'auto' は CUDA → DirectML → CPU の順に試行 */
  provider: 'auto' | 'cpu'
  autoScan: boolean
  /** クラウド同期フォルダの未ダウンロード写真も自動で読み込む (既定は読み込まない) */
  alwaysReadCloudFiles: boolean
  /** ファイルに触れた操作をログへ記録する (原因調査用。既定で有効) */
  debugLog: boolean
  thumbnailSize: number
  /** 画像左右のページ送りクリック領域の比率 (0-0.5) */
  edgeClickRatio: number
  /**
   * 画像表示の下のタグ欄の高さ (px)。上端をドラッグして変える。
   * null は自動 (中身に合わせて最大 96px)
   */
  viewerTagsHeight: number | null
  sortKey: SortKey
  sortOrder: SortOrder
  /**
   * 「タグをコピー (除外あり)」で取り除くタグ。1 件 1 正規表現で、タグ名全体に一致させる
   * (照合は shared/tag-filter.ts)
   */
  copyExcludeTags: string[]
  /** ブラウザ拡張からの画像の取り込みを受け付ける (127.0.0.1 の受け口を開く) */
  browserImport: boolean
  /** 受け口のポート番号 */
  browserImportPort: number
}

/** 受け口の既定のポート */
export const BROWSER_IMPORT_DEFAULT_PORT = 47811

/** ブラウザ拡張の受け口の状態 (設定画面に出す) */
export interface ImportServerStatus {
  listening: boolean
  port: number | null
  /** 開けなかった理由。'in-use' はポートが他のアプリに使われている */
  error: 'in-use' | string | null
}

/**
 * ブラウザ拡張から届いた画像を取り込んだ結果。拡張への応答と、renderer への通知に使う。
 * - imported: Imported フォルダへ保存した
 * - duplicate: 同じ中身を前に取り込んでいたので保存しなかった
 * - no-library: ライブラリを開いていない
 * - unsupported: 画像として読めない (対応していない形式)
 */
export type BrowserImportResult =
  | { status: 'imported' | 'duplicate'; fileName: string; relPath: string }
  | { status: 'no-library' | 'unsupported' }

/** renderer に知らせる取り込みの結果 */
export interface BrowserImportEvent {
  status: 'imported' | 'duplicate'
  fileName: string
  /** 登録できた画像の ID (「表示」ボタン用) */
  id: number | null
}

/** ブラウザから取り込んだ画像の取り込み元 (情報パネルに出す) */
export interface ImageSource {
  pageUrl: string | null
  imageUrl: string | null
  /** 投稿者や投稿 ID を読み取れたサイト ('twitter' / 'pixiv') */
  site: string | null
  author: string | null
  postId: string | null
  importedAt: number
}

/**
 * 取り込んだ画像の保存先。ライブラリごとに選ぶ。
 * - imported: ライブラリ直下の Imported フォルダ
 * - root: ライブラリ直下 (iCloud 写真のようにサブフォルダを同期しないフォルダ向け)
 */
export type ImportTarget = 'imported' | 'root'

/** 設定画面で見せる受け口の情報 */
export interface BrowserImportInfo {
  status: ImportServerStatus
  /** 拡張の設定画面に貼り付けてもらう合言葉 */
  token: string
  /** 開いているライブラリの保存先。ライブラリを開いていなければ null */
  target: ImportTarget | null
}

/** タグ欄の高さの範囲 (px)。実際の上限は画面の高さでも抑える */
export const VIEWER_TAGS_MIN_HEIGHT = 40
export const VIEWER_TAGS_MAX_HEIGHT = 2000

export const DEFAULT_SETTINGS: AppSettings = {
  modelId: 'SmilingWolf/wd-eva02-large-tagger-v3',
  generalThreshold: 0.35,
  characterThreshold: 0.85,
  provider: 'auto',
  autoScan: true,
  alwaysReadCloudFiles: false,
  debugLog: false,
  thumbnailSize: 256,
  edgeClickRatio: 0.25,
  viewerTagsHeight: null,
  sortKey: 'path',
  sortOrder: 'asc',
  copyExcludeTags: [],
  browserImport: false,
  browserImportPort: BROWSER_IMPORT_DEFAULT_PORT
}

export const AVAILABLE_MODELS = [
  { id: 'SmilingWolf/wd-eva02-large-tagger-v3', label: 'EVA02 Large v3 (精度重視)' },
  { id: 'SmilingWolf/wd-vit-large-tagger-v3', label: 'ViT Large v3' },
  { id: 'SmilingWolf/wd-swinv2-tagger-v3', label: 'SwinV2 v3 (バランス)' },
  { id: 'SmilingWolf/wd-vit-tagger-v3', label: 'ViT v3 (速度重視)' },
  { id: 'SmilingWolf/wd-convnext-tagger-v3', label: 'ConvNeXt v3' }
] as const

/** IPC チャンネル名 */
export const IPC = {
  openFolder: 'library:openFolder',
  getRoot: 'library:getRoot',
  listLibraries: 'library:list',
  switchLibrary: 'library:switch',
  removeLibrary: 'library:remove',
  getTree: 'library:getTree',
  queryImages: 'library:queryImages',
  getImages: 'library:getImages',
  getImageInfo: 'library:getImageInfo',
  setRotation: 'library:setRotation',
  setFavorite: 'library:setFavorite',
  trashImages: 'library:trashImages',
  copyText: 'library:copyText',
  addTag: 'tags:add',
  removeTag: 'tags:remove',
  tagsForImages: 'tags:forImages',
  findSimilar: 'library:findSimilar',
  suggestTags: 'tags:suggest',
  listSavedFilters: 'filters:list',
  saveFilter: 'filters:save',
  renameSavedFilter: 'filters:rename',
  deleteSavedFilter: 'filters:delete',
  setFullScreen: 'window:setFullScreen',
  revealImage: 'library:revealImage',
  openImageExternal: 'library:openImageExternal',
  copyImage: 'library:copyImage',
  listTags: 'tags:list',
  refreshLibrary: 'library:refresh',
  scanControl: 'scan:control',
  getScanProgress: 'scan:getProgress',
  downloadFolder: 'library:downloadFolder',
  cancelDownload: 'library:cancelDownload',
  getDiagnostics: 'cloud:getDiagnostics',
  getLogInfo: 'log:getInfo',
  readLogTail: 'log:readTail',
  openLogFolder: 'log:openFolder',
  clearLog: 'log:clear',
  getSettings: 'settings:get',
  setSettings: 'settings:set',
  getBrowserImport: 'browserImport:get',
  regenerateImportToken: 'browserImport:regenerateToken',
  setImportTarget: 'browserImport:setTarget',
  // main → renderer
  eventLibraryChanged: 'event:libraryChanged',
  eventScanProgress: 'event:scanProgress',
  eventIndexProgress: 'event:indexProgress',
  eventImageTagged: 'event:imageTagged',
  eventRootChanged: 'event:rootChanged',
  /** マウスの「戻る」ボタン (Windows の app-command 経由) */
  eventGoBack: 'event:goBack',
  /** ウィンドウの全画面状態が変わった (F11 以外、OS の操作で変わることもある) */
  eventFullScreen: 'event:fullScreen',
  /** Ctrl + / Ctrl - / Ctrl 0 (Electron 標準の画面ズームの代わりにサムネイルの大きさを変える) */
  eventThumbZoom: 'event:thumbZoom',
  /** ブラウザ拡張から画像を取り込んだ */
  eventBrowserImport: 'event:browserImport'
} as const

/**
 * 右クリックメニューの「コピー」で何をクリップボードへ入れるか。
 * - image: 画像そのもの (HEIC も PNG に変換して入れる)
 * - path: フルパス
 * - name: ファイル名
 * - tags: 付与済みタグをカンマ区切りで
 * - tagsExcluded: tags から、設定の copyExcludeTags に一致するものを除いたもの
 */
export type CopyKind = 'image' | 'path' | 'name' | 'tags' | 'tagsExcluded'

export type ScanCommand = 'pause' | 'resume' | 'rescanAll' | 'retryErrors'

/** ごみ箱へ移した結果 */
export interface TrashResult {
  /** 移せた画像の ID */
  trashed: number[]
  /** 移せなかった枚数 (他のアプリが開いている等) */
  failed: number
}

export const IMAGE_PROTOCOL = 'app-image'
export const THUMB_PROTOCOL = 'app-thumb'

export function imageUrl(image: Pick<ImageRecord, 'id' | 'mtime'>): string {
  return `${IMAGE_PROTOCOL}://img/${image.id}?v=${image.mtime}`
}

/**
 * サムネイルの URL。
 * `epoch` は、未ダウンロードだったものが落ちてきたときに <img> を読み直させるための番号。
 * (雲タイルを表示済みの img は、URL が変わらない限り再要求しない)
 */
/** サムネイルの表示サイズの範囲と、Ctrl + ホイール 1 ノッチあたりの変化量 (px) */
export const THUMBNAIL_SIZE_MIN = 96
export const THUMBNAIL_SIZE_MAX = 512
export const THUMBNAIL_SIZE_STEP = 32
export const THUMBNAIL_SIZE_DEFAULT = 256

/**
 * 表示サイズに対して生成するサムネイルの大きさ。
 * 表示サイズをそのまま使うと、Ctrl + ホイールで 1 段変えるたびに全サムネイルを作り直すことになる。
 * 2 段階に丸め、256px 以下は 256px、それより大きければ 512px で作って縮めて表示する
 */
export function thumbnailGenerationSize(displaySize: number): number {
  return displaySize > THUMBNAIL_SIZE_DEFAULT ? THUMBNAIL_SIZE_MAX : THUMBNAIL_SIZE_DEFAULT
}

export function clampThumbnailSize(size: number): number {
  if (!Number.isFinite(size)) return THUMBNAIL_SIZE_DEFAULT
  return Math.min(THUMBNAIL_SIZE_MAX, Math.max(THUMBNAIL_SIZE_MIN, Math.round(size)))
}

/** 回転を 0 / 90 / 180 / 270 に揃える (負の値や 360 以上も受け付ける) */
export function normalizeRotation(degrees: number): number {
  if (!Number.isFinite(degrees)) return 0
  return (((Math.round(degrees / 90) * 90) % 360) + 360) % 360
}

export function thumbUrl(
  image: Pick<ImageRecord, 'id' | 'mtime'>,
  epoch = 0,
  generationSize = THUMBNAIL_SIZE_DEFAULT
): string {
  const suffix = epoch > 0 ? `&e=${epoch}` : ''
  // 生成サイズが変われば中身も変わるので、URL も変えてブラウザのキャッシュを使い分ける
  return `${THUMB_PROTOCOL}://img/${image.id}?v=${image.mtime}&s=${generationSize}${suffix}`
}
