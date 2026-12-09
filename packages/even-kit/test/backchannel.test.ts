// even-kit/backchannel 的测试：node test/backchannel.test.ts
//
// 只证明规则自洽。表里的词全不全、真实会议里误杀多少，得拿真的字幕看（根 CLAUDE.md：单元测试只能证明模型自洽）
import { isBackchannel, isQuestion, hiddenBackchannels } from '../src/backchannel.ts'

let failed = 0
function check(name: string, ok: boolean, detail = '') {
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : '\n        ' + detail}`)
  if (!ok) failed++
}

const YES = [
  'うん', 'うん、うん、うん。', 'はい', 'はい、はい。', ' はい。', 'ええ。', 'うーん', 'へえー', 'へー', 'えっ', 'あっ、そうですか。',
  'そうですね。', 'そうそうそう', 'なるほど。', 'なるほどですね', 'そっか', 'たしかに。', '確かに', 'ハイ', 'マジで？', 'うんうん、そうですね。',
  '嗯', '嗯嗯。', '对对对', '是的。', '好的，好的。', '哦，这样啊。', '原来如此', '對，沒錯。',
  'Yeah.', 'yeah, yeah', 'Uh-huh.', 'Mm-hmm', 'Oh, okay.', 'I see.', 'Right, right.', "That's right.", 'OK',
  '네', '네, 네.', '아, 그렇군요.', '맞아요',
]
const NO = [
  '', '。', '、', 'ううん', 'いいえ', 'いや', 'はい、わかりました。', 'うん、それでね、昨日行ったんですが', 'はい、三月末です。', 'そうですね、まず予算から',
  'ありがとうございます', 'わかりました', '大丈夫です', 'お願いします', '違います',
  '不', '不是', '不对', '好的，我明白了', '嗯，我觉得可以', '谢谢',
  'No.', 'Yes, we can.', 'Okay, let me check.', 'Thanks', 'I see what you mean',
  '아니요', '네, 알겠습니다',
  'あ'.repeat(200) + 'X', 'うん'.repeat(40),
]
for (const s of YES) check(`是附和：「${s}」`, isBackchannel(s))
for (const s of NO) check(`不是附和：「${s.length > 24 ? s.slice(0, 24) + '…' : s}」`, !isBackchannel(s))

// 回溯：200 个「あ」加一个别的字，要立刻返回
{
  const t0 = performance.now()
  for (let i = 0; i < 2000; i++) isBackchannel('あ'.repeat(47) + 'X')
  const ms = performance.now() - t0
  check(`不回溯：2000 次 ${ms.toFixed(0)}ms`, ms < 500)
}

for (const s of ['日程ですか？', '三月末でよろしいですか。', 'ご確認いただけましたか', '这个包括验收吗？', 'Is that okay?', '本当ですか？', '괜찮습니까?', '「大丈夫？」'])
  check(`是问句：「${s}」`, isQuestion(s))
for (const s of ['そうですか。', 'そうなんですか？', '是吗？', 'Really?', '三月末です。', 'とか', '', '确实'])
  check(`不算问句：「${s}」`, !isQuestion(s))

// 一串发言里藏哪几段
const eq = (a: boolean[], b: boolean[]) => a.length === b.length && a.every((x, i) => x === b[i])
check('讲话中间的「うん」藏掉', eq(hiddenBackchannels(['昨日の会議で', 'うん', '決まった件ですが、', 'はい', '来週までに進めます。']), [false, true, false, true, false]))
check('问句后面的「はい」留着', eq(hiddenBackchannels(['三月末でよろしいですか？', 'はい。', 'では進めます。']), [false, false, false]))
check('「そうですか」后面的「はい」照样藏（那不是在问）', eq(hiddenBackchannels(['来週は休みです。', 'そうですか。', 'はい。']), [false, true, true]))
check('空白的段不算上一段', eq(hiddenBackchannels(['大丈夫ですか？', ' ', 'はい']), [false, false, false]))
check('问句和回答之间隔了一声附和，回答就按附和藏了（已知的局限）', eq(hiddenBackchannels(['大丈夫ですか？', 'うん', 'はい']), [false, false, true]))
check('中文：问句后的「是的」留着，平时的「嗯」藏掉', eq(hiddenBackchannels(['交货期包括验收吗？', '是的。', '好，那我们继续。', '嗯。']), [false, false, false, true]))

if (failed) { console.error(`\n${failed} 项失败`); process.exit(1) }
console.log('\n全部通过')
