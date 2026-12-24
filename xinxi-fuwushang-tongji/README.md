# 信息服务商统计

**[郑州联通知识库](knowledge/README.md)** · [2026-12-23 小红书调查](knowledge/2026-12-23/README.md) · [分项报价](knowledge/2026-12-23/quotes.csv)

收集郑州家庭宽带渠道报价，比较首年开支，记录运营商活动条款和公开讨论中的消费顾虑。

## 2026 年 12 月 23 日郑州样本

[报价明细 CSV](samples/郑州广告报价-2026-12-23.csv) · [离线筛选页](samples/郑州试跑.html) · [河南移动活动条款](samples/河南移动-20261223-180317.txt)

下载仓库后，双击 samples 里的 HTML 即可离线筛选。GitHub 网页可以直接查看 CSV。

[SimPrice 郑州页](https://simprice.cn/broadband/city/zhengzhou.html)共 57 条广告，电信 21 条、移动 17 条、联通 19 条。其中 48 条名称含郑州。不同渠道可能重复，同城也要按小区核实覆盖。本次未取得可靠的郑州广电宽带报价。

| 渠道广告 | 编号 | 月费 | 安装费 | 首年估算 |
| --- | --- | ---: | ---: | ---: |
| 电信 1000M 融合折扣版 | p6896 | 84 | 100 | 1108 |
| 移动 1000M 融合折扣版 | p6900 | 84 | 200 | 1208 |
| 联通 1000M 融合 150G | p6446 | 69 | 100 | 928 |

金额单位为元。首年估算按月费乘 12 或全年报价加安装费计算，假设全年价格不变。安装费缺失时保留待核。折扣资格、合约期限、设备费用及实际成交价应向运营商核实。

[河南移动官网](https://www.ha.10086.cn/shop/bandReserve/disIndex)该活动涉及调测费、降档限制和千兆覆盖条件，不能直接套用到其他渠道产品。

[河南宽带讨论](https://www.v2ex.com/t/1263369)本次读取 17 条回复。有人认为优惠划算，也有人更关心三年合约、副卡费用、电视优惠到期和实际网速。回复数可能包含同一人多次发言，不能据此推算郑州市区整体满意度。未收录原始评论、用户账号或登录数据。

## 在 Windows 上刷新

需要 Python 3.10 以上和系统 curl.exe。双击 refresh.cmd 或在仓库根目录执行以下命令。

~~~powershell
python -X utf8 scripts/scan.py
python -X utf8 scripts/mobile.py
~~~

结果写入 output，保留 samples 里的原始样本。报价 CSV 按来源更新日期命名，同日刷新会覆盖当天输出。首次运行官网脚本建立对照基准，后续保存活动条款差异。已缓存报价页后可运行 python -X utf8 scripts/scan.py --offline。HTML 上方的试跑观察为固定历史分析，刷新仅更新日期和表格。

## 可选工具

- [RSSHub](https://github.com/DIYgod/RSSHub) 与 [FeedMCP](https://github.com/FeedMCP/feedmcp) 可通过 npm install --ignore-scripts 安装。npm run forum 统计上述单帖的回复数。试跑使用旧版 RSSHub 1.0.0，含过时依赖，未开放服务端口。FeedMCP 仅核对抖音接口说明，付费搜索未启用。
- [changedetection.io](https://github.com/dgtlmoon/changedetection.io) 可用 python -m pip install changedetection.io==0.71.5 安装，确保命令在 PATH 中，再执行 ./scripts/watch.ps1 单次检查。比价页取得快照，河南移动官网遇到 TLS 兼容问题，可用 mobile.py 直接读取。本机代理的特定域名例外没有随仓库分发。
- [小红书 MCP v2.8.1](https://github.com/xpzouying/xiaohongshu-mcp/releases/tag/v2.8.1) 的 Windows 登录及服务程序分别以 login.exe、mcp.exe 放到 scripts 后，可用 xhs-login.cmd 和 xhs-start.cmd。首轮登录检查超时，12 月 23 日第二轮扫码成功，检索成果已归档到知识库。

仅按需手动运行，未设置定时任务。平台接入需遵守对应服务条款。请勿提交账号凭据、运行日志或浏览器数据。
