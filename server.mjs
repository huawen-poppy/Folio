import { createServer } from "node:http";
import {
  readFileSync,
  mkdirSync,
  writeFileSync,
  renameSync,
  existsSync,
} from "node:fs";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { lookup } from "./search.mjs";

const html = readFileSync(new URL("./index.html", import.meta.url));
const dir =
  process.env.FOLIO_DATA || fileURLToPath(new URL("./data/", import.meta.url));
mkdirSync(dir, { recursive: true, mode: 0o700 });
const file = join(dir, "library.json"),
  secret = join(dir, "password");
if (!existsSync(secret))
  writeFileSync(secret, randomBytes(18).toString("base64url"), {
    mode: 0o600,
    flag: "wx",
  });
const password =
  process.env.FOLIO_PASSWORD || readFileSync(secret, "utf8").trim();
if (password.length < 12)
  throw Error("Use at least 12 characters for FOLIO_PASSWORD");
const auth = Buffer.from(
  "Basic " + Buffer.from("folio:" + password).toString("base64"),
);
let state = existsSync(file)
  ? JSON.parse(readFileSync(file, "utf8"))
  : { owner: randomBytes(16).toString("hex"), lib: null, prefs: null };
const server = createServer(async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  function reply(status, obj) {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(obj));
  }
  const supplied = Buffer.from(req.headers.authorization || "");
  if (supplied.length !== auth.length || !timingSafeEqual(auth, supplied)) {
    res.setHeader("WWW-Authenticate", 'Basic realm="Folio"');
    return reply(401, {});
  }
  if (req.method === "GET" && req.url === "/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return res.end(html);
  }
  if (req.method === "GET" && req.url === "/api/sync") return reply(200, state);
  if (
    req.method !== "POST" ||
    req.headers["x-folio"] !== "sync" ||
    req.headers["content-type"] !== "application/json"
  )
    return reply(403, {});
  try {
    let raw = "";
    req.setEncoding("utf8");
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 2000000) return reply(413, {});
    }
    const { topics, body, rev, user } = JSON.parse(raw);
    if (
      topics !== undefined &&
      (!Array.isArray(topics) ||
        !topics.length ||
        topics.length > 40 ||
        topics.some(
          (t) => typeof t !== "string" || !t.trim() || t.length > 100,
        ))
    )
      return reply(400, {});
    if (req.url === "/api/find" && topics)
      return reply(200, await lookup(topics));
    if (req.url !== "/api/sync" || user !== state.owner) return reply(403, {});
    if (
      !topics &&
      (!Array.isArray(body) ||
        body.some(
          (p) =>
            typeof p.t !== "string" ||
            typeof p.u !== "string" ||
            !/^https?:\/\//i.test(p.u) ||
            ![0, 1, 2].includes(p.c),
        ))
    )
      return reply(400, {});
    const key = topics ? "prefs" : "lib";
    if (rev !== (state[key]?.rev || 0)) return reply(409, {});
    const next = {
      ...state,
      [key]: {
        rev: rev + 1,
        [topics ? "topics" : "body"]: JSON.stringify(topics || body),
      },
    };
    commit(next);
    reply(200, { rev: rev + 1 });
  } catch {
    reply(400, {});
  }
});
server.listen(Number(process.env.PORT || 8787), "127.0.0.1", () => {
  console.log("Folio ready at http://127.0.0.1:" + server.address().port);
  console.log(
    "Username: folio. Password: " +
      (process.env.FOLIO_PASSWORD
        ? "your environment setting"
        : secret + " (open this file)"),
  );
});

function commit(next) {
  writeFileSync(file + ".tmp", JSON.stringify(next), { mode: 0o600 });
  renameSync(file + ".tmp", file);
  state = next;
}

// Opt in with FOLIO_DAILY=1. Use the host's local time and catch up after restart.
let running = false;
async function daily() {
  const now = new Date();
  const day = now.toLocaleDateString("sv-SE");
  if (
    running ||
    !state.prefs ||
    state.lastDay === day ||
    now.getHours() * 60 + now.getMinutes() < 570
  )
    return;
  running = true;
  try {
    const prefs = state.prefs;
    const topics = JSON.parse(prefs.topics);
    const start = Math.floor(now.getTime() / 86400000) % topics.length;
    const rotated = topics.slice(start).concat(topics.slice(0, start));
    const { papers, failed } = await lookup(
      rotated,
      fetch,
      JSON.parse(state.lib?.body || "[]").map((p) => p.u),
    );
    if (prefs !== state.prefs || (failed && !papers.length)) return;
    const library = JSON.parse(state.lib?.body || "[]");
    const fresh = papers.filter((p) => !library.some((x) => x.u === p.u));
    const body = JSON.stringify([
      ...fresh.map((p) => ({ ...p, d: day })),
      ...library,
    ]);
    if (body.length > 1900000) throw Error("Library near size limit");
    commit({
      ...state,
      lastDay: day,
      lib: { body, rev: (state.lib?.rev || 0) + 1 },
    });
  } catch (e) {
    console.error("Daily search failed", e.message);
  } finally {
    running = false;
  }
}
if (process.env.FOLIO_DAILY === "1") {
  setInterval(daily, 300000).unref();
  daily();
}
