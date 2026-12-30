interface Entry<Value> {
  value: Promise<Value>;
  /** Undefined while loading */
  loaded?: Value;
  usedAt: number;
}

/** Keeps things from the database in memory. Each is loaded once, however many ask for it at the same time. */
export class LoadingCache<Value> {
  private entries = new Map<string, Entry<Value>>();

  constructor(private load: (key: string) => Promise<Value>) {}

  async get(key: string): Promise<Value> {
    let entry = this.entries.get(key);
    if (!entry) {
      const created: Entry<Value> = { value: this.load(key), usedAt: Date.now() };
      this.entries.set(key, created);
      created.value.then(
        (value) => (created.loaded = value),
        // So that the next one to ask tries again
        () => this.entries.delete(key)
      );
      entry = created;
    }
    entry.usedAt = Date.now();
    return await entry.value;
  }

  loaded(): Value[] {
    return [...this.entries.values()].flatMap(({ loaded }) => (loaded === undefined ? [] : [loaded]));
  }

  /** Forgets what nobody asked for in the last `idleTime` ms, if `isUnused` agrees */
  evict(idleTime: number, isUnused: (value: Value) => boolean): void {
    for (const [key, { loaded, usedAt }] of this.entries) {
      if (loaded === undefined || !isUnused(loaded)) continue;
      if (Date.now() - usedAt > idleTime) this.entries.delete(key);
    }
  }
}
