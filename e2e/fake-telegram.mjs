// A stand-in for Telegram's file download (getFile + /file/bot<token>/...),
// used only by e2e/telegram.spec.ts. Started by playwright.config.ts when
// TELEGRAM_API_BASE_FOR_TESTS is set. Usage: node e2e/fake-telegram.mjs <port>
import { readFileSync } from "node:fs";
import { createServer } from "node:http";

const port = Number(process.argv[2] ?? 3198);
const files = {
  // A real one-page PDF with a line of text, so the text can be read.
  "e2e-pdf": { path: "documents/file_1.pdf", body: readFileSync(new URL("../src/modules/files/fixtures/text.pdf", import.meta.url)) },
};

createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://127.0.0.1:${port}`);
  if (url.pathname === "/") return res.writeHead(200).end("fake telegram");
  if (/^\/bot[^/]+\/getFile$/.test(url.pathname)) {
    const f = files[url.searchParams.get("file_id") ?? ""];
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify(f ? { ok: true, result: { file_path: f.path, file_size: f.body.length } } : { ok: false }));
  }
  const f = Object.values(files).find((x) => url.pathname.endsWith(`/${x.path}`) && url.pathname.startsWith("/file/bot"));
  if (f) return res.writeHead(200).end(f.body);
  res.writeHead(404).end();
}).listen(port, "127.0.0.1");
