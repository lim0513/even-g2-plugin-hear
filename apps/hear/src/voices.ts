// Soniox 语音合成（tts-rt-v2）的音色表，2026-11 从 GET https://api.soniox.com/v1/tts-models 抓的 200 个。
// 接口只给名字、性别和一段英文描述，没有语言字段；下面的语言／地区是从描述里读出来的（「Low British baritone」→ 英语・英国）。
// 写死在这儿而不是运行时去拉：省一次请求、不用改 whitelist，而且标签要自己配（接口没有）。
// 每个音色其实 60 多种语言都能说，只是母语音色念自己的语言最自然；没列母语音色的语言（荷兰语……）用「通用」那几个。
import { getLang } from './i18n.ts'
import { langName } from 'even-kit/languages'

export type Voice = { id: string; lang: string; gender: 'f' | 'm'; region?: string }

/** 地区标签。没写 region 的就只标语言 */
const REGION: Record<string, { zh: string; ja: string; en: string; nl: string }> = {
  GB: { zh: '英国', ja: 'イギリス', en: 'UK', nl: 'VK' },
  US: { zh: '美国', ja: 'アメリカ', en: 'US', nl: 'VS' },
  AU: { zh: '澳大利亚', ja: 'オーストラリア', en: 'Australia', nl: 'Australië' },
  IN: { zh: '印度', ja: 'インド', en: 'India', nl: 'India' },
  AF: { zh: '非洲', ja: 'アフリカ', en: 'Africa', nl: 'Afrika' },
  ES: { zh: '西班牙', ja: 'スペイン', en: 'Spain', nl: 'Spanje' },
  MX: { zh: '墨西哥', ja: 'メキシコ', en: 'Mexico', nl: 'Mexico' },
  AR: { zh: '阿根廷', ja: 'アルゼンチン', en: 'Argentina', nl: 'Argentinië' },
  CO: { zh: '哥伦比亚', ja: 'コロンビア', en: 'Colombia', nl: 'Colombia' },
  BR: { zh: '巴西', ja: 'ブラジル', en: 'Brazil', nl: 'Brazilië' },
  PT: { zh: '葡萄牙', ja: 'ポルトガル', en: 'Portugal', nl: 'Portugal' },
  FR: { zh: '法国', ja: 'フランス', en: 'France', nl: 'Frankrijk' },
  CA: { zh: '加拿大', ja: 'カナダ', en: 'Canada', nl: 'Canada' },
  MA: { zh: '摩洛哥', ja: 'モロッコ', en: 'Morocco', nl: 'Marokko' },
  SA: { zh: '沙特', ja: 'サウジ', en: 'Saudi', nl: 'Saoedi' },
  EG: { zh: '埃及', ja: 'エジプト', en: 'Egypt', nl: 'Egypte' },
  VS: { zh: '南方', ja: '南部', en: 'South', nl: 'Zuid' },
  XX: { zh: '通用・英语口音', ja: '汎用・英語なまり', en: 'General, English accent', nl: 'Algemeen, Engels accent' },
}

const v = (id: string, lang: string, gender: 'f' | 'm', region?: string): Voice => ({ id, lang, gender, region })

