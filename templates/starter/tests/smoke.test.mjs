import { describe, it, expect } from 'vitest';
import { spawn } from 'node:child_process';

// 뼈대 확인용. 기능 테스트는 이름에 SC id 를 넣는다 (예: 'SC-002 …').
describe('server', () => {
  it('/healthz 가 ok 를 돌려준다', async () => {
    const port = 3900 + Math.floor(Math.random() * 90);
    const p = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(port) } });
    try {
      let body = '';
      for (let i = 0; i < 30 && body !== 'ok'; i++) {
        await new Promise((r) => setTimeout(r, 100));
        body = await fetch(`http://127.0.0.1:${port}/healthz`).then((r) => r.text()).catch(() => '');
      }
      expect(body).toBe('ok');
    } finally {
      p.kill();
    }
  });
});
