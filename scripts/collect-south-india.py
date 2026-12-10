"""Collect explicitly listed government publications and make a local source index."""
import argparse
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from hashlib import sha256
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from urllib.robotparser import RobotFileParser

ROOT = Path(__file__).resolve().parents[1]
LIMIT = 32 * 1024 * 1024
AGENT = "LiRA-OfficialSourceCatalog/1.0"


def official(url):
    address = urlsplit(url)
    return (address.scheme == "https" and not address.username and not address.password
            and address.port in (None, 443) and address.hostname
            and address.hostname.endswith((".gov.in", ".nic.in")))


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def fetch(url, limit=LIMIT):
    if not official(url):
        raise ValueError("UNAPPROVED_URL")
    with build_opener(NoRedirect()).open(Request(url, headers={"User-Agent": AGENT}), timeout=12) as response:
        raw = response.read(limit + 1)
        if len(raw) > limit:
            raise ValueError("SIZE_LIMIT")
        return raw, response.headers.get_content_type(), response.headers.get_content_charset() or "utf-8"


class PublicText(HTMLParser):
    def __init__(self):
        super().__init__()
        self.skip = None
        self.blocks = []

    def handle_starttag(self, tag, attrs):
        if self.skip is None and tag in {"script", "style", "template", "form", "noscript"}:
            self.skip = tag

    def handle_endtag(self, tag):
        if tag == self.skip:
            self.skip = None

    def handle_data(self, data):
        if not self.skip and data.strip():
            self.blocks.append(" ".join(data.split()))


def get_pages(data, media, charset, pdf_tool, ocr_tool):
    if data.startswith(b"%PDF-"):
        if not pdf_tool:
            return [], "PDF_TOOL_UNAVAILABLE"
        with tempfile.TemporaryDirectory(prefix="lira-law-") as folder:
            source = Path(folder) / "source.pdf"
            source.write_bytes(data)
            parsed = subprocess.run([pdf_tool, "-layout", "-enc", "UTF-8", str(source), "-"],
                                    capture_output=True, timeout=30, check=True)
            pages = parsed.stdout.decode("utf-8").split("\f")
            if pages and not pages[-1].strip():
                pages.pop()
            if any(page.strip() for page in pages):
                return pages, "AVAILABLE"
            if not ocr_tool or not 1 <= len(pages) <= 20:
                return pages, "SCAN_NEEDS_REVIEW"
            pdf_raster = str(Path(pdf_tool).with_name("pdftoppm" + Path(pdf_tool).suffix))
            out = Path(folder) / "page"
            subprocess.run([pdf_raster, "-scale-to", "1500", "-gray", str(source), str(out)],
                           capture_output=True, timeout=120, check=True)
            decoded = [""] * len(pages)
            for image in Path(folder).glob("page-*.pgm"):
                number = int(image.stem.rsplit("-", 1)[1])
                try:
                    result = subprocess.run([ocr_tool, str(image), "stdout", "--tessdata-dir",
                                             str(ROOT / "packages/evidence/tessdata"), "-l", "eng", "--psm", "3"],
                                            capture_output=True, timeout=30, check=True)
                    decoded[number - 1] = result.stdout.decode("utf-8").strip()
                except subprocess.SubprocessError:
                    continue
            status = "OCR_NEEDS_REVIEW" if all(decoded) else "OCR_PARTIAL_NEEDS_REVIEW" if any(decoded) else "SCAN_NEEDS_REVIEW"
            return decoded, status
    if media == "text/html":
        parser = PublicText()
        parser.feed(data.decode(charset, errors="replace"))
        return ["\n".join(parser.blocks)], "HTML_SERVICE_PAGE" if parser.blocks else "NO_TEXT"
    return [], "UNSUPPORTED_MEDIA"


