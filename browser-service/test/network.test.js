import assert from "node:assert/strict";
import test from "node:test";
import { ServiceError, isPublicAddress, resolveAddress } from "../src/network.js";

test("isPublicAddress blocks private, loopback, link-local, CGNAT, special, mapped, ULA, and 6to4", () => {
  const blocked = [
    // Private IPv4
    "10.0.0.1",
    "10.255.255.254",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.0.1",
    "192.168.10.20",
    // Loopback
    "127.0.0.1",
    "127.0.0.2",
    "127.255.255.254",
    "::1",
    // Link-local
    "169.254.0.1",
    "169.254.169.254",
    "fe80::1",
    // CGNAT
    "100.64.0.1",
    "100.127.255.254",
    // Special, unspecified, benchmark, documentation, multicast, reserved
    "0.0.0.0",
    "0.1.2.3",
    "192.0.0.1",
    "192.0.2.1",
    "198.18.0.1",
    "198.19.255.255",
    "198.51.100.1",
    "203.0.113.1",
    "224.0.0.1",
    "240.0.0.1",
    "255.255.255.255",
    "::",
    "ff02::1",
    // IPv4-mapped IPv6
    "::ffff:127.0.0.1",
    "::ffff:10.0.0.1",
    "::ffff:8.8.8.8",
    // ULA
    "fc00::1",
    "fd00::1",
    "fd12:3456:789a::1",
    // 6to4, Teredo, documentation IPv6
    "2002:0808:0808::1",
    "2001::1",
    "2001:db8::1",
    "3fff::1",
    // Non-IP values
    "",
    "localhost",
    "example.com",
    "127.0.0.1:80",
    "[::1]",
    "fe80::1%eth0",
    "999.999.999.999",
    null,
    undefined,
    123,
  ];

  for (const addr of blocked) {
    assert.equal(isPublicAddress(addr), false, `Seharusnya ditolak: ${String(addr)}`);
  }
});

test("isPublicAddress allows public IPv4 and global unicast IPv6", () => {
  const allowed = [
    "1.1.1.1",
    "8.8.8.8",
    "93.184.216.34",
    "100.63.255.255",
    "100.128.0.1",
    "172.15.255.255",
    "172.32.0.1",
    "192.167.255.255",
    "192.169.0.1",
    "2001:4860:4860::8888",
    "2606:2800:220:1:248:1893:25c8:1946",
    "2a00:1450:4001:80e::200e",
  ];

  for (const addr of allowed) {
    assert.equal(isPublicAddress(addr), true, `Seharusnya diizinkan: ${addr}`);
  }
});

test("resolveAddress strips brackets and classifies blocked and missing addresses", async () => {
  await assert.rejects(
    () => resolveAddress("[::1]", isPublicAddress),
    (err) => err instanceof ServiceError && err.code === "ALAMAT_DIBLOKIR",
  );

  await assert.rejects(
    () => resolveAddress("127.0.0.2", (ip) => ip === "127.0.0.1"),
    (err) => err instanceof ServiceError && err.code === "ALAMAT_DIBLOKIR",
  );

  const ip = await resolveAddress("127.0.0.1", (candidate) => candidate === "127.0.0.1");
  assert.equal(ip, "127.0.0.1");

  await assert.rejects(
    () => resolveAddress("tidak-ada.invalid", isPublicAddress),
    (err) => err instanceof ServiceError && err.code === "ALAMAT_TIDAK_DITEMUKAN",
  );
});
