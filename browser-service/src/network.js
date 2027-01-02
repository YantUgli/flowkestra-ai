import dns from "node:dns";
import http from "node:http";
import net from "node:net";

const CONNECT_TIMEOUT_MS = 10_000;

// Ditambahkan proxy saat menolak, supaya navigate bisa membedakannya dari halaman situs itu sendiri.
export const REFUSAL_HEADER = "x-proxy-refusal";

const REFUSALS = {
  ALAMAT_DIBLOKIR: { status: 403, text: "Alamat ini tidak boleh dibuka dari sini." },
  HALAMAN_GAGAL: { status: 502, text: "Halaman ini tidak bisa dibuka." },
};

const BLOCKED_V4 = new net.BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
]) {
  BLOCKED_V4.addSubnet(address, prefix, "ipv4");
}

const GLOBAL_V6 = new net.BlockList();
GLOBAL_V6.addSubnet("2000::", 3, "ipv6");

const BLOCKED_V6 = new net.BlockList();
for (const [address, prefix] of [
  ["2001::", 32],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["3fff::", 20],
]) {
  BLOCKED_V6.addSubnet(address, prefix, "ipv6");
}

export class ServiceError extends Error {
  constructor(code, cause) {
    super(code, cause ? { cause } : undefined);
    this.name = "ServiceError";
    this.code = code;
  }
}

export function isPublicAddress(ip) {
  if (typeof ip !== "string") return false;
  const version = net.isIP(ip);
  if (version === 4) {
    return !BLOCKED_V4.check(ip, "ipv4");
  }
  if (version === 6) {
    return GLOBAL_V6.check(ip, "ipv6") && !BLOCKED_V6.check(ip, "ipv6");
  }
  return false;
}

function stripBrackets(hostname) {
  if (hostname.startsWith("[") && hostname.endsWith("]")) {
    return hostname.slice(1, -1);
  }
  return hostname;
}

export async function resolveAddress(hostname, isAllowed = isPublicAddress) {
  if (typeof hostname !== "string") {
    throw new ServiceError("ALAMAT_TIDAK_DITEMUKAN");
  }
  const host = stripBrackets(hostname.trim());
  if (!host) {
    throw new ServiceError("ALAMAT_TIDAK_DITEMUKAN");
  }

  let addresses;
  try {
    addresses = await dns.promises.lookup(host, { all: true, order: "ipv4first" });
  } catch (err) {
    throw new ServiceError("ALAMAT_TIDAK_DITEMUKAN", err);
  }

  if (!addresses || addresses.length === 0) {
    throw new ServiceError("ALAMAT_TIDAK_DITEMUKAN");
  }

  // Semua hasil DNS harus lolos agar dual-stack/DNS ganda tidak bocor ke alamat internal.
  for (const entry of addresses) {
    if (!isAllowed(entry.address)) {
      throw new ServiceError("ALAMAT_DIBLOKIR");
    }
  }

  return addresses[0].address;
}

function parseConnectTarget(target) {
  if (typeof target !== "string") return null;
  let host;
  let portText;
  if (target.startsWith("[")) {
    const match = /^\[([^\]]+)\]:(\d+)$/.exec(target);
    if (!match) return null;
    host = match[1];
    portText = match[2];
  } else {
    const match = /^([^:]+):(\d+)$/.exec(target);
    if (!match) return null;
    host = match[1];
    portText = match[2];
  }
  const port = Number(portText);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  return { host, port };
}

function refuse(res, code) {
  if (res.headersSent) {
    if (!res.destroyed) res.destroy();
    return;
  }
  const { status, text } = REFUSALS[code];
  res.writeHead(status, {
    [REFUSAL_HEADER]: code,
    "content-type": "text/plain; charset=utf-8",
    connection: "close",
    "content-length": String(Buffer.byteLength(text)),
  });
  res.end(text);
}

