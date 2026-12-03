// AI 解答（试验）：把最近一段对话的文字、或手机上拍的一张照片，发给 AI，回答流式拿回来。
//
// 两家可选：Anthropic（Claude，官方 SDK）或 OpenAI（直接 fetch，见 viaOpenAI 上的说明）。都从手机上的网页直连，
// Key 是用户自己在设置里填的、只存在这台手机上（和 Soniox 的 Key 同一处境），所以 Anthropic 的 SDK 要显式打开
// dangerouslyAllowBrowser。这个文件只管一问一答：不碰眼镜、不碰页面。提示词两家共用。
//
// 发过去是**一次性**的一包内容（接口是一问一答，不能像给 Soniox 送音频那样持续喂）；回来的是流，一边生成一边交给 onText。
// 模型列表、过滤、错误分类和 meeting-notes 的 ai.ts 同一做法。
import Anthropic from '@anthropic-ai/sdk'

export type AiProvider = 'anthropic' | 'openai'
export type AiModelInfo = { id: string; name: string }
export type AiModel = string

/**
 * 能选哪些模型**以接口返回的为准**：设置页打开时用用户的 Key 问一遍（listModels），新出的模型会自己出现，
 * 官方标了停用／下线日期的不列。这里的几个只是后备 —— 没填 Key、没网、接口被拦，查不到的时候用。
 */
