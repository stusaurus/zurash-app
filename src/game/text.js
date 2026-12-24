// Every word the finished game shows. Keep all wording here: a second language
// is then one more object, and the font subset is built from this file.
const SIDES = ["上", "右", "下", "左"];
/** "|" marks where a long phrase may break; Japanese has no spaces to do it. */
const t = ([words]) => words.replaceAll("|", "\u200b");

export const TEXT = {
  names: {
    melon: "メロン",
    soda: "ソーダ",
    grape: "グレープ",
    cola: "コーラ",
    pair: ["オレンジ", "あお"],
  },
  levels: { melon: "やさしい", soda: "ふつう", grape: "つよい", cola: "恐つよ" },
  hello: {
    melon: "いっしょに滑ろう！",
    soda: "星は、ぜんぶもらうよ！",
    grape: "きみの次の手、見えてるよ。",
    cola: "氷の上で、負けたことはない。",
  },
  cheer: {
    melon: "わあ、勝っちゃった！",
    soda: "へへっ、おさきに！",
    grape: "読みどおりだね。",
    cola: "まだまだだな。",
  },
  sigh: {
    melon: "つよいなあ。また滑ろうね！",
    soda: "くやしい！ もう1回！",
    grape: "その手は読めなかった…",
    cola: "みごとだ。きみが王者だ。",
  },

  title: {
    play: "あそぶ",
    resume: "つづきから",
    fresh: "ライバルをえらぶ",
    pair: "ふたりで対戦",
    adventure: "ぼうけん",
    howto: "あそびかた",
    settings: "せってい",
    forgetful: t`この端末では|記録を残せません。|閉じると|最初からになります。`,
  },

  rivals: {
    title: "ライバルをえらぶ",
    back: "もどる",
    crystals: (n, all) => `雪の結晶 ${n}／${all}`,
    count: (n, all) => `${n}／${all}`,
    locked: "？？？",
    unlock: (name) => `${name}に勝つと登場`,
    next: "つぎはここ！",
    play: (name, rink, won) => `${name}と「${rink}」で対戦${won ? "（勝った氷原）" : ""}`,
    rinks: ["はじまり", "ふたつの谷", "回廊"],
  },

  pair: {
    title: "ふたりで対戦",
    lead: t`1台を|ふたりで使います。|どの氷原で遊ぶ？`,
  },

  match: {
    menu: "メニュー",
    soundOn: "音を消す",
    soundOff: "音を出す",
    undo: "もどす",
    score: (name, n) => `${name}の星 ${n}こ`,
    theirTurn: (name) => `${name}の番`,
    start: t`丸い印をタップ！ 先に壁を1つ|動かせるよ`,
    startKeys: t`丸い印をクリック！ 先に壁を1つ|動かせるよ`,
    picked: "矢印をタップして、壁をずらそう",
    pickedKeys: "矢印をクリックして、壁をずらそう",
    shifted: "壁をずらした！ つぎは滑ろう",
    thinking: "考えているよ…",
    star: (name) => `${name}が星を取った！`,
    repeat: t`同じ形が|続いているよ。|ちがう壁を|ためしてみよう`,
    noSlide: "そっちには滑れないよ",
    trap: t`だれかが|動けなくなるから、|そっちには|行けないよ`,
    pass: t`通りすぎちゃう！ 壁を使って、|星の上で|止まろう`,
    wallStuck: t`この壁は、|いまは|動かせないよ`,
    wallBlocked: t`壁は、|そっちには|動かせないよ`,
    wallDone: t`壁をずらせるのは、|1回に1つだけ。|つぎは滑ろう`,
    stuck: "だれも動けなくなったので、引き分け！",
    forgetful: t`この端末に|記録を|残せなくなったよ`,
    board: "氷の盤",
    slideTo: (dir, star) => `${SIDES[dir]}へ滑る${star ? "（星が取れる）" : ""}`,
    wallAt: (row, column) => `上から${row}、左から${column}の壁`,
    shiftTo: (dir) => `壁を${SIDES[dir]}へずらす`,
    told: (name, wall, dir, star) =>
      `${name}は${wall ? "壁をずらして、" : ""}${SIDES[dir]}へ滑った${star ? "。星を取った！" : "。"}`,
    you: "あなた",
    before: "さっき",
  },

  practice: {
    skip: "とばす",
    count: (n, all) => `れんしゅう ${n}／${all}`,
    slide: {
      ask: t`氷の上は、|なにかに|当たるまで|止まらない。|光る星をタップ！`,
      miss: t`そっちじゃなくて、|星のほうへ|滑ってみよう`,
      done: t`星の上で止まった！ これで1点`,
    },
    wall: {
      ask: t`このまま滑ると、|星を|通りすぎちゃう…。|壁をタップ！`,
      picked: t`星の向こうがわへ、|壁をずらそう`,
      shifted: t`止まる場所が、|星の上に変わった！ 滑ろう`,
      wrong: t`そこだと、|まだ止まれない。|「もどす」で|もう1回`,
      miss: t`通りすぎると、|星は取れないんだ。|壁を使おう`,
      done: t`ナイス！ これが|ズラッシュのコツ`,
    },
    rival: {
      ask: t`相手の手前でも|止まれるよ。|相手を|壁のかわりに使おう！`,
      miss: t`相手に向かって|滑ってみよう`,
      done: t`かんぺき！ 先に|星を3つ|取ったら勝ちだよ`,
    },
    next: "つぎへ",
    begin: (name) => `${name}と対戦する`,
    finish: "おわる",
  },

  result: {
    win: "勝ち！",
    lose: "負け…",
    pairWin: (name) => `${name}の勝ち！`,
    draw: "引き分け",
    crystal: (n, all) => `雪の結晶をゲット！ ${n}／${all}`,
    arrived: (name) => `新しいライバル、\u200b${name}が登場！`,
    next: "つぎのライバルへ",
    nextRink: "つぎの氷原へ",
    ending: "表彰式へ",
    again: "もう1回",
    revenge: "もう1回たたかう",
    back: "1手もどして続ける",
    choose: "ライバルをえらぶ",
    rinks: "氷原をえらぶ",
    title: "タイトルへ",
  },

  ending: {
    title: "氷原の王者になった！",
    lead: "4人のライバル、ぜんいんに勝ったよ。",
    more: (left) => `雪の結晶は、あと${left}こ。\u200bのこりの氷原にも\u200bいってみよう！`,
    all: "雪の結晶も、ぜんぶ集まった！ すごい！",
    thanks: "あそんでくれて、ありがとう！",
    close: "タイトルへ",
  },

  menu: {
    title: "ひとやすみ",
    resume: "つづける",
    restart: "最初からやりなおす",
    howto: "あそびかた",
    quit: "やめてタイトルへ",
    kept: t`この対戦は、|あとで|続きから遊べます。`,
  },

  replace: {
    title: "つづきから遊ぶ？",
    cpu: (name) => `${name}との対戦が、\u200b途中です。`,
    pair: t`ふたりの対戦が、|途中です。`,
    lost: t`新しく始めると、|そのつづきは|消えます。`,
    resume: "つづきから",
    start: "新しく始める",
  },

  howto: {
    title: "あそびかた",
    rules: [
      t`先に|星を3つ|取ったら勝ち。`,
      t`滑ると、|壁・相手・はしに|当たるまで|止まらない。`,
      t`星の上で|止まると取れる。|通りすぎると|取れない。`,
      t`滑る前に、|壁を1つだけ、|1マスずらせる。`,
    ],
    touch: t`止まる場所を|タップすると滑る。|盤をスワイプしても|滑れる。|壁は、|指でずらせる。`,
    keys: t`止まる場所を|クリックすると滑る。|矢印キーでも滑れる。|壁は、|ドラッグでもずらせる。|Zキーで|1手もどす。`,
    practice: "れんしゅうする",
    close: "とじる",
  },

  settings: {
    title: "せってい",
    sound: "音",
    motion: "動き",
    on: "あり",
    off: "なし",
    full: "ふつう",
    calm: "ひかえめ",
    erase: "記録を消す",
    eraseAsk: t`勝った記録と|雪の結晶が、|ぜんぶ消えます。|本当に消しますか？`,
    eraseYes: "消す",
    eraseNo: "やめる",
    close: "とじる",
  },
};
