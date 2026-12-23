#!/usr/bin/env python3
"""One-time local helper to generate a YouTube Data API v3 OAuth2 refresh token.

Pure Python stdlib (no pip packages needed). Reuse the SAME Google Cloud Desktop OAuth
Client ID and Client Secret you created for Google Drive (just make sure YouTube Data API v3
is enabled in that project first).

Run locally:
  python automation/get_youtube_token.py

Saves nothing to disk — prints YOUTUBE_REFRESH_TOKEN to paste into GitHub Secrets.
"""

from __future__ import annotations

import http.server
import json
import secrets
import urllib.error
import urllib.parse
import urllib.request
import webbrowser

SCOPE = "https://www.googleapis.com/auth/youtube.force-ssl"
AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URL = "https://oauth2.googleapis.com/token"


def main() -> None:
    print("Paste your Google Cloud Desktop OAuth credentials (same client as Google Drive):")
    client_id = input("Client ID: ").strip()
    client_secret = input("Client Secret: ").strip()
    if not client_id or not client_secret:
        raise SystemExit("Client ID and Client Secret are required.")

    state = secrets.token_urlsafe(16)
    result: dict[str, str] = {}

    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self) -> None:
            parsed = urllib.parse.urlparse(self.path)
            qs = urllib.parse.parse_qs(parsed.query)
            if qs.get("state", [""])[0] != state:
                self.send_response(400)
                self.end_headers()
                self.wfile.write(b"Invalid OAuth state.")
                return
            if "error" in qs:
                result["error"] = qs["error"][0]
                self.send_response(400)
                self.end_headers()
                self.wfile.write(f"Authorization failed: {result['error']}".encode("utf-8"))
                return
            if "code" in qs:
                result["code"] = qs["code"][0]
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.end_headers()
                self.wfile.write(b"<h2>YouTube Authorized! You can close this tab and return to your terminal.</h2>")
                return
            self.send_response(404)
            self.end_headers()

        def log_message(self, format: str, *args) -> None:
            return

    server = http.server.HTTPServer(("127.0.0.1", 0), Handler)
    port = server.server_address[1]
    redirect_uri = f"http://127.0.0.1:{port}"

    params = urllib.parse.urlencode(
        {
            "client_id": client_id,
            "redirect_uri": redirect_uri,
            "response_type": "code",
            "scope": SCOPE,
            "access_type": "offline",
            "prompt": "consent",
            "state": state,
        }
    )
    url = f"{AUTH_URL}?{params}"
    print(f"\nOpening browser to authorize YouTube upload + playlist access (youtube.force-ssl scope)...\nIf it doesn't open, visit:\n{url}\n")
    webbrowser.open(url)

    while "code" not in result and "error" not in result:
        server.handle_request()
    server.server_close()

    if "error" in result:
        raise SystemExit(f"OAuth error: {result['error']}")

    data = urllib.parse.urlencode(
        {
            "code": result["code"],
            "client_id": client_id,
            "client_secret": client_secret,
            "redirect_uri": redirect_uri,
            "grant_type": "authorization_code",
        }
    ).encode("utf-8")
    req = urllib.request.Request(TOKEN_URL, data=data, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            tokens = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise SystemExit(
            f"\nGoogle token exchange failed (HTTP {exc.code}):\n{detail}\n"
            "Double-check that your Client ID and Client Secret match the same Desktop app OAuth client."
        ) from exc

    refresh_token = tokens.get("refresh_token")
    if not refresh_token:
        raise SystemExit(f"No refresh_token returned. Response: {tokens}")

    print("\n=== SUCCESS ===")
    print("Add this as GitHub Secret YOUTUBE_REFRESH_TOKEN:\n")
    print(refresh_token)
    print("\nKeep it private (never commit it or paste it into chat).")


if __name__ == "__main__":
    main()
