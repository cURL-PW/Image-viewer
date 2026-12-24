/**
 * タグ付け進捗の分母を「タグ付けを始めた時点で未タグ付けだった枚数」にするための集計。
 *
 * ライブラリ全体の枚数を分母にすると、数枚追加しただけでも
 * 「8,990 / 9,000」のようになり、あとどれだけかが分かりにくい。
 * そこで未タグ付けが 0 から増えた時点を 1 回分の始まりとし、
 * その時点の未タグ付け枚数を分母にする。
 */
export interface TagSession {
  rootId: number
  /** この回でタグ付けする枚数 (分母) */
  total: number
  /** この回で処理し終えた枚数 */
  done: number
  /** 未タグ付けが 0 になって、この回が終わったか */
  finished: boolean
}

/**
 * 最新の未タグ付け枚数から、表示する回の状態を求める。
 *
 * - 未タグ付けが 0 → 回を終える (直前の「N / N」を完了表示として残す)
 * - 回が無い・終わっている → その時点の未タグ付け枚数で新しい回を始める
 * - 途中で画像が増えた → 済んだ枚数が減らないよう、分母のほうを増やす
 */
export function nextTagSession(
  prev: TagSession | null,
  rootId: number,
  pending: number
): TagSession | null {
  const current = prev && prev.rootId === rootId ? prev : null
  if (pending <= 0) {
    return current ? { ...current, done: current.total, finished: true } : null
  }
  if (!current || current.finished) {
    return { rootId, total: pending, done: 0, finished: false }
  }
  const total = Math.max(current.total, current.done + pending)
  return { rootId, total, done: total - pending, finished: false }
}
