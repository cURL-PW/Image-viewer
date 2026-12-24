import { _electron as electron, expect, test } from '@playwright/test'
import { createFixture, removeFixture } from './fixtures'

/**
 * アプリのアイコンが Electron の既定のものではなく、build/icon.png になっていることを確かめる。
 * (Windows / Linux はウィンドウにアイコンを指定する。mac は .app のアイコンが使われる)
 */
test('ウィンドウのアイコンにアプリのアイコンを使う', async () => {
  const fixture = await createFixture()
  const app = await electron.launch({
    args: [
      'out/main/index.js',
      '--root',
      fixture.root,
      `--user-data-dir=${fixture.userData}`,
      '--no-sandbox',
      '--disable-gpu'
    ],
    env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: '1' }
  })
  try {
    await app.firstWindow()
    // メインプロセスがウィンドウに渡すのと同じ場所 (out/main から見た ../../build/icon.png) を読む。
    // out/main/index.js を直接起動しているので getAppPath() は out/main になる
    const icon = await app.evaluate(({ app: electronApp, nativeImage }) => {
      const image = nativeImage.createFromPath(`${electronApp.getAppPath()}/../../build/icon.png`)
      return { empty: image.isEmpty(), ...image.getSize() }
    })
    expect(icon.empty).toBe(false)
    expect(icon.width).toBe(1024)
    expect(icon.height).toBe(1024)
  } finally {
    await app.close()
    await removeFixture(fixture)
  }
})
