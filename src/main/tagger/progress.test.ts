import { describe, expect, it } from 'vitest'
import { nextTagSession, type TagSession } from './progress'

/** 未タグ付け枚数を順に与えて、最後の状態を返す。 */
function run(pendings: number[], rootId = 1, start: TagSession | null = null): TagSession | null {
  return pendings.reduce<TagSession | null>((s, p) => nextTagSession(s, rootId, p), start)
}

describe('nextTagSession', () => {
  it('開始時点の未タグ付け枚数を分母にする', () => {
    expect(run([5])).toMatchObject({ total: 5, done: 0, finished: false })
    expect(run([5, 3])).toMatchObject({ total: 5, done: 2 })
  })

  it('何も未タグ付けが無ければ回を作らない', () => {
    expect(run([0])).toBeNull()
  })

  it('0 になったら完了として N / N を残す', () => {
    expect(run([5, 2, 0])).toMatchObject({ total: 5, done: 5, finished: true })
  })

  it('完了後に画像が増えたら、その枚数で新しい回を始める', () => {
    expect(run([5, 0, 1])).toMatchObject({ total: 1, done: 0, finished: false })
    expect(run([5, 0, 1, 0])).toMatchObject({ total: 1, done: 1, finished: true })
  })

  it('途中で増えたら、済んだ枚数は保ったまま分母を増やす', () => {
    // 5 枚中 3 枚済んだところで 2 枚増えた → 残り 4
    expect(run([5, 2, 4])).toMatchObject({ total: 7, done: 3 })
  })

  it('ライブラリが替わったら新しい回にする', () => {
    const first = run([5, 2], 1)
    expect(nextTagSession(first, 2, 10)).toMatchObject({ rootId: 2, total: 10, done: 0 })
    expect(nextTagSession(first, 2, 0)).toBeNull()
  })
})
