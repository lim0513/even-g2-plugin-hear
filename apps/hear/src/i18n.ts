// 多语言：界面 + 眼镜文案。四语一张表，照 meeting-notes 的 i18n.ts。
// ja 栏容易混进假日语，test/fake-japanese.mjs 机器查，`npm test` 跑。
// 眼镜上的字只用汉字 / ASCII / 验过的符号（■ □ | !）。

// nl 是 2026-11 为荷兰的助听器用户加的，译文出自 Claude、未经母语者校对（设置里标了 beta）
export type Lang = 'zh' | 'ja' | 'en' | 'nl'
export const LANGS: Lang[] = ['zh', 'ja', 'en', 'nl']
export const LANG_NAMES: Record<Lang, string> = { zh: '中文', ja: '日本語', en: 'English', nl: 'Nederlands (beta)' }

type Row = Record<Lang, string>

const D: Record<string, Row> = {
  'app.title': { zh: 'Hear', ja: 'Hear', en: 'Hear', nl: 'Hear' },
  'saved': { zh: '已保存', ja: '保存しました', en: 'Saved', nl: 'Opgeslagen' },
  'show': { zh: '显示', ja: '表示', en: 'Show', nl: 'Tonen' },
  'hide': { zh: '隐藏', ja: '隠す', en: 'Hide', nl: 'Verbergen' },

  // 状态
  'status.live': { zh: '正在听', ja: '聞いています', en: 'Listening', nl: 'Luistert' },
  'status.paused': { zh: '已暂停', ja: '一時停止中', en: 'Paused', nl: 'Gepauzeerd' },
  'status.connecting': { zh: '正在连接', ja: '接続しています', en: 'Connecting', nl: 'Verbinden' },
  'status.reconnecting': { zh: '连接断了，正在重连', ja: '接続が切れました。再接続しています', en: 'Connection lost, reconnecting', nl: 'Verbinding verbroken, opnieuw verbinden' },
  'status.quiet': { zh: '在听。有人说话才连接 Soniox', ja: '待機中。声がすれば Soniox に接続します', en: 'Listening. Connects to Soniox when someone speaks', nl: 'Luistert. Verbindt met Soniox zodra iemand spreekt' },
  'status.error': { zh: '出错了', ja: 'エラーが起きました', en: 'Something went wrong', nl: 'Er ging iets mis' },

  // 设置
  'settings': { zh: '设置', ja: '設定', en: 'Settings', nl: 'Instellingen' },
  'lang': { zh: '界面语言', ja: '表示言語', en: 'Language', nl: 'Taal' },
  'lang.auto': { zh: '跟随手机', ja: 'スマホに合わせる', en: 'Same as phone', nl: 'Zelfde als telefoon' },
  'apiKey.placeholder': { zh: '粘贴你的 Soniox Key', ja: 'Soniox の Key を貼り付け', en: 'Paste your Soniox key', nl: 'Plak je Soniox-sleutel' },
  'settings.locked': { zh: '先暂停，才能改设置', ja: '設定を変えるには、先に一時停止してください', en: 'Pause first to change settings', nl: 'Pauzeer eerst om instellingen te wijzigen' },
  'caps.empty': { zh: '对方说的话会出现在这里，眼镜上同时显示。', ja: '相手の話した内容がここに表示されます。グラスにも同時に表示されます。', en: 'What people say appears here, and on the glasses at the same time.', nl: 'Wat mensen zeggen verschijnt hier, en tegelijk op de bril.' },
  'translate': { zh: '翻译成', ja: '翻訳先', en: 'Translate to', nl: 'Vertalen naar' },
  'translate.off': { zh: '关（只显示原话）', ja: 'オフ（原文のみ）', en: 'Off (original only)', nl: 'Uit (alleen origineel)' },
  'showSrc': { zh: '眼镜上同时显示原话', ja: 'グラスに原文も表示', en: 'Show the original on the glasses too', nl: 'Toon het origineel ook op de bril' },
  'tgtSpeech': { zh: '别人直接说目标语言时也显示', ja: '相手が翻訳先の言語で話したときも表示', en: 'Also show speech already in the target language', nl: 'Toon ook spraak die al in de doeltaal is' },
  'endpoint': { zh: '一句话什么时候定稿', ja: '発言を確定するタイミング', en: 'When a sentence is finalised', nl: 'Wanneer een zin wordt afgerond' },
  'hints': { zh: '周围会说的语言', ja: '周りで話される言語', en: 'Languages spoken around you', nl: 'Talen die om je heen gesproken worden' },
  'hints.hint': { zh: '语言码，逗号分隔，例如 ja, zh。只是提示，不是限定；常听到的都写上。', ja: '言語コードをカンマ区切りで（例：ja, zh）。ヒントであって制限ではありません。よく聞く言語は全部書いてください。', en: 'Language codes, comma-separated, for example ja, zh. Hints only, not a restriction; list every language you hear often.', nl: 'Taalcodes, gescheiden door komma’s, bijvoorbeeld nl, en. Alleen hints, geen beperking; noem elke taal die je vaak hoort.' },
  'terms': { zh: '术语和人名', ja: '用語・人名', en: 'Names and terms', nl: 'Namen en termen' },
  'terms.placeholder': { zh: '田中, 佐藤, 検収', ja: '田中, 佐藤, 検収', en: 'Tanaka, Sato, acceptance test', nl: 'Peter, Hielkema, gehoorapparaat' },
  'terms.hint': { zh: '逗号分隔。生僻的人名、公司名、产品名写在这儿，识别就按这个写法出字，不会听成同音的别的字。', ja: 'カンマ区切り。珍しい人名・社名・製品名を書いておくと、この表記で認識され、同音の別の字になりません。', en: 'Comma-separated. Rare names, companies and products listed here are recognised with this exact spelling instead of a homophone.', nl: 'Gescheiden door komma’s. Zeldzame namen, bedrijven en producten die hier staan, worden precies zo gespeld herkend in plaats van als een gelijkklinkend woord.' },
  'tt': { zh: '固定译法', ja: '訳語の固定', en: 'Fixed translations', nl: 'Vaste vertalingen' },
  'tt.placeholder': { zh: '田中=田中\n検収=验收', ja: '田中=田中\n検収=検収', en: 'Tanaka=Tanaka\nkenshu=acceptance', nl: 'Peter=Peter\nkenshu=oplevering' },
  'tt.hint': { zh: '每行「原文=译文」。人名写成「田中=田中」就不会被意译。只在开着翻译时起作用。', ja: '1 行に「原文=訳文」。人名を「田中=田中」と書けば意訳されません。翻訳オンのときだけ働きます。', en: 'One "source=target" per line. "Tanaka=Tanaka" keeps a name from being paraphrased. Only applies while translating.', nl: 'Eén "bron=doel" per regel. "Peter=Peter" voorkomt dat een naam wordt vertaald. Geldt alleen tijdens vertalen.' },
  'strict': { zh: '更强地偏向这些语言', ja: 'これらの言語をより強く優先する', en: 'Lean harder toward these languages', nl: 'Sterker naar deze talen neigen' },
  'strict.hint': {
    zh: '日语被写成一串中文（或反过来）时试试打开。只写一种语言时最可靠；写了多种时仍然可能互相串。不是硬性限定：说得清楚的别种语言照样会被识别出来。',
    ja: '日本語が中国語の文字で表示されてしまう（またはその逆の）ときに試してください。言語を一つだけ書いたときが最も確実で、複数書くと混ざることがあります。厳密な制限ではなく、はっきり話された別の言語はそのまま認識されます。',
    en: 'Turn on when Japanese comes out as Chinese characters (or the reverse). Most reliable with a single language listed; with several they can still get mixed up. It is not a hard limit: clearly spoken speech in another language is still recognised as such.',
    nl: 'Zet aan als een taal steeds als een andere wordt herkend. Het betrouwbaarst met één taal; met meerdere kunnen ze nog door elkaar lopen. Geen harde grens: duidelijk gesproken spraak in een andere taal wordt nog steeds herkend.',
  },
  'mic': { zh: '麦克风', ja: 'マイク', en: 'Microphone', nl: 'Microfoon' },
  'mic.glasses': { zh: '眼镜', ja: 'グラス', en: 'Glasses', nl: 'Bril' },
  'mic.phone': { zh: '手机', ja: 'スマホ', en: 'Phone', nl: 'Telefoon' },
  'quiet': { zh: '安静几分钟后断开', ja: '静かな状態が何分続いたら切断', en: 'Disconnect after quiet (minutes)', nl: 'Verbinding verbreken na stilte (minuten)' },
  'clearSec': { zh: '几秒没有新字幕就清屏', ja: '新しい字幕がないとき画面を消すまでの秒数', en: 'Clear glasses after idle (seconds)', nl: 'Bril leegmaken na stilte (seconden)' },
  'clearSec.hint': {
    zh: '最后一个字出现后过这么久，眼镜上的字幕自动清掉；期间只要有新字就重新计时。0＝不自动清。',
    ja: '最後の字幕が出てからこの秒数が過ぎると、グラスの字幕を自動で消します。新しい字幕が出るたびに数え直します。0 で自動消去なし。',
    en: 'Captions on the glasses are cleared this long after the last new text; any new text restarts the count. 0 = never.',
    nl: 'Ondertitels op de bril worden zo lang na de laatste nieuwe tekst gewist; nieuwe tekst start de teller opnieuw. 0 = nooit.',
  },
  'ai.title': { zh: 'AI 解答（试验）', ja: 'AI 回答（試験的）', en: 'AI answers (experimental)', nl: 'AI-antwoorden (experimenteel)' },
  'ai.provider': { zh: '用哪家', ja: '利用するサービス', en: 'Provider', nl: 'Aanbieder' },
  'ai.model': { zh: '模型', ja: 'モデル', en: 'Model', nl: 'Model' },
  'ai.hint': {
    zh: '填了所选那家的 Key 之后：眼镜单击把最近一段对话的文字发给 AI，回答显示在眼镜上，双击关闭，写完约 10 秒后也会自动关闭（回答长的多留一会儿）；手机上多出「拍照」按钮，让 AI 讲解一张照片。按各家的用量计费，算在你自己账上。Key 只存在这台手机上。',
    ja: '選んだサービスの Key を入力すると：グラスをタップで直前の会話のテキストを AI に送り、回答をグラスに表示（ダブルタップで閉じる。書き終わって約 10 秒で自動的に閉じます。長い回答は少し長めに表示）。スマホには「写真」ボタンが現れ、写真を AI に解説させられます。各社の利用料金はご自身のアカウントに請求されます。Key はこのスマホにだけ保存されます。',
    en: 'With a key for the chosen provider: a tap on the glasses sends the text of the last stretch of conversation to the AI and shows the answer on the glasses (double-tap to close; it also closes about 10 seconds after it finishes, longer for long answers), and a Photo button appears on the phone to have the AI explain a picture. Billed by the provider to your own account. Keys are stored only on this phone.',
    nl: 'Met een sleutel van de gekozen aanbieder: een tik op de bril stuurt de tekst van het laatste stuk gesprek naar de AI en toont het antwoord op de bril (dubbel tikken om te sluiten; het sluit ook vanzelf zo’n 10 seconden nadat het klaar is, langer bij lange antwoorden), en op de telefoon verschijnt een Foto-knop om de AI een foto te laten uitleggen. De aanbieder brengt dit in rekening op je eigen account. Sleutels worden alleen op deze telefoon bewaard.',
  },
  'ai.note.timing': { zh: 'AI（{m}）：首字 {f} 秒，写完 {t} 秒', ja: 'AI（{m}）：最初の文字まで {f} 秒、完了まで {t} 秒', en: 'AI ({m}): first text {f}s, done {t}s', nl: 'AI ({m}): eerste tekst {f}s, klaar {t}s' },
  'note.ai.noKey': { zh: '眼镜单击可以问 AI：先在设置的「AI 解答」里选一家，填上它的 API Key。', ja: 'グラスのタップで AI に質問できます。設定の「AI 回答」でサービスを選び、その API Key を入力してください。', en: 'A tap on the glasses can ask the AI: pick a provider under "AI answers" in Settings and enter its API key first.', nl: 'Een tik op de bril kan de AI iets vragen: kies eerst een aanbieder onder "AI-antwoorden" in Instellingen en vul de API-sleutel in.' },
  'ai.modelSwitched': { zh: '原来选的 AI 模型「{from}」已经停用，已自动换成「{to}」。可以在设置里另选。', ja: '選択していた AI モデル「{from}」は提供終了のため、「{to}」に切り替えました。設定で変更できます。', en: 'The AI model "{from}" is no longer available, so it was switched to "{to}". You can pick another in Settings.', nl: 'Het AI-model “{from}” is niet meer beschikbaar en is vervangen door “{to}”. Je kunt een ander kiezen in Instellingen.' },
  'ai.err.auth': { zh: 'AI 的 Key 无效或没有权限', ja: 'AI の Key が無効、または権限がありません', en: 'AI key is invalid or lacks permission', nl: 'AI-sleutel is ongeldig of heeft geen rechten' },
  'ai.err.rate': { zh: 'AI 限流了，稍后再试', ja: 'AI のレート制限です。しばらくしてからお試しください', en: 'AI rate limit reached, try again shortly', nl: 'AI-limiet bereikt, probeer het zo opnieuw' },
  'ai.err.net': { zh: '连不上 AI 服务（{e}）', ja: 'AI サービスに接続できません（{e}）', en: 'Cannot reach the AI service ({e})', nl: 'Kan de AI-dienst niet bereiken ({e})' },
  'ai.err.refusal': { zh: 'AI 没有回答这段内容', ja: 'AI はこの内容に回答しませんでした', en: 'The AI declined to answer this', nl: 'De AI wilde hier niet op antwoorden' },
  'ai.err.billing': { zh: 'AI 账户余额不足，请到对应的控制台充值', ja: 'AI アカウントの残高が不足しています。各社のコンソールでチャージしてください', en: 'AI account balance is too low. Add credit in the provider console', nl: 'Saldo van het AI-account is te laag. Vul het aan in de console van de aanbieder' },
  'ai.err.other': { zh: 'AI 出错：{e}', ja: 'AI でエラー：{e}', en: 'AI error: {e}', nl: 'AI-fout: {e}' },
  'quiet.hint': { zh: 'Soniox 按连接时长计费。打开就在听，但有人说话才连接；安静这么久就断开，再有声音立刻接上（最近 3 秒会补发，不缺字）。', ja: 'Soniox は接続時間で課金されます。起動後は待機し、声がしてから接続。これだけ静かなら切断し、声がすればすぐ再接続（直前 3 秒は補送）。', en: 'Soniox bills by connection time. Listening starts right away but it only connects when someone speaks; after this long without voice it disconnects, and reconnects on the next voice (the last 3 s are sent too, so nothing is missed).', nl: 'Soniox rekent per verbonden tijd. Het luisteren begint meteen, maar er wordt pas verbonden als iemand spreekt; na zo lang stilte wordt de verbinding verbroken en bij de volgende stem hersteld (de laatste 3 s gaan mee, dus er gaat niets verloren).' },
  'cost.hint': { zh: 'Soniox 实时识别每小时 0.12 美元（2026-10 官网定价），翻译不另收费；眼镜持续传字幕也更耗电。', ja: 'Soniox のリアルタイム認識は 1 時間 0.12 ドル（2026-10 の公式料金）、翻訳は追加料金なし。グラスへ字幕を送り続けるので電池も減ります。', en: 'Soniox real-time costs $0.12 per hour (pricing as of 2026-10), translation included; streaming captions also drains the glasses faster.', nl: 'Soniox realtime kost $0,12 per uur (prijs per 2026-10), vertaling inbegrepen; doorlopende ondertitels maken de bril ook sneller leeg.' },

  // 手机主画面
  'pause': { zh: '暂停', ja: '一時停止', en: 'Pause', nl: 'Pauzeren' },
  'resume': { zh: '继续', ja: '再開', en: 'Resume', nl: 'Hervatten' },
  'start': { zh: '开始', ja: '開始', en: 'Start', nl: 'Starten' },
  'clear': { zh: '清空眼镜', ja: 'グラスをクリア', en: 'Clear glasses', nl: 'Bril leegmaken' },
  'glasses.help': { zh: '眼镜上：长按 暂停／继续，单击 问 AI（回答显示时双击关闭），菜单 清屏，双击 退出。', ja: 'グラス：長押しで一時停止／再開、タップで AI に質問（回答表示中はダブルタップで閉じる）、メニューで画面をクリア、ダブルタップで終了。', en: 'On the glasses: long-press to pause or resume, tap to ask the AI (double-tap closes the answer), menu to clear, double-tap to exit.', nl: 'Op de bril: lang drukken = pauzeren of hervatten, tikken = AI vragen (dubbel tikken sluit het antwoord), menu = leegmaken, dubbel tikken = afsluiten.' },
  'note.netSlow': { zh: '网络慢：来不及发出去的声音会被丢掉，字幕可能漏字，但不会越拖越久。', ja: '回線が遅い状態です。送信が間に合わない音声は破棄されるため、字幕が抜けることがありますが、遅れが積み重なることはありません。', en: 'Slow network: audio that cannot be sent in time is dropped, so captions may skip words but will not fall further behind.', nl: 'Traag netwerk: audio die niet op tijd verzonden kan worden valt weg, dus de ondertitels kunnen woorden missen maar lopen niet verder achter.' },
  'note.noKey': { zh: '缺一把 Soniox 的 Key', ja: 'Soniox の Key が必要です', en: 'A Soniox key is needed', nl: 'Er is een Soniox-sleutel nodig' },
  'note.captionsStopped': { zh: '字幕已停：{d}', ja: '字幕停止：{d}', en: 'Captions stopped: {d}', nl: 'Ondertitels gestopt: {d}' },
  'note.micFail': { zh: '麦克风打不开（{m}）', ja: 'マイクを開けません（{m}）', en: 'Cannot open microphone ({m})', nl: 'Kan microfoon niet openen ({m})' },
  'note.settingsNotSaved': { zh: '设置没存上', ja: '設定を保存できません', en: 'settings not saved', nl: 'instellingen niet opgeslagen' },

  // 0.2.0 的手机页面
  'status.liveTr': { zh: '正在听，翻译成{l}', ja: '聞いています。{l}に翻訳中', en: 'Listening, translating to {l}', nl: 'Luistert, vertaalt naar {l}' },
  'status.ready': { zh: '还没开始', ja: 'まだ始めていません', en: 'Not started yet', nl: 'Nog niet gestart' },
  'status.setup': { zh: '还不能开始', ja: 'まだ始められません', en: 'Not ready yet', nl: 'Nog niet klaar' },
  // 手机状态行里的语言名，跟着界面语言走（眼镜上用的是 main.ts 的 SAFE_NAMES，那边要顾及字库）
  'lname.zh': { zh: '中文', ja: '中国語', en: 'Chinese', nl: 'Chinees' },
  'lname.ja': { zh: '日语', ja: '日本語', en: 'Japanese', nl: 'Japans' },
  'lname.en': { zh: '英语', ja: '英語', en: 'English', nl: 'Engels' },
  'lname.nl': { zh: '荷兰语', ja: 'オランダ語', en: 'Dutch', nl: 'Nederlands' },
  'first.lead': { zh: '把周围人说的话变成眼镜上的字。先填一把语音识别的 Key，它只存在这台手机上。', ja: '周りの人の話を、グラスの字幕にします。まず音声認識の Key を入力してください。Key はこのスマホにだけ保存されます。', en: 'Turns what people around you say into captions on your glasses. Start by entering a speech-recognition key; it is stored only on this phone.', nl: 'Zet wat mensen om je heen zeggen om in ondertitels op je bril. Begin met een sleutel voor spraakherkenning; die wordt alleen op deze telefoon bewaard.' },
  'first.hint': { zh: '在 {link} 注册，然后在左侧的 API Keys 里点 Create 生成。听一小时大约 0.12 美元，翻译也算在里面，从你自己的 Soniox 账户扣。', ja: '{link} に登録し、左の API Keys で Create を押して作成します。1 時間あたり約 0.12 ドル（翻訳込み）で、ご自身の Soniox アカウントに課金されます。', en: 'Sign up at {link}, then choose Create under API Keys on the left. About $0.12 per hour of listening, translation included, billed to your own Soniox account.', nl: 'Maak een account op {link} en kies dan Create onder API Keys links. Ongeveer $0,12 per uur luisteren, vertaling inbegrepen, afgerekend via je eigen Soniox-account.' },
  'first.go': { zh: '保存并开始', ja: '保存して開始', en: 'Save and start', nl: 'Opslaan en starten' },
  'first.need': { zh: '先把 Key 粘贴进来', ja: '先に Key を貼り付けてください', en: 'Paste a key first', nl: 'Plak eerst een sleutel' },
  'speak': { zh: '朗读', ja: '読み上げ', en: 'Read aloud', nl: 'Voorlezen' },
  'speak.off': { zh: '关', ja: 'オフ', en: 'Off', nl: 'Uit' },
  'speak.src': { zh: '原话', ja: '原文', en: 'Original', nl: 'Origineel' },
  'speak.dst': { zh: '译文', ja: '訳文', en: 'Translation', nl: 'Vertaling' },
  'speak.hint': {
    zh: '合成声音念给助听器／耳机听。译文要先开翻译。只按念出的时长计费，约每小时 0.7 美元。',
    ja: '合成音声で補聴器・イヤホンに。訳文は翻訳をオンにしてから。読み上げた時間だけ課金、1 時間あたり約 0.7 ドルです。',
    en: 'A synthetic voice for hearing aids or earphones. Translation needs translation turned on. Billed only for time actually spoken, about $0.70 per hour.',
    nl: 'Een synthetische stem voor hoortoestellen of oortjes. Vertaling vereist dat vertalen aanstaat. Alleen de daadwerkelijk gesproken tijd wordt berekend, ongeveer $0,70 per uur.',
  },
  'speak.hint.tr': {
    zh: '合成声音念给助听器／耳机听。原话按识别出的语言配声音。只按念出的时长计费，约每小时 0.7 美元。',
    ja: '合成音声で補聴器・イヤホンに。原文は認識した言語の声で。読み上げた時間だけ課金、1 時間あたり約 0.7 ドルです。',
    en: 'A synthetic voice for hearing aids or earphones. Original follows the detected language. Billed only for time actually spoken, about $0.70 per hour.',
    nl: 'Een synthetische stem voor hoortoestellen of oortjes. Origineel volgt de herkende taal. Alleen de daadwerkelijk gesproken tijd wordt berekend, ongeveer $0,70 per uur.',
  },
  'speak.needTr': { zh: '先选翻译成哪种语言', ja: '先に翻訳先の言語を選んでください', en: 'Choose a language to translate into first', nl: 'Kies eerst een taal om naar te vertalen' },
  'speak.needTrLive': { zh: '正在听。先暂停，再在设置里开翻译', ja: '聞いている最中です。一時停止してから設定で翻訳をオンにしてください', en: 'Listening now. Pause first, then turn on translation in Settings', nl: 'Luistert nu. Pauzeer eerst en zet dan vertalen aan in Instellingen' },
  'note.speakFail': { zh: '朗读出错了（{e}）', ja: '読み上げでエラーが起きました（{e}）', en: 'Read-aloud error ({e})', nl: 'Fout bij voorlezen ({e})' },
  'note.speakKey': { zh: '朗读出错：Soniox Key 不对', ja: '読み上げエラー：Soniox の Key が正しくありません', en: 'Read-aloud error: the Soniox key is not valid', nl: 'Fout bij voorlezen: de Soniox-sleutel is ongeldig' },
  'note.speakBudget': { zh: '朗读出错：Soniox 余额不足', ja: '読み上げエラー：Soniox の残高が不足しています', en: 'Read-aloud error: the Soniox balance has run out', nl: 'Fout bij voorlezen: het Soniox-tegoed is op' },
  'grp.tr': { zh: '翻译', ja: '翻訳', en: 'Translation', nl: 'Vertaling' },
  'grp.rec': { zh: '识别', ja: '認識', en: 'Recognition', nl: 'Herkenning' },
  'grp.speak': { zh: '朗读', ja: '読み上げ', en: 'Read aloud', nl: 'Voorlezen' },
  'speed': { zh: '语速', ja: '話す速さ', en: 'Speed', nl: 'Snelheid' },
  'speed.hint': { zh: '越快越跟得上对方。', ja: '速いほど相手の話に追いつけます。', en: 'Faster keeps up with the speaker better.', nl: 'Sneller houdt de spreker beter bij.' },
  'speed.normal': { zh: '1.0（正常）', ja: '1.0（標準）', en: '1.0 (normal)', nl: '1,0 (normaal)' },
  'speed.fastest': { zh: '1.3（最快）', ja: '1.3（最速）', en: '1.3 (fastest)', nl: '1,3 (snelst)' },
  'voice.for': { zh: '念{l}用的声音', ja: '{l}を読む声', en: 'Voice for {l}', nl: 'Stem voor {l}' },
  'grp.glass': { zh: '眼镜显示', ja: 'グラスの表示', en: 'Glasses display', nl: 'Weergave op de bril' },
  'grp.conn': { zh: '连接与费用', ja: '接続と料金', en: 'Connection and cost', nl: 'Verbinding en kosten' },
  'grp.key': { zh: 'Key 与界面语言', ja: 'Key と表示言語', en: 'Key and language', nl: 'Sleutel en taal' },
  'showSrc.one': { zh: '开：3 行原话 + 6 行译文。关：9 行都是译文。', ja: 'オン：原文 3 行 + 訳文 6 行。オフ：9 行すべて訳文。', en: 'On: 3 lines original + 6 translation. Off: all 9 lines translation.', nl: 'Aan: 3 regels origineel + 6 vertaling. Uit: alle 9 regels vertaling.' },
  'bc': { zh: '隐藏附和声', ja: '相槌を隠す', en: 'Hide short replies', nl: 'Korte reacties verbergen' },
  'bc.one': { zh: '整句只有「うん」「はい」「嗯」这类应声的话不上眼镜，朗读时也不念；问句后面的回答照常显示。手机上照常保留。支持日、中、英、韩。', ja: '「うん」「はい」だけの発話をグラスに出さず、読み上げでも読みません。質問への返事は表示します。スマホの字幕には残ります。日本語・中国語・英語・韓国語に対応。', en: 'Turns that are only "uh-huh", うん or はい stay off the glasses and are not read aloud; answers to a question still show. The phone still keeps them. Japanese, Chinese, English and Korean.', nl: 'Beurten met alleen "uh-huh", うん of はい komen niet op de bril en worden niet voorgelezen; antwoorden op een vraag wel. De telefoon bewaart ze. Japans, Chinees, Engels en Koreaans.' },
  'tgtSpeech.one': { zh: '关掉后只是眼镜上不显示（朗读译文时也不念），手机上照常保留。', ja: 'オフにしてもスマホの字幕には残ります（グラスに出さず、訳文の読み上げでも読みません）。', en: 'When off it is only left off the glasses (and not read aloud in Translation mode); the phone still keeps it.', nl: 'Uit betekent alleen niet op de bril (en niet voorgelezen in de stand Vertaling); de telefoon bewaart het wel.' },
  'endpoint.acc': { zh: '准', ja: '正確', en: 'Accurate', nl: 'Nauwkeurig' },
  'endpoint.fast': { zh: '快', ja: '速い', en: 'Fast', nl: 'Snel' },
  'endpoint.one': {
    zh: '「准」等停顿够长才定稿：分人准、句子完整、译文顺；一个字不丢，落后时扔掉没人说话的间隙追回来。「快」一停顿就定稿（最晚 1.5 秒）：字幕、译文、朗读都早出，长句分几段念、译文生硬些；网络慢时丢几个字。',
    ja: '「正確」は十分な間が空いてから確定：話者の区別が確かで、文が切れず、訳文も自然。取りこぼさず、遅れは無音部分を捨てて取り戻します。「速い」は間が空くとすぐ確定（遅くとも 1.5 秒）：字幕・訳文・読み上げが早く出る代わりに、長い文は数回に分かれ、訳文はややぎこちなく。通信が遅いと数文字落とします。',
    en: '"Accurate" waits for a proper pause before finalising: speakers are told apart reliably, sentences stay whole, translations read naturally; nothing is lost, and it catches up by skipping silent gaps. "Fast" finalises at the first pause (within 1.5 s): captions, translations and read-aloud come sooner, but long sentences arrive in pieces and translations are rougher; on a slow connection a few words are dropped.',
    nl: '“Nauwkeurig” wacht op een echte pauze voor het afronden: sprekers worden betrouwbaar uit elkaar gehouden, zinnen blijven heel, vertalingen lopen natuurlijk; er gaat niets verloren en achterstand wordt ingelopen door stille stukken over te slaan. “Snel” rondt af bij de eerste pauze (uiterlijk 1,5 s): ondertitels, vertalingen en voorlezen komen eerder, maar lange zinnen komen in stukken en vertalingen zijn stroever; op een trage verbinding vallen een paar woorden weg.',
  },
  'pauseSec': { zh: '「准」等多久的停顿才定稿', ja: '「正確」で確定するまでの間（秒）', en: 'Pause before finalising (Accurate)', nl: 'Pauze voor afronden (Nauwkeurig)' },
  'pauseSec.hint': { zh: '秒。短＝字幕、译文、朗读都早一点；长＝分人更准、整句更少被切断。只在「准」下起作用。', ja: '短いほど字幕・訳文・読み上げが早く、長いほど話者の区別が確かで文が切れにくくなります。「正確」のときだけ働きます。', en: 'Seconds. Shorter: captions, translations and read-aloud come a little sooner. Longer: speakers are told apart better and sentences are cut less. Only applies to Accurate.', nl: 'Seconden. Korter: ondertitels, vertalingen en voorlezen komen iets eerder. Langer: sprekers worden beter uit elkaar gehouden en zinnen minder geknipt. Geldt alleen voor Nauwkeurig.' },
  'tiers': { zh: '最新两行更亮', ja: '最新の 2 行を明るく', en: 'Brighter newest two lines', nl: 'Nieuwste twee regels helderder' },
  'tiers.hint': { zh: '最新的两行最亮，前面的暗一档，抬眼就能找到说到哪儿了。觉得前面的字太暗就关掉。', ja: '最新の 2 行をいちばん明るく、それより前を一段暗くします。どこまで読んだかが見つけやすくなります。前の行が暗すぎるときはオフにしてください。', en: 'The newest two lines are brightest and earlier ones a step dimmer, so your eye lands on what is being said. Turn off if the earlier lines are too dim.', nl: 'De nieuwste twee regels zijn het helderst en eerdere een stap gedimd, zodat je oog landt op wat er gezegd wordt. Zet uit als de eerdere regels te donker zijn.' },
  'lite': { zh: '简洁模式', ja: 'ライトモード', en: 'Lite mode', nl: 'Lichte stand' },
  'lite.hint': { zh: '字幕只占顶部几行，下面的视野留空。开着时「最新两行更亮」和「同时显示原话」不起作用。', ja: '字幕を上部の数行だけに表示し、下の視界を空けます。オンの間は「最新の 2 行を明るく」と「原文も表示」は働きません。', en: 'Captions take only a few lines at the top, leaving the lower view clear. While on, "Brighter newest two lines" and "Show the original too" have no effect.', nl: 'Ondertitels nemen maar een paar regels bovenaan in en laten het zicht eronder vrij. Zolang dit aanstaat hebben “Nieuwste twee regels helderder” en “Toon het origineel ook” geen effect.' },
  'lite.rows': { zh: '显示几行', ja: '表示する行数', en: 'Lines shown', nl: 'Aantal regels' },
  'lite.show': { zh: '翻译时显示', ja: '翻訳中に表示するもの', en: 'While translating, show', nl: 'Tijdens vertalen tonen' },
  'lite.dst': { zh: '译文', ja: '訳文', en: 'Translation', nl: 'Vertaling' },
  'lite.src': { zh: '原话', ja: '原文', en: 'Original', nl: 'Origineel' },
  'photo': { zh: '拍照讲解', ja: '写真を解説', en: 'Explain a photo', nl: 'Foto uitleggen' },
  'ai.row.hint': { zh: '单击眼镜问刚才的对话，或拍一张让它讲解', ja: 'グラスをタップで直前の会話を質問、または写真を撮って解説させる', en: 'Tap the glasses to ask about the conversation, or have a photo explained', nl: 'Tik op de bril om over het gesprek te vragen, of laat een foto uitleggen' },
  'photo.title': { zh: '照片讲解', ja: '写真の解説', en: 'Photo explanation', nl: 'Foto-uitleg' },
  'photo.close': { zh: '关闭', ja: '閉じる', en: 'Close', nl: 'Sluiten' },
  'photo.ask': { zh: '追问…', ja: '続けて質問…', en: 'Ask a follow-up…', nl: 'Vervolgvraag…' },
  'photo.hold': { zh: '按住 说话', ja: '押して話す', en: 'Hold to talk', nl: 'Ingedrukt houden' },
  'photo.release': { zh: '松开 结束', ja: '離して終了', en: 'Release to stop', nl: 'Loslaten' },
  'photo.send': { zh: '发送', ja: '送信', en: 'Send', nl: 'Verstuur' },
  'photo.me': { zh: '你', ja: 'あなた', en: 'You', nl: 'Jij' },
  'photo.heardNothing': { zh: '没听到话', ja: '声が聞き取れませんでした', en: 'Nothing heard', nl: 'Niets gehoord' },
  'note.battery': { zh: '眼镜电量只剩 {n}%。', ja: 'グラスの電池が残り {n}% です。', en: 'Glasses battery at {n}%.', nl: 'Batterij van de bril op {n}%.' },
  'photo.bad': { zh: '这张图读不出来，换一张试试', ja: 'この画像は読めませんでした。別の写真で試してください', en: 'Could not read that image, try another', nl: 'Kon die afbeelding niet lezen, probeer een andere' },
  'ai.who': { zh: 'AI 的回答', ja: 'AI の回答', en: 'AI answer', nl: 'Antwoord van de AI' },

  // Soniox 连接
  'sx.badKey': { zh: 'Key 无效', ja: 'Key が無効', en: 'invalid key', nl: 'ongeldige sleutel' },
  'sx.noPermission': { zh: 'Key 没有实时转写权限', ja: 'Key にリアルタイム文字起こしの権限がない', en: 'key lacks real-time permission', nl: 'sleutel mist realtime-rechten' },
  'sx.budget': { zh: 'Soniox 余额/预算用完', ja: 'Soniox の残高/予算切れ', en: 'Soniox balance/budget exhausted', nl: 'Soniox-tegoed/budget is op' },
  'sx.invalid': { zh: '配置被拒（invalid_request）', ja: '設定が拒否された（invalid_request）', en: 'config rejected (invalid_request)', nl: 'configuratie geweigerd (invalid_request)' },
  'sx.maxDuration': { zh: '到 300 分钟上限，换段', ja: '300 分の上限、セッション切替', en: '300-minute limit, new session', nl: 'limiet van 300 minuten, nieuwe sessie' },
  'sx.tempKey': { zh: '临时 Key 过期', ja: '一時 Key の期限切れ', en: 'temporary key expired', nl: 'tijdelijke sleutel verlopen' },
  'sx.limit': { zh: '并发/配额受限，稍后重试', ja: '同時接続/割当の制限、後で再試行', en: 'rate/quota limited, retrying', nl: 'limiet bereikt, opnieuw proberen' },
  'sx.other': { zh: '{e} 错误，重连中', ja: '{e} エラー、再接続中', en: '{e} error, reconnecting', nl: '{e}-fout, opnieuw verbinden' },
  'sx.network': { zh: '网络', ja: 'ネットワーク', en: 'network', nl: 'netwerk' },
  'sx.connectFail': { zh: '连不上：{e}', ja: '接続できません：{e}', en: 'cannot connect: {e}', nl: 'kan niet verbinden: {e}' },
  'sx.closed': { zh: '连接断开（{c}）', ja: '接続が切れた（{c}）', en: 'disconnected ({c})', nl: 'verbinding verbroken ({c})' },

  // 眼镜（只用汉字 / ASCII / ■ □ | !）
  'g.live': { zh: '■ 正在听', ja: '■ 聞いています', en: '■ Listening', nl: '■ Luistert' },
  'g.paused': { zh: '|| 已暂停  长按继续', ja: '|| 一時停止  長押しで再開', en: '|| Paused  long-press to resume', nl: '|| Gepauzeerd  lang drukken = verder' },
  'g.start': { zh: '□ 长按开始', ja: '□ 長押しで開始', en: '□ Long-press to start', nl: '□ Lang drukken om te starten' },
  'g.connecting': { zh: '□ 连接中', ja: '□ 接続中', en: '□ Connecting', nl: '□ Verbinden' },
  'g.quiet': { zh: '□ 在听  有声音自动连', ja: '□ 待機  声で接続', en: '□ Listening  connects on voice', nl: '□ Luistert  verbindt bij stem' },
  'g.ai.thinking': { zh: 'AI 思考中', ja: 'AI 考え中', en: 'AI thinking', nl: 'AI denkt na' },
  'g.ai.writing': { zh: 'AI 回答中', ja: 'AI 回答中', en: 'AI answering', nl: 'AI antwoordt' },
  'g.ai.nothing': { zh: 'AI：还没有可问的内容', ja: 'AI：まだ内容がありません', en: 'AI: nothing to ask yet', nl: 'AI: nog niets om te vragen' },
  'g.ai.closing': { zh: '{n} 秒后关闭', ja: '{n} 秒で閉じます', en: 'Closing in {n}', nl: 'Sluit over {n}' },
  'g.ai.more': { zh: '（太长，全文在手机上）', ja: '（長いため、全文はスマホで）', en: '(Too long. Full text on your phone)', nl: '(Te lang. Volledige tekst op je telefoon)' },
  'g.netSlow': { zh: '! 网络慢', ja: '! 回線が遅い', en: '! Slow network', nl: '! Traag netwerk' },
  'g.reconnecting': { zh: '! 重连中', ja: '! 再接続中', en: '! Reconnecting', nl: '! Opnieuw verbinden' },
  'g.noKey': { zh: '! 没有 Key  请在手机上设置', ja: '! Key 未設定  スマホで設定', en: '! No key  set it on the phone', nl: '! Geen sleutel  instellen op telefoon' },
  'g.translate.on': { zh: '翻译»{l}', ja: '翻訳»{l}', en: '»{l}', nl: '»{l}' },
  'menu.clear': { zh: '清屏', ja: '画面をクリア', en: 'Clear', nl: 'Leegmaken' },
  'g.demoRestart': { zh: '! 演示从头再来', ja: '! デモを最初から', en: '! Demo restarting', nl: '! Demo begint opnieuw' },
}

let current: Lang = 'zh'
export function getLang(): Lang { return current }
export function setLang(l: Lang): void {
  current = l
  if (typeof document !== 'undefined') document.documentElement.lang = l
}
export function detectLang(): Lang {
  const l = (typeof navigator !== 'undefined' && (navigator.languages?.[0] ?? navigator.language) || '').toLowerCase()
  if (l.startsWith('ja')) return 'ja'
  if (l.startsWith('zh')) return 'zh'
  if (l.startsWith('nl')) return 'nl'
  return 'en'
}
export function resolveLang(setting: string | undefined): Lang {
  return setting === 'zh' || setting === 'ja' || setting === 'en' || setting === 'nl' ? setting : detectLang()
}
export function t(key: string, vars?: Record<string, string | number>): string {
  const row = D[key]
  let s = row ? row[current] : key
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v))
  return s
}