def collect_host(entries, output, pdf_tool, ocr_tool):
    robot = RobotFileParser()
    first = urlsplit(entries[0][3])
    allowed = True
    rules_present = False
    robots_failure = "CRAWL_DISALLOWED"
    try:
        data, _, _ = fetch("https://" + first.netloc + "/robots.txt", 512 * 1024)
        robot.parse(data.decode("utf-8", errors="replace").splitlines())
        rules_present = True
    except HTTPError as error:
        allowed = error.code in (404, 410)
        robots_failure = "ROBOTS_HTTP_" + str(error.code)
    except (URLError, OSError, ValueError):
        allowed = False
        robots_failure = "ROBOTS_UNREACHABLE"
    for source_id, jurisdiction, kind, url in entries:
        row = {"id": source_id, "jurisdiction": jurisdiction, "kind": kind, "url": url,
               "checkedAt": datetime.now(timezone.utc).isoformat()}
        if not allowed or (rules_present and not robot.can_fetch(AGENT, url)):
            yield {**row, "status": robots_failure if not allowed else "CRAWL_DISALLOWED"}
            continue
        try:
            data, media, charset = fetch(url)
        except HTTPError as error:
            yield {**row, "status": "HTTP_" + str(error.code)}
            continue
        except (URLError, OSError, ValueError) as error:
            yield {**row, "status": str(error) if isinstance(error, ValueError) else "FETCH_FAILED"}
            continue
        try:
            pages, status = get_pages(data, media, charset, pdf_tool, ocr_tool)
        except (subprocess.SubprocessError, OSError, ValueError, LookupError):
            pages, status = [], "EXTRACTION_FAILED"
        digest = sha256(data).hexdigest()
        if any(page.strip() for page in pages):
            write_json(output / (source_id + "-" + digest + ".json"), pages)
        yield {**row, "status": status, "sha256": digest,
               "bytes": len(data), "segments": len(pages), "indexedSegments": sum(bool(page.strip()) for page in pages)}


def write_json(path, data):
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as stream:
        json.dump(data, stream, ensure_ascii=False, indent=2)
    temporary = Path(stream.name)
    try:
        temporary.replace(path)
    finally:
        temporary.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--pdftotext", default=shutil.which("pdftotext"))
    parser.add_argument("--ocr", metavar="TESSERACT_PATH")
    parser.add_argument("--query")
    parser.add_argument("--new-only", action="store_true", help="Collect sources added since the last run")
    parser.add_argument("--state", choices=("AP", "KA", "KL", "TN", "TS", "PY", "IN"))
    args = parser.parse_args()
    output = ROOT / "artifacts" / "south-india-corpus"
    manifest = output / "manifest.json"
    if args.query:
        words = set(re.findall(r"\w+", args.query.casefold()))
        if not words:
            parser.error("query needs at least one word")
        matches = []
        for row in json.loads(manifest.read_text(encoding="utf-8"))["sources"]:
            if not row.get("indexedSegments") or (args.state and args.state != row["jurisdiction"]):
                continue
            pages = json.loads((output / (row["id"] + "-" + row["sha256"] + ".json")).read_text(encoding="utf-8"))
            for number, page in enumerate(pages, 1):
                score = len(words & set(re.findall(r"\w+", page.casefold())))
                if score:
                    location = row["url"] if row["status"] == "HTML_SERVICE_PAGE" else row["url"] + "#page=" + str(number)
                    matches.append((score, location, row["id"]))
        print(json.dumps(sorted(matches, reverse=True)[:10], indent=2))
        return
    output.mkdir(parents=True, exist_ok=True)
    grouped = defaultdict(list)
    previous = json.loads(manifest.read_text(encoding="utf-8"))["sources"] if manifest.exists() else []
    known_sources = {(row["id"], row["url"]) for row in previous}
    updated_ids = set()
    for entry in json.loads((ROOT / "packs" / "south-india-sources.json").read_text(encoding="utf-8")):
        source_id, jurisdiction, _, url = entry
        if args.state and args.state != jurisdiction:
            continue
        if args.new_only and (source_id, url) in known_sources:
            continue
        grouped[urlsplit(url).netloc].append(entry)
        updated_ids.add(source_id)
    with ThreadPoolExecutor(max_workers=4) as pool:
        groups = list(pool.map(lambda entries: list(collect_host(entries, output, args.pdftotext, args.ocr)), grouped.values()))
    keep = args.state or args.new_only
    rows = sorted([*(row for row in previous if keep and row["id"] not in updated_ids),
                   *(row for group in groups for row in group)], key=lambda row: row["id"])
    write_json(manifest, {"fetchedAt": datetime.now(timezone.utc).isoformat(), "sources": rows})
    for row in rows:
        print(row["jurisdiction"], row["id"], row["status"], row.get("indexedSegments", 0))


if __name__ == "__main__":
    main()
