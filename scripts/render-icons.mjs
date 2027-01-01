// 일회성: 앱 아이콘 원본 그림(정사각 PNG)에서 public/icons 의 크기별 파일을 만든다.
// 실행: node scripts/render-icons.mjs <원본.png> [둥근 모양용 원본.png]   (원본은 저장소에 두지 않는다)
// 둘째 원본은 안드로이드(maskable)용 — 가장자리가 둥글게 잘려도 남도록 그림을 더 작게 앉힌 판. 안 주면 첫째를 같이 쓴다.
// 만든 뒤 용량을 줄이려고 256색으로 한 번 더 저장했다(Pillow quantize).
import { chromium } from '@playwright/test'
import { readFileSync } from 'node:fs'

const source = process.argv[2]
if (!source) throw new Error('원본 그림 경로를 주세요: node scripts/render-icons.mjs <원본.png>')
const dataUrl = (file) => `data:image/png;base64,${readFileSync(file).toString('base64')}`
const art = dataUrl(source)
const maskableArt = process.argv[3] ? dataUrl(process.argv[3]) : art

// round: 모서리를 둥글린 것(브라우저 탭·「any」 아이콘). 나머지는 꽉 찬 사각형 —
// iOS 와 안드로이드(maskable)는 기기가 직접 모양을 오려 낸다(투명 모서리는 검게 칠해진다).
const files = [
  { name: 'icon-192.png', size: 192, round: true },
  { name: 'icon-512.png', size: 512, round: true },
  { name: 'icon-maskable-192.png', size: 192, maskable: true },
  { name: 'icon-maskable-512.png', size: 512, maskable: true },
  { name: 'apple-touch-icon.png', size: 180 },
  { name: 'favicon.png', size: 64, round: true },
]

const browser = await chromium.launch()
for (const { name, size, round, maskable } of files) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  await page.setContent(
    `<style>html,body{margin:0;background:transparent}
     img{display:block;width:${size}px;height:${size}px;border-radius:${round ? '22%' : '0'}}</style>
     <img src="${maskable ? maskableArt : art}">`,
  )
  await page.locator('img').evaluate((img) => img.decode())
  await page.screenshot({ path: `public/icons/${name}`, omitBackground: true })
  await page.close()
}
await browser.close()
