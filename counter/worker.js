// 12 Tails Codex API (Cloudflare Worker + KV TTC_VISITS)
//   GET/POST /            visit counter
//   GET      /builds      list board builds
//   POST     /builds      post a build
//   POST     /builds/:id/like   like once per IP
//   PUT      /builds/:id  edit (body.tok = edit key from the POST reply, or X-Admin)
//   DELETE   /builds/:id  admin only
//   GET      /donors      approved supporters (public)
//   POST     /donate      submit a slip (QR payload only, never the image) -> pending review
//   GET      /donate/pending, POST /donate/:id/approve, DELETE /donate/:id   admin only (header X-Admin = env.ADMIN_KEY)
const ORIGINS = ["https://perawutaemin.github.io", "https://claude.ai"];
const day = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10); // Bangkok date
const TAILS = ["Wolf", "Bison", "Panda", "Whale", "Cat", "Chameleon", "Rabbit", "Mole", "Monkey", "Penguin", "Sheep", "Bat"];
const TAGS = ["PVE", "PVP", "ฟาร์ม", "ตีบอส", "มือใหม่"];
const STATS = ["Atk", "Def", "Agi", "Vit", "Int", "Cha", "Tal", "Lck"];
const POST_LIMIT = 3; // per IP per hour
function cors(req) {
  const o = req.headers.get("Origin") || "";
  const ok = ORIGINS.includes(o) || o.endsWith(".claudeusercontent.com") || o.startsWith("http://localhost");
  return { "Access-Control-Allow-Origin": ok ? o : ORIGINS[0], "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS", "Access-Control-Allow-Headers": "content-type, x-admin", "Vary": "Origin" };
}
async function sha(s) { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return [...new Uint8Array(b)].slice(0, 12).map((x) => x.toString(16).padStart(2, "0")).join(""); }
const clean = (s, n) => String(s ?? "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, n);
const clean2 = 0;
const nums = (a, n, max) => Array.isArray(a) ? a.slice(0, n).map((x) => Math.max(0, Math.min(max, x | 0))) : 0;
const isAdmin = (req, env) => !!env.ADMIN_KEY && (req.headers.get("X-Admin") || "").trim() === String(env.ADMIN_KEY).trim();
function parsePost(body) {
  const p = body.build || {};
  if (!TAILS.includes(p.t)) return null;
  const build = {
          t: p.t, l: Math.max(1, Math.min(100, p.l | 0)), s: nums(p.s, 8, 400) || [0, 0, 0, 0, 0, 0, 0, 0], b: nums(p.b, 8, 2000),
          e: (p.e || []).slice(0, 8).map((x) => clean(x, 60)), k: (p.k || []).slice(0, 200).map((x) => x | 0), n: clean(p.n, 40),
          q: Array.isArray(p.q) ? p.q.slice(0, 3).map((s) => ({ n: clean(s && s.n, 24), i: (s && Array.isArray(s.i) ? s.i : []).slice(0, 6).map((x) => clean(x, 60)) })) : [],
          p: Array.isArray(p.p) ? p.p.slice(0, 8).map((x) => [clean(x && x[0], 4), clean(x && x[1], 12)]) : [],
          ks: Array.isArray(p.ks) ? p.ks.slice(0, 10).map((x) => [x && x[0] | 0, clean(x && x[1], 120)]) : [],
          w: { play: clean(p.w && p.w.play, 800), pro: clean(p.w && p.w.pro, 400), con: clean(p.w && p.w.con, 400) },
          ic: Number.isInteger(p.ic) && p.ic > 0 && p.ic < 100000 ? p.ic : undefined,
          g: p.g ? {
            d: clean(p.g.d, 1500),
            st: Object.fromEntries(Object.entries(p.g.st || {}).filter(([k, v]) => STATS.includes(k) && v && ["max", "follow", "num"].includes(v.m)).map(([k, v]) => [k, { m: v.m, v: clean(v.v, 8) }])),
            rp: Array.isArray(p.g.rp) ? p.g.rp.slice(0, 3).map((s) => (Array.isArray(s) ? s : []).slice(0, 6).map((x) => clean(x, 60))) : [],
            sk: Array.isArray(p.g.sk) ? p.g.sk.slice(0, 3).map((s) => (Array.isArray(s) ? s : []).slice(0, 3).map((x) => (STATS.includes(x) ? x : ""))) : [],
          } : undefined,
        };
  if (!build.n) build.n = build.t + " Build";
  return { build, author: clean(body.author, 24) || "ไม่ระบุชื่อ", desc: clean(body.desc, 200), tags: (body.tags || []).filter((x) => TAGS.includes(x)).slice(0, 3) };
}
const pub = ({ ip: _, tk: __, ...b }) => b;
async function readArr(kv, k) { try { return JSON.parse((await kv.get(k)) || "[]"); } catch { return []; } }
const pubDon = ({ ip: _, ref: __, ...d }) => d;
async function readBuilds(kv) { try { return JSON.parse((await kv.get("builds")) || "[]"); } catch { return []; } }
export default {
  async fetch(req, env) {
    const h = { ...cors(req), "content-type": "application/json", "cache-control": "no-store" };
    const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: h });
    if (req.method === "OPTIONS") return new Response(null, { headers: h });
    const kv = env.TTC_VISITS, url = new URL(req.url), path = url.pathname.replace(/\/+$/, "") || "/";
    const ip = await sha((req.headers.get("CF-Connecting-IP") || "0") + "|ttc");

    if (path === "/") {
      const [total, today] = await Promise.all([kv.get("total"), kv.get("d:" + day())]);
      const c = { total: +total || 0, today: +today || 0 };
      if (req.method === "POST") {
        c.total++; c.today++;
        await Promise.all([kv.put("total", String(c.total)), kv.put("d:" + day(), String(c.today), { expirationTtl: 3 * 86400 })]);
      }
      return J(c);
    }

    if (path === "/builds" && req.method === "GET") {
      const list = await readBuilds(kv);
      return J(list.map(pub));
    }

    if (path === "/builds" && req.method === "POST") {
      let body; try { body = await req.json(); } catch { return J({ error: "ข้อมูลไม่ถูกต้อง" }, 400); }
      const f = parsePost(body); if (!f) return J({ error: "ไม่รู้จักหางนี้" }, 400);
      const tok = crypto.randomUUID().replace(/-/g, "");
      const b = { id: crypto.randomUUID().slice(0, 8), at: Date.now(), likes: 0, views: 0, ...f, ip, tk: await sha(tok + "|edit") };
      const list = await readBuilds(kv); list.unshift(b);
      await kv.put("builds", JSON.stringify(list.slice(0, 2000)));
      return J({ ...pub(b), tok }, 201);
    }

    if (path === "/donors" && req.method === "GET") return J((await readArr(kv, "donors")).map(pubDon));
    if (path === "/donate" && req.method === "POST") {
      let body; try { body = await req.json(); } catch { return J({ error: "ข้อมูลไม่ถูกต้อง" }, 400); }
      const ref = clean(body.ref, 400), name = clean(body.name, 24);
      if (!name) return J({ error: "ใส่ชื่อที่จะแสดงก่อนนะ" }, 400);
      if (ref.length < 10) return J({ error: "อ่าน QR บนสลิปไม่ได้" }, 400);
      const rk = "drl:" + ip, used = +(await kv.get(rk)) || 0;
      if (used >= 10) return J({ error: "ส่งสลิปถี่เกินไป ลองใหม่ภายหลัง" }, 429);
      const sk = "slip:" + (await sha(ref));
      if (await kv.get(sk)) return J({ error: "สลิปนี้ถูกใช้ไปแล้ว" }, 409);
      // mock mode: no slip-verification API yet -> queue for admin review
      const d = { id: crypto.randomUUID().slice(0, 8), at: Date.now(), name, msg: clean(body.msg, 100), amt: Math.max(0, Math.min(1e6, Math.round(+body.amt || 0))), ref: await sha(ref), ip };
      const pend = await readArr(kv, "donpend"); pend.unshift(d);
      await kv.put("donpend", JSON.stringify(pend.slice(0, 500)));
      await kv.put(sk, "1", { expirationTtl: 400 * 86400 }); await kv.put(rk, String(used + 1), { expirationTtl: 3600 });
      return J({ status: "pending", id: d.id }, 201);
    }
    if (path === "/donate/pending" && req.method === "GET") {
      if (!isAdmin(req, env)) return J({ error: "ไม่มีสิทธิ์" }, 403);
      return J((await readArr(kv, "donpend")).map(pubDon));
    }
    let dm = path.match(/^\/donate\/([\w-]{4,12})\/approve$/);
    if (dm && req.method === "POST") {
      if (!isAdmin(req, env)) return J({ error: "ไม่มีสิทธิ์" }, 403);
      let body = {}; try { body = await req.json(); } catch {}
      const pend = await readArr(kv, "donpend"), i = pend.findIndex((x) => x.id === dm[1]);
      if (i < 0) return J({ error: "ไม่พบรายการ" }, 404);
      const [d] = pend.splice(i, 1); if (body.amt != null) d.amt = Math.max(0, Math.min(1e6, Math.round(+body.amt || 0)));
      const don = await readArr(kv, "donors"); don.unshift(d);
      await kv.put("donpend", JSON.stringify(pend)); await kv.put("donors", JSON.stringify(don.slice(0, 2000)));
      return J(pubDon(d));
    }
    dm = path.match(/^\/donate\/([\w-]{4,12})$/);
    if (dm && req.method === "DELETE") {
      if (!isAdmin(req, env)) return J({ error: "ไม่มีสิทธิ์" }, 403);
      let n = 0;
      for (const k of ["donpend", "donors"]) { const a = await readArr(kv, k), b = a.filter((x) => x.id !== dm[1]); n += a.length - b.length; if (b.length !== a.length) await kv.put(k, JSON.stringify(b)); }
      return J({ deleted: n });
    }

    let m = path.match(/^\/builds\/([\w-]{4,12})\/like$/);
    if (m && req.method === "POST") {
      const lk = "lk:" + m[1] + ":" + ip;
      const list = await readBuilds(kv), b = list.find((x) => x.id === m[1]);
      if (!b) return J({ error: "ไม่พบ Build" }, 404);
      if (await kv.get(lk)) return J({ likes: b.likes, already: true });
      b.likes++; await kv.put("builds", JSON.stringify(list)); await kv.put(lk, "1", { expirationTtl: 400 * 86400 });
      return J({ likes: b.likes });
    }
    if (m && req.method === "DELETE") {
      const lk = "lk:" + m[1] + ":" + ip;
      const list = await readBuilds(kv), b = list.find((x) => x.id === m[1]);
      if (!b) return J({ error: "ไม่พบ Build" }, 404);
      if (!(await kv.get(lk))) return J({ likes: b.likes, already: true });
      b.likes = Math.max(0, b.likes - 1); await kv.put("builds", JSON.stringify(list)); await kv.delete(lk);
      return J({ likes: b.likes });
    }

    m = path.match(/^\/builds\/([\w-]{4,12})\/view$/);
    if (m && req.method === "POST") {
      const vk = "vw:" + m[1] + ":" + ip;
      const list = await readBuilds(kv), b = list.find((x) => x.id === m[1]);
      if (!b) return J({ error: "ไม่พบ Build" }, 404);
      if (!(await kv.get(vk))) { b.views = (b.views || 0) + 1; await kv.put("builds", JSON.stringify(list)); await kv.put(vk, "1", { expirationTtl: 86400 }); }
      return J({ views: b.views || 0 });
    }

    m = path.match(/^\/builds\/([\w-]{4,12})$/);
    if (m && req.method === "PUT") {
      let body; try { body = await req.json(); } catch { return J({ error: "ข้อมูลไม่ถูกต้อง" }, 400); }
      const list = await readBuilds(kv), b = list.find((x) => x.id === m[1]);
      if (!b) return J({ error: "ไม่พบ Build" }, 404);
      const okTok = body.tok && b.tk && (await sha(String(body.tok) + "|edit")) === b.tk;
      if (!okTok && !isAdmin(req, env) && !(!b.tk && b.ip === ip)) return J({ error: "แก้ได้เฉพาะเครื่องที่โพสต์ไกด์นี้" }, 403);
      const f = parsePost(body); if (!f) return J({ error: "ไม่รู้จักหางนี้" }, 400);
      Object.assign(b, f, { ed: Date.now() });
      await kv.put("builds", JSON.stringify(list));
      return J(pub(b));
    }
    if (m && req.method === "DELETE") {
      if (!isAdmin(req, env)) return J({ error: "ไม่มีสิทธิ์" }, 403);
      const list = await readBuilds(kv), n = list.length, left = list.filter((x) => x.id !== m[1]);
      await kv.put("builds", JSON.stringify(left)); return J({ deleted: n - left.length });
    }
    return J({ error: "not found" }, 404);
  },
};
