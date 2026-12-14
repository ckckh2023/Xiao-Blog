/* ============================================================
   docs.js - 文档页逻辑
   加载页面：/docs/index.html、/docs/article.html
   ============================================================ */

(function (global) {
  "use strict";

  const utils = global.Utils;
  const root = global.root;

  const DOCS_BASE = root() + "docs/";
  const DOCS_LIST_URL = DOCS_BASE + "DocsList.json";
  let docsListCache = null;

  /* ---------- SEO 元数据 ---------- */
  const SITE_ORIGIN = "https://xiao-blog.top";
  const SITE_AUTHOR = "ckckh2023";
  const SITE_AVATAR = "https://xiao-blog.top/assets/icons/head-high-definition.jpg";

  function setMetaAttr(selector, attr, value) {
    const el = document.head.querySelector(selector);
    if (!el) return;
    el.setAttribute(attr, value);
  }

  function upsertMeta(name, content) {
    let el = document.head.querySelector('meta[name="' + name + '"]');
    if (!el) {
      el = document.createElement("meta");
      el.setAttribute("name", name);
      document.head.appendChild(el);
    }
    el.setAttribute("content", content);
  }

  function upsertJSONLD(obj) {
    let el = document.head.querySelector('script[type="application/ld+json"][data-seo="article"]');
    if (!el) {
      el = document.createElement("script");
      el.setAttribute("type", "application/ld+json");
      el.setAttribute("data-seo", "article");
      document.head.appendChild(el);
    }
    el.textContent = JSON.stringify(obj);
  }

  function setArticleMeta(opt) {
    /* titlePath 为从根到叶的标题数组，fullTitle 反向拼接，headline 取最末一级 */
    const titlePath = opt.titlePath && opt.titlePath.length ? opt.titlePath : [opt.title || ""];
    const headline = titlePath[titlePath.length - 1];
    const fullTitle = titlePath.slice().reverse().join(" - ") + " - ckckh2023 文档";
    document.title = fullTitle;
    upsertMeta("description", opt.description);

    setMetaAttr('meta[property="og:title"]', "content", fullTitle);
    setMetaAttr('meta[property="og:description"]', "content", opt.description);
    setMetaAttr('meta[property="og:url"]', "content", opt.url);
    setMetaAttr('meta[property="og:image"]', "content", opt.image || SITE_AVATAR);

    setMetaAttr('meta[name="twitter:title"]', "content", fullTitle);
    setMetaAttr('meta[name="twitter:description"]', "content", opt.description);
    setMetaAttr('meta[name="twitter:image"]', "content", opt.image || SITE_AVATAR);

    const canonical = document.head.querySelector('link[rel="canonical"]');
    if (canonical) canonical.setAttribute("href", opt.url);

    upsertJSONLD({
      "@context": "https://schema.org",
      "@type": "Article",
      "headline": headline,
      "description": opt.description,
      "url": opt.url,
      "image": opt.image || SITE_AVATAR,
      "author": { "@type": "Person", "name": SITE_AUTHOR, "url": "https://github.com/" + SITE_AUTHOR },
      "publisher": { "@type": "Person", "name": SITE_AUTHOR, "url": "https://github.com/" + SITE_AUTHOR },
      "mainEntityOfPage": { "@type": "WebPage", "@id": opt.url }
    });
  }

  /* 从渲染后的正文容器提取首段纯文本作为摘要 */
  function extractDescription(box) {
    if (!box) return "";
    const p = box.querySelector("p");
    let text = p ? p.textContent : box.textContent;
    text = (text || "").replace(/\s+/g, " ").trim();
    if (text.length > 120) text = text.slice(0, 120) + "…";
    return text;
  }

  /* 成功返回数组并缓存，失败则返回 null 不缓存 */
  function fetchDocsList() {
    if (docsListCache) return Promise.resolve(docsListCache);
    return utils.fetchJSON(DOCS_LIST_URL).then(function (list) {
      docsListCache = list || [];
      return docsListCache;
    }).catch(function (err) {
      console.warn("[docs] DocsList.json 加载失败：", err);
      return null;
    });
  }
  global.fetchDocsList = fetchDocsList;

  /* 侧边栏折叠图标 */
  const SIDEBAR_TOGGLE_SVG = '<svg viewBox="0 0 1024 1024" width="12" height="12" fill="none" stroke="currentColor" aria-hidden="true"><g transform="rotate(-90 512 512)" stroke-width="120" stroke-linecap="round" stroke-linejoin="round"><path d="M220 340 L512 680 L780 340"/></g></svg>';

  function isPrefix(short, long) {
    if (!long || short.length > long.length) return false;
    for (let i = 0; i < short.length; i++) if (short[i] !== long[i]) return false;
    return true;
  }
  function idsEqual(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }

  /* 文章详情页链接解析 */
  function docHref(ids) {
    let base = DOCS_BASE + "article?id=" + encodeURIComponent(ids[0]);
    if (ids[1]) base += "&sub=" + encodeURIComponent(ids[1]);
    if (ids[2]) base += "&sub2=" + encodeURIComponent(ids[2]);
    return base;
  }
  global.docHref = docHref;

  /* 沿 id 路径查找节点 */
  function findNodeByPath(list, idPath) {
    let nodes = list;
    let node = null;
    for (let i = 0; i < idPath.length; i++) {
      node = (nodes || []).filter(function (n) { return n.id === idPath[i]; })[0];
      if (!node) return null;
      nodes = node.children;
    }
    return node;
  }

  /* 沿 id 路径收集标题数组 */
  function findTitlePath(list, idPath) {
    let nodes = list;
    const titles = [];
    for (let i = 0; i < idPath.length; i++) {
      const node = (nodes || []).filter(function (n) { return n.id === idPath[i]; })[0];
      if (!node) return null;
      titles.push(node.title);
      nodes = node.children;
    }
    return titles;
  }

  /* 从 node 沿第一个 child 递归到叶子，返回完整 id 路径 */
  function firstLeafIds(node, parentIds) {
    const ids = parentIds.concat(node.id);
    if (node.children && node.children.length) {
      return firstLeafIds(node.children[0], ids);
    }
    return ids;
  }
  global.firstLeafIds = firstLeafIds;

  /* 将 DocsList 递归展平为叶子分页序列，但是有 children 的非叶子节点不进入序列 */
  function flattenDocsSequence(list) {
    const seq = [];
    function walk(nodes, parentIds, parentTitles) {
      (nodes || []).forEach(function (n) {
        const ids = parentIds.concat(n.id);
        const titles = parentTitles.concat(n.title);
        if (n.children && n.children.length) {
          walk(n.children, ids, titles);
        } else {
          seq.push({ ids: ids, titles: titles });
        }
      });
    }
    walk(list, [], []);
    return seq;
  }

  /* 渲染左侧目录侧边栏 */
  function renderSidebar(currentPath) {
    const holder = document.getElementById("docs-sidebar");
    if (!holder) return Promise.resolve();
    return fetchDocsList().then(function (list) {
      if (!list) list = [];
      let html = "<h3>目录</h3>";
      list.forEach(function (it) {
        html += renderSidebarNode(it, [], currentPath);
      });
      holder.innerHTML = html;
      /* 折叠或展开可通过点整行或键盘 Enter 和 Space 切换 */
      if (!holder.__sidebarToggleBound) {
        const toggleGroup = function (group) {
          const isCollapsed = group.classList.toggle("collapsed");
          const header = group.querySelector(".sidebar-group-header");
          if (header) header.setAttribute("aria-expanded", isCollapsed ? "false" : "true");
        };
        holder.addEventListener("click", function (e) {
          const header = e.target.closest(".sidebar-group-header");
          if (!header) return;
          const group = header.closest(".sidebar-group");
          if (group) toggleGroup(group);
        });
        holder.addEventListener("keydown", function (e) {
          if (e.key !== "Enter" && e.key !== " ") return;
          const header = e.target.closest(".sidebar-group-header");
          if (!header) return;
          e.preventDefault();
          const group = header.closest(".sidebar-group");
          if (group) toggleGroup(group);
        });
        holder.__sidebarToggleBound = true;
      }
    });
  }
  global.renderSidebar = renderSidebar;

  /* 递归渲染侧边栏节点：
     node        当前节点
     parentIds   父路径 id 数组
     currentPath 当前文章完整 id 路径
     有 children -> 折叠组，内部递归渲染 children
     无 children -> 叶子链接 */
  function renderSidebarNode(node, parentIds, currentPath) {
    const ids = parentIds.concat(node.id);
    const depth = parentIds.length;
    if (node.children && node.children.length) {
      const onPath = isPrefix(ids, currentPath);
      const collapsed = onPath ? "" : " collapsed";
      const expanded = onPath ? "true" : "false";
      const groupActive = onPath ? " sidebar-group-active" : "";
      let html = '<div class="sidebar-group sidebar-depth-' + depth + groupActive + collapsed + '">' +
        '<div class="sidebar-group-header" role="button" tabindex="0" aria-expanded="' + expanded + '">' +
          '<span class="sidebar-group-title">' + utils.escapeHTML(node.title) + "</span>" +
          '<span class="sidebar-toggle" aria-hidden="true">' + SIDEBAR_TOGGLE_SVG + "</span>" +
        "</div>" +
        '<div class="sidebar-sub">';
      node.children.forEach(function (c) {
        html += renderSidebarNode(c, ids, currentPath);
      });
      html += "</div></div>";
      return html;
    } else {
      const href = docHref(ids);
      let cls = "sidebar-link sidebar-depth-" + depth;
      if (idsEqual(ids, currentPath)) cls += " active";
      return '<a class="' + cls + '" href="' + href + '">' +
        utils.escapeHTML(node.title) + "</a>";
    }
  }

  /* 渲染上一页/下一页按钮到 #pagination */
  function renderPagination(currentPath) {
    const holder = document.getElementById("pagination");
    if (!holder) return Promise.resolve();
    return fetchDocsList().then(function (list) {
      if (!list) list = [];
      const seq = flattenDocsSequence(list);
      let idx = -1;
      for (let i = 0; i < seq.length; i++) {
        if (idsEqual(seq[i].ids, currentPath)) { idx = i; break; }
      }
      if (idx === -1) { holder.innerHTML = ""; return; }

      const prev = idx > 0 ? seq[idx - 1] : null;
      const next = idx < seq.length - 1 ? seq[idx + 1] : null;

      function btnHTML(node, type) {
        if (!node) {
          const label = type === "prev" ? "已是第一篇" : "已是最后一篇";
          return '<div class="page-btn ' + type + ' disabled">' +
            '<span class="label">' + label + "</span>" +
            '<span class="title">—</span></div>';
        }
        const arrow = type === "prev" ? "← " : " →";
        const labelText = type === "prev" ? "上一页" : "下一页";
        const href = docHref(node.ids);
        const display = node.titles.join(" · ");
        return '<a class="page-btn ' + type + '" href="' + href + '">' +
          '<span class="label">' + labelText + "</span>" +
          '<span class="title">' + arrow + utils.escapeHTML(display) + "</span></a>";
      }

      holder.innerHTML =
        btnHTML(prev, "prev") +
        '<div class="page-divider"></div>' +
        btnHTML(next, "next");
    });
  }
  global.renderPagination = renderPagination;

  /* 移动端目录抽屉 */
  function bindDrawerToggle() {
    const trigger = document.getElementById("docs-toc-trigger");
    const sidebar = document.getElementById("docs-sidebar");
    const overlay = document.getElementById("docs-drawer-overlay");
    if (!trigger || !sidebar || !overlay || trigger.__drawerBound) return;
    trigger.__drawerBound = true;
    function open() {
      sidebar.classList.add("drawer-open");
      overlay.classList.add("active");
      trigger.setAttribute("aria-expanded", "true");
      document.documentElement.classList.add("docs-drawer-lock");
    }
    function close() {
      sidebar.classList.remove("drawer-open");
      overlay.classList.remove("active");
      trigger.setAttribute("aria-expanded", "false");
      document.documentElement.classList.remove("docs-drawer-lock");
    }
    trigger.addEventListener("click", function () {
      if (sidebar.classList.contains("drawer-open")) close(); else open();
    });
    overlay.addEventListener("click", close);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") close();
    });
  }

  /* 文章模板页初始化 */
  function initArticlePage() {
    const query = new URLSearchParams(window.location.search);
    const id = query.get("id") || "";
    const sub = query.get("sub") || "";
    const sub2 = query.get("sub2") || "";
    if (!id) {
      window.location.replace(DOCS_BASE);
      return;
    }
    const idPath = [id];
    if (sub) idPath.push(sub);
    if (sub2) idPath.push(sub2);

    bindDrawerToggle();

    return fetchDocsList().then(function (list) {
      if (!list) list = [];
      const node = findNodeByPath(list, idPath);
      if (!node) {
        window.location.replace(DOCS_BASE);
        return;
      }
      /* 非叶子 -> 重定向到第一个叶子 */
      if (node.children && node.children.length) {
        window.location.replace(docHref(firstLeafIds(node, idPath.slice(0, -1))));
        return;
      }

      /* 叶子文章 -> 渲染文档 */
      const titlePath = findTitlePath(list, idPath) || [id];
      const title = titlePath[titlePath.length - 1];
      const mdUrl = DOCS_BASE + idPath.join("/") + "/index.md";
      const articleUrl = SITE_ORIGIN + docHref(idPath);

      setArticleMeta({
        titlePath: titlePath,
        description: "ckckh2023 的文档库文章",
        url: articleUrl
      });

      const h1 = document.getElementById("doc-title");
      if (h1) h1.textContent = title;

      /* 面包屑沿层级路径渲染，前 N-1 级为链接，点击可跳该层第一个叶子，末级为当前 */
      const breadcrumb = document.getElementById("doc-breadcrumb");
      if (breadcrumb) {
        if (idPath.length > 1) {
          let bcHTML = "";
          for (let i = 0; i < idPath.length - 1; i++) {
            bcHTML += '<a href="' + docHref(idPath.slice(0, i + 1)) + '">' +
              utils.escapeHTML(titlePath[i]) + "</a>" +
              '<span class="breadcrumb-sep">/</span>';
          }
          bcHTML += '<span class="breadcrumb-current">' + utils.escapeHTML(title) + "</span>";
          breadcrumb.innerHTML = bcHTML;
        } else {
          breadcrumb.innerHTML = "";
        }
      }

      return Promise.all([
        renderDocMarkdown("#doc-body", mdUrl).then(function () {
          /* 正文渲染完成后，用首段文本更新 description / OG / JSON-LD */
          const desc = extractDescription(document.querySelector("#doc-body"));
          if (!desc) return;
          upsertMeta("description", desc);
          setMetaAttr('meta[property="og:description"]', "content", desc);
          setMetaAttr('meta[name="twitter:description"]', "content", desc);
          const ld = document.head.querySelector('script[type="application/ld+json"][data-seo="article"]');
          if (ld) {
            try {
              const obj = JSON.parse(ld.textContent);
              obj.description = desc;
              ld.textContent = JSON.stringify(obj);
            } catch (e) {}
          }
        }),
        renderSidebar(idPath),
        renderPagination(idPath)
      ]).then(function () {
        renderDocFeedback(idPath);
      });
    });
  }
  global.initArticlePage = initArticlePage;

  /* ---------- 代码块复制按钮 ---------- */
  const COPY_SVG =
    '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">' +
    '<path d="M0 6.75C0 5.784.784 5 1.75 5h1.5a.75.75 0 0 1 0 1.5h-1.5a.25.25 0 0 0-.25.25v7.5c0 .138.112.25.25.25h7.5a.25.25 0 0 0 .25-.25v-1.5a.75.75 0 0 1 1.5 0v1.5A1.75 1.75 0 0 1 9.25 16h-7.5A1.75 1.75 0 0 1 0 14.25Z"/>' +
    '<path d="M5 1.75C5 .784 5.784 0 6.75 0h7.5C15.216 0 16 .784 16 1.75v7.5A1.75 1.75 0 0 1 14.25 11h-7.5A1.75 1.75 0 0 1 5 9.25Zm1.75-.25a.25.25 0 0 0-.25.25v7.5c0 .138.112.25.25.25h7.5a.25.25 0 0 0 .25-.25v-7.5a.25.25 0 0 0-.25-.25Z"/></svg>';
  const CHECK_SVG =
    '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">' +
    '<path d="M13.78 4.22a.75.75 0 0 1 0 1.06l-7.25 7.25a.75.75 0 0 1-1.06 0L2.22 9.28a.75.75 0 0 1 1.06-1.06L6 10.94l6.72-6.72a.75.75 0 0 1 1.06 0Z"/></svg>';

  function enhanceCodeBlocks(root) {
    const pres = root.querySelectorAll("pre");
    Array.prototype.forEach.call(pres, function (pre) {
      if (pre.parentElement && pre.parentElement.classList.contains("code-block-wrap")) return;
      const wrap = document.createElement("div");
      wrap.className = "code-block-wrap";
      pre.parentNode.insertBefore(wrap, pre);
      wrap.appendChild(pre);
      const btn = document.createElement("button");
      btn.className = "code-copy-btn";
      btn.type = "button";
      btn.setAttribute("aria-label", "复制代码");
      btn.innerHTML = COPY_SVG;
      wrap.appendChild(btn);
      btn.addEventListener("click", function () {
        const code = pre.querySelector("code");
        const text = code ? code.textContent : pre.textContent;
        const done = function () {
          btn.innerHTML = CHECK_SVG;
          btn.classList.add("copied");
          setTimeout(function () {
            btn.innerHTML = COPY_SVG;
            btn.classList.remove("copied");
          }, 1500);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done).catch(function () {});
        }
        else {
          const ta = document.createElement("textarea");
          ta.value = text;
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          try { document.execCommand("copy"); done(); } catch (e) {}
          document.body.removeChild(ta);
        }
      });
    });
  }

  /* ---------- 代码语法高亮 ---------- */
  function highlightCodeBlocks(root) {
    if (!global.hljs) return;
    if (!highlightCodeBlocks._aliased) {
      try { global.hljs.registerAliases(["pwsh"], { languageName: "powershell" }); } catch (e) {}
      highlightCodeBlocks._aliased = true;
    }
    Array.prototype.forEach.call(root.querySelectorAll("pre code"), function (block) {
      try { global.hljs.highlightElement(block); } catch (e) {}
    });
  }

  /* ---------- Markdown 正文渲染 ----------
      selector: 正文容器选择器
      mdUrl: markdown 文件 URL */

  /* ---------- 文章反馈 ---------- */
  const FEEDBACK_THUMB_SVG =
    '<svg class="doc-feedback-icon" viewBox="0 0 1024 1024" aria-hidden="true">' +
    '<path class="thumb-outline" d="M621.674667 408.021333c16.618667-74.24 28.224-127.936 34.837333-161.194666C673.152 163.093333 629.941333 85.333333 544.298667 85.333333c-77.226667 0-116.010667 38.378667-138.88 115.093334l-0.586667 2.24c-13.728 62.058667-34.72 110.165333-62.506667 144.586666a158.261333 158.261333 0 0 1-119.733333 58.965334l-21.909333 0.469333C148.437333 407.808 106.666667 450.816 106.666667 503.498667V821.333333c0 64.8 52.106667 117.333333 116.394666 117.333334h412.522667c84.736 0 160.373333-53.568 189.12-133.92l85.696-239.584c21.802667-60.96-9.536-128.202667-70.005333-150.186667a115.552 115.552 0 0 0-39.488-6.954667H621.674667zM544.256 149.333333c39.253333 0 59.498667 36.48 49.888 84.928-7.573333 38.144-21.984 104.426667-43.221333 198.666667-4.512 20.021333 10.56 39.093333 30.912 39.093333h218.666666c6.101333 0 12.16 1.066667 17.909334 3.168 27.445333 9.984 41.674667 40.554667 31.776 68.266667l-85.568 239.573333C744.981333 838.026667 693.301333 874.666667 635.402667 874.666667H223.498667C194.314667 874.666667 170.666667 850.784 170.666667 821.333333V503.498667c0-17.866667 14.144-32.448 31.829333-32.821334l21.866667-0.469333a221.12 221.12 0 0 0 167.381333-82.56c34.346667-42.602667 59.146667-99.306667 74.869333-169.877333C482.101333 166.336 499.552 149.333333 544.266667 149.333333z"/>' +
    '<path class="thumb-solid" d="M621.674667 408.021333c16.618667-74.24 28.224-127.936 34.837333-161.194666C673.152 163.093333 629.941333 85.333333 544.298667 85.333333c-77.226667 0-116.010667 38.378667-138.88 115.093334l-0.586667 2.24c-13.728 62.058667-34.72 110.165333-62.506667 144.586666a158.261333 158.261333 0 0 1-119.733333 58.965334l-21.909333 0.469333C148.437333 407.808 106.666667 450.816 106.666667 503.498667V821.333333c0 64.8 52.106667 117.333333 116.394666 117.333334h412.522667c84.736 0 160.373333-53.568 189.12-133.92l85.696-239.584c21.802667-60.96-9.536-128.202667-70.005333-150.186667a115.552 115.552 0 0 0-39.488-6.954667H621.674667z"/>' +
    "</svg>";

  /* 点赞状态 localStorage 缓存 */
  const FEEDBACK_TTL = 365 * 24 * 60 * 60 * 1000;
  const FEEDBACK_KEY_PREFIX = "doc_feedback_liked_";

  function readFeedbackLiked(key) {
    try {
      const ts = parseInt(localStorage.getItem(key), 10);
      if (!ts || isNaN(ts)) return false;
      if (Date.now() - ts > FEEDBACK_TTL) { localStorage.removeItem(key); return false; }
      return true;
    } catch (e) { return false; }
  }
  function writeFeedbackLiked(key, liked) {
    try {
      if (liked) localStorage.setItem(key, String(Date.now()));
      else localStorage.removeItem(key);
    } catch (e) {}
  }

  function renderDocFeedback(idPath) {
    const holder = document.getElementById("doc-feedback");
    if (!holder || holder.__feedbackBound) return;
    holder.innerHTML =
      '<span class="doc-feedback-text">该文章是否对你有帮助</span>' +
      '<button type="button" class="doc-feedback-btn" aria-label="有帮助" aria-pressed="false">' +
      FEEDBACK_THUMB_SVG +
      "</button>";
    const btn = holder.querySelector(".doc-feedback-btn");
    /* 每篇文章独立 key */
    const key = FEEDBACK_KEY_PREFIX + (idPath || []).map(encodeURIComponent).join("__");
    const liked = readFeedbackLiked(key);
    if (liked) {
      holder.classList.add("active");
      btn.setAttribute("aria-pressed", "true");
    }
    btn.addEventListener("click", function () {
      const active = holder.classList.toggle("active");
      btn.setAttribute("aria-pressed", active ? "true" : "false");
      writeFeedbackLiked(key, active);
      if (active) spawnFeedbackBurst(btn);
    });
    holder.__feedbackBound = true;
  }

  /* 点赞效果动画 */
  function spawnFeedbackBurst(btn) {
    const N = 12;
    const layer = document.createElement("span");
    layer.className = "fb-burst";
    for (let i = 0; i < N; i++) {
      const p = document.createElement("span");
      p.className = "fb-spark";
      const ang = (Math.PI * 2 * i) / N + (Math.random() - 0.5) * 0.4;
      const dist = 24 + Math.random() * 16;
      p.style.setProperty("--tx", (Math.cos(ang) * dist).toFixed(1) + "px");
      p.style.setProperty("--ty", (Math.sin(ang) * dist).toFixed(1) + "px");
      p.style.setProperty("--d", (Math.random() * 0.1).toFixed(2) + "s");
      layer.appendChild(p);
    }
    btn.appendChild(layer);
    setTimeout(function () { if (layer.parentNode) layer.parentNode.removeChild(layer); }, 750);
  }

  /* 从 HTTP Last-Modified 头解析并填充最后更新日期
  （不知道为什么 Cloudflare Pages 无效，但是 GitHub Pages 有效，所以先保留） */
  function fillDocUpdated(lastModified) {
    const el = document.getElementById("doc-updated");
    if (!el || !lastModified) return;
    const d = new Date(lastModified);
    if (isNaN(d.getTime())) return;
    function p(n) { return (n < 10 ? "0" : "") + n; }
    el.textContent = "最后更新：" + d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }

  const ALERT_TYPES = {
    CAUTION: { cls: "alert-caution", title: "注意", icon: '<svg viewBox="0 0 16 16" width="16" height="16"><circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="8" cy="5" r="0.9" fill="currentColor"/><rect x="7.1" y="6.7" width="1.8" height="5.3" fill="currentColor"/></svg>' },
    WARNING: { cls: "alert-warning", title: "警告", icon: '<svg viewBox="0 0 16 16" width="16" height="16"><path d="M8 1.6 14.25 12.4A1 1 0 0 1 13.39 14H2.61a1 1 0 0 1-.86-1.6Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><rect x="7.1" y="6.3" width="1.8" height="4.2" fill="currentColor"/><circle cx="8" cy="11.7" r="0.9" fill="currentColor"/></svg>' },
    TIP: { cls: "alert-tip", title: "提示", icon: '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M8 1.6a4.8 4.8 0 0 0-3.05 8.5c.4.4.65.9.65 1.45v.15h4.8v-.15c0-.55.25-1.05.65-1.45A4.8 4.8 0 0 0 8 1.6Z"/><path d="M6.3 12.2h3.4v.7a.7.7 0 0 1-.7.7H7a.7.7 0 0 1-.7-.7Z"/></svg>' },
    IMPORTANT: { cls: "alert-important", title: "重要提示", icon: '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M8 1.6a.7.7 0 0 1 .7.7v.25a4.3 4.3 0 0 1 3.6 4.25v2.1l.75 1.25H2.95l.75-1.25v-2.1A4.3 4.3 0 0 1 7.3 2.55v-.25A.7.7 0 0 1 8 1.6Z"/><path d="M6.35 12.8a1.65 1.65 0 0 0 3.3 0"/></svg>' }
  };

  function convertAlerts(box) {
    box.querySelectorAll("blockquote").forEach(function (bq) {
      const first = bq.firstElementChild;
      if (!first || first.tagName !== "P") return;
      const node = first.firstChild;
      if (!node || node.nodeType !== 3) return;
      const m = node.nodeValue.match(/^\[!(CAUTION|WARNING|TIP|IMPORTANT)\][ \t]*\r?\n?/i);
      if (!m) return;
      const cfg = ALERT_TYPES[m[1].toUpperCase()];
      if (!cfg) return;
      const rest = node.nodeValue.slice(m[0].length);
      if (rest.length) node.nodeValue = rest;
      else first.removeChild(node);
      if (!first.hasChildNodes()) bq.removeChild(first);
      bq.classList.add(cfg.cls);
      const title = document.createElement("p");
      title.className = "alert-title";
      title.innerHTML = cfg.icon + "<span>" + cfg.title + "</span>";
      bq.insertBefore(title, bq.firstChild);
    });
  }

  function renderDocMarkdown(selector, mdUrl) {
    const box = document.querySelector(selector);
    if (!box) return Promise.resolve();
    const parse = window.marked && (window.marked.parse || window.marked);
    if (!parse) {
      box.innerHTML = '<p class="status-box">Markdown 解析器未加载。</p>';
      return Promise.resolve();
    }
    /* 文章计数使用 /api/article.js 统一函数入口 */
    const rel = mdUrl.replace(/^\/docs\//, "").replace(/\/index\.md$/, "");
    const idPath = rel.split("/");
    let apiUrl = "/api/article?id=" + encodeURIComponent(idPath[0]);
    if (idPath[1]) apiUrl += "&sub=" + encodeURIComponent(idPath[1]);
    if (idPath[2]) apiUrl += "&sub2=" + encodeURIComponent(idPath[2]);
    const mdDir = mdUrl.slice(0, mdUrl.lastIndexOf("/") + 1);
    return fetch(apiUrl).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function (data) {
      if (!data || !data.ok) throw new Error((data && data.error) || "文章加载失败");
      fillDocUpdated(data.date || data.lastModified);
      box.innerHTML = parse(data.markdown);
      convertAlerts(box);
      box.querySelectorAll("img").forEach(function (img) {
        const s = img.getAttribute("src");
        if (s && !/^(https?:)?\/\//i.test(s) && !/^data:/i.test(s) && s.charAt(0) !== "/") img.src = mdDir + s;
      });
      highlightCodeBlocks(box);
      enhanceCodeBlocks(box);
    }).catch(function (err) {
      console.warn("[doc] markdown 加载失败 " + mdUrl + "：", err);
      box.innerHTML = '<p class="status-box">正文加载失败。</p>';
    });
  }
  global.renderDocMarkdown = renderDocMarkdown;
})(window);
