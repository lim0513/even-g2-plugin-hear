// 附和声（相槌）：听的人在对方说话中间插的「うん」「はい」「嗯」「yeah」。
//
// 实时字幕里它们各占一行（换了说话人就换行），眼镜上一共没几行，真正的内容被顶走。
// 这里只管**判断**；藏不藏、藏在哪儿由各工程定 —— hear 和 meeting-notes 都只藏眼镜上的，记录里照常留着。
//
// 判断的单位是「一个人连着说的一段」（一次发言）：**整段只由附和词组成**才算。
// 一句话里夹着的「うん、それで…」是说话人自己的口头语，不动。
//
// 两条防误杀：
//   - 「はい」「是的」「yes」同时也是对提问的回答。上一段是个问句时，这一段不算附和（hiddenBackchannels）。
//   - 「ううん」「いいえ」「いや」「不」「no」是否定，不在表里。
//
// 只有日／中／英／韩四张表；别的语言一律不算（宁可不藏）。表是凭常识列的，没拿真实会议录音统计过 ——
// 漏了的、误杀的，照用户反馈往表里加减。

/** 日语。写成规整后的形式：平假名、去掉长音「ー」和促音「っ」（うーん→うん、へえー→へえ、そっか→そか、マジ→まじ） */
const JA = [
  'うん', 'はい', 'ええ', 'え', 'あ', 'ああ', 'お', 'おお', 'へえ', 'へ', 'ほう', 'ほお', 'ほ', 'ふん', 'ふむ', 'うむ', 'ん', 'は', 'はあ',
  'そう', 'そうです', 'そうですね', 'そうですか', 'そうですよね', 'そうなんですね', 'そうなんですか', 'そうなんだ',
  'そうだね', 'そうだよね', 'そうね', 'そうか', 'そか',
  'なるほど', 'なるほどね', 'なるほどですね', 'ですね', 'ですよね', 'だね', 'だよね', 'ね', 'ねえ',
  'たしかに', '確かに', 'ほんと', 'ほんとに', 'ほんとだ', '本当', '本当に', '本当だ', 'まじ', 'まじで',
]
/** 中文（简体 + 繁体） */
const ZH = [
  '嗯', '恩', '唔', '哦', '噢', '喔', '啊', '呃', '欸', '诶', '哎', '嗯哼',
  '对', '对的', '对啊', '是', '是的', '是啊', '是吧', '是吗', '好', '好的', '行',
  '这样', '这样啊', '是这样', '是这样啊', '原来如此', '原来是这样', '没错', '确实', '的确', '真的', '真的吗',
  '對', '對的', '對啊', '是嗎', '這樣', '這樣啊', '是這樣', '是這樣啊', '原來如此', '原來是這樣', '沒錯', '確實', '的確', '真的嗎',
]
/** 英语。规整后没有空格和标点（uh-huh→uhhuh、I see→isee、that's right→thatsright） */
const EN = [
  'yeah', 'yea', 'yes', 'yep', 'yup', 'uhhuh', 'mmhmm', 'mhm', 'mm', 'mmm', 'hmm', 'hm', 'uh', 'um', 'oh', 'ah',
  'okay', 'ok', 'right', 'isee', 'exactly', 'indeed', 'really', 'thatsright', 'isthatso',
]
/** 韩语 */
const KO = [
  '네', '넵', '예', '응', '어', '음', '아', '오', '아하', '그래', '그래요', '그렇군요', '그렇구나', '그렇죠', '그쵸',
  '맞아', '맞아요', '맞습니다', '정말', '정말요', '진짜', '진짜요', '그렇습니까',
]

const WORDS = new Set([...JA, ...ZH, ...EN, ...KO])
const LONGEST = Math.max(...[...WORDS].map((w) => w.length))
/** 规整后超过这么长就不看了：这么长的一段不会只是附和，也给下面的匹配封个顶 */
const MAX_LEN = 48

/** 规整：小写、片假名→平假名、去掉空白／标点／符号／长音／促音 */
function normalize(text: string): string {
  let out = ''
  for (const ch of text.toLowerCase()) {
    const c = ch.codePointAt(0)!
    if (c >= 0x30a1 && c <= 0x30f6) { out += String.fromCodePoint(c - 0x60); continue }   // ァ..ヶ → ぁ..ゖ
    out += ch
  }
  return out.replace(/[\s\p{P}\p{S}ーっ]/gu, '')
}

/**
 * 这段话是不是**只由附和词组成**（可以重复、可以连着几个：「うん、うん、そうですね」）。
 * 空的、只有标点的不算。
 */
export function isBackchannel(text: string): boolean {
  const s = normalize(text)
  if (!s || s.length > MAX_LEN) return false
  // 从头往后推：ok[i]＝前 i 个字能正好切成表里的词。不用正则的 (a|aa)+ —— 「ああああ…X」会回溯到指数级
  const ok = new Array<boolean>(s.length + 1).fill(false)
  ok[0] = true
  for (let i = 0; i < s.length; i++) {
    if (!ok[i]) continue
    for (let n = 1; n <= LONGEST && i + n <= s.length; n++) if (WORDS.has(s.slice(i, i + n))) ok[i + n] = true
  }
  return ok[s.length]
}

/** 日语里不带问号的问句结尾（Soniox 有时写「〜ですか。」） */
const JA_ASK = /(?:ですか|ますか|ましたか|ませんか|でしょうか|だろうか|かな|かね|っけ)[。.」』）)\s]*$/

/** 这段话是不是在问对方：以问号结尾，或者是日语的问句结尾。本身只是附和的（「そうですか」）不算 */
export function isQuestion(text: string): boolean {
  const s = text.trim()
  if (!s) return false
  if (!/[?？][」』）)"'\s]*$/.test(s) && !JA_ASK.test(s)) return false
  return !isBackchannel(s)
}

/**
 * 一串按先后排的发言（每项是一个人连着说的一段）里，哪几段是该藏的附和声。
 * 空白的段不参与（不算上一段，自己也不藏 —— 调用方本来就不画它）。
 */
export function hiddenBackchannels(turns: readonly string[]): boolean[] {
  let prev = ''
  return turns.map((text) => {
    if (!text.trim()) return false
    const hide = isBackchannel(text) && !isQuestion(prev)
    prev = text
    return hide
  })
}
