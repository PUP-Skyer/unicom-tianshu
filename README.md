# Unicom 天枢

Unicom 天枢包含前端工作台、Node.js HTTP API 和本地持久化数据层，覆盖仪表盘、政企工单、消息、资源排期、数字员工工区、企业知识库、运营分析与 AI 对话入口。

## 功能截图

| 工作台 · 服务运营总览 | 数字员工工区 · 六大业务工区协同 |
| --- | --- |
| ![工作台总览](docs/screenshots/01-workbench.png) | ![数字员工工区](docs/screenshots/02-agent-hq.png) |

| 资源与排期 · 网络资源与人员排班 | HR 知识助手 · 命中回答并附原文引用 |
| --- | --- |
| ![资源与排期](docs/screenshots/03-resources.png) | ![HR 知识助手命中回答](docs/screenshots/04-hr-assistant-answer.png) |

| HR 知识助手 · 未命中答案转 HR 核实 | HR 管理端 · 问答质检与知识治理 |
| --- | --- |
| ![HR 知识助手未命中](docs/screenshots/05-hr-unanswered-consultation.png) | ![HR 管理端问答质检](docs/screenshots/06-hr-admin-quality.png) |

| 天枢数据 · 政企服务运营分析总览 | 天枢数据 · 人力资源可视化 |
| --- | --- |
| ![天枢数据总览](docs/screenshots/07-analytics-overview.png) | ![天枢数据人力资源](docs/screenshots/08-analytics-hr.png) |

> 数字员工工区的实时动态中，「小知 · HR 知识助手」承接需求 8 的 HR 制度问答，并与工单调度、网络运维、交付统筹、客户服务、经营管理等数字员工在同一工区协同展示。

## 启动

需要 Node.js 18 或更新版本，无需安装第三方依赖。可直接使用 Node 启动：

```bash
node server.js
```

然后打开 <http://127.0.0.1:4173>。服务首次启动时会在 `.data/unicom-tianshu.json` 创建虚构演示数据，后续操作会写回该文件。也可以直接打开 `index.html` 浏览离线界面；这种方式不会连接 API。

## 当前 API

- `GET /api/health`：服务状态。
- `GET /api/bootstrap`、`GET /api/dashboard`：工作台初始化数据和派生指标。
- `GET|POST /api/orders`、`GET|PUT|DELETE /api/orders/:id`：工单查询、创建、修改和归档。
- `POST /api/orders/import-map`：仅分析表头并给出字段映射与规范列名；不会发送表格行。
- `POST /api/orders/import`：批量创建已预览确认的工单。
- `POST /api/orders/:id/check`、`POST /api/orders/:id/handoff`：字段完整性检查与交付流转。
- `GET|POST /api/conversations`、`GET|PATCH /api/conversations/:id`、`GET|POST /api/conversations/:id/messages`：会话和消息。
- `GET|PUT /api/settings/:key`：主题、模型和偏好设置。
- `GET /api/notifications`、`POST /api/notifications/read`：消息查询与已读状态。
- `GET /api/employees`、`GET /api/employees/:id`：员工状态、任务队列、步骤和活动记录。
- `POST /api/employees/:id/task`：向单个员工追加任务。
- `POST /api/employees/tasks`：向多名员工同时派发任务；每位员工有独立队列，同一员工顺序执行，不同员工并行运行。
- `GET /api/resources`：返回模拟网络资源和施工排期。
- `POST /api/resources/slots`、`PATCH /api/resources/slots/:id`：创建、调整、确认或取消施工排期；服务端阻止同一班组的时间重叠。
- `GET|POST /api/channel-bots`、`PUT|DELETE /api/channel-bots/:id`、`POST /api/channel-bots/:id/check`、`GET /api/channel-bots/:id/activity`：企业微信、钉钉、飞书机器人管理、事件路由、平台应用凭据验证和配置活动记录。
- `GET /api/knowledge/articles`、`POST /api/knowledge/articles`、`GET|PUT|DELETE /api/knowledge/articles/:id`：知识文章查询、创建、编辑和删除。
- `POST /api/knowledge/search`：对本地文章标题、标签、分类和 Markdown 正文执行关键词匹配，返回命中片段与来源引用。
- `GET|POST /api/knowledge/sources`、`PUT|DELETE /api/knowledge/sources/:id`：登记和管理天枢、Obsidian、飞书与腾讯 ima 知识源。
- `POST /api/knowledge/sources/:id/imported`：记录 Markdown 导入批次及来源状态。
- `GET|POST /api/hr/knowledge/articles`、`PUT /api/hr/knowledge/articles/:id`、`POST /api/hr/knowledge/articles/:id/status`：HR 知识文章治理、版本更新与状态流转。
- `GET|POST /api/hr/knowledge/submissions`：员工/HR 提交 Markdown/TXT 整理资料，管理员获取审核队列；提交内容保持待审核状态。
- `POST /api/hr/knowledge/search`：只检索已发布、当前有效且当前演示身份可访问的 HR 文章，返回段落引用和来源信息。
- `POST /api/hr/knowledge/feedback`、`GET /api/hr/knowledge/quality`：保存员工答案反馈并汇总知识质量数据。
- `GET|POST /api/hr/consultations`、`PATCH /api/hr/consultations/:id`：员工提交未解决问题；HR 可分类、分派、变更处理状态、回复并记录时间线。
- `POST /api/compliance/check`：检查客户文案中的敏感信息和风险用语。
- `GET|POST /api/compliance/audits`：查询及保存审核人、原稿/修改稿、检查/审核/确认时间与审核结论。
- SLA 督办由服务端后台周期扫描：临近 15 分钟通知负责人，超时通知主管并写入工单事件。

