// 共用畫面元件（D-084、D-085）：紙片卡（上緣手繪筆觸）、膠囊選項、花環徽章選階段、開始／返回同一列。本檔不含經文。
import { el } from "./types/_common.js";

/** 紙片卡：標題、說明、內容；color 是上緣筆觸的顏色 */
export function box(title, color, hint, ...kids) {
  return el("section", { class: "ldcard", style: `--cc:${color}` }, el("span", { class: "rule", "aria-hidden": "true" }),
    el("h2", {}, title), hint ? el("p", { class: "small" }, hint) : null, ...kids);
}

/** 一組膠囊選項（label 包 radio）。items = [[value, label], …]；onPick(value) */
export function pills(name, items, current, onPick, cls = "") {
  return el("div", { class: "pills " + cls, role: "radiogroup" }, ...items.map(([value, label]) => {
    const checked = String(current) === String(value);
    return el("label", { class: "pill" + (checked ? " on" : "") },
      el("input", { type: "radio", name, value, checked, on: { change: () => onPick(value) } }), label);
  }));
}

/** 花環徽章選階段 */
export function stagePicker(name, stages, current, onPick) {
  return el("div", { class: "ldstages", role: "radiogroup", "aria-label": "選擇階段" },
    ...stages.map(s => el("label", { class: "ldstage" + (s.n === current ? " on" : ""), style: `--mc:${s.color}` },
      el("input", { type: "radio", name, value: s.n, checked: s.n === current, on: { change: () => onPick(s.n) } }),
      el("span", { class: "wmedal got" }, el("img", { src: `img/thumb/${s.cover}.webp`, alt: "", loading: "lazy", decoding: "async" })),
      el("span", {}, s.name))));
}

/** 返回（小）＋開始（大）同一列 */
export function actionRow(back, primary) { return el("div", { class: "actrow" }, back, primary); }

/** 選關（D-087，取代下拉選單）：該階段各關排成格子，每格＝段落圖小圓＋手繪編號圈＋關名；選中的主色框 */
export function levelPicker(name, stage, current, onPick) {
  return el("div", { class: "lvpick", role: "radiogroup", "aria-label": "選擇關", style: `--mc:${stage.color}` },
    ...stage.levels.map(l => el("label", { class: "lvopt" + (l.id === current ? " on" : "") },
      el("input", { type: "radio", name, value: l.id, checked: l.id === current, on: { change: () => onPick(l.id) } }),
      el("img", { class: "dot sm", src: `img/thumb/${l.id}.webp`, alt: "", loading: "lazy", decoding: "async" }),
      el("span", { class: "ring", "aria-hidden": "true" }, l.n), el("span", { class: "lvname" }, l.title))));
}
