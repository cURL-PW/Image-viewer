import fs from 'node:fs/promises'
import path from 'node:path'
import {
  _electron as electron,
  expect,
  test,
  type ElectronApplication,
  type Page
} from '@playwright/test'
import { createFixture, writeImage, type Fixture } from './fixtures'

/**
 * 起動中に増えた画像を「更新」で取り込めることを確かめる。
 *
 * iCloud for Windows が後から置いた画像は、フォルダ監視の通知が来ないことがある。
 * IMAGE_VIEWER_DISABLE_WATCH=1 で監視を止めてその状態を再現し、
 * 更新ボタン・F5・ウィンドウに戻ったときの 3 つの経路で反映されるかを見る。
 */

const SHOTS = 'e2e/.output/screenshots'

test.describe.configure({ mode: 'serial' })

let fixture: Fixture
let app: ElectronApplication
let window: Page

const count = (): ReturnType<Page['locator']> => window.locator('.toolbar__count')
const refreshButton = (): ReturnType<Page['locator']> =>
  window.getByRole('button', { name: '更新' })

test.beforeAll(async () => {
  fixture = await createFixture()
  await fs.mkdir(SHOTS, { recursive: true })
  app = await electron.launch({
    args: [
      'out/main/index.js',
      '--root',
      fixture.root,
      `--user-data-dir=${fixture.userData}`,
      '--no-sandbox',
      '--disable-gpu'
    ],
    env: {
      ...process.env,
      ELECTRON_DISABLE_SECURITY_WARNINGS: '1',
      IMAGE_VIEWER_DISABLE_WATCH: '1'
    }
  })
  window = await app.firstWindow()
  await window.waitForLoadState('domcontentloaded')
  await expect(count()).toHaveText('8 枚', { timeout: 30_000 })
})

test.afterAll(async () => {
  await app?.close()
  await fs.rm(path.dirname(fixture.root), { recursive: true, force: true })
})

test('監視が拾わない追加も、更新ボタンで一覧に出る', async () => {
  await writeImage(path.join(fixture.root, 'IMG_0101.png'), 2)
  await writeImage(path.join(fixture.root, 'IMG_0102.png'), 3)
  // 監視を止めているので、待っても増えない
  await window.waitForTimeout(1500)
  await expect(count()).toHaveText('8 枚')

  await expect(refreshButton()).toBeEnabled()
  await window.locator('.toolbar').screenshot({ path: `${SHOTS}/refresh-button.png` })
  await refreshButton().click()
  await expect(count()).toHaveText('10 枚', { timeout: 15_000 })
  await expect(window.locator('.cell')).toHaveCount(10)
  await window.screenshot({ path: `${SHOTS}/refresh-after.png` })
})

test('F5 でも取り直し、消えた画像は一覧から外れる', async () => {
  await fs.rm(path.join(fixture.root, 'IMG_0101.png'))
  await writeImage(path.join(fixture.root, 'IMG_0103.png'), 4)
  await window.keyboard.press('F5')
  await expect(count()).toHaveText('10 枚', { timeout: 15_000 })
  await expect(window.locator('.cell[title*="IMG_0101"]')).toHaveCount(0)
  await expect(window.locator('.cell[title*="IMG_0103"]')).toHaveCount(1)
})

test('ウィンドウに戻ったとき、前回から時間が経っていれば自動で取り直す', async () => {
  await writeImage(path.join(fixture.root, 'IMG_0104.png'), 5)

  // 直後に戻っても走らない (3 分以内は間引く)
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].emit('focus'))
  await window.waitForTimeout(1500)
  await expect(count()).toHaveText('10 枚')

  // main の時計を 10 分進めてから戻る
  await app.evaluate(({ BrowserWindow }) => {
    const realNow = Date.now.bind(Date)
    Date.now = () => realNow() + 10 * 60 * 1000
    BrowserWindow.getAllWindows()[0].emit('focus')
  })
  await expect(count()).toHaveText('11 枚', { timeout: 15_000 })
})
