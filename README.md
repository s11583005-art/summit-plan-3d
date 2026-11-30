# 登頂計畫 3D（Summit Plan）— B 組

遊戲上線網址：https://mon34bdeng-ding-ji-hua.onrender.com

Flask 掌管規則／隨機／回合／勝負；Three.js 負責 3D 場景、棋偶、骰子、鏡頭與事件演出。

## 資料夾
```
3d-web/
├─ app.py                 Flask 入口與 JSON API
├─ summit/rules.py        規則核心（由「第B組-第二週.py」抽出的狀態機）
├─ static/
│  ├─ index.html, style.css
│  └─ js/ api.js  scene.js(場景與模型)  anim.js(動畫與鏡頭)  hud.js  main.js
├─ tests/ test_rules.py  simulate.py
├─ source/                來源附件（PDF 報告、第二週程式）原樣保留
├─ requirements.txt, run.bat, README.md
```

## Windows 啟動
```
cd 3d-web
py -3 -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python app.py
```
然後用 Chrome 開 http://127.0.0.1:5000（或直接雙擊 `run.bat`）。
需要連網一次載入 Three.js（jsDelivr，three@0.160.0）；離線使用請把 `three.module.js` 放到 static/ 並改 index.html 的 importmap。

## 操作
輸入人數與名稱 → 開始。每一步只有一個合法動作：按「擲骰」（按鈕上 Enter／空白鍵）。
工具列：全景／俯視、自動運鏡、跳過動畫、低效能模式。右側顯示玩家位置、當前階段、結果與規則。

## API
`GET /api/config`｜`POST /api/new {names}`｜`GET /api/state?game_id=`｜`POST /api/action {game_id, version, actor, type:"roll", action_id}`｜`POST /api/restart {game_id}`
動作會檢查階段、行動者、`version`（過時→409）與 `action_id`（重送→409）；拒絕時回傳權威狀態讓前端還原。
測試模式 `set SUMMIT_TEST=1` 才接受 `dice`（骰序）與 `seed`，正式遊玩不開放。

## 規則核對（報告 PDF vs 程式）
| 項目 | 報告（頁） | 程式 | 採用 |
|---|---|---|---|
| 人數 | 2～4 人（p.3） | 2～4 | 同 |
| 順序 | 擲骰比大小、最大者先、順時針（p.3） | 2 顆骰相加；平手只讓同分者重骰 | 程式 |
| 前進 | 擲骰點數（p.4）；道具為「兩個骰子」（p.3） | 2 顆骰相加 | 程式（雙骰相加） |
| 藤蔓 | 停在藤蔓旁可攀上（p.4） | 7→32、18→50、47→56、65→88，連鎖檢查 | 程式（數字報告未載） |
| 落石 | 停一回合（p.4） | 15,30,45,75,90；下回合略過 | 程式 |
| 動物 | 退回最近補給站（p.4） | 退回「後方」最近補給站，無則第 1 格；38,52,69,85 | 程式（「最近」取後方） |
| 補給站 | 多骰一顆骰繼續向前（p.5） | 20,40,60,80；**單回合最多 2 次** | 程式（2 次上限報告未載） |
| 終點 | 剛好抵達，超出往後退（p.5） | 100；超出步數折返，折返後仍檢查特殊格 | 程式 |
| 回合上限 | 報告無 | 50 回合，位置最高者勝，同格取登錄順序在前 | 程式（待組員確認） |

待組員確認（尚未改動正式玩法）：① 補給站 2 次上限與 50 回合上限是否保留；② 動物「最近補給站」是否可能指前方；③ 同格平手判定；④ 3D 棋盤以 10×10 蛇形排列呈現，與實體地圖列寬（例如第一列 1～20）不同，僅為呈現，不影響規則。
重名玩家會自動加數字尾碼（原程式以名稱當 key）。

## 測試
```
python -m unittest tests.test_rules -v   # 12 項規則／API 測試
python tests/simulate.py                 # 600 局隨機整局模擬
```
