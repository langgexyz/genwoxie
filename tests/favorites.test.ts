import assert from "node:assert/strict";
import test from "node:test";

import { createFavoriteStore, hasStoredFavorites, type StorageLike } from "../dist/favorites.js";

class MemoryStorage implements StorageLike {
  private values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

test("收藏去重置顶并刷新语境词", () => {
  let time = 100;
  const store = createFavoriteStore(new MemoryStorage(), () => ++time);
  store.save("城", "小城夏天");
  store.save("西", "西瓜");
  store.save("城", "城市");

  assert.deepEqual(store.load(), [
    { char: "城", context: "城市", savedAt: 103 },
    { char: "西", context: "西瓜", savedAt: 102 },
  ]);
});

test("移除后不再保留收藏", () => {
  const store = createFavoriteStore(new MemoryStorage());
  store.save("城", "小城夏天");
  store.remove("城");
  assert.deepEqual(store.load(), []);
  assert.equal(store.has("城"), false);
});

// 首屏种演示字的判据:只看"这台浏览器写过收藏没有",不看当前有几个收藏。
// 用户把演示字取消掉之后 storage 留下 []，刷新不该把它种回来。
test("没写过收藏的浏览器判为首次访问", () => {
  assert.equal(hasStoredFavorites(new MemoryStorage()), false);
});

test("清空成空数组后不再判为首次访问", () => {
  const storage = new MemoryStorage();
  const store = createFavoriteStore(storage);
  store.save("城", "小城夏天");
  store.remove("城");
  assert.deepEqual(store.load(), []);
  assert.equal(hasStoredFavorites(storage), true);
});

// 隐私模式(storage 读写都抛)下每次打开都算首次:反正存不下,首屏照样能看见收藏长什么样。
test("存储不可用时判为首次访问", () => {
  const unavailable: StorageLike = {
    getItem: () => {
      throw new Error("unavailable");
    },
    setItem: () => {
      throw new Error("unavailable");
    },
  };
  assert.equal(hasStoredFavorites(unavailable), false);
  assert.equal(hasStoredFavorites(null), false);
});

test("存储不可用时仍保留当前会话内收藏", () => {
  const unavailable: StorageLike = {
    getItem: () => {
      throw new Error("unavailable");
    },
    setItem: () => {
      throw new Error("unavailable");
    },
  };
  const store = createFavoriteStore(unavailable);
  store.save("城", "小城夏天");
  assert.equal(store.load()[0]?.char, "城");
});
