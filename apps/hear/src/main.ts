// Hear：把周围的话变成眼镜上的字幕（听障辅助）。
//
// 和 meeting-notes 的差别就是"少"：打开即听、没有会议、不录音、不存、不导出。
//   长按   暂停 / 继续（暂停时关麦、断 Soniox —— 按连接时长计费）
//   单击   问 AI（填了 Key 才有）；回答显示着时单击不做任何事（误触太容易）。翻译开关在手机设置里
//   双击   回答显示着：收起回答；否则退出
//   上下滑 回答显示着：固件滚回答框；否则不做任何事
// 安静 N 分钟自动断开 Soniox，一有声音立刻重连（省钱，设置里可调）。
import {
  waitForEvenAppBridge,
  TextContainerProperty,
  TextContainerUpgrade,
  AudioInputSource,
  OsEventTypeList,
  MenuContainerProperty,
  MenuItemProperty,
  type EvenAppBridge,
} from '@evenrealities/even_hub_sdk'
import { C, BOX, BLOCKS, ROWS, AI_ROWS, AI_CAP, DIM, MID, BRIGHT, lastLines, aiLineCount, type Block, type ContentBlock, type Layout, type Screen } from './layout.ts'
import { Captions } from './captions.ts'
import { rms, toPcm } from 'even-kit/pcm'
import { mountPage, blank, truncateUtf8 } from 'even-kit/page'
import { eventTypeOf } from 'even-kit/events'
import { loadSettings, saveSettings, aiConfig, type Settings } from './settings.ts'
import { parseHints } from 'even-kit/languages'
import { mountUi, setStatus, setNote, setDiag, diagShown, setCaptions, setAi, setModelList, openPhotoPanel, setPhotoChat, type SpeakMode } from './ui.ts'
import { ask, explainPhoto, listModels, modelChoices, pickModel, type AiRun, type AiResult, type AiImage, type Turn } from './ai.ts'
import { watchBattery, type Battery } from 'even-kit/battery'
import { SonioxSession, buildContext, detectSonioxRegion, stats as sonioxStats } from 'even-kit/soniox'
import { Speaker, voiceFor } from './speak.ts'
import { SCRIPT, runFake, fakeAsk } from './demo-feed.ts'
import { t, setLang, getLang, resolveLang } from './i18n.ts'

// ── 模块顶层状态：全部在 mount 之前声明（根 CLAUDE.md：TDZ 坑）──
type Mode = 'live' | 'paused' | 'quiet'
let mode: Mode = 'live'
let session: SonioxSession | null = null
/** 朗读译文（开着翻译、开了朗读、正在听的时候才有） */
let speaker: Speaker | null = null
let speakerSig = ''
/** 手机页面上的朗读开关（不保存，每次打开都是关的） */
let speakMode: SpeakMode = ''
/** 放声音用的。只在用户点朗读开关的那一下建（iOS 要求），之后一直留着 */
let audioCtx: AudioContext | null = null
/**
 * 声音的出口：AudioContext → MediaStream → 这个 <audio>。不直接接扬声器，是想让 iOS 把它当成「正在播放的媒体」，
 * 息屏后也不停（直接接扬声器的话，真机上一息屏就没声了）。在点开关的那一下开始放，之后一直放着（没话时是静音）。
 * 这个元素放不起来的话，退回直接接扬声器
 */
let audioEl: HTMLAudioElement | null = null
let audioOut: AudioNode | null = null
let segmentBase = 0
let notice = ''
let micOpen = false
/** 这次开麦的时刻；从什么时候起音频一直欠账太多（0＝现在不欠）；正在重开麦克风 */
let micOpenedAt = 0
let micLagSince = 0
let micRestarting = false
/** 网络慢到正在丢音频（soniox.ts 的 onNet）。顶栏接一句提示，免得以为是没人说话 */
let netSlow = false
let lastVoiceAt = Date.now()
/**
 * 等声音期间（quiet）攒的最近几秒音频。有声音才连 Soniox，连上先把这几秒补过去，这样触发连接的那个字也在里面。
 * 只在没有会话的时候攒；有会话时断线重连由 soniox.ts 自己的 backlog 管
 */
let preroll: Uint8Array[] = []
let prerollBytes = 0
const PREROLL_BYTES = 32000 * 3
/** 上次发定稿指令之后又有人说过话（端点检测关着时用，见下面的定时器） */
let spokeSinceFinalize = false
/** 眼镜上的字幕文本最近一次变化的时刻（自动清屏从这儿算起） */
let lastTextAt = Date.now()
/**
 * AI 解答的一次问答（眼镜单击触发）。有它在，眼镜上显示的是回答而不是字幕（字幕照常在后台攒着）。
 * phase：thinking＝请求发出去了还没回字；writing＝在出字；done／error＝结束，再过 AI_HOLD_MS 自动收起
 */
/** closeAt：什么时候自动收起（写完后才有；滑到头的那一下往后推） */
type AiState = { phase: 'thinking' | 'writing' | 'done' | 'error'; text: string; info: string; run: AiRun | null; closeAt?: number }
let ai: AiState | null = null
/** 正在讲解的那张照片和它下面的对话（第一轮讲解的回答、追问、回答……）。关面板不清，换一张才清 */
let photoChat: { image: AiImage; turns: Turn[]; transcript: string } | null = null
/** 「按住说话」期间单独开的一条 Soniox 会话：松手定稿，识别出的字填进追问框。音频从同一个麦克风分一路过来 */
let qSession: SonioxSession | null = null
let qFinal = ''
let qPending = ''
/** 按住说话时麦克风本来是关着的（暂停中）：说完要再关回去 */
let qMicTemp = false
/** 眼镜电量（真机才有；模拟器不发） */
let battery: Battery | null = null
let batteryWarned = 0
let aiTimer: ReturnType<typeof setInterval> | null = null
/** 本次打开后按过开始没有（没有＝顶栏显示「长按开始」） */
let started = false
const captions = new Captions()

