// 通信設定（Metered の TURN サーバー）。ここに書いた値は公開ページから誰でも読めます。
// 画面に設定の入口はない（ここに埋め込んだ値をそのまま使う）。
// どちらか一方を設定。両方空なら STUN のみ（同じネットワーク内などではつながります）。
window.RYU_CONFIG = {
  // A) アプリ名＋APIキー（REST で一時的な資格情報を取得）
  meteredApp: '',   // 例: 'myapp'  → https://myapp.metered.live
  meteredKey: '',   // TURN Credential の API キー
  // B) Metered ダッシュボードの固定資格情報（Username / Credential。global.relay.metered.ca を使う）
  turnUser: '017fad6373d0b909f48f8887',
  turnPass: 'yDfzyuBbE9ly2ohI',
};
