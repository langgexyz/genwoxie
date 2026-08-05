// 测试入口烟测:验证 ?test 打字框入口(绕过语音直接查字)。
//   - 无 ?test:#testInput 隐藏
//   - 带 ?test:#testInput 显示,输入整句话回车后提取目标字+语境词并加载
//   - 回声消歧:播报文本 = 「城,小城夏天的城」(断言 window.lastSpeech)
//   - 字形数据:localStorage 已缓存 / 拦掉 CDN 后缓存字离线重写 / 查不到的字走「没找到」
//   - 收藏:首次访问演示字默认已收藏(实心书签+收藏条有它) / 新字空心点后记住且置顶 /
//     选中重写并带语境朗读 / 取消后消失 / 清空后刷新不复活 / 三个钮同排且不压田字格
//
// 跑法:
//   1. MOCK_UNDERSTAND=1 npm run dev   (页面开局探 /api/health,静态 server 会 404)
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
// 首屏契约:全新浏览器第一次打开就把演示字种进收藏——书签实心、收藏条里有它。
// 「收藏」这件事在首屏自己把自己演示完,不靠文字解释。
const firstVisitFavorite = await page.evaluate(() => {
  const button = document.querySelector<HTMLButtonElement>("#favoriteBtn");
  const list = document.querySelector<HTMLDivElement>("#favoriteList");
  return {
    hidden: button?.hidden,
    saved: button?.classList.contains("is-favorite"),
    aria: button?.getAttribute("aria-label"),
    listHidden: list?.hidden,
    listChars: [...(list?.querySelectorAll(".favorite-item") ?? [])].map((el) => el.textContent),
    stored: localStorage.getItem("gwx-favorites-1"),
  };
});