const bridge = await waitForEvenAppBridge()
let settings: Settings = await loadSettings(bridge)
setLang(resolveLang(settings.lang))
if (import.meta.env.DEV) {
  const q = new URLSearchParams(location.search)
  if (q.get('lang')) setLang(resolveLang(q.get('lang')!))
  if (q.get('demo')) settings.apiKey = ''
  if (q.get('tr')) settings.translate = q.get('tr') === '1'   // 出截图用
  if (q.get('src')) settings.showSource = q.get('src') === '1'
  if (q.get('ep')) settings.endpoint = q.get('ep') === '1'   // 端点检测开关
  if (q.get('clear')) settings.clearSec = Number(q.get('clear')) || 0   // 自动清屏秒数（测试时调短）
  if (q.get('slow')) netSlow = true   // 看顶栏「网络慢」提示的样子
  if (q.get('tiers')) settings.tiers = q.get('tiers') === '1'   // 眼镜上「最新两行更亮」开／关，对比用
  if (q.get('lite')) settings.lite = q.get('lite') === '1'   // 简洁模式；?rows=2 行数、?show=src 翻译时显示原话
  if (q.get('rows')) settings.liteRows = Math.max(1, Math.min(6, Number(q.get('rows')) || 3))
  if (q.get('show')) settings.liteShow = q.get('show') === 'src' ? 'src' : 'dst'
  if (import.meta.env.VITE_SONIOX_KEY && !settings.apiKey && !q.get('demo')) settings.apiKey = String(import.meta.env.VITE_SONIOX_KEY)
  // .env.local 里 VITE_CLAUDE_KEY=...：模拟器里点不到手机页，没法手填。只在开发期生效，打包时整段摇掉
  if (import.meta.env.VITE_CLAUDE_KEY && !settings.claudeKey) settings.claudeKey = String(import.meta.env.VITE_CLAUDE_KEY)
  if (import.meta.env.VITE_OPENAI_KEY && !settings.openaiKey) settings.openaiKey = String(import.meta.env.VITE_OPENAI_KEY)
  console.log(`[i18n] navigator=${navigator.language} search=${location.search} → ${getLang()}`)
}
captions.target = settings.translate ? settings.target : ''
captions.hideTargetSpeech = !settings.showTargetSpeech
captions.hideBackchannel = settings.hideBackchannel
// 开发期 ?demo=1：假字幕、顶栏按「正在听」显示（出商店截图）。生产里恒为 false，整段摇掉
const demo = import.meta.env.DEV && new URLSearchParams(location.search).has('demo')

function container(layout: Layout, block: Block, content: string, color: number, capture = 0) {
  const b = BOX[layout][block]!
  const framed = block === 'frame'
  return new TextContainerProperty({
    xPosition: b.x, yPosition: b.y, width: b.w, height: b.h,
    borderWidth: framed ? 1 : 0, borderColor: framed ? FRAME_COLOR : 0, borderRadius: framed ? 10 : 0, paddingLength: 0,
    containerID: C[block].id, containerName: C[block].name,
    content: blank(content), textColor: color, isEventCapture: capture,
  })
}

const translating = () => settings.translate && !!settings.target
/** 眼镜上显示的目标语言名：中/日/英/荷用语言名（拉丁字母和汉字假名字形验过），其余用大写代码（别的文字字库未验） */
const SAFE_NAMES: Record<string, string> = { zh: '中文', ja: '日本語', en: 'English', nl: 'Nederlands' }
const targetLabel = () => SAFE_NAMES[settings.target] ?? settings.target.toUpperCase()


/** 手机状态行里的目标语言名：中/日/英按界面语言说，其余用大写代码 */
function phoneTargetName(): string {
  const key = 'lname.' + settings.target
  const name = t(key)
  return name === key ? settings.target.toUpperCase() : name
}

/**
 * 不操作多久自动收起：从写完（或出错）算起。双击也能收起。
 * 回答超过一屏时，每多一行加 AI_HOLD_PER_LINE_MS —— 固件滚得动的时候**自己吃掉滑动、不发事件**，
 * 只有滑到头的那一下才发（模拟器实测：7 行的回答在 4 行的框里连按 4 次下滑，只收到第 4 次）。
 * 所以「滑一下就重新计时」在内容中间做不到，只能按长度预留读的时间；滑到头的那一下照样重新计
 */
const AI_HOLD_MS = 10_000
const AI_HOLD_PER_LINE_MS = 3_000
/** 回答框边框的亮度。比回答的字暗，框只是个边界，别抢字的眼 */
const FRAME_COLOR = 3
/** 文本容器最多 999 字节。照片讲解可能写到十几行、超过它：眼镜上截断，末尾说一声去手机上看 */
const AI_MAX_BYTES = 990
const utf8 = new TextEncoder()
/** 字幕区一共几行 */
const ALL_ROWS = ROWS.top + ROWS.mid + ROWS.now
/** 占位的空行。不能用空串或半角空格行：整块内容为空时 protobuf 不发，旧字会留在真机上（见 blank） */
const PAD = '　'
/** 把 lines 靠下放进 rows 行：不够的在上面垫空行。一行都没有就返回空（整块清掉） */
const anchor = (lines: string[], rows: number): string[] =>
  lines.length ? [...Array<string>(Math.max(0, rows - lines.length)).fill(PAD), ...lines] : []
const join = (lines: string[]) => lines.join('\n')

/** 回答框里的字：没回字之前是「思考中…」；超过 999 字节截断 */
function aiBody(a: AiState): string {
  const text = a.text.trim() || `${t('g.ai.thinking')}…`
  if (utf8.encode(text).length <= AI_MAX_BYTES) return text
  const more = '\n' + t('g.ai.more')
  return truncateUtf8(text, AI_MAX_BYTES - utf8.encode(more).length) + more
}

/** 剩下这么多秒时在框的右下角出倒计时 */
const AI_COUNT_SEC = 5

/** 自动收起的计时从现在重新开始。每 250ms 看一次：到点收起；进了最后几秒就重画（倒计时的数字变了才真的发） */
function holdAi(a: AiState) {
  const extra = Math.max(0, aiLineCount(aiBody(a)) - AI_ROWS)
  a.closeAt = Date.now() + AI_HOLD_MS + extra * AI_HOLD_PER_LINE_MS
  void render()   // 倒计时正显示着的话，重新计时要把它撤掉（定时器只在最后几秒才重画）
  if (aiTimer) return
  aiTimer = setInterval(() => {
    if (!ai?.closeAt) return
    if (Date.now() >= ai.closeAt) closeAi()
    else if (ai.closeAt - Date.now() <= AI_COUNT_SEC * 1000) void render()
  }, 250)
}

/** 倒计时的字：最后 AI_COUNT_SEC 秒是「5 秒后关闭」…「1 秒后关闭」，其余时候空着（顶栏右端显示翻译状态） */
function aiCount(a: AiState): string {
  if (!a.closeAt) return ''
  const left = Math.ceil((a.closeAt - Date.now()) / 1000)
  return left >= 1 && left <= AI_COUNT_SEC ? t('g.ai.closing', { n: left }) : ''
}

function closeAi() {
  if (aiTimer) { clearInterval(aiTimer); aiTimer = null }
  ai?.run?.abort()
  ai = null
  setAi(null)
  void render()
}

/**
 * 单击：没在问就问一次。回答显示着的时候单击不做任何事 —— 单击太容易误触（尤其戒指），
 * 收起改成双击（正在问的会被取消）或不操作 AI_HOLD_MS 自动收起
 */
