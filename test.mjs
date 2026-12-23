import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lookup } from "./search.mjs";

test("rotates topics, filters duplicate and previously saved DOIs", async () => {
  const mock = async (url) => ({
    ok: true,
    json: async () => ({
      message: {
        items: [
          "old",
          "shared",
          new URL(url).searchParams.get("query.bibliographic"),
        ].map((DOI) => ({ DOI, title: [DOI] })),
      },
    }),
  });
  const { papers } = await lookup(["a", "b"], mock, ["https://doi.org/old"]);
  assert.deepEqual(
    papers.map((p) => p.t),
    ["shared", "a", "b"],
  );
});
test("concurrent notes retain both versions", () => {
  const js = readFileSync("index.html", "utf8")
    .split("<script>")[1]
    .split("</script>")[0];
  new Function(js);
  const combine = Function(
    js.slice(js.indexOf("function combine"), js.indexOf("function redraw")) +
      ";return combine",
  )();
  const p = { u: "x", n: "base" };
  const result = combine([p], [{ ...p, n: "one" }], [{ ...p, n: "two" }]);
  assert.match(result[0].n, /one/);
  assert.match(result[0].n, /two/);
});
test("authentication, sync, stale writes and restart", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "folio-"));
  const pass = "temporary-test-only";
  let proc, url;
  t.after(() => {
    proc?.kill();
    rmSync(dir, { recursive: true, force: true });
  });
  async function start() {
    proc = spawn(process.execPath, ["server.mjs"], {
      env: {
        ...process.env,
        FOLIO_DAILY: "0",
        FOLIO_PASSWORD: pass,
        PORT: "0",
        FOLIO_DATA: dir,
      },
    });
    const [line] = await once(proc.stdout, "data");
    url = line.toString().match(/http:\/\/127.0.0.1:\d+/)[0] + "/api/sync";
  }
  await start();
  const headers = {
    authorization: "Basic " + Buffer.from("folio:" + pass).toString("base64"),
    "content-type": "application/json",
    "x-folio": "sync",
  };
  const read = async () => await (await fetch(url, { headers })).json();
  assert.equal((await fetch(url)).status, 401);
  const user = (await read()).owner;
  const put = async (fields) =>
    (
      await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify({ user, rev: 0, ...fields }),
      })
    ).status;
  assert.equal(await put({ topics: ["ML"] }), 200);
  const body = [{ u: "https://example.org", t: "Paper", n: "note", c: 0 }];
  assert.equal(await put({ body }), 200);
  assert.equal(await put({ body: [] }), 409);
  proc.kill();
  await once(proc, "exit");
  await start();
  const state = await read();
  assert.deepEqual(JSON.parse(state.lib.body), body);
  assert.deepEqual(JSON.parse(state.prefs.topics), ["ML"]);
});
