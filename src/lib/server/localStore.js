import fs from 'node:fs';
import path from 'node:path';
import { createSeedState } from './seedDefaults.js';

export class LocalFileStore {
  constructor(filePath = path.resolve(process.cwd(), 'data', 'honda-tech-db.json')) {
    this.filePath = filePath;
    this.writeQueue = Promise.resolve();
  }

  _ensureLoaded() {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (!fs.existsSync(this.filePath)) {
      const seed = createSeedState();
      this._writeSync(seed);
      return seed;
    }
    const raw = fs.readFileSync(this.filePath, 'utf8');
    const parsed = JSON.parse(raw);
    return { ...createSeedState(), ...parsed };
  }

  _writeSync(state) {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmpPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.filePath);
  }

  async readState() {
    return this._ensureLoaded();
  }

  async mutate(fn) {
    const run = async () => {
      const current = this._ensureLoaded();
      const draft = structuredClone(current);
      const result = await fn(draft);
      this._writeSync(draft);
      return result;
    };
    const next = this.writeQueue.then(run, run);
    this.writeQueue = next.catch(() => {});
    return next;
  }

  nextId(state, collection) {
    state.counters = state.counters || {};
    const current = Number(state.counters[collection] || 0);
    const maxExisting = (state[collection] || []).reduce(
      (max, item) => Math.max(max, Number(item.id) || 0),
      0
    );
    const next = Math.max(current, maxExisting) + 1;
    state.counters[collection] = next;
    return next;
  }
}