function askAi() {
  if (ai) return
  // 顶栏闪一句提示，3 秒后撤掉（期间没被别的提示顶替才撤）
  const flash = (msg: string) => {
    notice = msg
    void render()
    setTimeout(() => { if (notice === msg) { notice = ''; void render() } }, 3000)
  }
  // 没填 Key：眼镜上不出任何东西（单击很容易误触，不用 AI 的人不该被打扰），只在手机页上说一声 ——
  // 不说的话，Key 没保存上和「单击没触发」分不出来
  // 开发期 ?fakeai=1：不发请求，吐一段假回答（看弹框和滑动用）。调用点也守着 DEV，打包时整段摇掉
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('fakeai')) { runAi((onText) => fakeAsk(onText)); return }
  const cfg = aiConfig(settings)
  if (!cfg) { setNote(t('note.ai.noKey'), 'warn'); return }
  const transcript = captions.recent()
  if (!transcript.trim()) { flash(t('g.ai.nothing')); return }
  console.log(`[ai] 发送 ${transcript.length} 字 → ${cfg.provider} ${cfg.model}（${aiLang()}）`)
  runAi((onText) => ask({ ...cfg, lang: aiLang(), transcript, onText }))
}

/** 回答用的语言：开着翻译就用翻译的目标语言（那是戴眼镜的人读的语言），否则用界面语言 */
const aiLang = () => (translating() ? settings.target : getLang())

/**
 * 手机上拍的照片：让 AI 看懂了讲解（是什么、写了什么、要紧的是什么），和单击问 AI 同一条显示通路（眼镜盖在字幕上、翻页、写完插进手机记录）。
 * 正在显示的回答先收起
 */
function askPhoto(image: AiImage, thumb: string) {
  const cfg = aiConfig(settings)
  if (!cfg) { setNote(t('note.ai.noKey'), 'warn'); return }
  if (ai) closeAi()
  // 拍照前后周围人说的话一起带上（有就带）：对方指着菜单在讲的场景，AI 讲得更准
  photoChat = { image, turns: [], transcript: captions.recent() }
  openPhotoPanel(thumb)
  console.log(`[ai] 发送照片 ${Math.round(image.data.length * 3 / 4 / 1024)} KB + 字幕 ${photoChat.transcript.length} 字 → ${cfg.provider} ${cfg.model}（${aiLang()}）`)
  runPhotoTurn(cfg)
}

/** 追问：手机面板的输入框（打字或按住说话）发来一句 */
function askPhotoMore(question: string) {
  const cfg = aiConfig(settings)
  if (!cfg || !photoChat || !question.trim()) return
  if (ai) closeAi()
  photoChat.turns.push({ role: 'user', text: question.trim() })
  console.log(`[ai] 追问（第 ${photoChat.turns.length} 轮）→ ${cfg.provider} ${cfg.model}`)
  runPhotoTurn(cfg)
}

/** 把当前照片对话发出去一轮；流式回字进面板，写完记成 assistant 一轮 */
function runPhotoTurn(cfg: NonNullable<ReturnType<typeof aiConfig>>) {
  const chat = photoChat!
  setPhotoChat(chat.turns, '')
  runAi((onText) => explainPhoto({ ...cfg, lang: aiLang(), image: chat.image, turns: chat.turns, transcript: chat.transcript, onText }), {
    onText: (full) => { if (photoChat === chat) setPhotoChat(chat.turns, full) },
    onDone: (r) => {
      if (photoChat !== chat) return
      if (!r.error && r.text.trim()) chat.turns.push({ role: 'assistant', text: r.text.trim() })
      setPhotoChat(chat.turns, r.error ? t('ai.err.' + r.error.kind, { e: r.error.detail.slice(0, 80) }) : null)
    },
  })
}

/**
 * 按住说话：单独开一条 Soniox 会话收这几秒的话（主会话照常跑，所以你的问题也会出现在字幕里，这个避不开）。
 * 暂停中麦克风是关的，临时开一下、说完关回去
 */
function holdStart() {
  if (!settings.apiKey || qSession) return
  qFinal = ''
  qPending = ''
  if (!micOpen) { qMicTemp = true; void openMic() }
  qSession = new SonioxSession({
    apiKey: settings.apiKey, region: settings.region, target: '', hints: parseHints(settings.hints), context: buildContext(settings),
    strict: settings.hintsStrict, endpoint: false, lossless: true,
    ref: 'hear/ask',   // Soniox 使用记录里按它分开统计
  }, {
    onResponse: (r) => {
      qPending = ''
      for (const tk of r.tokens) {
        if (/^<[a-z]+>$/.test(tk.text) || tk.translation_status === 'translation') continue   // <end> <fin> 这类控制 token（松手定稿会来一个 <fin>，实测混进了输入框）
        if (tk.is_final) qFinal += tk.text
        else qPending += tk.text
      }
    },
    onStatus: () => {},
    text: (k, v) => t('sx.' + k, v),
  })
  qSession.start()
}

/** 松手：定稿、等服务端把最后几个字发回来，返回识别出的整句 */
async function holdEnd(): Promise<string> {
  const s = qSession
  qSession = null
  if (qMicTemp) { qMicTemp = false; void closeMic() }
  if (!s) return ''
  s.finalize()
  await s.stop()   // 等 finished（兜底 4 秒），期间定稿的 token 还会进 onResponse
  const text = (qFinal + qPending).trim()
  console.log(`[ask] 按住说话 → ${text.length} 字`)
  return text
}

/** 眼镜电量：低了在顶栏挂一个标记、手机上说一声（20% 一次、10% 再一次；充上电就复位） */
function onBattery(b: Battery | null) {
  battery = b
  if (!b) { console.log('[battery] 眼镜没连着'); void render(); return }
  console.log(`[battery] ${b.level}%${b.charging ? ' charging' : ''}`)
  if (b.charging || b.level > 20) batteryWarned = 0
  else if (b.level <= 10 && batteryWarned !== 10) { batteryWarned = 10; setNote(t('note.battery', { n: b.level }), 'warn') }
  else if (b.level <= 20 && batteryWarned === 0) { batteryWarned = 20; setNote(t('note.battery', { n: b.level }), 'warn') }
  void render()
}
const lowBattery = () => (battery && !battery.charging && battery.level <= 20 ? battery.level : 0)
/** 顶栏右端的电量：平时 85%，充电中 85%+，低了 ! 15%（数字、%、!、+ 都是眼镜字库验过的字） */
const batteryTag = () => (battery ? (lowBattery() ? '! ' : '') + battery.level + '%' + (battery.charging ? '+' : '') : '')

