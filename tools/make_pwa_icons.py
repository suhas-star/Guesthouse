# App icons for the installable web app (manifest + iPhone home screen), drawn from the Zuna mark in assets/favicon.svg:
# white house outline with a green door on Zuna indigo. Writes PNGs as base64 into assets/ (served by the Worker at /icons/...).
#   python3 tools/make_pwa_icons.py [preview_dir]
import base64, io, os, sys
from PIL import Image, ImageDraw

INDIGO, GREEN, WHITE = (18, 0, 90, 255), (2, 201, 136, 255), (255, 255, 255, 255)
SS = 4   # supersampling for smooth edges

def mark(size, scale, rounded):
  """The favicon drawing (64x64 box) at `size` px; `scale` shrinks the mark around its centre (1 = as in the favicon)."""
  S = size * SS; im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
  if rounded: d.rounded_rectangle([0, 0, S - 1, S - 1], radius=S * 15 / 64, fill=INDIGO)
  else: d.rectangle([0, 0, S, S], fill=INDIGO)
  cx, cy = 32, 31.5
  P = lambda x, y: ((cx + (x - cx) * scale) * S / 64, (cy + (y - cy) * scale) * S / 64)
  w = 5 * scale * S / 64
  r = w / 2
  roof = [P(14, 31), P(32, 16), P(50, 31)]
  d.line(roof, fill=WHITE, width=round(w), joint='curve')
  for x, y in roof: d.ellipse([x - r, y - r, x + r, y + r], fill=WHITE)   # round caps and join
  for (ax, ay), (bx, by) in (((19, 28), (19, 47)), ((45, 28), (45, 47)), ((19, 47), (45, 47))):   # walls: square corners
    (x0, y0), (x1, y1) = P(ax, ay), P(bx, by)
    d.rectangle([x0 - r, y0 - (r if ay == by else 0), x1 + r, y1 + r], fill=WHITE)
  x0, y0 = P(27, 35); x1, y1 = P(37, 47)
  d.rounded_rectangle([x0, y0, x1, y1], radius=2 * scale * S / 64, fill=GREEN)
  return im.resize((size, size), Image.LANCZOS)

ICONS = {   # name: (size, scale, rounded corners)
  'icon_192': (192, 1.0, True),
  'icon_512': (512, 1.0, True),
  'icon_maskable_512': (512, 0.78, False),   # the mark stays inside the 80% safe circle
  'apple_touch_180': (180, 0.9, False),       # iOS rounds the corners itself
}
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
preview = sys.argv[1] if len(sys.argv) > 1 else None
for name, (size, scale, rounded) in ICONS.items():
  im = mark(size, scale, rounded)
  if not rounded: im = im.convert('RGB')
  buf = io.BytesIO(); im.save(buf, 'PNG', optimize=True)
  open(os.path.join(root, 'assets', name + '.b64'), 'w').write(base64.b64encode(buf.getvalue()).decode() + '\n')
  if preview: open(os.path.join(preview, name + '.png'), 'wb').write(buf.getvalue())
  print(name, size, len(buf.getvalue()), 'bytes')
