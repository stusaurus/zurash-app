// Every word the finished game shows. Keep all wording here: a second language
// is then one more object, and the font subset is built from this file.
const SIDES = ["上", "右", "下", "左"];

/**
 * Japanese has no spaces, so "|" marks where a long phrase may break. A line
 * may also end after punctuation, but Safari wants to be told so.
 */
const breakable = (words) =>
  typeof words === "string" ? words.replaceAll("|", "\u200b")
    .replace(/[、。！？…](?![\s\u200b、。！？…」）]|$)/g, "$&\u200b")
    // What follows a closing bracket belongs to it.
    .replace(/」(?![\s\u200b\ufeff、。！？…]|$)/g, "$&\ufeff")
  : typeof words === "function" ? (...given) => breakable(words(...given))
  : Array.isArray(words) ? words.map(breakable)
  : Object.fromEntries(Object.entries(words).map(([name, one]) => [name, breakable(one)]));

/** The same for words from the data: a line may also end after a particle or a first word. */
export const phrases = (words) => breakable(words
  .replace(/(から|まで|なら|ない|[はがにでともへてくの])(?=[一-龠ァ-ヶ0-9])|を(?=.)|が(?=きれい|できた)|の(?=まとめ|おさらい|そり)|する(?=[ァ-ヶ])/g, "$&|")
  .replace(/(ナチュラル|クリスタル|クラシック|アイス|結晶|星あかりの)(?=[ァ-ヶ一-龠])/g, "$1|")
  .replace("ひと|休み", "|ひと休み").replace("木の|実", "木の実"));

/** What a repair is called, as something that can be done now, and the thing alone. */
const CAN = [["直す", "直せる"], ["つける", "つけられる"], ["替える", "替えられる"], ["整える", "整えられる"], ["置く", "置ける"], ["選ぶ", "選べる"], ["作る", "作れる"]];
export const able = (label) => {
  const [plain, can] = CAN.find(([end]) => label.endsWith(end));
  return label.replace("を", "を|").slice(0, -plain.length) + can;
};
const thingIn = (label) => label.split("を")[0];
/** What opens next, without its name. */
const placeFor = (area) => (area === "garden" ? "新しい場所" : "新しい部屋");

