"""
Fetch a public HTTP(S) URL server-side and extract main text for listing import.

Mitigates browser CORS; still requires SSRF protection (no internal IPs, no metadata).
"""
from __future__ import annotations

import ipaddress
import re
import socket
from urllib.parse import urlparse

import requests
import trafilatura
from bs4 import BeautifulSoup

MAX_RESPONSE_BYTES = 2_000_000
FETCH_TIMEOUT_SEC = 15
USER_AGENT = (
    "AtlasAbroadListingImport/1.0 (+https://example.invalid; contact: institutional recruiter tool)"
)

_BLOCKED_HOSTNAMES = frozenset(
    {
        "localhost",
        "127.0.0.1",
        "0.0.0.0",
        "::1",
        "metadata.google.internal",
    }
)


def _hostname_blocked(hostname: str) -> bool:
    h = hostname.lower().rstrip(".")
    if h in _BLOCKED_HOSTNAMES:
        return True
    if h.endswith(".local") or h.endswith(".internal"):
        return True
    return False


def _resolved_ips_all_public(hostname: str) -> bool:
    """Reject hostnames that resolve to loopback, private, link-local, or reserved space."""
    try:
        infos = socket.getaddrinfo(hostname, None, socket.AF_UNSPEC, socket.SOCK_STREAM)
    except (OSError, socket.gaierror):
        return False
    if not infos:
        return False
    for _fam, _type, _proto, _canon, sockaddr in infos:
        if not sockaddr:
            continue
        addr = sockaddr[0]
        try:
            ip = ipaddress.ip_address(addr)
        except ValueError:
            continue
        if (
            ip.is_private
            or ip.is_loopback
            or ip.is_link_local
            or ip.is_reserved
            or ip.is_multicast
            or ip.is_unspecified
        ):
            return False
    return True


def validate_public_http_url(url: str) -> str:
    raw = (url or "").strip()
    if not raw:
        raise ValueError("url is required")
    parsed = urlparse(raw)
    if parsed.scheme not in ("http", "https"):
        raise ValueError("Only http and https URLs are allowed")
    if not parsed.netloc:
        raise ValueError("Invalid URL")
    host = parsed.hostname
    if not host:
        raise ValueError("Invalid host")
    if _hostname_blocked(host):
        raise ValueError("This host is not allowed")
    if not _resolved_ips_all_public(host):
        raise ValueError("This host resolves to a non-public address")
    return raw


def _extract_text_from_html(html: str, source_url: str) -> tuple[str, str | None]:
    """Return (plain_text, optional_title)."""
    extracted = trafilatura.extract(html, url=source_url, include_comments=False, include_tables=True)
    if extracted and extracted.strip():
        meta = trafilatura.extract_metadata(html, default_url=source_url)
        title = (meta.title or "").strip() if meta and getattr(meta, "title", None) else None
        return extracted.strip(), title or None

    soup = BeautifulSoup(html, "html.parser")
    for tag in soup(["script", "style", "noscript", "svg"]):
        tag.decompose()
    title_tag = soup.find("title")
    title = title_tag.get_text(strip=True) if title_tag else None
    text = soup.get_text("\n", strip=True)
    lines = [re.sub(r"\s+", " ", ln).strip() for ln in text.splitlines() if ln.strip()]
    return "\n".join(lines), title


def fetch_url_plain_text(url: str) -> dict:
    """
    Fetch URL and return extracted text plus metadata.
    Raises ValueError for validation / HTTP errors.
    """
    safe_url = validate_public_http_url(url)
    try:
        response = requests.get(
            safe_url,
            timeout=FETCH_TIMEOUT_SEC,
            headers={"User-Agent": USER_AGENT, "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8"},
            stream=True,
        )
        response.raise_for_status()
    except requests.RequestException as e:
        raise ValueError(f"Could not fetch URL: {e}") from e

    raw = b""
    for chunk in response.iter_content(chunk_size=65536):
        raw += chunk
        if len(raw) > MAX_RESPONSE_BYTES:
            raise ValueError("Page is too large (max ~2 MB)")

    enc = response.encoding or getattr(response, "apparent_encoding", None) or "utf-8"
    try:
        html = raw.decode(enc, errors="replace")
    except LookupError:
        html = raw.decode("utf-8", errors="replace")

    text, title = _extract_text_from_html(html, safe_url)
    if not text or len(text.strip()) < 40:
        raise ValueError("Could not extract readable text from this page (try copy-paste instead)")

    return {
        "text": text,
        "source_url": safe_url,
        "fetched_title": title or "",
    }
