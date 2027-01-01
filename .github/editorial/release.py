"""Static Amazon guides. Only reviewed entries are allowed in approved.json."""
import json,re,datetime as dt,os,sys,hashlib,collections,xml.etree.ElementTree as ET
from pathlib import Path
from html import escape as e
from email.utils import format_datetime
BASE=Path(__file__).resolve().parent
SITE=BASE.parents[1]
HOST='https://deyartsdesign.com'
def path(t):return '/guide-'+t['slug']+'/'
def read(u):return (SITE/u.lstrip('/')).read_text(encoding='utf-8')
def verify(a):
 used=set(); weekly=collections.Counter();last=None
 for i,t in enumerate(a,1):
  d=dt.date.fromisoformat(t['date'])
  weekly[d.isocalendar()[:2]]+=1
  if t['n']!=i or (last and (d-last).days<2) or weekly[d.isocalendar()[:2]]>3:raise ValueError('schedule')
  last=d
  for k in ('slug','target'):
   if not re.fullmatch('[a-z0-9]+(-[a-z0-9]+)*',t[k]):raise ValueError(k)
  if not (SITE/t['target']/'index.html').is_file():raise ValueError(t['target'])
  if not 1<=len(t['pics'])<=2 or len(t['sections'])!=3:raise ValueError('structure')
  for pic in t['pics']:
   u=pic['src']
   if not u.startswith('/assets/') or '..' in u or (SITE/u[1:]).stat().st_size<2000 or not pic['alt']:raise ValueError(u)
  for s in (t['title'],t['slug'],t['pics'][0]['src'],t['dek']):
   if s.casefold() in used:raise ValueError('duplicate '+s)
   used.add(s.casefold())
  body=' '.join([t['title'],t['dek'],t['button']]+[p for sec in t['sections'] for p in sec])
  if len(body.split())<90 or re.search(r'[—–<>]|https?://|guaranteed|as an ai',body,re.I):raise ValueError(t['slug'])
  for sec in t['sections']:
   if len(sec)<2 or sec[0].endswith('.'):raise ValueError('heading')
def nav():
 return '<header><a class="brand" href="/">ANDREY</a><a href="/guides/">Seller guides</a><a class="action" href="/amazon-listing-image-audit/">Get a review ↗</a></header>'
def img(p,lazy=False):
 return '<img src="{}" width="{}" height="{}" alt="{}" {}>'.format(e(p['src']),p['w'],p['h'],e(p['alt']),'loading="lazy"' if lazy else 'fetchpriority="high"')
def frame(u,title,desc,t,content,article=False):
 tmpl=read('/case-rowenta/index.html')
 header=tmpl[:tmpl.index('<title>')];footer=tmpl[tmpl.index('<button id="analytics-settings"'):]
 if 'analytics.js?' not in header or 'data-section="case"' not in header:raise ValueError('analytics missing')
 section='article' if article else 'other'
 header=header.replace('data-section="case"',f'data-section="{section}"')
 pixel=re.search(r'<noscript><img [^>]+amazon-metrics/open\?page=case"></noscript>',tmpl)[0].replace('page=case','page='+section)
 if article:
  header+=f'<meta name="seller-guide" content="g{t["n"]:03}">\n'
  header=re.sub(r'/analytics.js\?v=[a-z0-9]+','/analytics.js?v='+hashlib.sha256((SITE/'analytics.js').read_bytes()).hexdigest()[:9],header)
 meta={'@context':'https://schema.org','@type':'Article' if article else 'CollectionPage','url':HOST+u,'headline':title,'description':desc,'image':[HOST+p['src'] for p in t['pics']],'author':{'@type':'Person','name':'Andrey','url':HOST+'/'}}
 if article:meta['datePublished']=t['date']
 title=e(title);desc=e(desc)
 style=hashlib.sha256((SITE/'guides.css').read_bytes()).hexdigest()[:10]
 return header+f'''<title>{title} | Andrey</title>
<meta name="description" content="{desc}"><link rel="canonical" href="{HOST+u}">
<meta property="og:url" content="{HOST+u}"><meta property="og:type" content="{'article' if article else 'website'}">
<meta property="og:title" content="{title}"><meta property="og:description" content="{desc}">
<meta property="og:image" content="{e(meta['image'][0])}"><meta name="twitter:card" content="summary_large_image">
<link rel="alternate" type="application/rss+xml" href="/guides/feed.xml" title="Amazon seller guides">
<link rel="stylesheet" href="/guides.css?v={style}">
<script type="application/ld+json">{json.dumps(meta,ensure_ascii=False)}</script>
</head><body>{pixel}{nav()}<main>{content}</main>
<footer><a href="/">Andrey</a><a href="/services/">Design services</a><a href="/guides/feed.xml">RSS</a><a href="mailto:hello@deyartsdesign.com">hello@deyartsdesign.com</a></footer>
{footer}'''
def stamp(t):
 d=dt.date.fromisoformat(t['date'])
 return f'<span class="topic">{e(t["topic"])}</span><time datetime="{d}">{d:%b %d, %Y}</time>'
