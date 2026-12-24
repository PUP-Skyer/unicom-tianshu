import subprocess,re,datetime,difflib
from pathlib import Path
base=Path(__file__).resolve().parents[1]/'output'
base.mkdir(exist_ok=True)
url="https://www.ha.10086.cn/shop/bandReserve/disIndex"
def terms(body):
 s=body.decode("utf-8")
 section=s.split('<h4>活动说明</h4>',1)[1].split('</div>',1)[0]
 return [re.sub('<[^>]*>','',p).strip() for p in re.findall('<p[^>]*>(.*?)</p>',section,re.S)]
prev=base/'www.ha.10086.cn.html'
old=terms(prev.read_bytes()) if prev.exists() else []
new=subprocess.check_output(['curl.exe','--retry','1','--max-time','20','-fsSL',url])
now=terms(new)
if len(now)<3:raise ValueError('未识别到活动说明，保留上次快照')
stamp=datetime.datetime.now().strftime('%Y%m%d-%H%M%S')
(base/f'河南移动-{stamp}.txt').write_text(url+'\n'+'\n'.join(now)+'\n\n'+('\n'.join(difflib.unified_diff(old,now,lineterm='')) or '与上次活动说明一致'),'utf8')
prev.write_bytes(new)
print(len(now),old==now)
