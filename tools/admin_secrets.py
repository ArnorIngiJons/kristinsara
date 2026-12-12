#!/usr/bin/env python3
"""
Create the login secrets for the admin Worker (standard library only).

    python tools/admin_secrets.py

Asks for the admin e-mail and a password (typed hidden, never stored) and
prints three values to paste into the Cloudflare dashboard as secrets:
ADMIN_EMAIL, ADMIN_PASSWORD_HASH and SESSION_SECRET.

The iteration count is kept modest because Workers on the free plan only get
a few milliseconds of CPU per request; use a long password instead.
"""
import base64
import getpass
import hashlib
import secrets
import subprocess
import sys

ITERATIONS = 20_000


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    email = input("Netfang (e-mail): ").strip().lower()
    password = getpass.getpass("Lykilorð (password, min. 12 chars): ")
    if len(password) < 12:
        print("Lykilorðið þarf að vera að minnsta kosti 12 stafir.")
        return 1
    if getpass.getpass("Lykilorð aftur (again): ") != password:
        print("Lykilorðin eru ekki eins.")
        return 1

    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, ITERATIONS, dklen=32)
    password_hash = f"pbkdf2${ITERATIONS}${base64.b64encode(salt).decode()}${base64.b64encode(digest).decode()}"

    print("\nSettu þessi þrjú gildi inn sem Secret í Cloudflare (Worker -> Settings -> Variables and Secrets):\n")
    print(f"ADMIN_EMAIL          {email}")
    print(f"ADMIN_PASSWORD_HASH  {password_hash}")
    print(f"SESSION_SECRET       {secrets.token_urlsafe(32)}")

    # Copying a long line out of a narrow terminal easily adds line breaks, so
    # put the hash on the clipboard as well (Windows `clip`).
    try:
        subprocess.run(["clip"], input=password_hash.encode("ascii"), check=True)
        print("\nADMIN_PASSWORD_HASH er líka komið á klippiborðið: límdu það beint inn (Ctrl+V).")
    except (OSError, subprocess.CalledProcessError):
        pass
    return 0


if __name__ == "__main__":
    sys.exit(main())
