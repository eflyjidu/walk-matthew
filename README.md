# 與主同行・馬太福音

跟著馬太福音的故事一關一關讀、一關一關答的小遊戲（靜態網頁＋PWA，可安裝、可離線）。**已上線試玩**：https://eflyjidu.github.io/walk-matthew/（試玩期 noindex）

## 資料夾
- `src/ChiUn.json`：和合本原文檔（scrollmapper/bible_databases 59b18c5；git blob `42614e21b17ab66eddfafc229ec3eb93751cf05d`）
- `content/`：編者撰寫的內容——`stages.json`、`passages.json`、`stories/s1～s7.json`（故事表）、`items/pSS-NN.json`（108 關、1,253 題）。**只含編者文字與出處指標，不含經文**
- `tools/checks.py`：核對規則（每種題型一個檢查函式）
- `tools/build_data.py`：content ＋ 原文檔 → `web/data/`（依指標取出經文並逐題核對，任何錯誤即中止；`--maxims` 列出各關金句）
- `tools/print_verses.py`：印出各關出題範圍經文、分句編號（挑金句指標用）；`tools/maxim_review.py`：產生金句審閱表
- `content/reviews/`：金句兩輪獨立 AI 審核的指令與結果
- `tools/legacy/`：第 6、7 階段的起草程式（產生 content/items）與舊工具
- `web/`：網站（`index.html`、`css/`、`js/`，每種題型一個模組在 `js/types/`；獎勵與收藏在 `js/rewards.js`；網站設定與匿名統計在 `js/site.js`；離線與安裝在 `js/pwa.js`）
- `tools/make_ui.py`：手繪介面素材、首頁主視覺、證書底圖（ChatGPT 原檔，不進 repo）→ `web/img/ui/`（紙紋、星星、勾叉、編號圈／分隔線／花環 mask）
- `tools/build_web.py`：算網頁檔案雜湊，產生 `web/sw.js`（Service Worker；範本 `tools/sw.template.js`）與 `web/js/version.js`；`tools/make_icons.py`：App 圖示
- `tests/`：`t_data.py`（資料、D-002 經文檢查）、`t_site.py`（網站分開、統計設定、manifest、sw 是否最新）、`t_stats.py`（匿名統計與關於頁）、`t_offline.py`（離線、快取與存檔隔離）、`t_play.py`（Playwright 畫面測試）、`t_open.py`（開場）、`t_style.py`（全站格式一致：標題、按鈕、卡片、對比、溢出）

## 建置與測試
```
python3 -I tools/build_data.py
python3 -I tools/build_web.py
python3 -I tests/t_data.py
python3 -I tests/t_site.py      # 部署前加 --deploy
python3 -I tests/t_stats.py
python3 -I tests/t_offline.py
python3 -I tests/t_play.py
```

## 經文規則
經文一律由程式從原文檔取出；網頁程式碼不得含經文（`tests/t_data.py` 自動檢查）。

## 意見回饋與使用統計
- 意見回饋：關於頁連結 Google 表單 https://forms.gle/NesYj6vYnE2Z9bFW9（9 題皆選填、免登入）
- 使用統計：GoatCounter 匿名統計，只在正式網址載入；事件前綴 `wm/`（play、finish、reward 等），不記個人身分、分數或作答內容；進度與設定只存在玩家瀏覽器（`wm-` 開頭）

## 授權
詳見 [LICENSE](LICENSE)：程式碼 MIT；經文和合本（ChiUn）公版（Public Domain，scrollmapper/bible_databases 59b18c5，附其 MIT 聲明）；題目、說明與其他編者文字 CC BY 4.0；插圖（AI 示意圖）CC BY 4.0；字型 Noto Serif TC 為 SIL OFL 1.1（repo 不含字型檔）。
