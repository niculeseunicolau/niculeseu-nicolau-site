#!/usr/bin/env python3
"""Dependency-free quality checks for public Pechoty HTML pages."""
from html.parser import HTMLParser
from pathlib import Path

PAGES = ("index.html", "servicos-digitais.html", "demo-menu-whatsapp.html", "privacidade.html", "termos.html")

class AuditParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.lang = ""
        self.title_depth = 0
        self.title_text = []
        self.h1_count = 0
        self.description = False
        self.ids = set()
        self.errors = []
        self.controls = []

    def handle_starttag(self, tag, pairs):
        attrs = dict(pairs)
        if tag == "html":
            self.lang = attrs.get("lang", "")
        if tag == "title":
            self.title_depth += 1
        if tag == "h1":
            self.h1_count += 1
        if tag == "meta" and attrs.get("name", "").lower() == "description" and attrs.get("content", "").strip():
            self.description = True
        if "id" in attrs:
            if attrs["id"] in self.ids:
                self.errors.append("duplicate id: " + attrs["id"])
            self.ids.add(attrs["id"])
        if tag == "img" and not attrs.get("alt", "").strip():
            self.errors.append("image without alt text")
        if tag in ("a", "button"):
            self.controls.append({"tag": tag, "text": [], "aria": attrs.get("aria-label")})
        if tag == "a" and attrs.get("target", "").lower() == "_blank":
            rel = set(attrs.get("rel", "").lower().split())
            if not ({"noopener", "noreferrer"} & rel):
                self.errors.append("target=_blank link without noopener/noreferrer")
        for name in attrs:
            if name.lower().startswith("on"):
                self.errors.append("inline event handler found: " + name)
        if tag == "script" and "src" not in attrs:
            self.errors.append("inline script found")

    def handle_endtag(self, tag):
        if tag == "title" and self.title_depth:
            self.title_depth -= 1
        if tag in ("a", "button") and self.controls:
            item = self.controls.pop()
            if not (item["aria"] or "".join(item["text"]).strip()):
                self.errors.append(tag + " without accessible name")

    def handle_data(self, data):
        if self.title_depth:
            self.title_text.append(data)
        for item in self.controls:
            item["text"].append(data)

def main():
    failed = False
    for filename in PAGES:
        path = Path(filename)
        parser = AuditParser()
        parser.feed(path.read_text(encoding="utf-8"))
        parser.close()
        if not parser.lang:
            parser.errors.append("html lang attribute missing")
        if not "".join(parser.title_text).strip():
            parser.errors.append("page title missing")
        if parser.h1_count != 1:
            parser.errors.append("expected exactly one h1; found " + str(parser.h1_count))
        if not parser.description:
            parser.errors.append("meta description missing")
        if parser.errors:
            failed = True
            print("FAIL " + filename + ":")
            for error in parser.errors:
                print("  - " + error)
        else:
            print("PASS " + filename)
    return 1 if failed else 0

if __name__ == "__main__":
    raise SystemExit(main())
