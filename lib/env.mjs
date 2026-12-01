import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Load key=value pairs from a local .env file without overriding variables
 * already provided by the runtime environment (e.g., Settings > Secrets).
 */
export function loadLocalEnv(rootDir) {
  const envPath = join(rootDir, '.env');
  if (!existsSync(envPath)) return false;
  const raw = readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    if (!/^[A-Z0-9_]+$/i.test(key)) continue;
    if (process.env[key] && process.env[key].trim()) continue;
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (val) process.env[key] = val;
  }
  return true;
}
