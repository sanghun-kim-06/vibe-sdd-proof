// 앱 뼈대 — vibe-feature 가 기능을 하나씩 더한다.
// 포트는 env PORT (vibe bootstrap 이 기능마다 다른 포트를 준다). /healthz 는 기동 확인용.
const http = require('http');
const fs = require('fs');
const path = require('path');

const port = Number(process.env.PORT || 3000);
const PUBLIC = path.join(__dirname, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

http.createServer((req, res) => {
  if (req.url === '/healthz') return res.end('ok');
  const url = req.url === '/' ? '/index.html' : req.url.split('?')[0];
  const file = path.join(PUBLIC, path.normalize(url));
  if (!file.startsWith(PUBLIC) || !fs.existsSync(file)) {
    res.statusCode = 404;
    return res.end('not found');
  }
  res.setHeader('content-type', TYPES[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
}).listen(port, '127.0.0.1', () => console.log(`listening ${port}`));