/** 问一次的公共部分：建状态、流式接字、写完收尾。start 负责发请求 */
function runAi(start: (onText: (full: string) => void) => AiRun, hooks: { onText?: (full: string) => void; onDone?: (r: AiResult) => void } = {}) {
  const mine: AiState = { phase: 'thinking', text: '', info: '', run: null }
  ai = mine
  mine.run = start((full) => {
    if (ai !== mine) return
    mine.phase = 'writing'
    mine.text = full
    setAi(full, t('g.ai.writing'))
    hooks.onText?.(full)
    void render()
  })
  setAi('', t('g.ai.thinking'))
  void render()
  void mine.run.done.then((r) => {
    if (ai !== mine || r.aborted) return
    const sec = (ms: number | null) => (ms === null ? '-' : (ms / 1000).toFixed(1))
    console.log(`[ai] ${r.model} 首字 ${sec(r.firstMs)}s 写完 ${sec(r.totalMs)}s ${r.error ? '出错 ' + r.error.kind + ' ' + r.error.detail : r.text.length + ' 字'}`)
    if (r.error) {
      mine.phase = 'error'
      mine.text = t('ai.err.' + r.error.kind, { e: r.error.detail.slice(0, 80) })
      mine.info = ''
      setNote(mine.text, 'warn')
    } else {
      mine.phase = 'done'
      mine.text = r.text
      mine.info = `${sec(r.firstMs)}/${sec(r.totalMs)}s`
      setNote(t('ai.note.timing', { m: r.model, f: sec(r.firstMs), t: sec(r.totalMs) }))
    }
    // 写完：回答插进手机记录的当时位置，单独的回答框收起。
    // 眼镜上那份字幕不带它 —— 眼镜上回答是盖在字幕上显示的，关掉就回到字幕
    if (!r.error && r.text.trim()) {
      captions.note(r.text.trim())
      setAi(null)
    } else setAi(mine.text, mine.info)
    void render()
    holdAi(mine)
    hooks.onDone?.(r)
  })
}

function screen(): Screen {
  const paused = mode === 'paused'
  const tiers = settings.tiers
  const older = paused ? DIM : tiers ? MID : BRIGHT
  const newest = paused ? DIM : BRIGHT
  let head: string
  if (!settings.apiKey && !demo) head = t('g.noKey')
  else if (mode === 'paused') head = t(started ? 'g.paused' : 'g.start')
  else if (mode === 'quiet') head = t('g.quiet')
  else if (!demo && (!session || session.status === 'connecting')) head = t('g.connecting')
  else head = t('g.live')
  if (notice) head += `   ${notice}`
  else if (netSlow && mode === 'live') head += `   ${t('g.netSlow')}`
  if (batteryTag()) head += `   ${batteryTag()}`
  const tr = translating() ? t('g.translate.on', { l: targetLabel() }) : ''
  const hdim = mode === 'live' && !notice && !netSlow && !lowBattery() ? DIM : MID
  if (ai) {
    // 回答在顶栏下面的框里（layout.ts 的 ai 布局），字幕在框下面照常走。顶栏照旧，右端最后几秒换成倒计时。
    // 开翻译时只出译文 —— 显示原文的设置在弹框期间不管（回答本来就用目标语言，见 aiLang）
    const n = AI_CAP.mid + AI_CAP.now
    if (settings.lite) {
      // 简洁模式：照用户选的那一路、选的行数（最多 n 行），紧贴框下面放
      const src = !translating() || settings.liteShow === 'src'
      const rows = lastLines(src ? captions.screenSrc() : captions.screenDst(), Math.min(n, settings.liteRows))
      return {
        layout: 'ai', header: head, tr: aiCount(ai) || tr, ai: aiBody(ai),
        mid: join(rows.slice(0, AI_CAP.mid)), now: join(rows.slice(AI_CAP.mid)),
        dim: { header: hdim, tr: aiCount(ai) ? MID : DIM, ai: BRIGHT, mid: newest, now: newest },
      }
    }
    const lines = lastLines(translating() ? captions.screenDst() : captions.screenSrc(), n)
    const rows = tiers ? anchor(lines, n) : lines
    return {
      layout: 'ai', header: head, tr: aiCount(ai) || tr, ai: aiBody(ai),
      mid: join(rows.slice(0, AI_CAP.mid)), now: join(rows.slice(AI_CAP.mid)),
      dim: { header: hdim, tr: aiCount(ai) ? MID : DIM, ai: BRIGHT, mid: older, now: newest },
    }
  }
  // 亮度：
  //   tiers 开（默认）：最新的两行（now）最亮，前面的（mid、单流时还有 top）暗一档；字靠下放，新字从最下面顶上来
  //   tiers 关：和 0.1.x 一样，字从上往下填、全部最亮
  //   暂停：留在屏幕上的字全部降到最暗 —— 一眼看得出是停住的，又还能回头读
  if (settings.lite) {
    // 简洁模式（用户来信：整屏字幕挡视线）：只显示最后 liteRows 行，紧贴顶栏从上往下放，下面留空给视野。
    // 翻译时原文／译文二选一。行数少到只占 top 容器时分不出「最新两行」，所以全部最亮，tiers 不起作用
    const src = !translating() || settings.liteShow === 'src'
    const rows = lastLines(src ? captions.screenSrc() : captions.screenDst(), settings.liteRows)
    return {
      layout: 'main', header: head, tr,
      top: join(rows.slice(0, ROWS.top)),
      mid: join(rows.slice(ROWS.top, ROWS.top + ROWS.mid)),
      now: join(rows.slice(ROWS.top + ROWS.mid)),
      dim: { header: hdim, tr: DIM, top: newest, mid: newest, now: newest },
    }
  }
  if (translating() && settings.showSource) {
    // 原话 3 行在上（备查用，最暗一档；tiers 关时是原来的中等亮度），译文 6 行在下
    const dst = lastLines(captions.screenDst(), ROWS.mid + ROWS.now)
    const rows = tiers ? anchor(dst, ROWS.mid + ROWS.now) : dst
    return {
      layout: 'main', header: head, tr,
      top: join(lastLines(captions.screenSrc(), ROWS.top)),
      mid: join(rows.slice(0, ROWS.mid)),
      now: join(rows.slice(ROWS.mid)),
      dim: { header: hdim, tr: DIM, top: paused || tiers ? DIM : MID, mid: older, now: newest },
    }
  }
  // 只出一种文字（不翻译＝原文；翻译但不显示原文＝译文）：9 行，top + mid + now 连着放，看起来是一整块。
  // 说目标语言的话本来就进译文流（captions.ts），所以藏掉原文不会漏掉它们
  const lines = lastLines(translating() ? captions.screenDst() : captions.screenSrc(), ALL_ROWS)
  // tiers 关时不足 9 行从上往下填（top 先满），否则 top 空着、中间出现一截空白（截图踩过）
  const rows = tiers ? anchor(lines, ALL_ROWS) : lines
  return {
    layout: 'main', header: head, tr,
    top: join(rows.slice(0, ROWS.top)),
    mid: join(rows.slice(ROWS.top, ROWS.top + ROWS.mid)),
    now: join(rows.slice(ROWS.top + ROWS.mid)),
    dim: { header: hdim, tr: DIM, top: older, mid: older, now: newest },
  }
}

// ── 诊断读数（手机页点版本号才显示）──
// 用来分清「用久了延迟变高」卡在哪一段：眼镜→手机的音频、手机→Soniox 的网络、Soniox 识别、手机→眼镜的显示。
// 每一项都是「这一秒窗口里」的值，每秒出一行然后清零。
/**
 * Soniox 回来的定稿 token 按「状态:语言」数字数（o＝original 原话、t＝translation 译文、n＝none 没翻译）。
 * 用来查「原话在出、译文不出」：是译文根本没回来（o 在涨、t 不涨），还是这些话被标成了不翻译（n 在涨）。
 * recent 是最近 RECENT_MS 之内的，total 是这次打开以来的
 */
