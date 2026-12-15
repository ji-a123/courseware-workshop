// 课件作坊 v1.0.0 · 桌面版主进程
// 自带本地服务（提供页面 + /api/proxy、/api/fetch），并提供设置持久化与下载落盘。

const { app, BrowserWindow, Menu, shell, dialog, ipcMain, session, nativeTheme } = require('electron');
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

const APP_TITLE = '课件作坊（v1.0.0）';
const ROOT = path.join(__dirname, 'app');
const HOST = '127.0.0.1';
const START_PORT = 8788;
const PORT_TRIES = 8;

let server = null;
let mainWindow = null;
let currentPort = START_PORT;

/* ---------------- 设置持久化 ---------------- */
let settingsPath = '';
const DEFAULT_SETTINGS = { theme: 'system', lang: 'zh', saveDir: '', onboarded: false };
let settings = Object.assign({}, DEFAULT_SETTINGS);

function initSettings() {
  settingsPath = path.join(app.getPath('userData'), 'settings.json');
  try {
    if (fs.existsSync(settingsPath)) {
      const raw = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
      settings = Object.assign({}, DEFAULT_SETTINGS, raw || {});
    }
  } catch (e) { settings = Object.assign({}, DEFAULT_SETTINGS); }
}

function persistSettings() {
  try {
    fs.mkdirSync(path.dirname(settingsPath), { recursive: true });
    fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2), 'utf8');
  } catch (e) { /* 写失败不影响使用 */ }
}

/* ---------------- 静态资源与转发 ---------------- */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8'
};

function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Cache-Control', 'no-store');
}

function sendJSON(res, code, obj) {
  const data = Buffer.from(JSON.stringify(obj), 'utf8');
  cors(res);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': data.length
  });
  res.end(data);
}

function decodeBody(buf, contentType) {
  let charset = 'utf-8';
  const m = /charset=([\w-]+)/i.exec(contentType || '');
  if (m) charset = m[1].toLowerCase();
  try {
    return new TextDecoder(charset).decode(buf);
  } catch (e) { /* 下面兜底 */ }
  const utf8 = new TextDecoder('utf-8').decode(buf);
  if (!utf8.includes('\uFFFD')) return utf8;
  try {
    return new TextDecoder('gbk').decode(buf);
  } catch (e) {
    return utf8;
  }
}

function serveStatic(req, res) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  } catch (e) {
    res.writeHead(400); res.end('bad request'); return;
  }
  if (pathname === '/' || pathname === '') pathname = '/index.html';

  const target = path.normalize(path.join(ROOT, pathname));
  if (!target.startsWith(ROOT)) {
    res.writeHead(403); res.end('forbidden'); return;
  }

  fs.readFile(target, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('找不到文件：' + pathname);
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(target).toLowerCase()] || 'application/octet-stream',
      'Content-Length': data.length,
      'Cache-Control': 'no-store'
    });
    res.end(data);
  });
}

function handleFetch(reqUrl, res) {
  let target = '';
  try {
    target = new URL(reqUrl, 'http://127.0.0.1').searchParams.get('url') || '';
  } catch (e) { target = ''; }
  target = target.trim();
  if (!/^https?:\/\//i.test(target)) {
    sendJSON(res, 400, { error: { message: '缺少合法的 url' } });
    return;
  }

  const lib = target.startsWith('https:') ? https : http;
  const req = lib.get(target, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
      'Accept-Language': 'zh-CN,zh;q=0.9',
      'Accept': 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8'
    },
    timeout: 25000
  }, (resp) => {
    const chunks = [];
    resp.on('data', (c) => chunks.push(c));
    resp.on('end', () => {
      const text = decodeBody(Buffer.concat(chunks), resp.headers['content-type']);
      const buf = Buffer.from(text, 'utf8');
      cors(res);
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Length': buf.length });
      res.end(buf);
    });
  });

  req.on('timeout', () => req.destroy(new Error('请求超时')));
  req.on('error', (err) => {
    if (!res.headersSent) sendJSON(res, 502, { error: { message: '抓取失败：' + err.message } });
  });
}

function handleProxy(req, res) {
  const chunks = [];
  let size = 0;
  req.on('data', (c) => {
    size += c.length;
    if (size > 64 * 1024 * 1024) { req.destroy(); return; }
    chunks.push(c);
  });
  req.on('end', () => {
    let payload;
    try {
      payload = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    } catch (e) {
      sendJSON(res, 400, { error: { message: '请求体不是合法 JSON：' + e.message } });
      return;
    }

    const target = String(payload.url || '').trim();
    if (!/^https?:\/\//i.test(target)) {
      sendJSON(res, 400, { error: { message: '缺少合法的 url' } });
      return;
    }

    const body = Buffer.from(JSON.stringify(payload.body || {}), 'utf8');
    const headers = Object.assign({}, payload.headers || {}, {
      'Content-Type': 'application/json',
      'Content-Length': body.length
    });

    let u;
    try { u = new URL(target); } catch (e) {
      sendJSON(res, 400, { error: { message: 'url 格式不正确' } });
      return;
    }

    const lib = u.protocol === 'https:' ? https : http;
    const fwd = lib.request({
      protocol: u.protocol,
      hostname: u.hostname,
      port: u.port || (u.protocol === 'https:' ? 443 : 80),
      path: u.pathname + u.search,
      method: 'POST',
      headers,
      timeout: 180000
    }, (resp) => {
      const out = [];
      resp.on('data', (c) => out.push(c));
      resp.on('end', () => {
        const data = Buffer.concat(out);
        cors(res);
        res.writeHead(resp.statusCode || 502, {
          'Content-Type': resp.headers['content-type'] || 'application/json; charset=utf-8',
          'Content-Length': data.length
        });
        res.end(data);
      });
    });

    fwd.on('timeout', () => fwd.destroy(new Error('上游请求超时')));
    fwd.on('error', (err) => {
      if (!res.headersSent) sendJSON(res, 502, { error: { message: '转发失败：' + err.message } });
    });
    fwd.end(body);
  });
}