export const VOICES: Voice[] = [
  // 中文
  v('Meilin', 'zh', 'f'), v('Wei', 'zh', 'm'), v('Haoran', 'zh', 'm'), v('Zihan', 'zh', 'm'),
  // 日本語
  v('Nanami', 'ja', 'f'), v('Aoi', 'ja', 'f'), v('Yuki', 'ja', 'f'), v('Hikari', 'ja', 'f'), v('Sakura', 'ja', 'f'), v('Rina', 'ja', 'f'),
  v('Kenji', 'ja', 'm'), v('Haruto', 'ja', 'm'), v('Sota', 'ja', 'm'), v('Riku', 'ja', 'm'), v('Yuto', 'ja', 'm'),
  // 한국어
  v('Mina', 'ko', 'f'), v('Jiwoo', 'ko', 'f'), v('Jihoon', 'ko', 'm'), v('Minjun', 'ko', 'm'), v('Seojun', 'ko', 'm'), v('Daeho', 'ko', 'm'), v('Hyunwoo', 'ko', 'm'), v('Junseo', 'ko', 'm'),
  // English
  v('Daniel', 'en', 'm', 'GB'), v('Oliver', 'en', 'm', 'GB'), v('Arthur', 'en', 'm', 'GB'), v('Miles', 'en', 'm', 'GB'), v('Nigel', 'en', 'm', 'GB'), v('Alistair', 'en', 'm', 'GB'),
  v('Elliot', 'en', 'm', 'GB'), v('Sebastian', 'en', 'm', 'GB'), v('Freddie', 'en', 'm', 'GB'),
  v('Nina', 'en', 'f', 'GB'), v('Emma', 'en', 'f', 'GB'), v('Isla', 'en', 'f', 'GB'), v('Victoria', 'en', 'f', 'GB'), v('Poppy', 'en', 'f', 'GB'), v('Freya', 'en', 'f', 'GB'), v('Imogen', 'en', 'f', 'GB'), v('Arabella', 'en', 'f', 'GB'),
  v('Grace', 'en', 'f', 'US'), v('Hazel', 'en', 'f', 'US'), v('Juliet', 'en', 'f', 'US'), v('Sloane', 'en', 'f', 'US'), v('Brooke', 'en', 'f', 'US'),
  v('Bryce', 'en', 'm', 'US'), v('Evan', 'en', 'm', 'US'), v('Nathan', 'en', 'm', 'US'), v('Wesley', 'en', 'm', 'US'), v('Curtis', 'en', 'm', 'US'), v('Preston', 'en', 'm', 'US'), v('Walter', 'en', 'm', 'US'),
  v('Russell', 'en', 'm', 'US'), v('Shane', 'en', 'm', 'US'), v('Silas', 'en', 'm', 'US'), v('Reid', 'en', 'm', 'US'), v('Emerson', 'en', 'm', 'US'), v('Harlan', 'en', 'm', 'US'), v('Bennett', 'en', 'm', 'US'), v('Logan', 'en', 'm', 'US'),
  v('Owen', 'en', 'm', 'AU'), v('Cooper', 'en', 'm', 'AU'), v('Mason', 'en', 'm', 'AU'), v('Ruby', 'en', 'f', 'AU'), v('Bonnie', 'en', 'f', 'AU'),
  v('Arjun', 'en', 'm', 'IN'), v('Rohan', 'en', 'm', 'IN'), v('Karan', 'en', 'm', 'IN'), v('Dev', 'en', 'm', 'IN'), v('Ashok', 'en', 'm', 'IN'), v('Priya', 'en', 'f', 'IN'),
  v('Tunde', 'en', 'm', 'AF'),
  // 通用（描述里没说口音，听起来是英语）：没有母语音色的语言用这几个
  v('Adrian', 'en', 'm', 'XX'), v('Trevor', 'en', 'm', 'XX'), v('Dominic', 'en', 'm', 'XX'),
  v('Harper', 'en', 'f', 'XX'), v('Cordelia', 'en', 'f', 'XX'), v('Reese', 'en', 'f', 'XX'), v('Piper', 'en', 'f', 'XX'), v('Kayla', 'en', 'f', 'XX'), v('Iris', 'en', 'f', 'XX'), v('Colleen', 'en', 'f', 'XX'), v('Margo', 'en', 'f', 'XX'), v('Nora', 'en', 'f', 'XX'),
  // Español
  v('Alvaro', 'es', 'm', 'ES'), v('Guillermo', 'es', 'm', 'ES'), v('Sergio', 'es', 'm', 'ES'), v('Hector', 'es', 'm', 'ES'), v('Javier', 'es', 'm', 'ES'), v('Marta', 'es', 'f', 'ES'),
  v('Emilio', 'es', 'm', 'MX'), v('Facundo', 'es', 'm', 'AR'), v('Mariana', 'es', 'f', 'CO'),
  v('Rafael', 'es', 'm'), v('Santiago', 'es', 'm'), v('Damian', 'es', 'm'), v('Alonso', 'es', 'm'), v('Lorenzo', 'es', 'm'), v('Emiliano', 'es', 'm'), v('Rodrigo', 'es', 'm'), v('Mateo', 'es', 'm'),
  v('Lucia', 'es', 'f'), v('Camila', 'es', 'f'), v('Valentina', 'es', 'f'), v('Renata', 'es', 'f'), v('Paulina', 'es', 'f'), v('Carmen', 'es', 'f'),
  // Português
  v('Thiago', 'pt', 'm', 'BR'), v('Vinicius', 'pt', 'm', 'BR'), v('Leandro', 'pt', 'm', 'BR'), v('Juliana', 'pt', 'f', 'BR'), v('Larissa', 'pt', 'f', 'BR'), v('Bruna', 'pt', 'f', 'BR'), v('Bianca', 'pt', 'f', 'BR'),
  v('Rui', 'pt', 'm', 'PT'), v('Nuno', 'pt', 'm', 'PT'), v('Bernardo', 'pt', 'm', 'PT'), v('Duarte', 'pt', 'm', 'PT'), v('Diogo', 'pt', 'm', 'PT'), v('Matilde', 'pt', 'f', 'PT'),
  // Français
  v('Julien', 'fr', 'm', 'FR'), v('Olivier', 'fr', 'm', 'FR'), v('Mathieu', 'fr', 'm', 'FR'), v('Baptiste', 'fr', 'm', 'FR'),
  v('Elodie', 'fr', 'f', 'FR'), v('Camille', 'fr', 'f', 'FR'), v('Manon', 'fr', 'f', 'FR'), v('Celine', 'fr', 'f', 'FR'), v('Noemie', 'fr', 'f', 'FR'),
  v('Antoine', 'fr', 'm', 'CA'), v('Genevieve', 'fr', 'f', 'CA'),
  // Deutsch
  v('Jonas', 'de', 'm'), v('Konrad', 'de', 'm'), v('Matthias', 'de', 'm'), v('Florian', 'de', 'm'), v('Tobias', 'de', 'm'), v('Reinhard', 'de', 'm'), v('Stefan', 'de', 'm'),
  v('Annika', 'de', 'f'), v('Lena', 'de', 'f'), v('Marlene', 'de', 'f'),
  // Italiano
  v('Marco', 'it', 'm'), v('Riccardo', 'it', 'm'), v('Massimo', 'it', 'm'), v('Alessandro', 'it', 'm'), v('Davide', 'it', 'm'), v('Giulio', 'it', 'm'), v('Giulia', 'it', 'f'), v('Valeria', 'it', 'f'),
  // Русский · Українська · Български · Polski
  v('Andrei', 'ru', 'm'), v('Vadim', 'ru', 'm'), v('Kirill', 'ru', 'm'),
  v('Taras', 'uk', 'm'), v('Bohdan', 'uk', 'm'),
  v('Yana', 'bg', 'f'),
  v('Marek', 'pl', 'm'), v('Szymon', 'pl', 'm'),
  // العربية
  v('Faisal', 'ar', 'm'), v('Layla', 'ar', 'f'), v('Rania', 'ar', 'f'), v('Hind', 'ar', 'f', 'MA'), v('Yousef', 'ar', 'm', 'SA'), v('Karim', 'ar', 'm', 'EG'),
  // 印度诸语言
  v('Kabir', 'hi', 'm'), v('Aarav', 'hi', 'm'), v('Nikhil', 'hi', 'm'), v('Aman', 'hi', 'm'), v('Manav', 'hi', 'm'),
  v('Kavya', 'hi', 'f'), v('Ishita', 'hi', 'f'), v('Shalini', 'hi', 'f'), v('Nisha', 'hi', 'f'),
  v('Karthik', 'ta', 'm'), v('Surya', 'ta', 'm'), v('Sundar', 'ta', 'm'), v('Rajan', 'ta', 'm'), v('Meena', 'ta', 'f'), v('Vani', 'ta', 'f'), v('Deepa', 'ta', 'f'), v('Divya', 'ta', 'f'),
  v('Sneha', 'kn', 'f'), v('Bhavana', 'kn', 'f'), v('Mohan', 'kn', 'm'),
  v('Gurpreet', 'pa', 'm'), v('Madhura', 'mr', 'f'), v('Venkat', 'te', 'm'), v('Lekha', 'ml', 'f'),
  // 东南亚
  v('Aiman', 'ms', 'm'), v('Nurul', 'ms', 'f'),
  v('Linh', 'vi', 'f'), v('Mai', 'vi', 'f', 'VS'), v('Huong', 'vi', 'f', 'VS'),
  v('Sari', 'id', 'f'), v('Bayu', 'id', 'm'), v('Rizky', 'id', 'm'), v('Wahyu', 'id', 'm'), v('Gilang', 'id', 'm'), v('Budi', 'id', 'm'),
  v('Reyna', 'tl', 'f'), v('Maricel', 'tl', 'f'),
]