const tok = { total: new Map<string, number>(), recent: [] as { at: number; key: string; n: number }[], nfSrc: 0, nfDst: 0, lastFinalAt: 0 }
const RECENT_MS = 30_000
function countTokens(res: Parameters<Captions['feed']>[0]) {
  const now = Date.now()
  tok.nfSrc = 0
  tok.nfDst = 0
  for (const t of res.tokens) {
    if (/^<[a-z]+>$/.test(t.text)) continue
    // 还没定稿的：原话挂了多少字、译文挂了多少字。原话一直挂着不定稿的话，译文是不会来的
    if (!t.is_final) { if (t.translation_status === 'translation') tok.nfDst += t.text.length; else tok.nfSrc += t.text.length; continue }
    tok.lastFinalAt = now
    const key = `${(t.translation_status ?? '-')[0]}:${t.language ?? '?'}`
    tok.total.set(key, (tok.total.get(key) ?? 0) + t.text.length)
    tok.recent.push({ at: now, key, n: t.text.length })
  }
  while (tok.recent.length && now - tok.recent[0].at > RECENT_MS) tok.recent.shift()
}
function tokLine(): string {
  const recent = new Map<string, number>()
  for (const r of tok.recent) recent.set(r.key, (recent.get(r.key) ?? 0) + r.n)
  const show = (m: Map<string, number>) => [...m].sort().map(([k, n]) => `${k} ${n}`).join(' ') || '-'
  const idle = tok.lastFinalAt ? ((Date.now() - tok.lastFinalAt) / 1000).toFixed(0) + 's' : '-'
  return `tok 30s: ${show(recent)} | all: ${show(tok.total)} | nf ${tok.nfSrc}/${tok.nfDst} · final ${idle} ago`
}

const diag = {
  /** 因为音频欠账太多而自动重开麦克风的次数 */
  micResets: 0,
  /** 麦克风打开后第一帧音频到达的时刻；0＝还没到 */
  micT0: 0,
  micBytes: 0,
  /** 单次 textContainerUpgrade 最久等了多少毫秒 */
  drawMs: 0,
  draws: 0,
  /** 每秒定时器最多晚了多少毫秒（页面被系统降速时会变大） */
  tickLate: 0,
  tickAt: Date.now(),
}

// ── 字幕进来：喂给组装器，文本变了就记下时刻 ──
function feedCaptions(res: Parameters<Captions['feed']>[0], segment = 0) {
  // 自动清屏是眼镜的事，所以「有没有新字」看眼镜上那份：只在手机上保留的话（被藏掉的目标语言）不算
  const before = [captions.screenSrc(), captions.screenDst()]
  countTokens(res)
  captions.feed(res, segment)
  if (captions.screenSrc() !== before[0] || captions.screenDst() !== before[1]) lastTextAt = Date.now()
  void render()
}

/** 音频欠账超过这么多、并且持续 MIC_LAG_HOLD_MS：重开麦克风。一次开麦至少过 MIC_MIN_OPEN_MS 才允许，免得来回开关 */
const MIC_LAG_MS = 2000
const MIC_LAG_HOLD_MS = 3000
const MIC_MIN_OPEN_MS = 20_000

// ── 渲染：只发变了的容器；串行化 ──
const last: Partial<Record<ContentBlock, string>> = {}
const lastDim: Partial<Record<ContentBlock, number>> = {}
let rendering = false
let dirty = false
/**
 * 两轮更新之间至少隔这么久。Soniox 说话时一秒回好几次，每次未定稿的字都变，原先是来一次画一次、
 * 画完立刻画下一次 —— 等于有人说话时一直把到眼镜的蓝牙链路占满，而眼镜麦的音频走的是同一条链路。
 * 留出空档给音频；一秒四次对读字幕来说看不出差别。空闲后的第一次更新不等（lastPass 早就过了）。
 */
const MIN_GAP = 250
let lastPass = 0
/** 手机上的字幕框：最多 300ms 更新一次（眼镜那边另有自己的节奏） */
let phoneTimer: ReturnType<typeof setTimeout> | null = null
function phoneSoon() {
  if (phoneTimer) return
  phoneTimer = setTimeout(() => {
    phoneTimer = null
    setCaptions(captions.items(), translating())
  }, 300)
}

async function render() {
  phoneSoon()
  if (rendering) { dirty = true; return }
  rendering = true
  try {
    do {
      const wait = lastPass + MIN_GAP - Date.now()
      if (wait > 0) await new Promise((r) => setTimeout(r, wait))
      dirty = false
      lastPass = Date.now()
      const s = screen()
      // 换布局（回答弹出／收起）：整页重建，容器的位置只能在建页时定
      if (s.layout !== mountedLayout) { await mount(bridge, s); continue }
      for (const k of BLOCKS[s.layout]) {
        if (last[k] === s[k] && lastDim[k] === s.dim[k]) continue
        last[k] = s[k]
        lastDim[k] = s.dim[k]
        const t0 = Date.now()
        await bridge.textContainerUpgrade(new TextContainerUpgrade({
          containerID: C[k].id, containerName: C[k].name, content: blank(s[k] ?? ''), textColor: s.dim[k],
        }))
        diag.drawMs = Math.max(diag.drawMs, Date.now() - t0)
        diag.draws++
      }
    } while (dirty)
  } finally {
    rendering = false
  }
}

let mounted = false
/** 眼镜上现在建着的是哪套布局（render 发现 screen() 要的不一样就重建） */
let mountedLayout: Layout | null = null
async function mount(b: EvenAppBridge, s = screen()) {
  const L = s.layout
  const blocks = BLOCKS[L].map((k) => container(L, k, s[k] ?? '', s.dim[k] ?? DIM, k === 'ai' ? 1 : 0))
  // 平时：手势挂在专用空容器上（全角空格，叠在最后一行，什么都不画），免得固件推字幕的字。
  // 回答弹着：手势挂在回答上（上面 container 的 k === 'ai'），让固件滚它；另外加上画线的框
  const extra = L === 'main' ? container(L, 'capture', '　', DIM, 1) : container(L, 'frame', '　', DIM)
  const objs = [...blocks, extra]
  // 长按菜单：清屏。菜单只能随建页/重建下发（换语言、换布局都会再跑一次），两套布局都要带上
  const menuObject = new MenuContainerProperty({ menuItems: [new MenuItemProperty({ itemID: 1, itemName: t('menu.clear') })] })
  const page = { containerTotalNum: objs.length, textObject: objs, menuObject }
  await mountPage(b, page, !mounted)
  mounted = true
  mountedLayout = L
  for (const k of Object.keys(last) as ContentBlock[]) { delete last[k]; delete lastDim[k] }
  for (const k of BLOCKS[L]) { last[k] = s[k]; lastDim[k] = s.dim[k] }
}

