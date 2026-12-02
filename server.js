'use strict';

/**
 * 本地开发服务器（可选工具）
 *
 * 作用：在没装 Vercel CLI 的电脑上，也能用 `npm run dev` 直接跑起来。
 * 它模拟了 Vercel 的两个行为：静态文件（index.html）+ /api/* 的 Node 函数。
 * 真实部署到 Vercel 时这个文件不参与运行，只是本地开发更方便。
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 3000);

/* ---------- 极简 .env 读取（避免额外依赖） ---------- */
function loadEnvFile() {
  const file = path.join(ROOT, '.env');
  if (!fs.existsSync(file)) return;
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    let value = trimmed.slice(idx + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (key && process.env[key] === undefined) process.env[key] = value;
  }
}
loadEnvFile();

/* ---------- 接口路由表 ---------- */
const apiRoutes = {
  '/api/name': './api/name.js',
  '/api/history': './api/history.js'
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1e6) {
        reject(new Error('请求体过大'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        resolve({});
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = decodeURIComponent(url.pathname);

  // 1) API 路由
  if (apiRoutes[pathname]) {
    try {
      const handlerPath = require.resolve(path.join(ROOT, apiRoutes[pathname]));
      delete require.cache[handlerPath];
      const handler = require(handlerPath);
      if (req.method === 'POST') req.body = await readBody(req);
      req.query = Object.fromEntries(url.searchParams.entries());
      await handler(req, res);
    } catch (err) {
      console.error('[api error]', err);
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
      }
      res.end(JSON.stringify({ error: '服务端异常：' + (err.message || err) }));
    }
    return;
  }

  // 2) 静态文件
  const rel = pathname === '/' ? '/index.html' : pathname;
  const filePath = path.join(ROOT, rel);

  if (!filePath.startsWith(ROOT)) {
    res.statusCode = 403;
    res.end('403 Forbidden');
    return;
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.end('404 Not Found');
      return;
    }
    res.setHeader('Content-Type', MIME[path.extname(filePath)] || 'application/octet-stream');
    res.end(content);
  });
});

server.listen(PORT, () => {
  console.log('');
  console.log('  AI 起名平台已启动');
  console.log(`  本机预览：http://localhost:${PORT}`);
  console.log('  停止服务：在这个窗口按 Ctrl + C');
  console.log('');
});
