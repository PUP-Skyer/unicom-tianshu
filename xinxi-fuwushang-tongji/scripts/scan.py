import json,re,csv,collections,sys,subprocess
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'output'
root.mkdir(exist_ok=True)
url="https://simprice.cn/broadband/city/zhengzhou.html"
file=root/"simprice.cn.html"
s=file.read_text("utf8") if "--offline" in sys.argv else subprocess.check_output(["curl.exe","-fsSL","--max-time","30",url]).decode()
data=json.JSONDecoder().raw_decode(s.split("var BROADBAND_PRODUCTS = ",1)[1])[0]
date=re.search('name="dateUpdate" content="([0-9-]+)"',s)[1]
assert data and "郑州宽带" in s
file.write_text(s,"utf8")
print(date,len(data),collections.Counter(x["carrier"] for x in data))
with (root/f"郑州广告报价-{date}.csv").open("w",encoding="utf-8-sig",newline="") as f:
 w=csv.writer(f)
 w.writerow("更新日 编号 运营商 广告原名 速率M 类型 报价元 周期 月均元 标示期限 安装费元 来源".split())
 for x in sorted(data,key=lambda x:x["monthly_avg"]):
  print(x["id"],x["name"],x["monthly_avg"],x["duration"],x["install_fee"])
  w.writerow([date,x["id"],x["carrier"],re.sub(r'^([=+@-])',r"'\1",x["name"]),x["bandwidth"],"融合" if x["is_fusion"] else "单宽",x["price"],x["price_unit"],x["monthly_avg"],x["duration"],x["install_fee"],url])
import html
esc=lambda v:html.escape(str(v))
rows=[]
for x in sorted(data,key=lambda x:x["monthly_avg"]):
 fee=x['install_fee']
 first=(x["price"]*(12 if x["price_unit"]=="月" else 1)+fee) if isinstance(fee,(int,float)) and x["price_unit"] in ["年","月"] else "待核"
 cells=[x['carrier'],x['name'],str(x['price'])+' / '+x['price_unit'],x['monthly_avg'],fee if fee!="" and fee!=None else '未注明',first,x['duration'],x['id']]
 rows.append('<tr data-kind="'+('融合' if x['is_fusion'] else '单宽')+'">'+''.join('<td>'+esc(c)+'</td>' for c in cells)+'</tr>')
template=(Path(__file__).parent/'report.tpl').read_text('utf8')
(root/'郑州试跑.html').write_text(template.replace('DATEHERE',esc(date)).replace('ROWSHERE',''.join(rows)),'utf8')