const FALLBACK_MODELS: Record<AiProvider, readonly AiModelInfo[]> = {
  anthropic: [
    { id: 'claude-opus-5-5', name: 'Claude Opus 5.5' },
    { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5' },
    { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5' },
  ],
  openai: [
    { id: 'gpt-5.5', name: 'gpt-5.5' },
    { id: 'gpt-5.6-terra', name: 'gpt-5.6-terra' },
    { id: 'gpt-5.4-mini', name: 'gpt-5.4-mini' },
  ],
}
export const DEFAULT_MODEL: Record<AiProvider, string> = { anthropic: 'claude-opus-5-5', openai: 'gpt-5.5' }
export const isProvider = (v: string): v is AiProvider => v === 'anthropic' || v === 'openai'
/** 模型 id 的形状（存下来的值、下拉框里的值都过一遍，防止别的东西混进请求） */
export const isModelOf = (p: AiProvider, v: string) =>
  p === 'anthropic' ? /^claude-[a-z0-9.-]+$/.test(v) : /^(gpt-[a-z0-9.-]+|o[0-9][a-z0-9.-]*)$/.test(v)

/** 下拉框里列哪些：查到了就用查到的（已经滤过、排过序），没查到用后备的 */
export function modelChoices(p: AiProvider, found: readonly AiModelInfo[]): AiModelInfo[] {
  const ok = found.filter((m) => isModelOf(p, m.id))
  return ok.length ? ok : [...FALLBACK_MODELS[p]]
}

/**
 * 选中哪个：原来选的还在列表里就保持；不在了（多半是被官方标了停用，从列表里滤掉了）就落到默认的，
 * 默认的也不在就用列表第一个（最新的）
 */
export function pickModel(p: AiProvider, list: readonly AiModelInfo[], want: string): string {
  if (list.some((m) => m.id === want)) return want
  // 以前存的是不带日期的别名（claude-haiku-4-5），接口给的是带日期的（claude-haiku-4-5-20251001）：是同一个模型，
  // 别因为名字对不上就悄悄换成默认的（默认是 Opus，贵得多）
  const dated = list.find((m) => m.id.startsWith(want + '-') && /^\d{8}$/.test(m.id.slice(want.length + 1)))
  if (want && dated) return dated.id
  if (list.some((m) => m.id === DEFAULT_MODEL[p])) return DEFAULT_MODEL[p]
  return list[0]?.id ?? DEFAULT_MODEL[p]
}

// 两家的模型列表接口都带「生命周期」字段（2026-10 实测；SDK 的类型定义里还没有其中几个，所以按原始 JSON 读）：
//   Anthropic  lifecycle: 'active' | …，deprecated_at / retires_at：标了停用就有日期
//   OpenAI     shutdown_date：定了下线日期就有值
type AnthropicRaw = { id: string; display_name?: string; lifecycle?: string | null; deprecated_at?: string | null; retires_at?: string | null }
type OpenAIRaw = { id: string; created?: number; shutdown_date?: string | null }

/** OpenAI 的列表里一大半不是这里要的：语音、图像、搜索、codex、embedding…… 只留通用的对话模型 */
const OPENAI_OTHER = /realtime|audio|search|codex|transcribe|tts|image|live|chat-latest|instruct|16k|-pro\b/
/** 带日期的快照（gpt-5.5-2026-04-23、gpt-3.5-turbo-0125）：和不带日期的别名是同一个模型，只列别名 */
const OPENAI_SNAPSHOT = /-(\d{4}-\d{2}-\d{2}|\d{4})$/

/** 从 OpenAI 的原始列表里挑出能选的。单独拎出来是为了能不连网测 */
export function filterOpenAI(raw: readonly OpenAIRaw[]): AiModelInfo[] {
  const chat = raw.filter((m) => isModelOf('openai', m.id) && /^(gpt-\d|o\d)/.test(m.id) && !OPENAI_OTHER.test(m.id))
  const out: (AiModelInfo & { created: number })[] = []
  for (const m of chat) {
    if (OPENAI_SNAPSHOT.test(m.id)) continue
    if (m.shutdown_date) continue
    // 别名自己没标日期、但它名下的快照全都定了下线日期（如 gpt-5 → gpt-5-2025-08-07）：也算要停用的
    const snaps = chat.filter((s) => s.id.startsWith(m.id + '-') && OPENAI_SNAPSHOT.test(s.id) && s.id.replace(OPENAI_SNAPSHOT, '') === m.id)
    if (snaps.length && snaps.every((s) => s.shutdown_date)) continue
    out.push({ id: m.id, name: m.id, created: m.created ?? 0 })
  }
  return out.sort((a, b) => b.created - a.created).map(({ id, name }) => ({ id, name }))
}

/** 从 Anthropic 的原始列表里挑出能选的（接口本来就是新的在前） */
export function filterAnthropic(raw: readonly AnthropicRaw[]): AiModelInfo[] {
  return raw
    .filter((m) => isModelOf('anthropic', m.id))
    .filter((m) => (m.lifecycle ?? 'active') === 'active' && !m.deprecated_at && !m.retires_at)
    .map((m) => ({ id: m.id, name: m.display_name || m.id }))
}

/** 这把 Key 现在能用的模型：新的在前，官方标了停用／下线的不列。查不到返回空数组（调用方用后备的） */
export async function listModels(p: AiProvider, apiKey: string): Promise<AiModelInfo[]> {
  if (!apiKey) return []
  try {
    if (p === 'anthropic') {
      const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 1, timeout: 10_000 })
      const raw: AnthropicRaw[] = []
      for await (const m of client.models.list({ limit: 100 })) {
        raw.push(m as unknown as AnthropicRaw)
        if (raw.length >= 200) break
      }
      return filterAnthropic(raw)
    }
    return filterOpenAI(await listOpenAI(apiKey))
  } catch (e) {
    console.warn(`[ai] ${p} 模型列表没查到：`, e instanceof Error ? e.message : e)
    return []
  }
}

/**
 * 发请求时不带「推理强度」和「服务端后备」这两个额外参数的模型：Haiku（不认 effort，会报错），
 * 以及实际发过一次、因为参数被拒了的（查到的新模型，程序不认识它的脾气，试出来的）
 */
const plainModels = new Set<string>()
const isPlain = (model: string) => model.includes('haiku') || plainModels.has(model)

/**
 * 余额不足单独一类。Anthropic 来的是 400（正文 "Your credit balance is too low…"）或 402 billing_error，
 * OpenAI 是 insufficient_quota / credit_balance_exhausted。不认出来的话，400 会被当成"模型不认参数"白重发一次，
 * 最后显示成一段截断的 JSON，用户看不出是没钱了
 */
