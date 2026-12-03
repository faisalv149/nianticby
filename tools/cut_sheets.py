"""Cut GPT product sheets into the per-item images the V2 page reads.

Usage:  python tools/cut_sheets.py sheets

Each sheet is a square image laid out roughly as a 2x2 grid:
  top-left = hero product, the other three = ingredient pieces.
Objects are found by their outlines, so they may spill over the centre lines.
Files are matched to bakes by a leading number (01..10) or by a keyword in
the file name (cranberry, rustic, scone, bagel, focaccia, garlic, cinnamon,
sunflower, blueberry, cookie).

Backgrounds: real transparency is used as-is. A flat white / light backdrop
or a baked-in grey checkerboard is removed by flood-filling from the border.

Output: assets/v2/<slug>-0.webp (hero) .. <slug>-3.webp and
assets/v2/manifest.json with each item's pixel size.
"""
import json
import re
import sys
from collections import Counter, deque
from pathlib import Path

from PIL import Image, ImageChops, ImageFilter

SLUGS = [
    ("cranberry", ["cranberry", "walnut"]),
    ("rustic", ["rustic", "white"]),
    ("scones", ["scone"]),
    ("bagel", ["bagel", "everything", "sandwich"]),
    ("focaccia", ["focaccia"]),
    ("garlic", ["garlic", "rosemary"]),
    ("cinnamon", ["cinnamon", "roll", "maple", "pecan"]),
    ("sunflower", ["sunflower", "sesame"]),
    ("blueberry", ["blueberry", "lemon"]),
    ("cookies", ["cookie", "chocolate"]),
]
HERO_MAX = 1100   # longest side of the hero cut-out
PIECE_MAX = 560   # longest side of each ingredient cut-out
TOL = 22          # max per-channel distance from a backdrop colour
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "v2"


def slug_for(name: str):
    stem = name.lower()
    m = re.match(r"\D*?(\d{1,2})\b", stem)
    if m and 1 <= int(m.group(1)) <= len(SLUGS):
        return SLUGS[int(m.group(1)) - 1][0]
    for slug, words in SLUGS:
        if any(w in stem for w in words):
            return slug
    return None