/** 没特意选时念这种语言用哪个：中文 Meilin、日语 Nanami（用户选的）、其他语言有母语音色就用第一个，没有就 Adrian */
export function defaultVoice(lang: string): string {
  if (lang === 'zh') return 'Meilin'
  if (lang === 'ja') return 'Nanami'
  return VOICES.find((x) => x.lang === lang && x.region !== 'XX')?.id ?? 'Adrian'
}

/** 这种语言能选的音色：母语的在前，然后是通用的。表里没有这种语言就只有通用的 */
export function voicesFor(lang: string): Voice[] {
  const native = VOICES.filter((x) => x.lang === lang && x.region !== 'XX')
  const general = VOICES.filter((x) => x.region === 'XX')
  return [...native, ...general]
}

/** 下拉框里显示的标签：名字 · 地区（有的话）· 性别，按界面语言 */
export function voiceLabel(x: Voice): string {
  const ui = getLang()
  const parts = [x.id]
  if (x.region) parts.push(REGION[x.region][ui])
  else if (x.lang === 'en') parts.push(langName('en'))
  const G = { zh: ['女', '男'], ja: ['女性', '男性'], en: ['female', 'male'], nl: ['vrouw', 'man'] } as const
  parts.push(G[ui][x.gender === 'f' ? 0 : 1])
  return parts.join(' · ')
}

export const VOICE_IDS = new Set(VOICES.map((x) => x.id))