// ── 麦克风 ──
async function openMic(): Promise<boolean> {
  const ok = await bridge.audioControl(true, settings.mic === 'glasses' ? AudioInputSource.Glasses : AudioInputSource.Phone)
  micOpen = !!ok
  micOpenedAt = Date.now()
  micLagSince = 0
  diag.micT0 = 0
  diag.micBytes = 0
  if (!ok) setNote(t('note.micFail', { m: t(settings.mic === 'glasses' ? 'mic.glasses' : 'mic.phone') }), 'warn')
  return micOpen
}
async function closeMic() {
  if (micOpen) await bridge.audioControl(false)
  micOpen = false
}

// ── Soniox 会话 ──
function openSession() {
  if (!settings.apiKey || session) return
  session = new SonioxSession({
    apiKey: settings.apiKey, region: settings.region, target: translating() ? settings.target : '', hints: parseHints(settings.hints),
    // 术语和固定译法（meeting-notes 一直有，hear 原来发的是空对象 —— 两边翻译质量差别的来源之一）
    context: buildContext(settings),
    strict: settings.hintsStrict,
    endpoint: settings.endpoint,
    // 「准」：一个字不丢，落后了扔静音追（hear 不对齐录音，时间轴变了无所谓）
    lossless: !settings.endpoint,
    catchUp: !settings.endpoint,
    // 心跳：移动网络上连接常常无声无息地断，字幕停住、几十秒后才重连。5 秒一个 ping，没回就马上重连（「准」还会补发没确认的音频）
    heartbeat: true,
    ref: 'hear/captions',   // Soniox 使用记录里按它分开统计
  }, {
    onResponse: (r, seg) => { feedCaptions(r, seg); speaker?.feed(r) },
    text: (k, v) => t('sx.' + k, v),
    onNet: (slow) => {
      netSlow = slow
      if (slow) setNote(t('note.netSlow'), 'warn')
      else if (session?.status === 'live') setNote('')
      void render()
    },
    onStatus: (s, detail) => {
      notice = s === 'live' || s === 'idle' ? '' : s === 'error' ? `! ${detail}` : t('g.reconnecting')
      if (s === 'error') setNote(t('note.captionsStopped', { d: detail }), 'warn')
      else if (s === 'live') setNote('')
      syncStatus()
      void render()
    },
  }, segmentBase)
  session.start()
}
function closeSession(): Promise<void> {
  const s = session
  session = null
  notice = ''
  netSlow = false
  if (!s) return Promise.resolve()
  segmentBase = s.segment
  return s.stop()
}

// ── 朗读 ──
/** 按现在的设置和状态开、关、重建朗读。在 syncStatus 里调：模式、设置一变都会经过那里 */
function syncSpeaker() {
  // 念什么由手机页上的开关定：原话（不翻译也能用）或全部用目标语言念（只在翻译时有）
  const src = speakMode === 'src'
  const want = !!settings.apiKey && !!speakMode && (src || translating()) && !!audioCtx && mode === 'live'
  const sig = want ? [settings.apiKey, settings.region, speakMode, settings.target, settings.showTargetSpeech ? 'ts' : '', settings.hideBackchannel ? 'bc' : '', settings.speakSpeed, JSON.stringify(settings.voices)].join('|') : ''
  if (sig === speakerSig) return
  // 开关还开着、只是暂停／安静了：让它把已经听到的念完再关（drain）；用户关了开关或改了设置：立刻停
  if (speaker) { if (!want && speakMode) speaker.drain(); else speaker.stop() }
  speaker = null
  speakerSig = sig
  console.log(`[tts] 朗读 ${want ? '开' : '关'}（开关 ${speakMode || '关'} · 翻译 ${translating() ? settings.target : '关'} · ${mode} · 声音 ${audioCtx?.state ?? '没建'}）`)
  if (!want) return
  // 念原话时语言跟着识别结果走，这里给的只是识别没标出语言时的后备（hints 的第一个）
  const lang = src ? (parseHints(settings.hints)[0] ?? 'en') : settings.target
  speaker = new Speaker(settings.apiKey, lang, settings.voices[lang] ?? voiceFor(lang), audioCtx!, audioOut!, {
    onError: (e) => setNote(e === 'key' ? t('note.speakKey') : e === 'budget' ? t('note.speakBudget') : t('note.speakFail', { e }), 'warn'),
  }, { what: speakMode || 'dst', targetSpeech: settings.showTargetSpeech, voices: settings.voices, speed: settings.speakSpeed, region: settings.region, hideBackchannel: settings.hideBackchannel })
  speaker.warm()
}

function syncStatus() {
  syncSpeaker()
  if (!settings.apiKey) { setStatus('setup'); return }
  if (mode === 'paused') { setStatus('paused'); return }
  if (mode === 'quiet') { setStatus('quiet'); return }
  const ss = session?.status
  if (ss === 'error') setStatus('error', notice.replace(/^! /, ''))
  else if (ss === 'live') setStatus('live', translating() ? phoneTargetName() : '')
  else if (ss === 'reconnecting') setStatus('reconnecting')
  else setStatus('connecting')
}

// ── 模式 ──
async function goLive() {
  // 先只开麦（不要钱），进「等声音」：音量过线那一刻才连 Soniox。连接本身按时长计费，没人说话时连着就是白付
  mode = 'quiet'
  started = true
  lastVoiceAt = Date.now()
  captions.clearScreen()   // 开始／恢复时清眼镜：上一段的字幕和现在没关系了。手机上的记录不清
  if (!micOpen) await openMic()
  syncStatus()
  void render()
}
async function pause() {
  mode = 'paused'
  void closeSession()
  await closeMic()
  syncStatus()
  void render()
}
function togglePause() { if (mode === 'paused') void goLive(); else void pause() }


function applySettings(next: Settings) {
  const micChanged = next.mic !== settings.mic
  const sessionChanged = next.apiKey !== settings.apiKey || next.region !== settings.region || next.target !== settings.target
    || next.translate !== settings.translate || next.hints !== settings.hints || next.hintsStrict !== settings.hintsStrict || next.endpoint !== settings.endpoint
  settings = next
  captions.target = translating() ? settings.target : ''
  captions.hideTargetSpeech = !settings.showTargetSpeech
  captions.hideBackchannel = settings.hideBackchannel
  if (mode === 'live') {
    if (micChanged) void closeMic().then(openMic)
    if (sessionChanged) void closeSession().then(() => { if (mode === 'live') openSession() })
    if (!micOpen && settings.apiKey) void goLive()
  }
  syncStatus()
  void render()
}