def backdrop_colours(rgb: Image.Image):
    """Dominant colours along the border (1 for a flat backdrop, 2 for a checkerboard)."""
    w, h = rgb.size
    px = rgb.load()
    pts = [(x, 0) for x in range(0, w, 4)] + [(x, h - 1) for x in range(0, w, 4)]
    pts += [(0, y) for y in range(0, h, 4)] + [(w - 1, y) for y in range(0, h, 4)]
    q = Counter(tuple(c // 8 * 8 for c in px[p]) for p in pts)
    total = len(pts)
    return [tuple(v + 4 for v in c) for c, n in q.most_common(4) if n / total > 0.08]


def remove_backdrop(im: Image.Image):
    rgb = im.convert("RGB")
    w, h = rgb.size
    cols = backdrop_colours(rgb)
    if not cols:
        return im, "no clear backdrop found, kept as-is"
    data = rgb.tobytes()

    def is_bg(i):
        r, g, b = data[3 * i], data[3 * i + 1], data[3 * i + 2]
        for cr, cg, cb in cols:
            if abs(r - cr) <= TOL and abs(g - cg) <= TOL and abs(b - cb) <= TOL:
                return True
        return False

    seen = bytearray(w * h)
    dq = deque()
    for x in range(w):
        dq.append(x); dq.append((h - 1) * w + x)
    for y in range(h):
        dq.append(y * w); dq.append(y * w + w - 1)
    while dq:
        i = dq.pop()
        if seen[i] or not is_bg(i):
            continue
        seen[i] = 1
        x = i % w
        if x > 0: dq.append(i - 1)
        if x < w - 1: dq.append(i + 1)
        if i >= w: dq.append(i - w)
        if i < w * (h - 1): dq.append(i + w)

    alpha = Image.frombytes("L", (w, h), bytes(seen)).point(lambda v: 0 if v else 255)
    alpha = alpha.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
    out = rgb.convert("RGBA")
    out.putalpha(alpha)
    kind = "checkerboard" if len(cols) > 1 else "flat backdrop"
    return out, f"removed {kind} {cols}"


def clean_alpha(im: Image.Image):
    """Make near-opaque pixels solid, drop faint haze and remove stray specks."""
    a = im.getchannel("A").point(lambda v: 0 if v < 40 else (255 if v >= 245 else v))
    # Remove small islands (GPT's coloured edge specks) but keep thin parts that are
    # attached to an object, like wheat whiskers or a rosemary needle.
    w, h = a.size
    px = bytearray(a.tobytes())
    seen = bytearray(w * h)
    min_area = max(60, (w * h) // 8000)
    for start in range(w * h):
        if not px[start] or seen[start]:
            continue
        seen[start] = 1
        stack, comp = [start], [start]
        while stack:
            i = stack.pop()
            x = i % w
            for j in ((i - 1) if x else -1, (i + 1) if x < w - 1 else -1, i - w, i + w):
                if 0 <= j < w * h and px[j] and not seen[j]:
                    seen[j] = 1
                    stack.append(j)
                    comp.append(j)
        if len(comp) < min_area:
            for i in comp:
                px[i] = 0
    a = Image.frombytes("L", (w, h), bytes(px))
    out = im.copy()
    out.putalpha(a)
    return out


def find_objects(im: Image.Image):
    """Find the 4 objects by their outlines (not by fixed quarters, since GPT's objects
    often spill over the centre lines). Returns [hero, piece1, piece2, piece3], each
    cropped and isolated, ordered top-left, top-right, bottom-left, bottom-right."""
    W, H = im.size
    S = 256
    k = W / S
    small = im.getchannel("A").resize((S, round(H / k)), Image.BILINEAR)
    sw, sh = small.size
    # dilate so a loose cluster (e.g. 4 cranberries) counts as one object
    mask = small.point(lambda v: 255 if v > 40 else 0).filter(ImageFilter.MaxFilter(5))
    px = mask.tobytes()
    label = [0] * (sw * sh)
    comps = []
    for start in range(sw * sh):
        if not px[start] or label[start]:
            continue
        lab = len(comps) + 1
        stack, pts = [start], []
        label[start] = lab
        while stack:
            i = stack.pop()
            pts.append(i)
            x, y = i % sw, i // sw
            for j in ((i - 1) if x else -1, (i + 1) if x < sw - 1 else -1, i - sw, i + sw):
                if 0 <= j < sw * sh and px[j] and not label[j]:
                    label[j] = lab
                    stack.append(j)
        comps.append(pts)
    comps.sort(key=len, reverse=True)
    big = comps[:4]
    if len(big) < 4:
        print(f"  ! found only {len(big)} objects")

    def centre(pts):
        return (sum(p % sw for p in pts) / len(pts) / sw, sum(p // sw for p in pts) / len(pts) / sh)

    slots = [None] * 4
    rest = []
    for pts in big:
        cx, cy = centre(pts)
        q = (1 if cx > 0.5 else 0) + (2 if cy > 0.5 else 0)
        (rest.append(pts) if slots[q] else slots.__setitem__(q, pts))
    for pts in rest:                      # two objects in one quarter: fill the gaps in order
        slots[slots.index(None)] = pts

    out = []
    for pts in slots:
        if pts is None:
            out.append(None)
            continue
        m = Image.new("L", (sw, sh), 0)
        mp = m.load()
        for p in pts:
            mp[p % sw, p // sw] = 255
        m = m.filter(ImageFilter.MaxFilter(3)).resize((W, H), Image.BILINEAR).point(lambda v: 255 if v > 0 else 0)
        iso = im.copy()
        iso.putalpha(ImageChops.darker(im.getchannel("A"), m))
        box = iso.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox()
        pad = 6
        box = (max(0, box[0] - pad), max(0, box[1] - pad), min(W, box[2] + pad), min(H, box[3] + pad))
        out.append(iso.crop(box))
    return out


def cut(path: Path, slug: str, manifest: dict):
    im = Image.open(path).convert("RGBA")
    if im.width != im.height:
        print(f"  ! {path.name}: not square ({im.width}x{im.height}), using it anyway")
    a = im.getchannel("A")
    clear = sum(a.histogram()[:16]) / (im.width * im.height)
    if clear > 0.15:
        note = "transparent"
    else:
        im, note = remove_backdrop(im)
    print(f"  {path.name} -> {slug}  ({note})")
    im = clean_alpha(im)

    items = find_objects(im)
    sizes = []
    for n, item in enumerate(items):
        if item is None:
            print(f"  ! no object found for slot {n}")
            sizes.append(None)
            continue
        cap = HERO_MAX if n == 0 else PIECE_MAX
        k = min(1, cap / max(item.size))
        if k < 1:
            item = item.resize((round(item.width * k), round(item.height * k)), Image.LANCZOS)
        item.save(OUT / f"{slug}-{n}.webp", "WEBP", quality=86, method=6)
        sizes.append([item.width, item.height])
    manifest[slug] = sizes


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    src = Path(sys.argv[1])
    OUT.mkdir(parents=True, exist_ok=True)
    mpath = OUT / "manifest.json"
    manifest = json.loads(mpath.read_text()) if mpath.exists() else {}
    files = sorted(p for p in src.iterdir() if p.suffix.lower() in {".png", ".webp", ".jpg", ".jpeg"})
    for p in files:
        slug = slug_for(p.name)
        if not slug:
            print(f"  ? {p.name}: could not tell which bake this is, skipped")
            continue
        cut(p, slug, manifest)
    mpath.write_text(json.dumps(manifest, indent=1))
    missing = [s for s, _ in SLUGS if s not in manifest]
    print(f"done: {len(manifest)} bakes cut" + (f"; still missing: {', '.join(missing)}" if missing else ""))


if __name__ == "__main__":
    main()
