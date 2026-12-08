// =====================================================================
//  忘年会クイズ 設定ファイル
//  firebase が null のままなら「デモモード」（同じPCのブラウザ内だけで動作）
//  本番はセットアップ手順書に従って Firebase の設定値を貼り付ける
// =====================================================================
window.QUIZ_CONFIG = {
  // 例:
  // firebase: {
  //   apiKey: "AIza....",
  //   authDomain: "xxxx.firebaseapp.com",
  //   databaseURL: "https://xxxx-default-rtdb.asia-southeast1.firebasedatabase.app",
  //   projectId: "xxxx",
  //   appId: "1:....:web:...."
  // },
  // 2026-12-08 設定（Firebase プロジェクト「3DQuize」）。null に戻すとデモモード
  firebase: {
    apiKey: "AIzaSyBiZXynveP3KZCt3bJb6DQemubpdSubYFo",
    authDomain: "dquize-b74d4.firebaseapp.com",
    databaseURL: "https://dquize-b74d4-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "dquize-b74d4",
    storageBucket: "dquize-b74d4.firebasestorage.app",
    messagingSenderId: "169397334665",
    appId: "1:169397334665:web:b9a0c502bff3c405c60c58"
  },

  // 参加者用ページの公開URL（GitHub Pages など）。末尾は index.html でもフォルダでも可
  // 空欄なら司会PCと同じサーバーの public/index.html を使う（デモ用）
  playerUrl: "https://hiroki0837-gif.github.io/3d-quiz/",   // GitHub Pages（リポジトリ hiroki0837-gif/3d-quiz）

  // 登録画面で選べる職種
  jobs: ["医師", "看護師", "看護助手", "薬剤師", "リハビリ", "クラーク・事務", "その他"]
};
