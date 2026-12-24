import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('./fixture.html', import.meta.url));
const server = createServer((req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'none'; script-src 'self'; frame-src 'self'");
  if (req.url === '/') return res.end(html);
  if (req.url === '/frame') return res.end('<!doctype html><p>تجربة في إطار داخلي 123</p>');
  if (['/fixture.js', '/bidi.js', '/context-check.js', '/editor-check.js', '/matrix.js'].includes(req.url)) {
    res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
    return res.end(readFileSync(new URL('.' + req.url, import.meta.url)));
  }
  res.writeHead(404).end();
});
server.listen(0, '127.0.0.1', () => console.log('Open http://127.0.0.1:' + server.address().port + '/'));
