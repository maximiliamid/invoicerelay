export const validInvoiceId = value => typeof value === 'string' && /^0x[0-9a-fA-F]{64}$/.test(value);
export function safeStorage(browser) {
  return {
    getItem(key) { try { return browser?.localStorage.getItem(key) ?? null; } catch { return null; } },
    setItem(key, value) { if (!browser) throw Error('Storage unavailable'); browser.localStorage.setItem(key, value); },
    removeItem(key) { try { browser?.localStorage.removeItem(key); } catch {} }
  };
}
export function savedInvoiceIds(storage, key) {
  try { const value = JSON.parse(storage.getItem(key) ?? '[]'); return Array.isArray(value) ? value.filter(validInvoiceId) : []; }
  catch { return []; }
}
export function rememberInvoiceIds(storage, key, ids) {
  const merged = [...new Set([...ids.filter(validInvoiceId), ...savedInvoiceIds(storage, key)])];
  storage.setItem(key, JSON.stringify(merged));
  return merged;
}
export function sampleInvoices(storage, key) {
  try {
    const value = JSON.parse(storage.getItem(key) ?? '[]');
    if (!Array.isArray(value)) return [];
    return value.filter(item => item && typeof item.id === 'string' && item.id.startsWith('sample:')
      && typeof item.reference === 'string' && item.reference.length <= 80
      && validInvoiceId(item.referenceHash) && typeof item.merchant === 'string'
      && typeof item.amount === 'string' && /^[0-9]{1,78}$/.test(item.amount) && BigInt(item.amount) > 0n
      && Number.isFinite(item.dueAt) && Number.isFinite(item.paidAt)
      && typeof item.payer === 'string' && typeof item.receipt === 'boolean');
  } catch { return []; }
}
