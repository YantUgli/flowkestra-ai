import hashlib
import hmac
import ipaddress

from fastapi import Request

from app.config import pengaturan


def visitor_hash(request: Request) -> str:
    # x-real-ip diisi ulang oleh Vercel, sehingga pengunjung tidak dapat memalsukannya.
    raw = (request.headers.get("x-real-ip") or "").strip()
    if not raw and request.client is not None:
        raw = request.client.host or ""

    address = _normalize(raw)
    key = pengaturan().token_secret.get_secret_value().encode()
    return hmac.new(key, f"pengunjung:{address}".encode(), hashlib.sha256).hexdigest()


def _normalize(raw: str) -> str:
    try:
        addr = ipaddress.ip_address(raw)
    except ValueError:
        return raw

    if isinstance(addr, ipaddress.IPv6Address) and addr.ipv4_mapped is not None:
        # Alamat IPv4 yang terbungkus dalam IPv6 (::ffff:x.x.x.x)
        return str(addr.ipv4_mapped)
    if isinstance(addr, ipaddress.IPv6Address):
        # Satu pengunjung biasanya memegang seluruh /64
        return str(ipaddress.ip_network(f"{addr}/64", strict=False))
    return str(addr)
