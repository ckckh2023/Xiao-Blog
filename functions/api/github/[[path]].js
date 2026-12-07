/* ============================================================
   GitHub API 代理与 KV 缓存的实现
   前端请求 /api/github/{path} -> 代理到 https://api.github.com/{path}

   可以创建 GitHub Personal access tokens (classic)，给予 public_repo 权限，
   并以 GITHUB_TOKEN 作为密钥名放到 Cloudflare Pages 的变量与密钥来提高限额
   ============================================================*/

const GITHUB_API_BASE = "https://api.github.com/";
const CACHE_TTL = 3600; /* 1 小时 */
const ALLOWED_PATH = /^(users\/ckckh2023(\/|$)|repos\/ckckh2023\/)/;

function jsonResponse(data, etag, cacheStatus) {
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "ETag": etag || "",
      "X-Cache": cacheStatus,
      "Cache-Control": "public, max-age=60"
    }
  });
}

export async function onRequestGet(context) {
  const request = context.request;
  const env = context.env;
  const url = new URL(request.url);
  const ghPath = url.pathname.replace(/^\/api\/github\/?/, "");
  if (!ghPath) return new Response("Bad Request", { status: 400 });
  if (!ALLOWED_PATH.test(ghPath)) return new Response("Forbidden", { status: 403 });
  const ghUrl = GITHUB_API_BASE + ghPath + (url.search || "");
  const cacheKey = "gh:" + ghPath + (url.search || "");

  const ghHeaders = {
    "User-Agent": "Xiao-Blog-Proxy",
    "Accept": "application/vnd.github+json"
  };
  if (env.GITHUB_TOKEN) ghHeaders["Authorization"] = "Bearer " + env.GITHUB_TOKEN;

  /* 查 KV 缓存 */
  let cached = null;
  if (env.GITHUB_CACHE) {
    try {
      const raw = await env.GITHUB_CACHE.get(cacheKey);
      if (raw) cached = JSON.parse(raw);
    } catch (e) {}
  }

  if (cached && (Date.now() - cached.t) < CACHE_TTL * 1000) return jsonResponse(cached.d, cached.etag, "HIT-KV");

  /* 回源 GitHub，带 KV 中的 ETag 做协商 */
  if (cached && cached.etag) ghHeaders["If-None-Match"] = cached.etag;

  try {
    const ghRes = await fetch(ghUrl, { headers: ghHeaders });

    if (ghRes.status === 304 && cached) {
      cached.t = Date.now();
      if (env.GITHUB_CACHE) await env.GITHUB_CACHE.put(cacheKey, JSON.stringify(cached));
      return jsonResponse(cached.d, cached.etag, "HIT-ETag");
    }

    if (!ghRes.ok) {
      if (cached && (Date.now() - cached.t) < CACHE_TTL * 1000) return jsonResponse(cached.d, cached.etag, "STALE");
      return new Response("GitHub API error: " + ghRes.status, { status: ghRes.status });
    }

    const etag = ghRes.headers.get("ETag") || "";
    const data = await ghRes.json();
    if (env.GITHUB_CACHE) await env.GITHUB_CACHE.put(cacheKey, JSON.stringify({ t: Date.now(), etag: etag, d: data }));
    return jsonResponse(data, etag, "MISS");
  }
  catch (err) {
    if (cached && (Date.now() - cached.t) < CACHE_TTL * 1000) return jsonResponse(cached.d, cached.etag, "STALE");
    return new Response("GitHub API 代理请求失败", { status: 502 });
  }
}