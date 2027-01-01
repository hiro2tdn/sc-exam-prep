import { spawn } from 'node:child_process';

const env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' };
/** 公開時と同じ設定（wrangler.jsonc と _headers）で site/ を配信し、止める関数を返す */
export async function startSite(port) {
  const proc = spawn('npx', ['wrangler', 'dev', '--port', String(port)], { detached: true, stdio: 'ignore', env });
  const stop = () => { try { process.kill(-proc.pid); } catch { /* 終了済み */ } };
  for (let i = 0; ; i++) {
    try { await fetch(`http://localhost:${port}`); return stop; } catch {
      if (i > 150) { stop(); throw new Error('wrangler dev が起動しません'); }
      await new Promise((r) => setTimeout(r, 200));
    }
  }
}
