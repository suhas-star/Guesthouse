import json,re,csv,subprocess
SCR='data/'
subprocess.run(['python3','gen_login.py'],check=True)
subprocess.run(['npx','tailwindcss','-c','tailwind.config.js','-i','input.css','-o','out.css','--minify'],check=True,capture_output=True)
import base64
import hashlib
# installable app: manifest, service worker, offline page and icons; the version (a hash of them) renames the service worker's
# cache and busts the icon URLs whenever any of them changes
PWA_ICONS={'icon-192.png':'icon_192','icon-512.png':'icon_512','icon-maskable-512.png':'icon_maskable_512','apple-touch-icon.png':'apple_touch_180'}
pwa_icons={k:open('assets/'+v+'.b64').read().strip() for k,v in PWA_ICONS.items()}
pwa_src=[open(f).read() for f in ('sw.js','offline.html','manifest.json','pwa.js')]
PWA_VER=hashlib.sha256((''.join(pwa_src)+''.join(pwa_icons.values())+open('assets/zuna_logo.b64').read()).encode()).hexdigest()[:10]
PWA_HEAD=('<link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/icons/apple-touch-icon.png?v='+PWA_VER+'">'
  '<meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Zuna GH"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">'
  # opened from the home screen: edge to edge (safe areas are handled in input.css); in the browser nothing changes
  "<script>try{if(matchMedia('(display-mode: standalone)').matches||navigator.standalone){document.documentElement.classList.add('pwa-sa');var v=document.querySelector('meta[name=viewport]');if(v&&!/viewport-fit/.test(v.content))v.content+=',viewport-fit=cover'}}catch(e){}</script>")
PWA_JS='<script>\n'+pwa_src[3]+'</script>\n'
FAV='<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,'+base64.b64encode(open('assets/favicon.svg','rb').read()).decode()+'"><meta name="theme-color" content="#12005A">'+PWA_HEAD
src=open('src.html').read().replace('<!--__FAVICON__-->',FAV).replace('/*__UIKIT__*/',open('ui_kit.js').read())
css=open('out.css').read()
exp=open('export_app.js').read().replace('/*__PDFFONT__*/', 'const PDF_FONT = ' + open('assets/inter_pdf.json').read().strip() + ';   // Inter, SIL Open Font License 1.1')
icons=open('icons.json').read()
logos=[open('assets/zuna_logo.b64').read().strip()]
ltm=open('assets/ltm_logo.b64').read().strip()
src=src.replace('</body>',open('cursor_ring.html').read().replace('__ZR_UNTIL__','#splash')+PWA_JS+'</body>',1)
app=src.replace('__SPLASH__',open('splash.html').read().replace('__SPCLASS__','')).replace('/*__CSS__*/',css).replace('__ICONS__',icons).replace('__ZUNA__',logos[0]).replace('__LTM__',ltm).replace('/*__EXPORT__*/',exp)
open('page.html','w').write(app)
rows=lambda f:list(csv.DictReader(open(SCR+f)))
data={'bookings':rows('ltm_gh_bookings.csv'),'properties':rows('ltm_gh_properties.csv'),'period':json.load(open(SCR+'ltm_gh_period.json'))}
open('preview.html','w').write(app.replace('__USER__',json.dumps({'name':'Suhas','email':'suhas@zuna.ai'})).replace('__DATA__',json.dumps(data).replace('</','<\\/')))
lg=open('login.html').read().replace('<!--__FAVICON__-->',FAV).replace('</body>',open('cursor_ring.html').read().replace('__ZR_UNTIL__','')+PWA_JS+'</body>',1).replace('/*__CSS__*/',css).replace('__ZUNA__',logos[0]).replace('__LTM__',ltm).replace('__DOTS__',open('dots.json').read())
open('login_page.html','w').write(lg)
w=open('worker_src.js').read()
# the booking voucher is also made on the server (automatic booking emails): export_app.js (with the font), inlined here with
# stand-ins for the page objects its top level touches; Workers can't eval code, so it has to be part of the script
VK='() => { const window = {__ltm: {toast() {}}}, document = {querySelectorAll: () => [], getElementById: () => null, querySelector: () => null, addEventListener() {}}; const REPORT_DATE = "";\n'+exp+'\nreturn window.__ltm; }'
for a,b in (('const VOUCHER_KIT = null;','const VOUCHER_KIT = '+VK+';'),('const ZUNA_VOUCHER_LOGO = null;','const ZUNA_VOUCHER_LOGO = '+open('assets/zuna_logo_voucher.json').read().strip()+';')):
  assert w.count(a)==1, a; w=w.replace(a,b)
adm=open('admin.html').read().replace('<!--__FAVICON__-->',FAV).replace('</body>',PWA_JS+'</body>',1).replace('/*__UIKIT__*/',open('ui_kit.js').read()).replace('__ICONS__',icons).replace('/*__CSS__*/',css).replace('__ZUNA__',logos[0])
open('admin_page.html','w').write(adm.replace('__ME__',json.dumps({'name':'Suhas','email':'suhas@zuna.ai'})).replace('__STATE__','null'))
err=open('errors.html').read().replace('<!--__FAVICON__-->',FAV).replace('</body>',open('cursor_ring.html').read().replace('__ZR_UNTIL__','')+'</body>',1).replace('/*__CSS__*/',css).replace('__ZUNA__',logos[0])
for a,b in (('const PWA_MANIFEST = "";','const PWA_MANIFEST = '+json.dumps(pwa_src[2].replace('__PWA_VER__',PWA_VER))+';'),('const PWA_SW = "";','const PWA_SW = '+json.dumps(pwa_src[0].replace('__PWA_VER__',PWA_VER))+';'),
    ('const OFFLINE_PAGE = "";','const OFFLINE_PAGE = '+json.dumps(pwa_src[1].replace('__ZUNA__',logos[0]))+';'),('const PWA_ICONS = {};','const PWA_ICONS = '+json.dumps(pwa_icons)+';')):
  assert w.count(a)==1, a; w=w.replace(a,b)
w=w.replace('const LOGIN = "";','const LOGIN = '+json.dumps(lg)+';').replace('const ERRPAGE = "";','const ERRPAGE = '+json.dumps(err)+';').replace('const TEMPLATE = "";','const TEMPLATE = '+json.dumps(app)+';').replace('const ADMIN = "";','const ADMIN = '+json.dumps(adm)+';')
open('worker.js','w').write(w); open('worker.mjs','w').write(w)
print(len(app), len(lg), len(w))
