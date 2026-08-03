// 测试入口烟测:验证 ?test 打字框入口(绕过语音直接查字)。
//   - 无 ?test:#testInput 隐藏
//   - 带 ?test:#testInput 显示,输入整句话回车后提取目标字+语境词并加载
//   - 回声消歧:播报文本 = 「城,小城夏天的城」(断言 window.lastSpeech)
//   - 字形数据:localStorage 已缓存 / 拦掉 CDN 后缓存字离线重写 / 查不到的字走「没找到」
//   - 收藏:空态不显示 / 收藏后出现且刷新保留 / 最近收藏靠左 / 选中重写并带语境朗读 / 取消后消失
//
// 跑法:
//   1. python3 -m http.server 8731
//   2. npm run e2e     (或单跑: node --experimental-strip-types e2e/test-input.ts)
//
// 截图落 .cache/genwoxie/,需人(或多模态 Agent)逐张看版式。

import { fileURLToPath } from "node:url";
import path from "node:path";

import { loadChromium, inkRatio, BASE_URL } from "./pw.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "..", ".cache", "genwoxie");

const chromium = await loadChromium();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 900 } });

const errors: string[] = [];
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));

// 无 ?test:打字框应隐藏(小朋友正式界面不出现)
await page.goto(`${BASE_URL}/index.html`, { waitUntil: "domcontentloaded" });
await page.waitForSelector("#testInput", { state: "attached" });
await page.waitForSelector("#playPauseBtn.is-pause", { timeout: 20000 });
const hiddenDefault = await page.evaluate(
  () => document.querySelector<HTMLInputElement>("#testInput")?.hidden,
);
const favoriteButtonInitialState = await page.evaluate(
  () => {
    const button = document.querySelector<HTMLButtonElement>("#favoriteBtn");
    return { hidden: button?.hidden, saved: button?.classList.contains("is-favorite") };
  },
);

// 带 ?test:打字框显示
await page.goto(`${BASE_URL}/?test`, { waitUntil: "domcontentloaded" });
await page.waitForSelector("#testInput");
const visibleWithParam = await page.evaluate(
  () => !document.querySelector<HTMLInputElement>("#testInput")?.hidden,
);
const favoriteListHiddenInitially = await page.evaluate(
  () => document.querySelector<HTMLDivElement>("#favoriteList")?.hidden,
);
await page.screenshot({ path: `${out}/05-test-input.png` });

// 输入「小城夏天的城怎么写」回车 -> 提取「城」+语境词「小城夏天」并加载,动画起播,
// 回声消歧:播报应为「城,小城夏天的城」(headless 听不到 TTS,断言 window.lastSpeech)
await page.fill("#testInput", "小城夏天的城怎么写");
await page.press("#testInput", "Enter");
// 20s 对齐 smoke:全新 context 首查要冷拉字形(无 localStorage 缓存/冷连接),
// 慢网络下 8s 不够,实测只挂这一处(smoke 同断言 20s 从不挂)。
await page.waitForSelector("#playPauseBtn.is-pause", { timeout: 20000 });
await page.waitForTimeout(900);
const title = await page.title();
const echoSpeech = await page.evaluate(() => window.lastSpeech);
await page.screenshot({ path: `${out}/06-test-loaded.png` });

// 字形数据 loader:查过的字应已进 localStorage 缓存(下次免网络)
const cached = await page.evaluate(() => !!localStorage.getItem("gwx-chardata-2.0:城"));
const micTopBeforeFavorite = await page.locator("#micBtn").boundingBox().then((box) => box?.y);

// 只查询不收藏时列表不出现；点书签后才出现，且语境词随记录保存。
await page.click("#favoriteBtn");
await page.waitForSelector("#favoriteList:not([hidden]) .favorite-item", { timeout: 4000 });
const firstFavorite = await page.locator("#favoriteList .favorite-item").first().textContent();
const favoriteSpeech = await page.evaluate(() => window.lastSpeech);
const micTopAfterFavorite = await page.locator("#micBtn").boundingBox().then((box) => box?.y);