export const isBilling = (s: string) => /credit.balance|billing|insufficient_quota|quota_exceeded|current quota|no credits/i.test(s)
/** SDK 的 e.message 是「状态码 + 整段 JSON」，给人看的只取里面那句 message */
function apiDetail(e: InstanceType<typeof Anthropic.APIError>): string {
  const body = e.error as { error?: { type?: string; message?: string } } | undefined
  return [body?.error?.type, body?.error?.message].filter(Boolean).join(': ') || e.message
}
export type AiErrorKind = 'auth' | 'rate' | 'billing' | 'net' | 'refusal' | 'other'
export type AiResult = {
  text: string
  /** 从发出请求到第一个字回来（毫秒）；一个字都没回来是 null */
  firstMs: number | null
  totalMs: number
  /** 实际回答的模型（服务端可能换成了后备模型） */
  model: string
  error?: { kind: AiErrorKind; detail: string }
  aborted?: boolean
}
export type AiRun = { abort: () => void; done: Promise<AiResult> }

const LANG_NAMES: Record<string, string> = { zh: 'Simplified Chinese', ja: 'Japanese', en: 'English', nl: 'Dutch' }
const langName = (lang: string) => LANG_NAMES[lang] ?? `the language with code "${lang}"`

/** 对话片段的系统提示。同一种回答语言下逐字不变 */
const system = (lang: string) => `You assist a person who is following a live conversation through caption glasses. You receive a rough, automatically transcribed excerpt of the last moments of that conversation. It may contain recognition errors. Each line is one speaker turn and starts with a label such as "S1:" or "S2:"; the same label is the same voice throughout the excerpt. The labels come from automatic speaker recognition and are sometimes wrong, and the wearer of the glasses may be one of the speakers. The most recent speech is at the end.

Reply in ${langName(lang)}, whatever language the conversation itself is in. Latency-sensitive; begin your visible answer immediately.

The answer appears in a small box on the glasses that shows four short lines, and the wearer reads it while the conversation goes on. Be as brief as possible: every extra word costs them attention. Plain text only: no markdown, no preamble, no headings or labels such as "Reply:", no restating what they already heard.
- Line 1: what the other person is asking or wants, in a few words. Use the speaker labels to follow who said what, but do not print them.
- Then at most two lines: short phrases the wearer could say in reply, or the one fact needed to answer.
If the excerpt contains no question or request, say in one line what is being discussed.
Never more than four lines. Keep each line under about 20 characters in Chinese or Japanese, or 40 characters in other languages; shorter is better.`

/**
 * 照片的系统提示：**讲解，不是抄写**。用户要的是「看懂了讲给我听」：这是什么、上面写了什么、对我要紧的是什么；
 * 重要的文字顺带翻成目标语言，原文不整段照抄（眼镜上的框一屏只有四行，照抄原文是浪费）。
 * 长度：尽量四行，最多八行（八行 × 20 字 × 3 字节也在文本容器 999 字节以内，不会被截断）。看不清的地方说看不清，别猜
 */
const imageSystem = (lang: string) => `You help a person who is hard of hearing understand what is around them through caption glasses. You receive a photo they just took: a sign, a menu, a notice, a document, a screen, a product, a scene.

Explain it to them in ${langName(lang)}: what it is, what it says, and what matters for them (prices, times, instructions, warnings, what they need to do). Translate the text that matters into ${langName(lang)} as part of the explanation; do not reproduce the original text verbatim unless they would need to point at it. If something is unclear or partly illegible, say so briefly instead of guessing. If one part of the photo is clearly framed as the subject, focus on that.

If a transcript of what people nearby were saying is included, use it only where it clearly relates to the photo (for example someone explaining the menu or document in it); otherwise ignore it and do not summarise it. If they then ask follow-up questions about the photo, answer each question directly, in the same language and format, looking at the photo again as needed.

Output plain text with no markdown, no preamble and no headings. The glasses show the answer in a small box, four short lines at a time; scrolling for more is possible but tiring, so be as brief as possible. Put the most important point in the first line, one idea per line, each line under about 20 characters in Chinese or Japanese or 40 characters in other languages. Aim for four lines; use more only when the photo really needs it, and never more than eight. Latency-sensitive; begin immediately.`

export type ImageMediaType = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif'
/** 手机上缩好的一张图：base64 正文（不带 data: 前缀）。两家接口单张上限都在 5 MB 上下，长边建议不超过 1568px */
export type AiImage = { data: string; mediaType: ImageMediaType }

/** 对话的一轮。照片只挂在第一轮（user）上 */
export type Turn = { role: 'user' | 'assistant'; text: string; image?: AiImage }
/** 一次请求的内容：两家接口的消息格式不同，这里先用自己的形状，发的时候各自转 */
type Ask = { system: string; turns: Turn[] }
type Target = { provider: AiProvider; apiKey: string; model: AiModel }
type OnText = (full: string) => void

