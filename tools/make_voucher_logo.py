# Zuna logo as a JPEG on the voucher header colour (#f4f2fb), for vouchers made on the server (no canvas there).
# The browser draws the same logo onto #f4f2fb itself (export_app.js logoJpeg). Run again only if assets/zuna_logo.b64 changes:
#   python3 tools/make_voucher_logo.py   ->   assets/zuna_logo_voucher.json  {w, h, data: base64 JPEG}
import base64, io, json, os
from PIL import Image
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = open(os.path.join(root, 'assets/zuna_logo.b64')).read().strip().split(',', 1)[1]
im = Image.open(io.BytesIO(base64.b64decode(src))).convert('RGBA')
bg = Image.new('RGBA', im.size, (0xf4, 0xf2, 0xfb, 255)); bg.alpha_composite(im)
out = io.BytesIO(); bg.convert('RGB').save(out, 'JPEG', quality=95)
json.dump({'w': im.size[0], 'h': im.size[1], 'data': base64.b64encode(out.getvalue()).decode()}, open(os.path.join(root, 'assets/zuna_logo_voucher.json'), 'w'))
print(im.size, len(out.getvalue()), 'bytes')
