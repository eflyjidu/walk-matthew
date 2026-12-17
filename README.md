# 與主同行・馬太福音

跟著馬太福音的故事一關一關讀、一關一關答的小遊戲（靜態網頁，之後加上 PWA 離線）。目前為**試玩開發中（第 2～5 期：七階段、自由行、錯題本、水彩紙本畫面與插圖、獎勵與收藏、帶領者模式）**，尚未部署。

## 資料夾
- `src/ChiUn.json`：和合本原文檔（scrollmapper/bible_databases 59b18c5；git blob `42614e21b17ab66eddfafc229ec3eb93751cf05d`）
- `content/`：編者撰寫的內容——`stages.json`、`passages.json`、`stories/s1～s7.json`（故事表）、`items/pSS-NN.json`（108 關、1,253 題）。**只含編者文字與出處指標，不含經文**
- `tools/checks.py`：核對規則（每種題型一個檢查函式）
- `tools/build_data.py`：content ＋ 原文檔 → `web/data/`（依指標取出經文並逐題核對，任何錯誤即中止；`--maxims` 列出各關金句）
- `tools/print_verses.py`：印出各關出題範圍經文、分句編號（挑金句指標用）；`tools/maxim_review.py`：產生金句審閱表
- `content/reviews/`：金句兩輪獨立 AI 審核的指令與結果
- `tools/legacy/`：第 6、7 階段的起草程式（產生 content/items）與舊工具
- `web/`：網站（`index.html`、`css/`、`js/`，每種題型一個模組在 `js/types/`；獎勵與收藏在 `js/rewards.js`）
- `tests/`：`t_data.py`（資料、D-002 經文檢查）、`t_play.py`（Playwright 畫面測試）

## 建置與測試
```
python3 -I tools/build_data.py
python3 -I tests/t_data.py
python3 -I tests/t_play.py
```

## 經文規則
經文一律由程式從原文檔取出；網頁程式碼不得含經文（`tests/t_data.py` 自動檢查）。

## 授權
完整授權說明將在上線前加入 LICENSE（程式 MIT；經文和合本為公版；題目與說明另述）。
