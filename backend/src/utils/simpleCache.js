class SimpleCache {
    constructor(options = {}) {
        this.store = new Map();
        this.defaultTTL = options.defaultTTL || 60000; // 60s
        this.maxEntries = options.maxEntries || 1000;
    }

    _pruneIfNeeded() {
        if (this.store.size <= this.maxEntries) return;
        const keys = Array.from(this.store.keys()).slice(0, this.store.size - this.maxEntries);
        keys.forEach(k => this.store.delete(k));
    }

    set(key, value, ttl) {
        const expiresAt = Date.now() + (typeof ttl === 'number' ? ttl : this.defaultTTL);
        this.store.set(key, { value, expiresAt });
        this._pruneIfNeeded();
    }

    get(key) {
        const entry = this.store.get(key);
        if (!entry) return null;
        if (Date.now() > entry.expiresAt) {
            this.store.delete(key);
            return null;
        }
        return entry.value;
    }

    del(key) {
        this.store.delete(key);
    }

    clear() {
        this.store.clear();
    }
}

module.exports = SimpleCache;
