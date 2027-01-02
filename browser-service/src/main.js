import { createService } from "./server.js";

const secret = process.env.BROWSER_SERVICE_SECRET;
if (typeof secret !== "string" || secret.length < 32) {
  console.error("BROWSER_SERVICE_SECRET wajib diisi minimal 32 karakter.");
  process.exit(1);
}

const port = Number(process.env.PORT) || 3216;
const host = process.env.HOST || "127.0.0.1";
const maxSessions = Number(process.env.MAX_SESSIONS) || 4;
const sandbox = process.env.CHROME_SANDBOX !== "off";
const executablePath = process.env.CHROME_PATH || undefined;

const service = createService({
  secret,
  maxSessions,
  sandbox,
  executablePath,
});

let closing = false;
async function shutdown() {
  if (closing) return;
  closing = true;
  await service.close();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

const realPort = await service.listen(port, host);
console.log(`Browser service berjalan di ${host}:${realPort}`);
