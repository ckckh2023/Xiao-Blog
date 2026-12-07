/* ============================================================
   common.js - 全局共享逻辑
   各页面专属逻辑请见各 JS 文件
   ============================================================ */

(function (global) {
  "use strict";

  /* ---------- 全局常量 ---------- */
  const GITHUB_USER = "ckckh2023";
  const GITHUB_AVATAR = "/assets/icons/head.jpg";
  const GITHUB_HOME = "https://github.com/" + GITHUB_USER;
  const GITHUB_API = "/api/github/users/" + GITHUB_USER;
  const GITEE_HOME = "https://gitee.com/" + GITHUB_USER;
  const GITCODE_HOME = "https://gitcode.com/" + GITHUB_USER;

  /* 根路径 */
  function root() { return "/"; }
  global.root = root;

  /* ---------- 工具函数 ---------- */
  function Utils() {}
  Utils.prototype.el = function (tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === "class") node.className = attrs[k];
        else if (k === "html") node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === "on" && typeof attrs[k] === "function") node.addEventListener(k.slice(2).toLowerCase(), attrs[k]);
        else node.setAttribute(k, attrs[k]);
      });
    }
    if (children) {
      (Array.isArray(children) ? children : [children]).forEach(function (c) {
        if (c == null) return;
        node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
      });
    }
    return node;
  };
  Utils.prototype.fetchJSON = function (url, options) {
    return fetch(url, options).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status + " @ " + url);
      return r.json();
    });
  };
  Utils.prototype.escapeHTML = function (s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  };
  const utils = new Utils();
  global.Utils = utils;

  /* ---------- localStorage 缓存 ----------
     配合 GitHub REST API 的 ETag 条件请求；
     数据未变化时返回 304，变化时返回 200 并更新缓存；
     缓存仅在离线 / 限流 / 接口报错时作为兜底。 */
  const CACHE_PREFIX = "gh_cache:";

  function cacheRead(key) {
    try {
      const raw = localStorage.getItem(CACHE_PREFIX + key);
      if (!raw) return undefined;
      const obj = JSON.parse(raw);
      return (obj && typeof obj === "object" && "d" in obj) ? obj : undefined;
    }
    catch (e) { return undefined; }
  }
  function cacheWrite(key, entry) {
    try {
      localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(entry));
    }
    catch (e) {}
  }
  function cacheClear() {
    try {
      Object.keys(localStorage).forEach(function (k) {
        if (k.indexOf(CACHE_PREFIX) === 0) localStorage.removeItem(k);
      });
    }
    catch (e) {}
  }
  global.cacheClear = cacheClear;

  /* ---------- 公告条 ----------
     showNotice(message, options)：在顶栏下方弹出公告
       message:  公告文本
       options.level       公告类型，默认 "warn"
       options.closable    是否显示红色 X 关闭按钮，默认 true
       options.autoHide    自动关闭毫秒数，0 = 不自动关闭
       options.onClose     关闭时回调
       options.link        点击公告文本跳转的 URL，默认不启用
       options.linkTarget  跳转 target，默认 "_blank"；为 "_blank" 时自动加 rel="noopener noreferrer"
       options.onLinkClick 点击公告链接时回调
     返回关闭函数；后续其他场景可直接复用该接口。 */
  function showNotice(message, options) {
    const body = document.body;
    if (!body || !message) return function () {};
    const opts = Object.assign({ level: "info", closable: true, autoHide: 0, linkTarget: "_blank" }, options || {});

    const bar = utils.el("div", { class: "notice-bar notice-bar-" + opts.level, role: "alert" });
    /* 公告文本：有 link 时用 <a> 支持点击跳转；无 link 时用 <span> 保持原样 */
    if (opts.link) {
      const linkAttrs = { class: "notice-text notice-text-link", href: opts.link, target: opts.linkTarget };
      if (opts.linkTarget === "_blank") linkAttrs.rel = "noopener noreferrer";
      if (typeof opts.onLinkClick === "function") {
        linkAttrs.onclick = function () { opts.onLinkClick(); };
      }
      bar.appendChild(utils.el("a", linkAttrs, message));
    }
    else bar.appendChild(utils.el("span", { class: "notice-text" }, message));

    let closed = false;
    const close = function () {
      if (closed) return;
      closed = true;
      bar.remove();
      syncNavHeight();
      if (typeof opts.onClose === "function") opts.onClose();
    };
    if (opts.closable) {
      bar.appendChild(utils.el("button", {
        type: "button",
        class: "notice-close",
        "aria-label": "关闭公告",
        onclick: close
      }, "✕"));
    }
    if (opts.autoHide > 0) setTimeout(close, opts.autoHide);

    const header = document.getElementById("site-nav");
    if (header && header.classList && header.classList.contains("site-nav")) header.appendChild(bar);
    else if (header && header.parentNode) header.insertAdjacentElement("afterend", bar);
    else body.insertBefore(bar, body.firstChild);
    syncNavHeight();
    return close;
  }
  global.showNotice = showNotice;

  /* ---------- 顶栏高度同步 ---------- */
  function syncNavHeight() {
    const header = document.getElementById("site-nav");
    if (!header) return;
    const h = header.offsetHeight;
    if (h > 0) document.documentElement.style.setProperty("--nav-h", h + "px");
  }

  /* 监听顶栏尺寸变化 */
  function watchNavHeight() {
    syncNavHeight();
    const header = document.getElementById("site-nav");
    if (!header) return;
    if (window.ResizeObserver) {
      if (watchNavHeight._ro) watchNavHeight._ro.disconnect();
      watchNavHeight._ro = new ResizeObserver(function () { syncNavHeight(); });
      watchNavHeight._ro.observe(header);
    }
    if (!watchNavHeight._bound) {
      watchNavHeight._bound = true;
      window.addEventListener("resize", syncNavHeight);
      window.addEventListener("load", syncNavHeight);
    }
  }
  global.syncNavHeight = syncNavHeight;
  global.watchNavHeight = watchNavHeight;


  /* ---------- 站主生日公告 ---------- */
  const BIRTHDAY_MONTH = 10;
  const BIRTHDAY_DAY = 4;
  const BIRTHDAY_DISMISS_KEY = "birthday_notice_dismissed";

  function birthdayDismissed(stamp) {
    try { return localStorage.getItem(BIRTHDAY_DISMISS_KEY) === stamp; }
    catch (e) { return false; }
  }
  function dismissBirthdayNotice(stamp) {
    try { localStorage.setItem(BIRTHDAY_DISMISS_KEY, stamp); } catch (e) {}
  }

  function maybeShowBirthdayNotice() {
    const now = new Date();
    if (now.getMonth() + 1 !== BIRTHDAY_MONTH || now.getDate() !== BIRTHDAY_DAY) return;
    const stamp = now.getFullYear() + "-" + BIRTHDAY_MONTH + "-" + BIRTHDAY_DAY;
    if (birthdayDismissed(stamp)) return;
    const dismiss = function () { dismissBirthdayNotice(stamp); };
    showNotice("🎂 今天是站主的生日！感谢你参观本站，如果愿意可以去留言板留下你的祝福！", {
      level: "birthday",
      link: root() + "guestbook/",
      linkTarget: "_self",
      onClose: dismiss,
      onLinkClick: dismiss
    });
  }
  global.maybeShowBirthdayNotice = maybeShowBirthdayNotice;

  /* ---------- 放弃 Clarity 采集公告---------- */
  const CLARITY_ABANDON_START = "2026-10-31";
  const CLARITY_ABANDON_END   = "2026-11-07";
  const CLARITY_ABANDON_DISMISS_KEY = "clarity_abandon_notice_dismissed";

  function clarityAbandonDismissed(stamp) {
    try { return localStorage.getItem(CLARITY_ABANDON_DISMISS_KEY) === stamp; }
    catch (e) { return false; }
  }
  function dismissClarityAbandonNotice(stamp) {
    try { localStorage.setItem(CLARITY_ABANDON_DISMISS_KEY, stamp); } catch (e) {}
  }

  function maybeShowClarityAbandonNotice() {
    const now = new Date();
    const start = new Date(CLARITY_ABANDON_START + "T00:00:00+08:00");
    const end   = new Date(CLARITY_ABANDON_END   + "T23:59:59+08:00");
    if (now < start || now > end) return;
    const stamp = CLARITY_ABANDON_START + "_" + CLARITY_ABANDON_END;
    if (clarityAbandonDismissed(stamp)) return;
    const dismiss = function () { dismissClarityAbandonNotice(stamp); };
    showNotice("站主已放弃使用 Microsoft Clarity 采集匿名会话热力图与点击数据，原因是部署流程极度麻烦且存在数据隐私风险。", {
      level: "info",
      link: root() + "about/",
      linkTarget: "_self",
      onClose: dismiss,
      onLinkClick: dismiss
    });
  }
  global.maybeShowClarityAbandonNotice = maybeShowClarityAbandonNotice;

  /* 带 ETag 条件请求的 GitHub API 获取
     有缓存时带 If-None-Match 重新校验；
     304 复用缓存并刷新时间戳；
     200 更新缓存并记录新 ETag；
     离线 / 限流 / 报错时回退缓存 */
  function fetchGitHubJSON(url, key, extraHeaders) {
    const entry = cacheRead(key);
    const headers = {};
    if (extraHeaders) Object.assign(headers, extraHeaders);
    if (entry && entry.etag) headers["If-None-Match"] = entry.etag;
    return fetch(url, { headers: headers }).then(function (r) {
      if (r.status === 304 && entry) {
        cacheWrite(key, { t: Date.now(), etag: entry.etag, d: entry.d });
        return entry.d;
      }
      if (!r.ok) {
        const err = new Error("HTTP " + r.status + " @ " + url);
        err.status = r.status;
        throw err;
      }
      return r.json().then(function (json) {
        cacheWrite(key, { t: Date.now(), etag: r.headers.get("ETag") || null, d: json });
        return json;
      });
    }).catch(function (err) {
      if (entry) {
        console.warn("[gh-api] 请求失败，回退缓存 " + key + "：", err);
        return entry.d;
      }
      throw err;
    });
  }
  global.fetchGitHubJSON = fetchGitHubJSON;

  /* 暴露常量给子模块 */
  global.GITHUB_USER = GITHUB_USER;
  global.GITHUB_AVATAR = GITHUB_AVATAR;
  global.GITHUB_HOME = GITHUB_HOME;
  global.GITHUB_API = GITHUB_API;
  global.GITEE_HOME = GITEE_HOME;

  /* ---------- 主题切换 ---------- */
  const THEME_MODE_KEY = "theme-mode";
  const THEME_LEGACY_KEYS = ["theme", "theme-ts"];

  function getThemeMode() {
    try {
      const m = localStorage.getItem(THEME_MODE_KEY);
      if (m === "auto" || m === "light" || m === "dark") return m;
      let hasLegacy = false;
      for (let i = 0; i < THEME_LEGACY_KEYS.length; i++) {
        if (localStorage.getItem(THEME_LEGACY_KEYS[i]) !== null) { hasLegacy = true; break; }
      }
      if (hasLegacy) {
        for (let j = 0; j < THEME_LEGACY_KEYS.length; j++) localStorage.removeItem(THEME_LEGACY_KEYS[j]);
        localStorage.setItem(THEME_MODE_KEY, "auto");
      }
      return "auto";
    } catch (e) { return "auto"; }
  }
  function setThemeMode(m) {
    try { localStorage.setItem(THEME_MODE_KEY, m); } catch (e) {}
  }
  function systemThemeNow() {
    return (window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches)
      ? "dark" : "light";
  }
  function resolveTheme(mode) {
    if (mode === "light") return "light";
    if (mode === "dark") return "dark";
    return systemThemeNow();
  }
  function applyThemeMode(mode) {
    const root = document.documentElement;
    root.setAttribute("data-theme-mode", mode);
    root.setAttribute("data-theme", resolveTheme(mode));
  }
  function registerSystemThemeListener() {
    if (registerSystemThemeListener._done) return;
    registerSystemThemeListener._done = true;
    if (!window.matchMedia) return;
    const mql = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = function (e) {
      if (getThemeMode() !== "auto") return;
      document.documentElement.setAttribute("data-theme", e.matches ? "dark" : "light");
    };
    if (mql.addEventListener) mql.addEventListener("change", onChange);
    else if (mql.addListener) mql.addListener(onChange);
  }
  function initTheme() {
    applyThemeMode(getThemeMode());
    registerSystemThemeListener();
  }
  initTheme();

  /* ---------- 导航栏渲染 ---------- */
  const NAV_ITEMS = [
    { label: "首页", href: root(), match: /^\/(index\.html)?$/ },
    { label: "项目", href: root() + "repo/", match: /^\/repo\// },
    { label: "文档", href: root() + "docs/", match: /^\/docs\//, more: true },
    { label: "好友", href: root() + "friend/", match: /^\/friend\//, more: true },
    { label: "分享", href: root() + "share/", match: /^\/share\//, more: true },
    { label: "留言", href: root() + "guestbook/", match: /^\/guestbook\//, more: true },
    { label: "关于", href: root() + "about/", match: /^\/about\//, more: true }
  ];

  const GITHUB_ICON_SVG =
    '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">' +
    '<path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 ' +
    '0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-' +
    '.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-' +
    '1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 ' +
    '.67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.03 2.2-.82 2.2-' +
    '.82.44 1.1.16 1.92.08 2.12.51.56.82 1.28.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.' +
    '54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-' +
    '4.42-3.58-8-8-8z"/></svg>';

  const GITEE_ICON_SVG =
    '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
    '<path d="M11.984 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.016 0zm6.09 5.333c.328 0 ' +
    '.593.266.592.593v1.482a.594.594 0 0 1-.593.592H9.777c-.982 0-1.778.796-1.778 1.778v5.63c0 .327.266.592.593.592h5.63c.982 0 1.778-.796 1.778-1.778v-.296a.593.593 0 0 0-.592-.593h-4.15a.592.592 0 0 1-.592-.592v-1.482a.593.593 0 0 1 .593-.592h6.815c.327 0 .593.265.593.592v3.408a4 4 0 0 1-4 4H5.926a.593.593 0 0 1-.593-.593V9.778a4.444 4.444 0 0 1 4.445-4.444h8.296Z"/></svg>';

  const GITCODE_ICON_SVG =
    '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
    '<path d="m15.585 4.586l.486-.274q.032.17.06.303c.032.158.06.289.072.418c.103 1.118.665 1.941 1.462 2.127c1.165.27 2.264-.177 2.856-1.164c.711-1.184.403-2.634-.808-3.507C16.346.061 12.647-.609 8.663.56C.072 3.095-2.867 13.65 3.23 20.122c2.608 2.769 5.92 3.964 9.68 3.873c4.817-.113 8.285-2.513 10.5-6.674c1.57-2.952-.137-6.178-3.405-6.849a21 21 0 0 0-5.675-.362a4.8 4.8 0 0 0-1.805.548c-.625.325-.805.998-.735 1.666c.065.608.531.972 1.086 1.064c1.118.175 2.25.277 3.378.37c.327.027.657.03.986.033c.473.005.944.01 1.405.086c1.314.217 1.766 1.284 1.09 2.425a4.7 4.7 0 0 1-.577.766a6.55 6.55 0 0 1-3.318 1.964c-2.333.57-4.669.603-6.99-.13c-2.645-.835-4.221-2.777-4.277-5.392A9.1 9.1 0 0 1 5.76 8.907c.36-.654.558-1.327.503-2.067a26 26 0 0 1-.05-.972l-.025-.565q.401.084.792.212c1.011.406 2.007.592 3.102.294a5.6 5.6 0 0 1 1.902-.122a4.76 4.76 0 0 0 2.921-.714c.218-.128.439-.251.681-.387"/></svg>';

  function platformIconSVG(url) {
    const u = String(url || "").toLowerCase();
    if (u.indexOf("github.com") !== -1) return GITHUB_ICON_SVG;
    if (u.indexOf("gitee.com") !== -1) return GITEE_ICON_SVG;
    if (u.indexOf("gitcode.com") !== -1) return GITCODE_ICON_SVG;
    return "";
  }
  global.platformIconSVG = platformIconSVG;

  const AUTO_SVG =
    '<svg class="icon-auto" viewBox="0 0 1024 1024" fill="currentColor" aria-hidden="true">' +
    '<path d="M513 64.8c-38.2 0-75.3 4.8-110.6 13.8-2.1 0.5-4.3 1.1-6.4 1.7-8.3 2.2-16.5 4.7-24.6 7.4-1 0.3-2 0.7-3.1 1-4.7 1.6-9.5 3.3-14.1 5.1-1.7 0.6-3.4 1.3-5.1 2-11.8 4.7-23.4 9.8-34.8 15.5l-4.8 2.4c-17.7 9.1-34.7 19.2-50.9 30.5-1.5 1-2.9 2.1-4.4 3.1-14.6 10.4-28.6 21.6-41.8 33.7l-3.9 3.6c-9.2 8.5-18 17.4-26.4 26.7-1.2 1.3-2.4 2.7-3.6 4C108.5 294.1 66 398 66 511.8c0 246.9 200.1 447 447 447s447-200.1 447-447-200.1-447-447-447zM778.2 777c-34.5 34.5-74.6 61.5-119.2 80.4-45.7 19.3-94.2 29.2-144.3 29.4v-750c50.1 0.2 98.6 10.1 144.3 29.4 44.7 18.9 84.8 45.9 119.2 80.4 34.5 34.5 61.5 74.6 80.4 119.2 19.5 46.2 29.4 95.3 29.4 146s-9.9 99.8-29.4 146c-18.9 44.6-45.9 84.7-80.4 119.2z"/></svg>';

  const SUN_SVG =
    '<svg class="icon-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" ' +
    'cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" ' +
    'y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" ' +
    'x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" ' +
    'x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" ' +
    'y1="5.64" x2="19.78" y2="4.22"/></svg>';
  const MOON_SVG =
    '<svg class="icon-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 ' +
    '12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';

  const MORE_SVG =
    '<svg viewBox="0 0 16 16" width="18" height="18" fill="currentColor" aria-hidden="true">' +
    '<circle cx="3" cy="8" r="1.5"/><circle cx="8" cy="8" r="1.5"/>' +
    '<circle cx="13" cy="8" r="1.5"/></svg>';

  function buildNavHTML() {
    const items = NAV_ITEMS.map(function (it) {
      const moreAttr = it.more ? ' data-more="true"' : "";
      return '<a class="nav-item" href="' + it.href + '" data-href="' + it.href + '"' + moreAttr + '>' +
        utils.escapeHTML(it.label) + "</a>";
    }).join("");

    /* 移动端三点菜单 */
    const panelLinks = NAV_ITEMS.filter(function (it) { return it.more; }).map(function (it) {
      return '<a class="nav-more-link" href="' + it.href + '" data-href="' + it.href + '" role="menuitem">' +
        utils.escapeHTML(it.label) + "</a>";
    }).join("");

    return (
      '<div class="nav-inner">' +
        '<img class="nav-avatar" src="' + GITHUB_AVATAR + '" alt="avatar" ' +
          'onerror="this.style.visibility=\'hidden\'">' +
        '<a class="nav-id" href="' + GITHUB_HOME + '" target="_blank" rel="noopener">' +
          GITHUB_USER + "</a>" +
        '<nav class="nav-items">' + items + "</nav>" +
        '<button class="nav-more" type="button" aria-label="更多导航" aria-expanded="false">' +
          MORE_SVG + "</button>" +
        '<div class="nav-more-panel" role="menu" aria-hidden="true">' + panelLinks + "</div>" +
        '<div class="nav-spacer"></div>' +
        '<div class="nav-right">' +
          '<a class="github-link" href="' + GITHUB_HOME + '" target="_blank" rel="noopener">' +
            GITHUB_ICON_SVG + "<span>GitHub</span></a>" +
          '<a class="github-link gitee-link" href="' + GITEE_HOME + '" target="_blank" rel="noopener">' +
            GITEE_ICON_SVG + "<span>Gitee</span></a>" +
          '<a class="github-link gitcode-link" href="' + GITCODE_HOME + '" target="_blank" rel="noopener">' +
            GITCODE_ICON_SVG + "<span>GitCode</span></a>" +
          '<button class="theme-toggle" type="button" aria-label="切换主题" aria-expanded="false">' +
            AUTO_SVG + SUN_SVG + MOON_SVG + "</button>" +
          '<div class="theme-menu-panel" role="menu" aria-hidden="true">' +
            '<button class="theme-menu-link" type="button" role="menuitem" data-mode="auto">' + AUTO_SVG + "<span>跟随系统</span></button>" +
            '<button class="theme-menu-link" type="button" role="menuitem" data-mode="light">' + SUN_SVG + "<span>亮色模式</span></button>" +
            '<button class="theme-menu-link" type="button" role="menuitem" data-mode="dark">' + MOON_SVG + "<span>暗色模式</span></button>" +
          "</div>" +
        "</div>" +
      "</div>"
    );
  }

  /* initNav 函数可根据 pathname 高亮当前导航项 */
  function initNav() {
    const path = window.location.pathname;
    const links = document.querySelectorAll(".site-nav .nav-item");
    let matched = false;
    links.forEach(function (a) {
      const href = a.getAttribute("data-href");
      const item = NAV_ITEMS.filter(function (it) { return it.href === href; })[0];
      if (!item) return;
      if (item.match.test(path)) {
        a.classList.add("active");
        matched = true;
      }
    });
    /* 三点菜单面板内的链接同步高亮 */
    document.querySelectorAll(".site-nav .nav-more-link").forEach(function (a) {
      const href = a.getAttribute("data-href");
      const item = NAV_ITEMS.filter(function (it) { return it.href === href; })[0];
      if (item && item.match.test(path)) a.classList.add("active");
    });
    if (!matched && /^\/(index\.html)?$/.test(path)) {
      const home = document.querySelector('.site-nav .nav-item[data-href="' + root() + '"]');
      if (home) home.classList.add("active");
    }
  }

  /* mountNav 函数可渲染导航到 #site-nav 占位元素，并绑定事件 */
  function mountNav() {
    const holder = document.getElementById("site-nav");
    if (!holder) return;
    holder.className = "site-nav";
    holder.innerHTML = buildNavHTML();
    initThemeMenu(holder);
    initNav();
    initMoreMenu(holder);
  }

  /* initMoreMenu 函数控制移动端三点菜单的展开关闭 */
  function initMoreMenu(holder) {
    const btn = holder.querySelector(".nav-more");
    const panel = holder.querySelector(".nav-more-panel");
    if (!btn || !panel) return;

    function close() {
      panel.classList.remove("open");
      panel.setAttribute("aria-hidden", "true");
      btn.setAttribute("aria-expanded", "false");
    }
    function open() {
      panel.style.left = (btn.offsetLeft + btn.offsetWidth / 2) + "px";
      panel.classList.add("open");
      panel.setAttribute("aria-hidden", "false");
      btn.setAttribute("aria-expanded", "true");
    }

    btn.addEventListener("click", function (e) {
      e.stopPropagation();
      if (panel.classList.contains("open")) close(); else open();
    });
    panel.addEventListener("click", close);
    document.addEventListener("click", function (e) {
      if (!panel.classList.contains("open")) return;
      if (e.target === btn || btn.contains(e.target)) return;
      if (e.target === panel || panel.contains(e.target)) return;
      close();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") close();
    });
  }

  /* initThemeMenu 函数控制主题菜单的展开关闭与选项切换 */
  function initThemeMenu(holder) {
    const btn = holder.querySelector(".theme-toggle");
    const panel = holder.querySelector(".theme-menu-panel");
    if (!btn || !panel) return;

    function syncActive() {
      const mode = getThemeMode();
      panel.querySelectorAll(".theme-menu-link").forEach(function (link) {
        link.classList.toggle("active", link.getAttribute("data-mode") === mode);
      });
    }
    syncActive();

    function close() {
      panel.classList.remove("open");
      panel.setAttribute("aria-hidden", "true");
      btn.setAttribute("aria-expanded", "false");
    }
    function open() {
      panel.style.left = "auto";
      panel.style.right = (holder.offsetWidth - (btn.offsetLeft + btn.offsetWidth)) + "px";
      panel.classList.add("open");
      panel.setAttribute("aria-hidden", "false");
      btn.setAttribute("aria-expanded", "true");
    }

    btn.addEventListener("click", function (e) {
      e.stopPropagation();
      if (panel.classList.contains("open")) close(); else open();
    });
    panel.addEventListener("click", function (e) {
      const link = e.target.closest ? e.target.closest(".theme-menu-link") : null;
      if (!link) { close(); return; }
      const mode = link.getAttribute("data-mode");
      setThemeMode(mode);
      applyThemeMode(mode);
      syncActive();
      close();
    });
    document.addEventListener("click", function (e) {
      if (!panel.classList.contains("open")) return;
      if (e.target === btn || btn.contains(e.target)) return;
      if (e.target === panel || panel.contains(e.target)) return;
      close();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") close();
    });
  }

  global.initNav = initNav;
  global.mountNav = mountNav;


  /* ---------- 版权年份自动填充 ---------- */
  function mountYear() {
    const y = new Date().getFullYear();
    const spans = document.querySelectorAll("#year");
    for (let i = 0; i < spans.length; i++) spans[i].textContent = y;
  }
  global.mountYear = mountYear;

  /* ---------- 页尾 GitHub 仓库图标 ---------- */
  const GITHUB_MARK_SVG =
    '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">' +
    '<path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.012 8.012 0 0 0 16 8c0-4.42-3.58-8-8-8z"/></svg>';
  function mountFooterLogo() {
    const wrappers = document.querySelectorAll(".site-footer .footer-repo");
    for (let i = 0; i < wrappers.length; i++) {
      const link = wrappers[i].querySelector(".footer-repo-link:not(.footer-github-icon)");
      if (!link) continue;
      const a = document.createElement("a");
      a.className = "footer-repo-link footer-github-icon";
      a.href = link.href;
      a.target = link.target;
      a.rel = link.rel;
      a.setAttribute("aria-label", "GitHub 仓库");
      a.innerHTML = GITHUB_MARK_SVG;
      wrappers[i].appendChild(a);
    }
  }
  global.mountFooterLogo = mountFooterLogo;

  /* ---------- 通用搜索框 ----------
     selector:         挂载点选择器
     opts.placeholder: 输入框占位文本
     opts.onQuery:     输入回调，参数为 trim 后的字符串
     返回控制器 { setQuery, getQuery, focus }；
     opts.onQuery 在 query 变化时触发；
     样式见 common.css 里的 .search-box。 */
  const SEARCH_ICON_SVG =
    '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">' +
    '<path d="M10.68 11.74a6 6 0 0 1-7.922-8.982 6 6 0 0 1 8.982 7.922l3.04 3.04a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215ZM11.5 7a4.499 4.499 0 1 0-9 0 4.499 4.499 0 0 0 9 0Z"/></svg>';
  const CLEAR_ICON_SVG =
    '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">' +
    '<path d="M3.72 3.72a.75.75 0 0 1 1.06 0L8 6.94l3.22-3.22a.749.749 0 0 1 1.275.326.749.749 0 0 1-.215.734L9.06 8l3.22 3.22a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215L8 9.06l-3.22 3.22a.751.751 0 0 1-1.042-.018.751.751 0 0 1-.018-1.042L6.94 8 3.72 4.78a.75.75 0 0 1 0-1.06Z"/></svg>';

  function mountSearchBox(selector, opts) {
    const holder = document.querySelector(selector);
    if (!holder) return null;
    opts = opts || {};
    const placeholder = opts.placeholder || "搜索…";
    const onQuery = typeof opts.onQuery === "function" ? opts.onQuery : function () {};

    holder.className = (holder.className ? holder.className + " " : "") + "search-box";
    holder.innerHTML =
      '<span class="search-icon" aria-hidden="true">' + SEARCH_ICON_SVG + "</span>" +
      '<input class="search-input" type="text" autocomplete="off" spellcheck="false" ' +
        'placeholder="' + utils.escapeHTML(placeholder) + '" aria-label="' +
        utils.escapeHTML(placeholder) + '">' +
      '<button class="search-clear" type="button" aria-label="清除搜索">' +
        CLEAR_ICON_SVG + "</button>";

    const input = holder.querySelector(".search-input");
    const clearBtn = holder.querySelector(".search-clear");
    let timer = null;

    function syncHasValue() {
      if (input.value) holder.classList.add("has-value");
      else holder.classList.remove("has-value");
    }
    function emit(immediate) {
      const q = input.value.trim();
      syncHasValue();
      if (timer) { clearTimeout(timer); timer = null; }
      if (immediate) onQuery(q);
      else timer = setTimeout(function () { onQuery(q); }, 150);
    }

    input.addEventListener("input", function () { emit(false); });
    clearBtn.addEventListener("click", function () {
      input.value = "";
      syncHasValue();
      if (timer) { clearTimeout(timer); timer = null; }
      onQuery("");
      input.focus();
    });
    input.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && input.value) {
        input.value = "";
        syncHasValue();
        if (timer) { clearTimeout(timer); timer = null; }
        onQuery("");
      }
    });

    return {
      setQuery: function (q) { input.value = q || ""; syncHasValue(); },
      getQuery: function () { return input.value.trim(); },
      focus: function () { input.focus(); }
    };
  }
  global.mountSearchBox = mountSearchBox;

  /* ---------- 搜索高亮 ---------- */
  function highlight(text, q) {
    const safe = utils.escapeHTML(text);
    if (!q) return safe;
    const qe = utils.escapeHTML(q);
    /* 转义正则元字符 */
    const re = new RegExp(qe.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
    return safe.replace(re, "<mark>$&</mark>");
  }
  global.highlight = highlight;

  /* 在已渲染的 HTML 文本节点中安全插入 <mark> */
  function highlightHTML(html, q) {
    if (!q) return html;
    const ql = q.toLowerCase();
    const div = document.createElement("div");
    div.innerHTML = html;
    const qe = utils.escapeHTML(q);
    const re = new RegExp(qe.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
    const walker = document.createTreeWalker(div, NodeFilter.SHOW_TEXT, null, null);
    const nodes = [];
    let node;
    while ((node = walker.nextNode())) nodes.push(node);
    nodes.forEach(function (textNode) {
      const text = textNode.nodeValue;
      if (text.toLowerCase().indexOf(ql) === -1) return;
      const frag = document.createDocumentFragment();
      let last = 0;
      let m;
      while ((m = re.exec(text)) !== null) {
        if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
        const mark = document.createElement("mark");
        mark.textContent = m[0];
        frag.appendChild(mark);
        last = m.index + m[0].length;
      }
      if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
      textNode.parentNode.replaceChild(frag, textNode);
    });
    return div.innerHTML;
  }
  global.highlightHTML = highlightHTML;

  /* ---------- 通用分页 ---------- */
  function buildPageItems(total, pageSize, current, surround) {
    const pages = Math.max(1, Math.ceil(total / pageSize));
    if (pages <= 1) return [];
    if (current < 1) current = 1;
    if (current > pages) current = pages;
    surround = surround || 1;
    const set = {};
    set[1] = true;
    set[pages] = true;
    for (let i = current - surround; i <= current + surround; i++) {
      if (i >= 1 && i <= pages) set[i] = true;
    }
    const nums = Object.keys(set).map(Number).sort(function (a, b) { return a - b; });
    const items = [];
    for (let j = 0; j < nums.length; j++) {
      if (j > 0 && nums[j] - nums[j - 1] > 1) items.push("...");
      items.push(nums[j]);
    }
    return items;
  }
  global.buildPageItems = buildPageItems;

  /* 平滑滚动到锚点顶部 */
  function smoothScrollTo(anchor) {
    const el = typeof anchor === "string" ? document.querySelector(anchor) : anchor;
    if (!el) return;
    const nav = document.getElementById("site-nav");
    const navH = nav ? nav.offsetHeight : 0;
    let top = el.getBoundingClientRect().top + (window.pageYOffset || document.documentElement.scrollTop || 0) - navH - 12;
    if (top < 0) top = 0;
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: top, behavior: reduce ? "auto" : "smooth" });
  }
  global.smoothScrollTo = smoothScrollTo;

  function mountPagination(selector, opts) {
    const holder = document.querySelector(selector);
    if (!holder) return null;
    opts = opts || {};
    let total = opts.total || 0;
    const pageSize = opts.pageSize || 10;
    const current = opts.current || 1;
    const surround = opts.surround || 1;
    const onChange = typeof opts.onChange === "function" ? opts.onChange : function () {};
    const scrollAnchor = opts.scrollAnchor;

    function render(cur) {
      const pages = Math.max(1, Math.ceil(total / pageSize));
      if (pages <= 1) { holder.innerHTML = ""; return; }
      if (cur < 1) cur = 1;
      if (cur > pages) cur = pages;
      const items = buildPageItems(total, pageSize, cur, surround);
      let html = "";
      const prevDisabled = cur === 1;
      html += '<button class="pg-btn pg-nav" type="button" data-page="' + (cur - 1) + '"' +
        (prevDisabled ? " disabled" : "") + '>上一页</button>';
      items.forEach(function (it) {
        if (it === "...") html += '<span class="pg-ellipsis" aria-hidden="true">…</span>';
        else {
          const active = it === cur;
          html += '<button class="pg-btn' + (active ? " pg-active" : "") + '" type="button" data-page="' + it + '"' +
            (active ? ' aria-current="page"' : "") + ">" + it + "</button>";
        }
      });
      const nextDisabled = cur === pages;
      html += '<button class="pg-btn pg-nav" type="button" data-page="' + (cur + 1) + '"' +
        (nextDisabled ? " disabled" : "") + '>下一页</button>';
      html += '<span class="pg-jump">跳转到第<input class="pg-jump-input" type="number" min="1" inputmode="numeric" aria-label="跳转到第几页">页</span>';
      holder.className = "pagination";
      holder.innerHTML = html;
    }

    render(current);
    holder.addEventListener("click", function (e) {
      const btn = e.target.closest(".pg-btn");
      if (!btn || btn.disabled) return;
      const p = parseInt(btn.getAttribute("data-page"), 10);
      if (isNaN(p)) return;
      if (scrollAnchor) smoothScrollTo(scrollAnchor);
      onChange(p);
    });
    /* 跳转输入框 */
    holder.addEventListener("keydown", function (e) {
      if (e.key !== "Enter") return;
      const input = e.target.closest(".pg-jump-input");
      if (!input) return;
      let v = parseInt(input.value, 10);
      if (isNaN(v)) return;
      const pages = Math.max(1, Math.ceil(total / pageSize));
      if (v < 1) v = 1;
      if (v > pages) v = pages;
      input.value = "";
      input.blur();
      if (scrollAnchor) smoothScrollTo(scrollAnchor);
      onChange(v);
    });

    return {
      setCurrent: function (p, newTotal) {
        if (newTotal != null) total = newTotal;
        render(p);
      },
      destroy: function () { holder.innerHTML = ""; }
    };
  }
  global.mountPagination = mountPagination;

  /* 在指定元素之后确保存在一个分页容器，返回该容器 */
  function ensurePaginationHolder(afterSelector, id) {
    let holder = document.getElementById(id);
    if (holder) return holder;
    const after = document.querySelector(afterSelector);
    if (!after) return null;
    holder = document.createElement("div");
    holder.id = id;
    after.parentNode.insertBefore(holder, after.nextSibling);
    return holder;
  }
  global.ensurePaginationHolder = ensurePaginationHolder;

  /* ---------- 自动挂载 ---------- */
  document.addEventListener("DOMContentLoaded", function () {
    mountNav();
    mountYear();
    mountFooterLogo();
    watchNavHeight();
    maybeShowClarityAbandonNotice();
    maybeShowBirthdayNotice();
  });
})(window);