// 带 ?test:打字框显示
await page.goto(`${BASE_URL}/?test`, { waitUntil: "domcontentloaded" });
await page.waitForSelector("#testInput");
const visibleWithParam = await page.evaluate(
  () => !document.querySelector<HTMLInputElement>("#testInput")?.hidden,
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

// 收藏过的字再查出来,书签仍是实心(演示态与查询态同一套真话)
const revisitFavorite = await page.evaluate(
  () => document.querySelector<HTMLButtonElement>("#favoriteBtn")?.classList.contains("is-favorite"),
);

// 没收藏过的字:书签空心；点一下记住,新字置顶,语境词随记录保存
await page.fill("#testInput", "西瓜的西怎么写");
await page.press("#testInput", "Enter");
await page.waitForFunction(() => document.title.includes("西"), undefined, { timeout: 20000 });
const newCharFavorite = await page.evaluate(
  () => document.querySelector<HTMLButtonElement>("#favoriteBtn")?.classList.contains("is-favorite"),
);
await page.click("#favoriteBtn");
await page.waitForTimeout(220);
const favoriteSpeech = await page.evaluate(() => window.lastSpeech);
const sortedFavorites = await page.locator("#favoriteList .favorite-item").allTextContents();
await page.screenshot({ path: `${out}/07-favorites-desktop.png`, fullPage: true });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(120);
await page.screenshot({ path: `${out}/08-favorites-mobile.png`, fullPage: true });

// 版式硬契约:田字格里不许有任何按钮(书签曾压在「城」的收笔上,#41);
// 三个钮同排等高;书签跟着真实收藏态切换实心/空心。
//
// 先等书签自己的收藏弹跳动画收尾:scale 动画期间 rect 会胀大,同排断言会时序性假红。
// 只等这个元素的动画(麦克风呼吸是无限循环,等它永不返回)。
await page.evaluate(async () => {
  const button = document.querySelector("#favoriteBtn");
  if (!button) return;
  await Promise.all(button.getAnimations().map((animation) => animation.finished.catch(() => undefined)));
});
const mobileControls = await page.evaluate(() => {
  const board = document.querySelector<HTMLElement>(".board-wrap")?.getBoundingClientRect();
  const bookmark = document.querySelector<HTMLElement>("#favoriteBtn")?.getBoundingClientRect();
  const play = document.querySelector<HTMLElement>("#playPauseBtn")?.getBoundingClientRect();
  const speak = document.querySelector<HTMLElement>("#speakBtn")?.getBoundingClientRect();
  const outline = document.querySelector<HTMLElement>(".icon-bookmark-outline");
  const filled = document.querySelector<HTMLElement>(".icon-bookmark-filled");
  if (!board || !bookmark || !play || !speak || !outline || !filled) return null;
  // 比圆心不比 top:按下/收藏弹跳是 scale 动画,rect 会胀缩但圆心不动
  const midY = (r: DOMRect): number => r.top + r.height / 2;
  return {
    overlapsBoard:
      bookmark.left < board.right &&
      bookmark.right > board.left &&
      bookmark.top < board.bottom &&
      bookmark.bottom > board.top,
    sameRow: Math.abs(midY(bookmark) - midY(play)) < 1 && Math.abs(midY(speak) - midY(play)) < 1,
    rightmost: bookmark.left > speak.left && speak.left > play.left,
    captionCount: document.querySelectorAll(".control-caption").length,
    outlineDisplay: getComputedStyle(outline).display,
    filledDisplay: getComputedStyle(filled).display,
  };
});

await page.setViewportSize({ width: 900, height: 900 });
await page.waitForTimeout(120);
const micTopWithFavorites = await page.locator("#micBtn").boundingBox().then((box) => box?.y);

// 取消收藏:点列表里的「城」重写(带语境朗读),再点书签移除
await page.locator("#favoriteList .favorite-item").filter({ hasText: "城" }).click();
await page.waitForFunction(() => document.title.includes("城"), undefined, { timeout: 20000 });
const replaySpeech = await page.evaluate(() => window.lastSpeech);
await page.click("#favoriteBtn");
await page.waitForTimeout(220);
const removeSpeech = await page.evaluate(() => window.lastSpeech);
const favoritesAfterRemoval = await page.locator("#favoriteList .favorite-item").allTextContents();
await page.locator("#favoriteList .favorite-item").filter({ hasText: "西" }).click();
await page.click("#favoriteBtn");
await page.waitForTimeout(220);
const favoriteListHiddenAfterAllRemoval = await page.evaluate(
  () => document.querySelector<HTMLDivElement>("#favoriteList")?.hidden,
);
// 收藏条空/满都占同一块高度:麦克风按钮不许随收藏增减上下跳(#35 的布局契约)
const micTopEmpty = await page.locator("#micBtn").boundingBox().then((box) => box?.y);

// 负向:用户清空收藏后刷新,演示字不许"自己长回来"(种字只认从没写过收藏的浏览器)
await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForSelector("#playPauseBtn.is-pause", { timeout: 20000 });
const afterClearReload = await page.evaluate(() => ({
  saved: document.querySelector<HTMLButtonElement>("#favoriteBtn")?.classList.contains("is-favorite"),
  listHidden: document.querySelector<HTMLDivElement>("#favoriteList")?.hidden,
  stored: localStorage.getItem("gwx-favorites-1"),
}));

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
      firstVisitFavorite,
      visibleWithParam,
      title,
      echoSpeech,
      cached,
      revisitFavorite,
      newCharFavorite,
      favoriteSpeech,
      sortedFavorites,
      mobileControls,
      micTopWithFavorites,
      micTopEmpty,
      replaySpeech,
      removeSpeech,
      favoritesAfterRemoval,
      favoriteListHiddenAfterAllRemoval,
      afterClearReload,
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
  firstVisitFavorite.hidden === false &&
  firstVisitFavorite.saved === true &&
  firstVisitFavorite.aria === "取消收藏这个字" &&
  firstVisitFavorite.listHidden === false &&
  firstVisitFavorite.listChars.join("") === "城" &&
  (firstVisitFavorite.stored ?? "").includes("小城夏天") &&
  visibleWithParam === true &&
  title.includes("城") &&
  echoSpeech === "城，小城夏天的城" &&
  cached &&
  revisitFavorite === true &&
  newCharFavorite === false &&
  favoriteSpeech === "记住啦" &&
  sortedFavorites.join("") === "西城" &&
  mobileControls?.overlapsBoard === false &&
  mobileControls.sameRow === true &&
  mobileControls.rightmost === true &&
  mobileControls.captionCount === 0 &&
  mobileControls.outlineDisplay === "none" &&
  mobileControls.filledDisplay === "block" &&
  micTopWithFavorites === micTopEmpty &&
  replaySpeech === "城，小城夏天的城" &&
  removeSpeech === "去掉啦" &&
  favoritesAfterRemoval.join("") === "西" &&
  favoriteListHiddenAfterAllRemoval === true &&
  afterClearReload.saved === false &&
  afterClearReload.listHidden === true &&
  afterClearReload.stored === "[]" &&
  offlineReplay &&
  inkAfterMiss === 0 &&
  titleAfterMiss.includes("城");
await browser.close();
process.exit(ok ? 0 : 1);