function sendTunnelError(socket, status, text) {
  if (socket.destroyed || !socket.writable) {
    socket.destroy();
    return;
  }
  socket.end(`HTTP/1.1 ${status} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
}

function closeHalfOrDestroy(target) {
  if (target.destroyed) return;
  if (target.writableLength === 0) {
    target.destroy();
  } else {
    target.end();
  }
}

export function createProxy({ isAllowed = isPublicAddress, ports = [80, 443] } = {}) {
  const allowedPorts = new Set(ports);
  const activeSockets = new Set();

  const trackSocket = (socket) => {
    if (activeSockets.has(socket)) return;
    activeSockets.add(socket);
    socket.once("close", () => activeSockets.delete(socket));
  };

  async function forward(req, res) {
    req.on("error", () => {
      if (!res.destroyed) res.destroy();
    });
    res.on("error", () => {
      if (!req.destroyed) req.destroy();
    });

    let target;
    try {
      target = new URL(req.url ?? "");
    } catch {
      refuse(res, "ALAMAT_DIBLOKIR");
      return;
    }

    if (target.protocol !== "http:") {
      refuse(res, "ALAMAT_DIBLOKIR");
      return;
    }

    const port = target.port ? Number(target.port) : 80;
    if (!allowedPorts.has(port)) {
      refuse(res, "ALAMAT_DIBLOKIR");
      return;
    }

    let ip;
    try {
      ip = await resolveAddress(target.hostname, isAllowed);
    } catch (err) {
      refuse(res, err.code === "ALAMAT_DIBLOKIR" ? "ALAMAT_DIBLOKIR" : "HALAMAN_GAGAL");
      return;
    }

    if (res.destroyed) return;

    const headers = { ...req.headers };
    delete headers["proxy-connection"];
    delete headers["proxy-authorization"];
    if (!headers.host) {
      headers.host = target.host;
    }

    let connected = false;
    const upstream = http.request({
      host: ip,
      port,
      method: req.method,
      path: `${target.pathname}${target.search}`,
      headers,
      // Jangan pakai ulang socket pool agar setiap permintaan terhubung langsung ke IP hasil lookup terbaru.
      agent: false,
    });

    const connectTimer = setTimeout(() => {
      if (!connected) {
        upstream.destroy(new Error("connect timeout"));
      }
    }, CONNECT_TIMEOUT_MS);
    connectTimer.unref();

    upstream.on("socket", (socket) => {
      trackSocket(socket);
      socket.on("error", () => {});
      if (!socket.connecting) {
        connected = true;
        clearTimeout(connectTimer);
      } else {
        socket.once("connect", () => {
          connected = true;
          clearTimeout(connectTimer);
        });
      }
    });

    upstream.on("response", (proxyRes) => {
      clearTimeout(connectTimer);
      proxyRes.on("error", () => {
        if (!res.destroyed) res.destroy();
      });
      try {
        res.writeHead(proxyRes.statusCode, proxyRes.headers);
      } catch {
        // Situs bisa mengirim status atau header yang ditolak Node. Tanpa ini seluruh layanan ikut mati.
        proxyRes.destroy();
        refuse(res, "HALAMAN_GAGAL");
        return;
      }
      proxyRes.pipe(res);
    });

    upstream.on("error", () => {
      clearTimeout(connectTimer);
      refuse(res, "HALAMAN_GAGAL");
    });
    // Jawaban 101 ditutup Node tanpa "response" maupun "error".
    upstream.on("close", () => {
      if (!res.headersSent && !res.destroyed) refuse(res, "HALAMAN_GAGAL");
    });

    req.on("error", () => upstream.destroy());
    res.on("close", () => {
      clearTimeout(connectTimer);
      if (!res.writableFinished) {
        upstream.destroy();
      }
    });

    req.pipe(upstream);
  }

  async function tunnel(req, clientSocket, head) {
    trackSocket(clientSocket);
    clientSocket.on("error", () => {
      if (!clientSocket.destroyed) clientSocket.destroy();
    });

    const parsed = parseConnectTarget(req.url);
    if (!parsed || !allowedPorts.has(parsed.port)) {
      sendTunnelError(clientSocket, 403, "Forbidden");
      return;
    }

    let ip;
    try {
      ip = await resolveAddress(parsed.host, isAllowed);
    } catch (err) {
      if (err instanceof ServiceError && err.code === "ALAMAT_DIBLOKIR") {
        sendTunnelError(clientSocket, 403, "Forbidden");
      } else {
        sendTunnelError(clientSocket, 502, "Bad Gateway");
      }
      return;
    }

    if (clientSocket.destroyed) return;

    let connected = false;
    const upstream = net.connect({ host: ip, port: parsed.port });
    trackSocket(upstream);

    const connectTimer = setTimeout(() => {
      if (!connected) {
        upstream.destroy();
        sendTunnelError(clientSocket, 502, "Bad Gateway");
      }
    }, CONNECT_TIMEOUT_MS);
    connectTimer.unref();

    const destroyBoth = () => {
      clearTimeout(connectTimer);
      if (!upstream.destroyed) upstream.destroy();
      if (!clientSocket.destroyed) clientSocket.destroy();
    };

    upstream.on("error", () => {
      clearTimeout(connectTimer);
      if (!connected) {
        sendTunnelError(clientSocket, 502, "Bad Gateway");
      } else {
        destroyBoth();
      }
    });

    clientSocket.on("error", destroyBoth);
    upstream.on("close", destroyBoth);
    clientSocket.on("close", destroyBoth);

    upstream.on("end", () => {
      clearTimeout(connectTimer);
      closeHalfOrDestroy(clientSocket);
    });

    clientSocket.on("end", () => {
      clearTimeout(connectTimer);
      closeHalfOrDestroy(upstream);
    });

    upstream.on("connect", () => {
      connected = true;
      clearTimeout(connectTimer);
      if (clientSocket.destroyed) {
        upstream.destroy();
        return;
      }
      clientSocket.write("HTTP/1.1 200 Connection Established\r\n\r\n");
      if (head && head.length > 0) {
        upstream.write(head);
      }
      upstream.pipe(clientSocket);
      clientSocket.pipe(upstream);
    });
  }

  const server = http.createServer((req, res) => {
    forward(req, res).catch(() => res.destroy());
  });
  server.on("connect", (req, clientSocket, head) => {
    tunnel(req, clientSocket, head).catch(() => clientSocket.destroy());
  });

  server.on("clientError", (_err, socket) => {
    if (!socket.destroyed) socket.destroy();
  });

  const origClose = server.close.bind(server);
  server.close = (callback) => {
    server.closeAllConnections?.();
    for (const socket of activeSockets) {
      socket.destroy();
    }
    return origClose(callback);
  };

  return server;
}