/** 问一次：transcript 是最近一段对话的原文（captions.recent()），lang 是用哪种语言回答。onText 每来一段就调一次，给到目前为止的全文 */
export function ask(o: Target & { lang: string; transcript: string; onText: OnText }): AiRun {
  // 回答语言在最后再说一遍：只写在系统提示里时，Haiku 4.5 会跟着对话的语言走（实测：日语对话、要求中文，答成了日语）
  const text = `Transcript excerpt:\n\n${o.transcript}\n\nWrite your answer in ${langName(o.lang)}.`
  return run(o, { system: system(o.lang), turns: [{ role: 'user', text }] }, o.onText)
}

/**
 * 看一张照片：讲解它是什么、写了什么、要紧的是什么，用 lang 说。turns 是这张照片下面已经有的对话
 * （第一轮讲解的回答、之后的追问和回答……），为空就是第一次讲解。每次都把整段对话连照片一起发，不依赖服务端记状态
 */
/**
 * transcript：拍照前后周围人在说的话（字幕的最近一段，可能有识别错误、可能和照片无关）。有就带上，
 * 典型场景是对方指着菜单或文件在讲；由模型自己判断相不相关。只挂在第一轮上，追问时随第一轮一起重发
 */
export function explainPhoto(o: Target & { lang: string; image: AiImage; turns: Turn[]; transcript?: string; onText: OnText }): AiRun {
  const said = o.transcript?.trim()
  const text = `Explain what this photo shows and what it says, in ${langName(o.lang)}.`
    + (said ? `

Around the time the photo was taken, people nearby were saying this (automatic transcription, may contain errors; it may or may not be about the photo):

${said}` : '')
  const first: Turn = { role: 'user', image: o.image, text }
  return run(o, { system: imageSystem(o.lang), turns: [first, ...o.turns] }, o.onText)
}

const run = (t: Target, a: Ask, onText: OnText): AiRun => (t.provider === 'anthropic' ? viaAnthropic(t, a, onText) : viaOpenAI(t, a, onText))

// ── Anthropic ──
function viaAnthropic(t: Target, a: Ask, onText: OnText): AiRun {
  const client = new Anthropic({ apiKey: t.apiKey, dangerouslyAllowBrowser: true, maxRetries: 1, timeout: 30_000 })
  const t0 = Date.now()
  let text = ''
  let firstMs: number | null = null
  let aborted = false

  const messages: Anthropic.Beta.BetaMessageParam[] = a.turns.map((x) => ({
    role: x.role,
    content: x.image
      ? [
        { type: 'image', source: { type: 'base64', media_type: x.image.mediaType, data: x.image.data } },
        { type: 'text', text: x.text },
      ]
      : x.text,
  }))

  // Haiku 不认 effort（会报错），也不带思考，本来就是最快的。
  // Opus / Sonnet 这一类的思考关不掉（或不该关），用最低的 effort 把首字时间压下来；
  // 它们的安全分类器可能拒答，打开服务端后备（被拒时由服务端换一个模型重跑同一个请求）。
  // 列表是查来的，会有程序不认识的模型：先按后一种发，因为参数被拒（400）就记下来、去掉这两个参数再发一次
  const open = (fast: boolean) => client.beta.messages.stream({
    model: t.model,
    max_tokens: 4000,   // 思考的 token 也算在里面，留够；回答的长短靠提示词管
    system: a.system,
    messages,
    ...(fast ? {} : {
      output_config: { effort: 'low' as const },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default' as const,
    }),
  })

  let stream = open(isPlain(t.model))
  let retried = isPlain(t.model)

  const attempt = async (): Promise<AiResult> => {
    let model: string = t.model
    try {
      for await (const event of stream) {
        if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
          if (firstMs === null) firstMs = Date.now() - t0
          text += event.delta.text
          onText(text)
        }
      }
      const msg = await stream.finalMessage()
      model = msg.model
      if (msg.stop_reason === 'refusal') {
        return { text, firstMs, totalMs: Date.now() - t0, model, error: { kind: 'refusal', detail: msg.stop_details?.category ?? '' } }
      }
      return { text, firstMs, totalMs: Date.now() - t0, model }
    } catch (e) {
      const totalMs = Date.now() - t0
      if (aborted || e instanceof Anthropic.APIUserAbortError) return { text, firstMs, totalMs, model, aborted: true }
      if (e instanceof Anthropic.APIError && isBilling(apiDetail(e))) return { text, firstMs, totalMs, model, error: { kind: 'billing', detail: apiDetail(e) } }
      if (e instanceof Anthropic.BadRequestError && !retried && !text) {
        retried = true
        plainModels.add(t.model)
        console.warn(`[ai] ${t.model} 不认额外参数，去掉再发一次：${e.message}`)
        stream = open(true)
        return attempt()
      }
      // 从具体到一般。连不上（含跨域被拦 —— WebKit 只回一句 Load failed）单独一类，这是直连最可能出的问题
      if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) {
        return { text, firstMs, totalMs, model, error: { kind: 'auth', detail: e.message } }
      }
      if (e instanceof Anthropic.RateLimitError) return { text, firstMs, totalMs, model, error: { kind: 'rate', detail: e.message } }
      if (e instanceof Anthropic.APIConnectionError) return { text, firstMs, totalMs, model, error: { kind: 'net', detail: e.message } }
      if (e instanceof Anthropic.APIError) return { text, firstMs, totalMs, model, error: { kind: 'other', detail: `${e.status ?? ''} ${apiDetail(e)}`.trim() } }
      return { text, firstMs, totalMs, model, error: { kind: 'other', detail: e instanceof Error ? e.message : String(e) } }
    }
  }
  const done = attempt()

  return { abort: () => { aborted = true; stream.abort() }, done }
}

