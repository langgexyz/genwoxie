import assert from "node:assert/strict";
import test from "node:test";

import { createFavoriteStore, type StorageLike } from "../dist/favorites.js";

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
