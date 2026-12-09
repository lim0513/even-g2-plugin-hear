// 手机侧界面（0.2.0 重做）。出发点：这个 App 是给听不见的人看字的，所以整页就是对话的文字 ——
// 不是「一个设置表单，下面附一个字幕框」。
//
//   上面固定：名字 + 版本号、一句话的状态（前面的记号和眼镜顶栏上的一模一样）、三个按钮（开始/暂停、清空眼镜、设置）
//   下面一截，三选一：
//     first   第一次打开、还没有 Soniox Key：只放「填 Key，保存并开始」这一件事
//     log     对话记录，不套框，铺满。正在说的那一句是整页最大的字；换了人说话前面有一道短线（眼镜上是每人一个圆圈数字）
//     sheet   设置。暂停后才进得来；分组，只有两个选择的用开关或二选一；「保存」吸在标题旁边
//
// 配色照 Even 给手机页的规范：底 #111111、强调色 #FEF991 只给「现在要点的按钮」和「开着」。
// **眼镜的绿色 #3CFA44 不出现在手机页上**（规范明说），所以状态不再用绿色小标签。
//
// 从旧版留下来的三条，都是真机上踩出来的，别改回去：
// - **滚动放在内层容器里，不靠整页滚动。**iOS 上点进输入框弹出键盘之后，整页滚动会卡住拉不动
//   （键盘弹出时系统会平移整个页面，之后页面自己的滚动位置就乱了）。所以 html/body 不滚，
//   外壳的高度跟着「键盘上方还剩多少」（visualViewport）走，里面那一截自己滚。
// - **有输入框的两截（第一次打开、设置）末尾留 30vh 空白。**点进靠下的输入框、键盘弹出来之后，
//   页面往下拉会出问题，最底下几项滚不进键盘上方；留出这段空白才拉得上来（根 CLAUDE.md）。
//   对话记录里没有输入框，不留 —— 留了的话最新的字会停在离底三成的地方。
// - **记录不整块重画**，一段发言一个节点、只换变了的（见 setCaptions）。整块重画在 iPhone 上会闪。
//
// 文案全部走 i18n.ts 的 t()；换语言时 main.ts 重新调一次 mountUi()。
import type { Settings } from './settings.ts'
import type { Item } from './captions.ts'
import { LANGUAGES, LANG_CODES, parseHints, langName } from 'even-kit/languages'
import { voicesFor, voiceLabel, defaultVoice, VOICE_IDS } from './voices.ts'
import { t, LANGS, LANG_NAMES } from './i18n.ts'
import { listModels, modelChoices, pickModel, isProvider, type AiProvider, type AiModelInfo, type AiImage, type Turn } from './ai.ts'
import { aiConfig } from './settings.ts'
import { shrinkImage as kitShrink } from 'even-kit/image'

export type Status = 'live' | 'paused' | 'connecting' | 'reconnecting' | 'quiet' | 'setup' | 'error'