function createServer() {
  return http.createServer((req, res) => {
    const url = req.url || '/';
    if (req.method === 'OPTIONS') { cors(res); res.writeHead(204); res.end(); return; }
    if (url.startsWith('/api/fetch')) {
      if (req.method !== 'GET') { sendJSON(res, 405, { error: { message: '只支持 GET' } }); return; }
      handleFetch(url, res); return;
    }
    if (url.startsWith('/api/proxy')) {
      if (req.method !== 'POST') { sendJSON(res, 405, { error: { message: '只支持 POST' } }); return; }
      handleProxy(req, res); return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendJSON(res, 405, { error: { message: '不支持的请求方法' } }); return;
    }
    serveStatic(req, res);
  });
}

function listen(startPort) {
  return new Promise((resolve, reject) => {
    let attempt = 0;
    const srv = createServer();
    const tryPort = (port) => {
      srv.once('error', (err) => {
        if (err.code === 'EADDRINUSE' && attempt < PORT_TRIES) {
          attempt += 1;
          tryPort(port + 1);
        } else reject(err);
      });
      srv.listen(port, HOST, () => resolve({ server: srv, port }));
    };
    tryPort(startPort);
  });
}

/* ---------------- 下载落盘到指定文件夹 ---------------- */
function setupDownloadRedirect() {
  session.defaultSession.on('will-download', (event, item) => {
    const dir = (settings.saveDir || '').trim();
    if (!dir) return; // 未设置就走系统默认「下载」文件夹
    try {
      fs.mkdirSync(dir, { recursive: true });
      const name = item.getFilename() || '课件.html';
      const ext = path.extname(name);
      const base = path.basename(name, ext);
      let target = path.join(dir, name);
      let i = 1;
      while (fs.existsSync(target)) {
        target = path.join(dir, base + '(' + i + ')' + ext);
        i += 1;
        if (i > 999) break;
      }
      item.setSavePath(target);
    } catch (e) { /* 失败则回退到默认行为 */ }
  });
}

/* ---------------- IPC ---------------- */
function setupIPC() {
  ipcMain.on('dz:get-settings', (e) => { e.returnValue = settings; });

  ipcMain.on('dz:set-settings', (e, patch) => {
    if (patch && typeof patch === 'object') {
      const allow = ['theme', 'lang', 'saveDir', 'onboarded'];
      allow.forEach((k) => { if (patch[k] !== undefined) settings[k] = patch[k]; });
      persistSettings();
    }
    e.returnValue = settings;
  });

  ipcMain.handle('dz:pick-folder', async () => {
    const r = await dialog.showOpenDialog(mainWindow || undefined, {
      title: '选择课件保存文件夹',
      properties: ['openDirectory', 'createDirectory']
    });
    if (r.canceled || !r.filePaths.length) return '';
    return r.filePaths[0];
  });

  ipcMain.handle('dz:open-path', async (e, p) => {
    const target = (p && String(p).trim()) ? String(p) : app.getPath('downloads');
    try { fs.mkdirSync(target, { recursive: true }); } catch (err) { /* ignore */ }
    await shell.openPath(target);
    return '';
  });

  ipcMain.on('dz:info', (e) => {
    e.returnValue = {
      version: app.getVersion(),
      name: APP_TITLE,
      userData: app.getPath('userData'),
      downloads: app.getPath('downloads')
    };
  });
}

/* ---------------- 窗口 ---------------- */
function createWindow() {
  const dark = settings.theme === 'dark' ||
    (settings.theme === 'system' && nativeTheme.shouldUseDarkColors);

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1040,
    minHeight: 700,
    title: APP_TITLE,
    backgroundColor: dark ? '#1B1A17' : '#F8F2E1',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false
    }
  });

  Menu.setApplicationMenu(null);
  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.loadURL('http://' + HOST + ':' + currentPort + '/');

  mainWindow.on('page-title-updated', (e) => { e.preventDefault(); mainWindow.setTitle(APP_TITLE); });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('http://' + HOST + ':' + currentPort)) {
      event.preventDefault();
      if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    }
  });

  mainWindow.on('closed', () => { mainWindow = null; });
}

/* ---------------- 启动 ---------------- */
app.setAppUserModelId('cn.kejian.workbench');
initSettings();

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    setupIPC();
    setupDownloadRedirect();
    try {
      const r = await listen(START_PORT);
      server = r.server;
      currentPort = r.port;
    } catch (err) {
      dialog.showErrorBox('启动失败', '本地服务端口被占用，或服务启动异常：\n' + err.message);
      app.quit();
      return;
    }
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (server) { try { server.close(); } catch (e) { } }
    app.quit();
  });
}