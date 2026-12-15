#!/usr/bin/env node
// 零依赖静态服务器：验收预览、截图工具与本地开发共用。
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

export const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_PORT = 4173;
export const DEFAULT_HOST = '127.0.0.1';

export const MIME_TYPES = new Map(Object.entries({
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.cjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.bmp': 'image/bmp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.wasm': 'application/wasm',
  '.pdf': 'application/pdf'
}));

function contentTypeFor(filePath) {
  return MIME_TYPES.get(path.extname(filePath).toLowerCase()) ?? 'application/octet-stream';
}

function send(res, status, body, headers = {}) {
  const payload = Buffer.from(body, 'utf8');
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': payload.length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...headers
  });
  res.end(payload);
}

// 将 URL 路径映射为根目录内的真实文件；越界、软链接逃逸与 .git 访问在此拒绝。
async function resolveRequestPath(root, realRoot, requestUrl) {
  let pathname;
  try {
    // 先解码原始请求路径再分段检查，避免 URL 解析把 /../ 静默折叠为根目录内的路径。
    pathname = decodeURIComponent(String(requestUrl ?? '/').split(/[?#]/, 1)[0]);
    if (!pathname.startsWith('/')) pathname = new URL(requestUrl, 'http://localhost').pathname;
  } catch {
    return { status: 400 };
  }
  if (pathname.includes('\0')) return { status: 400 };
  const segments = pathname.replaceAll('\\', '/').split('/').filter(Boolean);
  if (segments.some((segment) => segment === '..' || segment.replace(/[. ]+$/g, '').toLowerCase() === '.git')) return { status: 403 };
  let candidate = path.resolve(root, ...segments);
  if (candidate !== root && !candidate.startsWith(root + path.sep)) return { status: 403 };
  try {
    const real = await realpath(candidate);
    if (real !== realRoot && !real.startsWith(realRoot + path.sep)) return { status: 403 };
    const info = await stat(real);
    if (info.isDirectory()) {
      candidate = path.join(real, 'index.html');
      const indexInfo = await stat(candidate);
      return { status: 200, file: candidate, size: indexInfo.size };
    }
    return { status: 200, file: real, size: info.size };
  } catch {
    return { status: 404 };
  }
}

export function createStaticServer({ root = PROJECT_ROOT, host = DEFAULT_HOST, port = 0, quiet = true } = {}) {
  const resolvedRoot = path.resolve(root);
  const realRootPromise = realpath(resolvedRoot);

  const server = createServer(async (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      send(res, 405, 'Method Not Allowed\n', { Allow: 'GET, HEAD' });
      return;
    }
    let realRoot;
    try {
      realRoot = await realRootPromise;
    } catch {
      send(res, 500, 'Static root is unavailable.\n');
      return;
    }
    const target = await resolveRequestPath(resolvedRoot, realRoot, req.url ?? '/');
    if (target.status !== 200) {
      const reason = target.status === 400 ? 'Bad Request' : target.status === 403 ? 'Forbidden' : 'Not Found';
      send(res, target.status, reason + '\n');
      return;
    }
    res.writeHead(200, {
      'Content-Type': contentTypeFor(target.file),
      'Content-Length': target.size,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const stream = createReadStream(target.file);
    stream.on('error', () => {
      if (!res.headersSent) send(res, 500, 'Internal Server Error\n');
      else res.destroy();
    });
    stream.pipe(res);
    if (!quiet) {
      const relative = path.relative(resolvedRoot, target.file).replaceAll(path.sep, '/');
      console.log('200 ' + req.method + ' /' + relative);
    }
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      server.off('error', reject);
      const address = server.address();
      const actualPort = typeof address === 'object' && address ? address.port : port;
      const publicHost = host === '0.0.0.0' || host === '::' ? '127.0.0.1' : host;
      resolve({
        server,
        port: actualPort,
        host,
        root: resolvedRoot,
        url: 'http://' + publicHost + ':' + actualPort + '/',
        close: () => new Promise((done) => {
          server.close(() => done());
          server.closeAllConnections?.();
        })
      });
    });
  });
}

function parseCli(argv) {
  const options = { port: process.env.PORT ? Number(process.env.PORT) : DEFAULT_PORT, host: DEFAULT_HOST };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg === '--port' || arg === '-p') {
      options.port = Number(argv[++i]);
    } else if (arg.startsWith('--port=')) {
      options.port = Number(arg.slice('--port='.length));
    } else if (arg === '--host') {
      options.host = argv[++i];
    } else if (arg.startsWith('--host=')) {
      options.host = arg.slice('--host='.length);
    } else if (/^\d+$/.test(arg)) {
      options.port = Number(arg);
    } else {
      throw new Error('未知参数：' + arg);
    }
  }
  if (!Number.isInteger(options.port) || options.port < 0 || options.port > 65535) {
    throw new Error('端口必须是 0 到 65535 之间的整数。');
  }
  if (!options.host) throw new Error('主机名不能为空。');
  return options;
}

const invokedDirectly = Boolean(process.argv[1])
  && path.resolve(process.argv[1]).toLowerCase() === path.resolve(fileURLToPath(import.meta.url)).toLowerCase();

if (invokedDirectly) {
  let options;
  try {
    options = parseCli(process.argv.slice(2));
  } catch (error) {
    console.error('[serve] ' + error.message);
    process.exit(1);
  }
  if (options.help) {
    console.log('用法：node tools/serve.mjs [--port 4173] [--host 127.0.0.1]');
    console.log('也可用环境变量 PORT 指定端口；默认地址 http://127.0.0.1:4173/');
    process.exit(0);
  }
  try {
    const instance = await createStaticServer({ port: options.port, host: options.host, quiet: true });
    console.log('鹈鹕骨架验收预览：' + instance.url);
    console.log('静态根目录：' + instance.root);
    console.log('按 Ctrl+C 停止服务。');
    let closing = false;
    const stop = async () => {
      if (closing) return;
      closing = true;
      await instance.close();
      process.exit(0);
    };
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
  } catch (error) {
    if (error && error.code === 'EADDRINUSE') {
      console.error('[serve] 端口 ' + options.port + ' 已被占用，请换一个端口：node tools/serve.mjs --port 4174');
    } else {
      console.error('[serve] 启动失败：' + (error?.message ?? error));
    }
    process.exit(1);
  }
}
