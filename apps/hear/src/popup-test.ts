// AI 弹框样机（只在 dev 期用：http://127.0.0.1:5176/popup-test.html）
//
// 看三件事：带边框/圆角的文本容器在眼镜上长什么样；弹框里的回答能不能交给固件原生滚动（isEventCapture）；
// 弹框下面的字幕继续更新时，弹框的滚动位置会不会被打回顶部（CLAUDE.md 记的是「只更新别的容器不影响」）。
// 长按：切换弹框行数 4 ／ 5。双击退出。
import {
  waitForEvenAppBridge, TextContainerProperty, CreateStartUpPageContainer, RebuildPageContainer, TextContainerUpgrade, OsEventTypeList,
} from '@evenrealities/even_hub_sdk'

const bridge = await waitForEvenAppBridge()

const ANSWER = [
  '对方在问：明天下午三点的会能不能改到四点。',
  '可以这样回：',
  '· 四点可以，我这边没问题',
  '· 三点半之后都行，您定',
  '· 明天不太方便，后天上午可以吗',
  '补充：他提到会议室已经订了三点的，',
  '改时间的话可能要重新订。',
  '他还问了资料是不是今天能发过去。',
].join('\n')

const FEED = [
  '那个，明天下午的会，',
  '三点那个，能不能往后挪一点？',
  '我这边三点有个客户要来。',
  '四点的话应该没问题吧。',
  '会议室的话我再去问一下。',
  '资料今天能发过来吗？',
]

let rows = 4
let fed = 2
const INNER = 28
const PAD = 6
const boxH = () => rows * INNER + PAD * 2 + 2
const caps = () => FEED.slice(Math.max(0, fed - 4), fed)

function page() {
  const top = boxH() + 10
  const left = 288 - top   // 下面剩多少像素
  const capRows = Math.floor(left / INNER)
  const now = Math.min(2, capRows)
  const older = capRows - now
  const lines = caps()
  return {
    containerTotalNum: 4,
    textObject: [
      // 框和字分成两个容器：带 padding 的单容器滚起来字会压到边框上（实测），所以框只画线，字放在框里面一个正好 rows 行高的容器里滚
      new TextContainerProperty({
        xPosition: 12, yPosition: PAD + 1, width: 552, height: rows * INNER,
        borderWidth: 0, borderColor: 0, paddingLength: 0,
        containerID: 1, containerName: 'ai', content: ANSWER, textColor: 4, isEventCapture: 1,
      }),
      new TextContainerProperty({
        xPosition: 0, yPosition: 288 - capRows * INNER, width: 576, height: older * INNER,
        borderWidth: 0, borderColor: 0, paddingLength: 0,
        containerID: 2, containerName: 'older', content: lines.slice(0, -now).slice(-older).join('\n') || '　', textColor: 2,
      }),
      new TextContainerProperty({
        xPosition: 0, yPosition: 288 - now * INNER, width: 576, height: now * INNER,
        borderWidth: 0, borderColor: 0, paddingLength: 0,
        containerID: 3, containerName: 'now', content: lines.slice(-now).join('\n') || '　', textColor: 4,
      }),
      new TextContainerProperty({
        xPosition: 4, yPosition: 0, width: 568, height: boxH(),
        borderWidth: 1, borderColor: 5, borderRadius: 10, paddingLength: 0,
        containerID: 4, containerName: 'frame', content: '　', textColor: 1,
      }),
    ],
  }
}

let created = false
async function build() {
  const p = page()
  if (!created) {
    const r = await bridge.createStartUpPageContainer(new CreateStartUpPageContainer(p))
    created = true
    if (r === 0) { console.log('Page created: success'); return }
  }
  await bridge.rebuildPageContainer(new RebuildPageContainer(p))
  console.log('Page created: rebuilt rows=' + rows)
}
await build()

// 字幕每 3 秒进一句，只更新下面两个容器（看弹框的滚动位置会不会被打回顶部）
setInterval(() => {
  fed = fed >= FEED.length ? 2 : fed + 1
  const p = page()
  for (const c of p.textObject.slice(1, 3)) {
    void bridge.textContainerUpgrade(new TextContainerUpgrade({ containerID: c.containerID, containerName: c.containerName, content: c.content, textColor: c.textColor }))
  }
}, 3000)

bridge.onEvenHubEvent((event) => {
  const e = event.sysEvent?.eventType ?? event.textEvent?.eventType ?? OsEventTypeList.CLICK_EVENT
  console.log('[event]', JSON.stringify(event).slice(0, 120))
  if (e === OsEventTypeList.DOUBLE_CLICK_EVENT) void bridge.shutDownPageContainer(1)
  if (e === OsEventTypeList.LONG_PRESS_EVENT) { rows = rows === 4 ? 5 : 4; void build() }
})
