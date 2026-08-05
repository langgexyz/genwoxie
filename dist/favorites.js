const STORAGE_KEY = "gwx-favorites-1";
// 这台浏览器是否已经写过收藏(哪怕后来清空成 [])。用来区分「从没用过收藏」与
// 「用过并主动清空」:只有前者才种演示字,取消掉的收藏刷新后不复活。
export function hasStoredFavorites(storage) {
    if (!storage)
        return false;
    try {
        return storage.getItem(STORAGE_KEY) !== null;
    }
    catch {
        return false;
    }
}
function sortNewest(favorites) {
    return [...favorites].sort((a, b) => b.savedAt - a.savedAt);
}
function readFavorites(storage) {
    if (!storage)
        return [];
    try {
        const parsed = JSON.parse(storage.getItem(STORAGE_KEY) ?? "[]");
        if (!Array.isArray(parsed))
            return [];
        return parsed.filter((favorite) => typeof favorite === "object" &&
            favorite !== null &&
            typeof favorite.char === "string" &&
            typeof favorite.context === "string" &&
            typeof favorite.savedAt === "number");
    }
    catch {
        return [];
    }
}
export function createFavoriteStore(storage, now = () => Date.now()) {
    let favorites = sortNewest(readFavorites(storage));
    function persist() {
        try {
            storage?.setItem(STORAGE_KEY, JSON.stringify(favorites));
        }
        catch {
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
