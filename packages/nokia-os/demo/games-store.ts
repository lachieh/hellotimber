// The demo's installed game packages (plan 28 D15), kept in the page's IndexedDB: database
// `nokia-os-demo`, store `games`, one record per game id holding the package's JSON text.
// localStorage holds about 5 MB per origin and a package has no size limit (D19; Doom's is
// 6.2 MB, plan 34), so every package is kept here, small or large. It is outside the phone's
// EEPROM (`nokia-os/…` in localStorage), so Erase EEPROM leaves the games installed.

const DATABASE = "nokia-os-demo";
const STORE = "games";

export interface StoredGame {
  /** The manifest's id: installing a game again replaces its record. */
  readonly id: string;
  /** Where the package came from, for the list (`file doom.nokia-game.json`, a URL). */
  readonly source: string;
  /** The `nokia-game 1` package as JSON text. */
  readonly text: string;
  /** When it was installed (ms since the epoch): the order of the Games menu. */
  readonly installedAt: number;
}

function request<Result>(made: IDBRequest<Result>): Promise<Result> {
  return new Promise((resolve, reject) => {
    made.addEventListener("success", () => resolve(made.result));
    made.addEventListener("error", () => reject(made.error ?? new Error("IndexedDB failed")));
  });
}

function open(): Promise<IDBDatabase> {
  const opening = window.indexedDB.open(DATABASE, 1);
  opening.addEventListener("upgradeneeded", () => {
    opening.result.createObjectStore(STORE, { keyPath: "id" });
  });
  return request(opening);
}

/** Runs `body` on the store and resolves once its transaction has committed. */
async function inStore<Result>(
  mode: IDBTransactionMode,
  body: (store: IDBObjectStore) => IDBRequest<Result>,
): Promise<Result> {
  const database = await open();
  try {
    const transaction = database.transaction(STORE, mode);
    const committed = new Promise<void>((resolve, reject) => {
      transaction.addEventListener("complete", () => resolve());
      const failed = (): void => reject(transaction.error ?? new Error("IndexedDB failed"));
      transaction.addEventListener("abort", failed);
      transaction.addEventListener("error", failed);
    });
    const result = await request(body(transaction.objectStore(STORE)));
    await committed;
    return result;
  } finally {
    database.close();
  }
}

/** The stored packages in the order they were installed. */
export async function storedGames(): Promise<StoredGame[]> {
  const games = await inStore<StoredGame[]>("readonly", (store) => store.getAll());
  return games.sort((a, b) => a.installedAt - b.installedAt);
}

/** Rejects when the browser will not keep it (no IndexedDB, private mode, a full disk). */
export async function storeGame(game: StoredGame): Promise<void> {
  await inStore("readwrite", (store) => store.put(game));
}

export async function forgetGame(id: string): Promise<void> {
  await inStore("readwrite", (store) => store.delete(id));
}
