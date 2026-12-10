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

1. `src/packs/` に新しいファイルを作る（見本: `src/packs/frost.js`）。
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

絵は `tools/gen_art.py` の `CARDS` に説明文を足して生成 → `tools/process_art.py` で `assets/img/c_<id>.webp` に変換します。

## 開発

```
node tests/test.js 60          # データ検査＋CPU自動対戦の不変条件（2〜4人）
node tests/test.js 60 4 frost  # 拡張パック入り
node tools/bump.mjs <版>       # 公開前に版を上げる（キャッシュ対策）
python -m http.server 8770     # ローカルで確認
```

ブラウザのコンソールで `__ryu.setAuto(true)` を実行すると、自分の席も CPU が操作します。
