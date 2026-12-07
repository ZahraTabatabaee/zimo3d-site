#!/usr/bin/env python3
"""Sync Zimo 3D product catalog from a public Google Drive folder.

Zero-config: works with any publicly shared Google Drive folder ("Anyone with the link: Viewer")
without needing Google Cloud Console, API keys, or service accounts.

Folder structure in Google Drive:
  Zimo Catalog/
    01 - لوازم‌التحریر/
      01 - جامدادی دایناسور تی‌رکس/
        01.webp
        02.webp
        info.txt   (optional: dimensions text)
"""

from __future__ import annotations

import html
import io
import json
import os
import re
import shutil
import sys
import time
import urllib.error
import urllib.request
from html.parser import HTMLParser
from pathlib import Path
from typing import Any

from PIL import Image, ImageOps

ROOT_DIR = Path(__file__).resolve().parent.parent
CATALOG_PATH = ROOT_DIR / "catalog.json"
PRODUCTS_DIR = ROOT_DIR / "assets" / "products"

DEFAULT_FOLDER_ID = "165sGsMnqusAPxAhLcK9emzxqzRI00bUT"
USER_AGENT = "Mozilla/5.0 (compatible; ZimoCatalogSync/1.0)"
MAX_IMAGE_SIDE = 1000
WEBP_QUALITY = 82

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp", ".tif", ".tiff", ".avif"}
INFO_NAMES = {"info", "info.txt", "ابعاد", "ابعاد.txt", "dimensions", "dimensions.txt"}

PERSIAN_DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
ORDER_PREFIX_RE = re.compile(r"^\s*([0-9۰-۹٠-٩]+)\s*[-–—._):\s]+\s*(.+?)\s*$")
NATURAL_CHUNK_RE = re.compile(r"([0-9۰-۹٠-٩]+)")


class EmbeddedFolderParser(HTMLParser):
    """Parse Google Drive's embeddedfolderview HTML into a list of entries."""

    def __init__(self) -> None:
        super().__init__()
        self.entries: list[dict[str, str]] = []
        self._current: dict[str, str] | None = None
        self._in_title = False
        self._title_parts: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr_map = dict(attrs)
        cls = attr_map.get("class") or ""
        if tag == "div" and "flip-entry" in cls.split():
            entry_id = (attr_map.get("id") or "").removeprefix("entry-")
            if entry_id:
                self._current = {"id": entry_id, "kind": "file", "name": "", "href": ""}
                self.entries.append(self._current)
        elif self._current is not None and tag == "a" and not self._current["href"]:
            href = attr_map.get("href") or ""
            self._current["href"] = href
            if "/drive/folders/" in href:
                self._current["kind"] = "folder"
            elif "docs.google.com/document/d/" in href:
                self._current["kind"] = "gdoc"
            else:
                self._current["kind"] = "file"
        elif self._current is not None and tag == "div" and "flip-entry-title" in cls.split():
            self._in_title = True
            self._title_parts = []

    def handle_data(self, data: str) -> None:
        if self._in_title:
            self._title_parts.append(data)

    def handle_endtag(self, tag: str) -> None:
        if tag == "div" and self._in_title:
            self._in_title = False
            if self._current is not None:
                self._current["name"] = html.unescape("".join(self._title_parts)).strip()


def fetch_bytes(url: str, retries: int = 3, timeout: int = 30) -> bytes:
    last_err: Exception | None = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read()
        except Exception as exc:  # noqa: BLE001
            last_err = exc
            if attempt < retries - 1:
                time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"Failed to fetch {url}: {last_err}") from last_err


def list_drive_folder(folder_id: str) -> list[dict[str, str]]:
    url = f"https://drive.google.com/embeddedfolderview?id={folder_id}#list"
    raw = fetch_bytes(url).decode("utf-8", "replace")
    parser = EmbeddedFolderParser()
    parser.feed(raw)
    return [e for e in parser.entries if e["id"] and e["name"]]


def parse_ordered_name(raw_name: str) -> tuple[tuple[int, int, str], str]:
    """Return (sort_key, display_name). Supports '01 - Name', '1. Name', '۰۱ - نام'."""
    name = raw_name.strip()
    m = ORDER_PREFIX_RE.match(name)
    if m:
        num = int(m.group(1).translate(PERSIAN_DIGITS))
        clean = m.group(2).strip()
        return (0, num, clean), clean
    return (1, 0, name), name


def natural_sort_key(text: str) -> list[Any]:
    parts = NATURAL_CHUNK_RE.split(text.lower())
    out: list[Any] = []
    for part in parts:
        if part and NATURAL_CHUNK_RE.fullmatch(part):
            out.append((0, int(part.translate(PERSIAN_DIGITS))))
        else:
            out.append((1, part))
    return out


def download_drive_file(file_id: str, kind: str) -> bytes:
    if kind == "gdoc":
        return fetch_bytes(f"https://docs.google.com/document/d/{file_id}/export?format=txt")
    urls = [
        f"https://drive.usercontent.google.com/download?id={file_id}&export=download",
        f"https://drive.google.com/uc?export=download&id={file_id}",
    ]
    last_err: Exception | None = None
    for url in urls:
        try:
            data = fetch_bytes(url)
            # Guard against Drive HTML error/interstitial pages
            if data[:15].lstrip().lower().startswith(b"<!doctype html") or data[:6].lstrip().lower().startswith(b"<html"):
                raise RuntimeError("Received HTML instead of file content")
            return data
        except Exception as exc:  # noqa: BLE001
            last_err = exc
    raise RuntimeError(f"Could not download Drive file {file_id}: {last_err}") from last_err