def article(t):
 title=e(t['title']);title1,tail=title.rsplit(' ',1)
 out=f'''<article><div class="opening"><div><div class="stamp">{stamp(t)}</div>
 <h1>{title1} <em>{tail}</em></h1><p class="lead">{e(t['dek'])}</p>
 <div class="credit">Andrey · Amazon Listing Designer<br>Written with AI assistance</div></div>
 <figure>{img(t['pics'][0])}</figure></div><div class="copy">'''
 for i,s in enumerate(t['sections']):
  out+='<h2>'+e(s[0])+'</h2>'+''.join('<p>'+e(text)+'</p>' for text in s[1:])
  if i==0 and len(t['pics'])>1:
   out+='<figure>'+img(t['pics'][1],True)+'</figure>'
 out+=f'''<div class="end"><a class="action" href="/{t["target"]}/">{e(t["button"])} ↗</a>
 <a href="/guides/">All guides</a></div></div></article>'''
 return frame(path(t),t['title'],t['dek'],t,out,True)
def index(a):
 out='<div class="intro"><h1>Amazon listing <em>guides</em></h1><p>Practical image tests, A+ examples and real project results for sellers.</p></div><div class="stories">'
 for i,t in enumerate(a[::-1]):
  out+=f'''<a class="story" href="{path(t)}"><figure>{img(t['pics'][0],i>1)}</figure><div><div class="stamp">{stamp(t)}</div>
  <h2>{e(t["title"])}</h2><p>{e(t["dek"])}</p><span class="more">Read guide ↗</span></div></a>'''
 return frame('/guides/','Amazon listing image and A+ Content guides','How to choose, sequence and test Amazon product photos. Explore gallery layouts and conversion experiments for online brands.',a[-1],out+'</div>')
def rss(a):
 root=ET.Element('rss',version='2.0')
 channel=ET.SubElement(root,'channel')
 for k,v in [('title','Andrey | Amazon listing guides'),('link',HOST+'/guides/'),('description','Visual guides for Amazon sellers')]:ET.SubElement(channel,k).text=v
 for t in a[::-1][:36]:
  item=ET.SubElement(channel,'item')
  day=dt.datetime.fromisoformat(t['date']+'T00:00:00+00:00')
  for k,v in [('title',t['title']),('link',HOST+path(t)),('guid',HOST+path(t)),('pubDate',format_datetime(day)),('description',t['dek'])]:ET.SubElement(item,k).text=v
 return ET.tostring(root,encoding='utf-8',xml_declaration=True).decode()
def build(a,day,preview=False):
 verify(a)
 ready=[t for t in a if dt.date.fromisoformat(t['date'])<=day]
 if not ready:return {}
 if not preview:
  missing=[t for t in ready if not (SITE/path(t)[1:]/'index.html').exists()]
  if len(missing)>1:raise RuntimeError('multiple missed dates, review schedule before releasing')
  if any((SITE/path(t)[1:]/'index.html').exists() for t in a[len(ready):]):raise RuntimeError('future file present')
 out={path(t)+'index.html':article(t) for t in ready}
 out['/guides/index.html']=index(ready);out['/guides/feed.xml']=rss(ready)
 xml=read('sitemap.xml')
 for u in ['/guides/']+list(map(path,ready)):
  tag='<loc>'+HOST+u+'</loc>'
  if tag not in xml:xml=xml.replace('</urlset>','<url>'+tag+'</url>\n</urlset>')
 urls=[x.text for x in ET.fromstring(xml).findall('.//{*}loc')]
 if len(urls)!=len(set(urls)) or HOST+path(ready[-1]) not in urls:raise ValueError('sitemap')
 out['/sitemap.xml']=xml
 for u,text in out.items():
  if u.endswith('.html'):
   if text.count('<h1>')!=1 or 'id="analytics-choice"' not in text:raise ValueError(u)
   for dest in re.findall(r'(?:href|src)="(/[^"?#]*)',text):
    test=dest+('index.html' if dest.endswith('/') else '')
    if test not in out and not (SITE/test[1:]).is_file():raise ValueError(test)
 return out
if __name__=='__main__':
 a=json.loads(read('.github/editorial/approved.json'))
 today=dt.datetime.now(dt.timezone.utc).date()
 preview=sys.argv[1:]==['--preview']
 write=sys.argv[1:]==['--release']
 out=build(a,dt.date.max if preview else today,preview)
 if preview or write:
  dest=SITE if write else SITE.parent/'preview'
  for u,body in out.items():
   f=dest/u[1:]
   if f.exists() and f.read_text(encoding='utf-8')==body:continue
   f.parent.mkdir(exist_ok=True,parents=True)
   tmp=f.with_suffix('.tmp')
   tmp.write_text(body,encoding='utf-8');os.replace(tmp,f)
 print('Checked',len(a),'guides. Ready:',max(0,len(out)-3))
 if write and os.environ.get('GITHUB_OUTPUT') and out:
  with open(os.environ['GITHUB_OUTPUT'],'a') as f:print('latest='+path(a[len(out)-4]),file=f)