export const TEXT = breakable({
  names: {
    melon: "オレンジ",
    soda: "ソーダ",
    grape: "グレープ",
    cola: "コーラ",
    pair: ["みどり", "あお"],
  },
  levels: { melon: "やさしい", soda: "ふつう", grape: "つよい", cola: "恐つよ" },
  hello: {
    melon: "いっしょに滑ろう！",
    soda: "星は、ぜんぶもらうよ！",
    grape: "きみの次の手、見えてるよ。",
    cola: "氷の上では、負けないぞ。",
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
    grape: "その手は|読めなかった…",
    cola: "みごとだ。きみが王者だ。",
  },

  title: {
    play: "あそぶ",
    resume: "つづきから",
    fresh: "ライバルをえらぶ",
    pair: "ふたりで対戦",
    house: "家づくり",
    match: "対戦",
    begin: "はじめる",
    /** One short line on each card: what one does there, and later how far it went. */
    stages: (n, all) => (n ? `ステージ ${n}／${all}` : "氷のパズルで 家を直そう"),
    whole: "家が完成！",
    seeHouse: "家を見る",
    seePhotos: "写真を見る",
    /** Once the house can be seen from afar. */
    duel: (name) => `${name}と 勝負！`,
    crystals: (n, all) => (n ? `雪の結晶 ${n}／${all}` : "先に|星を3つ取ろう"),
    skate: "すべる",
    gifts: (n, all) => (n ? `おみやげ ${n}／${all}` : "星を集めて 帰ろう"),
    news: "新しいものが あるよ",
    howto: "あそびかた",
    settings: "せってい",
    forgetful: "この端末では|記録を残せません。|これからの分は、|閉じると消えます。",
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
    lead: "1台を|ふたりで使います。|どの氷原で遊ぶ？",
  },

  match: {
    menu: "メニュー",
    soundOn: "音を消す",
    soundOff: "音を出す",
    undo: "もどす",
    score: (name, n) => `${name}の星 ${n}こ`,
    theirTurn: (name) => `${name}の番`,
    /** All advice is written for a finger. */
    forMouse: (words) => words.replace("タップ", "クリック"),
    start: "丸い印をタップ！ 先に壁を1つ|動かせるよ",
    picked: "矢印をタップして、壁をずらそう",
    shifted: "壁をずらした！ つぎは滑ろう",
    thinking: "考えているよ…",
    star: (name) => `${name}が星を取った！`,
    repeat: "同じ形が|続いているよ。|ちがう壁を|ためしてみよう",
    noSlide: "そっちには滑れないよ",
    trap: "だれかが|動けなくなるから、|そっちには|行けないよ",
    pass: "通りすぎちゃう！ 壁を使って、|星の上で|止まろう",
    wallStuck: "この壁は、|いまは|動かせないよ",
    wallBlocked: "壁は、|そっちには|動かせないよ",
    wallDone: "壁をずらせるのは、|1回に1つだけ。|つぎは滑ろう",
    stuck: "だれも|動けなくなったので、|引き分け！",
    forgetful: "この端末に|記録を|残せなくなったよ",
    board: "氷の盤",
    slideTo: (dir, star) => `${SIDES[dir]}へ滑る${star ? "（星が取れる）" : ""}`,
    pushTo: (dir) => `${SIDES[dir]}へ押す`,
    wallAt: (row, column) => `上から${row}、左から${column}の壁`,
    shiftTo: (dir, far) => `壁を${SIDES[dir]}へ${far ? "2マス" : ""}ずらす`,
    told: (name, wall, dir, star) =>
      `${name}は${wall ? "壁をずらして、" : ""}${SIDES[dir]}へ滑った${star ? "。星を取った！" : "。"}`,
    you: "あなた",
    before: "さっき",
  },

  practice: {
    skip: "とばす",
    count: (n, all) => (all > 1 ? `れんしゅう ${n}／${all}` : "れんしゅう"),
    slide: {
      ask: "氷の上は、|なにかに|当たるまで|止まらない。|光る星をタップ！",
      miss: "そっちじゃなくて、|星のほうへ|滑ってみよう",
      done: "星の上で止まった！ これで1点",
    },
    wall: {
      ask: "このまま滑ると、|星を|通りすぎちゃう…。|壁をタップ！",
      picked: "星の向こうがわへ、|壁をずらそう",
      shifted: "止まる場所が、|星の上に変わった！ 滑ろう",
      wrong: "そこだと、|まだ止まれない。|「もどす」で|もう1回",
      miss: "通りすぎると、|星は取れないんだ。|壁を使おう",
      done: "ナイス！ これが|ズラッシュのコツ",
    },
    rival: {
      ask: "相手の手前でも|止まれるよ。|相手を|壁のかわりに使おう！",
      miss: "相手に向かって|滑ってみよう",
      done: "かんぺき！ 先に|星を3つ|取ったら勝ちだよ",
    },
    next: "つぎへ",
    begin: (name) => `${name}と対戦する`,
    finish: "おわる",
  },

  stage: {
    name: (n) => `ステージ ${n}`,
    left: ["あと", "手"],
    leftAll: (n) => `あと${n}手`,
    stars: (got, all) => `星 ${got}／${all}`,
    /** Said first, together with the stage's own line. */
    goal: (moves, stars) => `${moves}手で、|星を${stars > 1 ? `${stars}つ` : ""}取ろう。`,
    hint: "ヒント",
    hintLeft: (left, open) => `ヒント（${left ? `あと${left}つ` : "全部見た"}${open ? "" : "。答えは、まだひらいていない"}）`,
    again: "最初から",
    tools: { ice: "氷", glove: "グローブ", warp: "ワープ" },
    toolLeft: (name, n) => `${name}（あと${n}回）`,

    pickedFar: "矢印は1マス、|手ぶくろは|2マス動くよ",
    armed: { ice: "光る場所を|タップして、|氷を置こう", glove: "光る壁をタップ！ |2マス|動かせるよ" },
    done: { wall: "壁をずらした！ つぎは滑ろう", glove: "2マス動いた！ つぎは滑ろう", ice: "氷を置いた！ つぎは滑ろう", warp: "ワープした！ つぎは滑ろう" },
    used: "その道具は、|もう使ったよ",
    onlyOne: "滑る前に|できるのは、|1つだけ。|つぎは滑ろう",
    noIce: "いまは、|氷を置ける|場所がないよ",
    noGlove: "いまは、|2マス動かせる|壁がないよ",
    noWarp: "ポータルの上で|止まると、|ワープできるよ",
    portalFull: "向こうの|ポータルが、|ふさがっているよ",
    trap: "そこで止まると、|動けなく|なっちゃうよ",
    pass: "通りすぎちゃう！ 星の上で|止まれるように|しよう",
    /** all: how many there were at first. Nothing was close where none has been taken. */
    spent: (stars, all) => `${stars < all ? `おしい！ 星が|あと${stars}つ。` : "星の上で|止まってみよう！"}|「もどす」で|やりなおせるよ`,
    /** The last stage's own words call the fifty a chapter, which nobody else does. */
    lastFocus: "三つの道具を|ぜんぶ使って、|星を|取りきろう！",
    placeAt: (row, column) => `上から${row}、左から${column}に氷を置く`,
    warpTo: "もう一つのポータルへワープする",
    told: { wall: "壁をずらした。", glove: "壁を2マス動かした。", ice: "氷を置いた。", warp: "ワープした。" },
    /** Everybody who has slid: {name, dir, star, gate}; you have no name, and the gate has opened (true), closed (false) or done nothing. */
    slid: (moves, left) => `${moves.map(({ name, dir, star, gate }) =>
      `${name ? `${name}が` : ""}${SIDES[dir]}へ滑った。${star ? "星を取った！" : ""}${gate === null ? "" : gate ? "門がひらいた。" : "門がしまった。"}`).join("")}あと${left}手。`,

    /** The hints before the answer. They say what is so, and never what to do. */
    clue: {
      /** name: whose star it is, if not yours; left: how many there are still. */
      star: (name, dir, left) => `${left > 1 ? "先に、|この星！ |" : "この星は、|"}${name ? `${name}が|` : ""}${SIDES[(dir + 2) % 4]}から|滑ると、|取れるよ`,
      use: {
        first: {
          none: "この手は、|何も|動かさずに|滑ろう",
          wall: "使うのは、|この壁！ |どこへ|ずらす？",
          glove: "使うのは、|グローブ！ |どこへ|動かす？",
          ice: "使うのは、|氷！ |どこへ|置く？",
          warp: "使うのは、|ワープ！ |そのあとは、|どっち？",
        },
        /** Something has been moved already. Whether it was right is not said. */
        again: {
          none: "この手では、|何も|動かさないよ",
          wall: "この手で|使うのは、|この壁だよ",
          glove: "この手で|使うのは、|グローブ|だよ",
          ice: "この手で|使うのは、|氷だよ",
          warp: "この手で|使うのは、|ワープだよ",
        },
      },
      avoid: (dir) => `${SIDES[dir]}へ滑ると、|もう|解けなく|なるよ`,
      lost: "この形からは、|もう|解けないよ",
      closed: (left) => `あと${left}手、|ためして|みよう！ |解けなければ、|答えの1手が|ひらくよ`,
      /** After the last slide, and then where it can be seen. */
      opened: "答えの1手が、|ひらいたよ！ |「もどす」で|やりなおそう",
      ready: "ここからなら、|ヒントで|答えの1手が|見られるよ",
    },
    solvable: "ここからなら、|解けるよ！",

    /** The hand on the rink, for the answer and where something is new. */
    show: {
      wall: "この壁を|ずらそう",
      glove: "この壁を、|グローブで|動かそう",
      there: "印のほうへ|ずらそう",
      far: "手ぶくろの|印のほうへ！",
      ice: "ここに|氷を置こう",
      warp: "もう一つの|ポータルへ|ワープしよう",
      slide: "こっちへ滑ろう",
      star: "滑って|星を取ろう！",
      push: "コーラを|押そう！",
      back: (n) => `この形からは、|もう解けないよ。|あと${n}回もどそう`,
      restart: "この形からは、|もう解けないよ。|「最初から」で|やり直そう",
    },
    /** The hand on the rink where something is new. */
    first: {
      1: { star: "光る星を|タップ！ |星の上まで|滑るよ" },
      2: {
        wall: "滑る前に、|壁を1つ|ずらせるよ。|光る壁をタップ！",
        there: "矢印のほうへ、|1マス|ずらそう",
        slide: "壁では、|手はへらないよ。|滑ると|1手へる",
      },
      10: { ice: "光る場所を|タップして、|氷を置こう", star: "氷に当たって、|星の上で|止まれる！" },
      20: { glove: "光る壁をタップ！", far: "手ぶくろの|印をタップ！ |2マス動くよ", star: "壁に当たって、|星の上で|止まれる！" },
      30: { slide: "まず、|ポータルの上で|止まろう", warp: "もう一つの|ポータルを|タップ！", star: "星へ滑ろう！" },
    },
    meet: {
      title: "新しい道具！",
      ice: ["氷", "光る場所に置くと、|壁のかわりに|なるよ。"],
      glove: ["グローブ", "壁を、|いちどに|2マス|動かせるよ。"],
      warp: ["ワープ", "ポータルの上で|止まると、|もう一つの|ポータルへ|飛べるよ。"],
      close: "つかってみる",
    },

    menu: { list: "ステージ一覧", house: "家へもどる" },
    list: {
      title: "ステージ一覧",
      count: (n, all) => `${n}／${all}`,
      play: (n, done) => `ステージ${n}${done ? "（クリアずみ）" : ""}`,
      locked: (n) => `ステージ${n}（まだひらいていない）`,
      beyond: "つづきの冒険へ",
    },
    clear: {
      title: "クリア！",
      star: "星を1つ|手に入れた！",
      had: "この星は、|もう持っているよ",
      last: (all) => `全${all}ステージ|クリア！`,
      /** What the house can do now, or after n more: see able(). */
      ready: (what) => `${what}よ！`,
      until: (n, what) => `${n > 1 ? `あと${n}ステージで、` : "つぎを|クリアすると、"}|${what}よ`,
      /** For somebody who plays an old stage once more: the next one there is not the one that counts. */
      at: (n, what) => `ステージ${n}を|クリアすると、|${what}よ`,
      room: (area) => `${placeFor(area)}が|ひらいた！`,
      roomUntil: (n, area) => `${n > 1 ? `あと${n}ステージで、` : "つぎを|クリアすると、"}|${placeFor(area)}が|ひらくよ`,
      see: "見にいく",
      repair: "家を直す",
      next: "つぎのステージへ",
      again: "もう1回",
      house: "家を見る",
      end: "家へかえる",
    },
  },

  /** Friends on the ice: your rivals, once they have lost to you. */
  friends: {
    title: "なかま",
    choose: "だれと滑る？",
    names: { all: "みんな" },
    /** Whom you slide with, and what you do together. */
    with: (name) => `${name}と`,
    withAll: "みんなで",
    sets: {
      orange: "いっしょに|滑ろう", blue: "反対まわり", purple: "まねっこ", black: "ドーンと|いこう", all: "庭の門を|あけよう",
    },
    /** What they say when they come, and once the photo of you both is finished. */
    hello: {
      orange: "ねえ、|こんどは|いっしょに|滑ろうよ！",
      blue: "反対まわりなら、|まけないよ！",
      purple: "きみの滑り、|おぼえちゃった。",
      black: "ふん……|ぶつかって|こい。",
      all: "ぜんいん|そろったね！",
    },
    thanks: {
      orange: "また、|いっしょに|滑ろうね！",
      blue: "反対でも、|気持ちは|いっしょだね！",
      purple: "つぎは、|きみが|まねしてね。",
      black: "……|わるくない|写真だ。",
      all: "みんな、|ずっと|なかまだよ！",
    },
    said: (words) => `「${words}」`,
    /** Who, and what else is on the rink, in one sentence each. */
    rules: {
      orange: "オレンジは、|きみと同じ向きに|滑るよ",
      blue: "ソーダは、|反対の向きに|滑るよ",
      purple: "グレープは、|きみの1つ前の向きに|滑るよ",
      black: "コーラは、|ぶつかると|滑っていくよ",
      gate: "だれかが|スイッチに止まると、|門がひらくよ",
    },
    star: (name) => `この星は、|${name}だけが|取れるよ`,
    together: (n) => `${n}つ|同時！`,
    all: "いままでの|動きを、|ぜんぶ使うよ",

    stage: (who, n) => `${who} ${n}面`,
    pieces: (n, all) => `割れた氷 ${n}／${all}`,
    play: (n) => `${n}面へ`,
    piece: (n, done) => `${n}面${done ? "（クリアずみ）" : ""}`,
    frozen: (n) => `${n}面（まだひらいていない）`,
    order: "1面から|じゅんばんに|割っていこう",
    how: "1面ごとに、|写真の氷が|1枚割れるよ",
    /** A photo without any ice left on it. */
    whole: "写真が|できた！",
    every: "ぜんぶの|写真が|そろった！",
    again: "もう1回|遊ぶ",
    look: "写真を|見る",
    /** What the pieces of a photo are for, once it is finished. */
    pick: "もう1回|遊ぶ面を|えらんでね",
    further: (name) => `${name}と|滑る`,
    /** Beside a finished photo: how it goes on. whom: 「ソーダと」, 「みんなで」. */
    slideNext: (whom) => `こんどは、|${whom}|滑ろう！`,
    seekNext: (name) => `こんどは、|${name}を|さがそう！`,
    photos: (n, all) => `できた写真 ${n}／${all}`,
    photo: (name) => `${name}と|撮った写真`,
    photoOfAll: "みんなで|撮った写真",

    /** Somebody who is not there yet, and how that changes. */
    unknown: "まだ|来ていないよ",
    comes: (name, place) => `対戦で|${name}に勝つか、|${place}を|直すと、|なかまになるよ`,
    places: { orange: "家の外", blue: "リビング", purple: "キッチン", black: "寝室" },
    allCome: (n) => `4人そろうと、|みんなで|滑れるよ。|いまは${n}人`,
    match: "対戦する",
    house: "家を直す",
    seek: (name) => `${name}を|さがす`,

    joined: (name) => `${name}が、|なかまになった！`,
    joinedAll: "4人そろったから、|みんなでも|滑れるよ！",
    go: "いっしょに|滑る",

    clear: {
      next: "つぎの面へ",
      left: (n) => `写真まで、|あと${n}枚`,
      back: "なかまの|画面へ",
    },
    /** On the title. */
    news: (n, all) => `写真 ${n}／${all}`,
    came: (name) => `${name}が|来たよ！`,
  },

  /** The way home on skates, and the road without end. */
  run: {
    title: "かえりみち",
    lead: "すべって|家に|帰ろう！",
    begin: "はじめる",
    /** One of the three, with what has been brought home from it. */
    road: (n, has, all) => `${n}本目の道、おみやげ ${has}／${all}`,
    far: "どこまでも",
    farNews: (metres, level) => (metres ? `${metres}m・レベル${level}` : "どこまで すべれるかな？"),
    keys: ["当たるまで、すべりつづける", "とびこえる"],
    star: "星",
    metres: "m",
    /** On the way. */
    until: "あと",
    untilGift: "おみやげまで",
    gift: "おみやげ",
    lives: (n) => `ライフ ${n}`,
    lost: (n) => `−${n}`,
    row: (n) => `${n}こ |れんぞく！`,
    enough: (n) => (n === 1 ? "おみやげに |とどいた！" : `おみやげ |${n}つ！`),
    lastLife: "ライフ |あと1つ！",
    flag: (left) => `あと${left}m`,
    record: "新記録！",
    beyond: (n) => `+${n}m`,
    cup: (name, n) => `${name}まで|あと${n}m`,
    faster: "はやくなるよ！",
    nearFlag: "あと少しで |旗だ！",
    /** Through a gate, into the next hour. */
    hours: { dawn: "朝日だ！", day: "いい天気！", dusk: "夕やけだ！", moon: "お月さまだ！", night: "オーロラだ！" },
    /** What happens when enough stars are gathered there. */
    rush: "ズラッシュ！",
    fill: "星を |ためよう！",
    dare: "ぜんぶ |こわせるよ！",
    oncemore: "星を ためると |また できるよ！",
    came: (names) => `${names.join("と |")}が |来た！`,
    smashed: (n) => `${n}こ |こわした！`,
    lesson: { left: "左へスワイプ", right: "右へスワイプ", up: "上へスワイプ", over: "上へスワイプで、とびこえる" },
    byKey: { left: "← キー", right: "→ キー", up: "↑ キーで、とびこえる", over: "↑ キーで、とびこえる" },
    /** At home. */
    home: "ただいま！",
    of: (all) => `／${all}`,
    unwrapped: "おみやげを もらった！",
    thanks: "やった！",
    not: (name) => `${name}（まだ）`,
    all: "ぜんぶ|取れた！",
    best: (n) => `いちばんは|${n}こ`,
    missing: (n, name, near) => `${near ? "おしい！ " : ""}あと${n}こで|${name}`,
    next: "つぎの道",
    again: "もう一度",
    /** The end of the road without end. */
    over: "ここまで！",
    first: "ここに|旗を立てたよ",
    farther: (n) => `いままでより|${n}m|遠い！`,
    same: "旗と|おなじところ！",
    short: (n, near) => `${near ? "おしい！ " : ""}旗まで|あと${n}m`,
    got: "とった星",
    level: (n) => `レベル${n}`,
    levelUp: (n) => `レベル${n}に|なった！`,
    left: (n) => `つぎの|レベルまで|あと${n}こ`,
    top: "いちばん上の|レベルだよ！",
    gain: (n, what) => `レベル${n}で|${what}`,
    /** What the next level brings to 「ズラッシュ！」, and what a new one has brought. */
    soon: {
      longer: "「ズラッシュ！」|+1秒", draws: "星を|すいよせる", friend: "なかまが来る",
      longest: "「ズラッシュ！」|+1秒", friends: "なかまが|2人来る", first: "はじめから|「ズラッシュ！」",
    },
    now: {
      longer: "「ズラッシュ！」が|長くなった！", draws: "まわりの|星を|すいよせるよ！", friend: "なかまが|いっしょに|滑るよ！",
      longest: "「ズラッシュ！」が|もっと|長くなった！", friends: "なかまが|2人|来るよ！", first: "はじめから|「ズラッシュ！」だ！",
    },
    invite: "対戦で|勝つと|なかまが|来るよ",
    back: "はじめの画面へ",
  },

  /** Triken's room, with everything that has been won. */
  room: {
    title: "トリケンのへや",
    back: "もどる",
    put: "へやに|かざる",
    see: "トロフィーへ",
    count: (n, all) => `${n}／${all}`,
    counted: (n, all) => `あつめたもの ${n}／${all}`,
    whole: "思い出が|ぜんぶ|そろった！",
    turn: { 0: "だんろの かべへ", 1: "写真と トロフィーの かべへ" },
    /** The boxes with what can be put up. */
    road: (n) => `${n}本目`,
    photos: "写真",
    empty: "あいている",
    not: "まだ",
    out: "かざってある",
    place: (place, what) => `${place}：${what}`,
    nothingYet: { 0: "道を|すべって、|もらってこよう", 1: "なかまと|撮った写真を、|ここに|かざれるよ" },
    choose: "かざる ものを|えらんでね",
    touch: { 0: "さわると、|うごかせるよ", 1: "さわると、|大きく|見えるよ" },
    where: (name) => `${name}を|どこに|かざる？`,
    move: (name) => `${name}を|うごかす？`,
    carry: (name) => `${name}を|だんろの|へやに|はこぶ？`,
    away: (name) => `${name}は、|だんろの|かべに|あるよ`,
    wrong: "ここには|おけないよ",
    clear: "しまう",
    bring: "はこぶ",
    fetch: "もどす",
    takeDown: "はずす",
    close: "とじる",
    /** What is missing, how it is won, and where. */
    giftFor: (road, stars) => `${road}本目の道で|ほし${stars}こ`,
    photoWith: (name) => `${name}の|8面を|ぜんぶ|クリア`,
    go: { run: "すべる", rivals: "対戦する", friends: "なかまへ", house: "家へ" },
    /** Beside a trophy, on the edge of its shelf. */
    label: { far: (metres) => `${metres}m`, rivals: "全員に勝つ", friends: "写真5枚", house: "家の完成" },
    how: {
      far: (metres, now) => `「どこまでも」で|${metres}m|（いま ${now}m）`,
      rivals: (all, now) => `ライバル${all}人に|勝つ|（いま ${now}人）`,
      friends: (all, now) => `なかまの写真を|${all}枚|（いま ${now}枚）`,
      house: (now, all) => `家を|完成させる|（直した所 ${now}／${all}）`,
    },
    done: {
      far: (metres) => `${metres}m まで すべった！`,
      rivals: "ライバル 全員に 勝った！",
      friends: "写真が 5枚 そろった！",
      house: "家が 完成した！",
    },
  },

  /** Between two screens. */
  waiting: {
    sign: "読み込み中",
    broken: "読み込みが|できませんでした。|通信を|確かめてね。",
    retry: "もう1回ためす",
  },

  house: {
    names: { exterior: "家の外", entry: "玄関", living: "リビング", kitchen: "キッチン", bedroom: "寝室", garden: "庭" },
    rooms: "部屋をえらぶ",
    lockedRoom: "いまの場所を|ぜんぶ直すと、|つぎの部屋が|ひらくよ",
    purse: (n) => `使える星 ${n}こ`,
    hello: "この家、|いっしょに|直してくれる？",
    helloHow: "ステージを|クリアすると、|星が1つもらえるよ。",
    next: "つぎは、ここ",
    opened: (name) => (name === "庭" ? "庭に|出られるよ！" : `${name}が|ひらいた！`),
    /** What one sees there at first. */
    arrived: {
      living: "床が|ぼろぼろだね。|みんなで|くつろげる|部屋にしよう！",
      kitchen: "古い|台所だね。|おいしい|ごはんを|作れるように|しよう！",
      bedroom: "さむそうな|寝室だね。|ぐっすり|眠れる|部屋にしよう！",
      garden: "雪で|うまっているね。|みんなで|遊べる|庭にしよう！",
    },
    hidden: (area) => `つぎの|${area === "garden" ? "場所" : "部屋"}を|見つけよう`,
    hiddenUntil: (n, area) => `ステージ${n}を|クリアすると、|${placeFor(area)}が|ひらくよ`,
    until: (n) => `ステージ${n}を|クリアすると、|直せるよ`,
    ready: "星が集まった！ さあ、|直そう",
    need: (have, all) => `集めた星 ${have}／${all}`,
    count: (n, all) => `${all}か所のうち|${n}か所|直した`,
    play: (n) => `ステージ ${n} へ`,
    repair: "直す",
    list: "ステージ一覧",
    redo: "もようがえ",
    compare: "前とくらべる",
    choose: "すきな形を|えらんでね",
    design: (name, material) => `${name}（${material}）`,
    cancel: "やめる",
    build: "これで直す",
    keep: "これにする",
    rub: "こすって、|直そう！",
    rubHow: "こすった所から、|新しくなるよ。",
    rubbed: "直した分",
    auto: "おまかせ",
    building: "トントン、|直しているよ…",
    built: "できた！",
    builtNext: (label) => `すてきになったね。|つぎは、|${thingIn(label)}だよ`,
    builtWhole: (name) => `これで、|${name}は|ぜんぶ直ったね！`,
    look: "家を見る",
    touch: { lamp: "灯り", fire: "だんろ", stove: "コンロ" },
    roomBuilt: (name) => `${name}が|完成！`,
    /** What a room is good for from now on. That the house is finished is only said on the next screen. */
    finish: {
      living: "みんなで|くつろげるよ！ |お話するのが|楽しみだね。",
      bedroom: "やさしい|灯りで、|ぐっすり|眠れるね。",
      garden: "きれいな|庭で、|みんなと|遊べるね！",
    },
    before: "まえ",
    after: "いま",
    slide: "絵を|なぞると、|前と見くらべられるよ",
    slider: "前と今の境目",
    onward: "つぎへ",
    road: "すべって帰る",
    /** Beside a new friend: what goes on otherwise. */
    goOn: "家づくりを|つづける",
    redoHow: "変えたい所を|えらんでね。|星は|いらないよ",
    redoAt: (what) => `${what}の、もようを変える`,
    redoEnd: "おわる",
    all: "家が、|ぜんぶ直ったよ！",
    allMore: "すきな形に、|何度でも|変えられるよ。",
    unreadable: "前の記録を|読めなかったので、|最初から|始めるね。",
    finale: {
      title: "トリケンの家、完成！",
      lead: "50のステージと|15か所の修理を、|ぜんぶ|やりとげたよ！",
      thanks: "あそんでくれて、|ありがとう！",
      look: "家をながめる",
      see: "完成した|家を見る",
    },
  },

  result: {
    win: "勝ち！",
    lose: "負け…",
    pairWin: (name) => `${name}の勝ち！`,
    draw: "引き分け",
    crystal: (n, all) => `雪の結晶をゲット！ ${n}／${all}`,
    arrived: (name) => `新しいライバル、|${name}が登場！`,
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
    whole: "雪の結晶が|ぜんぶ|そろった！",
    lead: "4人のライバル、ぜんいんに勝ったよ。",
    leadWhole: "3つの氷原で、|みんなに|勝ったね！",
    more: (left) => `雪の結晶は、あと${left}こ。|のこりの氷原にも|いってみよう！`,
    thanks: "あそんでくれて、ありがとう！",
    close: "タイトルへ",
    rivals: "ライバルへ",
  },

  menu: {
    title: "ひとやすみ",
    resume: "つづける",
    restart: "最初からやりなおす",
    howto: "あそびかた",
    quit: "やめてタイトルへ",
    kept: "この対戦は、|あとで|続きから遊べます。",
  },

  replace: {
    title: "つづきから遊ぶ？",
    cpu: (name) => `${name}との対戦が、|途中です。`,
    pair: "ふたりの対戦が、|途中です。",
    lost: "新しく始めると、|そのつづきは|消えます。",
    resume: "つづきから",
    start: "新しく始める",
  },

  howto: {
    title: "あそびかた",
    rules: {
      house: [
        "決まった手数で、|星をぜんぶ|取るとクリア。",
        "滑ると、|壁やはしに|当たるまで|止まらない。",
        "星の上で|止まると取れる。|通りすぎると|取れない。",
        "滑る前に、|壁を1つだけ、|1マスずらせる。",
        "クリアして|もらった星で、|家を直そう。",
      ],
      match: [
        "先に|星を3つ|取ったら勝ち。",
        "滑ると、|壁・相手・|はしに|当たるまで|止まらない。",
        "星の上で|止まると取れる。|通りすぎると|取れない。",
        "滑る前に、|壁を1つだけ、|1マスずらせる。",
      ],
      friends: [
        "決まった手数で、|みんなの星を|ぜんぶ|取るとクリア。",
        "きみが滑ると、|なかまも滑る。|動きは、|足もとの印で|分かる。",
        "色のついた星は、|その色の|なかまだけが|取れる。",
        "丸い印を|押したままだと、|だれが|どこで止まるか、|先に見える。",
        "だれかが|スイッチに|止まると、|門がひらく。",
      ],
      road: [
        "左右に|すべると、|壁か|道のはしまで|止まらない。",
        "低い柵や|雪玉は、|とびこえよう。",
        "星を集めて|家に着くと、|おみやげが|もらえる。",
        "ぶつかると、|星が|へるよ。",
        "「どこまでも」は|ライフが2つ。|星をためると、|じゃまなものを|こわせるよ！",
      ],
    },
    touch: "止まる場所を|タップすると滑る。|盤をスワイプしても|滑れる。|壁は、|指でずらせる。",
    keys: "止まる場所を|クリックすると滑る。|矢印キーでも滑れる。|壁は、|ドラッグでもずらせる。|Zキーで|1手もどす。",
    /** On the way home it is played otherwise. */
    road: {
      touch: "左・右・上へ|スワイプ。|画面の|どこでもいいよ。",
      keys: "← → キーで|左右に|すべる。|↑ キーで|とびこえる。",
    },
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
    eraseAsk: "家とステージ、|なかまの写真、|勝った記録と|雪の結晶、|おみやげと|トロフィーが、|ぜんぶ消えます。|本当に消しますか？",
    eraseYes: "消す",
    eraseNo: "やめる",
    close: "とじる",
  },
});
