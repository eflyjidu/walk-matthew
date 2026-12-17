// 網站設定與匿名使用統計（共用/上線管理規範 v1.1 第 6 節；D-064：GoatCounter 站 eflyjidu、事件前綴 wm/）
// 只在正式網址載入統計（本機測試、claude.ai 試玩頁不送出）；被擋或離線時不影響遊戲。不記個人身分、分數或作答內容。
export const HOST = "eflyjidu.github.io";
export const GC_SITE = "eflyjidu";
export const REPO_URL = "https://github.com/eflyjidu/walk-matthew";
export const FEEDBACK_URL = "https://forms.gle/NesYj6vYnE2Z9bFW9";   // 意見回饋表單（forms.gle 連結；空白時關於頁顯示「準備中」，不可部署）
const STATS_ON = location.hostname === HOST;
export function track(name) {
  try { if (STATS_ON && window.goatcounter && goatcounter.count) goatcounter.count({ path: "wm/" + name, title: name, event: true }); } catch (e) { /* 略過 */ }
}
if (STATS_ON) {
  try {
    const s = document.createElement("script"); s.async = true; s.src = "https://gc.zgo.at/count.js";
    s.dataset.goatcounter = `https://${GC_SITE}.goatcounter.com/count`; document.head.appendChild(s);
  } catch (e) { /* 略過 */ }
}