// ── 输入 ──
bridge.onEvenHubEvent((event) => {
  const audio = event.audioEvent
  if (audio) {
    const pcm = toPcm(audio.audioPcm)
    if (!pcm) return
    if (!diag.micT0) diag.micT0 = Date.now()
    diag.micBytes += pcm.byteLength
    qSession?.sendAudio(pcm)
    if (rms(pcm) > 500) {
      lastVoiceAt = Date.now()
      spokeSinceFinalize = true
      // 等声音期间来了声音：连上，先把攒着的几秒补过去（这一帧也在里面）
      if (mode === 'quiet') {
        mode = 'live'
        openSession()
        preroll.push(pcm)
        for (const b of preroll) session?.sendAudio(b)
        preroll = []; prerollBytes = 0
        syncStatus(); void render()
        return
      }
    }
    if (mode === 'quiet') {
      preroll.push(pcm)
      prerollBytes += pcm.byteLength
      while (prerollBytes > PREROLL_BYTES && preroll.length) prerollBytes -= preroll.shift()!.byteLength
      return
    }
    session?.sendAudio(pcm)
    return
  }
  if (event.menuItemClickEvent?.itemID === 1) { captions.clearScreen(); void render(); return }
  const types = [eventTypeOf(event.sysEvent), eventTypeOf(event.textEvent)]
  // 双击：回答显示着就只收起回答（再双击才退出），否则退出
  if (types.includes(OsEventTypeList.DOUBLE_CLICK_EVENT) && ai) { closeAi(); return }
  if (types.includes(OsEventTypeList.DOUBLE_CLICK_EVENT)) {
    void closeSession(); void closeMic()
    void bridge.shutDownPageContainer(1)
    return
  }
  // 长按：暂停／继续。单击、上下滑：不做任何事（误触太容易）。翻译开关只在手机设置里
  // 手势挂在专用空容器上只是为了别让固件推字幕的字
  if (types.includes(OsEventTypeList.LONG_PRESS_EVENT)) { togglePause(); return }
  // AI 回答显示着的时候，上下滑由固件滚回答框（手势挂在框上）。滑到头了固件才把事件发过来，这时把「留多久」重新计起
  if (types.includes(OsEventTypeList.SCROLL_BOTTOM_EVENT) || types.includes(OsEventTypeList.SCROLL_TOP_EVENT)) {
    if (ai && (ai.phase === 'done' || ai.phase === 'error')) holdAi(ai)
    return
  }
  // 单击：AI 解答（试验）。没填 Claude Key 时不做任何事，和原来一样
  if (types.includes(OsEventTypeList.CLICK_EVENT)) askAi()
})

/**
 * 启动时在后台查一次 Claude 的模型列表。模型会被官方下线：用户选过之后不再进设置的话，
 * 哪天它没了，眼镜单击那一下只会报错。所以每次打开都看一眼 —— 选的那个已经不在列表里，就换到默认的并说一声。
 * 查不到（没填 Key、没网、接口被拦）什么都不做
 */
async function checkModel() {
  const cfg = aiConfig(settings)
  if (!cfg) return
  const { provider: p, apiKey: key } = cfg
  const found = await listModels(p, key)
  console.log(`[ai] ${p} 模型列表查到 ${found.length} 个`)
  if (!found.length || aiConfig(settings)?.apiKey !== key) return   // 查的这几百毫秒里换了 Key：不管了
  const was = cfg.model
  const picked = pickModel(p, modelChoices(p, found), was)
  settings = p === 'anthropic'
    ? { ...settings, claudeModels: found, claudeModel: picked }
    : { ...settings, openaiModels: found, openaiModel: picked }
  setModelList(p, key, found, picked)
  // 列表每次都存：保存设置那一下列表可能还没查回来（填完 Key 直接点保存），不存的话下次打开设置还是后备的那三个
  void saveSettings(bridge, settings)
  if (picked === was) return
  console.log('[ai] 模型 ' + was + ' 已不在列表里，换成 ' + picked)
  setNote(t('ai.modelSwitched', { from: was, to: picked }), 'warn')
}

// ── 启动 ──
/** 存设置并生效（区域已经由 onSave 补好） */
function saveAll(next: Settings) {
  const lang = resolveLang(next.lang)
  void saveSettings(bridge, next).then((ok) => { if (!ok) setStatus('error', t('note.settingsNotSaved')) })
  if (lang !== getLang()) { setLang(lang); mountUi(next, handlers); void mount(bridge) }
  applySettings(next)
  // 保存之后用（可能是新填的）Key 查一遍模型列表，查到就换掉下拉框并存下来
  void checkModel()
}

/** 保存的次数：探区域的那一会儿用户又改了别的，旧的那次就不存了（新的那次带着同一个 Key 也会探） */
let saveSeq = 0
const handlers: Parameters<typeof mountUi>[1] = {
  onSave: (next) => {
    const seq = ++saveSeq
    // 区域只由这边管（手机页手里那份设置不带它）。Key 没变就沿用；换了 Key（或还没探过）先探它属于哪个区域，
    // 和 Key 一起存下 —— 连接时直接用存好的，不再现探。探的这零点几秒里 settings 还是旧 Key，不会拿新 Key 去连错区域
    if (!next.apiKey || (next.apiKey === settings.apiKey && settings.region !== undefined)) {
      saveAll({ ...next, region: next.apiKey ? settings.region : undefined })
      return
    }
    void detectSonioxRegion(next.apiKey).then((region) => {
      if (seq === saveSeq) saveAll({ ...next, region: region ?? undefined })   // null＝判断不出来：不记，下次启动再探
    })
  },
  onPause: togglePause,
  onPhoto: askPhoto,
  onPhotoAsk: askPhotoMore,
  onHoldStart: holdStart,
  onHoldEnd: holdEnd,
  // 朗读开关：在点击里把声音建好、恢复（iOS 只认用户操作里的这一步），然后按状态开关朗读
  onSpeak: (m) => {
    speakMode = m
    if (m) {
      if (!audioCtx) {
        const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
        audioCtx = new AC()
        audioCtx.addEventListener('statechange', () => console.log('[tts] 声音状态', audioCtx?.state, document.visibilityState))
        try {
          const dest = audioCtx.createMediaStreamDestination()
          audioEl = document.createElement('audio')
          audioEl.setAttribute('playsinline', '')
          audioEl.srcObject = dest.stream
          audioOut = dest
        } catch (e) {
          console.warn('[tts] 接不上 <audio>，直接用扬声器：', (e as Error).message)
          audioOut = audioCtx.destination
        }
      }
      void audioCtx.resume().catch(() => {})
      if (audioEl) {
        audioEl.play().catch((e: Error) => {
          console.warn('[tts] <audio> 放不起来，改为直接用扬声器：', e.message)
          audioEl = null
          audioOut = audioCtx!.destination
          speakerSig = ''   // 让下面用新的出口重建
          syncSpeaker()
        })
      }
    }
    else audioEl?.pause()
    syncSpeaker()
  },
  // 手机上的「清屏」清的也是眼镜。手机上的记录任何时候都不清
  onClear: () => { captions.clearScreen(); void render() },
}
mountUi(settings, handlers)
await mount(bridge)
void checkModel()
watchBattery(bridge, onBattery)
// 启动时有 Key 就自动开听。开的只是麦克风（不花钱），Soniox 要等到真有声音那一刻才连（goLive）
mode = 'paused'
// 0.5.4 以前存的设置没有区域：补探一次记下来（日区的 Key 以前连不上，探完自动重连）
if (settings.apiKey && settings.region === undefined) handlers.onSave({ ...settings })
if (settings.apiKey) void goLive()
else { setStatus('setup'); setNote(t('note.noKey')); void render() }