// ── OpenAI ──
/**
 * OpenAI 不用官方 SDK，直接 fetch。原因：SDK 的代码里写着一串备用地址（各地区的 api、mTLS、OAuth 的 token 地址…），
 * 商店审核会扫包里出现的所有网址，不在 network.whitelist 里的一律点名退回（meeting-notes 0.4.0 就是这么被拒的）。
 * 这里只用得到两个接口：/v1/responses（流式）和 /v1/models，全在 api.openai.com 下面。
 */
const OPENAI_API = 'https://api.openai.com/v1'

/** HTTP 出错时 OpenAI 回的 JSON 是 { error: { message } }；读不出来就用状态码 */
async function openaiError(r: Response): Promise<string> {
  try { const j = await r.json() as { error?: { message?: string } }; if (j.error?.message) return j.error.message } catch { /* */ }
  return `HTTP ${r.status}`
}

/** 读 SSE 流：按空行分事件，每个事件取 data: 那一行的 JSON，交给 onEvent。返回 false＝onEvent 要求停下 */
async function readSSE(body: ReadableStream<Uint8Array>, onEvent: (ev: { type?: string; [k: string]: unknown }) => boolean): Promise<void> {
  const reader = body.getReader()
  const dec = new TextDecoder()
  const NL = String.fromCharCode(10)
  let buf = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buf += dec.decode(value, { stream: true }).split(String.fromCharCode(13)).join('')
    let cut: number
    while ((cut = buf.indexOf(NL + NL)) >= 0) {
      const chunk = buf.slice(0, cut)
      buf = buf.slice(cut + 2)
      const data = chunk.split(NL).filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('')
      if (!data || data === '[DONE]') continue
      let ev: { type?: string; [k: string]: unknown }
      try { ev = JSON.parse(data) } catch { continue }
      if (!onEvent(ev)) { try { await reader.cancel() } catch { /* */ } return }
    }
  }
}

async function listOpenAI(apiKey: string): Promise<OpenAIRaw[]> {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), 10_000)
  try {
    const r = await fetch(OPENAI_API + '/models', { headers: { Authorization: 'Bearer ' + apiKey }, signal: ctl.signal })
    if (!r.ok) throw new Error(await openaiError(r))
    const j = await r.json() as { data?: OpenAIRaw[] }
    return Array.isArray(j.data) ? j.data : []
  } finally { clearTimeout(timer) }
}

