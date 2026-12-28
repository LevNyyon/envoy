// The OpenAI key this install uses: the one the operator put in on Settings, OpenAI, and otherwise the installer's. It is kept
// encrypted, read here on the server, and never sent to a page: a page gets its last four characters.
import { one, run, now } from './store.js';
import { seal, unseal } from './connect.js';

let hit = null; // ponytail: remembered per isolate for 30 s, so a new key is everywhere within half a minute
export async function openaiKey(env) {
  if (!hit || Date.now() - hit.at > 30000) {
    const row = await one(env, "SELECT value FROM settings WHERE name = 'openai_key'").catch(() => null);
    hit = { at: Date.now(), key: row ? await unseal(env, row.value) : '' };
  }
  return hit.key || env.OPENAI_API_KEY || '';
}
export async function setOpenaiKey(env, key) { // '' goes back to the installer's
  if (key) await run(env, "INSERT INTO settings (name, value, hint, updated_at) VALUES ('openai_key', ?, ?, ?) ON CONFLICT (name) DO UPDATE SET value = excluded.value, hint = excluded.hint, updated_at = excluded.updated_at", await seal(env, key), key.slice(-4), now());
  else await run(env, "DELETE FROM settings WHERE name = 'openai_key'");
  hit = null;
}
export async function keyState(env) {
  const row = await one(env, "SELECT hint, updated_at FROM settings WHERE name = 'openai_key'").catch(() => null);
  return row ? { from: 'app', ends: row.hint, since: row.updated_at } : env.OPENAI_API_KEY ? { from: 'installer', ends: String(env.OPENAI_API_KEY).slice(-4), since: '' } : { from: '', ends: '', since: '' };
}
