/* ============================================================
   课件作坊 · 桌面增强层
   联网状态 / 首次引导 / 设置面板（主题·语言·模型·保存位置）
   不改动原页面的任何业务逻辑，只在其上追加。
   ============================================================ */
(function () {
  'use strict';

  var D = window.kejianDesktop || null;
  var LSKEY = 'kejian.workbench.settings.v1';
  var CFG = { theme: 'system', lang: 'zh', saveDir: '', onboarded: false };

  /* ---------------- 文案 ---------------- */
  var I18N = {
    zh: {
      net_on: '已联网', net_off: '无网络', net_check: '检测中…', net_tip: '点击重新检测网络',
      settings: '设置',
      set_title: '设置', set_sub: '这些设置只保存在这台电脑上，不会上传。',
      sec_theme: '界面颜色', theme_light: '浅色', theme_dark: '深色', theme_system: '跟随系统',
      sec_lang: '语言', lang_hint: '切换后，菜单、设置、提示等界面文字会立即变化；课件正文仍按你输入的语言生成。',
      sec_model: '模型', model_none: '未配置模型', model_open: '打开模型配置',
      sec_dir: '课件保存位置', dir_default: '默认（系统「下载」文件夹）', dir_pick: '选择文件夹',
      dir_open: '打开文件夹', dir_reset: '恢复默认',
      dir_hint: '生成的课件、教案、学案会直接存进这个文件夹，不再弹保存框。',
      sec_about: '关于', about_title: '课件作坊 v1.0.0',
      about_line: '生成的课件是你自己的文件，可以随便传；模型 Key 只存在这台电脑上，不写进任何文件。',
      done: '完成',
      onb_title: '欢迎使用课件作坊', onb_sub: '三步就能拿到一节能动手的课件',
      onb_1t: '接上模型', onb_1d: '填好接口地址和 Key，工具才有大脑。暂时没有 Key 也能先进去看看。',
      onb_2t: '说清课题', onb_2d: '学科、学段、时长、教学重点写清楚，越具体越好。',
      onb_3t: '四步确认出课件', onb_3d: '知识稿 → 设计 → 预览，每一步都由你点头才往下走。',
      onb_cfg: '配置模型', onb_skip: '暂不配置，先进入',
      onb_foot: '之后随时可以在右上角「设置」里改。',
      only_desktop: '仅桌面版可用', saved: '已保存'
    },
    en: {
      net_on: 'Online', net_off: 'Offline', net_check: 'Checking…', net_tip: 'Click to re-check network',
      settings: 'Settings',
      set_title: 'Settings', set_sub: 'Stored on this computer only. Nothing is uploaded.',
      sec_theme: 'Appearance', theme_light: 'Light', theme_dark: 'Dark', theme_system: 'System',
      sec_lang: 'Language', lang_hint: 'Menu, settings and prompt text switch instantly. Lesson content still follows what you type.',
      sec_model: 'Model', model_none: 'No model configured', model_open: 'Open model setup',
      sec_dir: 'Save folder', dir_default: 'Default (system Downloads)', dir_pick: 'Choose folder',
      dir_open: 'Open folder', dir_reset: 'Reset to default',
      dir_hint: 'Generated lessons, plans and worksheets go straight into this folder — no save dialog.',
      sec_about: 'About', about_title: 'Coursework Studio v1.0.0',
      about_line: 'Lessons you generate are your own files. Your API key stays on this machine and is never written to disk.',
      done: 'Done',
      onb_title: 'Welcome to Coursework Studio', onb_sub: 'Three steps to an interactive lesson',
      onb_1t: 'Connect a model', onb_1d: 'Add an endpoint and key so the tool has a brain. You can look around first.',
      onb_2t: 'Describe the lesson', onb_2d: 'Subject, grade, length and key point — the more specific, the better.',
      onb_3t: 'Confirm in four steps', onb_3d: 'Knowledge draft → design → preview. You approve each step.',
      onb_cfg: 'Set up model', onb_skip: 'Skip for now',
      onb_foot: 'You can change this anytime under Settings.',
      only_desktop: 'Desktop app only', saved: 'Saved'
    }
  };

  function t(k) {
    var pack = I18N[CFG.lang] || I18N.zh;
    return (pack[k] !== undefined ? pack[k] : (I18N.zh[k] !== undefined ? I18N.zh[k] : k));
  }

  /* ---------------- 设置读写 ---------------- */
  function loadSettings() {
    var raw = null;
    if (D && D.getSettings) {
      try { raw = D.getSettings(); } catch (e) { raw = null; }
    }
    if (!raw) {
      try { raw = JSON.parse(localStorage.getItem(LSKEY) || 'null'); } catch (e) { raw = null; }
    }
    if (raw && typeof raw === 'object') {
      if (raw.theme) CFG.theme = raw.theme;
      if (raw.lang) CFG.lang = raw.lang;
      if (typeof raw.saveDir === 'string') CFG.saveDir = raw.saveDir;
      if (raw.onboarded) CFG.onboarded = !!raw.onboarded;
    }
  }

  function saveSettings(patch) {
    if (patch) for (var k in patch) if (patch.hasOwnProperty(k)) CFG[k] = patch[k];
    var plain = { theme: CFG.theme, lang: CFG.lang, saveDir: CFG.saveDir, onboarded: CFG.onboarded };
    if (D && D.setSettings) {
      try { D.setSettings(plain); } catch (e) { /* ignore */ }
    }
    try { localStorage.setItem(LSKEY, JSON.stringify(plain)); } catch (e) { /* ignore */ }
  }

  /* ---------------- 主题 ---------------- */
  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function applyTheme() {
    var dark = CFG.theme === 'dark' || (CFG.theme === 'system' && mq && mq.matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  }

  if (mq && mq.addEventListener) mq.addEventListener('change', function () { if (CFG.theme === 'system') applyTheme(); });

  /* ---------------- 联网状态 ---------------- */
  var netEl = null;

  function paintNet(state) {
    if (!netEl) return;
    netEl.classList.remove('ok', 'bad', 'wait');
    var txt = netEl.querySelector('.dz-net-txt');
    if (state === 'ok') { netEl.classList.add('ok'); txt.textContent = t('net_on'); }
    else if (state === 'bad') { netEl.classList.add('bad'); txt.textContent = t('net_off'); }
    else { netEl.classList.add('wait'); txt.textContent = t('net_check'); }
  }

  function checkNet() {
    paintNet('wait');
    if (!navigator.onLine) { paintNet('bad'); return; }
    var ctrl = null, timer = null;
    try { ctrl = new AbortController(); } catch (e) { ctrl = null; }
    try {
      timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 5000);
      fetch('https://www.baidu.com/favicon.ico?_=' + Date.now(), {
        mode: 'no-cors', cache: 'no-store', signal: ctrl ? ctrl.signal : undefined
      }).then(function () {
        clearTimeout(timer); paintNet('ok');
      }).catch(function () {
        clearTimeout(timer); paintNet('bad');
      });
    } catch (e) {
      paintNet(navigator.onLine ? 'ok' : 'bad');
    }
  }

  function mountNet() {
    var actions = document.querySelector('.topbar-actions');
    if (!actions || document.getElementById('dzNet')) return;
    netEl = document.createElement('span');
    netEl.className = 'chip dz-net wait';
    netEl.id = 'dzNet';
    netEl.title = t('net_tip');
    netEl.innerHTML = '<span class="dot"></span><span class="dz-net-txt">' + t('net_check') + '</span>';
    netEl.addEventListener('click', checkNet);
    actions.insertBefore(netEl, actions.firstChild);
    window.addEventListener('online', checkNet);
    window.addEventListener('offline', function () { paintNet('bad'); });
    checkNet();
    setInterval(checkNet, 45000);
  }

  /* ---------------- 模型名 ---------------- */
  function currentModel() {
    try {
      var c = JSON.parse(localStorage.getItem('kejian.cfg.v1') || '{}');
      return (c && c.model) ? String(c.model) : '';
    } catch (e) { return ''; }
  }

  function refreshModelName() {
    var el = document.getElementById('dzModelName');
    if (!el) return;
    var m = currentModel();
    el.textContent = m || t('model_none');
  }

  /* ---------------- 设置面板 ---------------- */
  function buildSettings() {
    if (document.getElementById('dzMaskSet')) return;
    var wrap = document.createElement('div');
    wrap.className = 'mask';
    wrap.id = 'dzMaskSet';
    wrap.style.zIndex = '90';
    wrap.innerHTML =
      '<div class="modal" style="width:min(680px,100%)">' +
        '<div class="modal-h">' +
          '<div><h3 data-i18n="set_title"></h3><p data-i18n="set_sub"></p></div>' +
          '<button class="iconbtn" id="dzSetClose" aria-label="close">✕</button>' +
        '</div>' +

        '<div class="dz-sec">' +
          '<div class="dz-sec-t" data-i18n="sec_theme"></div>' +
          '<div class="dz-seg" id="dzTheme">' +
            '<button data-v="light" data-i18n="theme_light"></button>' +
            '<button data-v="dark" data-i18n="theme_dark"></button>' +
            '<button data-v="system" data-i18n="theme_system"></button>' +
          '</div>' +
        '</div>' +

        '<div class="dz-sec">' +
          '<div class="dz-sec-t" data-i18n="sec_lang"></div>' +
          '<div class="dz-seg" id="dzLang">' +
            '<button data-v="zh">中文</button>' +
            '<button data-v="en">English</button>' +
          '</div>' +
          '<p class="dz-hint" data-i18n="lang_hint"></p>' +
        '</div>' +

        '<div class="dz-sec">' +
          '<div class="dz-sec-t" data-i18n="sec_model"></div>' +
          '<div class="dz-row">' +
            '<span class="dz-val" id="dzModelName"></span>' +
            '<button class="btn ghost sm" id="dzOpenModel" data-i18n="model_open"></button>' +
          '</div>' +
        '</div>' +

        '<div class="dz-sec">' +
          '<div class="dz-sec-t" data-i18n="sec_dir"></div>' +
          '<div class="dz-row"><span class="dz-val" id="dzSaveDir"></span></div>' +
          '<div class="dz-row">' +
            '<button class="btn ghost sm" id="dzPickDir" data-i18n="dir_pick"></button>' +
            '<button class="btn ghost sm" id="dzOpenDir" data-i18n="dir_open"></button>' +
            '<button class="btn ghost sm" id="dzResetDir" data-i18n="dir_reset"></button>' +
          '</div>' +
          '<p class="dz-hint" data-i18n="dir_hint"></p>' +
        '</div>' +

        '<div class="dz-sec">' +
          '<div class="dz-sec-t" data-i18n="sec_about"></div>' +
          '<p class="dz-hint" style="font-size:12.5px;color:var(--ink)" data-i18n="about_title"></p>' +
          '<p class="dz-hint" data-i18n="about_line"></p>' +
        '</div>' +

        '<div class="modal-actions">' +
          '<button class="btn" id="dzSetDone" data-i18n="done"></button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(wrap);

    // 主题
    wrap.querySelector('#dzTheme').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      CFG.theme = b.getAttribute('data-v');
      applyTheme(); saveSettings(); paintSeg();
    });

    // 语言
    wrap.querySelector('#dzLang').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      CFG.lang = b.getAttribute('data-v');
      document.documentElement.setAttribute('lang', CFG.lang === 'en' ? 'en' : 'zh-CN');
      saveSettings(); renderTexts(); paintSeg();
      if (netEl) paintNet(netEl.classList.contains('bad') ? 'bad' : (netEl.classList.contains('ok') ? 'ok' : 'wait'));
      refreshModelName(); refreshDir();
      var body = document.querySelector('#dzMaskSet .modal');
      if (body) { /* 文案已在 renderTexts 中统一刷新 */ }
    });

    // 模型
    wrap.querySelector('#dzOpenModel').addEventListener('click', function () {
      closeAll();
      var b = document.getElementById('btnSettings');
      if (b) b.click();
      setTimeout(refreshModelName, 400);
    });

    // 保存目录
    wrap.querySelector('#dzPickDir').addEventListener('click', function () {
      if (!D || !D.pickFolder) { toastMini(t('only_desktop')); return; }
      D.pickFolder().then(function (p) {
        if (!p) return;
        CFG.saveDir = p; saveSettings(); refreshDir(); toastMini(t('saved'));
      }).catch(function () { });
    });
    wrap.querySelector('#dzOpenDir').addEventListener('click', function () {
      if (!D || !D.openPath) { toastMini(t('only_desktop')); return; }
      D.openPath(CFG.saveDir || '');
    });
    wrap.querySelector('#dzResetDir').addEventListener('click', function () {
      CFG.saveDir = ''; saveSettings(); refreshDir(); toastMini(t('saved'));
    });

    // 关闭
    wrap.querySelector('#dzSetClose').addEventListener('click', closeAll);
    wrap.querySelector('#dzSetDone').addEventListener('click', closeAll);
    wrap.addEventListener('click', function (e) { if (e.target === wrap) closeAll(); });
  }

  function paintSeg() {
    var th = document.getElementById('dzTheme');
    if (th) [].forEach.call(th.children, function (b) {
      b.classList.toggle('on', b.getAttribute('data-v') === CFG.theme);
    });
    var lg = document.getElementById('dzLang');
    if (lg) [].forEach.call(lg.children, function (b) {
      b.classList.toggle('on', b.getAttribute('data-v') === CFG.lang);
    });
  }

  function refreshDir() {
    var el = document.getElementById('dzSaveDir');
    if (!el) return;
    el.textContent = CFG.saveDir || t('dir_default');
  }

  function renderTexts() {
    var nodes = document.querySelectorAll('[data-i18n]');
    [].forEach.call(nodes, function (n) {
      var k = n.getAttribute('data-i18n');
      if (k) n.textContent = t(k);
    });
    var btn = document.getElementById('dzBtnSet');
    if (btn) btn.innerHTML = '⚙ ' + t('settings');
    if (netEl) netEl.title = t('net_tip');
  }

  function openSettings() {
    buildSettings();
    paintSeg(); refreshModelName(); refreshDir(); renderTexts();
    var m = document.getElementById('dzMaskSet');
    if (m) m.classList.add('on');
  }

  function closeAll() {
    var ids = ['dzMaskSet', 'dzMaskOnb'];
    ids.forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.classList.remove('on');
    });
    var m = document.getElementById('dzMaskSet');
    if (m) m.classList.remove('on');
  }

  /* ---------------- 轻提示 ---------------- */
  function toastMini(msg) {
    var t0 = document.getElementById('toast');
    if (t0) { t0.textContent = msg; t0.className = 'on'; setTimeout(function () { t0.className = ''; }, 1800); return; }
    var d = document.createElement('div');
    d.textContent = msg;
    d.style.cssText = 'position:fixed;left:50%;bottom:36px;transform:translateX(-50%);background:rgba(30,28,24,.92);' +
      'color:#F8F2E1;padding:9px 16px;border-radius:10px;font-size:13px;z-index:200;';
    document.body.appendChild(d);
    setTimeout(function () { d.remove(); }, 1800);
  }

  /* ---------------- 设置按钮 ---------------- */
  function mountSettingsButton() {
    var actions = document.querySelector('.topbar-actions');
    if (!actions || document.getElementById('dzBtnSet')) return;
    var b = document.createElement('button');
    b.className = 'btn ghost sm';
    b.id = 'dzBtnSet';
    b.innerHTML = '⚙ ' + t('settings');
    b.addEventListener('click', openSettings);
    actions.appendChild(b);
  }

  /* ---------------- 首次引导 ---------------- */
  function buildOnboarding() {
    if (document.getElementById('dzMaskOnb')) return;
    var wrap = document.createElement('div');
    wrap.className = 'mask';
    wrap.id = 'dzMaskOnb';
    wrap.style.zIndex = '100';
    wrap.innerHTML =
      '<div class="modal dz-onb">' +
        '<div class="dz-onb-h">' +
          '<div class="dz-onb-icon">✦</div>' +
          '<h3 data-i18n="onb_title"></h3>' +
          '<p data-i18n="onb_sub"></p>' +
        '</div>' +
        '<ol class="dz-steps">' +
          '<li><b>1</b><div><strong data-i18n="onb_1t"></strong><span data-i18n="onb_1d"></span></div></li>' +
          '<li><b>2</b><div><strong data-i18n="onb_2t"></strong><span data-i18n="onb_2d"></span></div></li>' +
          '<li><b>3</b><div><strong data-i18n="onb_3t"></strong><span data-i18n="onb_3d"></span></div></li>' +
        '</ol>' +
        '<div class="dz-onb-actions">' +
          '<button class="btn" id="dzOnbCfg" data-i18n="onb_cfg"></button>' +
          '<button class="btn ghost" id="dzOnbSkip" data-i18n="onb_skip"></button>' +
        '</div>' +
        '<p class="dz-hint" style="text-align:center" data-i18n="onb_foot"></p>' +
      '</div>';
    document.body.appendChild(wrap);
    renderTexts();

    wrap.querySelector('#dzOnbCfg').addEventListener('click', function () {
      saveSettings({ onboarded: true });
      wrap.classList.remove('on');
      var b = document.getElementById('btnSettings');
      if (b) b.click();
    });
    wrap.querySelector('#dzOnbSkip').addEventListener('click', function () {
      saveSettings({ onboarded: true });
      wrap.classList.remove('on');
    });
  }

  function maybeOnboard() {
    if (CFG.onboarded) return;
    buildOnboarding();
    var m = document.getElementById('dzMaskOnb');
    if (m) m.classList.add('on');
  }

  /* ---------------- 启动 ---------------- */
  function init() {
    loadSettings();
    // 调试/预览用：?dz-theme=light|dark  ?dz-lang=zh|en  ?dz-onb=1 强制显示引导
    try {
      var qp = new URLSearchParams(location.search);
      if (qp.get('dz-theme')) CFG.theme = qp.get('dz-theme');
      if (qp.get('dz-lang')) CFG.lang = qp.get('dz-lang');
      if (qp.get('dz-onb') === '1') CFG.onboarded = false;
    } catch (e) { /* ignore */ }
    applyTheme();
    document.documentElement.setAttribute('lang', CFG.lang === 'en' ? 'en' : 'zh-CN');
    mountNet();
    mountSettingsButton();
    buildSettings();
    renderTexts();
    refreshModelName();
    maybeOnboard();
    try {
      var qp2 = new URLSearchParams(location.search);
      if (qp2.get('dz-open') === 'settings') { var m = document.getElementById('dzMaskOnb'); if (m) m.classList.remove('on'); openSettings(); }
    } catch (e) { /* ignore */ }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // 供外部（如需）调用
  window.kejianDesktopUI = { openSettings: openSettings, checkNet: checkNet };
})();