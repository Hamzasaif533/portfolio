"""Small webp copies for the project strips and cards of the home page. Run after adding big pictures:  python tools/thumbs.py"""
import pathlib
from PIL import Image
root = pathlib.Path(__file__).resolve().parent.parent; out = root / "assets/thumbs"; out.mkdir(exist_ok=True); before = after = 0
for folder in ("designs", "code"):
    for f in sorted((root / "assets" / folder).rglob("*")):
        if f.suffix.lower() not in (".webp", ".jpg", ".jpeg", ".png"): continue
        to = out / ("-".join(f.relative_to(root / "assets").with_suffix("").parts) + ".webp"); im = Image.open(f)
        if getattr(im, "is_animated", False): continue
        if not to.exists() or to.stat().st_mtime < f.stat().st_mtime:
            im = im.convert("RGBA" if "A" in im.getbands() else "RGB"); k = min(1, 680 / im.height, 1200 / im.width); im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS).save(to, "WEBP", quality=80, method=6)
        if to.stat().st_size > f.stat().st_size * .8: to.unlink(); continue
        before += f.stat().st_size; after += to.stat().st_size
# posters: one small size for the walls and the rows of the shelf, so that all of them can be loaded before the page opens
n = 0
for f in sorted(p for p in (root / "assets/posters").rglob("*") if p.suffix.lower() in (".webp", ".jpg", ".jpeg", ".png")):
    if f.suffix.lower() != ".webp" and f.with_suffix(".webp").exists(): continue
    to = out / ("-".join(f.relative_to(root / "assets").with_suffix("").parts) + ".webp")
    if not to.exists() or to.stat().st_mtime < f.stat().st_mtime:
        im = Image.open(f).convert("RGB"); k = min(1, 432 / im.height); im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS).save(to, "WEBP", quality=66, method=6)
    n += to.stat().st_size
print(f"{before // 1024} KB -> {after // 1024} KB, posters {n // 1024} KB")
