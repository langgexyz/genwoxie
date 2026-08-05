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
export declare function hasStoredFavorites(storage: StorageLike | null): boolean;
export declare function createFavoriteStore(storage: StorageLike | null, now?: () => number): FavoriteStore;