// 安静 N 分钟断开 Soniox（麦继续开着，靠音量判断什么时候重连）
setInterval(() => {
  const q = settings.quietMin
  if (mode === 'live' && q > 0 && session && Date.now() - lastVoiceAt > q * 60_000) {
    mode = 'quiet'
    preroll = []; prerollBytes = 0
    void closeSession()
    syncStatus()
    void render()
  }
}, 2000)

// 诊断读数：每秒一行。mic＝从开麦算起，墙上时间比收到的音频时长多出多少（眼镜→手机这段欠了多少；
// 前提是宿主连续送音频，静音时也送 —— 真机上是否如此没验过，静音时这个数若自己涨就说明不是）。
// stt＝Soniox 比已发出的音频落后多少；net＝压在 WebSocket 里没发出去的；draw＝一次眼镜更新最久等多久 × 次数；
// tick＝定时器晚了多少；然后是页面可见性（手机锁屏／切后台时是 hidden）；
// drop＝为了跟上而丢掉的音频总时长；reset＝因为发不出去或落后太多而自动重开连接的次数（soniox.ts）；
// micreset＝因为音频欠账太多而自动重开麦克风的次数
setInterval(() => {
  const now = Date.now()
  diag.tickLate = Math.max(diag.tickLate, now - diag.tickAt - 1000)
  diag.tickAt = now
  // 音频欠账：从开麦算起，墙上时间比收到的音频时长多出多少。真机实测（0.1.9，眼镜麦，Wi‑Fi）：这个数涨到 +2.9 秒时
  // 字幕明显变慢，而 stt／net／drop／reset 全都正常 —— 慢在眼镜→手机这一段，声音是排着队晚到的。
  // 上游的队我们清不了，但退出重进、断开重连都能恢复。所以欠得多了就替用户做这一下：麦克风和 Soniox 连接一起重开。
  const micLag = micOpen && diag.micT0 ? now - diag.micT0 - diag.micBytes / 32 : 0
  // 「准」不重开麦克风：重开会丢掉排着的声音（meeting-notes 也不重开）
  if (mode !== 'live' || micLag <= MIC_LAG_MS || !settings.endpoint) micLagSince = 0
  else if (!micLagSince) micLagSince = now
  else if (now - micLagSince > MIC_LAG_HOLD_MS && now - micOpenedAt > MIC_MIN_OPEN_MS && !micRestarting) {
    micRestarting = true
    diag.micResets++
    console.warn(`[mic] 音频欠了 ${(micLag / 1000).toFixed(1)} 秒，麦克风和 Soniox 连接一起重开`)
    // 两头一起重开，等于替用户做一次「暂停再继续」（用户实测：断开重连能把延迟恢复）。
    // 排队到底排在哪一段没法从这里看出来，所以不赌是哪一头。手机上的记录不动，眼镜上的字幕也不清。
    void closeSession()
    void closeMic().then(openMic).then(() => { if (mode === 'live') openSession() }).finally(() => { micRestarting = false; syncStatus(); void render() })
  }
  if (diagShown()) {
    const sec = (ms: number) => (ms >= 0 ? '+' : '') + (ms / 1000).toFixed(1) + 's'
    const mic = micOpen && diag.micT0 ? sec(micLag) : '-'
    const stt = session?.lagMs == null ? '-' : sec(session.lagMs)
    const line = `mic ${mic} · stt ${stt} · net ${((session?.buffered ?? 0) / 1024).toFixed(0)}k`
      + ` · draw ${diag.drawMs}ms x${diag.draws} · tick +${Math.max(0, diag.tickLate)}ms · ${document.visibilityState}`
      + ` · drop ${(sonioxStats.droppedMs / 1000).toFixed(1)}s · silence ${(sonioxStats.silenceMs / 1000).toFixed(1)}s · reset ${sonioxStats.resets} · micreset ${diag.micResets}`
    const sp = speaker ? ` · tts ${speaker.stats.spoken}/drop ${speaker.stats.dropped} ${speaker.stats.lastMs}ms · ac ${audioCtx?.state ?? '-'} · el ${audioEl ? (audioEl.paused ? 'paused' : 'play') : 'none'}` : ''
    const line2 = `${tokLine()} · ep ${settings.endpoint ? 'on' : 'off'} · tr ${translating() ? settings.target : 'off'}${sp}`
    setDiag(line + String.fromCharCode(10) + line2)
    console.log('[diag]', line, '|', line2)
  }
  diag.drawMs = 0
  diag.draws = 0
  diag.tickLate = 0
}, 1000)

// 自动清屏：clearSec 秒没有新字就把**眼镜上**的字幕清掉（手机上的不清）。看的是**字幕文本有没有变**（未定稿的字在变也算有新字），
// 不看音量 —— 有声音但没识别出字，屏幕上留着的旧字照样该清
setInterval(() => {
  const s = settings.clearSec
  if (!(s > 0) || !(captions.screenSrc() || captions.screenDst())) return
  if (Date.now() - lastTextAt < s * 1000) return
  // 只清眼镜。手机上的字幕框留着，那是用来回头看的
  captions.clearScreen()
  void render()
}, 500)

// 端点检测关着时：一句话说完停下来，最后一段会一直挂着不定稿，译文也跟着不出，要等下一句的声音把它顶出来。
// 所以停顿够长（settings.pauseSec，默认 1.2 秒）就替它发一次定稿指令。停顿取长一点是有意的 —— 定稿前给模型的音频上下文越足，
// 说话人区分越准，这正是关掉端点检测想换来的东西（和 meeting-notes 同一做法、同一个默认值）。
// 做成设置是因为译文也压在这一步后面（译文只以定稿形式到达，见 CLAUDE.md），想要译文早一点的人可以自己缩短
// 开着朗读时也用这个值、也按设置里选的定稿方式走（用户定的）。试过的（tools/sts-latency.mjs，按分句朗读）：
//   朗读时停顿 0.6 秒就定稿（0.3.0）：开口快，但一句话被停顿切得太碎
//   朗读时一律改用「准」：每句最后一段照样是说完后约 1 秒开念，但长句要等整句定稿才开始念，开头反而晚 0.5–1.4 秒
//   「快」：长句的前半句在对方说话时就开念；最后一段也是约 1 秒
setInterval(() => {
  if (settings.endpoint || !session || mode !== 'live' || !spokeSinceFinalize) return
  if (Date.now() - lastVoiceAt >= settings.pauseSec * 1000) {
    spokeSinceFinalize = false
    session.finalize()
  }
}, 200)

// 演示字幕（只在开发期、没 Key 时）
if (import.meta.env.DEV && !settings.apiKey) {
  runFake(SCRIPT, (res) => feedCaptions(res), {
    paused: () => mode === 'paused' || !!settings.apiKey,
    onCycle: async () => {
      notice = t('g.demoRestart')
      await render()
      await new Promise((r) => setTimeout(r, 2500))
      captions.clearScreen()
      notice = ''
      await render()
    },
  })
}
