"""Rebuild Academic Works from the image galleries already published on this site.
Usage from repo root: python3 works/build-grid.py  (requires Pillow).
"""
from html import escape
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit
import hashlib
import re
from PIL import Image, ImageOps, ImageStat

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'works'
PROJECTS = {
    'tetra': 'Tetra', 'terzotempo': 'Terzo Tempo', 'efesto': 'EFESTO',
    'hypogeum': 'Hypogeum', 'ermatene': 'ERMA TENE',
    'houseatelier': 'House Atelier', 'archiveexhibitinhabit': 'Archive Exhibit Inhabit',
}
# One actual project-image per project, in the previous opening order.
OPENING = ('terzotempo', 'tetra', 'efesto', 'hypogeum', 'ermatene',
           'houseatelier', 'archiveexhibitinhabit')

# The wall is curated independently of the galleries. Use original filenames
# so adding new images to a gallery cannot change the selection or its order.
SELECTED = [
    ('tetra', 'tetra03.jpg'),
    ('terzotempo', '27_Sports_hall.webp'),
    ('efesto', '02_Masterplan.png'),
    ('hypogeum', 'hypogeum04.jpg'),
    ('archiveexhibitinhabit', 'archiveexhibitinhabit04.jpg'),
    ('terzotempo', '10_Perspective_section.webp'),
    ('tetra', 'tetra26.jpg'),
    ('terzotempo', '17_Reticular_system_detail.webp'),
    ('efesto', '14_Overpass view.png'),
    ('tetra', 'tetra09.jpg'),
    ('archiveexhibitinhabit', 'archiveexhibitinhabit08.jpg'),
    ('terzotempo', '13_Detail_section.webp'),
    ('hypogeum', 'hypogeum03.jpg'),
    ('tetra', 'tetra04.jpg'),
    ('terzotempo', '25_Exhibition_hall.webp'),
    ('efesto', '04_Groud floor plan.png'),
    ('terzotempo', '14_Unit_detail.webp'),
    ('tetra', 'tetra25.jpg'),
    ('terzotempo', '18_Reticular_foundation_detail.webp'),
    ('efesto', '15_Archive view.png'),
    ('tetra', 'tetra13.jpg'),
    ('terzotempo', '26_Internal_garden.webp'),
]
START, END = '<!-- WORKS_GRID_START -->', '<!-- WORKS_GRID_END -->'

class Gallery(HTMLParser):
    def __init__(self):
        super().__init__()
        self.cover, self.images = [], []

    def handle_starttag(self, tag, attrib):
        attrs = dict(attrib)
        classes = (attrs.get('class') or '').split()
        if 'image-index-row' in classes and attrs.get('data-src'):
            caption = re.sub(r'^\s*\d+\s*/\s*', '', attrs.get('data-caption') or '').strip()
            self.images.append((attrs['data-src'], caption or 'Project image'))
        if tag == 'img' and 'project-image' in classes and attrs.get('src'):
            self.cover.append((attrs['src'], attrs.get('alt') or 'Project cover'))

def make_thumb(asset, destination):
    if destination.exists():
        with Image.open(destination) as thumb:
            return thumb.size
    with Image.open(asset) as image:
        preview = ImageOps.exif_transpose(image)
        if preview.mode in ('RGBA', 'LA') or 'transparency' in preview.info:
            color = Image.new('RGBA', preview.size, 'white')
            color.alpha_composite(preview.convert('RGBA'))
            preview = color
        preview = preview.convert('RGB')
        preview.thumbnail((680,560), Image.Resampling.LANCZOS)
        preview.save(destination, 'WEBP', quality=81, method=5)
        return preview.size


def dark_corner(path):
    # Sample the arrow area after the same 4:3 crop used for render tiles.
    with Image.open(path) as image:
        crop = ImageOps.fit(image.convert('L'), (256, 192))
        return ImageStat.Stat(crop.crop((230, 12, 244, 26))).mean[0] < 117


def build():
    thumbs = OUT / 'thumbs'
    thumbs.mkdir(exist_ok=True)
    covers, gallery_images = [], {}
    for project in OPENING:
        page = ROOT / 'projects' / project / f'{project}.html'
        gallery = Gallery()
        gallery.feed(page.read_text())
        if len(gallery.cover) != 1:
            raise ValueError(f'Expected one cover for {project}')
        covers.append((project, gallery.cover[0][0], 'Project cover'))
        for src, caption in gallery.images:
            filename = Path(unquote(urlsplit(src).path)).name
            gallery_images[project, filename] = (project, src, caption)

    cards, seen = [], set()
    for project, src, caption in covers + [gallery_images[key] for key in SELECTED]:
        asset = (ROOT / unquote(urlsplit(src).path).lstrip('/')).resolve()
        if not asset.is_relative_to(ROOT / 'img' / project):
            raise ValueError(f'Unexpected image in {project}: {src}')
        signature = hashlib.sha256(asset.read_bytes()).hexdigest()
        if signature in seen:
            if caption == 'Project cover':
                raise ValueError(f'Duplicate cover for {project}')
            continue
        seen.add(signature)
        filename = f'{project}-{signature[:12]}.webp'
        w,h = make_thumb(asset, thumbs / filename)
        photo = caption == 'Project cover' or bool(re.search(r'view|hall|court|square', caption, re.I))
        cards.append((project, PROJECTS[project], filename, asset.name, caption, photo, w, h))
    out = []
    for index,(project,name,thumb,_,caption,photo,w,h) in enumerate(cards):
        priority = ' fetchpriority="high"' if index == 0 else ''
        kind = ' is-view' if photo else ''
        if photo and dark_corner(thumbs / thumb):
            kind += ' dark-corner'
        # Keep a descriptive link name for keyboard and assistive-technology users.
        label = escape(f'{name} — {caption}', quote=True)
        out.append(f'''      <a class="works-tile{kind}" href="../projects/{project}/{project}.html" aria-label="{label}">
        <span class="works-media"><img src="thumbs/{thumb}" width="{w}" height="{h}" loading="{'eager' if index < 8 else 'lazy'}" decoding="async"{priority} alt="" /></span>
      </a>''')
    page = OUT / 'works.html'
    html = page.read_text()
    i,j = html.index(START)+len(START), html.index(END)
    page.write_text(html[:i]+'\n'+'\n'.join(out)+'\n      '+html[j:])
    print(f'{len(cards)} images across {len(PROJECTS)} projects; {sum((thumbs / c[2]).stat().st_size for c in cards)/1024**2:.2f} MiB in thumbnails.')

if __name__ == '__main__':
    build()
