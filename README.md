# 竜窟のぬすっと

友だちと 2〜4 人でオンライン対戦できる、デッキ構築ダンジョン探索ボードゲームです（CPU 対戦もできます）。
竜が眠る洞窟に忍びこみ、物音を立てないように秘宝を盗んで地上へ戻ります。

- 遊ぶ: https://uruurus15.github.io/ryukutsu-nusutto/
- 通信: ブラウザどうしの P2P（WebRTC / PeerJS）。サーバー不要。部屋をつくって招待 URL を送るだけ。
- 絵: すべてローカルの画像生成（Qwen-Image）で作ったオリジナル。
- デッキ構築ダンジョン探索というジャンルに着想を得たオリジナル作品です。カード・地図・数値はすべて独自に設計しています。

## 遊び方

タイトルの「あそびかた」か [RULES.md](RULES.md) を見てください。

## 拡張パックの作り方

1. `src/packs/` に新しいファイルを作る（小さな見本: `src/packs/veteran.js`、地図つき: `src/packs/blade.js`）。
2. `src/packs/index.js` の `PACKS` に追加する。
3. ロビーの「拡張パック」に出てくるので、チェックして始める。

パックに書けるもの:

| キー | 内容 |
|---|---|
| `cards` | カード。山札に混ざる（`count` 枚）。`starter` / `reserve` 付きは山札に入らない |
| `maps` | 地図。ロビーで選べる。部屋（座標・秘宝・秘密・市場・水晶洞・深層）と通路（足・牙・錠・一方通行） |
| `rules` | 数値の上書き（体力、竜の怒り、脱出ボーナス、カウントダウンなど。基本は `src/packs/base.js`） |
| `reserve` / `market` / `secrets` / `starter` | 常設・市場・秘密トークン・初期デッキの差し替え |
| `removeCards` | 前のパックのカードを外す |

カードの効果は小さな DSL で書きます（`base.js` 冒頭の説明）。例:

```js
nanatsu: { name: '七つ道具', type: 'card', cost: 4, count: 2,
  play: [{ choose: [[{ sk: 2 }], [{ sw: 2 }], [{ bt: 1 }, { cl: -1 }]] }] },
```

### 使える効果の一覧

`play`（出したとき）・`reward`（怪物を倒した／仕掛けを使ったとき）・`arrive`（列に出たとき）・`acquire`（買った瞬間）に並べます。

| 書き方 | 内容 |
|---|---|
| `{ sk: n }` `{ sw: n }` `{ bt: n }` `{ gd: n }` | 技・剣・足・金貨を得る |
| `{ cl: n }` | 物音（マイナスで消す） |
| `{ allCl: n }` / `{ othersCl: n }` | 全員に／自分以外の全員に物音 |
| `{ draw: n }` `{ heal: n }` `{ dmg: n }` | 引く・回復・自分にダメージ |
| `{ rage: n }` | 竜の怒りを上げ下げ |
| `{ dragonAttack: 1 }` | その場で竜が襲ってくる |
| `{ dragonCubesBack: n }` | 引かれた竜の黒玉を袋に n 個戻す |
| `{ tele: 1 }` | 隣の部屋へ瞬間移動（選ぶ） |
| `{ takeAdjacentSecret: 1 }` | 隣の部屋の秘密を1つ取る（移動はしない。選ぶ） |
| `{ trash: 1 }` | 手札か捨て札から1枚除外してよい（選ぶ） |
| `{ trashCard: 'ID' }` | 場か捨て札にある指定カードを1枚除外（`trashBurgle: 1` は忍び足） |
| `{ discardDraw: n }` | 手札を1枚捨ててよい。捨てたら n 枚引く（選ぶ） |
| `{ replaceRow: 1 }` | 列の札を1枚入れ替えてよい。新しく出た札の竜の紋章・登場時効果は起きない（選ぶ） |
| `{ buyCard: { id, price, n } }` | 金貨 price を払って常設の札 id を n 枚取る（`buyTomes: [7, 2]` は黄金の聖典） |
| `{ ignoreCrystal: 1 }` | この手番、水晶洞で止まらない |
| `{ ignoreTunnelMonsters: 1 }` | この手番、通路の牙を無視 |
| `{ gemDiscount: n }` | この手番、宝石タグの札の費用 −n |
| `{ goldBonus: n }` | この手番、金貨を得るたびに +n |
| `{ skPerClank: n }` | この手番、自分が出した物音 n つにつき技 +1（後から出した物音も数える。`skPerClank2: 1` は n=2） |
| `{ choose: [[...], [...]] }` | どれか1つを選ぶ |
| `{ if: '条件', then: [...], else: [...] }` | 条件付き |

条件: `companion`（ほかの仲間が場に）・`gem`（ほかの宝石が場に）・`artifact`（秘宝を持つ）・`deep`（深層にいる）・`key`（合鍵）・`crown`（冠を持つ）・`escaped`（脱出済み）・`item:ID`（市場の品を持つ。例 `item:bag`）・`secret:ID`（秘密トークンを持つ。例 `secret:egg`）

カード自体に付ける項目:

| 項目 | 内容 |
|---|---|
| `deepOnly: true` | 深層にいるときだけ買える／戦える |
| `crystalOnly: true` | 水晶洞にいるときだけ買える／戦える |
| `danger: n` | 列にある間、竜の襲撃で引く玉が +n（画面上部に「危険+n」） |
| `vpRule` | 条件付き得点。下の3つの形 |

```js
vpRule: { per: 'gold', every: 5, vp: 1 }            // 金貨5枚につき1点（per: 'artifact' / 'secret' / 'card:ID' / 'tag:companion' も可）
vpRule: { if: 'crown', vp: 5 }                      // 条件を満たせば5点
vpRule: { set: ['egg', 'chalice'], need: 2, vp: 4 } // 挙げた秘密トークンのうち2種類持っていれば4点
```

新しい効果をすべて使った試験用のパックが `tests/testmech.js` にあります（ゲームのロビーには出ません）。

絵は `tools/gen_art.py` の `CARDS` に説明文を足して生成 → `tools/process_art.py` で `assets/img/c_<id>.webp` に変換します。

## 開発

```
node tests/test.js 60          # データ検査＋CPU自動対戦の不変条件（2〜4人）
node tests/test.js 60 4 veteran  # 拡張パック入り
node tests/mech.js             # 新しい効果の単体テスト
node tests/test.js 300 4 '' ryukutsu  # 標準地図で（既定はランダム地図。ランダム地図300個の検査も毎回走る）
node tests/test.js 200 4 testmech  # 新しい効果を全部入れた自動対戦
node tools/bump.mjs <版>       # 公開前に版を上げる（キャッシュ対策）
python -m http.server 8770     # ローカルで確認
```

ブラウザのコンソールで `__ryu.setAuto(true)` を実行すると、自分の席も CPU が操作します。
