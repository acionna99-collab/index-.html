"""Assemble the PWA static files for Netlify and proxy its API to Render."""

import os
import shutil
from pathlib import Path
from urllib.parse import urlsplit


PROJECT_ROOT = Path(__file__).resolve().parents[1]


def build_static_site(api_base_url, output_directory):
    """Copy the PWA files and create a same-origin API proxy rule."""
    parsed_url = urlsplit(api_base_url.rstrip("/"))
    if parsed_url.scheme != "https" or not parsed_url.netloc or parsed_url.path:
        raise ValueError(
            "FRUITSCAN_API_URL harus berupa origin HTTPS backend, "
            "contoh: https://fruitscan-api.onrender.com"
        )

    output_directory = Path(output_directory)
    output_directory.mkdir(parents=True, exist_ok=True)
    (output_directory / "static").mkdir(exist_ok=True)
    shutil.copy2(
        PROJECT_ROOT / "templates" / "index.html",
        output_directory / "index.html",
    )
    for filename in ("app.css", "app.js"):
        shutil.copy2(
            PROJECT_ROOT / "static" / filename,
            output_directory / "static" / filename,
        )

    shutil.copy2(
        PROJECT_ROOT / "static" / "manifest.json",
        output_directory / "manifest.json",
    )
    shutil.copy2(PROJECT_ROOT / "static" / "sw.js", output_directory / "sw.js")
    shutil.copytree(
        PROJECT_ROOT / "static" / "assets" / "images",
        output_directory / "assets",
        dirs_exist_ok=True,
    )

    public_directory = PROJECT_ROOT / "public"
    for filename in (
        "apple-touch-icon.png",
        "icon.svg",
        "pwa-192x192.png",
        "pwa-512x512.png",
        "pwa-maskable-512x512.png",
    ):
        shutil.copy2(public_directory / filename, output_directory / filename)

    redirects = f"/api/* {parsed_url.geturl()}/api/:splat 200\n"
    (output_directory / "_redirects").write_text(redirects, encoding="utf-8")


def main():
    api_base_url = os.environ.get("FRUITSCAN_API_URL", "").strip()
    if not api_base_url:
        raise RuntimeError(
            "Set FRUITSCAN_API_URL in Netlify build environment to the Render API URL."
        )
    output_directory = PROJECT_ROOT / "netlify-dist"
    build_static_site(api_base_url, output_directory)
    print(f"Netlify site files created in {output_directory}")


if __name__ == "__main__":
    main()