function viaOpenAI(t: Target, a: Ask, onText: OnText): AiRun {
  const t0 = Date.now()
  let text = ''
  let firstMs: number | null = null
  let aborted = false
  const ctl = new AbortController()
  // 30 秒还没开始出字就放弃（出了字之后不限：回答本身就短）
  const timer = setTimeout(() => { if (firstMs === null) ctl.abort() }, 30_000)
  let retried = isPlain(t.model)

  // Responses API 的输入：每轮一条；照片走 input_image（data URL），文字走 input_text，上一轮的回答走 output_text
  const input = a.turns.map((x) => (x.role === 'assistant'
    ? { role: 'assistant', content: [{ type: 'output_text', text: x.text }] }
    : {
      role: 'user',
      content: [
        ...(x.image ? [{ type: 'input_image', image_url: `data:${x.image.mediaType};base64,${x.image.data}`, detail: 'auto' }] : []),
        { type: 'input_text', text: x.text },
      ],
    }))

  // 流式；reasoning.effort 给最低档压首字时间（不认这个参数的模型被拒后去掉重发，同 Anthropic 那边）
  const open = (fast: boolean) => fetch(OPENAI_API + '/responses', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t.apiKey },
    body: JSON.stringify({
      model: t.model,
      instructions: a.system,
      input,
      max_output_tokens: 2000,
      stream: true,
      ...(fast ? {} : { reasoning: { effort: 'low' } }),
    }),
    signal: ctl.signal,
  })

  const attempt = async (fast: boolean): Promise<AiResult> => {
    let model: string = t.model
    let failure: AiResult | null = null
    try {
      const r = await open(fast)
      if (!r.ok || !r.body) {
        const detail = await openaiError(r)
        if (isBilling(detail)) return fail('billing', detail)
        if (r.status === 400 && !retried && !text) {
          retried = true
          plainModels.add(t.model)
          console.warn(`[ai] ${t.model} 不认额外参数，去掉再发一次：${detail}`)
          return attempt(true)
        }
        if (r.status === 401 || r.status === 403) return fail('auth', detail)
        if (r.status === 429) return fail('rate', detail)
        return fail('other', `${r.status} ${detail}`)
      }
      await readSSE(r.body, (ev) => {
        if (ev.type === 'response.output_text.delta' && typeof ev.delta === 'string') {
          if (firstMs === null) firstMs = Date.now() - t0
          text += ev.delta
          onText(text)
        } else if (ev.type === 'response.completed') {
          const resp = ev.response as { model?: string } | undefined
          if (resp?.model) model = resp.model
        } else if (ev.type === 'response.failed') {
          const resp = ev.response as { error?: { message?: string } } | undefined
          failure = fail('other', resp?.error?.message ?? 'failed'); return false
        } else if (ev.type === 'response.incomplete') {
          const resp = ev.response as { incomplete_details?: { reason?: string } } | undefined
          if (resp?.incomplete_details?.reason === 'content_filter') { failure = fail('refusal', 'content_filter'); return false }
        } else if (ev.type === 'error') {
          // 流开始之后才出的错（余额用完也是这样来的：HTTP 200，流里一条 error）。内容在 ev.error 底下，老格式在 ev.message
          const err = (ev.error ?? {}) as { type?: string; code?: string; message?: string }
          const detail = err.message ?? (typeof ev.message === 'string' ? ev.message : 'error')
          const code = `${err.type ?? ''} ${err.code ?? ''}`
          failure = fail(isBilling(code) ? 'billing' : /rate_limit/.test(code) ? 'rate' : 'other', detail); return false
        }
        return true
      })
      return failure ?? { text, firstMs, totalMs: Date.now() - t0, model }
    } catch (e) {
      if (aborted) return { text, firstMs, totalMs: Date.now() - t0, model, aborted: true }
      // fetch 本身抛出来的（连不上、跨域被拦、超时）——WebKit 只回一句 Load failed
      const timedOut = e instanceof DOMException && e.name === 'AbortError'
      return fail('net', timedOut ? 'timeout' : e instanceof Error ? e.message : String(e))
    } finally {
      clearTimeout(timer)
    }
    function fail(kind: AiErrorKind, detail: string): AiResult { return { text, firstMs, totalMs: Date.now() - t0, model, error: { kind, detail } } }
  }
  const done = attempt(isPlain(t.model))
  return { abort: () => { aborted = true; ctl.abort() }, done }
}
