export interface Favorite {
  char: string;
  context: string;
  savedAt: number;
}

export interface FavoriteStore {
  load(): Favorite[];
  save(char: string, context: string): Favorite[];
  remove(char: string): Favorite[];
  has(char: string): boolean;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const STORAGE_KEY = "gwx-favorites-1";

// 这台浏览器是否已经写过收藏(哪怕后来清空成 [])。用来区分「从没用过收藏」与
// 「用过并主动清空」:只有前者才种演示字,取消掉的收藏刷新后不复活。
export function hasStoredFavorites(storage: StorageLike | null): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

function sortNewest(favorites: Favorite[]): Favorite[] {
  return [...favorites].sort((a, b) => b.savedAt - a.savedAt);
}

function readFavorites(storage: StorageLike | null): Favorite[] {
  if (!storage) return [];
  try {
    const parsed: unknown = JSON.parse(storage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (favorite): favorite is Favorite =>
        typeof favorite === "object" &&
        favorite !== null &&
        typeof favorite.char === "string" &&
        typeof favorite.context === "string" &&
        typeof favorite.savedAt === "number",
    );
  } catch {
    return [];
  }
}

export function createFavoriteStore(storage: StorageLike | null, now = (): number => Date.now()): FavoriteStore {
  let favorites = sortNewest(readFavorites(storage));

  function persist(): void {
    try {
      storage?.setItem(STORAGE_KEY, JSON.stringify(favorites));
    } catch {
      // 隐私模式或配额已满时继续使用当前内存态，不中断查字流程。
    }
  }

  return {
    load: () => sortNewest(favorites),
    save: (char, context) => {
      favorites = [{ char, context, savedAt: now() }, ...favorites.filter((favorite) => favorite.char !== char)];
      persist();
      return sortNewest(favorites);
    },
    remove: (char) => {
      favorites = favorites.filter((favorite) => favorite.char !== char);
      persist();
      return sortNewest(favorites);
    },
    has: (char) => favorites.some((favorite) => favorite.char === char),
  };
}