// 刷新后的首屏自动演示不显示收藏；主动查第二个字后恢复历史收藏，并将新字置顶。
await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForSelector("#testInput");
const favoriteUiHiddenAfterReload = await page.evaluate(
  () => document.querySelector<HTMLButtonElement>("#favoriteBtn")?.hidden,
);
await page.fill("#testInput", "西瓜的西怎么写");
await page.press("#testInput", "Enter");
await page.waitForFunction(() => document.title.includes("西"), undefined, { timeout: 20000 });
await page.waitForSelector("#favoriteList .favorite-item", { timeout: 4000 });
const persistedFavorite = await page.locator("#favoriteList .favorite-item").filter({ hasText: "城" }).textContent();
await page.click("#favoriteBtn");
const sortedFavorites = await page.locator("#favoriteList .favorite-item").allTextContents();
await page.screenshot({ path: `${out}/07-favorites-desktop.png`, fullPage: true });
await page.setViewportSize({ width: 390, height: 844 });
await page.screenshot({ path: `${out}/08-favorites-mobile.png`, fullPage: true });
const mobileBookmark = await page.evaluate(() => {
  const board = document.querySelector<HTMLElement>(".board-wrap")?.getBoundingClientRect();
  const button = document.querySelector<HTMLElement>("#favoriteBtn")?.getBoundingClientRect();
  const outline = document.querySelector<HTMLElement>(".icon-bookmark-outline");
  const filled = document.querySelector<HTMLElement>(".icon-bookmark-filled");
  if (!board || !button || !outline || !filled) return null;
  return {
    inLowerRight: button.top > board.top + board.height / 2 && button.left > board.left + board.width * 0.7,
    rightInset: board.right - button.right,
    outlineDisplay: getComputedStyle(outline).display,
    filledDisplay: getComputedStyle(filled).display,
  };
});
await page.locator("#favoriteList .favorite-item").filter({ hasText: "城" }).click();
await page.waitForFunction(() => document.title.includes("城"), undefined, { timeout: 20000 });
const replaySpeech = await page.evaluate(() => window.lastSpeech);
await page.click("#favoriteBtn");
await page.waitForTimeout(220);
const favoritesAfterRemoval = await page.locator("#favoriteList .favorite-item").allTextContents();
await page.locator("#favoriteList .favorite-item").filter({ hasText: "西" }).click();
await page.click("#favoriteBtn");
await page.waitForTimeout(220);
const favoriteListHiddenAfterAllRemoval = await page.evaluate(
  () => document.querySelector<HTMLDivElement>("#favoriteList")?.hidden,
);

// 离线可用:拦掉所有字形数据请求,缓存过的「城」仍能从 localStorage 加载。
// 断言用播报文本(成功路径读「城」,失败路径读「网络不好」),不用 is-pause——
// 上一轮动画还在跑时 is-pause 恒为 true,断不出加载成败。
await page.route(/hanzi-writer-data/, (r) => r.abort());
await page.evaluate(() => {
  window.lastSpeech = "";
  void window.loadCharacter("城");
});
let offlineReplay = true;
await page
  .waitForFunction(() => window.lastSpeech === "城", undefined, { timeout: 8000 })
  .catch(() => {
    offlineReplay = false;
  });
await page.unroute(/hanzi-writer-data/); // 后面的负向用例要走真网络拿 404

// 负向:数据集里没有的字(拉丁字母 404)-> 播报「没找到」+ 画布清空 + 标题不被占
await page.evaluate(() => window.loadCharacter("A"));
await page.waitForFunction(() => (window.lastSpeech ?? "").includes("没找到"), undefined, {
  timeout: 8000,
});
await page.waitForTimeout(200);
const inkAfterMiss = await inkRatio(page);
const titleAfterMiss = await page.title();

// 负向用例故意打出 404(查不存在的字),资源 404 是预期内噪音;
// 正向加载对错另有 title/ink 断言兜着,过滤它不会漏真故障。
const unexpectedErrors = errors.filter((e) => !/status of 404/.test(e));

console.log(
  JSON.stringify(
    {
      unexpectedErrors,
      hiddenDefault,
      favoriteButtonInitialState,
      visibleWithParam,
      favoriteListHiddenInitially,
      title,
      echoSpeech,
      cached,
      firstFavorite,
      favoriteSpeech,
      micTopBeforeFavorite,
      micTopAfterFavorite,
      persistedFavorite,
      favoriteUiHiddenAfterReload,
      sortedFavorites,
      mobileBookmark,
      replaySpeech,
      favoritesAfterRemoval,
      favoriteListHiddenAfterAllRemoval,
      offlineReplay,
      inkAfterMiss,
      titleAfterMiss,
    },
    null,
    2,
  ),
);

const ok =
  unexpectedErrors.length === 0 &&
  hiddenDefault === true &&
  favoriteButtonInitialState?.hidden === false &&
  favoriteButtonInitialState.saved === false &&
  visibleWithParam === true &&
  favoriteListHiddenInitially === true &&
  title.includes("城") &&
  echoSpeech === "城，小城夏天的城" &&
  cached &&
  firstFavorite === "城" &&
  favoriteSpeech === "记住啦" &&
  micTopBeforeFavorite === micTopAfterFavorite &&
  persistedFavorite === "城" &&
  favoriteUiHiddenAfterReload === false &&
  sortedFavorites.join("") === "西城" &&
  mobileBookmark?.inLowerRight === true &&
  mobileBookmark.rightInset >= 16 &&
  mobileBookmark.outlineDisplay === "none" &&
  mobileBookmark.filledDisplay === "block" &&
  replaySpeech === "城，小城夏天的城" &&
  favoritesAfterRemoval.join("") === "西" &&
  favoriteListHiddenAfterAllRemoval === true &&
  offlineReplay &&
  inkAfterMiss === 0 &&
  titleAfterMiss.includes("城");
await browser.close();
process.exit(ok ? 0 : 1);
