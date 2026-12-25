# 棋ノ庭｜AI将棋

**[ブラウザで対局する](https://inata169.github.io/AI-Shougi/)**

スマートフォンやパソコンで遊べる一人用の将棋ゲームです。インストールやログインは不要です。AI はブラウザ内で動き、対局中の指し手をサーバーに送信しません。

## 遊び方

1. あなたが先手です。自分の駒を押し、緑の印が付いた移動先を選びます。最初は「７七」の歩を「７六」へ動かしてみましょう。
2. AI が指したら次の手を選びます。取った駒は「持ち駒」から選んで盤に打てます。成りを選べるときは確認画面が出ます。
3. 「対局設定」で初級・中級・上級を切り替えられます。次の AI の手から反映されます。

| 操作・表示 | 内容 |
| --- | --- |
| ヒント | おすすめの駒と移動先を表示 |
| 待った | 自分の直前の手と AI の応手を取り消す |
| 局面評価 | 歩を100点として、正なら先手寄り、負なら後手寄り。勝率ではありません |
| 棋譜・形勢グラフ | 手を選ぶと、その時点の盤面、持ち駒、評価値を表示。「対局に戻る」で最新局面に復帰 |
| 対局設定 | 駒音、移動先の印、直前の手の強調を切り替え。設定はブラウザに保存 |
| 棋譜を保存 | USI の `position startpos moves ...` 形式でテキストを保存 |

棋譜の右上にあるダウンロードボタンで保存できます。再読み込みで対局はリセットされます。残したい棋譜は先に保存してください。

## AI の仕組み

序盤は [定跡集](book.json) を参照し、定跡を外れると反復深化とアルファベータ探索で手を選びます。駒の価値、前進度、玉の周囲の金銀を評価します。強さによって探索の深さと時間の上限が変わります。端末の性能によって読みの深さは変動します。

Web 版は [tsshogi](https://www.npmjs.com/package/tsshogi)（[MIT ライセンス](docs/tsshogi-LICENSE.txt)）で合法手を判定し、Web Worker で探索します。入玉宣言の条件を満たすと自動的に勝ちと判定します。

駒とロゴには [Yuji Syuku](https://github.com/Kinutafontfactory/Yuji) の一部の文字を収録しています（[SIL Open Font License 1.1](docs/assets/Yuji-OFL.txt)）。

## ローカルで起動

ビルド済みの Web 版は次のコマンドで動きます。

```sh
git clone https://github.com/inata169/AI-Shougi.git
cd AI-Shougi
python -m http.server 3000 --bind 127.0.0.1 --directory docs
```

[ローカル対局画面](http://127.0.0.1:3000/) を開きます。Web Worker を使うため HTML の直接起動は避けてください。

### 開発と公開

画面は `docs/index.html`、`docs/style.css`、`docs/game.js` にあります。AI の `worker.js` または `book.json` を変更した場合は Node.js と npm で再ビルドします。

```sh
npm ci
npm run build
```

生成した `docs/worker.js` もコミットしてください。GitHub Pages の公開元は `main` ブランチの `/docs` です。

## Python 版 USI エンジン

外部の将棋 GUI から利用するための独立したエンジンです。Web 版の起動には不要です。ルール判定には cshogi を使い、Web 版とは探索結果が異なる場合があります。

```sh
python -m pip install -r requirements.txt
python engine.py
```

起動後に以下を標準入力に送ると、初期化応答と AI の指し手を確認できます。

```text
usi
isready
position startpos moves 7g7f
go byoyomi 1000
```

終了は `quit` です。基本対局用で、ponder、無制限解析、go mate は未対応です。