export type UiHandlers = {
  onSave: (s: Settings) => void
  /**
   * 朗读开关被点了。**在点击的处理函数里同步调**：iOS 只让用户操作里建起来（或恢复）的声音出声，
   * main 要在这里面把 AudioContext 建好
   */
  onSpeak: (mode: SpeakMode) => void
  onPause: () => void
  onClear: () => void
  /** 手机上拍了／选了一张图（已缩到长边 1568px 的 JPEG）：让 AI 讲解。thumb 是给面板用的小图 data URL */
  onPhoto: (image: AiImage, thumb: string) => void
  /** 照片面板里的追问（打字或按住说话识别出来的） */
  onPhotoAsk: (question: string) => void
  /** 按住说话：按下开始收音，松手返回识别出的字（可能为空） */
  onHoldStart: () => void
  onHoldEnd: () => Promise<string>
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const el: Record<string, HTMLElement> = {}

// ── 模块状态（全部在函数之前声明：mountUi 之后的回调会读它们）──
/** 开发期 ?demo=1：没有 Key 也当作有，直接看记录（演示字幕）。生产里恒为 false */
const demoDev = import.meta.env.DEV && new URLSearchParams(location.search).has('demo')
// 开发期 ?diag=1 直接打开（模拟器里点不到手机页）。生产里恒为 false
let diagOn = import.meta.env.DEV && new URLSearchParams(location.search).has('diag')
/** 现在生效的设置。保存后换成新的（不重新 mount 的时候也要对） */
let cur: Settings
let handlers: UiHandlers
/** 下面那一截现在显示什么。没有 Key 时不看它，一律显示 first */
let view: 'log' | 'settings' | 'photo' = 'log'
let status: Status = 'setup'
/** 正在听（含连接中、重连中、安静断开）：设置进不去，要先暂停 */
let locked = false
let everLive = false
let shownSig: string[] = []
/** 状态下面那一行平时的内容；被临时提示盖住之后要换回来 */
let note: { text: string; kind: 'hint' | 'warn' } = { text: '', kind: 'hint' }
let flashTimer: ReturnType<typeof setTimeout> | null = null
/**
 * 朗读译文开着没有。**不保存**：每次打开都是关的，要用户在手机上点一下才开 ——
 * 一是免得没想到的时候从手机外放出声，二是那一下点击正好满足 iOS「页面被点过才能出声」的要求
 */
/** 手机页上的朗读开关（不保存，每次打开都是关的）：念译文、念原话、不念。两个一起开声音会叠，所以只能开一个 */
export type SpeakMode = 'dst' | 'src' | ''
let speakMode: SpeakMode = ''
let styled = false
let fitted = false

const needKey = () => !cur.apiKey && !demoDev

export function mountUi(settings: Settings, h: UiHandlers) {
  cur = settings
  handlers = h
  const app = document.getElementById('app')!
  // 只写网址的文字，不做成链接、也不带 https://：商店审核会扫包里出现的网址，不在 network.whitelist 里的会被点名，
  // 而这个地址应用自己从不访问（只是告诉用户去哪儿申请 Key）。长按可以整段选中复制
  const keyLink = '<span class="url">console.soniox.com</span>'
  const on = (b: boolean) => (b ? ' checked' : '')
  const sel = (v: string, c: string) => (v === c ? ' selected' : '')
  document.title = t('app.title')

  // 设置里的一行：左边说明，右边控件（开关、二选一、下拉、数字）
  const line = (label: string, hint: string, control: string, forId = '') =>
    `<div class="line"><label class="what"${forId ? ` for="${forId}"` : ''}>${label}${hint ? `<small>${hint}</small>` : ''}</label>${control}</div>`
  // 要打字的：说明在上，输入框占满一行
  const field = (label: string, hint: string, control: string, forId: string) =>
    `<div class="field"><label for="${forId}">${label}</label>${control}${hint ? `<p class="hint">${hint}</p>` : ''}</div>`
  const sw = (id: string, checked: boolean) => `<input id="${id}" class="sw" type="checkbox" role="switch"${on(checked)} />`
  const seg = (name: string, value: string, opts: [string, string][]) =>
    `<div class="seg" role="radiogroup">${opts.map(([v, text]) => `<label><input type="radio" name="${name}" value="${v}"${on(v === value)} /><span>${text}</span></label>`).join('')}</div>`
  const tv = settings.translate ? settings.target : ''

  app.innerHTML = `
    <div class="page">
    <div id="top" class="top">
      <div class="head"><h1>${t('app.title')}</h1><button id="ver" type="button" class="ver">v${esc(String(__APP_VERSION__))}</button></div>
      <div id="state" class="state idle"><span id="mark" class="mark">||</span><span id="status"></span></div>
      <p id="note" class="sub"></p>
      <div id="diag" class="diag"${diagOn ? '' : ' hidden'}></div>
      <div id="acts" class="acts">
        <button id="pause" type="button" class="go">${t('start')}</button>
        <button id="clear" type="button" class="plain">${t('clear')}</button>
        <button id="open" type="button" class="plain">${t('settings')}</button>
      </div>
      <div id="speak-row" class="line speak-row" hidden><label class="what">${t('speak')}<small id="speak-hint"></small></label>${seg('speakMode', speakMode || 'off', [['off', t('speak.off')], ['src', t('speak.src')], ['dst', t('speak.dst')]])}</div>
      <div id="ai-row" class="line speak-row" hidden><label class="what" for="photo">${t('ai.title')}<small>${t('ai.row.hint')}</small></label><button id="photo" type="button" class="plain">${t('photo')}</button><input id="photoFile" type="file" accept="image/*" hidden /></div>
    </div>

    <section id="ai-box" class="ai-live" hidden>
      <div id="ai-info" class="who"></div>
      <div id="ai-text" class="ai-text"></div>
    </section>

    <section id="first" class="first" hidden>
      <p class="lead">${t('first.lead')}</p>
      <div class="field">
        <label for="firstKey">Soniox API Key</label>
        <input id="firstKey" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${t('apiKey.placeholder')}" />
        <p class="hint">${t('first.hint', { link: keyLink })}</p>
      </div>
      <div class="acts"><button id="firstGo" type="button" class="go">${t('first.go')}</button></div>
    </section>

    <section id="photo-panel" class="sheet photo" hidden>
      <div class="sheet-head"><h2>${t('photo.title')}</h2><button id="photoClose" type="button" class="plain">${t('photo.close')}</button></div>
      <div id="photo-body" class="photo-body">
        <img id="photoThumb" class="photo-thumb" alt="" />
        <div id="photoChat" class="photo-chat"></div>
      </div>
      <div class="ask-bar">
        <textarea id="q" rows="1" placeholder="${t('photo.ask')}" autocapitalize="sentences"></textarea>
        <button id="hold" type="button" class="plain hold">${t('photo.hold')}</button>
        <button id="send" type="button" class="go">${t('photo.send')}</button>
      </div>
    </section>

    <main id="log" class="log">
      <div id="cap-empty" class="empty"><p>${t('caps.empty')}</p><p>${t('glasses.help')}</p></div>
      <div id="cap-list" class="cap-list" hidden></div>
    </main>

    <section id="sheet" class="sheet" hidden>
      <div class="sheet-head"><h2>${t('settings')}</h2><span id="saved" class="saved" aria-live="polite"></span></div>

      <div class="group"><h3>${t('grp.tr')}</h3>
        ${line(t('translate'), '', `<select id="target"><option value=""${sel('', tv)}>${t('translate.off')}</option>${LANGUAGES.map((l) => `<option value="${l.code}"${sel(l.code, tv)}>${esc(l.name)} (${l.code})</option>`).join('')}</select>`, 'target')}
        ${line(t('tgtSpeech'), t('tgtSpeech.one'), sw('tgtSpeech', settings.showTargetSpeech), 'tgtSpeech')}
      </div>

      <div class="group"><h3>${t('grp.speak')}</h3>
        ${line(t('speed'), t('speed.hint'), `<select id="speakSpeed">${[0.7, 0.8, 0.9, 1.0, 1.1, 1.2, 1.3].map((n) => `<option value="${n}"${sel(String(n), String(settings.speakSpeed))}>${n === 1 ? t('speed.normal') : n === 1.3 ? t('speed.fastest') : n.toFixed(1)}</option>`).join('')}</select>`, 'speakSpeed')}
        <div id="voices">${voiceRows(settings)}</div>
      </div>

      <div class="group"><h3>${t('grp.rec')}</h3>
        ${line(t('mic'), '', seg('mic', settings.mic, [['glasses', t('mic.glasses')], ['phone', t('mic.phone')]]))}
        ${line(t('endpoint'), t('endpoint.one'), seg('endpoint', settings.endpoint ? 'fast' : 'acc', [['acc', t('endpoint.acc')], ['fast', t('endpoint.fast')]]))}
        ${line(t('pauseSec'), t('pauseSec.hint'), `<input id="pauseSec" class="num" type="number" inputmode="decimal" min="0.5" max="3" step="0.1" value="${settings.pauseSec}" />`, 'pauseSec')}
        ${field(t('hints'), t('hints.hint'), `<input id="hints" type="text" autocapitalize="off" spellcheck="false" placeholder="ja, zh" value="${esc(settings.hints)}" />`, 'hints')}
        ${line(t('strict'), t('strict.hint'), sw('strict', settings.hintsStrict), 'strict')}
        ${field(t('terms'), t('terms.hint'), `<input id="terms" type="text" autocapitalize="off" spellcheck="false" placeholder="${esc(t('terms.placeholder'))}" value="${esc(settings.terms)}" />`, 'terms')}
        ${field(t('tt'), t('tt.hint'), `<textarea id="tt" rows="3" autocapitalize="off" spellcheck="false" placeholder="${esc(t('tt.placeholder')).split('\n').join('&#10;')}">${esc(settings.translationTerms)}</textarea>`, 'tt')}
      </div>

      <div class="group"><h3>${t('grp.glass')}</h3>
        ${line(t('lite'), t('lite.hint'), sw('lite', settings.lite), 'lite')}
        ${line(t('lite.rows'), '', `<select id="liteRows">${[1, 2, 3, 4, 5, 6].map((n) => `<option value="${n}"${sel(String(n), String(settings.liteRows))}>${n}</option>`).join('')}</select>`, 'liteRows')}
        ${line(t('lite.show'), '', seg('liteShow', settings.liteShow, [['dst', t('lite.dst')], ['src', t('lite.src')]]))}
        ${line(t('showSrc'), t('showSrc.one'), sw('showSrc', settings.showSource), 'showSrc')}
        ${line(t('tiers'), t('tiers.hint'), sw('tiers', settings.tiers), 'tiers')}
        ${line(t('bc'), t('bc.one'), sw('bc', settings.hideBackchannel), 'bc')}
        ${line(t('clearSec'), t('clearSec.hint'), `<input id="clearSec" class="num" type="number" inputmode="numeric" min="0" max="600" step="1" value="${settings.clearSec}" />`, 'clearSec')}
      </div>

      <div class="group"><h3>${t('grp.conn')}</h3>
        ${line(t('quiet'), `${t('quiet.hint')} ${t('cost.hint')}`, `<input id="quiet" class="num" type="number" inputmode="numeric" min="0" max="60" step="1" value="${settings.quietMin}" />`, 'quiet')}
      </div>

      <div class="group"><h3>${t('ai.title')}</h3>
        ${line(t('ai.provider'), t('ai.hint'), `<select id="aiProvider"><option value="anthropic"${sel('anthropic', settings.aiProvider)}>Claude (Anthropic)</option><option value="openai"${sel('openai', settings.aiProvider)}>OpenAI</option></select>`, 'aiProvider')}
        ${aiKeyFields('anthropic', 'Claude API Key', settings.claudeKey, settings.claudeModel, settings.claudeModels)}
        ${aiKeyFields('openai', 'OpenAI API Key', settings.openaiKey, settings.openaiModel, settings.openaiModels)}
      </div>

      <div class="group"><h3>${t('grp.key')}</h3>
        ${field('Soniox API Key', t('first.hint', { link: keyLink }), `<div class="key-wrap"><input id="apiKey" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${t('apiKey.placeholder')}" value="${esc(settings.apiKey)}" /><button id="revealKey" type="button" class="plain">${t('show')}</button></div>`, 'apiKey')}
        ${line(t('lang'), '', `<select id="lang"><option value="auto"${sel('auto', settings.lang)}>${t('lang.auto')}</option>${LANGS.map((l) => `<option value="${l}"${sel(l, settings.lang)}>${LANG_NAMES[l]}</option>`).join('')}</select>`, 'lang')}
      </div>

      <p class="foot">${t('glasses.help')}</p>
    </section>
    </div>`

  for (const id of ['state', 'mark', 'status', 'note', 'diag', 'acts', 'speak-row', 'speak-hint', 'pause', 'open', 'ai-box', 'ai-info', 'ai-text', 'first', 'log', 'cap-list', 'cap-empty', 'sheet', 'saved']) el[id] = $(id)
  shownSig = []
  // 点版本号：开关诊断读数（排查「用久了延迟变高」用，平时不显示）。读数出在状态下面
  $('ver').onclick = () => { diagOn = !diagOn; el.diag.hidden = !diagOn; el.diag.textContent = '' }
  $<HTMLButtonElement>('pause').onclick = () => handlers.onPause()
  $<HTMLButtonElement>('clear').onclick = () => handlers.onClear()
  // 拍照／选图：走普通的文件选择（iOS 会给「拍照／相册」的选单），不用 SDK 的相机相册接口 —— 那要多申请两项权限
  const photoFile = $<HTMLInputElement>('photoFile')
  $<HTMLButtonElement>('photo').onclick = () => photoFile.click()
  $<HTMLButtonElement>('photoClose').onclick = () => { view = 'log'; syncView() }
  const q = $<HTMLTextAreaElement>('q')
  const sendQ = () => {
    const text = q.value.trim()
    if (!text) return
    q.value = ''
    handlers.onPhotoAsk(text)
  }
  $<HTMLButtonElement>('send').onclick = sendQ
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendQ() } })
  // 按住说话（微信的手感）：按下开始收音、松手出字填进输入框，看一眼再发。长按不许弹系统菜单
  const hold = $<HTMLButtonElement>('hold')
  let holding = false
  hold.addEventListener('contextmenu', (e) => e.preventDefault())
  hold.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false })   // iOS：不掐掉这个，长按还是会选中文字
  hold.addEventListener('pointerdown', (e) => {
    e.preventDefault()
    if (holding) return
    holding = true
    hold.setPointerCapture(e.pointerId)
    hold.classList.add('on')
    hold.textContent = t('photo.release')
    handlers.onHoldStart()
  })
  const release = () => {
    if (!holding) return
    holding = false
    hold.classList.remove('on')
    hold.textContent = t('photo.hold')
    void handlers.onHoldEnd().then((text) => {
      if (!text) { flash(t('photo.heardNothing')); return }
      q.value = q.value.trim() ? q.value.trim() + ' ' + text : text
      q.focus()
    })
  }
  hold.addEventListener('pointerup', release)
  hold.addEventListener('pointercancel', release)
  photoFile.onchange = () => {
    const f = photoFile.files?.[0]
    photoFile.value = ''   // 同一张再选一次也要触发 change
    if (!f) return
    void shrinkImage(f).then((r) => handlers.onPhoto(r.image, r.thumb), (e: Error) => { console.warn('[photo]', e.message); flash(t('photo.bad')) })
  }
  // 朗读三选一。「译文」在翻译关着时按得动，但不会选上：带你去设置里选翻译语言（正在听的话先得暂停）
  for (const r of document.querySelectorAll<HTMLInputElement>('input[name="speakMode"]')) {
    r.onchange = () => {
      if (r.value === 'dst' && !(cur.translate && !!cur.target)) {
        setSpeakRadio(speakMode)
        if (locked) { flash(t('speak.needTrLive')); return }
        view = 'settings'
        syncView()
        refreshShown()
        flash(t('speak.needTr'))
        const target = $<HTMLSelectElement>('target')
        target.scrollIntoView({ block: 'center' })
        target.focus()
        return
      }
      speakMode = r.value === 'src' || r.value === 'dst' ? r.value : ''
      handlers.onSpeak(speakMode)
    }
  }
  // 设置：正在听的时候进不去。按钮不真的 disabled（那样点了没有任何反应，不知道为什么），而是点了告诉你要先暂停
  $<HTMLButtonElement>('open').onclick = () => {
    if (locked) { flash(t('settings.locked')); return }
    // 设置改一项存一项（见 commit），所以「关闭」就只是关闭。
    // 0.4.0 曾经是「保存」「关闭」两个按钮只有一个真的生效，用户几次忘了按保存；0.4.1 让关闭也保存，还是让人提心吊胆 —— 干脆不要保存这一步
    view = view === 'settings' ? 'log' : 'settings'
    syncView()
    refreshShown()
  }
  for (const p of ['anthropic', 'openai'] as AiProvider[]) {
    // 填完 Key 离开输入框：用新 Key 再查一次模型列表；粘贴／输入停手 0.8 秒也查（手机上填完直接离开，change 来得太晚）
    const inp = $<HTMLInputElement>('key-' + p)
    inp.addEventListener('change', () => void refreshModels(p))
    let keyTimer = 0
    inp.addEventListener('input', () => { clearTimeout(keyTimer); keyTimer = window.setTimeout(() => void refreshModels(p), 800) })
  }
  const showProvider = () => {
    const p = $<HTMLSelectElement>('aiProvider').value
    for (const q of ['anthropic', 'openai']) $('ai-' + q).hidden = q !== p
  }
  $<HTMLSelectElement>('aiProvider').addEventListener('change', () => { showProvider(); refreshShown() })
  showProvider()

  // 第一次打开：填 Key → 保存 → 直接开始
  const firstKey = $<HTMLInputElement>('firstKey')
  $<HTMLButtonElement>('firstGo').onclick = () => {
    const key = firstKey.value.trim()
    if (!key) { flash(t('first.need')); firstKey.focus(); return }
    cur = { ...cur, apiKey: key }
    view = 'log'
    handlers.onSave(cur)
    handlers.onPause()
  }

  const apiKey = $<HTMLInputElement>('apiKey')
  const reveal = $<HTMLButtonElement>('revealKey')
  reveal.onclick = () => {
    const show = apiKey.type === 'password'
    apiKey.type = show ? 'text' : 'password'
    reveal.textContent = t(show ? 'hide' : 'show')
  }
  // 不翻译时这两项不起作用，灰掉免得以为它管用
  const target = $<HTMLSelectElement>('target')
  const showSrc = $<HTMLInputElement>('showSrc')
  const tgtSpeech = $<HTMLInputElement>('tgtSpeech')
  // 简洁模式关着时它的两项不起作用；翻译关着时「翻译时显示」也不起作用；简洁模式开着时「最新两行更亮」「同时显示原话」不起作用
  const lite = $<HTMLInputElement>('lite')
  const liteRows = $<HTMLSelectElement>('liteRows')
  const liteShowLine = document.querySelector('input[name="liteShow"]')!.closest('.line')!
  const tiers = $<HTMLInputElement>('tiers')
  const syncTr = () => {
    const off = target.value === ''
    const on = lite.checked
    showSrc.disabled = tgtSpeech.disabled = off
    showSrc.closest('.line')!.classList.toggle('off', off || on)
    tgtSpeech.closest('.line')!.classList.toggle('off', off)
    liteRows.disabled = !on
    liteRows.closest('.line')!.classList.toggle('off', !on)
    liteShowLine.classList.toggle('off', !on || off)
    for (const r of document.querySelectorAll<HTMLInputElement>('input[name="liteShow"]')) r.disabled = !on || off
    tiers.closest('.line')!.classList.toggle('off', on)
    // picked() 定义在后面（TDZ），这里直接查
    const fast = (document.querySelector('input[name="endpoint"]:checked') as HTMLInputElement | null)?.value === 'fast'
    const pauseEl = $<HTMLInputElement>('pauseSec')
    pauseEl.disabled = fast
    pauseEl.closest('.line')!.classList.toggle('off', fast)
  }
  target.onchange = syncTr
  lite.onchange = syncTr
  for (const r of document.querySelectorAll<HTMLInputElement>('input[name="endpoint"]')) r.addEventListener('change', syncTr)
  syncTr()

  const picked = (name: string) => (document.querySelector(`input[name="${name}"]:checked`) as HTMLInputElement | null)?.value ?? ''
  // 每改一项就存一项：表单里任何控件 change 了就把整份设置收一遍交给 main。没有「保存」按钮，也就没有「忘了保存」
  const commit = () => {
    const prev = cur
    const tgt = target.value
    // 从 cur 展开：表单里没有的字段（epV 这种内部记号）要原样带着。0.1.12 是从头拼的，把 epV 弄丢了，
    // 结果每次保存后下一次启动都会把「一句话什么时候定稿」改回「准」
    const next: Settings = {
      ...cur,
      lang: $<HTMLSelectElement>('lang').value,
      apiKey: apiKey.value.trim(),
      // 下拉选了语言＝开翻译；选「关」只关开关，目标语言留着
      translate: tgt !== '' && LANG_CODES.has(tgt),
      target: tgt !== '' && LANG_CODES.has(tgt) ? tgt : cur.target,
      showSource: showSrc.checked,
      showTargetSpeech: tgtSpeech.checked,
      endpoint: picked('endpoint') === 'fast',
      pauseSec: Math.max(0.5, Math.min(3, Math.round((Number($<HTMLInputElement>('pauseSec').value) || 1.2) * 10) / 10)),
      hints: parseHints($<HTMLInputElement>('hints').value).join(', '),
      hintsStrict: $<HTMLInputElement>('strict').checked,
      terms: $<HTMLInputElement>('terms').value.trim(),
      translationTerms: $<HTMLTextAreaElement>('tt').value.trim(),
      tiers: tiers.checked,
      hideBackchannel: $<HTMLInputElement>('bc').checked,
      lite: lite.checked,
      liteRows: Math.max(1, Math.min(6, Number(liteRows.value) || 3)),
      liteShow: picked('liteShow') === 'src' ? 'src' : 'dst',
      speakSpeed: Math.max(0.7, Math.min(1.3, Number($<HTMLSelectElement>('speakSpeed').value) || 1.3)),
      voices: Object.fromEntries([...document.querySelectorAll<HTMLSelectElement>('#voices select[data-lang]')].filter((x) => VOICE_IDS.has(x.value)).map((x) => [x.dataset.lang!, x.value])),
      mic: picked('mic') === 'phone' ? 'phone' : 'glasses',
      quietMin: Math.max(0, Math.min(60, Number($<HTMLInputElement>('quiet').value) || 0)),
      clearSec: Math.max(0, Math.min(600, Math.round(Number($<HTMLInputElement>('clearSec').value) || 0))),
      aiProvider: isProvider($<HTMLSelectElement>('aiProvider').value) ? $<HTMLSelectElement>('aiProvider').value as AiProvider : 'anthropic',
      claudeKey: $<HTMLInputElement>('key-anthropic').value.trim(),
      claudeModel: pickModel('anthropic', modelChoices('anthropic', cur.claudeModels ?? []), $<HTMLSelectElement>('model-anthropic').value),
      openaiKey: $<HTMLInputElement>('key-openai').value.trim(),
      openaiModel: pickModel('openai', modelChoices('openai', cur.openaiModels ?? []), $<HTMLSelectElement>('model-openai').value),
    }
    cur = next
    // 翻译目标或周围语言变了，音色那几行跟着变（一种语言一行）
    const vb = $('voices')
    if (vb && voiceLangs(next).join() !== voiceLangs(prev).join()) vb.innerHTML = voiceRows(next)
    handlers.onSave(next)   // 换了界面语言的话 main.ts 会重新 mountUi，下面两行落在新的页面上
    syncView()
    showSaved()
  }
  $('sheet').addEventListener('change', commit)
  injectStyles()
  fitViewport()
  paintStatus()
  paintNote()
  syncView()
}

// ── Claude 的模型列表：打开设置时按 Key 实际查一遍 ──
// 查到了就换掉下拉框里的选项（正在选的那个保持选中），并记在 cur 里，下次保存时一起存下来；
// 查不到（没填 Key、没网、接口被拦）就保持原样，不打扰
/** 设置页第一次画下拉框：用上次查到的列表（没有就用后备的），选中项不在列表里就落到默认 */
function modelOptions(p: AiProvider, cached: AiModelInfo[], model: string): string {
  const list = modelChoices(p, cached)
  const picked = pickModel(p, list, model)
  return list.map((m) => `<option value="${esc(m.id)}"${m.id === picked ? ' selected' : ''}>${esc(m.name)}</option>`).join('')
}

/** 设置里一家 AI 的 Key + 模型。两家都画出来，选了哪家才显示哪家（showProvider） */
function aiKeyFields(p: AiProvider, label: string, key: string, model: string, cached?: AiModelInfo[]): string {
  return `<div id="ai-${p}" hidden>
        <div class="field"><label for="key-${p}">${label}</label><input id="key-${p}" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(key)}" /></div>
        <div class="line"><label class="what" for="model-${p}">${t('ai.model')}</label><select id="model-${p}">${modelOptions(p, cached ?? [], model)}</select></div>
      </div>`
}

/** 刷新设置里当前选中那家的模型列表 */
function refreshShown() {
  const v = $<HTMLSelectElement>('aiProvider')?.value ?? ''
  if (isProvider(v)) void refreshModels(v)
}

const modelsFor: Partial<Record<AiProvider, string>> = {}
async function refreshModels(p: AiProvider) {
  const key = ($<HTMLInputElement>('key-' + p)?.value ?? '').trim()
  if (!key || key === modelsFor[p]) return
  const found: AiModelInfo[] = await listModels(p, key)
  if (!found.length) return
  modelsFor[p] = key
  cur = p === 'anthropic' ? { ...cur, claudeModels: found } : { ...cur, openaiModels: found }
  fillModels(p, found, $<HTMLSelectElement>('model-' + p)?.value ?? '')
}

/**
 * main 在启动时后台查到模型列表后调（设置没打开过也先把下拉框换好）。
 * key＝查的时候用的那把 Key（同一把 Key 打开设置时就不再重复查）
 */
export function setModelList(p: AiProvider, key: string, found: AiModelInfo[], picked: string) {
  modelsFor[p] = key
  cur = p === 'anthropic' ? { ...cur, claudeModels: found, claudeModel: picked } : { ...cur, openaiModels: found, openaiModel: picked }
  fillModels(p, found, picked)
}

/** 把下拉框换成这份列表。want＝想选中的；还在列表里就保持，不在了（被官方标了停用）就落到默认的 */
function fillModels(p: AiProvider, found: AiModelInfo[], want: string) {
  const box = $<HTMLSelectElement>('model-' + p)
  if (!box) return
  const list = modelChoices(p, found)
  const picked = pickModel(p, list, want)
  box.textContent = ''
  for (const m of list) {
    const o = document.createElement('option')
    o.value = m.id
    o.textContent = m.name
    o.selected = m.id === picked
    box.appendChild(o)
  }
}

// ── 下面那一截显示哪一个 ──
/** 朗读会碰到哪些语言：翻译目标 + 周围会说的语言 */
function voiceLangs(s: Settings): string[] {
  return [...new Set([...(s.translate && s.target ? [s.target] : []), ...parseHints(s.hints)])]
}
/** 每种语言一行音色下拉框 */
function voiceRows(s: Settings): string {
  const sel = (v: string, c: string) => (v === c ? ' selected' : '')
  return voiceLangs(s).map((code) => {
    const picked = s.voices[code] ?? defaultVoice(code)
    const opts = voicesFor(code).map((x) => `<option value="${x.id}"${sel(x.id, picked)}>${esc(voiceLabel(x))}</option>`).join('')
    return `<div class="line"><label class="what" for="voice-${code}">${t('voice.for', { l: langName(code) })}</label><select id="voice-${code}" data-lang="${code}">${opts}</select></div>`
  }).join('')
}

let savedTimer: ReturnType<typeof setTimeout> | null = null
function showSaved() {
  if (!el.saved) return
  el.saved.textContent = t('saved')
  el.saved.classList.add('on')
  if (savedTimer) clearTimeout(savedTimer)
  savedTimer = setTimeout(() => el.saved?.classList.remove('on'), 1500)
}

function setSpeakRadio(m: SpeakMode) {
  const r = document.querySelector<HTMLInputElement>(`input[name="speakMode"][value="${m || 'off'}"]`)
  if (r) r.checked = true
}

function syncView() {
  if (!el.first) return
  const first = needKey()
  if (first || (locked && view === 'settings')) view = 'log'
  const settings = !first && view === 'settings'
  const photo = !first && view === 'photo'
  el.first.hidden = !first
  el.acts.hidden = first
  // 朗读：有 Key 就在。「译文」要开着翻译才有东西可念：翻译关着时那一格淡一点（点了会带去开翻译，见 mountUi）
  el['speak-row'].hidden = first
  // AI 解答是试验功能：所选那家没填 Key 就整行不显示（设置改一项存一项，commit 后会再走这里）
  $('ai-row').hidden = first || !aiConfig(cur)
  const trOn = cur.translate && !!cur.target
  document.querySelector<HTMLInputElement>('input[name="speakMode"][value="dst"]')?.closest('label')?.classList.toggle('dim', !trOn)
  el['speak-hint'].textContent = t(trOn ? 'speak.hint.tr' : 'speak.hint')
  if (!trOn && speakMode === 'dst') { speakMode = ''; setSpeakRadio(''); handlers.onSpeak('') }
  el.sheet.hidden = !settings
  $('photo-panel').hidden = !photo
  // 照片面板独占整页：顶部那一大块收起来，不然键盘一弹出来对话和输入栏就没地方了（真机实测）
  $('top').hidden = photo
  syncAiBox()
  el.log.hidden = first || settings || photo
  // 按钮一直叫「设置」：面板开着时高亮、再点收起。0.4.1 开着时改叫「关闭」，看着像要确认什么，用户总以为得先保存
  el.open.setAttribute('aria-expanded', settings ? 'true' : 'false')
  el.open.classList.toggle('on', settings)
  el.open.classList.toggle('locked', locked)
  el.open.setAttribute('aria-disabled', locked ? 'true' : 'false')
}

// ── 外壳高度跟着键盘走 ──
function fitViewport() {
  if (fitted) return
  fitted = true
  const vv = window.visualViewport
  const fit = () => {
    document.documentElement.style.setProperty('--vvh', `${Math.round(vv ? vv.height : window.innerHeight)}px`)
    // 键盘弹出时系统把整页往上推了：推回去，让内层容器自己滚（外壳已经缩到键盘上方了）
    if (vv && vv.offsetTop > 0) window.scrollTo(0, 0)
  }
  vv?.addEventListener('resize', fit)
  vv?.addEventListener('scroll', fit)
  window.addEventListener('resize', fit)
  fit()
  // 点进输入框：等键盘出来、外壳缩好，再把这个输入框滚到看得见的地方
  document.addEventListener('focusin', (e) => {
    const target = e.target as HTMLElement | null
    if (!target || !/^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName)) return
    if ((target as HTMLInputElement).type === 'checkbox' || (target as HTMLInputElement).type === 'radio') return
    if (target.id === 'q') return   // 追问框本来就贴在键盘上方，不用再滚
    setTimeout(() => target.scrollIntoView({ block: 'center', behavior: 'smooth' }), 350)
  })
}

// ── 记录 ──
// 手机上的记录这次打开期间不清，会越来越长（上万字）。每秒更新好几次，不能整个重写 ——
// 整块重画在 iPhone 上会闪（根 CLAUDE.md，meeting-notes 踩过）。所以一段发言一个节点，只换内容变了的那几段：
// 平时变的只有最后一段（正在说的），偶尔是前面某一段（译文晚到）。
// 「正在说的那一句用大字」不写在节点上，由 CSS 按「正在听 + 最后一段」来定，说完自己退回去，不用重画
const NL = String.fromCharCode(10)
function sayNode(src: string, dst: string, turn: boolean, translating: boolean): HTMLElement {
  const box = document.createElement('div')
  box.className = turn ? 'utt say turn' : 'utt say'
  const add = (cls: string, text: string) => { const d = document.createElement('div'); d.className = cls; d.textContent = text; box.appendChild(d) }
  // 原话小而暗，译文大而亮。没开翻译时只有原话，它就是主角，用亮的那种。
  // 只有译文没有原话的（别人直接说目标语言）同样是亮的
  if (src) add(translating || dst ? 'u-src' : 'u-dst', src)
  if (dst) add('u-dst', dst)
  return box
}
function aiNode(text: string): HTMLElement {
  const box = document.createElement('div')
  box.className = 'utt ai'
  const who = document.createElement('div')
  who.className = 'who'
  who.textContent = t('ai.who')
  const d = document.createElement('div')
  d.className = 'u-dst'
  d.textContent = text
  box.append(who, d)
  return box
}

/**
 * 正在写的 AI 回答：钉在记录上方，边写边出。text 为 null＝收起（写完的回答由 captions.note 插进记录里它出现的位置）。
 * info：状态或耗时，接在标题后面
 */
/** 打开照片面板：换上新图、清掉上一张的对话 */
export function openPhotoPanel(thumb: string) {
  const img = $<HTMLImageElement>('photoThumb')
  if (!img) return
  img.src = thumb
  $('photoChat').textContent = ''
  $<HTMLTextAreaElement>('q').value = ''
  view = 'photo'
  syncView()
}

/**
 * 照片面板里的对话：turns 是已经定下来的几轮，pending 是正在流式回来的那条（'' ＝ 还在想、null ＝ 没有）。
 * 只换变了的节点，不整块重写（iPhone 上整块重画会闪，根 CLAUDE.md）
 */
export function setPhotoChat(turns: Turn[], pending: string | null) {
  const list = $('photoChat')
  if (!list) return
  const rows: { role: 'user' | 'assistant'; text: string; pending?: boolean }[] = turns.map((x) => ({ role: x.role, text: x.text }))
  if (pending !== null) rows.push({ role: 'assistant', text: pending || '…', pending: true })
  rows.forEach((r, i) => {
    let node = list.children[i] as HTMLElement | undefined
    if (!node || node.dataset.role !== r.role) {
      const fresh = document.createElement('div')
      fresh.dataset.role = r.role
      fresh.className = r.role === 'user' ? 'utt me' : 'utt ai'
      const who = document.createElement('div')
      who.className = 'who'
      who.textContent = r.role === 'user' ? t('photo.me') : t('ai.who')
      const body = document.createElement('div')
      body.className = 'u-dst'
      fresh.append(who, body)
      if (node) list.replaceChild(fresh, node); else list.appendChild(fresh)
      node = fresh
    }
    const body = node.lastElementChild as HTMLElement
    if (body.textContent !== r.text) body.textContent = r.text
    node.classList.toggle('pending', !!r.pending)
  })
  while (list.children.length > rows.length) list.lastElementChild!.remove()
  const box = $('photo-body')
  if (box) box.scrollTop = box.scrollHeight
}

/** AI 回答框现在显示的文字（null＝收起）。照片面板开着时这个框藏起来：同一段字面板里已经在画，两处一起刷新看着很怪（真机实测） */
let aiShown: string | null = null
const syncAiBox = () => { if (el['ai-box']) el['ai-box'].hidden = aiShown === null || view === 'photo' }

export function setAi(text: string | null, info = '') {
  if (!el['ai-box']) return
  aiShown = text
  syncAiBox()
  if (text === null) return
  if (el['ai-text'].textContent !== text) el['ai-text'].textContent = text
  el['ai-info'].textContent = info || t('ai.who')
}

/**
 * 手机上的记录：一段发言一块，原话在上、译文在下，中间夹着 AI 的回答。
 * translating：现在开着翻译没有 —— 只影响「只有原话的段」用哪种字体
 */
export function setCaptions(items: Item[], translating: boolean) {
  const list = el['cap-list']
  if (!list) return
  const sig = items.map((it) => (it.kind === 'ai' ? 'a' + NL + it.text : (translating ? 't' : 's') + (it.turn ? '1' : '0') + NL + it.src + NL + it.dst))
  // 本来就停在最底下才跟着往下滚；用户往上翻着看的时候不抢
  const stick = list.scrollHeight - list.scrollTop - list.clientHeight < 24
  let changed = sig.length !== shownSig.length
  for (let i = 0; i < items.length; i++) {
    if (sig[i] === shownSig[i]) continue
    changed = true
    const it = items[i]
    const node = it.kind === 'ai' ? aiNode(it.text) : sayNode(it.src, it.dst, it.turn, translating)
    const old = list.children[i]
    if (old) list.replaceChild(node, old)
    else list.appendChild(node)
  }
  while (list.children.length > items.length) list.lastElementChild!.remove()
  if (!changed) return
  shownSig = sig
  list.hidden = !items.length
  el['cap-empty'].hidden = !!items.length
  if (stick) list.scrollTop = list.scrollHeight
}

/** 诊断读数开着没有（main.ts 据此决定要不要每秒算一遍） */
export const diagShown = () => diagOn
export function setDiag(text: string) { if (el.diag && diagOn) el.diag.textContent = text }

// ── 状态：一句话 ──
// 前面的记号和眼镜顶栏用的是同一套（i18n.ts 的 g.*）：■ 正在听、|| 停着、□ 等着、! 有问题
let statusDetail = ''
export function setStatus(kind: Status, detail = '') {
  status = kind
  statusDetail = detail
  if (kind === 'live') everLive = true
  locked = kind === 'live' || kind === 'connecting' || kind === 'reconnecting' || kind === 'quiet'
  paintStatus()
  syncView()
}
function paintStatus() {
  if (!el.status) return
  const kind = status
  const mark = kind === 'live' ? '■' : kind === 'paused' || kind === 'setup' ? '||' : kind === 'reconnecting' || kind === 'error' ? '!' : '□'
  el.mark.textContent = mark
  el.state.className = `state ${kind === 'live' ? 'live' : kind === 'reconnecting' || kind === 'error' ? 'bad' : 'idle'}`
  el.status.textContent = kind === 'live' ? (statusDetail ? t('status.liveTr', { l: statusDetail }) : t('status.live'))
    : kind === 'paused' ? t(everLive ? 'status.paused' : 'status.ready')
    : kind === 'error' ? (statusDetail || t('status.error'))
    : t('status.' + kind)
  // 停着的时候按钮是「现在要点的那个」（黄色）：还没开过听叫「开始」，开过叫「继续」
  const stopped = kind === 'paused' || kind === 'setup'
  el.pause.textContent = t(stopped ? (everLive ? 'resume' : 'start') : 'pause')
  el.pause.className = stopped ? 'go' : 'stop'
  // 只有真的在听的时候，最后一段才是「正在说的那一句」
  el['cap-list'].classList.toggle('listening', kind === 'live')
}

// ── 状态下面那一行：补充说明 ──
export function setNote(text: string, kind: 'hint' | 'warn' = 'hint') {
  note = { text, kind }
  if (!flashTimer) paintNote()
}
function paintNote() {
  if (!el.note) return
  el.note.textContent = note.text
  el.note.className = note.kind === 'warn' ? 'sub warn' : 'sub'
  el.note.hidden = !note.text
}
/** 临时说一句（已保存、要先暂停……），两秒半后换回平时的内容 */
/** 缩到长边 1568px（Anthropic 说再大也会被缩）、JPEG 0.85；面板上的小图 320px。实现在 even-kit/image */
async function shrinkImage(file: File): Promise<{ image: AiImage; thumb: string }> {
  const r = await kitShrink(file, { max: 1568, quality: 0.85, thumbMax: 320, thumbQuality: 0.7 })
  return { image: { mediaType: 'image/jpeg', data: r.base64 }, thumb: r.thumb }
}

function flash(text: string) {
  if (!el.note) return
  if (flashTimer) clearTimeout(flashTimer)
  el.note.textContent = text
  el.note.className = 'sub say'
  el.note.hidden = false
  flashTimer = setTimeout(() => { flashTimer = null; paintNote() }, 2500)
}

function injectStyles() {
  if (styled) return
  styled = true
  const style = document.createElement('style')
  style.textContent = `
    :root { color-scheme: dark;
      /* 石墨底、暖白字；眼镜的荧光绿只出现在「镜片」和正在听的记号里，按钮一律暖白 */
      --bg: #15181A; --ink: #F2F0EA; --said: #C3C5BF; --faint: #7E827D; --rule: rgba(242,240,234,.12);
      --well: rgba(242,240,234,.07); --on-ink: #15181A; --lens: #9BE88C; --warn: #F0B44C;
      /* 强调色（0.3.x 的那个黄）：主按钮、开关、链接、AI 的那条边。0.4.0 重做手机页时拿掉了，用户要回来 */
      --accent: #FEF991; --on-accent: #232323; }
    html, body { margin: 0; height: 100%; overflow: hidden; overscroll-behavior: none; background: var(--bg); color: var(--ink);
      font: 16px/1.5 -apple-system, BlinkMacSystemFont, "Hiragino Sans", "Hiragino Kaku Gothic ProN", "PingFang SC", system-ui, sans-serif;
      -webkit-text-size-adjust: 100%; font-variant-numeric: tabular-nums; }
    #app { display: block; text-align: left; padding: 0; height: auto; }
    [hidden] { display: none !important; }
    button, input, select, textarea { font: inherit; color: inherit; }
    :focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

    /* 外壳：高度＝键盘上方还剩的高度（fitViewport 写 --vvh）。上面一截固定，下面一截自己滚 */
    .page { height: var(--vvh, 100dvh); display: flex; flex-direction: column; max-width: 640px; margin: 0 auto; }
    .top { flex: none; padding: 12px 20px 18px; border-bottom: 1px solid var(--rule); }
    .head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin-bottom: 10px; }
    h1 { font-size: 17px; font-weight: 600; letter-spacing: .01em; line-height: 1.3; margin: 0; }
    .ver { background: none; border: 0; padding: 4px 0 4px 12px; font-size: 13px; color: var(--faint); }

    /* 镜片：眼镜 576×288 的画面等比缩到手机宽度。1cqw＝宽度的 1%，行距 28px → 4.86cqw，三块的高度和 layout.ts 的 BOX 一致。
       不重新折行（white-space: pre），超出就裁掉，和眼镜一样 */

    /* 状态：一句话，大字。正在听时前面的记号呼吸 —— 听不见的人靠它知道程序活着 */
    .state { margin-top: 16px; display: flex; gap: 10px; align-items: baseline; font-size: 20px; font-weight: 600; line-height: 1.3; }
    .mark { flex: none; width: 20px; text-align: center; font-weight: 700; }
    .state.live .mark { color: var(--lens); animation: breathe 2.4s ease-in-out infinite; }
    .state.idle { color: var(--said); }
    .state.bad { color: var(--warn); }
    @keyframes breathe { 50% { opacity: .3; } }
    .sub { margin: 4px 0 0 30px; font-size: 14px; line-height: 1.5; color: var(--faint); }
    .sub.warn { color: var(--warn); }
    .sub.say { color: var(--ink); }
    .diag { margin: 6px 0 0 30px; font: 11px/1.5 ui-monospace, Menlo, Consolas, monospace; color: var(--faint); white-space: pre-wrap; }
    .acts { display: flex; gap: 10px; margin-top: 16px; }
    .speak-row { margin: 14px 0 0; }
    .speak-row > button.plain { height: 44px; padding: 0 16px; border-radius: 12px; font-size: 15px; white-space: nowrap; flex: none; }
    .acts button, .sheet-head button, .key-wrap button { height: 50px; padding: 0 18px; border-radius: 14px; font-size: 16px; font-weight: 500; white-space: nowrap; }
    .go { flex: 1; background: var(--accent); color: var(--on-accent); border: 0; font-weight: 600; }
    .stop { flex: 1; background: var(--well); color: var(--ink); border: 0; }
    .plain { background: transparent; color: var(--ink); border: 1px solid var(--rule); }
    .plain.on { border-color: var(--accent); color: var(--accent); }
    .plain.locked { color: var(--faint); border-color: rgba(242,240,234,.06); }

    /* 正在写的 AI 回答：钉在记录上方 */
    .ai-live { flex: none; margin: 14px 20px 0; padding-left: 14px; border-left: 2px solid var(--accent); }
    .who { font-size: 13px; color: var(--faint); }
    .ai-text { font-size: 18px; line-height: 1.5; white-space: pre-wrap; word-break: break-word;
      max-height: 34vh; overflow-y: auto; -webkit-overflow-scrolling: touch; overscroll-behavior: contain; }

    /* 记录：页面本身就是它，不套卡片。话少的时候靠下放（::before 把它们顶下去），最新的字贴着底 */
    .log { flex: 1; min-height: 0; display: flex; flex-direction: column; }
    .empty { padding: 28px 20px; color: var(--faint); max-width: 36em; }
    .empty p { margin: 0 0 12px; }
    .empty p:first-child { font-size: 18px; color: var(--said); }
    .cap-list { flex: 1; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch; overscroll-behavior: contain;
      display: flex; flex-direction: column; padding: 20px 20px 0; }
    .cap-list::before { content: ''; flex: 1 0 0; }
    .cap-list::after { content: ''; flex: none; height: calc(6px + env(safe-area-inset-bottom)); }
    .utt { flex: none; margin: 0 0 16px; white-space: pre-wrap; word-break: break-word; }
    /* 换了说话人：一道短横线，像剧本里的对白破折号 */
    .utt.turn { margin-top: 6px; }
    .utt.turn::before { content: ''; display: block; width: 28px; height: 1px; background: var(--faint); margin-bottom: 12px; }
    .u-src { font-size: 14px; line-height: 1.55; color: var(--faint); }
    .u-dst { font-size: 18px; line-height: 1.5; color: var(--said); margin-top: 2px; }
    .utt.ai { padding-left: 14px; border-left: 2px solid var(--accent); }
    .utt.ai .u-dst { color: var(--ink); }
    /* 正在说的那一句：整页最大的字 */
    .cap-list.listening .utt.say:last-child .u-src { font-size: 15px; }
    .cap-list.listening .utt.say:last-child .u-dst { font-size: 26px; line-height: 1.35; font-weight: 500; color: var(--ink); font-feature-settings: "palt"; }

    /* 第一次打开 */
    .first { flex: 1; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch; overscroll-behavior: contain; padding: 24px 20px 30vh; }
    .lead { margin: 0 0 22px; font-size: 19px; line-height: 1.5; max-width: 30em; }
    .first .acts { margin-top: 20px; }

    /* 照片讲解面板：上面小图和对话，底部一条输入栏贴着键盘 */
    .sheet.photo { display: flex; flex-direction: column; overflow: hidden; padding-bottom: 0; }
    .photo-body { flex: 1; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 14px 20px; }
    .photo-thumb { display: block; max-width: 160px; max-height: 120px; border-radius: 10px; margin-bottom: 16px; }
    .photo-chat .utt.me { color: var(--said); }
    .photo-chat .utt.pending .u-dst { opacity: .7; }
    .ask-bar { flex: none; display: flex; align-items: flex-end; gap: 8px; padding: 10px 20px calc(10px + env(safe-area-inset-bottom)); border-top: 1px solid var(--rule); background: var(--bg); }
    .ask-bar textarea { flex: 1; min-width: 0; min-height: 44px; max-height: 120px; resize: none; border: 0; border-radius: 12px; background: var(--well); padding: 11px 14px; line-height: 1.4; font: inherit; color: inherit; box-sizing: border-box; }
    .ask-bar button { flex: none; height: 44px; padding: 0 14px; border-radius: 12px; font-size: 15px; white-space: nowrap; }
    /* 按住说话：iOS 长按默认会选中文字、弹放大镜。整个输入栏和按钮都禁掉选择（Safari 要带 -webkit- 前缀），touchstart 再掐一次默认行为 */
    .ask-bar, .ask-bar .hold { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
    .ask-bar .hold { touch-action: none; }
    .ask-bar .hold.on { background: var(--accent); color: var(--on-accent); border-color: var(--accent); }
    /* 设置 */
    .sheet { flex: 1; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch; overscroll-behavior: contain; padding-bottom: 30vh; }
    .sheet-head { position: sticky; top: 0; z-index: 1; background: var(--bg); display: flex; align-items: center; gap: 12px;
      padding: 12px 20px; border-bottom: 1px solid var(--rule); }
    .sheet-head h2 { flex: 1; margin: 0; font-size: 17px; font-weight: 600; }
    .saved { font-size: 13px; color: var(--faint); opacity: 0; transition: opacity .2s; }
    .saved.on { opacity: 1; }
    .group { padding: 22px 20px 8px; border-bottom: 1px solid var(--rule); }
    .group h3 { margin: 0 0 14px; font-size: 15px; font-weight: 600; }
    .line { display: flex; align-items: center; justify-content: space-between; gap: 14px; min-height: 48px; margin-bottom: 12px; }
    .line.off { opacity: .38; }
    .what { flex: 1; min-width: 0; }
    .what small, .hint { display: block; margin: 2px 0 0; font-size: 13px; line-height: 1.5; color: var(--faint); }
    .field { margin-bottom: 14px; }
    .field > label { display: block; margin-bottom: 6px; }
    .first .field > label { font-size: 13px; color: var(--faint); }
    .hint { margin-top: 8px; }
    .hint a { color: var(--accent); text-underline-offset: 3px; }
    .url { color: var(--ink); user-select: all; -webkit-user-select: all; }
    input[type=text], input[type=password], input[type=number], select { height: 48px; border: 0; border-radius: 12px; background: var(--well);
      padding: 0 14px; font-size: 16px; box-sizing: border-box; }
    .field input[type=text], .field input[type=password] { width: 100%; }
    .field textarea { display: block; width: 100%; box-sizing: border-box; border: 0; border-radius: 12px; background: var(--well); padding: 12px 14px; line-height: 1.4; resize: vertical; }
    .line select { flex: none; max-width: 52%; height: 40px; border-radius: 10px; padding: 0 12px; }
    .num { flex: none; width: 84px; height: 40px; border-radius: 10px; text-align: center; }
    .key-wrap { display: flex; gap: 8px; } .key-wrap input { flex: 1; min-width: 0; }
    /* 开关：开＝暖白，和主按钮同一种「亮」 */
    .sw { flex: none; appearance: none; -webkit-appearance: none; margin: 0; width: 50px; height: 30px; border-radius: 15px;
      background: rgba(242,240,234,.18); position: relative; transition: background .15s; }
    .sw::after { content: ''; position: absolute; top: 3px; left: 3px; width: 24px; height: 24px; border-radius: 50%; background: #CFCFC9; transition: left .15s; }
    .sw:checked { background: var(--accent); }
    .sw:checked::after { left: 23px; background: var(--on-accent); }
    /* 二选一 */
    .seg { flex: none; display: flex; background: var(--well); border-radius: 10px; padding: 3px; }
    .seg label { position: relative; }
    .seg input { position: absolute; opacity: 0; inset: 0; margin: 0; }
    .seg span { display: flex; align-items: center; height: 34px; padding: 0 14px; border-radius: 8px; font-size: 15px; color: var(--faint); }
    .seg input:checked + span { background: rgba(242,240,234,.16); color: var(--ink); }
    .seg input:focus-visible + span { outline: 2px solid var(--accent); outline-offset: 2px; }
    .seg label.dim span { opacity: .38; }
    .foot { margin: 18px 20px 0; font-size: 13px; color: var(--faint); }
    @media (prefers-reduced-motion: reduce) { .sw, .sw::after { transition: none; } .state.live .mark { animation: none; } }`
  document.head.appendChild(style)
}
