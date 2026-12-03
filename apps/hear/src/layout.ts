// 眼镜布局。不依赖 SDK。
//
// 6 个容器，位置在建页时定死（textContainerUpgrade 只能换文字和亮度）：
//
//   header  1 行   状态：■ Hear ／ || 已暂停 ／ ! 重连中
//   capture 全幅 × 底部 28px，内容一个全角空格，**只负责收手势**（isEventCapture）。
//           固件会把手势容器里的字上下平移（顶栏挂过，字被滚没了），所以挂到一个没字的容器上，
//           叠在 now 的最后一行上，什么都不画。照 jp-train-hub 的做法
//   tr      同一行右端：翻译状态「翻译»中文」。单独一个容器才能靠右
//   top     3 行   y 32..116
//   mid     4 行   y 120..232
//   now     2 行   y 232..288
//
// mid 和 now 原先是一个 6 行的 bottom。拆开是因为**亮度只能按容器设**：想让「最新的两行最亮、
// 前面的暗一档」（抬眼就落在正在说的话上），最新的两行就得自己占一个容器。字靠下放，新字从最下面顶上来。
// 三个容器行距一样、上下相邻，同一个亮度时看起来就是一整块。
//
// 开翻译：top = 原文（最暗）、mid + now = 译文。
// 不翻译：原文 9 行，top + mid + now 连着放。
//
// ── AI 回答显示着的时候换一套布局（整页重建一次，收起时再重建回来）──
//
//   header  第一行照旧：状态、电量（弹框期间也看得到）
//   tr      第一行右端：平时是翻译状态，自动收起前最后几秒换成倒计时「5 秒后关闭」。
//           倒计时不能写进 ai —— 更新 ai 会把滚动打回顶部；也别在框里给它让一条：滚动指示是固件画在 ai 右边缘的，
//           ai 一收窄它就缩进框里、悬在半空（试过，难看）
//   frame   圆角框（从第二行开始），只画线（内容一个全角空格）
//   ai      框里面正好 AI_ROWS 行高，放回答，**它收手势**：回答超过一屏由固件原生滚（右边出滚动指示）。
//           框和字必须分成两个容器 —— 一个容器带 padding 的话，滚起来字会压到边框线上、上下各露半行（模拟器实测）
//   mid     框下面 2 行，较早的字幕（暗一档）
//   now     最下面 2 行，最新的字幕
// 开翻译加显示原文时，弹框期间只出译文（原文和译文对不齐，剩一两行原文只是碎片）。
// 只更新 mid／now 不影响 ai 的滚动位置（实测），但更新 ai 自己会让它回到顶部 —— 所以写完之后才能滑。

import { wrapPx, lastLinesPx, SCREEN_W } from 'even-kit/wrap'

export const C = {
  header: { id: 1, name: 'header' },
  top: { id: 2, name: 'top' },
  mid: { id: 3, name: 'mid' },
  now: { id: 6, name: 'now' },
  tr: { id: 4, name: 'tr' },
  capture: { id: 5, name: 'capture' },
  frame: { id: 7, name: 'frame' },
  ai: { id: 8, name: 'ai' },
} as const

export type Block = keyof typeof C
/** 有内容、需要更新的块。capture 和 frame 不更新 */
export type ContentBlock = Exclude<Block, 'capture' | 'frame'>
export type Layout = 'main' | 'ai'
/** 每套布局里要更新的块 */
export const BLOCKS: Record<Layout, ContentBlock[]> = {
  main: ['header', 'top', 'mid', 'now', 'tr'],
  ai: ['header', 'tr', 'ai', 'mid', 'now'],
}

/** textColor 0–4 */
export const DIM = 1
export const MID = 2
export const BRIGHT = 4

const INNER = 28
export const ROWS = { top: 3, mid: 4, now: 2 } as const

type Box = { x: number; y: number; w: number; h: number }

const MAIN: Partial<Record<Block, Box>> = {
  header: { x: 0, y: 0, w: 400, h: 30 },
  tr: { x: 406, y: 0, w: 170, h: 30 },
  top: { x: 0, y: 32, w: 576, h: INNER * ROWS.top },
  mid: { x: 0, y: 120, w: 576, h: INNER * ROWS.mid },
  now: { x: 0, y: 120 + INNER * ROWS.mid, w: 576, h: INNER * ROWS.now },
  capture: { x: 0, y: 288 - INNER, w: 576, h: INNER },
}

/** 回答框一屏几行。回答的提示词要求最多 5 行短句，多数一屏放得下；再高的话框下的字幕就太少了 */
export const AI_ROWS = 4
/** 框下面的字幕行数（较早的 + 最新的） */
export const AI_CAP = { mid: 2, now: 2 } as const
/** 框线到字之间的空隙 */
const GAP = 6
const FRAME_H = INNER * AI_ROWS + GAP * 2 + 2

/** 框的上沿：顶栏下面 */
const FRAME_Y = 32

const POPUP: Partial<Record<Block, Box>> = {
  header: MAIN.header,
  tr: MAIN.tr,
  frame: { x: 4, y: FRAME_Y, w: 568, h: FRAME_H },
  ai: { x: 12, y: FRAME_Y + GAP + 1, w: 552, h: INNER * AI_ROWS },
  mid: { x: 0, y: 288 - INNER * (AI_CAP.mid + AI_CAP.now), w: 576, h: INNER * AI_CAP.mid },
  now: { x: 0, y: 288 - INNER * AI_CAP.now, w: 576, h: INNER * AI_CAP.now },
}

export const BOX: Record<Layout, Partial<Record<Block, Box>>> = { main: MAIN, ai: POPUP }

export type Screen = { layout: Layout } & Partial<Record<ContentBlock, string>> & { dim: Partial<Record<ContentBlock, number>> }

/**
 * 折行：按像素量（even-kit/wrap，字宽来自官方 pretext）。原先按「一行 55 列」估、少放一个字留余量，右边总空着一条。
 * 字幕是全宽容器，按屏宽折；回答框按框宽
 */
export const lastLines = (text: string, rows: number): string[] => lastLinesPx(text, rows, SCREEN_W)
/** 回答在框里一共折成几行（只用来估自动收起的时间；框里的字是固件自己折的） */
export const aiLineCount = (text: string): number => wrapPx(text, POPUP.ai!.w).length
