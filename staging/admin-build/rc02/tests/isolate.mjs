// Test processes only; no external network or real credentials.
for(const key of Object.keys(process.env))if(/^(TURSO_|TELEGRAM_|META_|NEXT_PUBLIC_META_|CRON_SECRET$)/.test(key))delete process.env[key];
globalThis.fetch=async()=>{throw new Error('External network disabled in RC tests')};