def parse_dimensions(text: str) -> str | None:
    lines = [line.strip().lstrip("\ufeff") for line in text.splitlines() if line.strip()]
    if not lines:
        return None
    for line in lines:
        for prefix in ("ابعاد:", "ابعاد :", "dimensions:", "dimension:", "size:"):
            if line.lower().startswith(prefix):
                val = line[len(prefix):].strip()
                if val:
                    return val
    return lines[0]


def save_as_webp(raw_bytes: bytes, dest: Path) -> None:
    with Image.open(io.BytesIO(raw_bytes)) as img:
        img = ImageOps.exif_transpose(img)
        if img.mode not in ("RGB", "RGBA"):
            img = img.convert("RGBA" if "A" in img.getbands() else "RGB")
        img.thumbnail((MAX_IMAGE_SIDE, MAX_IMAGE_SIDE), Image.Resampling.LANCZOS)
        dest.parent.mkdir(parents=True, exist_ok=True)
        img.save(dest, format="WEBP", quality=WEBP_QUALITY, method=6)


def sync() -> None:
    folder_id = os.environ.get("DRIVE_FOLDER_ID", DEFAULT_FOLDER_ID).strip()
    if not folder_id:
        raise RuntimeError("DRIVE_FOLDER_ID is empty")

    existing_catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    colors = existing_catalog.get("colors", [])

    root_entries = list_drive_folder(folder_id)
    category_folders = [
        e for e in root_entries
        if e["kind"] == "folder" and not e["name"].startswith((".", "_"))
    ]
    if not category_folders:
        raise RuntimeError(
            f"No category folders found in Drive folder {folder_id}. Aborting to avoid wiping catalog."
        )

    category_folders.sort(key=lambda e: parse_ordered_name(e["name"])[0])

    categories: list[str] = []
    products: list[dict[str, Any]] = []
    kept_files: set[Path] = set()
    kept_dirs: set[Path] = set()

    for cat_entry in category_folders:
        _, cat_name = parse_ordered_name(cat_entry["name"])
        categories.append(cat_name)

        prod_entries = [
            e for e in list_drive_folder(cat_entry["id"])
            if e["kind"] == "folder" and not e["name"].startswith((".", "_"))
        ]
        prod_entries.sort(key=lambda e: parse_ordered_name(e["name"])[0])

        for prod_entry in prod_entries:
            _, prod_name = parse_ordered_name(prod_entry["name"])
            items = list_drive_folder(prod_entry["id"])

            dimensions: str | None = None
            image_entries: list[dict[str, str]] = []

            for item in items:
                if item["name"].startswith((".", "_")):
                    continue
                lower_name = item["name"].lower()
                if lower_name in INFO_NAMES or (item["kind"] == "gdoc" and lower_name in INFO_NAMES):
                    try:
                        txt = download_drive_file(item["id"], item["kind"]).decode("utf-8", "replace")
                        dimensions = parse_dimensions(txt)
                    except Exception as exc:  # noqa: BLE001
                        print(f"Warning: failed to read info file {item['name']} for {prod_name}: {exc}", file=sys.stderr)
                elif item["kind"] == "file" and Path(lower_name).suffix in IMAGE_EXTS:
                    image_entries.append(item)

            if not image_entries:
                print(f"Skipping '{cat_name} / {prod_name}' (no images yet)")
                continue

            image_entries.sort(key=lambda e: natural_sort_key(e["name"]))

            prod_dir = PRODUCTS_DIR / prod_entry["id"]
            kept_dirs.add(prod_dir)
            rel_images: list[str] = []

            for img_entry in image_entries:
                dest = prod_dir / f"{img_entry['id']}.webp"
                if not dest.exists():
                    try:
                        raw = download_drive_file(img_entry["id"], img_entry["kind"])
                        save_as_webp(raw, dest)
                        print(f"Downloaded: {cat_name} / {prod_name} / {img_entry['name']}")
                    except Exception as exc:  # noqa: BLE001
                        print(f"Warning: failed image {img_entry['name']} for {prod_name}: {exc}", file=sys.stderr)
                        continue
                kept_files.add(dest)
                rel_images.append(dest.relative_to(ROOT_DIR).as_posix())

            if not rel_images:
                continue

            products.append({
                "name": prod_name,
                "category": cat_name,
                "dimensions": dimensions,
                "images": rel_images,
                "demo": False,
            })

    if not products:
        raise RuntimeError("Sync produced 0 products. Aborting to avoid wiping catalog.")

    # Clean up removed images and product folders
    if PRODUCTS_DIR.exists():
        for child in list(PRODUCTS_DIR.iterdir()):
            if child.is_dir():
                if child not in kept_dirs:
                    shutil.rmtree(child)
                    print(f"Removed old product dir: {child.name}")
                else:
                    for f in list(child.iterdir()):
                        if f.is_file() and f not in kept_files:
                            f.unlink()
                            print(f"Removed old image: {f.relative_to(ROOT_DIR)}")

    new_catalog = {
        "categories": categories,
        "colors": colors,
        "products": products,
    }
    CATALOG_PATH.write_text(
        json.dumps(new_catalog, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"Synced {len(products)} products across {len(categories)} categories.")


if __name__ == "__main__":
    sync()