## 主题与操作

个人菜单可切换深色和亮色主题；设置中心也提供主题选项。工单详情支持字段编辑、缺项校验、客户确认草稿和模拟转交。新对话的「＋」菜单包含计划、目标、审核、技能、插件、本地工作目录和模型配置入口。

数字员工工区使用无依赖 WebGL 绘制低多边形 3D 办公区，支持拖动旋转、滚轮缩放、双击复位、俯视/斜角切换和全屏。鼠标悬停或点击员工可查看当前步骤、进度、队列和活动记录；执行中的员工会在部门内移动，待机员工会回到工位。主题切换会同步改变 3D 场景、员工服装和标签配色。

工单中心支持 `.xlsx` 和 CSV 导入。导入前可让已连接的模型理解表头、映射工单字段并规范列名，也可以手动改表头和字段映射；模型只收到表头，导入前可预览并编辑工单内容。工单列表提供多字段横向编辑。仪表盘图表根据当前工单和数字员工状态生成，并用动画显示变化。

本地演示运行器为六类员工分别维护异步任务循环，任务状态与步骤写入 JSON 文件，工区每约 2 秒读取一次。运行器用于展示队列和并行协作流程，当前不调用真实模型，也不创建外部 AI 子进程；接入模型 API 后可将步骤处理器替换为真实推理。场景目前由 WebGL 程序生成，项目未包含 Blender `.blend` 或导出的 GLB 模型。

设置中心的“机器人接入”可登记企业微信、钉钉和飞书机器人参数，支持新增、编辑、启停、删除和平台连接测试。连接测试会向各平台官方鉴权接口申请短期访问令牌，不发送消息；成功只代表应用凭据有效，尚不代表机器人收发通道正在运行。非敏感配置保存在本地 JSON 数据文件；机器人密钥只保存在当前 Node.js 服务进程内存中，不写入浏览器或 JSON 文件，重启服务后需重新输入。企业微信自建应用、钉钉企业应用和飞书自建应用可进行凭据验证；企业微信智能机器人仍需对应长连接适配器。平台事件回调和消息收发尚未接入，部署 Webhook 还需公网可访问的服务地址及平台回调配置。

企业知识库提供本地 Markdown 文章管理、分类和标签、Obsidian 星链关系图、客户沟通话术检索以及引用原文查看。选择本机 Obsidian Vault/目录后，`.md` 和 `.markdown` 文件会导入天枢本地数据文件，并保留来源名称和相对路径。飞书和腾讯 ima 可登记知识空间与链接；实时授权、增量同步和内容回写仍需对应平台凭据、权限及服务端连接器，当前界面会标为待授权，不会显示为已同步。知识检索目前使用本地文本匹配，不调用真实大模型或向量数据库；搜索结果可打开原文以核对上下文。

HR 知识助手是赛道 1 需求 8 的首期主功能，默认显示在知识库入口。员工可以检索当前有效的已发布文章、查看段落引用和版本、提交有帮助/内容过期/引用不符反馈，并确认后将问题转给 HR。HR 管理视图支持咨询分类、负责人、待处理/处理中/待补充/已回复/已关闭状态、回复和处理时间线；知识文章支持草稿审核、版本流转、生效期校验及发布审计。员工和 HR 可上传 Markdown/TXT 或手动整理制度/FAQ，进入待审核队列；HR 补齐来源、适用范围和生效时间并审核发布后，内容才参与问答。未解决反馈也可转成关联知识补充草稿。页面中的身份切换和咨询员工编号目前是本地演示数据，不等同于真实登录或员工隔离；生产访问控制需接入企业 SSO、组织目录和服务端权限。HR 问答目前使用本地关键词检索并展示原文摘录，不调用真实大模型，也不会生成未经引用支持的政策结论。演示文章明确标注为示例，未审核内容不会进入员工问答结果。本文功能不办理请假、薪酬、证明或入转调离等正式 HR 事务。

工单 SLA 按紧急 30 分钟、高 2 小时、中 4 小时、低 8 小时设置演示默认窗口；临近 15 分钟提醒负责人，超时后在消息中心通知主管并记录工单事件。对外话术审核可识别手机号、邮箱、身份证号、密钥类内容及部分高风险承诺；敏感信息需移除，风险用语要填写复核说明。通过后系统复制审核稿并保存原稿/修改稿和审核时间，不会发送消息。演示版审核人为当前工作台用户，生产环境需接入身份权限、加密存储和可配置的合规规则。

## 本地演示的边界

当前后端为无依赖的本地开发服务，数据落在 JSON 文件中，适合原型和单机体验；它还没有生产级登录、组织隔离、并发数据库、部署和备份能力。现有数据库设计文档以 PostgreSQL 为正式目标，生产部署前需将本地存储适配到 PostgreSQL 并启用身份认证与工作区权限。

页面使用虚构数据。模型连接当前只保存模型元数据，不调用远程模型；API Key 不写入浏览器存储或服务端文件。本地工作目录入口仅读取文件名数量，不上传文件内容。清除 `.data/unicom-tianshu.json` 后重启服务会重新生成初始演示数据。
