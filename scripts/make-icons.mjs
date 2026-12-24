// アプリのアイコン (build/icon.svg) から配布用の画像を書き出す。
//   build/icon.png … 1024px。electron-builder が mac (icns) / Linux 用に変換し、ウィンドウのアイコンにも使う
//   build/icon.ico … Windows 用 (16〜256px を PNG のまま格納)
// アイコンを描き直したら `npm run icons` を実行して、生成物もコミットする。
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const buildDir = path.join(root, 'build')
const svg = await fs.readFile(path.join(buildDir, 'icon.svg'))

/** SVG を指定サイズの PNG にする (小さいサイズでも線がつぶれにくいよう高密度で描画してから縮小) */
function render(size) {
  return sharp(svg, { density: 300 }).resize(size, size).png().toBuffer()
}

await fs.writeFile(path.join(buildDir, 'icon.png'), await render(1024))

const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256]
const images = await Promise.all(ICO_SIZES.map(render))
const header = Buffer.alloc(6)
header.writeUInt16LE(0, 0) // 予約
header.writeUInt16LE(1, 2) // 種類: アイコン
header.writeUInt16LE(images.length, 4)
const entries = []
let offset = 6 + 16 * images.length
images.forEach((data, i) => {
  const size = ICO_SIZES[i]
  const entry = Buffer.alloc(16)
  entry.writeUInt8(size >= 256 ? 0 : size, 0) // 256px は 0 で表す
  entry.writeUInt8(size >= 256 ? 0 : size, 1)
  entry.writeUInt8(0, 2) // パレット数
  entry.writeUInt8(0, 3)
  entry.writeUInt16LE(1, 4) // プレーン数
  entry.writeUInt16LE(32, 6) // ビット深度
  entry.writeUInt32LE(data.length, 8)
  entry.writeUInt32LE(offset, 12)
  offset += data.length
  entries.push(entry)
})
await fs.writeFile(path.join(buildDir, 'icon.ico'), Buffer.concat([header, ...entries, ...images]))
console.log('build/icon.png と build/icon.ico を書き出しました')
