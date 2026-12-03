// Temporary page-memory drafts. No browser storage or network requests.
export function createDraftStore() {
  const categories = new Map();
  const pricing = new Map();
  const copy = value => value === undefined ? undefined : structuredClone(value);
  return {
    saveCategory(key, fields) { categories.set(key, copy(fields)); },
    readCategory(key) { return copy(categories.get(key)); },
    savePricing(category, method, fields) { pricing.set(`${category}:${method}`, copy(fields)); },
    readPricing(category, method) { return copy(pricing.get(`${category}:${method}`)); },
    clearCategory(key) {
      categories.delete(key);
      for (const name of pricing.keys()) if (name.startsWith(key + ':')) pricing.delete(name);
    }
  };
}
