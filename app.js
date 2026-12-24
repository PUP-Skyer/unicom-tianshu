(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const escapeHtml = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  function renderMarkdown(value = '') {
    const inline = (raw) => {
      const placeholders = [];
      const hold = (html) => { const key = `\uE000${placeholders.length}\uE001`; placeholders.push(html); return key; };
      let text = String(raw).replace(/`([^`\n]+)`/g, (_, code) => hold(`<code>${escapeHtml(code)}</code>`));
      text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label, target) => {
        try { const url = new URL(target); if (!['http:', 'https:'].includes(url.protocol)) return escapeHtml(label); return hold(`<a href="${escapeHtml(url.href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`); }
        catch { return escapeHtml(label); }
      });
      text = text.replace(/(https?:\/\/[^\s<]+)/g, (match) => {
        const trailing = match.match(/[.,!?;:，。！？；：)\]】}]+$/)?.[0] || '';
        const target = trailing ? match.slice(0, -trailing.length) : match;
        try { const url = new URL(target); if (!['http:', 'https:'].includes(url.protocol)) return match; return hold(`<a href="${escapeHtml(url.href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(target)}</a>`) + trailing; }
        catch { return match; }
      });
      text = escapeHtml(text);
      text = text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/__(.+?)__/g, '<strong>$1</strong>')
        .replace(/~~(.+?)~~/g, '<del>$1</del>').replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '<em>$1</em>')
        .replace(/(?<!_)_([^_\n]+)_(?!_)/g, '<em>$1</em>');
      return text.replace(/\uE000(\d+)\uE001/g, (_, index) => placeholders[Number(index)] || '');
    };
    const lines = String(value).replace(/\r/g, '').split('\n');
    const output = []; let i = 0, paragraph = [];
    const flush = () => { if (paragraph.length) { output.push(`<p>${paragraph.map(inline).join('<br>')}</p>`); paragraph = []; } };
    const cells = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim());
    const listMatch = (line) => line.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
    const renderList = (start, baseIndent) => {
      const first = listMatch(lines[start]);
      const ordered = Boolean(first && /^\d/.test(first[2]));
      const tag = ordered ? 'ol' : 'ul';
      const items = []; let cursor = start;
      while (cursor < lines.length) {
        const match = listMatch(lines[cursor]);
        if (!match) {
          if (!lines[cursor].trim()) {
            let next = cursor + 1; while (next < lines.length && !lines[next].trim()) next++;
            const following = next < lines.length ? listMatch(lines[next]) : null;
            if (following && following[1].length > baseIndent && items.length) { cursor++; continue; }
            break;
          }
          const indentation = lines[cursor].match(/^\s*/)[0].length;
          if (indentation > baseIndent && items.length) { items[items.length - 1].text += `\n${lines[cursor].trim()}`; cursor++; continue; }
          break;
        }
        const indentation = match[1].length;
        if (indentation < baseIndent) break;
        if (indentation > baseIndent) {
          if (!items.length) break;
          const [nested, next] = renderList(cursor, indentation);
          if (next === cursor) break;
          items[items.length - 1].children += nested; cursor = next; continue;
        }
        if (Boolean(/^\d/.test(match[2])) !== ordered) break;
        const task = match[3].match(/^\[([ xX])\]\s+(.*)$/);
        items.push({ text: task ? task[2] : match[3], children: '', task: Boolean(task), checked: Boolean(task && task[1].toLowerCase() === 'x') });
        cursor++;
      }
      const startNumber = ordered ? Number(first[2].match(/^\d+/)[0]) : 1;
      const attrs = ordered && startNumber > 1 ? ` start="${startNumber}"` : '';
      return [`<${tag}${attrs}>${items.map((item) => `<li${item.task ? ' class="task-list-item"' : ''}>${item.task ? `<input type="checkbox" disabled ${item.checked ? 'checked' : ''} />` : ''}${inline(item.text)}${item.children}</li>`).join('')}</${tag}>`, cursor];
    };
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) { flush(); i++; continue; }
      if (/^\s*```/.test(line)) { flush(); const language = line.match(/^\s*```\s*([\w+-]*)/)?.[1] || ''; const code = []; i++; while (i < lines.length && !/^\s*```/.test(lines[i])) code.push(lines[i++]); if (i < lines.length) i++; output.push(`<pre>${language ? `<span class="code-language">${escapeHtml(language)}</span>` : ''}<code>${escapeHtml(code.join('\n'))}</code></pre>`); continue; }
      const heading = line.match(/^\s{0,3}(#{1,6})\s+(.+)$/); if (heading) { flush(); const n = heading[1].length; output.push(`<h${n}>${inline(heading[2])}</h${n}>`); i++; continue; }
      if (/^\s*([-*_])\1\1+\s*$/.test(line)) { flush(); output.push('<hr>'); i++; continue; }
      if (line.includes('|') && i + 1 < lines.length && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1])) {
        flush(); const headers = cells(line); i += 2; const rows = [];
        while (i < lines.length && lines[i].includes('|') && lines[i].trim()) { rows.push(cells(lines[i++])); }
        const alignments = cells(lines[i - rows.length - 1] || '').map((cell) => /^:-+:$/.test(cell) ? 'center' : /^-+:$/.test(cell) ? 'right' : /^:-+$/.test(cell) ? 'left' : '');
        output.push(`<div class="markdown-table-wrap"><table class="markdown-table"><thead><tr>${headers.map((cell, index) => `<th${alignments[index] ? ` style="text-align:${alignments[index]}"` : ''}>${inline(cell)}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr>${headers.map((_, index) => `<td${alignments[index] ? ` style="text-align:${alignments[index]}"` : ''}>${inline(row[index] || '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`); continue;
      }
      if (/^\s*>/.test(line)) { flush(); const quote = []; while (i < lines.length && /^\s*>/.test(lines[i])) quote.push(lines[i++].replace(/^\s*>\s?/, '')); output.push(`<blockquote>${quote.map(inline).join('<br>')}</blockquote>`); continue; }
      if (listMatch(line)) { flush(); const [list, next] = renderList(i, listMatch(line)[1].length); output.push(list); i = next; continue; }
      paragraph.push(line); i++;
    }
    flush(); return output.join('');
  }
  const storage = {
    read(key, fallback) { try { return JSON.parse(localStorage.getItem(`tianshu:${key}`)) ?? fallback; } catch { return fallback; } },
    write(key, value) { try { localStorage.setItem(`tianshu:${key}`, JSON.stringify(value)); } catch { /* local preview can continue without storage */ } }
  };

  const seedOrders = [
    { id: 'UC-2025-0418', customer: '星河智造（苏州）有限公司', address: '苏州市工业园区星湖街 88 号', type: '政企开网', status: '待补充', priority: '高', owner: '林知夏', updated: '10 分钟前', deadline: '2025-05-31', accessDate: '', property: '未确认', workWindow: '', notes: '新办公区申请开通 300M 专线，客户希望月底前投入使用。' },
    { id: 'UC-2025-0417', customer: '海岳物流科技', address: '杭州市滨江区江虹路 122 号', type: '专线变更', status: '待交付', priority: '中', owner: '陈默', updated: '32 分钟前', deadline: '2025-05-29', accessDate: '2025-05-24', property: '已批准', workWindow: '工作日 09:00-17:00', notes: '需将现有专线迁移至新机房。' },
    { id: 'UC-2025-0416', customer: '启明医疗集团', address: '南京市建邺区云龙山路 66 号', type: '故障处置', status: '处理中', priority: '紧急', owner: '周予安', updated: '1 小时前', deadline: '2025-05-23', accessDate: '2025-05-22', property: '已批准', workWindow: '全天', notes: '核心交换设备链路抖动，已派运维人员到场。' },
    { id: 'UC-2025-0415', customer: '云帆教育', address: '上海市浦东新区张江路 500 号', type: '政企开网', status: '待确认', priority: '中', owner: '林知夏', updated: '2 小时前', deadline: '2025-06-02', accessDate: '2025-05-27', property: '待确认', workWindow: '工作日 09:00-17:00', notes: '客户新增两个楼层的无线覆盖需求。' },
    { id: 'UC-2025-0414', customer: '北辰能源', address: '合肥市高新区创新大道 18 号', type: '资源协调', status: '待排期', priority: '低', owner: '陈默', updated: '昨天', deadline: '2025-06-06', accessDate: '2025-05-30', property: '已批准', workWindow: '工作日 09:00-17:00', notes: '等待传输资源核验及现场勘查。' }
  ];
  const workers = [
    { id: 'intake', name: '小政 · 需求校验', role: '政企客户服务', zone: '政企客户服务区', task: '核验星河智造新址开网的进场日期与物业审批', progress: 68, status: '工作中', glyph: '政' },
    { id: 'delivery', name: '小网 · 故障研判', role: '网络运维与故障处置', zone: '网络运维与故障处置区', task: '分析启明医疗链路告警并整理影响范围', progress: 42, status: '待确认', glyph: '网' },
    { id: 'network', name: '小客 · 话术助理', role: '客服与营销提效', zone: '客服与营销提效区', task: '从已审核知识中整理群内高频问题答复草稿', progress: 81, status: '工作中', glyph: '客' },
    { id: 'analysis', name: '小数 · 数据治理', role: '数据治理与分析', zone: '数据治理与分析区', task: '检查服务数据缺失与重复项并汇总退单趋势', progress: 57, status: '工作中', glyph: '数' },
    { id: 'service', name: '小知 · HR知识助手', role: 'HR知识服务（主需求 8）', zone: '内部办公与员工服务区', task: '检索现行 HR 制度并整理带原文依据的员工答复', progress: 31, status: '工作中', glyph: '知', focus: '主需求 8 · HR 知识助手' },
    { id: 'office', name: '小创 · 创新策划', role: '开放创新', zone: '开放创新区', task: '整理新场景试点草案与待负责人确认的问题', progress: 92, status: '即将完成', glyph: '创' }
  ];
  const seedAgentMessages = [
    { workerId:'intake', action:'完成新址开网信息预审', detail:'星河智造 · 进场日期与物业审批' },
    { workerId:'delivery', action:'完成链路告警初步研判', detail:'启明医疗 · 等待网络负责人复核' },
    { workerId:'network', action:'整理群内高频问题答复草稿', detail:'引用已审核知识 · 等待人工确认' },
    { workerId:'analysis', action:'更新服务数据质量摘要', detail:'缺失项、重复项与退单趋势' },
    { workerId:'service', action:'生成 HR 制度答复并附原文', detail:'需求 8 · 未命中问题可转 HR 咨询' },
    { workerId:'office', action:'整理开放创新试点草案', detail:'新场景验证 · 等待负责人评审' },
    { workerId:'delivery', action:'同步故障处置待确认项', detail:'影响范围与恢复进度' }
  ];
  let agentTasks = [];
  let agentEvents = [];
  let accessWindows = [];
  let personnelResources = storage.read('personnelResources', []);
  if(!Array.isArray(personnelResources))personnelResources=[];
  let personnelSearch = '';
  let pendingPersonnelImport = [];
  let networkResources = [];
  let resourceQuery = '';
  let resourceStatusFilter = '全部';
  let resourceDateFilter = '未来7天';
  let dashboardStats = null;
  let orders = storage.read('orders', seedOrders);
  let chats = storage.read('chats', []);
  let channelBots = [];
  let groupQaConfigurations = [];
  let groupQaRecords = [];
  let knowledgeArticles = storage.read('knowledgeArticles', []);
  let knowledgeSources = [];
  let knowledgeCategory = '全部';
  let knowledgeSelectedId = '';
  let knowledgeQuery = '';
  let knowledgeMatches = [];
  let knowledgeSourcesOpen = true;
  let knowledgeWorkspace = storage.read('knowledgeWorkspace', 'hr');
  let hrTab = storage.read('hrTab', 'assistant');
  let hrDemoRole = storage.read('hrDemoRole', 'employee') === 'hr_admin' ? 'hr_admin' : 'employee';
  let hrKnowledgeArticles = [];
  let hrConsultations = [];
  let hrMySubmissions = [];
  let hrQuality = null;
  let hrQuery = '';
  let hrSearchResult = null;
  let hrArticleStatusFilter = '全部';
  let hrConsultationFilter = '未结案';
  let hrDraftFromFeedbackId = '';
  let orderEvents = [];
  let complianceAudits = [];
  let complianceReviewOriginal = '';
  let complianceReviewOrderId = '';
  let complianceCheckedAt = '';
  let channelWizardStep = 1;
  let notifications = [
    { id: 'notice-1', title: '工单退回提醒', body: '星河智造新办公区开网申请缺少物业审批与进场施工日期。', type: '工单通知', time: '10:24', orderId: 'UC-2025-0418', read: false },
    { id: 'notice-2', title: '交付排期确认', body: '请确认周六施工窗口是否可安排苏州交付班组。', type: '待办提醒', time: '09:50', orderId: 'UC-2025-0418', read: false },
    { id: 'notice-3', title: '服务日报已生成', body: '昨日政企服务日报已更新，包含处理时长和一次通过率。', type: '系统通知', time: '昨天 18:05', orderId: '', read: false },
    { id: 'notice-4', title: '资源状态更新', body: '苏州园区接入侧新增 4 个可用端口。', type: '资源提醒', time: '昨天 16:42', orderId: '', read: true }
  ];
  let route = 'dashboard';
  let activeChat = null;
  let selectedOrderId = null;
  let orderFilter = '全部';
  let messageFilter = '全部消息';
  let messageFiltersCollapsed = storage.read('messageFiltersCollapsed', false);
  let messageFilterSide = storage.read('messageFilterSide', 'left');
  let pendingOrderImport = null;
  let workerSelected = null;
  let workerDetailOpen = false;
  let agentChatWorkerId = null;
  let agentChatOpen = false;
  let agentChatTab = 'chat';
  let agentChatMessages = storage.read('agentChats', {});
  let agentChatQuery = '';
  let twinView = 'angled';
  let analyticsRange = '近 30 天';
  let dashboardChartMode = '工单量';
  let dashboardCalendarCursor = new Date();
  let dashboardCalendarSelectedDate = new Date();
  let analyticsTab = '总览';
  let analyticsHrSyncing = false;
  let analyticsHrSource = '';
  let analyticsHrSyncedAt = '';
  let analyticsFilters = { type: '全部服务类型', region: '全部区域', status: '全部状态', owner: '全部负责人' };
  let analyticsDrillFilter = null;
  let expandedInsight = '';
  let theme = storage.read('theme', 'dark');
  let modelConfig = storage.read('model', { provider: 'DeepSeek', model: 'deepseek-flash', endpoint: 'https://api.deepseek.com', temperature: 0.3 });
  const MODEL_PROVIDER_CATALOG = [
    {id:'DeepSeek',group:'官方服务',model:'deepseek-flash',endpoint:'https://api.deepseek.com',help:'DeepSeek 官方兼容接口；模型 ID 使用 deepseek-flash。'},
    {id:'OpenAI',group:'官方服务',model:'gpt-4.1-mini',endpoint:'https://api.openai.com/v1',help:'OpenAI Chat Completions 接口。'},
    {id:'通义千问',group:'官方服务',model:'qwen-plus',endpoint:'https://dashscope.aliyuncs.com/compatible-mode/v1',help:'阿里云百炼 OpenAI 兼容接口。'},
    {id:'智谱 GLM',group:'官方服务',model:'glm-4.5-flash',endpoint:'https://open.bigmodel.cn/api/paas/v4',help:'智谱 AI 官方兼容接口。'},
    {id:'OpenAI兼容接口',label:'自定义服务 / 兼容接口',group:'自建 / 兼容服务',model:'',endpoint:'',help:'可以自定义 API Base URL 和模型 ID；支持 OpenAI Chat Completions 兼容服务。'}
  ];
  const skillCatalog = [
    { id:'task-planning', name:'任务规划', category:'工作流', description:'把复杂目标拆成步骤、依赖和验收标准。' },
    { id:'goal-progress', name:'目标推进', category:'工作流', description:'围绕目标跟踪进展并给出下一步行动。' },
    { id:'web-search', name:'联网搜索与来源核验', category:'信息检索', description:'检索公开网页，整理摘要并附上来源链接。' },
    { id:'github-repo-search', name:'GitHub 关键词检索', category:'信息检索', description:'按关键词查找公开仓库，查看简介、语言、收藏数与最近更新时间。' },
    { id:'search-engine-discovery', name:'开源搜索引擎选型', category:'信息检索', description:'在 GitHub 查找网页元搜索与企业全文检索方案，区分用途并比较接口、部署和维护线索。' },
    { id:'hr-knowledge', name:'HR 政策问答', category:'人力资源', description:'提醒使用 HR 专用知识库原文，不将公开网页当作公司制度。' },
    { id:'compliance-review', name:'合规文案审查', category:'质量审核', description:'检查敏感信息、风险用语、未经核实的承诺和表达问题。' },
    { id:'report-writing', name:'数据分析与报告', category:'业务分析', description:'结合指标口径、趋势和数据限制生成分析摘要。' },
    { id:'job-handover', name:'岗位薪火与交接', category:'知识传承', description:'结构化整理岗位职责、关键事项、周期任务与交接资料。' }
  ];
  let skillConfig = storage.read('skillConfig', Object.fromEntries(skillCatalog.map((skill) => [skill.id, true])));
  const pluginCatalog = [
    { id:'deepseek', name:'DeepSeek 模型', category:'模型服务', description:'新对话与 HR 助手的模型推理服务。', state:'在模型配置中连接', action:'model-settings' },
    { id:'builtin-search', name:'天枢内置网页搜索', category:'信息检索', description:'对话内直接搜索公开网页并附来源，无需单独申请搜索 API Key 或部署搜索服务。', state:'免配置 · 已内置' },
    { id:'tavily', name:'Tavily 搜索（可选）', category:'信息检索', description:'可选的 AI 搜索服务；连接后替代默认免配置搜索。', state:'可选增强', action:'web-search-settings' },
    { id:'github', name:'GitHub 仓库搜索', category:'信息检索', description:'在对话中按关键词检索公开仓库，展示简介、语言、收藏数与更新时间；匿名 API 有速率限制。', state:'公开 API 可用', action:'skill-picker' },
    { id:'searxng', name:'SearXNG 网页元搜索', category:'开源搜索引擎', description:'自托管聚合多个公开搜索源；适合隐私可控的网页搜索，需部署实例并启用 JSON 输出。', state:'候选 · 待部署', url:'https://github.com/searxng/searxng', action:'searxng-settings' },
    { id:'rustxng', name:'RustXNG AI 搜索', category:'开源搜索引擎', description:'基于 SearXNG 的自托管搜索与 grounding 项目，提供面向 Agent 的 JSON 接口；需评估成熟度与部署维护成本。', state:'候选 · 待评估', url:'https://github.com/RustXNG/RustXNG' },
    { id:'meilisearch', name:'Meilisearch 全文检索', category:'企业知识', description:'用于内部文档、标签和岗位资料的全文检索；不负责搜索公网网页。', state:'待部署服务', url:'https://github.com/meilisearch/meilisearch' },
    { id:'feishu', name:'飞书机器人', category:'消息平台', description:'通过机器人接入配置管理应用凭据和事件路由。', state:'前往机器人接入', action:'channel-manage' },
    { id:'wecom', name:'企业微信机器人', category:'消息平台', description:'通过机器人接入配置管理应用凭据和事件路由。', state:'前往机器人接入', action:'channel-manage' },
    { id:'dingtalk', name:'钉钉机器人', category:'消息平台', description:'通过机器人接入配置管理应用凭据和事件路由。', state:'前往机器人接入', action:'channel-manage' },
    { id:'obsidian', name:'Obsidian Markdown', category:'知识来源', description:'将本地 Vault Markdown 导入企业知识库。', state:'前往企业知识库', action:'open-knowledge' }
  ];
  let currentSettingsTab = '通用';
  let remoteSaveTimer = null;
  async function apiRequest(path, options = {}) {
    const response = await fetch(path, { ...options, headers: { ...(options.body ? { 'content-type': 'application/json' } : {}), ...(path.startsWith('/api/hr/')||path.startsWith('/api/group-qa/') ? { 'x-demo-role': hrDemoRole } : {}), ...(options.headers || {}) }, body: options.body && typeof options.body !== 'string' ? JSON.stringify(options.body) : options.body });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error?.message || `请求失败（${response.status}）`);
    return payload;
  }

  const routeNames = { dashboard: '仪表盘', orders: '工单中心', order: '工单详情', resources: '资源与排期', messages: '消息中心', twin: '数字员工工区', knowledge: '企业知识库', analytics: '数据分析', marketing: '营销雷达', zhijia: '智家预览', chat: '新对话' };
  const statusClass = (status) => ({ 待补充: 'amber', 待确认: 'amber', 待交付: 'blue', 处理中: 'blue', 待排期: '', 已完成: 'green', 已关闭: '' }[status] || '');
  const tag = (text, tone = '') => `<span class="tag ${tone}">${escapeHtml(text)}</span>`;
  const actionButton = (label, action, kind = 'secondary-button', extra = '') => `<button class="${kind}" data-action="${action}" ${extra}>${label}</button>`;
  const pageHeading = (title, subtitle, actions = '') => `<div class="page-heading"><div><div class="eyebrow">UNICOM · SERVICE OPERATIONS</div><h1>${title}</h1><p class="subheading">${subtitle}</p></div><div class="heading-actions">${actions}</div></div>`;

  async function refreshHrData() {
    if(location.protocol==='file:')return;
    try{
      const [articles,consultations,submissions]=await Promise.all([apiRequest('/api/hr/knowledge/articles'),apiRequest('/api/hr/consultations'),apiRequest('/api/hr/knowledge/submissions')]);
      hrKnowledgeArticles=articles.items||[];hrConsultations=consultations.items||[];hrMySubmissions=submissions.items||[];
      if(hrDemoRole==='hr_admin')hrQuality=await apiRequest('/api/hr/knowledge/quality');else hrQuality=null;
    }catch(error){if(route==='knowledge')toast(`HR 知识服务暂不可用：${error.message}`);}
  }

  function persist() {
    dashboardStats = null;
    storage.write('orders', orders); storage.write('chats', chats); storage.write('agentChats', agentChatMessages); storage.write('model', modelConfig); storage.write('theme', theme); storage.write('knowledgeArticles', knowledgeArticles); storage.write('personnelResources',personnelResources);
    if (location.protocol === 'file:') return;
    clearTimeout(remoteSaveTimer);
    remoteSaveTimer = setTimeout(() => {
      fetch('/api/state', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ orders, chats, model: modelConfig, theme }) }).catch(() => {});
    }, 180);
  }
  async function hydrateFromServer() {
    if (location.protocol === 'file:') return;
    try {
      const response = await fetch('/api/bootstrap'); if (!response.ok) return;
      const data = await response.json();
      if (Array.isArray(data.orders)) orders = data.orders;
      if (Array.isArray(data.conversations)) chats = data.conversations;
      if (Array.isArray(data.channelBots)) channelBots = data.channelBots;
      if (Array.isArray(data.groupQaConfigurations)) groupQaConfigurations = data.groupQaConfigurations;
      if (Array.isArray(data.notifications)) notifications = data.notifications;
      if (Array.isArray(data.workers)) workers.splice(0, workers.length, ...data.workers);
      if (Array.isArray(data.agentTasks)) agentTasks = data.agentTasks;
      if (Array.isArray(data.agentEvents)) agentEvents = data.agentEvents;
      if (Array.isArray(data.accessWindows)) accessWindows = data.accessWindows;
      if (Array.isArray(data.personnelResources)) personnelResources = data.personnelResources;
      if (Array.isArray(data.networkResources)) networkResources = data.networkResources;
      if (Array.isArray(data.knowledgeArticles)) knowledgeArticles = data.knowledgeArticles;
      if (Array.isArray(data.knowledgeSources)) knowledgeSources = data.knowledgeSources;
      if (Array.isArray(data.orderEvents)) orderEvents = data.orderEvents;
      if (Array.isArray(data.complianceAudits)) complianceAudits = data.complianceAudits;
      if (data.dashboard) dashboardStats = data.dashboard;
      if (data.settings?.model) modelConfig = { ...data.settings.model };
      if (modelConfig.provider === 'DeepSeek' && ['DeepSeek V3', 'deepseek-chat'].includes(modelConfig.model)) modelConfig.model = 'deepseek-flash';
      if (['dark','light'].includes(data.settings?.theme)) theme = data.settings.theme;
      storage.write('orders',orders); storage.write('chats',chats); storage.write('model',modelConfig); storage.write('theme',theme);
      storage.write('knowledgeArticles',knowledgeArticles);
      storage.write('personnelResources',personnelResources);
      await refreshHrData();
      render();
    } catch { /* local browser cache remains usable while the API is unavailable */ }
  }
  function toast(message) {
    const region = $('#toast-region');
    const node = document.createElement('div'); node.className = 'toast'; node.textContent = message; region.append(node);
    setTimeout(() => node.remove(), 3200);
  }
  function navigate(next, options = {}) {
    route = next;
    if (options.orderId) selectedOrderId = options.orderId;
    if (next !== 'chat') activeChat = null;
    if (next !== 'twin') { agentChatOpen=false; workerDetailOpen=false; }
    render();
    if(next==='knowledge')refreshHrData().then(()=>{if(route==='knowledge')render();});
    if(next==='analytics')loadAnalyticsPersonnel();
    if (window.innerWidth <= 820) $('#app').classList.remove('sidebar-expanded');
  }
  function updateNav() {
    $$('[data-route]').forEach((el) => el.classList.toggle('active', el.dataset.route === route || (route === 'order' && el.dataset.route === 'orders')));
    $('#breadcrumb').innerHTML = `工作台 <span>/</span> ${routeNames[route] || '仪表盘'}`;
    $('#nav-orders-count').textContent = orders.filter((item) => !['已完成', '已关闭'].includes(item.status)).length;
    const unread = notifications.filter((message) => !message.read).length;
    $$('.rail-link .unread-count').forEach((badge) => { badge.textContent = unread; badge.classList.toggle('hidden', unread === 0); });
  }
  function renderConversationList() {
    const list = $('#conversation-list');
    if (!chats.length) { list.innerHTML = '<div class="tiny-muted" style="padding:8px">还没有对话，开始一次新对话吧。</div>'; return; }
    list.innerHTML = `<div class="conversation-group-label">最近</div>${chats.slice().reverse().map((chat) => `<button class="conversation-item ${activeChat === chat.id ? 'selected' : ''}" data-chat-id="${chat.id}"><span>◌</span><span class="chat-title">${escapeHtml(chat.title)}</span><span class="chat-more" data-action="chat-menu" data-id="${chat.id}">···</span></button>`).join('')}`;
  }
  function metricCard(label, value, note, icon, tone = '') {
    return `<article class="card metric-card"><div class="metric-icon ${tone}">${icon}</div><div><span>${label}</span><b>${value}</b><small>${note}</small></div></article>`;
  }
  function slaView(item) {
    if(['已完成','已关闭','已取消'].includes(item.status))return {status:'stopped',remainingMs:0,dueAt:item.slaDueAt||'',owner:item.slaOwner||item.owner||'',escalatedTo:item.slaEscalatedTo||''};
    const due=Date.parse(item.slaDueAt||'');
    if(!Number.isFinite(due))return {status:'unknown',remainingMs:0,dueAt:'',owner:item.slaOwner||item.owner||'',escalatedTo:item.slaEscalatedTo||''};
    const remainingMs=due-Date.now();
    return {status:item.slaEscalatedAt?'escalated':remainingMs<=0?'overdue':remainingMs<=15*60_000?'at_risk':'on_track',remainingMs,dueAt:item.slaDueAt,owner:item.slaOwner||item.owner||'',escalatedTo:item.slaEscalatedTo||''};
  }
  function formatSlaRemaining(view) {
    if(view.status==='stopped')return '计时已停止';
    if(view.status==='unknown')return '未设置时限';
    const minutes=Math.ceil(Math.abs(view.remainingMs)/60_000),hours=Math.floor(minutes/60),days=Math.floor(hours/24);
    const duration=days?`${days}天 ${hours%24}小时`:hours?`${hours}小时 ${minutes%60}分`:`${minutes}分钟`;
    if(view.status==='escalated')return `已超时 ${duration} · 已升级主管`;
    if(view.status==='overdue')return `已超时 ${duration} · 待升级`;
    return `剩余 ${duration}`;
  }
  function slaLabel(status) { return ({on_track:'处理中',at_risk:'临近超时',overdue:'已超时',escalated:'主管督办',stopped:'已结束',unknown:'未设置时限'})[status]||'处理中'; }
  function renderSlaBanner(item) {
    const view=slaView(item),tone=view.status==='at_risk'?'warning':(['overdue','escalated'].includes(view.status)?'danger':view.status==='stopped'?'done':'normal');
    return `<section class="sla-banner ${tone}" data-sla-order-id="${escapeHtml(item.id)}"><span class="sla-banner-icon">${tone==='danger'?'!':tone==='warning'?'◷':'◴'}</span><div class="sla-banner-main"><b>工单时限督办　${slaLabel(view.status)}</b><small>负责人：${escapeHtml(view.owner||item.owner||'待分配')}${view.escalatedTo?`　·　升级至：${escapeHtml(view.escalatedTo)}`:''}</small></div><strong class="sla-countdown" data-sla-order-id="${escapeHtml(item.id)}" data-sla-due-at="${escapeHtml(view.dueAt)}" data-sla-escalated-at="${escapeHtml(item.slaEscalatedAt||'')}" data-sla-status="${view.status}">${formatSlaRemaining(view)}</strong><small class="sla-deadline">截止 ${view.dueAt?new Date(view.dueAt).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}):'—'}</small></section>`;
  }
  function renderOrderAuditSection(orderId) {
    const events=orderEvents.filter((event)=>event.orderId===orderId).slice(0,8),audits=complianceAudits.filter((event)=>event.orderId===orderId).slice(0,5);
    if(!events.length&&!audits.length)return '';
    const eventNames={sla_warning:'临近超时提醒',sla_escalated:'超时升级主管',created:'工单创建',checked:'信息校验',handoff:'转交处理',updated:'工单更新'};
    return `<section class="card order-audit-card"><div class="card-head"><div><h2>时限与合规审计</h2><span class="tiny-muted">负责人提醒、超时升级和对外话术审核记录</span></div>${tag(`${events.length+audits.length} 条记录`,'blue')}</div><div class="order-audit-list">${events.map((event)=>`<div class="order-audit-row"><span class="order-audit-dot ${event.type==='sla_escalated'?'danger':event.type==='sla_warning'?'warning':''}"></span><div><b>${escapeHtml(eventNames[event.type]||event.type)}</b><small>${escapeHtml(event.reason||'工单状态已更新')} · ${escapeHtml(event.actor||'天枢')}</small></div><time>${escapeHtml((event.createdAt||'').replace('T',' ').slice(0,16))}</time></div>`).join('')}${audits.map((record)=>`<div class="order-audit-row"><span class="order-audit-dot compliance"></span><div><b>客户话术审核${record.decision==='approved'?'已确认':'未通过'}</b><small>${escapeHtml(record.reviewer)} · ${escapeHtml(record.changeSummary)}${record.confirmedAt?` · 确认 ${escapeHtml(record.confirmedAt.replace('T',' ').slice(0,16))}`:''}</small></div><time>${escapeHtml((record.reviewedAt||'').replace('T',' ').slice(0,16))}</time></div>`).join('')}</div></section>`;
  }
  function refreshSlaLabels() {
    $$('.sla-table-label').forEach((el)=>{const view=slaView(orders.find((item)=>item.id===el.dataset.slaOrderId)||{status:'处理中',slaDueAt:el.dataset.slaDueAt,slaEscalatedAt:el.dataset.slaEscalatedAt});el.textContent=formatSlaRemaining(view);['on_track','at_risk','overdue','escalated','stopped','unknown'].forEach((status)=>el.classList.toggle(status,view.status===status));});
    $$('.sla-countdown').forEach((el)=>{
      const view=slaView(orders.find((item)=>item.id===el.dataset.slaOrderId)||{status:'处理中',slaDueAt:el.dataset.slaDueAt,slaEscalatedAt:el.dataset.slaEscalatedAt});
      el.textContent=formatSlaRemaining(view);el.dataset.slaStatus=view.status;
      const banner=el.closest('.sla-banner');banner?.classList.toggle('warning',view.status==='at_risk');banner?.classList.toggle('danger',['overdue','escalated'].includes(view.status));const title=banner?.querySelector('.sla-banner-main b');if(title)title.textContent=`工单时限督办　${slaLabel(view.status)}`;
      el.classList.toggle('sla-urgent',['overdue','escalated'].includes(view.status)||view.status==='at_risk');
    });
  }
  function localComplianceFindings(text) {
    const checks=[['mobile','疑似手机号','block',/(?:^|[^\d])(1[3-9]\d{9})(?!\d)/g],['email','邮箱地址','block',/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/ig],['identity','疑似身份证号','block',/(?:^|[^0-9Xx])([1-9]\d{5}(?:18|19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[0-9Xx])(?=$|[^0-9Xx])/g],['credential','疑似密码、令牌或验证码','block',/(?:API[\s_-]?KEY|TOKEN|SECRET|密码|口令|验证码)\s*[:：=]\s*[\w-]{4,}/ig],['absolute_promise','绝对化或未核实承诺','warning',/保证|肯定能|绝对|100%|百分之百|无条件赔偿|立即恢复|最迟恢复|永久免费|一定(?:可以|能|完成)/g],['unapproved_compensation','未核实的补偿或赔偿表述','warning',/补偿|赔偿|免费服务|费用全免/g]];
    return checks.flatMap(([code,label,severity,pattern])=>{const match=String(text||'').match(pattern);return match?[{code,label,severity,match:match[0].trim()}]:[];});
  }
  function renderComplianceFindings(findings=[],checkedAt='') {
    const blocked=findings.some((item)=>item.severity==='block'),warnings=findings.filter((item)=>item.severity==='warning').length;
    const summary=blocked?'发现需移除的敏感信息，暂不能确认外发。':warnings?'存在风险用语，请修订或填写主管复核意见。':'未发现规则库中的敏感信息或高风险承诺，可由审核人确认。';
    const tone=blocked?'block':warnings?'warning':'passed';
    return `<div class="compliance-result ${tone}"><div class="compliance-result-head"><span>${blocked?'!':warnings?'◷':'✓'}</span><div><b>${blocked?'需修改敏感信息':warnings?'需要人工复核':'基础检查通过'}</b><small>${escapeHtml(summary)}${checkedAt?` · 检查于 ${escapeHtml(checkedAt.replace('T',' ').slice(0,16))}`:''}</small></div></div>${findings.length?`<ul>${findings.map((item)=>`<li><b>${escapeHtml(item.label)}</b><span>${item.severity==='block'?'需删除或替换':'需确认业务依据'}${item.match?` · ${escapeHtml(item.match)}`:''}</span></li>`).join('')}</ul>`:'<p>未匹配到已配置的敏感信息或风险词规则。</p>'}</div>`;
  }
  function openComplianceReview(text,orderId='') {
    complianceReviewOriginal=String(text||'');complianceReviewOrderId=orderId||'';complianceCheckedAt='';
    openModal('对外发送前 · 合规审核',`<div class="compliance-review-form"><div class="compliance-review-banner"><b>逐项核对后再复制</b><span>将检查敏感信息、绝对化承诺和未核实的补偿表述。审核记录会保存原稿、修改稿、审核人及确认时间。</span></div><label>客户沟通内容<textarea class="form-textarea compliance-draft" id="compliance-draft">${escapeHtml(complianceReviewOriginal)}</textarea></label><div class="compliance-review-meta"><label>审核人<input class="form-input" id="compliance-reviewer" value="林知夏" /></label><label>主管复核意见（命中风险用语时必填）<input class="form-input" id="compliance-reason" placeholder="说明承诺依据或修改决定" /></label></div><div id="compliance-findings">${renderComplianceFindings(localComplianceFindings(complianceReviewOriginal))}</div><div class="compliance-history-hint">审核确认后只会复制文本并写入审计记录；当前版本没有真实外发通道。</div></div>`,{footer:`<button class="secondary-button" data-action="close-modal">取消</button><button class="secondary-button" data-action="compliance-check">重新检查</button><button class="primary-button" data-action="compliance-approve">确认审核并复制</button>`});
    runComplianceReviewCheck();
  }
  async function runComplianceReviewCheck() {
    const text=$('#compliance-draft')?.value??complianceReviewOriginal;if(!$('#compliance-findings'))return;
    try {const result=location.protocol==='file:'?{findings:localComplianceFindings(text),checkedAt:new Date().toISOString()}:await apiRequest('/api/compliance/check',{method:'POST',body:{text}});complianceCheckedAt=result.checkedAt||new Date().toISOString();$('#compliance-findings').innerHTML=renderComplianceFindings(result.findings||[],complianceCheckedAt);}
    catch(error){$('#compliance-findings').innerHTML=`<div class="compliance-result warning"><b>审核服务暂不可用</b><p>${escapeHtml(error.message)}。请稍后重试。</p></div>`;}
  }
  async function confirmComplianceReview() {
    const reviewedText=$('#compliance-draft')?.value||'',reviewer=$('#compliance-reviewer')?.value.trim()||'',reviewerReason=$('#compliance-reason')?.value.trim()||'';
    if(!reviewedText.trim()||!reviewer){toast('请填写审核内容和审核人。');return;}
    try {
      const checked=location.protocol==='file:'?{findings:localComplianceFindings(reviewedText),checkedAt:new Date().toISOString()}:await apiRequest('/api/compliance/check',{method:'POST',body:{text:reviewedText}});
      complianceCheckedAt=checked.checkedAt||new Date().toISOString();$('#compliance-findings').innerHTML=renderComplianceFindings(checked.findings||[],complianceCheckedAt);
      if((checked.findings||[]).some((item)=>item.severity==='block')){toast('敏感信息尚未移除，本次审核已记录为未通过。');}
      let record;
      if(location.protocol==='file:'){
        if((checked.findings||[]).some((item)=>item.severity==='block'))return;
        if((checked.findings||[]).some((item)=>item.severity==='warning')&&!reviewerReason){toast('命中风险用语，请填写主管复核意见。');return;}
        record={id:`audit-${Date.now()}`,orderId:complianceReviewOrderId,reviewer,originalText:complianceReviewOriginal,reviewedText,changed:reviewedText!==complianceReviewOriginal,changeSummary:reviewedText!==complianceReviewOriginal?'审核人修改了客户文案':'审核后未修改文案',findings:checked.findings||[],reviewerReason,decision:'approved',checkedAt:complianceCheckedAt,reviewedAt:new Date().toISOString(),confirmedAt:new Date().toISOString()};
      } else {
        const response=await fetch('/api/compliance/audits',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({orderId:complianceReviewOrderId,conversationId:activeChat||'',reviewer,originalText:complianceReviewOriginal,reviewedText,reviewerReason,checkedAt:complianceCheckedAt})});
        const payload=await response.json().catch(()=>({}));
        if(!response.ok){if(payload.record)complianceAudits.unshift(payload.record);if(payload.findings)$('#compliance-findings').innerHTML=renderComplianceFindings(payload.findings,complianceCheckedAt);toast(payload.error?.message||'未能完成审核确认。');return;}
        record=payload.record;
      }
      complianceAudits.unshift(record);storage.write('complianceAudits',complianceAudits);
      let copied=false;try{await navigator.clipboard.writeText(reviewedText);copied=true;}catch{}
      closeModal();if(route==='order')render();toast(copied?'审核记录已保存，已复制文案；未发送。':'审核记录已保存。当前无法自动复制，请手动复制审核内容。');
    } catch(error){toast(error.message);}
  }
  function openComplianceAuditLog() {
    const records=complianceAudits.slice(0,100);
    const rows=records.map((record)=>`<article class="compliance-audit-entry"><div class="compliance-audit-head"><b>${record.decision==='approved'?'审核已确认':record.decision==='needs_supervisor'?'待主管复核':'审核未通过'}</b><span>${escapeHtml(record.reviewer)}</span><time>${escapeHtml((record.confirmedAt||record.reviewedAt||record.createdAt||'').replace('T',' ').slice(0,16))}</time></div><div class="compliance-audit-meta">${record.orderId?`工单 ${escapeHtml(record.orderId)}　·　`:''}${escapeHtml(record.changeSummary||'')}　·　修改：${record.changed?'是':'否'}　·　确认时间：${escapeHtml(record.confirmedAt?record.confirmedAt.replace('T',' ').slice(0,16):'未确认')}</div>${record.findings?.length?`<div class="compliance-audit-flags">${record.findings.map((item)=>tag(item.label,item.severity==='block'?'red':'amber')).join('')}</div>`:''}<details><summary>查看原稿与审核稿</summary><div class="compliance-audit-text"><b>原稿</b><pre>${escapeHtml(record.originalText||'')}</pre><b>审核稿</b><pre>${escapeHtml(record.reviewedText||'')}</pre>${record.reviewerReason?`<b>复核说明</b><p>${escapeHtml(record.reviewerReason)}</p>`:''}</div></details></article>`).join('');
    openModal('合规审核记录',`<div class="compliance-audit-log">${rows||'<div class="empty-state">还没有对外话术审核记录。</div>'}</div>`,{footer:`<button class="primary-button" data-action="close-modal">关闭</button>`});
  }
  function renderDashboard() {
    const open = orders.filter((item) => !['已完成', '已关闭'].includes(item.status));
    const pending = orders.filter((item) => ['待补充', '待确认', '待排期'].includes(item.status));
    const averageDays = dashboardStats?.metrics?.averageDays ?? null;
    const completeness = dashboardStats?.metrics?.completeness ?? (orders.length?Math.round(orders.filter((item)=>item.accessDate&&['已批准','不需要'].includes(item.property)&&item.workWindow).length/orders.length*1000)/10:0);
    const dates=Array.from({length:14},(_,offset)=>{const date=new Date();date.setHours(0,0,0,0);date.setDate(date.getDate()-(13-offset));return date.toISOString().slice(0,10);});
    const orderTrend=dashboardStats?.trend?.length?dashboardStats.trend:dates.map((key)=>orders.filter((item)=>String(item.createdAt||'').slice(0,10)===key).length);
    const completedTrend=dashboardStats?.completedTrend?.length?dashboardStats.completedTrend:dates.map((key)=>orders.filter((item)=>String(item.slaClosedAt||'').slice(0,10)===key).length);
    const trend=dashboardChartMode==='完成量'?completedTrend:orderTrend,trendMax=Math.max(1,...trend);
    const trendNoticeHtml=trend.some((value)=>value>0)?'':`<div class="trend-no-data">近 14 天没有新增或闭环记录。</div>`;
    const recentTrend=trend.slice(-7).reduce((sum,value)=>sum+value,0),previousTrend=trend.slice(0,7).reduce((sum,value)=>sum+value,0);
    const trendChange=previousTrend?Math.round((recentTrend-previousTrend)/previousTrend*100):null;
    const statusCounts=dashboardStats?.statusCounts||orders.reduce((counts,item)=>(counts[item.status]=(counts[item.status]||0)+1,counts),{});
    const channelOverview=[['wecom','企业微信'],['dingtalk','钉钉'],['feishu','飞书']].map(([id,name])=>{const items=channelBots.filter((bot)=>bot.platform===id);return {id,name,total:items.length,ready:items.filter((bot)=>bot.configurationComplete).length,enabled:items.filter((bot)=>bot.enabled).length};});
    const serviceMix=[...new Set(orders.map((item)=>item.type||'未分类'))].map((type)=>({type,count:orders.filter((item)=>item.type===type).length})).sort((a,b)=>b.count-a.count).slice(0,5);
    const ownerWorkload=[...new Set(open.map((item)=>item.owner||'未分配'))].map((owner)=>({owner,count:open.filter((item)=>(item.owner||'未分配')===owner).length})).sort((a,b)=>b.count-a.count).slice(0,5);
    const slaCounts={正常:0,临近:0,超时:0,已结束:0};
    orders.forEach((item)=>{const state=slaView(item).status;if(state==='on_track')slaCounts.正常++;else if(state==='at_risk')slaCounts.临近++;else if(['overdue','escalated'].includes(state))slaCounts.超时++;else slaCounts.已结束++;});
    const flowStages=[['待补充',orders.filter((item)=>item.status==='待补充').length],['处理中',orders.filter((item)=>['待确认','待排期','处理中'].includes(item.status)).length],['待交付',orders.filter((item)=>item.status==='待交付').length],['已闭环',orders.filter((item)=>['已完成','已关闭'].includes(item.status)).length]];
    const maxFlow=Math.max(1,...flowStages.map(([,count])=>count)),maxService=Math.max(1,...serviceMix.map((item)=>item.count)),maxOwnerWorkload=Math.max(1,...ownerWorkload.map((item)=>item.count));
    const calendarYear=dashboardCalendarCursor.getFullYear(),calendarMonth=dashboardCalendarCursor.getMonth(),calendarFirstDay=new Date(calendarYear,calendarMonth,1).getDay(),calendarDaysInMonth=new Date(calendarYear,calendarMonth+1,0).getDate();
    const localDateKey=(date)=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
    const calendarTodayKey=localDateKey(new Date()),calendarSelectedKey=localDateKey(dashboardCalendarSelectedDate);
    const calendarCells=Array.from({length:42},(_,index)=>{const day=index-calendarFirstDay+1;if(day<1||day>calendarDaysInMonth)return '<span class="calendar-day empty"></span>';const date=new Date(calendarYear,calendarMonth,day),key=localDateKey(date);const slots=orders.filter((item)=>String(item.accessDate||'').slice(0,10)===key&&!['已完成','已关闭'].includes(item.status)).length;const risks=orders.filter((item)=>String(item.deadline||'').slice(0,10)===key&&!['已完成','已关闭'].includes(item.status)).length;return `<button class="calendar-day ${key===calendarSelectedKey?'selected':''} ${key===calendarTodayKey?'today':''} ${slots?'has-slot':''} ${risks?'has-risk':''}" data-action="calendar-day" data-value="${key}" title="${slots} 项施工安排 · ${risks} 项计划时限">${day}</button>`;}).join('');
    const calendarSelectedOrders=[...new Map(orders.filter((item)=>String(item.accessDate||'').slice(0,10)===calendarSelectedKey||String(item.deadline||'').slice(0,10)===calendarSelectedKey).map((item)=>[item.id,item])).values()];
    const calendarSelectedLabel=calendarSelectedKey===calendarTodayKey?'今日待办与施工安排':`${dashboardCalendarSelectedDate.getMonth()+1}月${dashboardCalendarSelectedDate.getDate()}日待办与施工安排`;
    return `${pageHeading('早上好，林知夏', '这里是今天的政企服务运营概览。所有指标均为本地演示数据。', `<button class="pill-select" data-action="date-range">近 7 天⌄</button>${actionButton('＋ 新建工单', 'new-order', 'primary-button')}`)}
      <div class="metric-grid">${metricCard('待处理工单', dashboardStats?.metrics?.activeOrders ?? open.length, '当前未闭环工单', '☷', 'blue')}${metricCard('待补充信息', dashboardStats?.metrics?.missingInfo ?? pending.length, '待补充、待确认或待排期', '⌑', 'amber')}${metricCard('平均处理时长', averageDays===null?'暂无数据':`${averageDays} 天`, '仅按已有闭环时间记录计算', '◷', 'green')}${metricCard('信息完整率', orders.length?`${completeness}%`:'暂无数据', '按当前工单关键字段计算', '✧', 'purple')}</div>
      <section class="channel-overview"><div class="channel-overview-heading"><div><b>协作平台接入</b><small>配置启用状态与平台连接状态分开展示</small></div><button class="text-button" data-action="channel-manage">管理接入 →</button></div><div class="channel-overview-list">${channelOverview.map((item)=>`<div class="channel-overview-item"><span class="channel-platform-logo ${item.id}">${item.id==='wecom'?'企微':item.id==='dingtalk'?'钉':'飞'}</span><div><b>${item.name}</b><small>${item.total?`${item.total} 项配置 · ${item.ready} 项完整`:'尚未配置'}</small></div><em>${item.enabled?'天枢已启用 · 平台未连接':'未启用'}</em></div>`).join('')}</div></section>
      <div class="dashboard-top"><section class="card trend-card"><div class="card-head"><div><h2>服务请求趋势</h2><span class="tiny-muted">近 14 天，按工单创建或闭环日期统计</span></div><div class="trend-toolbar"><div class="segmented"><button class="${dashboardChartMode==='工单量'?'active':''}" data-action="chart-mode" data-value="工单量">工单量</button><button class="${dashboardChartMode==='完成量'?'active':''}" data-action="chart-mode" data-value="完成量">完成量</button></div><button class="icon-button tiny" data-action="chart-download" title="导出摘要">↗</button></div></div><div class="trend-value-row"><b class="trend-value" id="chart-total">${recentTrend}</b><span class="trend-change ${trendChange!==null&&trendChange<0?'down':''}">${trendChange===null?'暂无前周期对比':`${trendChange>=0?'↑':'↓'} ${Math.abs(trendChange)}%`}</span><span class="chart-compare">近 7 天 vs 前 7 天</span></div>${trendNoticeHtml}<div class="bar-chart"><div class="bar-y-labels"><span>${trendMax}</span><span>${Math.round(trendMax*.75)}</span><span>${Math.round(trendMax*.5)}</span><span>${Math.round(trendMax*.25)}</span><span>0</span></div><div class="bar-items">${trend.map((n, i) => {const day=new Date(`${dates[i]}T00:00:00`);return `<div class="bar-item ${i === trend.length - 1 ? 'active' : ''}" tabindex="0" title="${dates[i]} · ${n} 单"><div class="bar-column" style="--bar-height:${n?Math.max(5,n/trendMax*100):1}%" data-value="${n} 单"></div><span class="bar-label">${day.getMonth()+1}/${day.getDate()}</span></div>`;}).join('')}</div></div><div class="dashboard-foot"><span class="tiny-muted">数据来源：本平台工单记录</span><button class="text-button" data-route="analytics">查看详细分析 →</button></div></section>
      <section class="card calendar-card"><div class="calendar-head"><button class="calendar-nav" data-action="calendar-prev" aria-label="上个月">‹</button><strong id="calendar-title">${calendarYear} 年 ${calendarMonth+1} 月</strong><button class="calendar-nav" data-action="calendar-next" aria-label="下个月">›</button></div><div class="calendar-grid">${['日','一','二','三','四','五','六'].map((day) => `<span class="calendar-weekday">${day}</span>`).join('')}${calendarCells}</div><div class="calendar-summary"><div><b>${calendarSelectedOrders.length}</b><small>${calendarSelectedLabel}</small></div><span class="summary-icon">▦</span></div><div class="tiny-muted calendar-legend">🟢 施工安排　　🟠 计划时限</div></section></div>
      <div class="dashboard-bottom"><section class="card summary-card"><div class="card-head"><div class="ai-title"><span class="ai-spark">✦</span><h2>天枢运营简报</h2></div><span class="tag blue">刚刚更新</span></div><p class="summary-copy">当前工单共 <strong>${orders.length} 笔</strong>，其中 <strong>${pending.length} 笔</strong>等待关键信息补充。建议优先核对进场日期、物业审批和施工窗口；摘要根据本平台工单记录生成。</p><div class="summary-stats"><div class="mini-stat"><span>当前待处理</span><b>${open.length}</b><em>实时</em></div><div class="mini-stat"><span>待补充信息</span><b>${pending.length}</b><em>需跟进</em></div></div><div class="summary-action"><span class="tiny-muted">平台工单数据 · 刚刚更新</span><button class="text-button" data-action="assistant">查看分析 →</button></div></section>
      <section class="card distribution-card"><div class="card-head"><div><h2>工单状态分布</h2><span class="tiny-muted">当前周期 · ${orders.length} 笔</span></div><button class="icon-button tiny" data-route="orders">↗</button></div><div class="donut-wrap"><div class="donut"><div class="donut-center"><b>${orders.length}</b><small>总工单</small></div></div><div class="legend"><div class="legend-item"><i class="legend-dot" style="--dot:#5b91ff"></i>处理中　${orders.filter(x => x.status === '处理中').length}</div><div class="legend-item"><i class="legend-dot" style="--dot:#39c98a"></i>待交付　${orders.filter(x => x.status === '待交付').length}</div><div class="legend-item"><i class="legend-dot" style="--dot:#f6a442"></i>待补充　${pending.length}</div><div class="legend-item"><i class="legend-dot" style="--dot:#a88aff"></i>其他　${Math.max(0, orders.length - pending.length - 2)}</div></div></div><div class="distribution-note">待补充工单集中在进场条件与施工窗口确认。</div></section>
      <section class="card pending-card"><div class="card-head"><div><h2>需要关注</h2><span class="tiny-muted">优先处理的信息缺口与风险</span></div><button class="text-button" data-route="orders">全部工单 →</button></div><table class="pending-table"><thead><tr><th>工单</th><th>客户 / 问题</th><th>状态</th></tr></thead><tbody>${pending.slice(0, 3).map((item) => `<tr data-order="${item.id}"><td class="order-id">${item.id.slice(-4)}</td><td>${escapeHtml(item.customer)}<br><span class="tiny-muted">${item.property === '未确认' || item.property === '待确认' ? '物业审批待确认' : '等待信息确认'}</span></td><td>${tag(item.status, statusClass(item.status))}</td></tr>`).join('')}</tbody></table><div class="dashboard-foot"><span class="tiny-muted">数据更新于刚刚</span><button class="text-button" data-action="export">导出日报</button></div></section></div>
      <section class="dashboard-visuals"><div class="dashboard-visuals-heading"><div><h2>运营实时可视化</h2><small>图表根据当前工单与时限记录动态计算</small></div><button class="text-button" data-route="analytics">查看完整分析 →</button></div><div class="dashboard-visual-grid"><article class="card dashboard-visual-card"><div class="dashboard-visual-title"><div><b>服务类型构成</b><small>${orders.length} 张工单</small></div><span class="chart-live-dot">LIVE</span></div><div class="service-mix-list">${serviceMix.map((item,index)=>`<div class="service-mix-row"><span>${escapeHtml(item.type)}</span><div><i style="--mix-width:${Math.round(item.count/maxService*100)}%;--mix-delay:${index*80}ms"></i></div><b>${item.count}</b></div>`).join('')||'<span class="tiny-muted">录入工单后显示服务类型分布</span>'}</div></article><article class="card dashboard-visual-card"><div class="dashboard-visual-title"><div><b>时限运行状态</b><small>基于每张工单剩余时限</small></div><span class="chart-live-dot">LIVE</span></div><div class="sla-visual"><div class="sla-visual-ring" style="--ok:${orders.length?Math.round(slaCounts.正常/orders.length*100):0}%;--risk:${orders.length?Math.round(slaCounts.临近/orders.length*100):0}%;--late:${orders.length?Math.round(slaCounts.超时/orders.length*100):0}%"><b>${slaCounts.超时+slaCounts.临近}</b><small>需关注</small></div><div class="sla-visual-legend"><span><i class="sla-ok"></i>正常 <b>${slaCounts.正常}</b></span><span><i class="sla-risk"></i>临近 <b>${slaCounts.临近}</b></span><span><i class="sla-late"></i>超时 / 督办 <b>${slaCounts.超时}</b></span><span><i class="sla-closed"></i>已结束 <b>${slaCounts.已结束}</b></span></div></div></article><article class="card dashboard-visual-card"><div class="dashboard-visual-title"><div><b>工单流转漏斗</b><small>各处理阶段当前数量</small></div><span class="chart-live-dot">LIVE</span></div><div class="flow-stage-list">${flowStages.map(([label,count],index)=>`<div class="flow-stage-row"><span>${label}</span><div><i style="--flow-width:${Math.round(count/maxFlow*100)}%;--flow-delay:${index*100}ms"></i></div><b>${count}</b></div>`).join('')}</div></article><article class="card dashboard-visual-card"><div class="dashboard-visual-title"><div><b>负责人待处理量</b><small>按当前未闭环工单统计</small></div><span class="chart-live-dot">LIVE</span></div><div class="flow-stage-list owner-workload-list">${ownerWorkload.map((item,index)=>`<div class="flow-stage-row"><span title="${escapeHtml(item.owner)}">${escapeHtml(item.owner)}</span><div><i style="--flow-width:${Math.round(item.count/maxOwnerWorkload*100)}%;--flow-delay:${index*90}ms"></i></div><b>${item.count}</b></div>`).join('')||'<span class="tiny-muted">暂无未闭环工单</span>'}</div></article></div></section>`;
  }

  function renderDashboardWorkforceVisuals(){
    const total=workers.length,working=workers.filter((worker)=>['工作中','即将完成','排队中'].includes(worker.status)).length,waiting=workers.filter((worker)=>worker.status==='待确认').length,idle=Math.max(0,total-working-waiting);
    const workPct=total?Math.round(working/total*100):0,waitingPct=total?Math.round(waiting/total*100):0;
    const zones=[...new Set(workers.map((worker)=>worker.zone).filter(Boolean))].map((zone)=>{const people=workers.filter((worker)=>worker.zone===zone),progress=Math.round(people.reduce((sum,worker)=>sum+(Number(worker.progress)||0),0)/Math.max(people.length,1));return {zone,count:people.length,progress,active:people.filter((worker)=>['工作中','即将完成','排队中'].includes(worker.status)).length};}).sort((a,b)=>b.progress-a.progress).slice(0,6);
    const colors=['#5b91ff','#47c99a','#e8b65c','#a68af1','#55b8d5','#e180a2'];
    return `<article class="card dashboard-visual-card dashboard-workforce-card"><div class="dashboard-visual-title"><div><b>数字员工运行状态</b><small>来自当前工区员工任务</small></div><span class="chart-live-dot">当前</span></div><div class="dashboard-workforce-body"><div class="dashboard-workforce-ring" role="img" aria-label="${working} 位工作中，${waiting} 位待确认，${idle} 位空闲或离线" style="--work-pct:${workPct}%;--waiting-pct:${waitingPct}%"><span><b>${total}</b><small>位员工</small></span></div><div class="dashboard-workforce-legend"><span><i class="workforce-working"></i>工作中 <b>${working}</b></span><span><i class="workforce-waiting"></i>待确认 <b>${waiting}</b></span><span><i class="workforce-idle"></i>空闲 / 离线 <b>${idle}</b></span></div></div></article><article class="card dashboard-visual-card dashboard-workforce-card"><div class="dashboard-visual-title"><div><b>各工区任务进度</b><small>平均进度与在办人数</small></div><span class="chart-live-dot">当前</span></div><div class="dashboard-workforce-zones">${zones.map((item,index)=>`<div class="dashboard-workforce-zone"><span title="${escapeHtml(item.zone)}">${escapeHtml(item.zone)}</span><div><i style="--zone-progress:${Math.max(0,Math.min(100,item.progress))}%;--zone-delay:${index*75}ms;--zone-color:${colors[index%colors.length]}"></i></div><b>${item.progress}%</b><small>${item.active}/${item.count}</small></div>`).join('')||'<span class="tiny-muted">暂无员工工区数据</span>'}</div><div class="dashboard-workforce-foot">在办人数 / 员工总数</div></article>`;
  }
  function orderRow(item) {
    const sla=slaView(item);
    const option=(values,value)=>values.map((entry)=>`<option value="${escapeHtml(entry)}" ${entry===value?'selected':''}>${escapeHtml(entry)}</option>`).join('');
    const input=(field,value,label,type='text')=>`<input class="order-grid-text ${field}" type="${type}" data-order-grid-edit="${field}" data-order-id="${escapeHtml(item.id)}" value="${escapeHtml(value??'')}" aria-label="编辑${label}" />`;
    const select=(field,values,value,label,extra='')=>`<select class="order-grid-select ${extra}" data-order-grid-edit="${field}" data-order-id="${escapeHtml(item.id)}" aria-label="编辑${label}">${option(values,value)}</select>`;
    return `<tr data-order="${escapeHtml(item.id)}"><td><span class="ticket-id">${escapeHtml(item.id)}</span></td><td>${input('customer',item.customer,'客户名称')}</td><td>${input('address',item.address,'服务地址')}</td><td>${select('type',['政企开网','网络故障','专线变更','资源协调','客户服务'],item.type,'服务类型','type')}</td><td>${select('status',['待补充','待确认','待交付','处理中','待排期','已完成','已关闭'],item.status,'工单状态')}</td><td>${select('priority',['低','中','高','紧急'],item.priority,'优先级',`priority ${item.priority==='紧急'?'urgent':''}`)}</td><td>${input('owner',item.owner,'负责人')}</td><td>${input('deadline',item.deadline,'计划开通日期','date')}</td><td>${input('accessDate',item.accessDate,'允许进场日期','date')}</td><td>${select('property',['未确认','待确认','已批准','不需要'],item.property,'物业审批状态')}</td><td>${input('workWindow',item.workWindow,'施工时间段')}</td><td>${input('notes',item.notes,'需求说明')}</td><td><span class="sla-table-label ${sla.status}" data-sla-order-id="${escapeHtml(item.id)}" data-sla-due-at="${escapeHtml(sla.dueAt)}" data-sla-escalated-at="${escapeHtml(item.slaEscalatedAt||'')}">${formatSlaRemaining(sla)}</span></td><td>${escapeHtml(item.updated)}</td></tr>`;
  }
  async function saveOrderGridField(orderId,field,value){
    const item=orders.find((order)=>order.id===orderId),editable=['customer','address','type','status','priority','owner','deadline','accessDate','property','workWindow','notes'];if(!item||!editable.includes(field))return;
    const next=String(value??'').trim(),required=['customer','owner'];
    if(required.includes(field)&&!next){toast(`${field==='customer'?'客户名称':'负责人'}不能为空。`);render();return;}
    const allowed={type:['政企开网','网络故障','专线变更','资源协调','客户服务'],status:['待补充','待确认','待交付','处理中','待排期','已完成','已关闭'],priority:['低','中','高','紧急'],property:['未确认','待确认','已批准','不需要']};
    if(allowed[field]&&!allowed[field].includes(next)){toast('所选字段值不在支持范围内。');render();return;}
    if(['deadline','accessDate'].includes(field)&&next&&!/^\d{4}-\d{2}-\d{2}$/u.test(next)){toast('日期请使用有效日期格式。');render();return;}
    const labels={customer:'客户名称',address:'服务地址',type:'服务类型',status:'工单状态',priority:'优先级',owner:'负责人',deadline:'计划开通日期',accessDate:'允许进场日期',property:'物业审批状态',workWindow:'施工时间段',notes:'需求说明'};
    try{
      const saved=location.protocol==='file:'?{...item,[field]:next,updated:'刚刚'}:await apiRequest(`/api/orders/${encodeURIComponent(orderId)}`,{method:'PUT',body:{[field]:next,version:item.version||1}});
      Object.assign(item,saved);persist();render();toast(`${labels[field]}已更新。`);
    }catch(error){toast(`表格修改未保存：${error.message}`);render();}
  }  function renderOrders() {
    const list = orders.filter((item) => (orderFilter === '全部' || item.status === orderFilter) && matchesAnalyticsDrill(item));
    const drillLabel=analyticsDrillFilter?`<span class="analytics-filter-tags">分析下钻：${escapeHtml(analyticsDrillFilter.label)} <button class="text-button" data-action="analytics-filter-clear">清除</button></span>`:'';
    return `<div class="orders-page">${pageHeading('工单中心', '集中查看、补全和跟进政企服务工单。', `${actionButton('导入 Excel', 'order-import')}<input id="order-file-picker" type="file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden />${actionButton('导出列表', 'export-orders')}<button class="primary-button" data-action="new-order"><span>＋</span>新建工单</button>`)}${drillLabel}<div class="sla-policy-note"><span>◷</span><b>工单时限督办</b><span>临近截止提醒负责人；超时自动升级主管。</span><small>按优先级设置默认时限</small></div><div class="card data-card"><div class="table-toolbar"><input id="order-search" placeholder="搜索编号、客户或地址" /><select class="form-select" id="order-filter"><option>全部</option>${['待补充','待确认','待交付','处理中','待排期','已完成'].map((s) => `<option ${orderFilter === s ? 'selected' : ''}>${s}</option>`).join('')}</select><span class="tiny-muted">显示 ${list.length} 条</span><span style="flex:1"></span><button class="secondary-button" data-action="reset-filter">重置筛选</button></div><div class="order-grid-hint">支持类似多维表格的横向字段编辑；客户、日期、物业审批、施工窗口和需求说明均可直接修改，单击输入框以外的行可查看详情。</div><div class="orders-table-scroll"><table class="data-table order-editable-grid"><thead><tr><th>工单编号</th><th>客户名称</th><th>服务地址</th><th>服务类型</th><th>状态</th><th>优先级</th><th>负责人</th><th>计划开通日期</th><th>允许进场日期</th><th>物业审批</th><th>施工时间段</th><th>需求说明</th><th>剩余时限</th><th>更新时间</th></tr></thead><tbody id="orders-body">${list.map(orderRow).join('') || '<tr><td colspan="14"><div class="empty-state">没有符合条件的工单</div></td></tr>'}</tbody></table></div></div></div>`;
  }
  function matchesAnalyticsDrill(item) {
    const filter=analyticsDrillFilter;
    if(!filter)return true;
    const region=item.address?.match(/^([^省]+?[市州])/u)?.[1]||'未标注区域';
    if((analyticsFilters.type!=='全部服务类型'&&item.type!==analyticsFilters.type)||(analyticsFilters.region!=='全部区域'&&region!==analyticsFilters.region)||(analyticsFilters.status!=='全部状态'&&item.status!==analyticsFilters.status)||(analyticsFilters.owner!=='全部负责人'&&item.owner!==analyticsFilters.owner))return false;
    const days=analyticsRange==='全部时间'?null:Number(analyticsRange.match(/\d+/)?.[0]||30),at=Date.parse(item.createdAt||item.slaStartedAt||'');
    if(!Number.isFinite(at)||(days&&at<Date.now()-days*86400000)||at>Date.now())return false;
    const terminal=['已完成','已关闭','已取消'].includes(item.status);
    if(filter.field)return String(item[filter.field]||'')===filter.value;
    if(filter.kind==='active')return !terminal;
    if(filter.kind==='complete')return ['政企开网','专线变更'].includes(item.type)&&Boolean(item.deadline&&item.accessDate&&(item.property==='已批准'||item.property==='不需要')&&item.workWindow);
    if(filter.kind==='risk')return !terminal&&['at_risk','overdue','escalated'].includes(slaView(item).status);
    if(filter.kind==='closed')return ['已完成','已关闭'].includes(item.status);
    if(filter.kind==='closedInfo')return ['政企开网','专线变更'].includes(item.type)&&['已完成','已关闭'].includes(item.status)&&Boolean(item.deadline&&item.accessDate&&(item.property==='已批准'||item.property==='不需要')&&item.workWindow);
    if(filter.kind==='handoff')return ['政企开网','专线变更'].includes(item.type)&&['待交付','待排期','处理中','已完成','已关闭'].includes(item.status)&&Boolean(item.deadline&&item.accessDate&&(item.property==='已批准'||item.property==='不需要')&&item.workWindow);
    if(filter.kind?.startsWith('missing-')){if(!['政企开网','专线变更'].includes(item.type))return false;const field=filter.kind.slice(8);return field==='property'?!(item.property==='已批准'||item.property==='不需要'):!item[field];}
    return true;
  }
  function exportAnalyticsCsv() {
    const regionOf=(item)=>item.address?.match(/^([^省]+?[市州])/u)?.[1]||'未标注区域';
    const dimensions=orders.filter((item)=>(analyticsFilters.type==='全部服务类型'||item.type===analyticsFilters.type)&&(analyticsFilters.region==='全部区域'||regionOf(item)===analyticsFilters.region)&&(analyticsFilters.status==='全部状态'||item.status===analyticsFilters.status)&&(analyticsFilters.owner==='全部负责人'||item.owner===analyticsFilters.owner));
    const days=analyticsRange==='全部时间'?null:Number(analyticsRange.match(/\d+/)?.[0]||30),start=days?Date.now()-days*86400000:-Infinity;
    const missing=dimensions.filter((item)=>!Date.parse(item.createdAt||item.slaStartedAt||'')).length;
    const records=dimensions.filter((item)=>{const at=Date.parse(item.createdAt||item.slaStartedAt||'');return Number.isFinite(at)&&at>=start&&at<=Date.now();});
    const columns=['工单编号','客户','地址','服务类型','状态','优先级','负责人','区域','创建时间','计划开通日期','进场日期','物业审批','施工时间窗','SLA截止','SLA关闭时间'];
    const values=records.map((item)=>[item.id,item.customer,item.address,item.type,item.status,item.priority,item.owner,regionOf(item),item.createdAt||item.slaStartedAt,item.deadline,item.accessDate,item.property,item.workWindow,item.slaDueAt,item.slaClosedAt]);
    const quote=(value)=>`"${String(value??'').replace(/"/g,'""')}"`;
    const csv=`筛选周期,${quote(analyticsRange)}\r\n缺少创建时间且未纳入周期,${missing}\r\n\r\n${columns.map(quote).join(',')}\r\n${values.map((row)=>row.map(quote).join(',')).join('\r\n')}`;
    const blob=new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),link=document.createElement('a');
    link.href=url;link.download=`Unicom天枢_运营分析_${new Date().toISOString().slice(0,10)}.csv`;link.click();URL.revokeObjectURL(url);toast(`已导出 ${records.length} 条筛选工单。`);
  }
  function renderOrderDetail() {
    const item = orders.find((o) => o.id === selectedOrderId) || orders[0];
    if (!item) return renderOrders();
    const complete = item.accessDate && item.property === '已批准' && item.workWindow;
    return `<div class="order-detail-page">${pageHeading('工单详情', `${item.id} · ${escapeHtml(item.customer)}`, `${actionButton('← 返回工单', 'back-orders')}<button class="secondary-button" data-action="assistant-order">✦ AI 助手</button><button class="primary-button" data-action="save-order">保存修改</button>`)}<div class="detail-grid"><section class="card detail-panel"><div class="card-head"><div><h2>服务申请信息</h2><span class="tiny-muted">修改字段后保存，变更记录自动更新</span></div>${tag(item.status, statusClass(item.status))}</div><div class="field-grid"><div class="field"><label>客户名称</label><div class="field-value">${escapeHtml(item.customer)}</div></div><div class="field"><label>服务类型</label><div class="field-value">${escapeHtml(item.type)}</div></div><div class="field"><label>计划开通日期</label><input class="form-input editable-order" name="deadline" type="date" value="${escapeHtml(item.deadline)}" /></div><div class="field"><label>允许进场施工日期</label><input class="form-input editable-order" name="accessDate" type="date" value="${escapeHtml(item.accessDate)}" /></div><div class="field"><label>物业审批状态</label><select class="form-select editable-order" name="property"><option ${item.property === '未确认' ? 'selected' : ''}>未确认</option><option ${item.property === '待确认' ? 'selected' : ''}>待确认</option><option ${item.property === '已批准' ? 'selected' : ''}>已批准</option><option ${item.property === '不需要' ? 'selected' : ''}>不需要</option></select></div><div class="field"><label>可施工时间段</label><input class="form-input editable-order" name="workWindow" value="${escapeHtml(item.workWindow)}" placeholder="例如：周六 09:00-17:00" /></div><div class="field" style="grid-column:1/-1"><label>申请说明</label><textarea class="form-textarea editable-order" name="notes">${escapeHtml(item.notes)}</textarea></div></div><div class="finding-item" id="order-completeness"><h4>${complete ? '✓ 关键信息已齐全' : '⚠ 提交前仍需确认'}</h4><p>${complete ? '进场日期、物业审批和施工窗口均已填写。交付同事仍需核对对应时段的班组排期。' : '当前缺少允许进场施工日期，物业审批状态尚未确认。建议先向客户发送确认清单，再转交交付团队。'}</p></div><div class="card-head" style="margin-top:22px"><h2>处理记录</h2><button class="text-button" data-action="add-note">＋ 添加记录</button></div><div class="timeline"><div class="timeline-item">客户经理创建工单<small>今天 09:14 · 林知夏</small></div><div class="timeline-item">交付校验发现信息缺口并退回<small>今天 09:38 · 小通 · 物业审批、进场时间待确认</small></div><div class="timeline-item">AI 助手已生成客户确认清单<small>今天 09:42 · 等待发送确认</small></div></div></section><aside class="card detail-panel"><div class="ai-title"><span class="ai-spark">✦</span><h2>AI 信息校验</h2></div><p class="tiny-muted" style="margin-top:7px">基于表单字段实时检查，不会自动发送消息。</p><div id="findings">${complete ? `<div class="finding-item"><h4>仍需核对：交付排期</h4><p>物业已批准，施工时间为「${escapeHtml(item.workWindow)}」。请交付人员确认该时段是否有可用班组。</p></div>` : `<div class="finding-item"><h4>缺少：允许进场施工日期</h4><p>“月底前开通”是期望开通时间，不代表物业允许的实际进场日期。</p></div><div class="finding-item"><h4>缺少：物业审批结果</h4><p>请确认物业是否批准施工，并记录所需审批材料或联系人。</p></div>`}<div class="finding-item"><h4>建议客户确认清单</h4><p id="checklist-copy">请确认：①物业是否已批准施工；②可进场的具体日期；③允许施工的时间段；④现场联系人及联系方式。</p><div style="display:flex;gap:7px;margin-top:9px"><button class="secondary-button" data-action="copy-checklist">复制清单</button><button class="primary-button" data-action="draft-message">生成沟通草稿</button></div></div><div class="finding-item"><h4>推荐下一步</h4><p>确认信息后，重新运行校验并转交交付团队核对班组与网络资源。</p><button class="text-button" data-action="handoff" style="margin-top:8px">模拟转交交付 →</button></div></div></aside></div></div>`;
  }

  function renderChat() {
    const chat = chats.find((item) => item.id === activeChat);
    const messages = chat?.messages || [];
    const starter = !messages.length;
    const modes = Array.isArray(chat?.tools) ? chat.tools : [];
    const selectedSkills = Array.isArray(chat?.skills) ? chat.skills : [];
    const skillChipMarkup = selectedSkills.map((id) => { const skill=skillCatalog.find((item)=>item.id===id); return skill?`<span class="tag purple">${escapeHtml(skill.name)} <button data-remove-skill="${escapeHtml(id)}">×</button></span>`:''; }).join('');
    const sourceMarkup = (sources = []) => sources.length ? `<div class="message-sources"><b>网页来源</b>${sources.map((source) => `<a href="${escapeHtml(source.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(source.title || source.url)}</a>`).join('')}</div>` : '';
    const messageMarkup = (message) => `<div class="message ${message.role} ${message.pending ? 'pending' : ''}">${message.role === 'assistant' ? '<span class="message-avatar">✦</span>' : ''}<div class="message-bubble"><div class="message-content">${message.role === 'assistant' ? renderMarkdown(message.content) : escapeHtml(message.content)}</div>${sourceMarkup(message.sources || [])}${message.role === 'assistant' && !message.pending ? `<div class="message-actions"><button class="text-button" data-action="compliance-review-message">外发审核</button><button class="text-button" data-action="message-feedback">有帮助</button></div>` : ''}</div>${message.role === 'user' ? '<span class="message-avatar">林</span>' : ''}</div>`;
    return `<div class="chat-layout"><div class="chat-context">${selectedOrderId && route === 'chat' && chat?.contextOrder ? tag(`工单 ${chat.contextOrder}`, 'blue') : ''}</div>${starter ? `<div class="chat-welcome"><div class="welcome-mark">✦</div><h1>你好，林知夏</h1><p>我是天枢 AI 助手，可结合当前对话自主拆解问题、调用联网搜索，并在回答中附上网页来源。涉及内部制度或业务数据时，会优先要求核对企业内的权威资料。</p><div class="prompt-chips"><button class="prompt-chip" data-prompt="帮我检查待补充工单的关键信息">检查待补充工单</button><button class="prompt-chip" data-prompt="总结今天需要关注的客户与交付风险">总结今日服务风险</button><button class="prompt-chip" data-prompt="帮我起草一份政企开网客户确认清单">起草客户确认清单</button><button class="prompt-chip" data-prompt="联网搜索中国联通现行的人力资源制度，并给出官方来源">联网搜索官方资料</button></div></div>` : `<div class="message-list">${messages.map(messageMarkup).join('')}</div>`}<div class="composer-wrap"><div id="tool-menu" class="tool-menu hidden"><div class="tool-group">工作方式</div><button data-tool="计划">▤　计划 <span class="tiny-muted">拆解复杂任务步骤</span></button><button data-tool="目标">◎　目标 <span class="tiny-muted">围绕结果持续推进</span></button><button data-tool="审核">✓　审核 <span class="tiny-muted">检查内容与风险</span></button><div class="tool-group">扩展能力</div><button data-tool="联网搜索">⌕　联网搜索 <span class="tiny-muted">无需配置，搜索公开网页</span></button><button data-action="web-search-settings">⚙　可选搜索服务设置</button><button data-action="searxng-settings">⌕　配置自托管搜索（可选）</button><button data-action="skill-picker">✧　选择技能 <span class="tiny-muted">为本段对话添加能力</span></button><button data-action="plugin-settings">▦　插件与连接器 <span class="tiny-muted">查看服务状态与配置</span></button><div class="tool-group">上下文与模型</div><button data-action="choose-directory">▣　本地工作目录</button><button data-action="model-settings">⚙　模型配置</button></div><div class="composer"><div id="tool-chips" class="tool-chips">${modes.map((value) => `<span class="tag blue">${escapeHtml(value)} <button data-remove-chip="${escapeHtml(value)}">×</button></span>`).join('')}${skillChipMarkup}</div><textarea id="chat-input" placeholder="向天枢提问，或描述你要处理的业务…" rows="2"></textarea><div class="composer-bottom"><button class="composer-icon" data-action="toggle-tools" title="添加上下文和能力">＋</button><button class="composer-icon" data-action="attach-file" title="添加文件">⌁</button><span class="tiny-muted" id="directory-label"></span><span class="composer-spacer"></span><button class="composer-model" data-action="model-settings">${escapeHtml(modelConfig.model)}　⌄</button><button class="send-button" data-action="send-message" aria-label="发送">↑</button></div></div><div class="tiny-muted" style="text-align:center;margin-top:8px">联网搜索无需单独配置，搜索结果会附在回答中；内部制度以企业知识库原文为准。</div></div></div>`;
  }  function renderResources() {
    const allSlots = [...accessWindows].sort((a,b)=>`${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`));
    const today = localDateKey(new Date()), weekEnd = localDateKey(new Date(Date.now()+7*86400000));
    const upcoming = allSlots.filter((slot)=>slot.date>=today&&slot.date<weekEnd&&slot.status!=='已取消');
    const pending = allSlots.filter((slot)=>!['已确认','已取消'].includes(slot.status));
    const conflicted = new Set();
    for (const slot of upcoming) if (findSlotConflicts(slot,allSlots,slot.id).length) conflicted.add(slot.id);
    const filtered = allSlots.filter((slot)=>{
      const query=resourceQuery.trim().toLocaleLowerCase();
      const matchesQuery=!query||[slot.customer,slot.work,slot.team,slot.date].some((value)=>String(value||'').toLocaleLowerCase().includes(query));
      const matchesStatus=resourceStatusFilter==='全部'||slot.status===resourceStatusFilter;
      const matchesDate=resourceDateFilter==='全部日期'||(resourceDateFilter==='未来7天'?slot.date>=today&&slot.date<weekEnd:slot.date<today);
      return matchesQuery&&matchesStatus&&matchesDate;
    });
    const row=(slot)=>{
      const hasConflict=slot.date>=today&&findSlotConflicts(slot,allSlots,slot.id).length>0;
      const tone=slot.status==='已确认'?'green':slot.status==='已取消'?'red':'amber';
      const canConfirm=slot.team&&slot.team!=='待分配'&&!hasConflict&&slot.status!=='已确认'&&slot.status!=='已取消';
      return `<tr><td><b>${escapeHtml(slot.date)}</b><small class="resource-cell-sub">${escapeHtml(slot.start)}–${escapeHtml(slot.end)}</small></td><td>${escapeHtml(slot.customer)}</td><td>${escapeHtml(slot.work||'政企施工')}</td><td>${escapeHtml(slot.team||'待分配')}</td><td>${tag(slot.status,tone)} ${hasConflict?tag('班组冲突','red'):''}</td><td class="resource-row-actions">${slot.status==='已取消'?'<span class="tiny-muted">—</span>':`<button class="text-button" data-action="slot-edit" data-slot-id="${escapeHtml(slot.id)}">调整</button>${slot.status==='已确认'?'<span class="tiny-muted">已确认</span>':`<button class="text-button" data-action="slot-confirm" data-slot-id="${escapeHtml(slot.id)}" ${canConfirm?'':'disabled title="先分配班组并处理时间冲突"'}>确认</button>`}<button class="text-button resource-cancel" data-action="slot-cancel" data-slot-id="${escapeHtml(slot.id)}">取消</button>`}</td></tr>`;
    };
    const resources=networkResources.length?networkResources:[{region:'苏州园区',availablePorts:28,totalPorts:36,status:'可用'},{region:'杭州滨江',availablePorts:19,totalPorts:24,status:'可用'}];
    const resourceCards=resources.map((item)=>{
      const used=Math.max(0,Number(item.totalPorts)-Number(item.availablePorts));
      const occupancy=Number(item.totalPorts)?Math.round(used/Number(item.totalPorts)*100):0;
      return `<article class="resource-capacity-card"><div class="resource-capacity-head"><div><span class="resource-capacity-icon">⌁</span><div><b>${escapeHtml(item.region)}接入端口</b><small>${escapeHtml(item.status||'资源状态未知')}</small></div></div><strong>${Number(item.availablePorts)}<small> / ${Number(item.totalPorts)} 可用</small></strong></div><div class="resource-capacity-track"><span style="width:${occupancy}%"></span></div><div class="resource-capacity-foot"><span>已占用 ${used} 个</span><span>占用率 ${occupancy}%</span></div></article>`;
    }).join('');
    const teamLoads=[...new Set(upcoming.map((slot)=>slot.team).filter((team)=>team&&team!=='待分配'))].map((team)=>({team,count:upcoming.filter((slot)=>slot.team===team).length,hours:upcoming.filter((slot)=>slot.team===team).reduce((sum,slot)=>sum+Math.max(0,(Number(slot.end?.slice(0,2)||0)*60+Number(slot.end?.slice(3,5)||0))-(Number(slot.start?.slice(0,2)||0)*60+Number(slot.start?.slice(3,5)||0)))/60,0)})).sort((a,b)=>b.hours-a.hours);
    const activePeople=personnelResources.filter((person)=>person.employmentStatus==='在岗');
    const demoPeople=personnelResources.filter((person)=>person.isDemo).length;
    const expiryLimit=localDateKey(new Date(Date.now()+90*86400000));
    const expiringContracts=activePeople.filter((person)=>person.contractEndDate&&person.contractEndDate>=today&&person.contractEndDate<=expiryLimit);
    const keyPeople=activePeople.filter((person)=>person.keyPosition).length;
    const filteredPeople=personnelResources.filter((person)=>!personnelSearch||[person.employeeNo,person.name,person.department,person.team,person.position,person.sequence,...(person.talentTags||[])].some((value)=>String(value||'').toLocaleLowerCase().includes(personnelSearch.trim().toLocaleLowerCase())));
    const personRows=filteredPeople.slice(0,500).map((person)=>`<tr><td><b>${escapeHtml(person.employeeNo)}</b></td><td>${escapeHtml(person.name)} ${person.isDemo?tag('虚拟','blue'):''}</td><td>${escapeHtml(person.department)}</td><td>${escapeHtml(person.team||'—')}</td><td>${escapeHtml(person.position)}</td><td>${escapeHtml(person.sequence||'—')}</td><td>${tag(person.employmentStatus,person.employmentStatus==='在岗'?'green':person.employmentStatus==='待入职'?'amber':'')}</td><td>${escapeHtml(person.contractEndDate||'—')}</td><td>${person.keyPosition?tag('关键岗位','purple'):'—'} ${escapeHtml((person.talentTags||[]).slice(0,3).join('、'))}</td><td><button class="text-button" data-action="personnel-edit" data-person-id="${escapeHtml(person.id)}">编辑</button></td></tr>`).join('');
    const personnelSection=`<section class="card personnel-section"><div class="personnel-heading"><div><h2>人员与岗位资源</h2><p>${demoPeople?`当前含 ${demoPeople} 条虚拟样例（DEMO 编号），`:'暂未录入人员档案；'}可手动新增或导入表格，用于岗位结构和人才标签分析。</p></div><div class="personnel-actions"><button class="secondary-button" data-action="personnel-template">下载导入模板</button><button class="secondary-button" data-action="personnel-import">导入 Excel</button><button class="primary-button" data-action="personnel-add">＋ 添加人员</button><input id="personnel-file-picker" type="file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden /></div></div><div class="personnel-metrics"><div><small>已录入档案</small><b>${personnelResources.length}</b></div><div><small>在岗人员</small><b>${activePeople.length}</b></div><div><small>关键岗位</small><b>${keyPeople}</b></div><div><small>90 天内合同到期</small><b>${expiringContracts.length}</b></div></div><div class="personnel-toolbar"><input id="personnel-search" class="form-input" value="${escapeHtml(personnelSearch)}" placeholder="搜索工号、姓名、部门、岗位或人才标签"/><span>支持 Excel .xlsx 和 CSV；员工编号用于识别重复档案。</span></div><div class="resource-table-scroll"><table class="data-table personnel-table"><thead><tr><th>员工编号</th><th>姓名</th><th>部门</th><th>班组</th><th>岗位</th><th>专业序列</th><th>状态</th><th>合同到期</th><th>关键岗位 / 标签</th><th>操作</th></tr></thead><tbody>${personRows||`<tr><td colspan="10"><div class="empty-state">还没有人员档案。可手动添加，或导入 Excel 表格；导入字段说明可从“下载导入模板”查看。</div></td></tr>`}</tbody></table></div>${filteredPeople.length>500?`<small class="personnel-footnote">当前显示前 500 条，共 ${filteredPeople.length} 条；可通过搜索缩小结果。</small>`:''}<small class="personnel-footnote">虚拟档案仅用于演示和界面验证。请勿导入薪酬、证件号码等敏感字段；本地演示数据保存在当前天枢服务中。</small></section>`;
    const page=`<div class="resources-page">${pageHeading('资源与排期','统一查看网络资源余量、施工安排和班组负载。',`${tag('本地数据 · 非实时','amber')}${actionButton('＋ 新增排期','new-slot','primary-button')}`)}<div class="metric-grid">${metricCard('未来 7 天施工',upcoming.length,'已安排且未取消','▦','blue')}${metricCard('待确认排期',pending.length,'需交付人员确认','◷','amber')}${metricCard('参与班组',new Set(upcoming.map((slot)=>slot.team).filter((team)=>team&&team!=='待分配')).size,'按未来 7 天统计','⌁','green')}${metricCard('排期冲突',conflicted.size,conflicted.size?'需调整班组或时间':'当前无重叠安排','⚠',conflicted.size?'purple':'green')}</div><section class="card resource-capacity-section"><div class="card-head"><div><h2>区域网络资源</h2><span class="tiny-muted">接入端口余量与占用率</span></div><span class="tiny-muted">静态演示快照 · 未接入实时资源系统</span></div><div class="resource-capacity-grid">${resourceCards||'<div class="empty-state">暂无可展示的网络资源数据</div>'}</div></section><section class="card resource-schedule-section"><div class="card-head"><div><h2>施工排期</h2><span class="tiny-muted">确认排期前自动检查同一班组的时间冲突</span></div><span id="resource-visible-count" class="tiny-muted">显示 ${filtered.length} / ${allSlots.length} 项</span></div><div class="resource-toolbar"><input id="resource-search" value="${escapeHtml(resourceQuery)}" placeholder="搜索客户、施工内容或班组" /><select class="form-select" id="resource-status-filter">${['全部','待确认','待核对','已确认','已取消'].map((status)=>`<option ${resourceStatusFilter===status?'selected':''}>${status}</option>`).join('')}</select><select class="form-select" id="resource-date-filter"><option ${resourceDateFilter==='未来7天'?'selected':''}>未来7天</option><option ${resourceDateFilter==='全部日期'?'selected':''}>全部日期</option><option ${resourceDateFilter==='已过期'?'selected':''}>已过期</option></select></div><div class="resource-table-scroll"><table class="data-table resource-table"><thead><tr><th>施工日期 / 时段</th><th>客户</th><th>施工内容</th><th>交付班组</th><th>状态 / 风险</th><th>操作</th></tr></thead><tbody id="resource-slots-body">${filtered.map(row).join('')||'<tr><td colspan="6"><div class="empty-state">当前条件下没有施工排期</div></td></tr>'}</tbody></table></div></section><section class="card resource-load-section"><div class="card-head"><div><h2>班组负载 · 未来 7 天</h2><span class="tiny-muted">根据已登记排期时长统计，不代表实时人员在岗状态</span></div></div>${teamLoads.length?`<div class="resource-team-list">${teamLoads.map((item)=>`<div class="resource-team-row"><span class="resource-team-mark">▦</span><div><b>${escapeHtml(item.team)}</b><small>${item.count} 项施工安排</small></div><strong>${item.hours.toFixed(1)} <small>小时</small></strong></div>`).join('')}</div>`:'<div class="empty-state">未来 7 天还没有已分配班组的施工安排。</div>'}</section></div>`;
    return page.replace('</section><section class="card resource-schedule-section">',`</section>${personnelSection}<section class="card resource-schedule-section">`);
  }
  function openPersonnelForm(personId='') {
    const person=personnelResources.find((item)=>item.id===personId)||{};
    openModal(personId?'编辑人员档案':'添加人员档案',`<div class="personnel-form"><p class="tiny-muted">员工编号、姓名、部门和岗位为必填项。只录入岗位分析需要的信息。</p><div class="form-grid"><div class="form-field"><label>员工编号 *</label><input class="form-input" id="personnel-employee-no" value="${escapeHtml(person.employeeNo||'')}" /></div><div class="form-field"><label>姓名 *</label><input class="form-input" id="personnel-name" value="${escapeHtml(person.name||'')}" /></div><div class="form-field"><label>部门 *</label><input class="form-input" id="personnel-department" value="${escapeHtml(person.department||'')}" /></div><div class="form-field"><label>班组 / 团队</label><input class="form-input" id="personnel-team" value="${escapeHtml(person.team||'')}" /></div><div class="form-field"><label>岗位 *</label><input class="form-input" id="personnel-position" value="${escapeHtml(person.position||'')}" /></div><div class="form-field"><label>专业序列</label><input class="form-input" id="personnel-sequence" value="${escapeHtml(person.sequence||'')}" placeholder="例如：网络技术、市场经营" /></div><div class="form-field"><label>在岗状态</label><select class="form-select" id="personnel-status">${['在岗','待入职','借调','停薪留职','离职'].map((status)=>`<option ${person.employmentStatus===status?'selected':''}>${status}</option>`).join('')}</select></div><div class="form-field"><label>入职日期</label><input class="form-input" id="personnel-hire-date" type="date" value="${escapeHtml(person.hireDate||'')}" /></div><div class="form-field"><label>合同到期日</label><input class="form-input" id="personnel-contract-date" type="date" value="${escapeHtml(person.contractEndDate||'')}" /></div><div class="form-field"><label>当前岗位任职起始日</label><input class="form-input" id="personnel-position-date" type="date" value="${escapeHtml(person.positionStartDate||'')}" /></div><label class="personnel-key-check"><input type="checkbox" id="personnel-key-position" ${person.keyPosition?'checked':''}/><span><b>关键岗位</b><small>用于岗位结构和轮岗提醒的基础统计</small></span></label><div class="form-field personnel-wide"><label>人才 / 能力标签</label><input class="form-input" id="personnel-tags" value="${escapeHtml((person.talentTags||[]).join('、'))}" placeholder="用逗号分隔，例如：项目管理、云网融合" /></div><div class="form-field personnel-wide"><label>重点项目经历（可选）</label><textarea class="form-textarea" id="personnel-experience" placeholder="仅填写经授权用于岗位能力分析的项目摘要">${escapeHtml(person.keyExperience||'')}</textarea></div></div><small class="personnel-footnote">请勿录入身份证号、个人薪酬、账号密码等敏感信息。</small></div>`,{footer:`<button class="secondary-button" data-action="close-modal">取消</button><button class="primary-button" data-action="personnel-save" data-person-id="${escapeHtml(personId)}">保存档案</button>`});
  }
  async function savePersonnel(personId='') {
    const draft={employeeNo:$('#personnel-employee-no')?.value?.trim()||'',name:$('#personnel-name')?.value?.trim()||'',department:$('#personnel-department')?.value?.trim()||'',team:$('#personnel-team')?.value?.trim()||'',position:$('#personnel-position')?.value?.trim()||'',sequence:$('#personnel-sequence')?.value?.trim()||'',employmentStatus:$('#personnel-status')?.value||'在岗',hireDate:$('#personnel-hire-date')?.value||'',contractEndDate:$('#personnel-contract-date')?.value||'',positionStartDate:$('#personnel-position-date')?.value||'',keyPosition:Boolean($('#personnel-key-position')?.checked),talentTags:($('#personnel-tags')?.value||'').split(/[，,;；、]/u).map((tag)=>tag.trim()).filter(Boolean),keyExperience:$('#personnel-experience')?.value?.trim()||''};
    if(!draft.employeeNo||!draft.name||!draft.department||!draft.position){toast('请填写员工编号、姓名、部门和岗位。');return;}
    try{
      let saved;
      if(location.protocol==='file:'){
        const duplicate=personnelResources.find((item)=>item.employeeNo.toLocaleLowerCase()===draft.employeeNo.toLocaleLowerCase()&&item.id!==personId);if(duplicate){toast('该员工编号已存在。');return;}
        saved={...personnelResources.find((item)=>item.id===personId),...draft,id:personId||`person-${Date.now()}`,createdAt:personnelResources.find((item)=>item.id===personId)?.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString(),source:'manual'};
      }else saved=personId?await apiRequest(`/api/resources/personnel/${encodeURIComponent(personId)}`,{method:'PATCH',body:draft}):await apiRequest('/api/resources/personnel',{method:'POST',body:draft});
      const index=personnelResources.findIndex((item)=>item.id===saved.id);if(index>=0)personnelResources[index]=saved;else personnelResources.unshift(saved);
      persist();closeModal();render();toast(personId?'人员档案已更新。':'人员档案已添加。');
    }catch(error){toast(`保存人员档案失败：${error.message}`);}
  }
  function downloadPersonnelTemplate() {
    const headers=['员工编号','姓名','部门','班组','岗位','专业序列','在岗状态','入职日期','合同到期日','当前岗位任职起始日','关键岗位','人才/能力标签','重点项目经历'];
    const csv=`\ufeff${headers.map((value)=>`"${value}"`).join(',')}\r\n`;
    const blob=new Blob([csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='Unicom天枢_人员档案导入模板.csv';link.click();URL.revokeObjectURL(url);toast('人员档案导入模板已下载，可用 Excel 打开填写。');
  }
  function parseCsvGrid(text) {
    const rows=[];let row=[],cell='',quoted=false;
    for(let i=0;i<text.length;i++){
      const char=text[i];
      if(quoted){if(char==='"'&&text[i+1]==='"'){cell+='"';i++;}else if(char==='"')quoted=false;else cell+=char;}
      else if(char==='"')quoted=true;
      else if(char===','){row.push(cell);cell='';}
      else if(char==='\n'){row.push(cell.replace(/\r$/,''));if(row.some((value)=>value.trim()))rows.push(row);row=[];cell='';}
      else cell+=char;
    }
    row.push(cell.replace(/\r$/,''));if(row.some((value)=>value.trim()))rows.push(row);
    return rows;
  }
  async function parseXlsxGrid(file) {
    const buffer=await file.arrayBuffer(),view=new DataView(buffer),bytes=new Uint8Array(buffer),decoder=new TextDecoder();
    let eocd=-1;for(let offset=Math.max(0,bytes.length-65557);offset<=bytes.length-22;offset++)if(view.getUint32(offset,true)===0x06054b50)eocd=offset;
    if(eocd<0)throw new Error('不是有效的 .xlsx 文件。');
    const entryCount=view.getUint16(eocd+10,true);let centralOffset=view.getUint32(eocd+16,true);const files=new Map();
    async function inflate(data,method){if(method===0)return new TextDecoder().decode(data);if(method!==8)throw new Error('表格使用了暂不支持的压缩方式。');if(typeof DecompressionStream==='undefined')throw new Error('当前浏览器无法读取 .xlsx，请另存为 CSV 后导入。');const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));return await new Response(stream).text();}
    for(let entry=0;entry<entryCount;entry++){
      if(view.getUint32(centralOffset,true)!==0x02014b50)throw new Error('Excel 文件目录结构异常。');
      const method=view.getUint16(centralOffset+10,true),compressedSize=view.getUint32(centralOffset+20,true),uncompressedSize=view.getUint32(centralOffset+24,true),nameLength=view.getUint16(centralOffset+28,true),extraLength=view.getUint16(centralOffset+30,true),commentLength=view.getUint16(centralOffset+32,true),localOffset=view.getUint32(centralOffset+42,true);
      const name=decoder.decode(bytes.slice(centralOffset+46,centralOffset+46+nameLength));
      if(!name.endsWith('/')){if(uncompressedSize>50*1024*1024)throw new Error('工作表内容过大，无法安全预览。');const localNameLength=view.getUint16(localOffset+26,true),localExtraLength=view.getUint16(localOffset+28,true),dataStart=localOffset+30+localNameLength+localExtraLength;files.set(name,{method,data:bytes.slice(dataStart,dataStart+compressedSize)});}
      centralOffset+=46+nameLength+extraLength+commentLength;
    }
    const xml=async(name)=>{const entry=files.get(name);if(!entry)return null;const source=await inflate(entry.data,entry.method);return new DOMParser().parseFromString(source,'application/xml');};
    const workbook=await xml('xl/workbook.xml'),relationships=await xml('xl/_rels/workbook.xml.rels');
    const sheet=workbook?.getElementsByTagNameNS('*','sheet')?.[0],relationshipId=sheet?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')||sheet?.getAttribute('r:id');
    const relationship=[...(relationships?.getElementsByTagNameNS('*','Relationship')||[])].find((item)=>item.getAttribute('Id')===relationshipId);
    let sheetPath=relationship?.getAttribute('Target')||'worksheets/sheet1.xml';sheetPath=sheetPath.startsWith('/')?sheetPath.slice(1):`xl/${sheetPath}`;
    const worksheet=await xml(sheetPath);if(!worksheet)throw new Error('Excel 工作簿中没有找到第一个工作表。');
    const sharedXml=await xml('xl/sharedStrings.xml'),shared=[...(sharedXml?.getElementsByTagNameNS('*','si')||[])].map((item)=>[...item.getElementsByTagNameNS('*','t')].map((node)=>node.textContent||'').join(''));
    const columnIndex=(ref)=>{let value=0;for(const letter of String(ref||'').match(/^[A-Z]+/i)?.[0]?.toUpperCase()||''){value=value*26+letter.charCodeAt(0)-64;}return Math.max(0,value-1);};
    return [...worksheet.getElementsByTagNameNS('*','row')].map((row)=>{const cells=[];for(const cell of row.getElementsByTagNameNS('*','c')){const index=columnIndex(cell.getAttribute('r')),type=cell.getAttribute('t'),value=cell.getElementsByTagNameNS('*','v')[0]?.textContent||'';cells[index]=type==='s'?shared[Number(value)]||'':type==='inlineStr'?[...cell.getElementsByTagNameNS('*','t')].map((node)=>node.textContent||'').join(''):value;}return cells;}).filter((cells)=>cells.some((value)=>String(value||'').trim()));
  }
  const ORDER_IMPORT_FIELDS=[['customer','客户名称',true],['address','服务地址'],['type','服务类型'],['status','工单状态'],['priority','优先级'],['owner','负责人'],['deadline','计划开通日期'],['accessDate','允许进场日期'],['property','物业审批状态'],['workWindow','施工时间段'],['notes','需求说明']];
  const orderHeaderKey=(value)=>String(value||'').toLocaleLowerCase().replace(/[\s\p{P}\p{S}]+/gu,'');
  function inferOrderImportMapping(headers){
    const aliases={customer:['客户名称','客户','企业名称','客户单位','单位名称','企业客户'],address:['服务地址','安装地址','施工地址','项目地址','地址'],type:['服务类型','业务类型','工单类型','需求类型'],status:['工单状态','处理状态','当前状态','状态'],priority:['优先级','紧急程度','优先级别'],owner:['负责人','客户经理','处理人','责任人'],deadline:['计划开通日期','期望完成日期','期望开通日期','计划完成时间','截止日期'],accessDate:['允许进场日期','进场日期','施工日期','允许施工日期'],property:['物业审批状态','物业审批','物业许可','物业确认'],workWindow:['施工时间段','施工窗口','可施工时间','施工时段'],notes:['需求说明','申请说明','备注','问题描述','处理说明','补充信息']};
    const normalized=headers.map(orderHeaderKey),mapping={};
    for(const [field,names] of Object.entries(aliases)){const options=names.map(orderHeaderKey);const index=normalized.findIndex((value)=>options.includes(value));if(index>=0&&!Object.values(mapping).includes(field))mapping[index]=field;}
    return mapping;
  }
  const orderImportFieldLabel=(field)=>ORDER_IMPORT_FIELDS.find((item)=>item[0]===field)?.[1]||'';
  function mergeOrderImportMappings(primary={},fallback={}){
    const merged={},used=new Set();
    for(const source of [primary,fallback])for(const [rawIndex,rawField] of Object.entries(source||{})){
      const index=Number(rawIndex),field=String(rawField||'');
      if(!Number.isInteger(index)||index<0||!ORDER_IMPORT_FIELDS.some((item)=>item[0]===field)||merged[index]||used.has(field))continue;
      merged[index]=field;used.add(field);
    }
    return merged;
  }
  function applyOrderImportMapping(draft,mapping,renamedHeaders={}){
    const next={},used=new Set();
    for(const [rawIndex,rawField] of Object.entries(mapping||{})){
      const index=Number(rawIndex),field=String(rawField||'');
      if(!Number.isInteger(index)||index<0||index>=draft.headers.length||!ORDER_IMPORT_FIELDS.some((item)=>item[0]===field)||used.has(field))continue;
      next[index]=field;used.add(field);
    }
    draft.mapping=next;
    draft.headerNames=draft.headers.map((header,index)=>{
      if(draft.headerEdited?.[index])return draft.headerNames[index]||header;
      const field=next[index];if(!field)return draft.headerNames[index]||header;
      return String(renamedHeaders?.[index]||'').trim()||orderImportFieldLabel(field)||header;
    });
  }
  function captureOrderImportHeaderEdits(draft){
    draft.headerNames=draft.headers.map((header,index)=>{
      const value=$(`[data-order-header-name="${index}"]`)?.value.trim()||header;
      if(value!==(draft.headerNames[index]||header))draft.headerEdited[index]=true;
      return value;
    });
  }
  async function previewOrderImport(file){
    if(!file)return;
    if(file.size>20*1024*1024){toast('表格不能超过 20 MB。');return;}
    try{
      const extension=file.name.split('.').pop().toLocaleLowerCase();let grid;
      if(extension==='xlsx')grid=await parseXlsxGrid(file);
      else if(extension==='csv'){let text;try{text=await file.text();if(text.includes('\ufffd'))throw new Error('encoding');}catch{text=new TextDecoder('gb18030').decode(await file.arrayBuffer());}grid=parseCsvGrid(text.replace(/^\ufeff/u,''));}
      else throw new Error('请选择 .xlsx 或 .csv 表格；旧版 .xls 请先另存为 .xlsx。');
      if(grid.length<2)throw new Error('表格至少需要一行表头和一行工单数据。');
      if(grid.length>10001)throw new Error('单次最多导入 10,000 行工单。');
      const headers=grid[0].map((value,index)=>String(value||'').trim()||`未命名列 ${index+1}`);
      const localMapping=inferOrderImportMapping(headers);
      pendingOrderImport={fileName:file.name,headers,rows:grid.slice(1),mapping:{},headerNames:headers.slice(),headerEdited:headers.map(()=>false),mappingSource:'本地字段识别',records:[],invalid:[]};
      applyOrderImportMapping(pendingOrderImport,localMapping);
      if(location.protocol!=='file:'){
        try{toast('正在根据表头让模型整理字段映射…');const result=await apiRequest('/api/orders/import-map',{method:'POST',body:{headers}});applyOrderImportMapping(pendingOrderImport,mergeOrderImportMappings(result.mapping,localMapping),result.renamedHeaders);pendingOrderImport.mappingSource='模型建议';}
        catch(error){pendingOrderImport.mappingSource='本地识别 · 可手动调整';}
      }
      renderOrderImportMapping();
    }catch(error){pendingOrderImport=null;toast(`读取工单表格失败：${error.message}`);}
  }
  function renderOrderImportMapping(){
    const draft=pendingOrderImport;if(!draft)return;
    const rows=draft.headers.map((header,index)=>{const selected=String(draft.mapping[index]||'');return `<tr><td><input class="form-input order-import-header" data-order-header-name="${index}" value="${escapeHtml(draft.headerNames[index]||header)}" aria-label="编辑第 ${index+1} 列表头" /></td><td><select class="form-select order-import-map" data-order-map-index="${index}"><option value="">忽略此列</option>${ORDER_IMPORT_FIELDS.map(([field,label,required])=>`<option value="${field}" ${selected===field?'selected':''}>${label}${required?' *':''}</option>`).join('')}</select></td><td class="order-import-sample">${escapeHtml(String(draft.rows.find((row)=>String(row[index]||'').trim())?.[index]||'—').slice(0,100))}</td></tr>`;}).join('');
    const mapped=Object.values(draft.mapping),customerMapped=mapped.includes('customer');
    const previewColumns=Object.entries(draft.mapping).filter(([,field])=>field).slice(0,6);
    const preview= draft.rows.filter((row)=>row.some((cell)=>String(cell||'').trim())).slice(0,5).map((row)=>`<tr>${previewColumns.map(([index,field])=>`<td>${escapeHtml(String(row[Number(index)]||'').slice(0,100))}</td>`).join('')}</tr>`).join('');
     openModal('导入工单表格',`<div class="order-import-dialog"><div class="order-import-banner"><b>${escapeHtml(draft.fileName)}</b><span>${draft.rows.length} 行数据 · 表头识别：${escapeHtml(draft.mappingSource)}</span><button class="secondary-button" data-action="order-import-remap">✦ 重新识别表头</button></div><p class="tiny-muted">模型只分析表头名称，不会把表格行发送给模型。识别后会自动规范已匹配列名；你可以继续编辑表头和字段映射，导入预览按天枢工单字段校验。</p><div class="order-import-map-scroll"><table class="data-table order-import-map-table"><thead><tr><th>标准表头（可编辑）</th><th>映射到天枢字段</th><th>样例值（本地预览）</th></tr></thead><tbody>${rows}</tbody></table></div>${customerMapped?`<div class="order-import-preview"><div class="card-head"><div><h3>导入预览</h3><span class="tiny-muted">显示前 5 行 · 共 ${draft.rows.length} 行</span></div></div><div class="orders-table-scroll"><table class="data-table"><thead><tr>${previewColumns.map(([index,field])=>`<th>${escapeHtml(draft.headerNames[Number(index)]||ORDER_IMPORT_FIELDS.find((item)=>item[0]===field)?.[1]||field)}</th>`).join('')}</tr></thead><tbody>${preview||'<tr><td colspan="6">没有可预览的数据</td></tr>'}</tbody></table></div></div>`:'<div class="finding-item"><h4>请先映射必填字段：客户名称</h4><p>可以手动选择，也可以点击“重新识别表头”让模型重新分析列名。</p></div>'}</div>`,{footer:`<button class="secondary-button" data-action="close-modal">取消</button><button class="primary-button" data-action="order-import-prepare" ${customerMapped?'':'disabled'}>检查并继续</button>`});
  }
  async function suggestOrderImportMapping(){
    if(!pendingOrderImport)return;
    captureOrderImportHeaderEdits(pendingOrderImport);
    const localMapping=inferOrderImportMapping(pendingOrderImport.headerNames);
    try{const result=await apiRequest('/api/orders/import-map',{method:'POST',body:{headers:pendingOrderImport.headerNames}});applyOrderImportMapping(pendingOrderImport,mergeOrderImportMappings(result.mapping,localMapping),result.renamedHeaders);pendingOrderImport.mappingSource='模型建议';}
    catch(error){applyOrderImportMapping(pendingOrderImport,localMapping);pendingOrderImport.mappingSource=`本地识别 · ${error.message}`;}
    renderOrderImportMapping();
  }
  function prepareOrderImport(){
    const draft=pendingOrderImport;if(!draft)return;
    captureOrderImportHeaderEdits(draft);draft.mapping={};
    $$('[data-order-map-index]').forEach((select)=>{if(select.value)draft.mapping[Number(select.dataset.orderMapIndex)]=select.value;});
    applyOrderImportMapping(draft,draft.mapping);
    if(!Object.values(draft.mapping).includes('customer')){toast('请将一列映射到必填字段“客户名称”。');return;}
    const records=[],invalid=[];
    draft.rows.forEach((row,index)=>{
      if(!row.some((value)=>String(value||'').trim()))return;
      const item={};for(const [column,field] of Object.entries(draft.mapping)){if(item[field]!==undefined)continue;item[field]=String(row[Number(column)]??'').trim();}
      item.customer=String(item.customer||'').trim();
      if(!item.customer){invalid.push({row:index+2,message:'客户名称为空'});return;}
      if(item.deadline)item.deadline=personnelDate(item.deadline);if(item.accessDate)item.accessDate=personnelDate(item.accessDate);
      if(!['政企开网','网络故障','专线变更','资源协调','客户服务'].includes(item.type))item.type='政企开网';
      if(!['待补充','待确认','待交付','处理中','待排期','已完成','已关闭'].includes(item.status))item.status='待补充';
      if(!['低','中','高','紧急'].includes(item.priority))item.priority='中';
      if(!['未确认','待确认','已批准','不需要'].includes(item.property))item.property='未确认';
      records.push(item);
    });
    if(!records.length){toast('没有可导入的有效工单，请检查客户名称列。');return;}
    draft.records=records;draft.invalid=invalid;
    const preview=records.slice(0,8).map((item,index)=>`<tr><td><input class="form-input order-import-cell" data-order-import-row="${index}" data-order-import-field="customer" value="${escapeHtml(item.customer)}" aria-label="编辑客户名称" /></td><td><input class="form-input order-import-cell" data-order-import-row="${index}" data-order-import-field="type" value="${escapeHtml(item.type)}" aria-label="编辑服务类型" /></td><td><input class="form-input order-import-cell" data-order-import-row="${index}" data-order-import-field="address" value="${escapeHtml(item.address||'')}" aria-label="编辑服务地址" /></td><td><input class="form-input order-import-cell" data-order-import-row="${index}" data-order-import-field="status" value="${escapeHtml(item.status)}" aria-label="编辑工单状态" /></td><td><input class="form-input order-import-cell" data-order-import-row="${index}" data-order-import-field="priority" value="${escapeHtml(item.priority)}" aria-label="编辑工单优先级" /></td></tr>`).join('');
    openModal('确认导入工单',`<div class="order-import-confirm"><div class="personnel-import-summary"><div><b>${records.length}</b><small>可导入</small></div><div><b>${invalid.length}</b><small>跳过异常行</small></div><div><b>${draft.headers.length}</b><small>识别字段</small></div></div><p>来源：${escapeHtml(draft.fileName)}。下面可直接编辑前 8 行；其余行可以在工单表格中继续修改。导入后会生成天枢工单编号并启动对应时限。</p><div class="orders-table-scroll"><table class="data-table order-import-edit-table"><thead><tr><th>客户</th><th>类型</th><th>地址</th><th>状态</th><th>优先级</th></tr></thead><tbody>${preview}</tbody></table></div>${invalid.length?`<details class="personnel-import-errors"><summary>查看跳过的 ${invalid.length} 行</summary>${invalid.slice(0,30).map((item)=>`<p>第 ${item.row} 行：${escapeHtml(item.message)}</p>`).join('')}</details>`:''}<small class="personnel-footnote">此步骤只创建工单，不会自动发送客户消息或执行外部操作。</small></div>`,{footer:`<button class="secondary-button" data-action="order-import-back">返回修改映射</button><button class="primary-button" data-action="order-import-confirm">导入 ${records.length} 条</button>`});
  }
  async function importOrderRows(){
    const draft=pendingOrderImport;if(!draft?.records?.length){toast('没有待导入的工单。');return;}
    $$('[data-order-import-row][data-order-import-field]').forEach((input)=>{const index=Number(input.dataset.orderImportRow),field=input.dataset.orderImportField;if(draft.records[index]&&field)draft.records[index][field]=input.value.trim();});
    const allowedTypes=['政企开网','网络故障','专线变更','资源协调','客户服务'],allowedStatuses=['待补充','待确认','待交付','处理中','待排期','已完成','已关闭'],allowedPriorities=['低','中','高','紧急'];
    for(const item of draft.records){if(!item.customer){toast('客户名称不能为空，请返回表格修正。');return;}if(!allowedTypes.includes(item.type))item.type='政企开网';if(!allowedStatuses.includes(item.status))item.status='待补充';if(!allowedPriorities.includes(item.priority))item.priority='中';}
    try{
      let imported=[];
      if(location.protocol==='file:'){
        let nextNumber=Math.max(0,...orders.map((order)=>Number(String(order.id).split('-').at(-1))||0));
        imported=draft.records.map((record,index)=>({id:`UC-${new Date().getFullYear()}-${String(++nextNumber).padStart(4,'0')}`,status:record.status||'待补充',priority:record.priority||'中',owner:record.owner||'林知夏',updated:'刚刚',createdAt:new Date().toISOString(),version:1,property:'未确认',workWindow:'',...record}));
      }else for(let start=0;start<draft.records.length;start+=250){const result=await apiRequest('/api/orders/import',{method:'POST',body:{items:draft.records.slice(start,start+250)}});imported.push(...(result.items||[]));}
      orders.unshift(...imported);
      pendingOrderImport=null;persist();closeModal();render();toast(`已导入 ${imported.length} 张工单；每张工单已生成编号并启动时限跟踪。`);
    }catch(error){toast(`工单导入失败：${error.message}`);}
  }
  function personnelDate(value) {
    const text=String(value??'').trim();if(!text)return '';
    if(/^\d+(?:\.\d+)?$/u.test(text)){const serial=Number(text);if(serial>20000&&serial<80000)return new Date(Date.UTC(1899,11,30)+serial*86400000).toISOString().slice(0,10);}
    const matched=text.match(/^(\d{4})[./年-]\s*(\d{1,2})[./月-]\s*(\d{1,2})日?$/u);if(matched)return `${matched[1]}-${matched[2].padStart(2,'0')}-${matched[3].padStart(2,'0')}`;
    return text.slice(0,10);
  }
  function mapPersonnelGrid(grid) {
    if(!grid.length)throw new Error('表格没有内容。');
    const key=(value)=>String(value||'').toLocaleLowerCase().replace(/[\s\p{P}\p{S}]+/gu,'');
    const header=grid[0].map(key),aliases={employeeNo:['员工编号','员工工号','工号','员工号','员工id','employeeid','employeeno'],name:['姓名','员工姓名','name'],department:['部门','组织','所属部门','department'],team:['班组','团队','所属班组','team'],position:['岗位','岗位名称','职位','position'],sequence:['专业序列','岗位序列','职位序列','sequence'],employmentStatus:['在岗状态','员工状态','状态','employeestatus'],hireDate:['入职日期','入职时间','hiredate'],contractEndDate:['合同到期日','合同到期时间','合同期限','contractenddate'],positionStartDate:['当前岗位任职起始日','岗位任职起始日','任现岗位时间','positionstartdate'],keyPosition:['关键岗位','是否关键岗位','keyposition'],talentTags:['人才能力标签','人才标签','能力标签','技能标签','talenttags'],keyExperience:['重点项目经历','项目经历','关键项目经验','keyexperience']};
    const columns={};for(const [field,names] of Object.entries(aliases))columns[field]=header.findIndex((value)=>names.map(key).includes(value));
    const missing=['employeeNo','name','department','position'].filter((field)=>columns[field]<0);if(missing.length)throw new Error(`缺少必需列：${missing.map((field)=>({employeeNo:'员工编号',name:'姓名',department:'部门',position:'岗位'}[field])).join('、')}。可先下载导入模板。`);
    const records=[],invalid=[],seen=new Set();
    for(let index=1;index<grid.length;index++){
      const row=grid[index],get=(field)=>columns[field]<0?'':String(row[columns[field]]??'').trim();
      if(!row.some((value)=>String(value||'').trim()))continue;
      const employeeNo=get('employeeNo'),name=get('name'),department=get('department'),position=get('position'),rowNum=index+1;
      if(!employeeNo||!name||!department||!position){invalid.push({row:rowNum,message:'缺少员工编号、姓名、部门或岗位'});continue;}
      const duplicateKey=employeeNo.toLocaleLowerCase();if(seen.has(duplicateKey)){invalid.push({row:rowNum,message:`员工编号 ${employeeNo} 在表格中重复`});continue;}seen.add(duplicateKey);
      const status=get('employmentStatus');const keyPosition=['是','true','1','关键','关键岗位','是关键岗位'].includes(get('keyPosition').toLocaleLowerCase());
      records.push({employeeNo,name,department,team:get('team'),position,sequence:get('sequence'),employmentStatus:status?(['在岗','待入职','离职','借调','停薪留职'].includes(status)?status:'在岗'):'',hireDate:personnelDate(get('hireDate')),contractEndDate:personnelDate(get('contractEndDate')),positionStartDate:personnelDate(get('positionStartDate')),keyPosition,talentTags:get('talentTags').split(/[，,;；、]/u).map((tag)=>tag.trim()).filter(Boolean),keyExperience:get('keyExperience'),_row:rowNum,_fields:Object.keys(columns).filter((field)=>columns[field]>=0)});
    }
    if(!records.length)throw new Error('表格里没有符合必填字段的人员记录。');
    return {records,invalid};
  }
  async function previewPersonnelImport(file) {
    if(!file)return;
    if(file.size>20*1024*1024){toast('表格不能超过 20 MB。');return;}
    try{
      const extension=file.name.split('.').pop().toLocaleLowerCase();let grid;
      if(extension==='xlsx')grid=await parseXlsxGrid(file);
      else if(extension==='csv'){let text;try{text=await file.text();if(text.includes('\ufffd'))throw new Error('encoding');}catch{text=new TextDecoder('gb18030').decode(await file.arrayBuffer());}grid=parseCsvGrid(text.replace(/^\ufeff/u,''));}
      else throw new Error('请选择 .xlsx 或 .csv 表格；旧版 .xls 请先另存为 .xlsx。');
      if(grid.length>10001)throw new Error('单次最多导入 10,000 行人员数据。');
      const result=mapPersonnelGrid(grid);pendingPersonnelImport=result.records;
      const existing=new Set(personnelResources.map((person)=>person.employeeNo.toLocaleLowerCase())),newCount=result.records.filter((person)=>!existing.has(person.employeeNo.toLocaleLowerCase())).length,updateCount=result.records.length-newCount;
      const preview=result.records.slice(0,8).map((person)=>`<tr><td>${escapeHtml(person.employeeNo)}</td><td>${escapeHtml(person.name)}</td><td>${escapeHtml(person.department)}</td><td>${escapeHtml(person.position)}</td><td>${escapeHtml(person.employmentStatus)}</td></tr>`).join('');
      openModal('预览人员档案导入',`<div class="personnel-import-preview"><div class="personnel-import-summary"><div><b>${result.records.length}</b><small>可导入</small></div><div><b>${newCount}</b><small>新增</small></div><div><b>${updateCount}</b><small>按员工编号更新</small></div><div><b>${result.invalid.length}</b><small>跳过异常行</small></div></div><p>文件：${escapeHtml(file.name)}${result.records.length>8?'；以下仅预览前 8 条':''}。确认后开始导入。</p><div class="resource-table-scroll"><table class="data-table"><thead><tr><th>员工编号</th><th>姓名</th><th>部门</th><th>岗位</th><th>状态</th></tr></thead><tbody>${preview}</tbody></table></div>${result.invalid.length?`<details class="personnel-import-errors"><summary>查看跳过的 ${result.invalid.length} 行</summary>${result.invalid.slice(0,30).map((item)=>`<p>第 ${item.row} 行：${escapeHtml(item.message)}</p>`).join('')}</details>`:''}<small class="personnel-footnote">同一员工编号将更新已有档案。请确认数据已获授权，并避免上传个人薪酬、身份证号等敏感字段。</small></div>`,{footer:`<button class="secondary-button" data-action="close-modal">取消</button><button class="primary-button" data-action="personnel-import-confirm">导入 ${result.records.length} 条</button>`});
    }catch(error){toast(`读取表格失败：${error.message}`);}
  }
  async function importPersonnelRows() {
    const rows=pendingPersonnelImport.slice();if(!rows.length){toast('没有待导入的人员记录。');return;}
    try{
      let created=0,updated=0;
      if(location.protocol==='file:'){
        for(const row of rows){const existing=personnelResources.find((person)=>person.employeeNo.toLocaleLowerCase()===row.employeeNo.toLocaleLowerCase()),record={...(existing||{}),id:existing?.id||`person-${Date.now()}-${created+updated}`,createdAt:existing?.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString(),source:'excel_import'};const fields=row._fields||Object.keys(row).filter((field)=>!field.startsWith('_'));for(const field of fields){if(field==='employmentStatus'&&!row.employmentStatus)continue;record[field]=row[field];}if(!existing)record.employmentStatus=record.employmentStatus||'在岗';if(existing){Object.assign(existing,record);updated++;}else{personnelResources.unshift(record);created++;}}
      }else for(let start=0;start<rows.length;start+=250){const result=await apiRequest('/api/resources/personnel/import',{method:'POST',body:{items:rows.slice(start,start+250)}});created+=result.created;updated+=result.updated;}
      pendingPersonnelImport=[];
      if(location.protocol!=='file:'){const result=await apiRequest('/api/resources/personnel');personnelResources=result.items||[];}
      persist();closeModal();render();toast(`导入完成：新增 ${created} 条，更新 ${updated} 条。`);
    }catch(error){toast(`导入中断：${error.message}。已完成批次的数据已保存，可重新导入其余记录。`);}
  }
  function localDateKey(date) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`; }
  function findSlotConflicts(candidate,slots=accessWindows,excludeId='') {
    if(!candidate?.team||candidate.team==='待分配'||!candidate.date||!candidate.start||!candidate.end)return [];
    return slots.filter((slot)=>slot.id!==excludeId&&slot.status!=='已取消'&&slot.date===candidate.date&&slot.team===candidate.team&&candidate.start<slot.end&&candidate.end>slot.start);
  }
  function renderMessages() {
    const messages = notifications.filter((item) => messageFilter === '全部消息' || item.type === messageFilter);
    const filterIcons={'全部消息':'▤','工单通知':'▣','待办提醒':'◷','时限督办':'⏱','系统通知':'✧','资源提醒':'▦'};
    return `${pageHeading('消息中心', '把工单变化、客户跟进和系统提醒集中整理。', `${actionButton('全部标记已读', 'mark-read')}<button class="secondary-button" data-action="message-settings">⚙ 通知设置</button>`)}<div class="message-list-page ${messageFiltersCollapsed?'filters-collapsed':''} ${messageFilterSide==='right'?'filters-right':''}"><section class="card message-filters"><div class="message-filter-heading"><b>消息分类</b><div><button class="icon-button tiny" data-action="message-filter-side" title="切换分类栏位置" aria-label="切换分类栏位置">⇄</button><button class="icon-button tiny" data-action="message-filter-collapse" title="${messageFiltersCollapsed?'展开':'收起'}分类栏" aria-label="${messageFiltersCollapsed?'展开':'收起'}分类栏">${messageFiltersCollapsed?'»':'«'}</button></div></div><nav class="message-filter-list">${['全部消息','工单通知','待办提醒','时限督办','系统通知','资源提醒'].map((label) => `<button class="message-filter ${messageFilter === label ? 'active' : ''}" data-message-filter="${label}" title="${label}"><span class="message-filter-glyph">${filterIcons[label]}</span><span class="message-filter-label">${label}</span>${['工单通知','时限督办'].includes(label) ? `<span class="message-filter-count">${notifications.filter((item) => item.type === label && !item.read).length}</span>` : ''}</button>`).join('')}</nav></section><section class="card data-card message-list-card" style="padding:0"><div class="table-toolbar" style="padding:14px 15px 0"><input id="message-search" placeholder="搜索消息" /><span class="tiny-muted">最近 30 天</span></div>${messages.map((item) => `<div class="message-row ${item.read ? '' : 'unread'}" ${item.orderId ? `data-order="${item.orderId}"` : ''}><span class="message-icon">${['工单通知','时限督办'].includes(item.type) ? '◷' : item.type === '待办提醒' ? '◷' : '✧'}</span><div class="message-main"><b>${escapeHtml(item.title)}　${tag(item.type, ['待办提醒','时限督办'].includes(item.type) ? 'amber' : 'blue')}</b><small>${escapeHtml(item.body)}${item.recipient?`　·　接收人：${escapeHtml(item.recipient)}`:''}</small></div><span class="tiny-muted">${escapeHtml(item.time)}</span><button class="icon-button tiny" data-action="message-more">···</button></div>`).join('') || '<div class="empty-state" style="margin:15px">当前分类没有消息</div>'}</section></div>`;
  }
  function renderTwin() {
    const departments = [...new Set(workers.map((worker) => worker.zone))];
    const roomColors = ['#e7b94e','#df7eb7','#ee8669','#4bb98f','#5b9ee8','#a07be0'];
    const progress = Math.round(workers.reduce((sum, worker) => sum + worker.progress, 0) / Math.max(1, workers.length));
    const activeWorkers = workers.filter((worker) => ['工作中','即将完成','排队中'].includes(worker.status)).length;
    const waitingWorkers = workers.filter((worker) => worker.status === '待确认').length;
    const idleWorkers = Math.max(0, workers.length - activeWorkers - waitingWorkers);
    const todayKey = new Date().toISOString().slice(0,10);
    const completedToday = agentEvents.filter((event) => String(event.action||'').includes('完成') && String(event.createdAt||'').slice(0,10) === todayKey).length;
    const time = new Intl.DateTimeFormat('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date());
    const fallbackActivities = [
      { worker:'service', text:'生成 HR 制度答复并附原文', detail:'需求 8 · HR知识助手主流程', time:'刚刚', tone:'blue' },
      { worker:'intake', text:'完成新址开网信息预审', detail:'星河智造 · 进场日期与物业审批', time:'1 分钟前', tone:'amber' },
      { worker:'delivery', text:'完成链路告警初步研判', detail:'启明医疗 · 影响范围待复核', time:'3 分钟前', tone:'green' },
      { worker:'network', text:'整理群内高频问题答复草稿', detail:'引用已审核知识 · 等待人工确认', time:'6 分钟前', tone:'purple' },
      { worker:'analysis', text:'更新服务数据质量摘要', detail:'缺失项、重复项与退单趋势', time:'8 分钟前', tone:'blue' },
      { worker:'office', text:'整理开放创新试点草案', detail:'新场景验证 · 等待负责人评审', time:'12 分钟前', tone:'green' },
      { worker:'delivery', text:'同步故障处置待确认项', detail:'影响范围与恢复进度', time:'16 分钟前', tone:'amber' }
    ];
    const hrActivity=agentEvents.find((event)=>event.workerId==='service');
    const primaryHrActivity=hrActivity?{worker:'service',text:`需求 8 · ${hrActivity.action}`,detail:hrActivity.detail,time:relativeTime(hrActivity.createdAt),tone:'purple'}:fallbackActivities.find((activity)=>activity.worker==='service');
    const supportingActivities=agentEvents.length?agentEvents.filter((event)=>event.workerId!=='service').slice(0,7).map((event)=>({worker:event.workerId,text:event.action,detail:event.detail,time:relativeTime(event.createdAt),tone:event.action.includes('完成')?'green':'blue'})):fallbackActivities.filter((activity)=>activity.worker!=='service').slice(0,7);
    const activities=[primaryHrActivity,...supportingActivities].filter(Boolean).slice(0,8);
    const projects = [
      { code:'P1', title:'需求 8 · HR知识问答与咨询闭环', status:'处理中', pct:62, color:'#e7b94e' },
      { code:'P2', title:'政企新址开网信息校验', status:'待补充', pct:42, color:'#55a6dc' },
      { code:'P3', title:'网络故障研判与协同处置', status:'待确认', pct:31, color:'#d87fab' },
      { code:'P4', title:'群内高频问题知识沉淀', status:'进行中', pct:68, color:'#55c19a' }
    ];
    return `<section class="twin-dashboard">
      <div class="twin-ops-heading"><div><div class="twin-micro-label">UNICOM · DIGITAL WORKFORCE</div><h1>AGENT <span>HQ</span> <b>天枢数字员工中心</b></h1><p>主需求 8：HR知识助手 · 六个业务工区分工协作</p></div><div class="twin-presence">● 数字员工在线　<span>状态更新于刚刚</span></div></div>
      <div class="twin-ops-layout"><aside class="twin-summary"><div class="twin-summary-heading"><div><b>工区运行总览</b><small>指标来自当前员工、任务与动态记录</small></div><button class="twin-outline-button" data-action="twin-refresh">↻ 刷新</button></div><div class="twin-visual-grid"><article class="twin-visual-card twin-visual-progress"><div class="twin-visual-copy"><small>员工平均进度</small><b id="twin-average-progress">${progress}%</b><span>按 ${workers.length} 位数字员工计算</span></div><div class="twin-progress-ring" id="twin-progress-ring" style="--progress:${progress}%"><span>${progress}%</span></div></article><article class="twin-visual-card twin-visual-status"><div class="twin-visual-card-head"><div><small>员工实时状态</small><b>${workers.length} 位员工</b></div><span class="twin-live-pulse"></span></div><div class="twin-status-visual"><div class="twin-status-ring" id="twin-status-ring" style="--working:${workers.length?Math.round(activeWorkers/workers.length*100):0}%;--waiting:${workers.length?Math.round(waitingWorkers/workers.length*100):0}%"><b>${activeWorkers+waitingWorkers}</b><small>忙碌中</small></div><div class="twin-status-legend"><span><i class="working"></i>工作中 <b id="twin-active-count">${activeWorkers}</b></span><span><i class="waiting"></i>待确认 <b id="twin-waiting-count">${waitingWorkers}</b></span><span><i class="idle"></i>空闲 <b id="twin-idle-count">${idleWorkers}</b></span></div></div></article><article class="twin-visual-card twin-zone-chart"><div class="twin-visual-card-head"><div><small>六个业务工区进度</small><b>按区域聚合</b></div><span class="twin-chart-live">实时</span></div><div class="twin-zone-bars">${departments.map((zone,index)=>{const people=workers.filter((worker)=>worker.zone===zone);const pct=Math.round(people.reduce((sum,worker)=>sum+worker.progress,0)/Math.max(people.length,1));return `<div class="twin-zone-bar-row" data-zone="${escapeHtml(zone)}"><span title="${escapeHtml(zone)}">${escapeHtml(zone)}</span><div><i style="--bar-value:${pct}%;--bar-color:${roomColors[index%roomColors.length]}"></i></div><b>${pct}%</b></div>`}).join('')}</div></article><article class="twin-visual-card twin-activity-chart"><div class="twin-visual-card-head"><div><small>今日任务完成</small><b id="twin-completed-today">${completedToday}</b></div><span class="twin-chart-live">动态记录</span></div><div class="twin-activity-bars">${workers.map((worker,index)=>`<span title="${escapeHtml(worker.name)} · ${worker.progress}%" style="--activity-height:${Math.max(8,worker.progress)}%;--activity-delay:${index*90}ms"></span>`).join('')}</div><div class="twin-activity-labels"><span>各员工当前进度</span><span>${workers.length} 个任务视图</span></div></article></div></aside>
        <section class="twin-scene-wrap" id="twin-scene"><div class="scene-topline"><div><b>天枢智能总部</b><span> · 可交互 3D 数字孪生工区</span></div><div class="scene-legend"><i></i>工作中　<i class="waiting"></i>待确认　<span>悬停查看状态 · 双击查看详情</span></div></div><div class="scene-viewport" id="twin-world"><canvas id="twin-canvas" aria-label="可旋转的天枢 3D 数字员工工区"></canvas><div class="scene-label-overlay" id="scene-label-overlay">${workers.map((worker,index)=>`<button class="scene-agent-hit ${workerSelected===worker.id?'selected':''} ${worker.status==='待确认'?'waiting':''}" data-worker="${worker.id}" aria-label="选择 ${escapeHtml(worker.name)}"><span class="scene-agent-label"><b>${escapeHtml(worker.name.replace(' · ',''))}</b><small>${worker.progress}% · ${escapeHtml(worker.status)}</small></span><span class="scene-agent-tooltip"><b>${escapeHtml(worker.name)}</b><small>${escapeHtml(worker.role)}　·　进度 ${worker.progress}%</small><span>${escapeHtml(worker.task)}</span><i><em style="width:${worker.progress}%"></em></i></span></button>`).join('')}</div>${workerSelected&&workerDetailOpen?`<div id="selected-worker-card" class="selected-worker-card">${workerPanel(workerSelected)}</div>`:''}</div><div class="scene-scale"><span>拖动旋转</span><span>缩放有边界</span><div class="scene-zoom-control" aria-label="3D 工区缩放控制"><button data-action="twin-zoom-out" aria-label="缩小工区" title="缩小">−</button><button data-action="twin-camera-reset" aria-label="重置工区视角" title="重置视角">重置</button><button data-action="twin-zoom-in" aria-label="放大工区" title="放大">＋</button></div><button data-action="twin-view">⌖ ${twinView==='angled'?'俯视':'恢复斜角'}</button></div></section>
        <aside class="twin-activity"><div class="activity-heading"><div><b>实时动态</b><small>ACTIVITY FEED</small></div><button class="activity-filter" data-action="twin-activity-filter">全部⌄</button></div><div class="activity-list">${activities.map((activity)=>{const worker=workers.find((item)=>item.id===activity.worker);return `<button class="activity-item" data-worker="${activity.worker}"><i class="activity-dot ${activity.tone}"></i><span class="activity-copy"><b>${escapeHtml(activity.text)}</b><small>${escapeHtml(activity.detail)}</small><em>${escapeHtml(worker?.name||'系统')}　${activity.time}</em></span></button>`}).join('')}</div><button class="activity-more" data-action="twin-activity-filter">查看全部动态 →</button></aside></div>
      <section class="twin-departments"><div class="twin-section-title"><b>业务工区进度</b><small>BUSINESS ZONES　·　${departments.length} 个运行单元</small><button data-action="twin-manage">人员管理 →</button></div><div class="department-progress-grid">${departments.map((zone,index)=>{const people=workers.filter((worker)=>worker.zone===zone);const pct=Math.round(people.reduce((sum,worker)=>sum+worker.progress,0)/Math.max(people.length,1));return `<button class="department-progress-card ${people.some((worker)=>worker.focus)?'primary-zone':''}" style="--dept-accent:${people.some((worker)=>worker.focus)?'#e7b94e':roomColors[index%roomColors.length]}" data-worker="${people[0]?.id||''}"><div><span>${String(index+1).padStart(2,'0')}　${escapeHtml(zone)}</span><b>${pct}%</b></div><div class="dept-bar"><i style="width:${pct}%"></i></div><small>${people.length} 位员工　·　${people[0]?.focus?escapeHtml(people[0].focus):people[0]?escapeHtml(people[0].role):'空闲'}</small></button>`}).join('')}</div></section>
      <section class="twin-projects"><div class="twin-section-title"><b>重点项目进度</b><small>ACTIVE PROJECTS　·　${projects.length} 个推进中</small><button data-route="orders">查看相关工单 →</button></div><div class="project-progress-grid">${projects.map((project)=>`<article class="project-progress-card" style="--project-accent:${project.color}"><div class="project-card-head"><span>${project.code}　${escapeHtml(project.title)}</span><b>${project.pct}%</b></div><div class="dept-bar"><i style="width:${project.pct}%"></i></div><small>${tag(project.status,project.status==='待补充'?'amber':project.status==='处理中'?'blue':'green')}　关联员工 ${workers.filter((worker)=>worker.task.includes(project.title.slice(0,4))).length||2} 位</small></article>`).join('')}</div></section>
      <header class="twin-opsbar twin-opsbar-bottom"><div class="twin-overline">AGENT OPS　·　THEME 10　·　UNICOM SERVICE HQ</div><div class="twin-live"><i></i><b>${workers.filter((worker)=>worker.status!=='离线').length} 位在岗</b><span>·</span><span>4 个项目推进中</span></div><div class="twin-ops-actions"><button class="twin-cta" data-action="twin-task">＋ 新增任务</button><button data-action="twin-manage">人员管理</button><span class="twin-clock">◷ ${time}　实时 · 演示</span></div><div class="twin-view-actions"><button data-action="twin-view">视角 ${twinView === 'angled'?'全景':'俯视'}</button><button data-action="twin-theme">主题</button><button data-action="twin-fullscreen">全屏</button></div></header>
      <div class="twin-disclaimer">本地演示运行器 · 每位员工独立领取任务并行执行　·　接入模型服务后可替换为真实推理</div>
    </section>`;
  }
  function workerPanel(id) {
    const worker = workers.find((item) => item.id === id); if (!worker || !workerDetailOpen) return '';
    const tasks = agentTasks.filter((task) => task.workerId === id).sort((a,b) => b.createdAt.localeCompare(a.createdAt));
    const active = tasks.find((task) => task.status === 'running') || tasks.find((task) => task.status === 'queued');
    const task = active || tasks[0];
    const recent = agentEvents.filter((event) => event.workerId === id).slice(0,4);
    const steps = task?.steps || [];
    return `<aside class="worker-detail"><div class="card-head"><div><b>${escapeHtml(worker.name)}</b><span class="tiny-muted"> · ${escapeHtml(worker.role)}</span></div><button class="icon-button tiny" data-action="close-worker">×</button></div><div class="agent-detail-status">${tag(worker.status,worker.status === '工作中' ? 'green' : worker.status === '排队中' ? 'blue' : worker.status === '待确认' ? 'amber' : '')}<span>Agent ${escapeHtml(worker.agentId || worker.id)}</span></div><p class="tiny-muted" style="margin:10px 0 5px">当前任务</p><div class="agent-detail-task">${escapeHtml(task?.title || worker.task || '当前没有运行任务')}</div>${task ? `<div class="worker-progress"><span style="width:${task.progress}%"></span></div><div class="agent-detail-progress"><b>${task.progress}%</b><span>${task.status === 'running' ? '正在处理：' + escapeHtml(task.currentStep || worker.currentStep || '准备步骤') : task.status === 'queued' ? '等待执行' : '最近一次执行已完成'}</span></div><div class="agent-step-list">${steps.map((step) => `<div class="agent-step ${step.status}"><i>${step.status === 'completed' ? '✓' : step.status === 'running' ? '↻' : '·'}</i><span>${escapeHtml(step.title)}</span></div>`).join('')}</div>` : ''}<div class="agent-queue-note">待处理队列 <b>${tasks.filter((item) => item.status === 'queued').length}</b>　·　已完成 <b>${tasks.filter((item) => item.status === 'completed').length}</b></div><div class="agent-history">${recent.map((event) => `<div><b>${escapeHtml(event.action)}</b><small>${escapeHtml(event.detail)} · ${relativeTime(event.createdAt)}</small></div>`).join('') || '<small>任务动态会显示在这里。</small>'}</div><button class="secondary-button" data-action="twin-task" style="margin-top:10px">＋ 分配任务</button></aside>`;
  }
  function agentChatLog(id) {
    if (!Array.isArray(agentChatMessages[id])) agentChatMessages[id] = [];
    return agentChatMessages[id];
  }
  function agentContextItems(id) {
    const worker = workers.find((item) => item.id === id); if (!worker) return [];
    const tasks = agentTasks.filter((task) => task.workerId === id);
    const eventRows = [...agentEvents.filter((event) => event.workerId === id).slice(0,8),...seedAgentMessages.filter((event) => event.workerId === id)];
    const workerContext=`${worker.task} ${seedAgentMessages.filter((event)=>event.workerId===id).map((event)=>event.detail).join(' ')}`;
    const linkedOrders = orders.filter((order) => {
      const customerKey = order.customer.split(/[（(]/)[0];
      const taskTerms=workerContext.match(/进场|物业|施工|周六|排期|开网|故障|链路|巡检|资源|无线/g)||[];
      const orderText=`${order.id} ${order.customer} ${order.type} ${order.notes} ${order.workWindow}`;
      return workerContext.includes(order.id) || workerContext.includes(customerKey) || tasks.some((task) => task.title.includes(order.id) || task.title.includes(customerKey)) || taskTerms.some((term)=>orderText.includes(term));
    });
    return [
      { source:'当前任务', title:worker.status, text:`${worker.task}${worker.currentStep ? `\n当前步骤：${worker.currentStep}` : ''}\n进度：${worker.progress}%` },
      ...tasks.slice(0,6).map((task) => ({ source:'任务队列', title:task.title, text:`状态：${task.status} · 进度：${task.progress}%${task.currentStep ? `\n当前步骤：${task.currentStep}` : ''}${task.result ? `\n结果：${task.result}` : ''}` })),
      ...linkedOrders.map((order) => ({ source:'关联工单', title:`${order.id} · ${order.customer}`, text:`服务：${order.type} · 状态：${order.status}\n施工日期：${order.accessDate || '待确认'} · 物业审批：${order.property}\n施工时间：${order.workWindow || '待确认'}\n申请说明：${order.notes}` })),
      ...eventRows.map((event) => ({ source:'最近动态', title:event.action, text:`${event.detail}\n${event.createdAt?relativeTime(event.createdAt):'演示动态'}` }))
    ];
  }
  function renderAgentChatContent(worker) {
    const query = agentChatQuery.trim().toLocaleLowerCase();
    if (agentChatTab === 'chat') {
      const history = agentChatLog(worker.id);
      return `<div class="agent-chat-welcome"><b>${escapeHtml(worker.name)} · 子 Agent</b>当前任务：${escapeHtml(worker.task)}<br/>发送消息可继续沟通；需要进入执行队列时，使用下方「派发任务」。</div><div class="agent-chat-feed">${history.map((message) => `<div class="agent-chat-message ${escapeHtml(message.role)}">${escapeHtml(message.content)}</div>`).join('') || '<div class="agent-chat-empty">还没有对话消息。你可以询问任务状态，或派发一项具体工作。</div>'}</div>`;
    }
    if (agentChatTab === 'messages') {
      const entries = [
        ...[...agentEvents.filter((event) => event.workerId === worker.id),...seedAgentMessages.filter((event) => event.workerId === worker.id)].map((event) => ({ source:'任务动态', title:event.action, text:event.detail, time:event.createdAt })),
        ...agentChatLog(worker.id).map((message) => ({ source:message.role === 'user' ? '我的消息' : 'Agent 对话', title:message.role === 'user' ? '我' : worker.name, text:message.content, time:message.createdAt }))
      ].filter((entry) => !query || `${entry.source} ${entry.title} ${entry.text}`.toLocaleLowerCase().includes(query)).sort((a,b) => String(b.time||'').localeCompare(String(a.time||'')));
      return `<div class="agent-chat-searchbar"><span>⌕</span><input id="agent-chat-query" value="${escapeHtml(agentChatQuery)}" placeholder="检索此 Agent 的消息与任务动态" /></div><div class="agent-chat-search-results">${entries.map((entry) => `<article class="agent-chat-result"><div class="agent-chat-result-head"><b>${escapeHtml(entry.title)}</b><span>${escapeHtml(entry.source)} · ${entry.time ? relativeTime(entry.time) : '刚刚'}</span></div><p>${escapeHtml(entry.text)}</p></article>`).join('') || '<div class="agent-chat-empty">没有找到匹配消息。试试工单号、客户名或关键词。</div>'}</div>`;
    }
    const entries = agentContextItems(worker.id).filter((entry) => !query || `${entry.source} ${entry.title} ${entry.text}`.toLocaleLowerCase().includes(query));
    return `<div class="agent-chat-searchbar"><span>⌕</span><input id="agent-chat-query" value="${escapeHtml(agentChatQuery)}" placeholder="检索当前任务、工单和执行上下文" /></div><div class="agent-chat-search-results">${entries.map((entry) => `<article class="agent-chat-result"><div class="agent-chat-result-head"><b>${escapeHtml(entry.title)}</b><span>${escapeHtml(entry.source)}</span></div><p>${escapeHtml(entry.text)}</p><button data-action="agent-context-use" data-value="${encodeURIComponent(entry.text)}">引用到对话</button></article>`).join('') || '<div class="agent-chat-empty">没有找到匹配上下文。试试客户名称、工单号或施工日期。</div>'}</div>`;
  }
  function renderAgentChatWindow() {
    const panel = $('#agent-chat-window'), orb = $('#assistant-orb'); if (!panel) return;
    const worker = workers.find((item) => item.id === agentChatWorkerId) || workers[0];
    if (!agentChatOpen || !worker) { panel.classList.add('hidden'); orb?.classList.remove('active'); return; }
    orb.title=`与${worker.name}对话`;orb.setAttribute('aria-label',`打开${worker.name}的子 Agent 对话`);
    panel.innerHTML = `<div class="agent-chat-header"><span class="agent-chat-avatar">${escapeHtml(worker.glyph || '智')}</span><div class="agent-chat-title"><b>${escapeHtml(worker.name)} · 子 Agent 对话</b><small>${escapeHtml(worker.role)} · ${escapeHtml(worker.status)} · ${worker.progress}%</small></div><button data-action="agent-chat-close" aria-label="关闭对话">×</button></div><nav class="agent-chat-tabs"><button class="${agentChatTab==='chat'?'active':''}" data-agent-chat-tab="chat">对话</button><button class="${agentChatTab==='messages'?'active':''}" data-agent-chat-tab="messages">消息检索</button><button class="${agentChatTab==='context'?'active':''}" data-agent-chat-tab="context">上下文检索</button></nav><div class="agent-chat-content" id="agent-chat-content">${renderAgentChatContent(worker)}</div><div class="agent-chat-compose"><button class="agent-chat-dispatch" data-action="agent-chat-dispatch">＋ 向 ${escapeHtml(worker.name.split(' · ')[0])} 派发任务</button>${agentChatTab==='chat'?`<div class="agent-chat-compose-row"><textarea id="agent-chat-input" placeholder="给 ${escapeHtml(worker.name.split(' · ')[0])} 发消息"></textarea><button class="agent-chat-send" data-action="agent-chat-send" aria-label="发送消息">↑</button></div>`:'<small class="agent-chat-hint">检索结果可引用到对话；搜索范围包括任务消息、动态和关联工单。</small>'}</div>`;
    panel.classList.remove('hidden'); orb?.classList.add('active');
    const content = $('#agent-chat-content'); if (agentChatTab === 'chat' && content) content.scrollTop = content.scrollHeight;
  }
  function toggleAgentChat() {
    if (agentChatOpen) { agentChatOpen=false; renderAgentChatWindow(); return; }
    agentChatWorkerId = workerSelected || agentChatWorkerId || workers[0]?.id;
    agentChatTab='chat'; agentChatQuery=''; agentChatOpen=true; renderAgentChatWindow();
  }
  function handleAgentHover(id) {
    if(agentChatOpen)return;
    agentChatWorkerId=id;
    const worker=workers.find((item)=>item.id===id),orb=$('#assistant-orb');
    if(worker&&orb){orb.title=`与${worker.name}对话`;orb.setAttribute('aria-label',`打开${worker.name}的子 Agent 对话`);}
  }
  function sendAgentChat() {
    const input=$('#agent-chat-input'),content=input?.value.trim(); if(!content)return;
    const worker=workers.find((item)=>item.id===agentChatWorkerId); if(!worker)return;
    const history=agentChatLog(worker.id),now=new Date().toISOString();
    history.push({role:'user',content,createdAt:now});
    const lowered=content.toLocaleLowerCase();
    let response=`收到你的消息：「${content}」。我当前负责：${worker.task}。如果需要我开始处理，请点击下方「派发任务」。`;
    if(/进度|状态|做到哪|当前/.test(content))response=`当前进度 ${worker.progress}%，状态「${worker.status}」。${worker.currentStep ? `正在处理：${worker.currentStep}。` : ''}当前任务：${worker.task}`;
    else if(/上下文|背景|关联工单/.test(content)){const context=agentContextItems(worker.id)[0];response=`已整理当前上下文：${context?.text || worker.task}`;}
    else if(/消息|动态|记录|检索/.test(content)){const recent=agentEvents.find((event)=>event.workerId===worker.id);response=recent?`最近动态：${recent.action} · ${recent.detail}`:'暂时没有更多消息记录。可切换到「消息检索」搜索本 Agent 的对话和任务动态。';}
    history.push({role:'assistant',content:response,createdAt:new Date().toISOString()});
    persist(); renderAgentChatWindow();
  }
  function relativeTime(value) {
    const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
    if (seconds < 45) return '刚刚';
    if (seconds < 3600) return Math.floor(seconds / 60) + ' 分钟前';
    if (seconds < 86400) return Math.floor(seconds / 3600) + ' 小时前';
    return Math.floor(seconds / 86400) + ' 天前';
  }
  function selectWorker(id, options = {}) {
    workerSelected=id; agentChatWorkerId=id; workerDetailOpen=options.details!==false;
    if(route!=='twin'){render();return;}
    let card=$('#selected-worker-card');
    if(!workerDetailOpen){card?.remove();}
    else{
      if(!card){card=document.createElement('div');card.id='selected-worker-card';card.className='selected-worker-card';$('#twin-world')?.append(card);}
      card.innerHTML=workerPanel(id);card.hidden=false;
    }
    $$('.scene-agent-hit').forEach((el)=>el.classList.toggle('selected',el.dataset.worker===id));
    if(agentChatOpen)renderAgentChatWindow();
  }
  function syncTwinView() {
    if (route !== 'twin') return;
    workers.forEach((worker) => {
      const el = $('.scene-agent-hit[data-worker="' + CSS.escape(worker.id) + '"]');
      if (el) {
        const label = $('.scene-agent-label small', el);
        const tooltip = $('.scene-agent-tooltip', el);
        if (label && (!el.dataset.motion || el.dataset.motion === 'work')) label.textContent = worker.progress + '% · ' + worker.status;
        if (tooltip) {
          const meta = $('small', tooltip); if (meta) meta.textContent = worker.role + ' · 进度 ' + worker.progress + '%';
          const text = $('span', tooltip); if (text) text.textContent = worker.currentStep ? worker.currentStep + ' · ' + worker.task : worker.task;
          const bar = $('i em', tooltip); if (bar) bar.style.width = worker.progress + '%';
        }
        el.classList.toggle('waiting', worker.status === '待确认');
        el.classList.toggle('selected', workerSelected === worker.id);
      }
    });
    const activeCount = workers.filter((worker) => ['工作中','即将完成','排队中'].includes(worker.status)).length;
    const reviewCount = workers.filter((worker) => worker.status === '待确认').length;
    const average = Math.round(workers.reduce((sum,worker) => sum + worker.progress,0) / Math.max(1,workers.length));
    const idleCount = Math.max(0,workers.length-activeCount-reviewCount);
    const todayKey = new Date().toISOString().slice(0,10);
    const completedToday = agentEvents.filter((event) => String(event.action||'').includes('完成') && String(event.createdAt||'').slice(0,10) === todayKey).length;
    const liveCount = $('.twin-live b'); if (liveCount) liveCount.textContent = workers.length + ' 位在岗';
    const averageLabel=$('#twin-average-progress');if(averageLabel)averageLabel.textContent=average+'%';
    const progressRing=$('#twin-progress-ring');if(progressRing){progressRing.style.setProperty('--progress',average+'%');progressRing.querySelector('span').textContent=average+'%';}
    const statusRing=$('#twin-status-ring');if(statusRing){statusRing.style.setProperty('--working',workers.length?Math.round(activeCount/workers.length*100)+'%':'0%');statusRing.style.setProperty('--waiting',workers.length?Math.round(reviewCount/workers.length*100)+'%':'0%');const value=statusRing.querySelector('b');if(value)value.textContent=String(activeCount+reviewCount);}
    const activeLabel=$('#twin-active-count');if(activeLabel)activeLabel.textContent=String(activeCount);
    const waitingLabel=$('#twin-waiting-count');if(waitingLabel)waitingLabel.textContent=String(reviewCount);
    const idleLabel=$('#twin-idle-count');if(idleLabel)idleLabel.textContent=String(idleCount);
    const completedLabel=$('#twin-completed-today');if(completedLabel)completedLabel.textContent=String(completedToday);
    $$('.twin-zone-bar-row').forEach((row)=>{const zone=row.dataset.zone,people=workers.filter((worker)=>worker.zone===zone),pct=Math.round(people.reduce((sum,worker)=>sum+worker.progress,0)/Math.max(people.length,1));const bar=$('i',row),label=$('b',row);if(bar)bar.style.setProperty('--bar-value',pct+'%');if(label)label.textContent=pct+'%';});
    $$('.twin-activity-bars span').forEach((bar,index)=>{const worker=workers[index];if(worker){bar.style.setProperty('--activity-height',Math.max(8,worker.progress)+'%');bar.title=`${worker.name} · ${worker.progress}%`;}});
    if (workerSelected && $('#selected-worker-card')) $('#selected-worker-card').innerHTML = workerPanel(workerSelected);
    if(agentChatOpen){const worker=workers.find((item)=>item.id===agentChatWorkerId),status=$('.agent-chat-title small');if(worker&&status)status.textContent=`${worker.role} · ${worker.status} · ${worker.progress}%`;}
    if (agentEvents.length) {
      const list = $('.activity-list');
      if (list) list.innerHTML = agentEvents.slice(0,8).map((event) => `<button class="activity-item" data-worker="${escapeHtml(event.workerId)}"><i class="activity-dot ${event.action.includes('完成') ? 'green' : 'blue'}"></i><span class="activity-copy"><b>${escapeHtml(event.action)}</b><small>${escapeHtml(event.detail)}</small><em>${escapeHtml(event.workerName || '数字员工')}　${relativeTime(event.createdAt)}</em></span></button>`).join('');
    }
  }
  async function refreshAgentState() {
    if (location.protocol === 'file:') return;
    const result = await apiRequest('/api/employees');
    for (const incoming of result.items || []) {
      const current = workers.find((item) => item.id === incoming.id);
      if (current) Object.assign(current, incoming);
      else workers.push(incoming);
    }
    agentTasks = result.tasks || [];
    agentEvents = result.events || [];
    syncTwinView();
  }
  async function refreshSlaAndNotifications() {
    if(location.protocol==='file:')return;
    try{
      const [orderResult,notificationResult]=await Promise.all([apiRequest('/api/orders'),apiRequest('/api/notifications')]);
      for(const incoming of orderResult.items||[]){const current=orders.find((item)=>item.id===incoming.id);if(current)for(const key of ['slaDueAt','slaStartedAt','slaOwner','slaWarningSentAt','slaEscalatedAt','slaEscalatedTo','slaClosedAt'])if(incoming[key]!==undefined)current[key]=incoming[key];}
      if(Array.isArray(notificationResult.items))notifications=notificationResult.items;
      if(route==='order'&&selectedOrderId){const detail=await apiRequest(`/api/orders/${encodeURIComponent(selectedOrderId)}`);orderEvents=orderEvents.filter((event)=>event.orderId!==selectedOrderId).concat(detail.events||[]);complianceAudits=complianceAudits.filter((event)=>event.orderId!==selectedOrderId).concat(detail.complianceAudits||[]);}
      updateNav();refreshSlaLabels();
    }catch{/* display the last loaded SLA state while the local API is unavailable */}
  }
  function markdownToHtml(markdown = '') {
    const inline = (value) => escapeHtml(value).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\*([^*]+)\*/g, '<em>$1</em>');
    return String(markdown).split(/\r?\n/).map((line) => {
      if (/^###\s/.test(line)) return `<h4>${inline(line.replace(/^###\s/,''))}</h4>`;
      if (/^##\s/.test(line)) return `<h3>${inline(line.replace(/^##\s/,''))}</h3>`;
      if (/^#\s/.test(line)) return `<h2>${inline(line.replace(/^#\s/,''))}</h2>`;
      if (/^>\s?/.test(line)) return `<blockquote>${inline(line.replace(/^>\s?/,''))}</blockquote>`;
      if (/^\s*[-*]\s+/.test(line)) return `<div class="kb-md-list">• ${inline(line.replace(/^\s*[-*]\s+/,''))}</div>`;
      if (/^\s*\d+[.)]\s+/.test(line)) return `<div class="kb-md-list">${inline(line.trim())}</div>`;
      if (/^---+$/.test(line.trim())) return '<hr />';
      return line.trim() ? `<p>${inline(line)}</p>` : '<div class="kb-md-gap"></div>';
    }).join('');
  }
  function knowledgeGraph(docs) {
    if (!docs.length) return '<div class="kb-graph-empty">没有匹配的知识节点。清除分类或关键词后再试。</div>';
    const categories = [...new Set(knowledgeArticles.map((article) => article.category || '未分类'))];
    const anchors = [[150,105],[470,82],[790,130],[170,350],[490,375],[800,350],[490,220],[150,220]];
    const catPositions = new Map(categories.map((category,index)=>[category,anchors[index%anchors.length]]));
    const grouped = new Map(); docs.forEach((doc)=>{const key=doc.category||'未分类';if(!grouped.has(key))grouped.set(key,[]);grouped.get(key).push(doc);});
    const nodes=[]; const links=[];
    for (const [category,items] of grouped) {
      const [cx,cy]=catPositions.get(category)||anchors[0];
      nodes.push(`<g class="kb-graph-node category ${knowledgeCategory===category?'selected':''}" tabindex="0" role="button" data-kb-category="${escapeHtml(category)}"><circle cx="${cx}" cy="${cy}" r="33"/><circle class="kb-node-core" cx="${cx}" cy="${cy}" r="21"/><text x="${cx}" y="${cy+4}" text-anchor="middle">${escapeHtml(category.slice(0,4))}</text><text class="kb-node-caption" x="${cx}" y="${cy+51}" text-anchor="middle">${escapeHtml(category)} · ${items.length}</text></g>`);
      items.forEach((doc,index)=>{
        const angle=(Math.PI*2*index/Math.max(items.length,1))-Math.PI/2 + (categories.indexOf(category)*.35);
        const ring=90+Math.floor(index/6)*34;
        const x=Math.max(54,Math.min(906,cx+Math.cos(angle)*ring)), y=Math.max(50,Math.min(450,cy+Math.sin(angle)*ring));
        links.push(`<line class="kb-graph-link" x1="${cx}" y1="${cy}" x2="${x}" y2="${y}"/>`);
        nodes.push(`<g class="kb-graph-node article ${knowledgeSelectedId===doc.id?'selected':''}" tabindex="0" role="button" data-kb-node="${escapeHtml(doc.id)}"><circle cx="${x}" cy="${y}" r="20"/><circle class="kb-node-halo" cx="${x}" cy="${y}" r="25"/><text x="${x}" y="${y+4}" text-anchor="middle">▤</text><text class="kb-node-caption" x="${x}" y="${y+37}" text-anchor="middle">${escapeHtml(doc.title.length>12?doc.title.slice(0,11)+'…':doc.title)}</text></g>`);
      });
    }
    return `<svg class="kb-graph-svg" viewBox="0 0 960 500" role="img" aria-label="企业知识星链图"><defs><radialGradient id="kbGlow"><stop stop-color="var(--kb-glow)" stop-opacity=".35"/><stop offset="1" stop-color="var(--kb-glow)" stop-opacity="0"/></radialGradient></defs><circle class="kb-graph-glow" cx="480" cy="250" r="210" fill="url(#kbGlow)"/>${links.join('')}${nodes.join('')}</svg>`;
  }
  function renderKnowledge() {
    return knowledgeWorkspace === 'enterprise' ? renderEnterpriseKnowledge() : renderHrKnowledge();
  }
  function hrKnowledgeHeader() {
    const tabs=hrDemoRole==='hr_admin'?[['assistant','HR 助手'],['manage','知识管理'],['quality','问答质检']]:[['assistant','HR 助手']];
    return `<div class="hr-workspace-head"><div><div class="eyebrow">UNICOM · HR KNOWLEDGE SERVICE</div><h1>HR 知识库与助手</h1><p>先查已审核制度和流程；没有可靠依据时转给 HR 核实。</p></div><div class="hr-workspace-tools"><label class="hr-demo-role"><span>本地演示身份</span><select id="hr-demo-role" class="form-select"><option value="employee" ${hrDemoRole==='employee'?'selected':''}>员工</option><option value="hr_admin" ${hrDemoRole==='hr_admin'?'selected':''}>HR 内容管理员</option></select></label><button class="secondary-button" data-action="hr-contribute">整理并提交</button><button class="secondary-button" data-action="hr-contribute-files">上传文件</button><button class="secondary-button" data-action="hr-open-enterprise">打开企业知识库</button></div></div><nav class="hr-tabs">${tabs.map(([id,label])=>`<button class="${hrTab===id?'active':''}" data-hr-tab="${id}">${label}${id==='manage'&&hrDemoRole==='hr_admin'?`<small>${hrKnowledgeArticles.filter((item)=>['草稿','待审核'].includes(item.status)).length}</small>`:''}</button>`).join('')}</nav>`;
  }
  function hrStatusTone(status) { return ({'已发布':'green','待审核':'amber','草稿':'blue','已暂停':'muted','已过期':'muted','已归档':'muted','待处理':'amber','待补充':'amber','处理中':'blue','已回复':'green','已关闭':'muted'})[status]||''; }
  function renderHrConsultationRow(item,{admin=false}={}) {
    const updated=(item.updatedAt||item.createdAt||'').slice(0,16).replace('T',' ');
    return `<article class="${admin?'hr-consultation-row':'hr-my-consultation'}"><div><b>${escapeHtml(item.question)}</b><small>${escapeHtml(item.id)} · ${escapeHtml(updated)}${item.category?` · ${escapeHtml(item.category)}`:''}${item.assignee?` · 负责人：${escapeHtml(item.assignee)}`:''}</small>${item.reply?`<p>HR 回复：${escapeHtml(item.reply)}</p>`:''}</div><div class="hr-consultation-actions">${tag(item.status,hrStatusTone(item.status))}<button class="text-button" data-action="hr-consultation-details" data-id="${escapeHtml(item.id)}">处理记录</button>${admin&&!['已回复','已关闭'].includes(item.status)?`${item.status==='待处理'?`<button class="secondary-button" data-action="hr-consultation-start" data-id="${escapeHtml(item.id)}">开始处理</button>`:''}<button class="secondary-button" data-action="hr-consultation-reply" data-id="${escapeHtml(item.id)}">处理 / 回复</button>`:''}</div></article>`;
  }
  function renderHrFeedbackRow(item) {
    const feedbackLabel=({helpful:'有帮助',unresolved:'未解决',outdated:'内容过期',citation_mismatch:'引用不符'})[item.kind]||item.kind;
    return `<div class="hr-quality-row"><div><b>${escapeHtml(item.query||'未提供问题描述')}</b><small>${escapeHtml(item.articleTitle||'未命中文章')} ${item.articleVersion?`· v${item.articleVersion}`:''} · ${escapeHtml((item.createdAt||'').slice(0,16).replace('T',' '))}</small></div><div class="hr-quality-actions">${tag(feedbackLabel,hrStatusTone(item.kind==='helpful'?'已发布':'待处理'))}${item.kind!=='helpful'?(item.resolvedToArticleId?`<span class="hr-feedback-resolved">已转知识草稿</span>`:`<button class="text-button" data-action="hr-feedback-draft" data-id="${escapeHtml(item.id)}" data-query="${escapeHtml(item.query||'')}">创建补充草稿</button>`):''}</div></div>`;
  }
  function renderHrKnowledge() {
    const published=hrKnowledgeArticles.filter((item)=>item.status==='已发布');
    const openConsultations=hrConsultations.filter((item)=>!['已回复','已关闭'].includes(item.status));
    const heading=hrKnowledgeHeader();
    if(hrTab==='manage'&&hrDemoRole==='hr_admin')return `${heading}<section class="hr-admin-toolbar"><div><h2>HR 知识内容</h2><p>维护来源、适用范围、生效期和审核状态；修改已发布内容会生成待审核版本。</p></div><div class="hr-toolbar-actions"><button class="secondary-button" data-action="hr-knowledge-import">⇧ 导入 Markdown</button><button class="primary-button" data-action="hr-article-new">＋ 新建 HR 知识</button></div></section><div class="hr-filter-row">${['全部','草稿','待审核','已发布','已暂停','已过期','已归档'].map((status)=>`<button class="${hrArticleStatusFilter===status?'active':''}" data-hr-status="${status}">${status}</button>`).join('')}</div><section class="hr-article-list">${hrKnowledgeArticles.filter((item)=>hrArticleStatusFilter==='全部'||item.status===hrArticleStatusFilter).map((article)=>`<article class="hr-article-card"><div class="hr-article-card-main"><div class="hr-card-topline">${tag(article.category||'未分类','blue')}${tag(article.status,hrStatusTone(article.status))}<span>v${article.version||1}</span>${article.employeeSubmission?tag('员工提交','amber'):article.demo?tag('演示资料','amber'):''}</div><h3>${escapeHtml(article.title)}</h3><p>${escapeHtml(article.summary||'暂无摘要')}</p><div class="hr-article-meta"><span>适用：${escapeHtml(article.audience||'全员')}</span><span>责任人：${escapeHtml(article.owner||'未指定')}</span><span>生效：${escapeHtml(article.effectiveFrom||'未设置')} ${article.effectiveTo?`至 ${escapeHtml(article.effectiveTo)}`:''}</span><span>更新：${escapeHtml((article.updatedAt||'').slice(0,10)||'—')}</span></div></div><div class="hr-article-actions"><button class="secondary-button" data-action="hr-article-read" data-id="${escapeHtml(article.id)}">预览</button><button class="secondary-button" data-action="hr-article-edit" data-id="${escapeHtml(article.id)}">编辑</button>${article.status==='已发布'?`<button class="secondary-button" data-action="hr-article-status" data-id="${escapeHtml(article.id)}" data-next="pause">暂停</button>`:['草稿','已暂停'].includes(article.status)?`<button class="primary-button" data-action="hr-article-status" data-id="${escapeHtml(article.id)}" data-next="submit">提交审核</button>`:article.status==='待审核'?`<button class="primary-button" data-action="hr-article-status" data-id="${escapeHtml(article.id)}" data-next="publish">审核发布</button>`:''}${article.status!=='已归档'?`<button class="icon-button tiny" title="归档" data-action="hr-article-status" data-id="${escapeHtml(article.id)}" data-next="archive">⋯</button>`:''}</div></article>`).join('')||'<div class="hr-empty">这个状态下没有文章。</div>'}</section><p class="hr-demo-note">本地演示中的身份切换仅用于展示界面权限；生产环境须由服务端登录身份和组织目录授权。</p>`;
    if(hrTab==='manage'&&hrDemoRole!=='hr_admin')return `${heading}<section class="hr-empty-state"><span>◈</span><h2>HR 内容管理</h2><p>切换到“HR 内容管理员”演示身份查看文章维护与审核队列。此身份选择只用于本地演示。</p></section>`;
    if(hrTab==='quality'&&hrDemoRole==='hr_admin'){
      const quality=hrQuality||{articles:{total:hrKnowledgeArticles.length,published:published.length,draft:0,paused:0},feedback:{total:0,helpful:0,unresolved:0,helpfulRate:null},consultations:{total:hrConsultations.length,open:openConsultations.length},recentFeedback:[],recentConsultations:[]};
      const visibleConsultations=hrConsultations.filter((item)=>hrConsultationFilter==='全部'||(hrConsultationFilter==='未结案'?['待处理','处理中','待补充'].includes(item.status):item.status===hrConsultationFilter));
      return `${heading}<section class="hr-quality-kpis"><article><span>已发布文章</span><b>${quality.articles?.published??published.length}</b><small>仅已发布且有效版本参与问答</small></article><article><span>待审核内容</span><b>${quality.articles?.draft??0}</b><small>草稿与新版本审核队列</small></article><article><span>未解决反馈</span><b>${quality.feedback?.unresolved??0}</b><small>可转成知识补充任务</small></article><article><span>待处理咨询</span><b>${quality.consultations?.open??openConsultations.length}</b><small>员工主动确认提交</small></article></section><section class="hr-quality-grid"><article class="hr-quality-panel"><div class="hr-panel-heading"><div><h2>员工问题与反馈</h2><p>反馈不自动改写或发布制度</p></div><span>${quality.feedback?.total??0} 条</span></div>${(quality.recentFeedback||[]).map((item)=>renderHrFeedbackRow(item)).join('')||'<div class="hr-empty">还没有员工反馈。</div>'}</article><article class="hr-quality-panel"><div class="hr-panel-heading"><div><h2>HR 咨询待办</h2><p>受理、分派、回复并记录处理时间线</p></div><span>${hrConsultations.length} 条</span></div><div class="hr-filter-row">${['未结案','全部','待处理','处理中','待补充','已回复','已关闭'].map((status)=>`<button class="${hrConsultationFilter===status?'active':''}" data-hr-consultation-filter="${status}">${status}</button>`).join('')}</div>${visibleConsultations.map((item)=>renderHrConsultationRow(item,{admin:true})).join('')||'<div class="hr-empty">当前筛选下没有咨询待办。</div>'}</article></section><div class="hr-quality-foot">统计更新时间：${escapeHtml((quality.updatedAt||'').slice(0,16).replace('T',' ')||'刚刚')} · 本地演示数据</div>`;
    }
    const results=hrSearchResult?.matches||[];
    let resultPanel=!hrSearchResult?'':results.length?`<section class="hr-answer-panel"><div class="hr-answer-banner"><span>✦</span><div><b>找到 ${results.length} 条可引用依据</b><small>${escapeHtml(hrSearchResult.confidence||'检索结果')} · 仅展示已发布且当前有效的 HR 内容</small></div></div><p class="hr-answer-disclaimer">以下为知识原文相关段落摘录，供你核对制度依据；${hrSearchResult.modelStatus==='已连接'?'模型仅按这些原文整理答案，请核对引用。':'当前仅使用本地关键词检索。'}</p><div class="hr-citation-list">${results.map((item,index)=>`<article class="hr-citation-card"><div class="hr-citation-heading"><span>${String(index+1).padStart(2,'0')}</span><div><b>${escapeHtml(item.title)}</b><small>${escapeHtml(item.section||item.category||'知识段落')} · v${item.version||1} · ${escapeHtml(item.source||'天枢 HR 知识库')}</small></div><button class="text-button" data-action="hr-article-read" data-id="${escapeHtml(item.id)}">查看原文</button></div><p>${escapeHtml(item.snippet||'打开文章查看原文内容。')}</p><small class="hr-citation-date">适用范围：${escapeHtml(item.effectiveFrom||'当前版本')} ${item.effectiveTo?`至 ${escapeHtml(item.effectiveTo)}`:''} · 更新于 ${escapeHtml((item.updatedAt||'').slice(0,10)||'—')}</small></article>`).join('')}</div><div class="hr-answer-feedback"><span>这次检索对你有帮助吗？</span><button class="secondary-button" data-action="hr-feedback" data-kind="helpful" data-id="${escapeHtml(results[0]?.id||'')}">有帮助</button><button class="secondary-button" data-action="hr-feedback" data-kind="outdated" data-id="${escapeHtml(results[0]?.id||'')}">内容过期</button><button class="secondary-button" data-action="hr-feedback" data-kind="citation_mismatch" data-id="${escapeHtml(results[0]?.id||'')}">引用不符</button><button class="secondary-button" data-action="hr-open-consultation">仍需帮助，联系 HR</button></div></section>`:`<section class="hr-answer-panel no-match"><div class="hr-answer-banner"><span>?</span><div><b>没有找到可靠的 HR 制度依据</b><small>请勿把推测当作正式政策</small></div></div><p>可以换一种说法搜索，或将问题交给 HR 人员核实。提交前你可以检查并确认要共享的内容。</p><button class="primary-button" data-action="hr-open-consultation">联系 HR 核实</button></section>`;
    if(hrSearchResult?.answer)resultPanel=resultPanel.replace("<div class=\"hr-answer-feedback\">", "<div class=\"hr-generated-answer\"><b>模型参考回答</b><p>"+escapeHtml(hrSearchResult.answer)+"</p><small>仅供参考，请对照下方原文及引用核对。</small></div><div class=\"hr-answer-feedback\">");
    const submissionsPanel=`<section class="hr-my-consultations"><div class="hr-panel-heading"><div><h2>我的资料提交</h2><p>员工整理的资料先由 HR 核对；审核通过后才会进入问答检索。</p></div><button class="text-button" data-action="hr-refresh">刷新</button></div>${hrMySubmissions.map((item)=>`<article class="hr-my-submission"><div><b>${escapeHtml(item.title)}</b><small>${escapeHtml(item.category||'待 HR 分类')} · ${escapeHtml(item.sourcePath||'手动整理')} · 提交于 ${escapeHtml((item.submittedAt||item.createdAt||'').slice(0,16).replace('T',' '))}</small></div>${tag(item.status,hrStatusTone(item.status))}</article>`).join('')||'<div class="hr-empty">还没有提交整理资料。</div>'}</section>`;
    return `${heading}<section class="hr-assistant-hero"><div class="hr-assistant-copy"><span class="hr-assistant-symbol">✦</span><div><h2>你好，我是 HR 助手</h2><p>查询制度、办理流程和常见问题；回答会标明知识来源与版本。</p></div></div><div class="hr-search-control"><textarea id="hr-knowledge-query" class="form-textarea" placeholder="例如：员工制度在哪里查看？或者描述你需要核实的 HR 问题。">${escapeHtml(hrQuery)}</textarea><button class="primary-button" data-action="hr-knowledge-search">搜索 HR 知识　⌕</button></div><div class="hr-query-examples"><span>试试这些问题</span>${['如何确认制度是否最新？','没有找到适用政策怎么办？','哪些情况需要联系 HR？'].map((text)=>`<button data-action="hr-query-preset" data-value="${text}">${text}</button>`).join('')}</div></section><section class="hr-assistant-stats"><article><span>可用于问答</span><b>${published.length}</b><small>已发布且处于有效期的文章</small></article><article><span>我的 HR 咨询</span><b>${hrConsultations.length}</b><small>${openConsultations.length} 条待回复</small></article><article><span>内容状态</span><b>${hrDemoRole==='hr_admin'?'管理视图':'员工视图'}</b><small>数据与权限范围按演示身份显示</small></article></section>${resultPanel}${submissionsPanel}<section class="hr-my-consultations"><div class="hr-panel-heading"><div><h2>我的 HR 咨询</h2><p>仅显示当前演示员工提交的问题</p></div><button class="text-button" data-action="hr-refresh">刷新</button></div>${hrConsultations.map((item)=>renderHrConsultationRow(item)).join('')||'<div class="hr-empty">还没有提交 HR 咨询。</div>'}</section><p class="hr-demo-note">本地演示内容不代表正式 HR 制度；正式使用需经 HR 审核并接入企业身份和知识源。涉及个人审批的事项请走企业正式流程。</p>`;
  }
  function renderEnterpriseKnowledge() {
    if (!knowledgeArticles.length) knowledgeArticles = storage.read('knowledgeArticles', []);
    const categories=['全部',...new Set(knowledgeArticles.map((article)=>article.category||'未分类'))];
    const filtered=knowledgeArticles.filter((article)=>(knowledgeCategory==='全部'||article.category===knowledgeCategory)&&(!knowledgeQuery||(knowledgeMatches.length?knowledgeMatches.some((match)=>match.id===article.id):[article.title,article.summary,article.category,...(article.tags||[])].some((value)=>String(value||'').toLocaleLowerCase().includes(knowledgeQuery.toLocaleLowerCase())))));
    const selected=knowledgeArticles.find((article)=>article.id===knowledgeSelectedId)||filtered[0]||knowledgeArticles[0];
    if(selected&&knowledgeSelectedId!==selected.id)knowledgeSelectedId=selected.id;
    const sources=knowledgeSources.length?knowledgeSources:[{id:'source-internal',provider:'internal',name:'天枢企业知识库',status:'已就绪',description:'连接服务后可使用完整知识来源管理。'}];
    const sourceIcon={internal:'✦',obsidian:'◈',feishu:'飞',ima:'i'};
    const sourceName={internal:'天枢知识库',obsidian:'Obsidian',feishu:'飞书',ima:'腾讯 ima'};
    const statusTone=(status)=>status==='已就绪'||status==='已导入'?'green':status==='待授权'?'amber':'';
    const resultPanel=knowledgeMatches.length||knowledgeQuery&&knowledgeMatches.length===0?`<section class="kb-answer-panel ${knowledgeMatches.length?'':'empty'}"><div class="kb-answer-head"><span class="kb-answer-mark">✦</span><div><b>${knowledgeMatches.length?'知识库检索结果':'没有找到直接匹配'}</b><small>“${escapeHtml(knowledgeQuery)}” · 本地知识库检索</small></div><button class="icon-button tiny" data-action="knowledge-clear-search" aria-label="关闭">×</button></div><p>${knowledgeMatches.length?'以下话术摘录自对应文章，使用前请核对客户场景、日期和业务口径。':'试试更短的关键词，或先从 Obsidian 导入 Markdown 文档。'}</p><div class="kb-result-list">${knowledgeMatches.map((match,index)=>`<button class="kb-result" data-action="knowledge-open" data-id="${escapeHtml(match.id)}"><span class="kb-result-rank">${String(index+1).padStart(2,'0')}</span><span><b>${escapeHtml(match.title)}</b><small>${escapeHtml(match.snippet||match.summary||'')}</small></span><i>${escapeHtml(match.source||'天枢知识库')}</i></button>`).join('')}</div></section>`:'';
    return `${pageHeading('企业知识库','沉淀业务规范与客户沟通话术，按关联关系浏览并检索原文。',`<button class="secondary-button" data-action="hr-workspace-open">HR 助手</button><button class="secondary-button" data-action="knowledge-import">⇧ 导入 Markdown</button><button class="secondary-button" data-action="knowledge-source-add">＋ 外部知识源</button><button class="primary-button" data-action="knowledge-new">＋ 新建文章</button>`)}
      <div class="kb-overview-strip"><div><span class="kb-overview-icon">⌕</span><span><b>${knowledgeArticles.length}</b><small>篇知识文章</small></span></div><div><span class="kb-overview-icon violet">✳</span><span><b>${categories.length-1}</b><small>个业务主题</small></span></div><div><span class="kb-overview-icon green">↗</span><span><b>${sources.length}</b><small>个知识来源</small></span></div><div class="kb-overview-note"><span class="status-dot"></span> 内部知识可检索　·　外部来源按授权状态接入</div></div>
      <section class="kb-search-card"><div class="kb-search-intro"><span class="kb-search-spark">✦</span><div><b>客户话术与知识检索</b><small>输入客户问题、业务关键词或你要表达的意思</small></div></div><div class="kb-search-control"><input id="knowledge-q" class="form-input" value="${escapeHtml(knowledgeQuery)}" placeholder="例如：客户只允许周六施工，怎么确认进场信息？" /><button class="primary-button" data-action="knowledge-search">检索知识　⌕</button></div><div class="kb-search-hints"><span>常用检索</span>${['开网进场确认','网络故障首次回复','工单退回补充'].map((text)=>`<button data-action="knowledge-query-preset" data-value="${text}">${text}</button>`).join('')}</div></section>
      ${resultPanel}
      <div class="kb-workspace"><aside class="kb-categories card"><div class="kb-panel-heading"><div><b>知识分类</b><small>按业务主题筛选</small></div><span class="kb-count">${knowledgeArticles.length}</span></div><div class="kb-category-list">${categories.map((category,index)=>`<button class="kb-category-button ${knowledgeCategory===category?'active':''}" data-kb-category="${escapeHtml(category)}"><span class="kb-category-mark c${index%5}">${category==='全部'?'✦':escapeHtml(category.slice(0,1))}</span><span>${escapeHtml(category)}</span><i>${category==='全部'?knowledgeArticles.length:knowledgeArticles.filter((item)=>item.category===category).length}</i></button>`).join('')}</div><div class="kb-side-divider"></div><button class="kb-source-toggle" data-action="knowledge-sources-toggle"><span>知识来源</span><span>${knowledgeSourcesOpen?'⌄':'›'}</span></button>${knowledgeSourcesOpen?`<div class="kb-mini-sources">${sources.map((source)=>`<div class="kb-mini-source"><span class="kb-source-icon ${escapeHtml(source.provider)}">${sourceIcon[source.provider]||'◇'}</span><span><b>${escapeHtml(source.name)}</b><small>${escapeHtml(source.status)}</small></span><i class="kb-source-status ${statusTone(source.status)}"></i></div>`).join('')}<button class="kb-manage-sources" data-action="knowledge-source-add">管理 / 添加来源　＋</button></div>`:''}</aside>
        <section class="kb-graph-panel card"><div class="kb-panel-heading"><div><b>知识星链图</b><small>点击主题筛选；点击文章节点查看 Markdown 原文</small></div><div class="kb-graph-tools"><span><i class="kb-legend-topic"></i>主题</span><span><i class="kb-legend-article"></i>文章</span><button class="icon-button tiny" data-action="knowledge-graph-fit" title="重置视图">⟳</button></div></div><div class="kb-graph-canvas">${knowledgeGraph(filtered)}</div><div class="kb-graph-foot"><span>显示 ${filtered.length} / ${knowledgeArticles.length} 篇文章</span><span>关系：文章 → 业务主题</span></div></section>
        <aside class="kb-reader card">${selected?`<div class="kb-reader-top"><span class="kb-reader-kicker">MARKDOWN ARTICLE</span><div class="kb-reader-actions"><button class="icon-button tiny" data-action="knowledge-copy" title="复制原文">⧉</button><button class="icon-button tiny" data-action="knowledge-edit" data-id="${escapeHtml(selected.id)}" title="编辑文章">✎</button><button class="icon-button tiny" data-action="knowledge-delete" data-id="${escapeHtml(selected.id)}" title="删除文章">⋯</button></div></div><div class="kb-reader-category">${escapeHtml(selected.category||'未分类')}</div><h2 class="kb-reader-title">${escapeHtml(selected.title)}</h2><p class="kb-reader-summary">${escapeHtml(selected.summary||'暂无摘要')}</p><div class="kb-reader-meta"><span>${escapeHtml(selected.source||'天枢企业知识库')}</span><span>更新于 ${escapeHtml((selected.updatedAt||'').slice(0,10)||'刚刚')}</span></div><div class="kb-reader-tags">${(selected.tags||[]).map((item)=>`<span>${escapeHtml(item)}</span>`).join('')}</div><div class="kb-markdown-content">${markdownToHtml(selected.content||'')}</div><div class="kb-citation"><b>来源与引用</b><small>${escapeHtml(selected.source||'天枢企业知识库')}${selected.sourcePath?` · ${escapeHtml(selected.sourcePath)}`:''}</small><span>检索回答会附带这篇原文，便于复核业务口径。</span></div>`:`<div class="kb-reader-empty"><span>▤</span><b>选择一篇知识文章</b><small>点击星链图节点，查看 Markdown 原文。</small></div>`}</aside></div>
      <section class="kb-source-section"><div class="kb-source-section-head"><div><h2>知识来源</h2><p>统一管理内部文章和外部平台，连接状态透明展示。</p></div><button class="secondary-button" data-action="knowledge-source-add">配置知识源</button></div><div class="kb-source-grid">${sources.map((source)=>`<article class="kb-source-card"><div class="kb-source-card-head"><span class="kb-source-icon large ${escapeHtml(source.provider)}">${sourceIcon[source.provider]||'◇'}</span><span class="kb-source-status-pill ${statusTone(source.status)}"><i></i>${escapeHtml(source.status)}</span></div><b>${escapeHtml(source.name)}</b><p>${escapeHtml(source.description||'')}</p><div class="kb-source-card-foot"><span>${sourceName[source.provider]||'外部来源'}</span><button data-action="knowledge-source-config" data-id="${escapeHtml(source.id)}">${source.provider==='internal'?'查看':'配置'}　→</button></div></article>`).join('')}</div><div class="kb-integration-note"><b>外部平台说明</b><span>Obsidian 支持选择 Vault 中的 Markdown 文件导入。飞书与腾讯 ima 先保存来源信息和空间地址；实时同步、权限校验及内容回写需要对应平台授权和连接服务部署完成后启用。</span></div></section>`;
  }
  async function runKnowledgeSearch(query) {
    knowledgeQuery=String(query||'').trim();
    if(!knowledgeQuery){toast('请输入关键词或客户问题。');return;}
    knowledgeCategory='全部';
    try {
      const result=location.protocol==='file:'?null:await apiRequest('/api/knowledge/search',{method:'POST',body:{query:knowledgeQuery}});
      if(result)knowledgeMatches=result.matches||[];
      else knowledgeMatches=knowledgeArticles.filter((article)=>[article.title,article.content,article.category,...(article.tags||[])].some((value)=>String(value||'').includes(knowledgeQuery))).map((article)=>({id:article.id,title:article.title,category:article.category,source:article.source,snippet:article.summary}));
      knowledgeSelectedId=knowledgeMatches[0]?.id||knowledgeSelectedId;
      render();
      if(!knowledgeMatches.length)toast('知识库中没有找到直接匹配内容。');
    }catch(error){toast(error.message);}
  }
  async function runHrKnowledgeSearch(query) {
    hrQuery=String(query||'').trim();hrSearchResult=null;
    if(!hrQuery){toast('请描述你要查询的 HR 问题。');return;}
    try{hrSearchResult=await apiRequest('/api/hr/knowledge/answer',{method:'POST',body:{query:hrQuery}});render();}
    catch(error){toast(`HR 知识检索失败：${error.message}`);}
  }
  function openHrArticleRead(id) {
    const article=hrKnowledgeArticles.find((item)=>item.id===id);
    if(!article){toast('文章当前不可访问，可能已被暂停或权限范围已变更。');return;}
    const revisions=(article.revisions||[]).map((revision)=>`<div class="hr-revision-row"><b>v${revision.version||'—'} · ${escapeHtml(revision.status||'历史版本')}</b><small>${escapeHtml((revision.updatedAt||revision.archivedAt||'').slice(0,16).replace('T',' '))}</small><p>${escapeHtml(revision.title||'')}</p></div>`).join('');
    openModal(article.title,`<div class="hr-article-preview-meta">${tag(article.status,hrStatusTone(article.status))} ${tag(`v${article.version||1}`,'blue')} ${tag(article.audience||'全员','')}</div><p class="hr-article-preview-summary">${escapeHtml(article.summary||'')}</p><div class="hr-article-meta"><span>来源：${escapeHtml(article.source||'天枢 HR 知识库')}</span><span>责任人：${escapeHtml(article.owner||'未指定')}</span><span>生效：${escapeHtml(article.effectiveFrom||'未设置')} ${article.effectiveTo?`至 ${escapeHtml(article.effectiveTo)}`:''}</span></div><div class="hr-article-preview-content">${markdownToHtml(article.content||'')}</div>${revisions?`<details class="hr-revisions"><summary>历史修订记录</summary>${revisions}</details>`:''}<p class="hr-demo-note">${article.demo?'演示资料，不代表正式 HR 政策。':'请结合适用范围和生效时间核对原文。'}</p>`,{footer:`<button class="secondary-button" data-action="close-modal">关闭</button>${hrDemoRole==='hr_admin'?`<button class="primary-button" data-action="hr-article-edit" data-id="${escapeHtml(article.id)}">编辑文章</button>`:''}`});
  }
  function openHrArticleEditor(id='') {
    const article=hrKnowledgeArticles.find((item)=>item.id===id);
    const tags=(article?.tags||[]).join('，');
    openModal(article?'编辑 HR 知识':'新建 HR 知识',`<div class="hr-editor-form"><div class="hr-editor-notice"><b>知识发布前需要人工审核</b><span>内容变更会生成新版本；已发布文章修改后会转为“待审核”，旧版本保留供追溯。</span></div><label>文章标题<input class="form-input" id="hr-editor-title" value="${escapeHtml(article?.title||'')}" placeholder="例如：员工制度查询流程" /></label><div class="hr-editor-two"><label>分类<input class="form-input" id="hr-editor-category" value="${escapeHtml(article?.category||'HR 制度')}" placeholder="假勤制度 / 福利说明" /></label><label>适用范围<select class="form-select" id="hr-editor-audience"><option value="全员" ${article?.audience!=='HR 管理人员'?'selected':''}>全员</option><option value="HR 管理人员" ${article?.audience==='HR 管理人员'?'selected':''}>HR 管理人员</option></select></label></div><label>标签<input class="form-input" id="hr-editor-tags" value="${escapeHtml(tags)}" placeholder="制度查询、员工流程" /></label><label>摘要<input class="form-input" id="hr-editor-summary" value="${escapeHtml(article?.summary||'')}" placeholder="说明适用范围和主要内容" /></label><div class="hr-editor-two"><label>生效日期<input class="form-input" id="hr-editor-from" type="date" value="${escapeHtml(article?.effectiveFrom||'')}" /></label><label>失效日期（可选）<input class="form-input" id="hr-editor-to" type="date" value="${escapeHtml(article?.effectiveTo||'')}" /></label></div><label>责任人<input class="form-input" id="hr-editor-owner" value="${escapeHtml(article?.owner||'HR 内容组（演示）')}" /></label><label>来源/制度文件<input class="form-input" id="hr-editor-source" value="${escapeHtml(article?.source||'天枢 HR 知识库')}" /></label><label>Markdown 正文<textarea class="form-textarea hr-editor-content" id="hr-editor-content" placeholder="# 制度标题\n\n请粘贴已核实的制度内容，并标注适用人群、生效日期和原文来源。">${escapeHtml(article?.content||'')}</textarea></label></div>`,{footer:`<button class="secondary-button" data-action="close-modal">取消</button><button class="primary-button" data-action="hr-article-save" data-id="${escapeHtml(id)}">保存为草稿</button>`});
  }
  function openHrKnowledgeGapDraft(query,feedbackId) {
    hrDraftFromFeedbackId=feedbackId||'';
    openHrArticleEditor();
    const cleanQuery=String(query||'').trim();
    const title=`待补充：${cleanQuery.slice(0,56)||'HR 知识问题'}`;
    $('#hr-editor-title').value=title;
    $('#hr-editor-category').value='HR 知识补充';
    $('#hr-editor-tags').value='知识缺口，员工反馈';
    $('#hr-editor-summary').value=`根据员工反馈整理，待 HR 核对正式制度原文与适用范围。`;
    $('#hr-editor-content').value=`# ${title}\n\n## 员工问题\n${cleanQuery||'（请补充问题描述）'}\n\n## 经审核的制度依据\n\n请粘贴正式制度原文，并注明适用人员、生效日期、责任部门和来源文件。保存后需要经过 HR 审核才能用于员工问答。`;
  }
  async function saveHrArticle(id='') {
    const body={title:$('#hr-editor-title')?.value.trim(),category:$('#hr-editor-category')?.value.trim()||'HR 制度',audience:$('#hr-editor-audience')?.value||'全员',tags:($('#hr-editor-tags')?.value||'').split(/[，,]/).map((tag)=>tag.trim()).filter(Boolean),summary:$('#hr-editor-summary')?.value.trim(),effectiveFrom:$('#hr-editor-from')?.value||'',effectiveTo:$('#hr-editor-to')?.value||'',owner:$('#hr-editor-owner')?.value.trim(),source:$('#hr-editor-source')?.value.trim(),content:$('#hr-editor-content')?.value||'',sourceFeedbackId:id?'':hrDraftFromFeedbackId};
    if(!body.title||!body.content.trim()){toast('请填写文章标题和正文。');return;}
    if(body.effectiveTo&&body.effectiveFrom&&body.effectiveTo<body.effectiveFrom){toast('失效日期不能早于生效日期。');return;}
    try{const saved=await apiRequest(id?`/api/hr/knowledge/articles/${encodeURIComponent(id)}`:'/api/hr/knowledge/articles',{method:id?'PUT':'POST',body});closeModal();hrDraftFromFeedbackId='';hrTab='manage';hrArticleStatusFilter='全部';await refreshHrData();render();toast(saved.status==='待审核'?'新版本已保存，等待审核。':'HR 知识已保存为草稿。');}
    catch(error){toast(`保存失败：${error.message}`);}
  }
  function confirmHrArticleStatus(id,action) {
    const article=hrKnowledgeArticles.find((item)=>item.id===id);if(!article)return;
    const labels={publish:'发布',pause:'暂停',archive:'归档',submit:'提交审核'};
    const missing=action==='publish'?['title','content','category','source','owner','effectiveFrom'].filter((key)=>!String(article[key]||'').trim()).map((key)=>({title:'标题',content:'正文',category:'分类',source:'来源',owner:'责任人',effectiveFrom:'生效日期'}[key])):[];
    const invalidRange=article.effectiveTo&&article.effectiveFrom&&article.effectiveTo<article.effectiveFrom;
    const blocked=missing.length||invalidRange;
    openModal(`${labels[action]||'更新'} HR 知识`, `<p class="summary-copy">${action==='publish'?'确认审核并发布这篇文章？发布后员工问答会开始检索当前有效版本。':action==='pause'?'暂停后员工问答将不再使用此文章。':action==='archive'?'归档后文章保留历史记录，但不再参与检索。':'确认将文章提交审核？'}</p>${blocked?`<div class="hr-editor-notice"><b>暂不能发布</b><span>${missing.length?`请补充：${missing.join('、')}。`:''}${invalidRange?'失效日期不能早于生效日期。':''}编辑文章后再提交发布。</span></div>`:''}${action==='publish'&&!blocked?`<label class="hr-review-note">审核意见（可选）<textarea class="form-textarea" id="hr-article-review-note" placeholder="记录核对范围、生效日期或审核备注"></textarea></label>`:''}<p class="tiny-muted">${escapeHtml(article.title)} · v${article.version||1}</p>`,{small:true,footer:`<button class="secondary-button" data-action="close-modal">取消</button>${blocked?`<button class="primary-button" data-action="hr-article-edit" data-id="${escapeHtml(id)}">编辑文章</button>`:`<button class="primary-button" data-action="hr-article-status-confirm" data-id="${escapeHtml(id)}" data-next="${escapeHtml(action)}">确认${labels[action]||'更新'}</button>`}`});
  }
  async function updateHrArticleStatus(id,action) {
    try{await apiRequest(`/api/hr/knowledge/articles/${encodeURIComponent(id)}/status`,{method:'POST',body:{action,note:$('#hr-article-review-note')?.value.trim()||''}});closeModal();await refreshHrData();render();toast('HR 知识状态已更新。');}
    catch(error){toast(`状态更新失败：${error.message}`);}
  }
  function openHrConsultation() {
    if(!hrQuery.trim()){toast('请先描述需要 HR 核实的问题。');return;}
    const matches=hrSearchResult?.matches||[];
    openModal('提交 HR 咨询',`<div class="hr-consultation-form"><div class="hr-editor-notice"><b>请检查将共享给 HR 的内容</b><span>默认只提交当前问题和你勾选的文章标题/版本，不附带整段会话历史，也不自动提交正式人事申请。</span></div><label>需要核实的问题<textarea class="form-textarea" id="hr-consultation-question">${escapeHtml(hrQuery)}</textarea></label>${matches.length?`<fieldset class="hr-citation-share"><legend>可选的引用上下文</legend>${matches.map((item,index)=>`<label><input type="checkbox" value="${escapeHtml(item.id)}" ${index===0?'checked':''} />《${escapeHtml(item.title)}》· v${item.version||1}</label>`).join('')}</fieldset>`:'<p class="tiny-muted">本次没有匹配到已发布文章，将只提交你输入的问题。</p>'}<p class="hr-demo-note">咨询内容保存在本地演示数据中；不要填写身份证号、薪酬明细或其他不必要的敏感信息。</p></div>`,{footer:`<button class="secondary-button" data-action="close-modal">取消</button><button class="primary-button" data-action="hr-consultation-submit">确认提交</button>`});
  }
  async function submitHrConsultation() {
    const question=$('#hr-consultation-question')?.value.trim()||'';if(!question){toast('请填写要核实的问题。');return;}
    const articleIds=$$('#modal-root .hr-citation-share input:checked').map((input)=>input.value);
    try{await apiRequest('/api/hr/consultations',{method:'POST',body:{question,articleIds}});closeModal();await refreshHrData();render();toast('已提交 HR 咨询，后续可在“我的 HR 咨询”查看回复。');}
    catch(error){toast(`提交失败：${error.message}`);}
  }
  async function saveHrFeedback(kind,id='') {
    try{await apiRequest('/api/hr/knowledge/feedback',{method:'POST',body:{kind,articleId:id,query:hrQuery}});toast(kind==='helpful'?'已记录反馈，谢谢。':'已记录问题反馈。');await refreshHrData();render();}
    catch(error){toast(`反馈未保存：${error.message}`);}
  }
  function openHrContributionEditor() {
    openModal('提交 HR 整理资料',`<div class="hr-consultation-form"><div class="hr-editor-notice"><b>提交后由 HR 审核</b><span>员工提交内容只进入待审核队列，不会直接用于问答。请尽量附上制度名称、来源和生效时间；不要提交个人档案、薪酬明细等敏感信息。</span></div><label>资料标题<input class="form-input" id="hr-contribution-title" placeholder="例如：员工考勤制度 FAQ 整理" /></label><div class="hr-editor-two"><label>业务分类<select class="form-select" id="hr-contribution-category">${['待 HR 分类','干部管理','员工管理','薪酬分配','考核激励','福利假勤','办事流程','其他'].map((value)=>`<option value="${value}">${value}</option>`).join('')}</select></label><label>制度生效日期（知道时填写）<input class="form-input" id="hr-contribution-effective" type="date" /></label></div><label>原始来源或文件名<input class="form-input" id="hr-contribution-source" placeholder="制度标题、文件名、内部链接名称等" /></label><label>整理后的内容<textarea class="form-textarea hr-editor-content" id="hr-contribution-content" placeholder="# 制度/问题标题\n\n请粘贴经过整理的内容，并尽量保留条款编号、适用对象、办理条件和原始来源。"></textarea></label><p class="hr-demo-note">提交内容会保存在本地演示数据库，并与当前演示员工身份关联。</p></div>`,{footer:`<button class="secondary-button" data-action="close-modal">取消</button><button class="primary-button" data-action="hr-contribution-submit">提交给 HR 审核</button>`});
  }
  async function submitHrContribution() {
    const title=$('#hr-contribution-title')?.value.trim()||'',content=$('#hr-contribution-content')?.value||'';
    if(!title||!content.trim()){toast('请填写资料标题和整理内容。');return;}
    try{
      await apiRequest('/api/hr/knowledge/submissions',{method:'POST',body:{title,content,category:$('#hr-contribution-category')?.value||'待 HR 分类',effectiveFrom:$('#hr-contribution-effective')?.value||'',sourcePath:$('#hr-contribution-source')?.value.trim()||'员工手动整理'}});
      closeModal();await refreshHrData();render();toast('资料已提交，等待 HR 核对和发布。');
    }catch(error){toast(`提交失败：${error.message}`);}
  }
  function openHrConsultationReply(id) {
    const item=hrConsultations.find((consultation)=>consultation.id===id);if(!item)return;
    openModal('处理 HR 咨询',`<div class="hr-consultation-form"><div class="hr-consultation-question"><b>${escapeHtml(item.question)}</b><small>${escapeHtml(item.id)} · 创建于 ${(item.createdAt||'').slice(0,16).replace('T',' ')}</small></div>${item.citedArticles?.length?`<div class="hr-editor-notice"><b>员工勾选的引用</b><span>${item.citedArticles.map((article)=>`《${escapeHtml(article.title)}》· v${article.version}`).join('、')}</span></div>`:''}<div class="hr-editor-two"><label>处理状态<select class="form-select" id="hr-consultation-status">${['待处理','处理中','待补充','已回复','已关闭'].map((status)=>`<option value="${status}" ${item.status===status?'selected':''}>${status}</option>`).join('')}</select></label><label>问题分类<select class="form-select" id="hr-consultation-category">${['制度咨询','假勤福利','薪酬社保','证明办理','流程指引','知识缺口','其他'].map((category)=>`<option value="${category}" ${(item.category||'制度咨询')===category?'selected':''}>${category}</option>`).join('')}</select></label></div><label>负责人<input class="form-input" id="hr-consultation-assignee" value="${escapeHtml(item.assignee||'')}" placeholder="填写 HR 处理人" /></label><label>给员工的回复<textarea class="form-textarea" id="hr-consultation-reply" placeholder="填写核实结果、适用范围或需要员工补充的信息。标记为‘已回复’时必须填写。">${escapeHtml(item.reply||'')}</textarea></label><p class="hr-demo-note">处理状态、负责人和回复会记录到咨询时间线；若需新增制度，请另建知识草稿并走审核发布。</p></div>`,{footer:`<button class="secondary-button" data-action="hr-consultation-details" data-id="${escapeHtml(id)}">查看时间线</button><button class="secondary-button" data-action="close-modal">取消</button><button class="primary-button" data-action="hr-consultation-reply-save" data-id="${escapeHtml(id)}">保存处理</button>`});
  }
  function openHrConsultationDetails(id) {
    const item=hrConsultations.find((consultation)=>consultation.id===id);if(!item)return;
    const events=(item.events||[]).slice().reverse();
    openModal('HR 咨询处理记录',`<div class="hr-consultation-form"><div class="hr-consultation-question"><b>${escapeHtml(item.question)}</b><small>${escapeHtml(item.id)} · ${escapeHtml(item.category||'制度咨询')} · ${escapeHtml(item.status)}</small></div><div class="hr-consultation-timeline">${events.map((event)=>`<article><i></i><div><b>${escapeHtml(event.detail||event.type||'状态更新')}</b><small>${escapeHtml(event.actor||'系统')} · ${escapeHtml((event.at||'').slice(0,16).replace('T',' '))}</small></div></article>`).join('')||'<p class="hr-empty">暂无处理记录。</p>'}</div>${item.reply?`<div class="hr-editor-notice"><b>最近回复</b><span>${escapeHtml(item.reply)}</span></div>`:''}</div>`,{footer:`<button class="secondary-button" data-action="close-modal">关闭</button>${hrDemoRole==='hr_admin'&&!['已关闭'].includes(item.status)?`<button class="primary-button" data-action="hr-consultation-reply" data-id="${escapeHtml(id)}">继续处理</button>`:''}`});
  }
  async function saveHrConsultationReply(id) {
    const reply=$('#hr-consultation-reply')?.value.trim()||'',status=$('#hr-consultation-status')?.value||'处理中';
    if(status==='已回复'&&!reply){toast('标记为已回复前请填写答复内容。');return;}
    try{await apiRequest(`/api/hr/consultations/${encodeURIComponent(id)}`,{method:'PATCH',body:{reply,status,category:$('#hr-consultation-category')?.value||'制度咨询',assignee:$('#hr-consultation-assignee')?.value.trim()||''}});closeModal();await refreshHrData();render();toast('咨询处理记录已保存。');}
    catch(error){toast(`处理记录未保存：${error.message}`);}
  }
  async function setHrConsultationStatus(id,status) {
    try{await apiRequest(`/api/hr/consultations/${encodeURIComponent(id)}`,{method:'PATCH',body:{status}});await refreshHrData();render();toast(`咨询已更新为“${status}”。`);}
    catch(error){toast(`状态更新失败：${error.message}`);}
  }
  function openKnowledgeEditor(id='') {
    const article=knowledgeArticles.find((item)=>item.id===id);
    const tags=(article?.tags||[]).join('，');
    openModal(article?'编辑知识文章':'新建知识文章',`<div class="kb-editor-form"><label>文章标题<input class="form-input" id="kb-editor-title" value="${escapeHtml(article?.title||'')}" placeholder="例如：政企新址开网确认清单" /></label><div class="kb-editor-row"><label>业务分类<input class="form-input" id="kb-editor-category" value="${escapeHtml(article?.category||'客户服务')}" placeholder="客户服务" /></label><label>标签（用逗号分隔）<input class="form-input" id="kb-editor-tags" value="${escapeHtml(tags)}" placeholder="客户话术、进场确认" /></label></div><label>摘要<input class="form-input" id="kb-editor-summary" value="${escapeHtml(article?.summary||'')}" placeholder="简要说明文章适用场景" /></label><label>Markdown 正文<textarea class="form-textarea kb-editor-markdown" id="kb-editor-content" placeholder="# 标题\n\n输入业务规范、客户话术和注意事项">${escapeHtml(article?.content||'')}</textarea></label><p class="kb-editor-hint">支持标题、段落、引用、列表、粗体和行内代码。内容保存在当前天枢服务的数据文件中。</p></div>`,{footer:`<button class="secondary-button" data-action="close-modal">取消</button><button class="primary-button" data-action="knowledge-save" data-id="${escapeHtml(id)}">保存文章</button>`});
  }
  function openKnowledgeSourceDialog(id='') {
    const source=knowledgeSources.find((item)=>item.id===id);
    const provider=source?.provider||'obsidian';
    openModal(source?'配置知识来源':'添加知识来源',`<div class="kb-editor-form"><label>平台类型<select class="form-select" id="kb-source-provider" ${source?'disabled':''}><option value="obsidian" ${provider==='obsidian'?'selected':''}>Obsidian Vault</option><option value="feishu" ${provider==='feishu'?'selected':''}>飞书知识库</option><option value="ima" ${provider==='ima'?'selected':''}>腾讯 ima</option></select></label><label>来源名称<input class="form-input" id="kb-source-name" value="${escapeHtml(source?.name||({obsidian:'Obsidian 知识库',feishu:'飞书知识库',ima:'腾讯 ima 知识库'}[provider]))}" /></label><label>知识空间 / Vault 标识<input class="form-input" id="kb-source-workspace" value="${escapeHtml(source?.config?.workspaceId||'')}" placeholder="空间名称、知识库 ID 或 Vault 名称" /></label><label>链接 / 本地路径<input class="form-input" id="kb-source-url" value="${escapeHtml(source?.config?.workspaceUrl||source?.config?.vaultPath||'')}" placeholder="知识空间链接；Obsidian 可填写 Vault 备注路径" /></label><div class="kb-connector-warning"><b>授权与同步状态会如实显示</b><span>${provider==='obsidian'?'可立即从本机选择 Markdown 文件导入；文件导入不等于 Vault 实时同步。':'目前先登记来源配置。平台 API 授权、内容拉取和增量同步需要部署对应连接服务后才能工作。'}</span></div></div>`,{footer:`<button class="secondary-button" data-action="close-modal">取消</button>${source?.provider!=='internal'?`<button class="secondary-button" data-action="knowledge-source-remove" data-id="${escapeHtml(id)}">移除来源</button>`:''}<button class="primary-button" data-action="knowledge-source-save" data-id="${escapeHtml(id)}">保存来源</button>`});
  }
  function renderGroupQaWorkspace(config,items,stats={}) {
    const records=items.map((record)=>`<article class="group-qa-record"><div class="group-qa-record-head"><b>${escapeHtml(record.question)}</b><span class="tag ${record.status==='知识已发布'||record.status==='已解决'?'green':record.status==='待转人工'?'amber':'blue'}">${escapeHtml(record.status)}</span></div><div class="group-qa-record-meta"><span>问题簇出现 ${Number(record.clusterCount)||1} 次</span><span>置信度 ${record.confidence?`${Math.round(record.confidence*100)}%`:'待生成'}</span><span>${record.updatedAt?relativeTime(record.updatedAt):'刚刚'}</span></div>${record.humanAnswer?`<div class="group-qa-evidence"><b>支撑人员答复（待审核素材）</b><p>${escapeHtml(record.humanAnswer)}</p></div>`:''}<label class="group-qa-answer-label">AI 回复草稿 / 审核后的答案<textarea class="form-textarea" id="group-qa-answer-${escapeHtml(record.id)}" placeholder="生成草稿后可在此修改再发布">${escapeHtml(record.finalAnswer||record.aiDraft||'')}</textarea></label>${record.sources?.length?`<div class="group-qa-sources"><b>命中依据</b>${record.sources.map((source,index)=>`<details><summary>[${index+1}] ${escapeHtml(source.title)} · ${escapeHtml(source.source||'天枢知识库')} · v${Number(source.version)||1}</summary><p>${escapeHtml(source.snippet||'该知识没有可展示的摘录。')}</p></details>`).join('')}</div>`:`<small class="tiny-muted">尚无可引用知识；请检查知识范围或转人工，避免将未核实内容发布为 FAQ。</small>`}<div class="group-qa-record-actions"><button class="secondary-button" data-action="group-qa-generate" data-id="${escapeHtml(record.id)}" data-config-id="${escapeHtml(config.id)}">${record.aiDraft?'重新生成':'生成引用式回复'}</button>${record.status!=='知识已发布'?`<button class="primary-button" data-action="group-qa-publish" data-id="${escapeHtml(record.id)}" data-config-id="${escapeHtml(config.id)}">审核并发布本群 FAQ</button>`:''}${!['待转人工','知识已发布','已解决'].includes(record.status)?`<button class="text-button" data-action="group-qa-handoff" data-id="${escapeHtml(record.id)}" data-config-id="${escapeHtml(config.id)}">转人工</button>`:''}${!['知识已发布','已解决'].includes(record.status)?`<button class="text-button" data-action="group-qa-feedback" data-id="${escapeHtml(record.id)}" data-config-id="${escapeHtml(config.id)}" data-kind="resolved">标记已解决</button>`:''}</div></article>`).join('');
    const bot=channelBots.find((item)=>item.id===config.botId);
    return `<div class="group-qa-workspace"><div class="group-qa-status-banner"><div><b>${escapeHtml(config.groupName)} · ${escapeHtml(config.botName||bot?.name||'钉钉机器人')}</b><small>群 ID：${escapeHtml(config.groupId)} · 知识范围：${config.knowledgeScope==='hr'?'HR 知识 + 本群 FAQ':config.knowledgeScope==='all'?'企业与 HR 知识 + 本群 FAQ':'企业知识 + 本群 FAQ'}</small></div><span class="tag amber">仅手动试运行 · 实时适配器未接入</span></div><div class="group-qa-stats"><div><small>录入问题</small><b>${Number(stats.totalQuestions)||0}</b></div><div><small>重复问题簇</small><b>${Number(stats.repeatedClusters)||0}</b></div><div><small>重复提问</small><b>${Number(stats.repeatedQuestions)||0}</b></div><div><small>待转人工</small><b>${Number(stats.humanQueue)||0}</b></div></div><section class="group-qa-capture"><h3>记录群内问题并生成答复草稿</h3><div class="form-field"><label>群成员问题 *</label><textarea class="form-textarea" id="group-qa-question" placeholder="粘贴或整理一条已获授权的群内问题"></textarea></div><div class="form-field"><label>支撑人员已有答复（可选）</label><textarea class="form-textarea" id="group-qa-human-answer" placeholder="作为待审核素材；发布前仍需确认知识依据"></textarea></div><div class="form-field"><label>当前线程上下文（仅本次生成，不保存）</label><input class="form-input" id="group-qa-context" placeholder="补充指代所需的上下文，不要粘贴无关敏感信息" /></div><button class="primary-button" data-action="group-qa-record" data-config-id="${escapeHtml(config.id)}">记录问题并生成回复</button><small class="tiny-muted">系统检索当前群已授权的正式知识和已审核 FAQ；草稿不会自动发送或发布。</small></section><section class="group-qa-repeat-list"><div class="group-qa-section-head"><h3>本机器人 / 本群重复问题与答疑记录</h3><span>${items.length} 条记录</span></div>${stats.topQuestions?.length?`<div class="group-qa-topics"><b>高频问题簇</b>${stats.topQuestions.map((item)=>`<span>${escapeHtml(item.question)} <em>${Number(item.count)} 次</em></span>`).join('')}</div>`:''}${records||'<div class="empty-state">当前群还没有录入答疑问题。</div>'}</section></div>`;
  }
  async function openGroupQaWorkspace(config) {
    try{
      const result=await apiRequest(`/api/group-qa/configurations/${encodeURIComponent(config.id)}/records`);
      groupQaRecords=result.items||[];config.stats=result.stats||config.stats||{};
      openModal('内部群答疑工作台',renderGroupQaWorkspace(config,groupQaRecords,result.stats||{}),{footer:`<button class="secondary-button" data-action="close-modal">关闭</button>`});
    }catch(error){toast(`无法打开答疑工作台：${error.message}`);}
  }
  async function refreshGroupQaWorkspace(configId) {
    const config=groupQaConfigurations.find((item)=>item.id===configId);if(!config)return;
    const result=await apiRequest(`/api/group-qa/configurations/${encodeURIComponent(configId)}/records`);
    groupQaRecords=result.items||[];config.stats=result.stats||{};
    openModal('内部群答疑工作台',renderGroupQaWorkspace(config,groupQaRecords,result.stats||{}),{footer:`<button class="secondary-button" data-action="close-modal">关闭</button>`});
  }
  async function captureGroupQaQuestion(configId) {
    const question=$('#group-qa-question')?.value?.trim()||'',humanAnswer=$('#group-qa-human-answer')?.value?.trim()||'',recentContext=$('#group-qa-context')?.value?.trim()||'';
    if(!question){toast('请先填写群内问题。');return;}
    try{
      const created=await apiRequest(`/api/group-qa/configurations/${encodeURIComponent(configId)}/records`,{method:'POST',body:{question,humanAnswer}});
      await apiRequest(`/api/group-qa/records/${encodeURIComponent(created.id)}/draft`,{method:'POST',body:{recentContext}});
      await refreshGroupQaWorkspace(configId);toast('已根据当前群可用知识生成回复草稿，请审核引用与内容。');
    }catch(error){
      try{await refreshGroupQaWorkspace(configId);}catch{}
      toast(`答疑处理未完成：${error.message}`);
    }
  }
  async function generateGroupQaDraft(recordId,configId) {
    const recentContext=$('#group-qa-context')?.value?.trim()||'';
    try{await apiRequest(`/api/group-qa/records/${encodeURIComponent(recordId)}/draft`,{method:'POST',body:{recentContext}});await refreshGroupQaWorkspace(configId);toast('回复草稿已更新，请检查知识来源。');}catch(error){toast(`生成回复失败：${error.message}`);}
  }
  async function publishGroupQaMemory(recordId,configId,answerOverride='') {
    const answer=answerOverride||$(`#group-qa-answer-${recordId}`)?.value?.trim()||'';
    if(!answer){toast('请补充并确认标准答案。');return;}
    try{await apiRequest(`/api/group-qa/records/${encodeURIComponent(recordId)}/review`,{method:'POST',body:{action:'publish',answer}});await refreshGroupQaWorkspace(configId);toast('已审核并发布到本群 FAQ 记忆；不会向钉钉群自动发送。');}catch(error){toast(`发布失败：${error.message}`);}
  }
  async function handoffGroupQaRecord(recordId,configId) {
    try{await apiRequest(`/api/group-qa/records/${encodeURIComponent(recordId)}/handoff`,{method:'POST',body:{}});await refreshGroupQaWorkspace(configId);toast('问题已加入人工支撑队列。');}catch(error){toast(`转人工失败：${error.message}`);}
  }
  async function feedbackGroupQaRecord(recordId,configId,kind) {
    try{await apiRequest(`/api/group-qa/records/${encodeURIComponent(recordId)}/feedback`,{method:'POST',body:{kind}});await refreshGroupQaWorkspace(configId);toast(kind==='resolved'?'已记录问题解决反馈。':'已记录仍需支撑。');}catch(error){toast(`反馈未保存：${error.message}`);}
  }
  async function loadAnalyticsPersonnel(manual=false) {
    if(location.protocol==='file:'){analyticsHrSource='离线预览：使用本地缓存，未连接平台接口';if(manual)toast('当前为离线预览，展示本地缓存的人员数据。');return;}
    if(analyticsHrSyncing)return;
    analyticsHrSyncing=true;
    try{
      const result=await apiRequest('/api/resources/personnel');
      if(Array.isArray(result.items)){personnelResources=result.items;storage.write('personnelResources',personnelResources);}
      analyticsHrSyncedAt=new Date().toLocaleTimeString('zh-CN',{hour12:false});
      analyticsHrSource='已连接平台人员档案接口';
      if(manual)toast(`已从平台刷新 ${personnelResources.length} 条人员档案。`);
    }catch(error){
      analyticsHrSource='平台接口暂不可用，当前显示本地缓存';
      if(manual)toast(`平台人员数据刷新失败：${error.message}`);
    }finally{
      analyticsHrSyncing=false;
      if(route==='analytics'&&analyticsTab==='人力资源')render();
    }
  }
  function renderAnalytics() {
    const terminal = (item) => ['已完成','已关闭','已取消'].includes(item.status);
    const dateOf = (item) => item.createdAt || item.slaStartedAt || '';
    const regionOf = (item) => item.address?.match(/^([^省]+?[市州])/u)?.[1] || '未标注区域';
    const days = analyticsRange === '全部时间' ? null : Number(analyticsRange.match(/\d+/)?.[0] || 30);
    const start = days ? Date.now() - days * 86400000 : -Infinity;
    const dimensions = orders.filter((item) => (analyticsFilters.type === '全部服务类型' || item.type === analyticsFilters.type) && (analyticsFilters.region === '全部区域' || regionOf(item) === analyticsFilters.region) && (analyticsFilters.status === '全部状态' || item.status === analyticsFilters.status) && (analyticsFilters.owner === '全部负责人' || item.owner === analyticsFilters.owner));
    const undatedCount = dimensions.filter((item) => !Date.parse(dateOf(item))).length;
    const scoped = dimensions.filter((item) => { const at = Date.parse(dateOf(item)); return Number.isFinite(at) && at >= start && at <= Date.now(); });
    const active = scoped.filter((item) => !terminal(item));
    const completeInfo = (item) => Boolean(item.deadline && item.accessDate && (item.property === '已批准' || item.property === '不需要') && item.workWindow);
    const infoScope = scoped.filter((item)=>['政企开网','专线变更'].includes(item.type));
    const completeCount = infoScope.filter(completeInfo).length;
    const infoRate = infoScope.length ? Math.round(completeCount / infoScope.length * 100) : null;
    const atRisk = scoped.filter((item) => ['at_risk','overdue','escalated'].includes(slaView(item).status));
    const closedWithSla = scoped.filter((item) => ['已完成','已关闭'].includes(item.status) && item.slaClosedAt && item.slaDueAt);
    const onTime = closedWithSla.filter((item) => Date.parse(item.slaClosedAt) <= Date.parse(item.slaDueAt)).length;
    const onTimeRate = closedWithSla.length ? Math.round(onTime / closedWithSla.length * 100) : null;
    const durations = scoped.filter((item) => ['已完成','已关闭'].includes(item.status) && item.slaClosedAt && Date.parse(dateOf(item))).map((item) => Date.parse(item.slaClosedAt) - Date.parse(dateOf(item))).filter((value) => value >= 0);
    const avgDays = durations.length ? durations.reduce((sum,value)=>sum+value,0) / durations.length / 86400000 : null;
    const responseEvents = orderEvents.filter((event) => ['first_response','customer_contact','message_sent'].includes(event.type) && event.createdAt && scoped.some((item)=>item.id===event.orderId));
    const responseDurations = responseEvents.map((event) => { const order=orders.find((item)=>item.id===event.orderId), base=Date.parse(dateOf(order||{})); return Date.parse(event.createdAt)-base; }).filter((value)=>value>=0);
    const avgResponse = responseDurations.length ? responseDurations.reduce((sum,value)=>sum+value,0)/responseDurations.length/60000 : null;
    const pct = (value) => value == null ? '—' : `${value}%`;
    const timeLabel = (value) => value == null ? '—' : value < 1 ? `${Math.max(1,Math.round(value*24))} 小时` : `${value.toFixed(1)} 天`;
    const statusNames = [...new Set(orders.map((item)=>item.status))];
    const statusCounts = statusNames.map((status)=>({label:status,count:scoped.filter((item)=>item.status===status).length,field:'status'})).filter((item)=>item.count).sort((a,b)=>b.count-a.count);
    const typeCounts = [...new Set(orders.map((item)=>item.type).filter(Boolean))].map((label)=>({label,count:scoped.filter((item)=>item.type===label).length,field:'type'})).filter((item)=>item.count).sort((a,b)=>b.count-a.count);
    const customerCounts = [...new Set(scoped.map((item)=>item.customer))].map((label)=>({label,count:scoped.filter((item)=>item.customer===label).length,field:'customer'})).sort((a,b)=>b.count-a.count);
    const repeatedCustomers = customerCounts.filter((item)=>item.count>1);
    const currentStatuses = ['待补充','待确认','待交付','待排期','处理中'];
    const funnel = [
      {label:'受理工单',count:scoped.length,filter:'all'},
      {label:'信息齐全',count:completeCount,filter:'complete'},
      {label:'进入交付',count:infoScope.filter((item)=>['待交付','待排期','处理中','已完成','已关闭'].includes(item.status)&&completeInfo(item)).length,filter:'handoff'},
      {label:'已闭环',count:infoScope.filter((item)=>['已完成','已关闭'].includes(item.status)&&completeInfo(item)).length,filter:'closedInfo'}
    ];
    const funnelHtml = funnel.map((item,index)=>{const prev=index?funnel[index-1].count:scoped.length, rate=index&&prev?Math.round(item.count/prev*100):100;return `<button class="funnel-stage ${['start','pass','review','done'][index]}" style="--stage-h:${Math.max(58,scoped.length?Math.max(28,item.count/scoped.length*100):28)*2.1}px" data-action="analytics-drill" data-kind="${item.filter}"><span class="funnel-fill" style="height:${Math.max(10,scoped.length?item.count/scoped.length*100:0)}%"></span><span class="funnel-label">${item.label}</span><b>${item.count}</b><small>${index?`阶段转化 ${rate}%`:'当前筛选总量'}</small></button>`;}).join('');
    const bucketCount = days === 7 ? 7 : days === 30 ? 10 : 12;
    let chartStart = Number.isFinite(start) ? start : (scoped.map((item)=>Date.parse(dateOf(item))).filter(Number.isFinite).sort((a,b)=>a-b)[0] || Date.now()-90*86400000);
    const span = Math.max(86400000,Date.now()-chartStart+1), buckets = Array.from({length:bucketCount},(_,index)=>({label:new Date(chartStart+span*index/bucketCount).toLocaleDateString('zh-CN',{month:'2-digit',day:'2-digit'}),received:0,closed:0}));
    for (const item of scoped) { const i=Math.min(bucketCount-1,Math.floor((Date.parse(dateOf(item))-chartStart)/span*bucketCount)); if(i>=0)buckets[i].received++; if(item.slaClosedAt&&Date.parse(item.slaClosedAt)>=chartStart){const j=Math.min(bucketCount-1,Math.floor((Date.parse(item.slaClosedAt)-chartStart)/span*bucketCount));if(j>=0)buckets[j].closed++;} }
    const chartW=620,chartH=174,maxValue=Math.max(1,...buckets.flatMap((item)=>[item.received,item.closed])),chartPoint=(key,index)=>`${24+index*(chartW-48)/Math.max(1,buckets.length-1)},${chartH-16-buckets[index][key]/maxValue*(chartH-38)}`,chartPath=(key)=>buckets.map((item,index)=>`${index?'L':'M'} ${chartPoint(key,index)}`).join(' ');
    const trendChart = scoped.length ? `<div class="traffic-plot"><div class="traffic-y"><span>${maxValue}</span><span>${Math.round(maxValue*.75)}</span><span>${Math.round(maxValue*.5)}</span><span>${Math.round(maxValue*.25)}</span><span>0</span></div><svg viewBox="0 0 ${chartW} ${chartH}" preserveAspectRatio="none" role="img" aria-label="当前筛选工单创建与关闭趋势">${[24,60,96,132].map(y=>`<line x1="24" y1="${y}" x2="596" y2="${y}" class="analytics-gridline"/>`).join('')}<path d="${chartPath('received')}" class="traffic-line blue"/><path d="${chartPath('closed')}" class="traffic-line purple"/>${buckets.map((item,index)=>`<circle cx="${24+index*(chartW-48)/Math.max(1,buckets.length-1)}" cy="${chartH-16-item.received/maxValue*(chartH-38)}" r="3" class="traffic-dot blue"><title>${item.label} · 新建 ${item.received}</title></circle>`).join('')}</svg></div><div class="traffic-x">${buckets.filter((_,index)=>index===0||index===buckets.length-1||index%Math.ceil(bucketCount/4)===0).map((item)=>`<span>${item.label}</span>`).join('')}</div>` : '<div class="analytics-empty">所选周期没有带有效创建时间的工单。新增或更新工单后，趋势会自动累积。</div>';
    const bars = (items, action='analytics-drill', empty='当前筛选下暂无记录') => items.length ? `<div class="analytics-bars">${items.map((item)=>`<button class="analytics-bar-row" data-action="${action}" data-field="${item.field||''}" data-kind="${item.kind||''}" data-value="${escapeHtml(item.value??item.label)}"><span title="${escapeHtml(item.label)}">${escapeHtml(item.label)}</span><i><em style="width:${Math.max(3,Math.round(item.count/Math.max(1,...items.map((entry)=>entry.count))*100))}%"></em></i><b>${item.count}</b></button>`).join('')}</div>` : `<div class="analytics-empty">${empty}</div>`;
    const fieldRows=[['计划开通日期','deadline',(item)=>item.deadline],['进场施工日期','accessDate',(item)=>item.accessDate],['物业审批','property',(item)=>item.property==='已批准'||item.property==='不需要'],['施工时间窗','workWindow',(item)=>item.workWindow]];
    const missingRows=fieldRows.map(([label,field,check])=>{const missing=infoScope.filter((item)=>!check(item)).length;return {label,count:missing,rate:infoScope.length?Math.round((infoScope.length-missing)/infoScope.length*100):null,kind:`missing-${field}`};});
    const scheduleSlots=accessWindows.filter((slot)=>scoped.some((item)=>item.customer===slot.customer)||analyticsFilters.type==='全部服务类型'&&analyticsFilters.region==='全部区域'&&analyticsFilters.status==='全部状态'&&analyticsFilters.owner==='全部负责人');
    const resourceRegions=networkResources.filter((item)=>analyticsFilters.region==='全部区域'||item.region?.includes(analyticsFilters.region.replace(/[市州]$/u,'')));
    const resourceTable=resourceRegions.length?`<div class="analytics-resource-list">${resourceRegions.map((item)=>{const used=Math.max(0,Number(item.totalPorts||0)-Number(item.availablePorts||0)),rate=item.totalPorts?Math.round(used/Number(item.totalPorts)*100):0;return `<div class="analytics-resource-row"><span>${escapeHtml(item.region)} 接入端口</span><i><em style="width:${rate}%"></em></i><b>${item.availablePorts}/${item.totalPorts}</b><small>占用 ${rate}%</small></div>`;}).join('')}</div>`:'<div class="analytics-empty">当前筛选区域没有资源快照。</div>';
    const teamCounts=[...new Set(scheduleSlots.map((slot)=>slot.team).filter((team)=>team&&team!=='待分配'))].map((team)=>({label:team,count:scheduleSlots.filter((slot)=>slot.team===team&&slot.status!=='已取消').length})).sort((a,b)=>b.count-a.count);
    const issueRows=[...missingRows.map((item)=>({label:`缺少${item.label}`,count:item.count,kind:item.kind})),{label:'时限临近或已超时',count:atRisk.length,kind:'risk'},{label:'待补充信息',count:scoped.filter((item)=>item.status==='待补充').length,field:'status',value:'待补充'}].filter((item)=>item.count).sort((a,b)=>b.count-a.count);
    const titleByTab={'总览':'政企服务运营分析','服务效率':'服务效率分析','流程质量':'流程质量分析','资源分析':'资源与排期分析','人力资源':'人力资源分析','客户体验':'客户体验分析','报告':'运营数据报告'};
    const overview=`<div class="analytics-chart-grid"><section class="analytics-panel traffic-panel"><div class="analytics-panel-head"><div><h2>工单趋势</h2><p>按创建时间统计新增工单，按关闭时间统计已闭环工单</p></div></div><div class="analytics-legend"><span><i class="legend-square blue"></i>新增</span><span><i class="legend-square purple"></i>已闭环</span></div>${trendChart}</section><section class="analytics-panel funnel-panel"><div class="analytics-panel-head"><div><h2>流程阶段</h2><p>开网与专线工单的当前状态快照</p></div></div><div class="funnel-chart">${funnelHtml}</div><div class="analytics-axis"><span>受理</span><span>信息齐全</span><span>进入交付</span><span>已闭环</span></div></section><section class="analytics-panel channel-panel"><div class="analytics-panel-head"><div><h2>服务类型分布</h2><p>当前周期内各类工单数量</p></div></div>${bars(typeCounts)}</section></div><div class="analytics-bottom-grid"><section class="analytics-panel"><div class="analytics-panel-head"><div><h2>当前待关注</h2><p>根据当前工单字段和时限状态整理</p></div></div>${bars(issueRows)}</section><section class="analytics-panel"><div class="analytics-panel-head"><div><h2>数据覆盖</h2><p>当前筛选口径下的记录完整性</p></div></div><div class="analytics-coverage"><b>${scoped.length}</b><span>条进入周期统计</span><small>${undatedCount} 条缺少创建时间，已从周期趋势与周期指标中排除</small><small>${completeCount}/${infoScope.length} 条开网与专线工单信息齐全（计划日期、进场日期、物业审批和施工时间窗）。</small></div></section></div>`;
    const efficiency=`<div class="analytics-chart-grid analytics-two-col"><section class="analytics-panel"><div class="analytics-panel-head"><div><h2>处理时效</h2><p>只统计同时具备工单开始与关闭时间的已闭环工单</p></div></div><div class="analytics-stat-grid"><div><span>平均处理时长</span><b>${timeLabel(avgDays)}</b><small>${durations.length} 条具备完整时间记录</small></div><div><span>平均首次响应</span><b>${avgResponse==null?'暂无记录':`${Math.round(avgResponse)} 分钟`}</b><small>${responseDurations.length} 条已记录响应事件</small></div><div><span>按时交付率</span><b>${pct(onTimeRate)}</b><small>${closedWithSla.length} 条具备关闭与时限记录</small></div></div></section><section class="analytics-panel"><div class="analytics-panel-head"><div><h2>工单当前时限</h2><p>依照各工单的 SLA 截止时间即时计算</p></div></div>${bars([{label:'正常处理',count:active.filter((item)=>slaView(item).status==='on_track').length},{label:'临近超时',count:active.filter((item)=>slaView(item).status==='at_risk').length},{label:'已超时 / 已升级',count:active.filter((item)=>['overdue','escalated'].includes(slaView(item).status)).length}].filter((item)=>item.count))}</section><section class="analytics-panel"><div class="analytics-panel-head"><div><h2>负责人待办量</h2><p>按当前负责人统计未关闭工单</p></div></div>${bars([...new Set(active.map((item)=>item.owner).filter(Boolean))].map((label)=>({label,count:active.filter((item)=>item.owner===label).length,field:'owner'})).sort((a,b)=>b.count-a.count))}</section><section class="analytics-panel"><div class="analytics-panel-head"><div><h2>统计说明</h2></div></div><div class="analytics-coverage"><small>处理时长使用工单创建或计时开始时间至关闭时间；按时交付率比较关闭时间与 SLA 截止时间。</small><small>当前示例工单尚无关闭记录，因此部分效率指标显示“—”。补录工单生命周期事件后即可计算。</small></div></section></div>`;
    const quality=`<div class="analytics-chart-grid analytics-two-col"><section class="analytics-panel"><div class="analytics-panel-head"><div><h2>提交信息完整度</h2><p>仅统计政企开网与专线变更工单</p></div></div>${missingRows.map((item)=>`<div class="analytics-quality-row"><span>${item.label}</span><i><em style="width:${item.rate||0}%"></em></i><b>${item.rate==null?'—':`${item.rate}%`}</b><small>${item.count} 条缺失</small></div>`).join('')||'<div class="analytics-empty">当前周期没有相关工单。</div>'}</section><section class="analytics-panel"><div class="analytics-panel-head"><div><h2>状态分布</h2><p>当前周期工单状态</p></div></div>${bars(statusCounts)}</section><section class="analytics-panel"><div class="analytics-panel-head"><div><h2>质量风险项</h2><p>可直接下钻查看相关工单</p></div></div>${bars(issueRows)}</section><section class="analytics-panel"><div class="analytics-panel-head"><div><h2>口径</h2></div></div><div class="analytics-coverage"><small>信息完整要求：计划开通日期、进场日期、物业审批（已批准或不需要）和施工时间窗。</small><small>尚未记录退单原因、校验通过历史和字段变更版本；该页不推断一次通过率或退单率。</small></div></section></div>`;
    const resources=`<div class="analytics-chart-grid analytics-two-col"><section class="analytics-panel"><div class="analytics-panel-head"><div><h2>区域网络资源</h2><p>现有端口快照，不代表实时网管资源</p></div></div>${resourceTable}</section><section class="analytics-panel"><div class="analytics-panel-head"><div><h2>施工排期状态</h2><p>${scheduleSlots.length} 项关联或可见排期</p></div></div>${bars(['待确认','待核对','已确认','已取消'].map((label)=>({label,count:scheduleSlots.filter((slot)=>slot.status===label).length})).filter((item)=>item.count),'analytics-schedule-drill')}</section><section class="analytics-panel"><div class="analytics-panel-head"><div><h2>班组安排量</h2><p>按已登记排期统计，不等于人员负载率</p></div></div>${bars(teamCounts,'analytics-team-drill','暂未登记施工班组排期')}</section><section class="analytics-panel"><div class="analytics-panel-head"><div><h2>排期数据覆盖</h2></div></div><div class="analytics-stat-grid"><div><span>可见排期</span><b>${scheduleSlots.filter((slot)=>slot.status!=='已取消').length}</b><small>已排期记录</small></div><div><span>待确认</span><b>${scheduleSlots.filter((slot)=>['待确认','待核对'].includes(slot.status)).length}</b><small>需要交付人员核对</small></div><div><span>可用资源区域</span><b>${resourceRegions.length}</b><small>静态资源快照</small></div></div></section></div>`;
    const experience=`<div class="analytics-chart-grid analytics-two-col"><section class="analytics-panel"><div class="analytics-panel-head"><div><h2>客户服务请求</h2><p>按客户汇总当前周期工单</p></div></div>${bars(customerCounts.slice(0,8),'analytics-customer-drill')}</section><section class="analytics-panel"><div class="analytics-panel-head"><div><h2>客户服务信号</h2><p>当前数据可计算的代理指标</p></div></div><div class="analytics-stat-grid"><div><span>出现重复来单的客户</span><b>${repeatedCustomers.length}</b><small>同一客户在筛选周期内有多条工单</small></div><div><span>客户评价覆盖</span><b>暂无记录</b><small>尚未接入满意度问卷或评分</small></div><div><span>首次响应</span><b>${avgResponse==null?'暂无记录':`${Math.round(avgResponse)} 分钟`}</b><small>${responseDurations.length} 条响应事件</small></div></div></section><section class="analytics-panel"><div class="analytics-panel-head"><div><h2>重复来单客户</h2><p>重复工单不等同于重复联系</p></div></div>${bars(repeatedCustomers)}</section><section class="analytics-panel"><div class="analytics-panel-head"><div><h2>待跟进工单</h2><p>按状态识别仍需客户或内部协同的请求</p></div></div>${bars(statusCounts.filter((item)=>currentStatuses.includes(item.label)))}</section></div>`;
    const reportRows=[['周期受理工单',scoped.length],['当前未关闭工单',active.length],['信息完整工单',`${completeCount}/${infoScope.length}`],['时限风险工单',atRisk.length],['已闭环工单',scoped.filter((item)=>['已完成','已关闭'].includes(item.status)).length],['缺少创建时间',undatedCount]];
    const reports=`<section class="analytics-panel"><div class="analytics-panel-head"><div><h2>${analyticsRange}运营摘要</h2><p>依当前筛选项生成；字段缺失数据不会被补造</p></div><button class="primary-button" data-action="export-analytics">导出 CSV</button></div><div class="analytics-report-grid">${reportRows.map(([label,value])=>`<div><span>${label}</span><b>${value}</b></div>`).join('')}</div><div class="analytics-chart-grid analytics-two-col"><section class="analytics-panel"><div class="analytics-panel-head"><div><h2>状态明细</h2></div></div>${bars(statusCounts)}</section><section class="analytics-panel"><div class="analytics-panel-head"><div><h2>服务类型明细</h2></div></div>${bars(typeCounts)}</section></div><p class="analytics-report-note">CSV 报告包含筛选后的工单明细及关键字段；未记录的生命周期时间将留空。</p></section>`;
    const hrPeople=Array.isArray(personnelResources)?personnelResources:[];
    const hrTotal=hrPeople.length;
    const hrStatusOrder=['在岗','待入职','借调','停薪留职','离职'];
    const hrStatusColors={'在岗':'#47c99a','待入职':'#e8b65c','借调':'#5b91ff','停薪留职':'#a68af1','离职':'#98a2ad'};
    const hrUnknownCount=hrPeople.filter((person)=>!hrStatusOrder.includes(person.employmentStatus)).length;
    const hrStatusCounts=[...hrStatusOrder.map((label)=>({label,color:hrStatusColors[label],count:hrPeople.filter((person)=>person.employmentStatus===label).length})),...(hrUnknownCount?[{label:'其他',color:'#cfd6de',count:hrUnknownCount}]:[])].filter((item)=>item.count);
    const hrActive=hrPeople.filter((person)=>person.employmentStatus==='在岗');
    const hrKeyCount=hrActive.filter((person)=>person.keyPosition).length;
    const hrDayKey=(date)=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
    const hrToday=hrDayKey(new Date()),hrExpiryLimit=hrDayKey(new Date(Date.now()+90*86400000));
    const hrExpiring=hrActive.filter((person)=>person.contractEndDate&&person.contractEndDate>=hrToday&&person.contractEndDate<=hrExpiryLimit);
    const hrTenures=hrActive.map((person)=>Date.parse(person.hireDate||'')).filter(Number.isFinite).map((time)=>(Date.now()-time)/(365.25*86400000)).filter((years)=>years>=0);
    const hrAvgTenure=hrTenures.length?(hrTenures.reduce((sum,value)=>sum+value,0)/hrTenures.length).toFixed(1):null;
    const hrGroupCount=(values)=>[...values.reduce((map,value)=>{const key=String(value||'').trim()||'未填写';map.set(key,(map.get(key)||0)+1);return map;},new Map())].map(([label,count])=>({label,count})).sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label,'zh-CN'));
    const hrDepartments=hrGroupCount(hrPeople.map((person)=>person.department));
    const hrSequences=hrGroupCount(hrPeople.map((person)=>person.sequence));
    const hrTeams=hrGroupCount(hrPeople.map((person)=>person.team)).filter((item)=>item.label!=='未填写');
    const hrTags=hrGroupCount(hrPeople.flatMap((person)=>Array.isArray(person.talentTags)?person.talentTags:[]));
    let hrCursor=0;
    const hrRingStops=hrTotal?hrStatusCounts.map((item)=>{const from=hrCursor;hrCursor+=item.count/hrTotal*100;return `${item.color} ${from.toFixed(2)}% ${hrCursor.toFixed(2)}%`;}).join(', '):'#dfe4ea 0% 100%';
    const hrBarList=(items,empty,limit=8)=>items.length?`<div class="hr-vis-bars">${items.slice(0,limit).map((item)=>{const max=Math.max(1,...items.map((entry)=>entry.count));return `<div class="hr-vis-row"><span title="${escapeHtml(item.label)}">${escapeHtml(item.label)}</span><i><em style="width:${Math.max(4,Math.round(item.count/max*100))}%"></em></i><b>${item.count}</b><small>${hrTotal?Math.round(item.count/hrTotal*100):0}%</small></div>`;}).join('')}</div>`:`<div class="analytics-empty">${empty}</div>`;
    const hr=`<div class="analytics-chart-grid analytics-two-col">
      <section class="analytics-panel"><div class="analytics-panel-head"><div><h2>人员状态分布</h2><p>来自天枢平台人员与岗位资源档案</p></div><span class="analytics-source-badge">平台数据</span></div>${hrTotal?`<div class="hr-vis-status"><div class="hr-vis-ring" style="background:conic-gradient(${hrRingStops})"><span><b>${hrTotal}</b><small>档案总数</small></span></div><div class="hr-vis-legend">${hrStatusCounts.map((item)=>`<span><i style="background:${item.color}"></i>${escapeHtml(item.label)} <b>${item.count}</b><small>${Math.round(item.count/hrTotal*100)}%</small></span>`).join('')}</div></div>`:'<div class="analytics-empty">平台暂未录入人员档案，可在“资源与排期”添加或导入人员表格。</div>'}</section>
      <section class="analytics-panel"><div class="analytics-panel-head"><div><h2>岗位健康度</h2><p>关键岗位、合同到期与司龄</p></div></div><div class="analytics-stat-grid"><div><span>关键岗位</span><b>${hrKeyCount}</b><small>占在岗人员 ${hrActive.length?Math.round(hrKeyCount/hrActive.length*100):0}%</small></div><div><span>90 天内合同到期</span><b>${hrExpiring.length}</b><small>在岗人员合同预警</small></div><div><span>平均司龄</span><b>${hrAvgTenure===null?'—':`${hrAvgTenure} 年`}</b><small>${hrTenures.length} 条含入职日期</small></div></div><div class="hr-vis-note">覆盖 ${hrDepartments.length} 个部门 · ${hrTeams.length} 个班组 · ${hrSequences.length} 个专业序列；统计基于平台当前人员档案。</div></section>
      <section class="analytics-panel"><div class="analytics-panel-head"><div><h2>部门人员分布</h2><p>按档案所属部门统计</p></div></div>${hrBarList(hrDepartments,'平台暂无部门人员数据',12)}</section>
      <section class="analytics-panel"><div class="analytics-panel-head"><div><h2>专业序列分布</h2><p>按岗位专业序列统计</p></div></div>${hrBarList(hrSequences,'平台暂无专业序列数据',12)}</section>
      <section class="analytics-panel"><div class="analytics-panel-head"><div><h2>人才标签热度</h2><p>档案人才与能力标签 Top 10</p></div></div>${hrBarList(hrTags,'平台档案暂无人才标签',10)}</section>
      <section class="analytics-panel"><div class="analytics-panel-head"><div><h2>班组人员规模</h2><p>按班组 / 团队统计，最多显示 8 个</p></div></div>${hrBarList(hrTeams,'平台档案暂无班组信息',8)}</section>
    </div>`;
    const content=({总览:overview,服务效率:efficiency,流程质量:quality,资源分析:resources,人力资源:hr,客户体验:experience,报告:reports})[analyticsTab]||overview;
    const kpis=analyticsTab==='人力资源'
      ?[['人员档案总数',hrTotal,'来自平台人员与岗位资源'],['在岗人员',hrActive.length,'当前在岗状态'],['关键岗位',hrKeyCount,'在岗人员中的关键岗位'],['90 天内合同到期',hrExpiring.length,'在岗人员合同预警'],['平均司龄',hrAvgTenure===null?'—':`${hrAvgTenure} 年`,`${hrTenures.length} 条含入职日期`]]
      :[['周期受理工单',scoped.length,'当前筛选周期内有时间记录的工单','all'],['未关闭工单',active.length,'按当前状态计算','active'],['信息完整率',pct(infoRate),`${completeCount}/${infoScope.length} 条开网与专线工单`,'complete'],['临近或超时',atRisk.length,'按 SLA 截止时间即时计算','risk'],['按时闭环率',pct(onTimeRate),closedWithSla.length?`${onTime}/${closedWithSla.length} 条具备完整记录`:'暂无可计算的闭环记录','closed']];
    const filterTags=Object.entries(analyticsFilters).filter(([,value])=>!value.startsWith('全部')).map(([,value])=>tag(value,'blue')).join('');
    const kpiHtml=analyticsTab==='人力资源'
      ?kpis.map(([label,value,caption])=>`<div class="analytics-kpi"><span class="analytics-kpi-label">${label}</span><strong>${value}</strong><span class="analytics-kpi-foot"><small>${caption}</small></span></div>`).join('')
      :kpis.map(([label,value,caption,kind])=>`<button class="analytics-kpi" data-action="analytics-drill" data-kind="${kind}"><span class="analytics-kpi-label">${label}</span><strong>${value}</strong><span class="analytics-kpi-foot"><small>${caption}</small></span></button>`).join('');
    return `<section class="analytics-dashboard"><div class="analytics-topnav"><div class="analytics-brand"><span>▦</span><b>天枢数据</b></div><nav>${['总览','人力资源'].map((tab)=>`<button class="${analyticsTab===tab?'active':''}" data-analytics-tab="${tab}">${tab}</button>`).join('')}</nav><div class="analytics-tools"><button class="analytics-icon" title="搜索工单" data-action="analytics-search">⌕</button><button class="analytics-icon" title="通知" data-route="messages">♧</button><span class="analytics-user">林</span></div></div><div class="analytics-title-row"><div><div class="analytics-kicker">SERVICE INTELLIGENCE · WORKSPACE DATA</div><h1>${titleByTab[analyticsTab]||titleByTab['总览']}</h1><p>${analyticsTab==='人力资源'?'统计来自天枢平台人员与岗位资源档案；进入页面或点击刷新时同步平台数据。':'统计来自当前工作区工单、SLA 记录和施工排期；每项指标按可用字段计算。'}</p></div><div class="analytics-controls"><button class="analytics-ai" data-action="assistant" title="询问天枢">✦</button>${analyticsTab==='人力资源'?`<button class="analytics-control" data-action="analytics-hr-refresh">${analyticsHrSyncing?'同步中…':'↻　刷新平台数据'}</button>`:`<button class="analytics-control" data-action="analytics-range">▦　${analyticsRange}⌄</button><button class="analytics-control" data-action="analytics-filter">＋ 筛选条件</button>`}</div></div><section class="analytics-kpis">${kpiHtml}</section>${analyticsTab!=='人力资源'&&filterTags?`<div class="analytics-filter-tags"><span>当前筛选</span>${filterTags}<button class="text-button" data-action="analytics-filter-clear">清除</button></div>`:''}${content}<div class="analytics-footnote"><span>${analyticsTab==='人力资源'?`平台人员与岗位资源数据 · ${analyticsHrSource||'等待同步'}`:'本地工作区数据 · 非外部实时报表'}</span><span>${analyticsTab==='人力资源'?`数据更新于 ${analyticsHrSyncedAt||new Date().toLocaleString('zh-CN',{hour12:false})}　·　口径：平台全量人员档案`:`数据更新于 ${new Date().toLocaleString('zh-CN',{hour12:false})}　·　口径：${analyticsRange}　·　缺少创建时间：${undatedCount} 条`}</span></div></section>`;
  }

  function renderEmbeddedProject(url, title) {
    return `<div class="embedded-project-frame"><iframe title="${escapeHtml(title)}" src="${escapeHtml(url)}" loading="lazy" referrerpolicy="no-referrer"></iframe></div>`;
  }

  function renderMarketingRadar() {
    return renderEmbeddedProject('http://127.0.0.1:53178/', '营销雷达行业竞争智能监测台');
  }

  function renderZhijiaPreview() {
    return renderEmbeddedProject('https://2296033235.github.io/zhijia-preview/', '智家预览');
  }

  function render() {
    updateNav(); renderConversationList();
    window.Tianshu3D?.unmount();
    const view = $('#view');
    const renderers = { dashboard: renderDashboard, orders: renderOrders, order: renderOrderDetail, resources: renderResources, messages: renderMessages, twin: renderTwin, knowledge: renderKnowledge, analytics: renderAnalytics, marketing: renderMarketingRadar, zhijia: renderZhijiaPreview, chat: renderChat };
    view.classList.toggle('embedded-project-view', route === 'marketing' || route === 'zhijia');
    view.innerHTML = (renderers[route] || renderDashboard)();
    if(route==='dashboard'){
      const visualGrid=view.querySelector('.dashboard-visual-grid');
      if(visualGrid)visualGrid.insertAdjacentHTML('beforeend',renderDashboardWorkforceVisuals());
    }
    if(route==='order'){
      const current=orders.find((item)=>item.id===selectedOrderId)||orders[0];
      const grid=$('#view .detail-grid');if(current&&grid)grid.insertAdjacentHTML('beforebegin',renderSlaBanner(current));
      const timeline=$('#view .timeline');if(current&&timeline)timeline.insertAdjacentHTML('afterend',renderOrderAuditSection(current.id));
      const checklist=$('#view [data-action="copy-checklist"]');if(checklist){checklist.dataset.action='compliance-review-checklist';checklist.textContent='外发审核';}
    }
    if(route==='messages')$('#view .page-heading .heading-actions')?.insertAdjacentHTML('afterbegin','<button class="secondary-button" data-action="compliance-audit-log">合规审核记录</button>');
    refreshSlaLabels();
    $('#assistant-orb').classList.toggle('hidden', route === 'chat');
    document.documentElement.dataset.theme = theme;
    const themeColor = $('meta[name="theme-color"]'); if (themeColor) themeColor.content = theme === 'light' ? '#f2f4f7' : '#0b0c0e';
    if (route === 'twin' && window.Tianshu3D) window.Tianshu3D.mount($('#twin-canvas'), $('#scene-label-overlay'), workers, theme, twinView, selectWorker, handleAgentHover);
    renderAgentChatWindow();
  }

  function openModal(title, body, options = {}) {
    const root = $('#modal-root');
    root.innerHTML = `<div class="modal-backdrop" data-action="backdrop-close"><section class="modal ${options.small ? 'small' : ''}" role="dialog" aria-modal="true"><div class="modal-header"><h2>${title}</h2><button class="icon-button" data-action="close-modal" aria-label="关闭">×</button></div><div class="modal-body">${body}</div>${options.footer ? `<div class="modal-footer">${options.footer}</div>` : ''}</section></div>`;
  }
  function closeModal() { $('#modal-root').innerHTML = ''; }
  function newChat(contextOrder = '') {
    const chat = { id: `chat-${Date.now()}`, title: '新对话', messages: [], contextOrder, tools: [], skills: [] };
    chats.push(chat); activeChat = chat.id; route = 'chat'; selectedOrderId = contextOrder || null; persist(); render(); $('#chat-input')?.focus();
  }
  async function submitMessage(text) {
    const content = (text || $('#chat-input')?.value || '').trim(); if (!content) return;
    if (!activeChat || !chats.some((chat) => chat.id === activeChat)) newChat();
    const chat = chats.find((item) => item.id === activeChat);
    const userMessage = { role: 'user', content };
    const pendingMessage = { role: 'assistant', content: '正在理解问题，判断是否需要拆解任务或联网检索…', pending: true, sources: [] };
    chat.messages.push(userMessage);
    if (chat.title === '新对话') chat.title = content.slice(0, 24);
    chat.messages.push(pendingMessage);
    const input = $('#chat-input'); if (input) input.value = '';
    persist(); render();
    try {
      const history = chat.messages.filter((message) => message !== userMessage && message !== pendingMessage && ['user','assistant'].includes(message.role)).slice(-16).map(({role,content}) => ({role,content}));
      const result = await apiRequest('/api/chat', { method: 'POST', body: { message: content, history, modes: chat.tools || [], skills: chat.skills || [], contextOrder: chat.contextOrder || '' } });
      pendingMessage.content = result.content;
      pendingMessage.sources = Array.isArray(result.sources) ? result.sources : [];
      pendingMessage.searchCount = Number(result.searchCount) || 0;
      pendingMessage.model = result.model || modelConfig.model;
      pendingMessage.pending = false;
    } catch (error) {
      pendingMessage.content = error.message;
      pendingMessage.pending = false;
    }
    persist(); render();
  }  function openNewOrder() {
    openModal('新建服务工单', `<div class="form-grid"><div class="form-field"><label>客户名称 *</label><input class="form-input" id="new-customer" placeholder="输入企业客户名称" /></div><div class="form-field"><label>服务类型 *</label><select class="form-select" id="new-type"><option>政企开网</option><option>网络故障</option><option>专线变更</option><option>资源协调</option><option>客户服务</option></select></div><div class="form-field"><label>服务地址</label><input class="form-input" id="new-address" placeholder="城市、园区、楼栋与房间" /></div><div class="form-field"><label>计划开通日期</label><input class="form-input" id="new-deadline" type="date" /></div><div class="form-field"><label>允许进场日期</label><input class="form-input" id="new-access" type="date" /></div><div class="form-field"><label>物业审批状态</label><select class="form-select" id="new-property"><option>未确认</option><option>待确认</option><option>已批准</option><option>不需要</option></select></div><div class="form-field" style="grid-column:1/-1"><label>客户需求说明</label><textarea class="form-textarea" id="new-notes" placeholder="描述业务需求、联系人与现场条件"></textarea></div></div><p class="form-hint">提交后会自动执行信息完整性检查；当前版本只在本机保存演示数据。</p>`, { footer: `<button class="secondary-button" data-action="close-modal">取消</button><button class="primary-button" data-action="create-order">创建并检查</button>` });
  }
  function openNewResourceSlot() {
    const tomorrow=localDateKey(new Date(Date.now()+86400000));
    openModal('新增施工排期',`<div class="resource-slot-form"><div class="resource-slot-guidance"><b>保存前自动检查班组占用</b><span>相同班组在同一日期的施工时段不可重叠。未分配班组的安排会保持待确认。</span></div><div class="form-grid"><div class="form-field"><label>关联客户 *</label><select class="form-select" id="slot-customer">${orders.map((order)=>`<option>${escapeHtml(order.customer)}</option>`).join('')}</select></div><div class="form-field"><label>施工内容</label><input class="form-input" id="slot-work" placeholder="新址开网施工" /></div><div class="form-field"><label>施工日期 *</label><input class="form-input" id="slot-date" type="date" value="${tomorrow}" /></div><div class="form-field"><label>交付班组</label><select class="form-select" id="slot-team"><option>待分配</option><option>苏州交付 02 组</option><option>苏州交付 05 组</option></select></div><div class="form-field"><label>开始时间 *</label><input class="form-input" id="slot-start" type="time" value="09:00" /></div><div class="form-field"><label>结束时间 *</label><input class="form-input" id="slot-end" type="time" value="12:00" /></div></div><div id="slot-conflict-preview" class="resource-conflict-preview hidden"></div></div>`,{footer:`<button class="secondary-button" data-action="close-modal">取消</button><button class="primary-button" data-action="save-slot">保存排期</button>`});
  }
  function openEditResourceSlot(slotId) {
    const slot=accessWindows.find((item)=>item.id===slotId);if(!slot)return;
    openModal('调整施工排期',`<div class="resource-slot-form"><div class="resource-slot-guidance"><b>${escapeHtml(slot.customer)}</b><span>调整日期、时段或班组后，会重新检查重叠安排。</span></div><div class="form-grid"><div class="form-field"><label>施工内容</label><input class="form-input" id="slot-edit-work" value="${escapeHtml(slot.work||'政企施工')}" /></div><div class="form-field"><label>交付班组</label><select class="form-select" id="slot-edit-team">${['待分配','苏州交付 02 组','苏州交付 05 组'].map((team)=>`<option ${slot.team===team?'selected':''}>${team}</option>`).join('')}</select></div><div class="form-field"><label>施工日期 *</label><input class="form-input" id="slot-edit-date" type="date" value="${escapeHtml(slot.date)}" /></div><div class="form-field"><label>开始时间 *</label><input class="form-input" id="slot-edit-start" type="time" value="${escapeHtml(slot.start)}" /></div><div class="form-field"><label>结束时间 *</label><input class="form-input" id="slot-edit-end" type="time" value="${escapeHtml(slot.end)}" /></div></div></div>`,{footer:`<button class="secondary-button" data-action="close-modal">取消</button><button class="primary-button" data-action="save-slot-edit" data-slot-id="${escapeHtml(slot.id)}">保存调整</button>`});
  }
  async function updateResourceSlot(slotId,updates) {
    const current=accessWindows.find((item)=>item.id===slotId);if(!current)return;
    try{
      const saved=location.protocol==='file:'?{...current,...updates,updatedAt:new Date().toISOString()}:await apiRequest(`/api/resources/slots/${encodeURIComponent(slotId)}`,{method:'PATCH',body:updates});
      Object.assign(current,saved);if($('#modal-root .modal'))closeModal();render();toast(updates.status==='已确认'?'排期已确认。':updates.status==='已取消'?'排期已取消。':'施工排期已更新。');
    }catch(error){toast(error.message);}
  }
  async function saveResourceSlot() {
    const draft={customer:$('#slot-customer')?.value,date:$('#slot-date')?.value,start:$('#slot-start')?.value,end:$('#slot-end')?.value,work:$('#slot-work')?.value?.trim()||'政企施工',team:$('#slot-team')?.value||'待分配'};
    if(!draft.customer||!draft.date||!draft.start||!draft.end){toast('请填写关联客户、施工日期和施工时间。');return;}
    if(draft.end<=draft.start){toast('结束时间必须晚于开始时间。');return;}
    if(location.protocol==='file:'&&findSlotConflicts(draft).length){toast('该班组在所选时段已有安排，请调整班组或时间。');return;}
    try{
      const slot=location.protocol==='file:'?{id:`slot-${Date.now()}`,status:'待确认',...draft}:await apiRequest('/api/resources/slots',{method:'POST',body:draft});
      accessWindows.push(slot);closeModal();render();toast('排期已保存。');
    }catch(error){toast(error.message);}
  }
  function updateResourceConflictPreview() {
    const preview=$('#slot-conflict-preview');if(!preview)return;
    const candidate={date:$('#slot-date')?.value,start:$('#slot-start')?.value,end:$('#slot-end')?.value,team:$('#slot-team')?.value};
    if(!candidate.date||!candidate.start||!candidate.end||candidate.end<=candidate.start||candidate.team==='待分配'){preview.classList.add('hidden');preview.innerHTML='';return;}
    const conflicts=findSlotConflicts(candidate);
    preview.classList.remove('hidden');
    preview.classList.toggle('has-conflict',conflicts.length>0);
    preview.innerHTML=conflicts.length?`<b>发现班组时间冲突</b><span>${conflicts.map((item)=>`${escapeHtml(item.customer)} ${escapeHtml(item.start)}–${escapeHtml(item.end)}`).join('；')}</span>`:'<b>时间可用</b><span>当前班组在该日期没有重叠安排。</span>';
  }
  function openTwinTaskDialog(preselectedIds = []) {
    openModal('分配数字员工任务', `<div class="form-field"><label>任务说明 *</label><textarea class="form-textarea" id="twin-task-input" placeholder="描述要处理的工单或业务动作"></textarea></div><div class="form-grid" style="margin-top:12px"><div class="form-field"><label>负责员工</label><select class="form-select" id="twin-task-worker" multiple size="6">${workers.map((worker)=>`<option value="${worker.id}" ${preselectedIds.includes(worker.id)?'selected':''}>${escapeHtml(worker.name)} · ${escapeHtml(worker.role)}</option>`).join('')}</select></div><div class="form-field"><label>优先级</label><select class="form-select" id="twin-task-priority"><option>普通</option><option>高</option><option>紧急</option></select></div></div><p class="form-hint">已选中的员工会收到独立任务；可按住 Ctrl 或 Command 增加协同 Agent。</p>`, { small:true, footer:`<button class="secondary-button" data-action="close-modal">取消</button><button class="primary-button" data-action="assign-twin-task">分配任务</button>` });
  }
  async function saveOrder() {
    const item = orders.find((o) => o.id === selectedOrderId); if (!item) return;
    const updates = {}; $$('.editable-order').forEach((field) => { updates[field.name] = field.value.trim(); });
    const next = { ...item, ...updates, updated: '刚刚' };
    const complete = next.accessDate && ['已批准','不需要'].includes(next.property) && next.workWindow;
    if (complete && next.status === '待补充') next.status = '待确认';
    try {
      let saved = next;
      if (location.protocol !== 'file:') {
        await apiRequest(`/api/orders/${encodeURIComponent(item.id)}`, { method: 'PUT', body: { ...updates, status: next.status, version: item.version || 1 } });
        const check = await apiRequest(`/api/orders/${encodeURIComponent(item.id)}/check`, { method: 'POST', body: {} });
        saved = await apiRequest(`/api/orders/${encodeURIComponent(item.id)}`); saved.lastCheck = check;
      }
      Object.assign(item, saved); persist(); render(); toast(complete ? '工单已保存，关键信息完整，可进入交付排期核对。' : '工单已保存，AI 校验已更新缺失信息。');
    } catch (error) { toast(error.message); }
  }
  function openModelSettings(providerId = '') {
    const activeProvider=MODEL_PROVIDER_CATALOG.find((item)=>item.id===modelConfig.provider)||MODEL_PROVIDER_CATALOG[0];
    const selectedProvider=MODEL_PROVIDER_CATALOG.find((item)=>item.id===providerId)||activeProvider;
    const useSavedConfig=selectedProvider.id===modelConfig.provider;
    const endpoint=useSavedConfig?(modelConfig.endpoint||selectedProvider.endpoint):selectedProvider.endpoint;
    const modelName=useSavedConfig?(modelConfig.model||selectedProvider.model):selectedProvider.model;
    const optionGroups=[...new Set(MODEL_PROVIDER_CATALOG.map((item)=>item.group))].map((group)=>`<optgroup label="${group}">${MODEL_PROVIDER_CATALOG.filter((item)=>item.group===group).map((item)=>`<option value="${item.id}" ${item.id===selectedProvider.id?'selected':''}>${escapeHtml(item.label||item.id)}</option>`).join('')}</optgroup>`).join('');
    const compatibleTemplates=[['自定义兼容服务',''],['SiliconFlow','https://api.siliconflow.cn/v1'],['OpenRouter','https://openrouter.ai/api/v1'],['Ollama（本机）','http://127.0.0.1:11434/v1'],['LM Studio（本机）','http://127.0.0.1:1234/v1']];
    const templateOptions=compatibleTemplates.map(([name,url])=>`<option value="${url}" ${url&&url===endpoint?'selected':''}>${name}</option>`).join('');
    openModal('模型配置', `<p class="tiny-muted">模型参数会保存在天枢本地。API Key 使用当前 Windows 用户 DPAPI 加密保存，不写入浏览器缓存或普通设置文件；以后重启服务会自动恢复。连接测试只发送固定文本。</p><div class="model-provider-form"><div class="form-grid"><div class="form-field"><label>模型服务商</label><select class="form-select" id="model-provider">${optionGroups}</select></div><div class="form-field"><label>模型名称 / ID（可自定义）</label><input class="form-input" id="model-name" value="${escapeHtml(modelName)}" placeholder="填写服务商控制台提供的模型 ID，例如 deepseek-flash" /><small class="form-hint">这里可以直接输入列表以外的模型 ID；切换官方服务只会填入默认值，你可以再修改。</small></div><div class="form-field ${selectedProvider.id==='OpenAI兼容接口'?'':'hidden'}" id="model-template-row" style="grid-column:1/-1"><label>连接模板</label><select class="form-select" id="model-template">${templateOptions}</select><small class="form-hint">选择常用模板会填入 API Base URL，仍需填写该平台实际开放的模型 ID。</small></div><div class="form-field" style="grid-column:1/-1"><label>API Base URL</label><input class="form-input" id="model-endpoint" value="${escapeHtml(endpoint)}" ${selectedProvider.id==='OpenAI兼容接口'?'':'readonly'} placeholder="https://服务商域名/v1 或 http://127.0.0.1:11434/v1" /><small class="form-hint" id="model-provider-help">${escapeHtml(selectedProvider.help)}</small></div><div class="form-field" style="grid-column:1/-1"><label>API Key</label><input class="form-input" id="model-key" type="password" autocomplete="new-password" placeholder="已保存的密钥可留空；输入新密钥可替换" /><small class="form-hint">留空会沿用与当前服务商和地址匹配的已保存密钥。本机 Ollama / LM Studio 可不填；远程兼容服务请使用 HTTPS。</small></div></div><details class="model-advanced"><summary>高级请求参数</summary><div class="form-grid"><div class="form-field"><label>Temperature</label><input class="form-input" id="model-temperature" type="number" min="0" max="2" step="0.1" value="${Number.isFinite(Number(modelConfig.temperature))?Number(modelConfig.temperature):0.3}" /><small class="form-hint">数值越高，回答变化度越大。</small></div><div class="form-field"><label>Top P</label><input class="form-input" id="model-top-p" type="number" min="0.01" max="1" step="0.01" value="${Number(modelConfig.topP)||1}" /></div><div class="form-field"><label>最大输出 Token</label><input class="form-input" id="model-max-tokens" type="number" min="1" max="131072" step="256" value="${Number(modelConfig.maxTokens)||8192}" /></div><div class="form-field"><label>请求超时（秒）</label><input class="form-input" id="model-timeout" type="number" min="10" max="180" step="5" value="${Number(modelConfig.timeoutSeconds)||60}" /></div></div></details><div class="finding-item" id="model-connection-status"><h4>连接状态：检查中</h4><p>测试通过后，新对话与 HR 助手会使用当前模型配置。</p></div></div>`, { footer: `<button class="secondary-button" data-action="close-modal">关闭</button><button class="secondary-button" data-action="model-connect">测试连接</button><button class="primary-button" data-action="save-model">保存配置</button>` });
    $('#model-provider').addEventListener('change', (event) => { const found=MODEL_PROVIDER_CATALOG.find((item)=>item.id===event.target.value);if(!found)return;$('#model-endpoint').value=found.endpoint;$('#model-endpoint').readOnly=found.id!=='OpenAI兼容接口';$('#model-name').value=found.model;$('#model-provider-help').textContent=found.help;$('#model-template-row').classList.toggle('hidden',found.id!=='OpenAI兼容接口');const template=$('#model-template');if(template)template.value=compatibleTemplates.some(([,url])=>url===found.endpoint&&url)?found.endpoint:'';if(found.id==='OpenAI兼容接口'&&template)$('#model-endpoint').value=''; });
    $('#model-template')?.addEventListener('change',(event)=>{const endpointField=$('#model-endpoint'),help=$('#model-provider-help');endpointField.value=event.target.value;const chosen=compatibleTemplates.find(([,url])=>url===event.target.value);help.textContent=chosen?.[1]?`${chosen[0]} 的 OpenAI 兼容 API Base URL；请确认本机服务已启动或云端 Key 有效。`:'填写服务商提供的 OpenAI 兼容 API Base URL。';});
    apiRequest('/api/model/status').then((status)=>{const box=$('#model-connection-status'),keyField=$('#model-key');if(status.hasSavedCredential&&keyField)keyField.placeholder='已记住密钥；留空继续使用，输入新密钥可替换';if(box)box.innerHTML=status.connected&&status.restoredFromDisk?`<h4>已恢复本地配置 · ${escapeHtml(status.provider)} / ${escapeHtml(status.model)}</h4><p>API Key 已由当前 Windows 用户加密保存；可直接对话，首次请求会验证连接。</p>`:status.connected?`<h4>连接状态：已连接 · ${escapeHtml(status.provider)} / ${escapeHtml(status.model)}</h4><p>API Key 已在当前 Windows 用户下加密保存，服务重启后会自动恢复。</p>`:status.hasSavedCredential?'<h4>密钥已保存，模型参数待确认</h4><p>保存当前配置后即可恢复使用，无需重新输入 API Key。</p>':'<h4>连接状态：未连接</h4><p>填写 API Key 后测试连接；保存后会记住模型参数和密钥。</p>';}).catch(()=>{});
  }
  async function testModelConnection() {
    const apiKey=$('#model-key')?.value.trim()||'';
    const request={provider:$('#model-provider').value,model:$('#model-name').value.trim(),endpoint:$('#model-endpoint').value.trim(),temperature:Number($('#model-temperature').value),topP:Number($('#model-top-p').value),maxTokens:Number($('#model-max-tokens').value),timeoutSeconds:Number($('#model-timeout').value),apiKey};
    if(!request.model||!request.endpoint){toast('请填写模型 ID 和 API Base URL。');return;}
    const statusBox=$('#model-connection-status');if(statusBox)statusBox.innerHTML='<h4>正在测试连接…</h4><p>测试请求只发送固定文本。</p>';
    try{
      const result=await apiRequest('/api/model/test',{method:'POST',body:request});
      modelConfig={provider:result.provider,model:result.model,endpoint:result.endpoint||request.endpoint,temperature:request.temperature,topP:request.topP,maxTokens:request.maxTokens,timeoutSeconds:request.timeoutSeconds};persist();
      $('#model-key').value='';if(statusBox)statusBox.innerHTML=`<h4>连接成功 · ${escapeHtml(result.provider)} / ${escapeHtml(result.model)}</h4><p>往返 ${result.latencyMs} ms；API Key 已在当前 Windows 用户下加密保存，重启后会自动恢复。</p>`;
      toast('模型连接成功，HR 助手已启用引用式回答。');
    }catch(error){if(statusBox)statusBox.innerHTML=`<h4>连接失败</h4><p>${escapeHtml(error.message)}</p>`;toast(`模型连接失败：${error.message}`);}
  }
  function openWebSearchSettings() {
    openModal('联网搜索服务', `<p class="tiny-muted">天枢对话已内置免配置网页搜索，默认直接搜索公开网页并附上来源。以下服务为可选增强：连接 Tavily 可替换默认搜索；SearXNG 可在其他设置项中配置自托管实例。</p><div class="form-field"><label>可选搜索增强</label><div class="channel-static-platform">Tavily Search API<small>不配置也能使用天枢内置网页搜索</small></div></div><div class="form-field" style="margin-top:12px"><label>Tavily Search API Key（可选）</label><input class="form-input" id="web-search-key" type="password" autocomplete="off" placeholder="仅在需要切换到 Tavily 时填写" /></div><div class="finding-item" id="web-search-status"><h4>正在检查内置搜索…</h4><p>无需配置即可使用默认搜索。</p></div><p class="tiny-muted" style="margin-top:10px"><a href="https://app.tavily.com/home" target="_blank" rel="noopener noreferrer">需要时打开 Tavily 控制台 ↗</a></p>`, { footer: `<button class="secondary-button" data-action="close-modal">关闭</button><button class="primary-button" data-action="web-search-connect">连接 Tavily（可选）</button>` });
    apiRequest('/api/search/status').then((status)=>{const box=$('#web-search-status');if(box)box.innerHTML=status.provider==='Tavily'?`<h4>Tavily 已连接</h4><p>联网搜索已就绪；当前使用 Tavily。</p>`:status.provider==='SearXNG'?`<h4>SearXNG 已连接</h4><p>联网搜索已就绪；当前使用自托管 SearXNG。</p>`:`<h4>天枢内置搜索已就绪 · 免配置</h4><p>当前直接搜索公开网页；无需填写 API Key 或部署服务。</p>`;}).catch(()=>{});
  }
  function openSearxngSettings() {
    const savedEndpoint=storage.read('searxngEndpoint','');
    openModal('配置 SearXNG 搜索', `<p class="tiny-muted">填写已部署实例的基础地址；实例需要启用 JSON 搜索格式。测试会发送固定的公开词条，不会保存密钥。</p><div class="form-field"><label>实例地址</label><input class="form-input" id="searxng-endpoint" value="${escapeHtml(savedEndpoint)}" placeholder="例如：http://127.0.0.1:8080" /></div><div class="finding-item" id="searxng-status"><h4>尚未连接 SearXNG</h4><p>连接成功后，新对话的联网搜索会使用该实例。</p></div><p class="tiny-muted" style="margin-top:10px"><a href="https://github.com/searxng/searxng" target="_blank" rel="noopener noreferrer">查看 SearXNG 项目 ↗</a></p>`, { footer:`<button class="secondary-button" data-action="close-modal">关闭</button><button class="primary-button" data-action="searxng-connect">测试并连接</button>` });
    apiRequest('/api/search/status').then((status)=>{const input=$('#searxng-endpoint'),box=$('#searxng-status');if(input&&status.configuredEndpoint){input.value=status.configuredEndpoint;storage.write('searxngEndpoint',status.configuredEndpoint);}if(box){if(status.connected&&status.provider==='SearXNG')box.innerHTML=`<h4>SearXNG 已连接</h4><p>${escapeHtml(status.endpoint)}</p>`;else if(status.configuredEndpoint)box.innerHTML=`<h4>已保存实例地址，服务尚未连接</h4><p>服务重启后请重新测试连接。</p>`;}}).catch(()=>{});
  }
  async function testSearxngConnection() {
    const endpoint=$('#searxng-endpoint')?.value.trim()||'';
    if(!endpoint){toast('请填写 SearXNG 实例地址。');return;}
    const box=$('#searxng-status');if(box)box.innerHTML='<h4>正在测试 SearXNG…</h4><p>正在请求固定的公开搜索词。</p>';
    try{
      const result=await apiRequest('/api/search/searxng/test',{method:'POST',body:{endpoint}});
      storage.write('searxngEndpoint',result.endpoint);if(box)box.innerHTML=`<h4>SearXNG 已连接</h4><p>检索到 ${Number(result.resultCount)||0} 条结果；联网搜索会使用此实例。</p>`;
      toast('SearXNG 已连接，可在新对话中使用。');
    }catch(error){if(box)box.innerHTML=`<h4>连接失败</h4><p>${escapeHtml(error.message)}</p>`;toast(`SearXNG 连接失败：${error.message}`);}
  }
  async function testWebSearchConnection() {
    const apiKey=$('#web-search-key')?.value.trim()||'';
    if(!apiKey){toast('请填写 Tavily Search API Key。');return;}
    const box=$('#web-search-status');if(box)box.innerHTML='<h4>正在测试搜索连接…</h4><p>正在发送固定的公开文档搜索词。</p>';
    try{
      const result=await apiRequest('/api/search/test',{method:'POST',body:{apiKey}});
      $('#web-search-key').value='';if(box)box.innerHTML=`<h4>联网搜索已连接 · ${escapeHtml(result.provider)}</h4><p>测试检索到 ${Number(result.resultCount)||0} 条网页结果；密钥只保存在当前服务进程内存。</p>`;
      toast('联网搜索已连接，可在新对话中使用。');
    }catch(error){if(box)box.innerHTML=`<h4>搜索连接失败</h4><p>${escapeHtml(error.message)}</p>`;toast(`搜索连接失败：${error.message}`);}
  }
  const channelPlatforms = [
    { id:'wecom', name:'企业微信', short:'企微', description:'企业内部应用与智能机器人', consoleUrl:'https://work.weixin.qq.com/', docsUrl:'https://developer.work.weixin.qq.com/document/' },
    { id:'dingtalk', name:'钉钉', short:'钉', description:'企业机器人与事件流接入', consoleUrl:'https://open.dingtalk.com/', docsUrl:'https://open.dingtalk.com/document/' },
    { id:'feishu', name:'飞书', short:'飞', description:'自建应用、长连接或 Webhook', consoleUrl:'https://open.feishu.cn/', docsUrl:'https://open.feishu.cn/document/' }
  ];
  function channelModeLabel(bot) {
    if(bot.platform==='wecom')return bot.mode==='wecom_ai'?'企业微信智能机器人':'企业微信自建应用';
    if(bot.platform==='dingtalk')return '钉钉企业机器人';
    return bot.mode==='store_app'?'飞书商店应用':'飞书企业自建应用';
  }
  function renderChannelBotSettings() {
    return `<div class="settings-content channel-settings"><div class="channel-settings-heading"><div><h2>消息平台机器人</h2><p class="tiny-muted">配置企业微信、钉钉和飞书机器人，让团队在常用协作工具中使用天枢助手。</p></div></div><div class="channel-platform-grid">${channelPlatforms.map((platform)=>{
      const bots=channelBots.filter((bot)=>bot.platform===platform.id);
      return `<section class="channel-platform-card"><header class="channel-platform-head"><span class="channel-platform-logo ${platform.id}">${platform.short}</span><div class="channel-platform-copy"><b>${platform.name}</b><small>${platform.description}</small><a href="${platform.docsUrl}" target="_blank" rel="noopener noreferrer">开放平台文档 ↗</a></div><a class="channel-console-link" href="${platform.consoleUrl}" target="_blank" rel="noopener noreferrer" title="打开${platform.name}开放平台">↗</a></header><div class="channel-bot-list">${bots.map((bot)=>`<article class="channel-bot-row"><span class="channel-bot-indicator ${bot.connectionStatus==='credentials_verified'?'':'off'}"></span><div class="channel-bot-copy"><b>${escapeHtml(bot.name)}</b><small>${channelModeLabel(bot)} · ${escapeHtml(bot.config?.model||`${modelConfig.provider} · ${modelConfig.model}`)}</small><em class="${bot.configurationComplete?'pending':'missing'}">${bot.connectionStatus==='credentials_verified'?'凭据已验证 · 消息通道未启动':bot.enabled?(bot.configurationComplete?'天枢已启用 · 尚未验证平台凭据':'配置未完整，暂不能启用'):(bot.configurationComplete?'配置完整 · 尚未验证平台凭据':'草稿 · 待补充配置')}</em></div><div class="channel-bot-actions"><button class="switch channel-enable ${bot.enabled?'on':''}" data-action="channel-toggle" data-id="${bot.id}" aria-label="${bot.enabled?'停用':'启用'}${escapeHtml(bot.name)}" title="${bot.enabled?'停用':'启用'}"></button><button class="channel-text-action" data-action="channel-details" data-id="${bot.id}" title="查看状态和记录">详情</button><button class="channel-text-action" data-action="channel-check" data-id="${bot.id}" title="向平台验证应用凭据">连接测试</button><button class="icon-button tiny" data-action="channel-edit" data-id="${bot.id}" title="编辑" aria-label="编辑">✎</button><button class="icon-button tiny danger" data-action="channel-delete" data-id="${bot.id}" title="删除" aria-label="删除">×</button></div></article>`).join('') || `<div class="channel-empty">尚未配置${platform.name}机器人</div>`}</div><button class="channel-add-button" data-action="channel-add" data-platform="${platform.id}">＋ 添加${platform.name}机器人</button></section>`;
    }).join('')}</div><div class="channel-demo-note"><b>连接状态说明</b><span>“连接测试”会向平台申请短期访问令牌以验证应用凭据，不会发送消息。凭据仅保存在当前服务进程内；重启后需重新输入。真实消息收发仍需启动通道适配器；Webhook 回调还需要已部署且可公网访问的地址。</span></div></div>`;
  }
  function defaultChannelMode(platform) { return platform==='wecom'?'wecom_app':platform==='feishu'?'self_built':'dingtalk_robot'; }
  function channelField(key,label,value='',required=false,placeholder='',conditional='') {
    return `<div class="form-field" ${conditional?`data-channel-show-if="${conditional}"`:''}><label>${label}${required?' *':''}</label><input class="form-input" data-channel-config="${key}" value="${escapeHtml(value)}" placeholder="${escapeHtml(placeholder)}" ${required?'required':''} /></div>`;
  }
  function channelSecretField(key,label,required,credentialsReady,conditional='') {
    const placeholder=credentialsReady?'已保存在当前服务进程；留空保留现值':'从平台控制台复制粘贴';
    return `<div class="form-field" ${conditional?`data-channel-show-if="${conditional}"`:''}><label>${label}${required&&!credentialsReady?' *':''}</label><input class="form-input" type="password" autocomplete="new-password" data-channel-secret="${key}" placeholder="${placeholder}" ${required&&!credentialsReady?'required':''} /></div>`;
  }
  function channelSelectField(key,label,options,value,conditional='') {
    return `<div class="form-field" ${conditional?`data-channel-show-if="${conditional}"`:''}><label>${label}</label><select class="form-select" data-channel-config="${key}">${options.map(([option,text])=>`<option value="${option}" ${option===value?'selected':''}>${text}</option>`).join('')}</select></div>`;
  }
  function channelCheckField(key,label,checked,description='') {
    return `<label class="channel-check-field"><input type="checkbox" data-channel-config="${key}" ${checked?'checked':''}/><span><b>${label}</b>${description?`<small>${description}</small>`:''}</span></label>`;
  }
  function renderChannelPlatformFields(platform,mode,bot) {
    const credentialsReady=Boolean(bot?.configurationComplete&&bot.mode===mode),config=bot?.config||{};
    let modePicker='',fields='';
    if(platform==='wecom'){
      modePicker=channelSelectField('__mode','机器人类型',[['wecom_app','企业微信自建应用'],['wecom_ai','企业微信智能机器人']],mode);
      if(mode==='wecom_ai'){
        fields=channelField('botId','机器人 ID',config.botId||'',!credentialsReady,'如 wwb...')+channelField('robotName','机器人名称',config.robotName||'',true,'与企业微信机器人名称一致')+channelSecretField('botSecret','机器人 Secret',true,credentialsReady)+channelSelectField('receiveMode','消息接收方式',[['websocket','WebSocket 长连接（推荐）'],['webhook','Webhook 回调']],config.receiveMode||'websocket')+channelField('corpId','企业 ID',config.corpId||'',true,'用于 Webhook 回调校验','receiveMode:webhook')+channelSecretField('token','回调 Token',true,credentialsReady,'receiveMode:webhook')+channelSecretField('encodingAesKey','EncodingAESKey',true,credentialsReady,'receiveMode:webhook');
      }else{
        fields=channelField('corpId','企业 ID（CorpID）',config.corpId||'',true,'企业微信管理后台 → 我的企业')+channelField('agentId','应用 AgentId',config.agentId||'',true,'企业微信应用详情')+channelSecretField('appSecret','应用 Secret',true,credentialsReady)+channelSecretField('token','回调 Token',true,credentialsReady)+channelSecretField('encodingAesKey','消息加解密密钥（EncodingAESKey）',true,credentialsReady)+channelField('apiBaseUrl','API Base URL',config.apiBaseUrl||'https://qyapi.weixin.qq.com/cgi-bin',false,'可选，默认使用企业微信官方 API');
      }
    }else if(platform==='dingtalk'){
      modePicker='<div class="channel-mode-note"><b>事件流长连接</b><small>钉钉机器人通过企业应用凭据建立事件流连接。</small></div>';
      fields=channelField('clientId','Client ID / AppKey',config.clientId||'',!credentialsReady,'钉钉开放平台应用凭证')+channelSecretField('clientSecret','Client Secret / AppSecret',true,credentialsReady)+channelField('robotCode','Robot Code',config.robotCode||'',!credentialsReady,'机器人唯一标识')+channelField('robotName','机器人名称',config.robotName||'',false,'用于展示与群聊识别')+channelCheckField('markdownCard','启用 Markdown 卡片回复',config.markdownCard!==false,'需在钉钉应用中开通机器人卡片相关权限');
    }else{
      modePicker=channelSelectField('__mode','应用类型',[['self_built','企业自建应用'],['store_app','商店应用']],mode);
      fields=channelField('appId','App ID',config.appId||'',!credentialsReady,'飞书开放平台 → 凭证与基础信息')+channelSecretField('appSecret','App Secret',true,credentialsReady)+channelField('botName','机器人名称',config.botName||'',true,'必须与飞书应用中的机器人名称一致')+channelSelectField('domain','开放平台域名',[['feishu','飞书（中国大陆）'],['lark','Lark（国际版）']],config.domain||'feishu')+channelSelectField('receiveMode','消息接收方式',[['websocket','WebSocket 长连接（推荐）'],['webhook','Webhook 回调']],config.receiveMode||'websocket');
      fields+=channelSecretField('verificationToken','Verification Token',false,credentialsReady,'receiveMode:webhook')+channelSecretField('encryptKey','Encrypt Key（可选）',false,credentialsReady,'receiveMode:webhook')+`<small class="channel-field-hint" data-channel-show-if="receiveMode:webhook">Webhook 模式至少填写 Verification Token 或 Encrypt Key。</small>`;
      fields+=channelCheckField('enableStreamReply','启用流式卡片回复',config.enableStreamReply!==false,'以卡片形式逐步更新机器人回复');
    }
    return `<div class="channel-config-grid">${modePicker}${fields}</div>`;
  }
  const channelRouteTargets = [['assistant','天枢 AI 助手'],['intake','小枢 · 需求校验'],['delivery','小通 · 交付协调'],['network','小网 · 网络运维'],['analysis','小数 · 数据分析'],['service','小服 · 客户服务'],['office','小助 · 内部协同'],['human_review','人工审核队列'],['ignore','忽略此类事件']];
  function channelRoutingFields(routing={}) {
    const routes=[['direct_message','收到私聊消息'],['group_mention','群聊 @ 机器人'],['service_event','工单/服务状态事件'],['fallback','未匹配事件']];
    const defaults={direct_message:'assistant',group_mention:'assistant',service_event:'delivery',fallback:'human_review'};
    return `<div class="channel-routing-grid">${routes.map(([event,label])=>`<label class="channel-route-row"><span><b>${label}</b><small>${event==='service_event'?'平台适配器接入后用于通知和状态协同':event==='fallback'?'未命中其他规则时使用':'按平台权限与事件订阅情况触发'}</small></span><select class="form-select" data-channel-route="${event}">${channelRouteTargets.map(([target,name])=>`<option value="${target}" ${(routing[event]||defaults[event])===target?'selected':''}>${name}</option>`).join('')}</select></label>`).join('')}</div><div class="channel-setup-note">事件路由会随配置保存；平台适配器接入后生效。外发客户消息、工单变更等操作仍需按业务规则进行人工确认。</div>`;
  }
  function setChannelWizardStep(step) {
    channelWizardStep=Math.max(1,Math.min(3,step));
    $$('[data-channel-wizard-step]').forEach((panel)=>panel.classList.toggle('hidden',Number(panel.dataset.channelWizardStep)!==channelWizardStep));
    $$('[data-channel-step]').forEach((button)=>{button.classList.toggle('active',Number(button.dataset.channelStep)===channelWizardStep);button.setAttribute('aria-current',Number(button.dataset.channelStep)===channelWizardStep?'step':'false');});
    const previous=$('[data-action="channel-step-prev"]'),next=$('[data-action="channel-step-next"]'),saveActions=$$('.channel-save-actions');
    if(previous)previous.classList.toggle('hidden',channelWizardStep===1);
    if(next)next.classList.toggle('hidden',channelWizardStep===3);
    saveActions.forEach((element)=>element.classList.toggle('hidden',channelWizardStep!==3));
  }
  function validateChannelWizardStep(step) {
    if(step===1){if(!$('#channel-bot-name')?.value.trim()){toast('先填写机器人名称。');$('#channel-bot-name')?.focus();return false;}if(!$('#channel-platform')?.value&&!channelBots.find((item)=>item.id===$('[data-action="channel-save"]')?.dataset.id)?.platform){toast('请选择消息平台。');return false;}return true;}
    if(step===2){const missing=$$('#channel-platform-fields [required]').filter((field)=>!field.closest('.hidden')&&!field.value.trim());if(missing.length){missing[0].focus();toast('请补齐平台必填项后继续。');return false;}return true;}
    return true;
  }
  function openChannelBotDialog(editId='',initialPlatform='wecom') {
    const bot=channelBots.find((item)=>item.id===editId)||null;
    const platform=bot?.platform||initialPlatform;
    channelWizardStep=1;
    const title=bot?'配置机器人':'添加机器人';
    const platformOptions=channelPlatforms.map((item)=>`<option value="${item.id}" ${item.id===platform?'selected':''}>${item.name}</option>`).join('');
    const defaultRouting={direct_message:'assistant',group_mention:'assistant',service_event:'delivery',fallback:'human_review',...(bot?.routing||{})};
    openModal(title,`<div class="channel-form"><p class="tiny-muted">按步骤完成平台配置与事件去向。密钥保存后不会回显。</p><nav class="channel-stepper" aria-label="机器人接入步骤"><span data-channel-step="1">1　基本信息</span><i></i><span data-channel-step="2">2　平台凭据</span><i></i><span data-channel-step="3">3　事件路由</span></nav><section class="channel-wizard-panel" data-channel-wizard-step="1"><h3>基本信息</h3><div class="channel-config-grid"><div class="form-field"><label>机器人名称 *</label><input class="form-input" id="channel-bot-name" value="${escapeHtml(bot?.name||'')}" placeholder="例如：天枢政企助手" required /></div><div class="form-field"><label>消息平台 *</label>${bot?`<div class="channel-static-platform">${channelPlatforms.find((item)=>item.id===platform)?.name||platform}</div>`:`<select class="form-select" id="channel-platform">${platformOptions}</select>`}</div><div class="form-field"><label>回复范围</label><select class="form-select" id="channel-reply-scope"><option value="private_and_mentioned" ${bot?.config?.replyScope!=='private_only'?'selected':''}>私聊 + 群聊（仅在 @ 机器人时回复）</option><option value="private_only" ${bot?.config?.replyScope==='private_only'?'selected':''}>仅私聊</option></select></div><div class="form-field"><label>默认模型</label><div class="channel-static-platform">${escapeHtml(modelConfig.provider)} · ${escapeHtml(modelConfig.model)}<small>当前统一使用工作台默认模型</small></div></div></div></section><section class="channel-wizard-panel hidden" data-channel-wizard-step="2"><h3>平台凭据与连接方式</h3><div id="channel-platform-fields">${renderChannelPlatformFields(platform,bot?.mode||defaultChannelMode(platform),bot)}</div><div class="channel-setup-note">平台应用需要先在对应开放平台创建。保存的密钥留在本地服务进程内；生产部署应使用密钥管理服务。</div></section><section class="channel-wizard-panel hidden" data-channel-wizard-step="3"><h3>事件路由</h3><p class="tiny-muted">选择各类平台事件由哪个业务 Agent 或人工队列接手。</p>${channelRoutingFields(defaultRouting)}<div class="channel-runtime-preview"><b>运行方式</b><span>保存后先作为草稿保留；启用只改变天枢内配置状态，真实收发仍需部署平台适配器。</span></div></section></div>`,{footer:`<button class="secondary-button" data-action="close-modal">取消</button><button class="secondary-button hidden" data-action="channel-step-prev">上一步</button><button class="primary-button" data-action="channel-step-next">下一步</button><button class="secondary-button channel-draft-action" data-action="channel-save" data-id="${bot?.id||''}" data-draft="true">保存草稿</button><div class="channel-save-actions hidden"><button class="primary-button" data-action="channel-save" data-id="${bot?.id||''}" data-enable="true">保存并启用</button></div>`});
    const platformSelect=$('#channel-platform');
    const drawFields=(nextPlatform,nextMode)=>{
      $('#channel-platform-fields').innerHTML=renderChannelPlatformFields(nextPlatform,nextMode,bot);
      const modeSelect=$('#channel-platform-fields [data-channel-config="__mode"]');
      if(modeSelect)modeSelect.addEventListener('change',()=>drawFields(nextPlatform,modeSelect.value));
      $$('#channel-platform-fields [data-channel-config="receiveMode"]').forEach((el)=>el.addEventListener('change',syncChannelConditionalFields));
      syncChannelConditionalFields();
    };
    if(platformSelect)platformSelect.addEventListener('change',()=>drawFields(platformSelect.value,defaultChannelMode(platformSelect.value)));
    drawFields(platform,bot?.mode||defaultChannelMode(platform));
    setChannelWizardStep(1);
  }
  function syncChannelConditionalFields() {
    $$('#channel-platform-fields [data-channel-show-if]').forEach((field)=>{
      const [key,value]=field.dataset.channelShowIf.split(':');
      const control=$(`#channel-platform-fields [data-channel-config="${CSS.escape(key)}"]`);
      field.classList.toggle('hidden',!control||control.value!==value);
    });
  }
  async function saveChannelBot(id='',enable=false,draft=false) {
    const existing=channelBots.find((item)=>item.id===id);
    const platform=channelBots.find((item)=>item.id===id)?.platform||$('#channel-platform')?.value||'wecom';
    const config={replyScope:$('#channel-reply-scope').value};let mode=defaultChannelMode(platform);
    $$('#channel-platform-fields [data-channel-config]').forEach((field)=>{
      const key=field.dataset.channelConfig;
      if(key==='__mode'){mode=field.value;return;}
      config[key]=field.type==='checkbox'?field.checked:field.value.trim();
    });
    const credentials={};
    $$('#channel-platform-fields [data-channel-secret]').forEach((field)=>{if(field.value.trim())credentials[field.dataset.channelSecret]=field.value.trim();});
    const routing=Object.fromEntries($$('[data-channel-route]').map((field)=>[field.dataset.channelRoute,field.value]));
    const body={platform,name:$('#channel-bot-name').value.trim(),mode,config,credentials,routing,enabled:draft?false:(enable?true:Boolean(existing?.enabled))};
    if(!body.name){toast('请填写配置名称。');$('#channel-bot-name').focus();return;}
    try{
      let saved;
      if(location.protocol==='file:')throw new Error('机器人凭据需要由本地服务端安全保管。请使用 node server.js 启动 Unicom 天枢后再保存。');
      saved=await apiRequest(id?`/api/channel-bots/${encodeURIComponent(id)}`:'/api/channel-bots',{method:id?'PUT':'POST',body});
      if(id)channelBots=channelBots.map((item)=>item.id===id?saved:item);else channelBots.unshift(saved);
      closeModal();openSettings();toast(body.enabled?'机器人配置已保存并启用。':'机器人草稿已保存。');
    }catch(error){toast(error.message);}
  }
  async function checkChannelBot(id='') {
    const bot=channelBots.find((item)=>item.id===id);if(!bot)return;
    try{
      const result=await apiRequest(`/api/channel-bots/${encodeURIComponent(id)}/check`,{method:'POST',body:{}});
      if(result.bot)channelBots=channelBots.map((item)=>item.id===id?result.bot:item);
      openModal('平台连接测试',`<div class="channel-check-result"><span class="channel-check-mark">✓</span><h3>平台凭据验证成功</h3><p>${escapeHtml(result.message||'平台已接受应用凭据。')}</p><small>此测试只申请访问令牌，不会给客户或群聊发送消息。机器人消息收发与事件同步仍需配置回调/长连接适配器。</small></div>`,{small:true,footer:`<button class="primary-button" data-action="channel-settings-back">返回机器人接入</button>`});
    }catch(error){try{const result=await apiRequest('/api/channel-bots',{method:'GET'});if(Array.isArray(result.items))channelBots=result.items;}catch{}openModal('平台连接测试未通过',`<div class="channel-check-result"><span class="channel-check-mark error">!</span><h3>暂未验证成功</h3><p>${escapeHtml(error.message)}</p><small>确认 App ID / Secret、企业 ID、应用权限和服务端网络后可重新测试。此次检查没有发送消息。</small></div>`,{small:true,footer:`<button class="primary-button" data-action="channel-settings-back">返回机器人接入</button>`});}
  }
  async function openChannelBotDetails(id='') {
    const bot=channelBots.find((item)=>item.id===id);if(!bot)return;
    try{
      const result=await apiRequest(`/api/channel-bots/${encodeURIComponent(id)}/activity`,{method:'GET'});
      const checkedAt=bot.lastCheckAt?new Date(bot.lastCheckAt).toLocaleString('zh-CN'):'尚未检查';
      const checkStatus=!bot.credentialsReady&&bot.lastCheckAt?'需重新填写密钥（上次平台验证成功）':({unchecked:'尚未检查',configuration_only:'必填字段完整（未测平台连接）',authenticated:'平台应用凭据验证成功',adapter_required:'需要安装对应长连接适配器',connection_failed:'平台凭据或网络连接失败',incomplete:'必填字段不完整',credentials_missing:'需要重新填写密钥'}[bot.lastCheckStatus]||bot.lastCheckStatus);
      const events=(result.items||[]).map((item)=>`<article class="channel-activity-row"><i class="${item.type==='check_failed'?'error':item.type==='check_passed'?'success':''}"></i><div><b>${escapeHtml(item.detail)}</b><small>${new Date(item.createdAt).toLocaleString('zh-CN')}</small></div></article>`).join('')||'<div class="channel-empty">暂无配置操作记录</div>';
      openModal('机器人运行详情',`<div class="channel-runtime-detail"><div class="channel-runtime-banner"><span class="channel-bot-indicator ${bot.connectionStatus==='credentials_verified'?'':'off'}"></span><div><b>应用凭据：${bot.connectionStatus==='credentials_verified'?'已验证':'未验证'}</b><small>凭据验证只确认平台接受应用身份，不代表机器人消息长连接已运行。</small></div></div><div class="channel-runtime-metrics"><div><small>天枢配置</small><b>${bot.enabled?'已启用':bot.enabledConfigured?'启用待凭据':'草稿 / 已停用'}</b></div><div><small>平台类型</small><b>${escapeHtml(channelModeLabel(bot))}</b></div><div><small>配置完整性</small><b>${bot.configurationComplete?'必填项完整':'待补充凭据或字段'}</b></div><div><small>最近连接测试</small><b>${escapeHtml(checkStatus)}</b><small>${escapeHtml(checkedAt)}</small></div><div><small>消息收发量</small><b>尚未采集</b></div><div><small>延迟与最近错误</small><b>尚未采集</b></div></div><div class="channel-runtime-section"><h3>配置活动记录</h3>${events}</div><div class="channel-setup-note">消息量、连接延迟、平台事件和运行错误将在通道适配器接入后采集。</div></div>`,{small:true,footer:`<button class="secondary-button" data-action="channel-check" data-id="${bot.id}">测试平台连接</button><button class="primary-button" data-action="close-modal">关闭</button>`});
    }catch(error){toast(error.message);}
  }
  async function toggleChannelBot(id='') {
    const bot=channelBots.find((item)=>item.id===id);if(!bot)return;
    try{
      const updated=await apiRequest(`/api/channel-bots/${encodeURIComponent(id)}`,{method:'PUT',body:{enabled:!bot.enabled}});
      channelBots=channelBots.map((item)=>item.id===id?updated:item);openSettings();toast(updated.enabled?'机器人配置已启用。':'机器人配置已停用。');
    }catch(error){toast(error.message);}
  }
  function confirmDeleteChannelBot(id='') {
    const bot=channelBots.find((item)=>item.id===id);if(!bot)return;
    openModal('删除机器人配置',`<p class="summary-copy">确定删除「${escapeHtml(bot.name)}」吗？此操作会同时清除当前服务进程中的凭据。</p><p class="tiny-muted">删除后需要重新填写平台配置才能再次使用。</p>`,{small:true,footer:`<button class="secondary-button" data-action="close-modal">取消</button><button class="danger-button" data-action="channel-delete-confirm" data-id="${bot.id}">删除配置</button>`});
  }
  async function deleteChannelBot(id='') {
    try{
      if(location.protocol==='file:')throw new Error('请通过本地服务启动后管理机器人配置。');
      await apiRequest(`/api/channel-bots/${encodeURIComponent(id)}`,{method:'DELETE'});
      channelBots=channelBots.filter((item)=>item.id!==id);closeModal();openSettings();toast('机器人配置已删除。');
    }catch(error){toast(error.message);}
  }
  function renderSkillsSettings() {
    const groups=[...new Set(skillCatalog.map((skill)=>skill.category))];
    return `<div class="settings-content"><h2>技能</h2><p class="tiny-muted">技能为对话提供可复用的任务规则。开启后可在新对话「＋ → 技能」中选择；联网和 GitHub 搜索还依赖对应插件服务。</p>${groups.map((group)=>`<section class="catalog-group"><h3>${escapeHtml(group)}</h3>${skillCatalog.filter((skill)=>skill.category===group).map((skill)=>`<div class="catalog-row"><div><b>${escapeHtml(skill.name)}</b><small>${escapeHtml(skill.description)}</small></div><button class="switch ${skillConfig[skill.id]!==false?'on':''}" data-action="skill-toggle" data-id="${skill.id}" aria-label="${skillConfig[skill.id]!==false?'停用':'启用'}${escapeHtml(skill.name)}"></button></div>`).join('')}</section>`).join('')}</div>`;
  }
  function renderPluginsSettings() {
    const groups=[...new Set(pluginCatalog.map((plugin)=>plugin.category))];
    return `<div class="settings-content"><h2>插件与连接器</h2><p class="tiny-muted">插件连接外部模型、搜索源、知识库或消息平台。未部署或未授权的项目会标为待配置，不会在对话中假装可用。</p>${groups.map((group)=>`<section class="plugin-group"><h3>${escapeHtml(group)}</h3><div class="plugin-catalog">${pluginCatalog.filter((plugin)=>plugin.category===group).map((plugin)=>{const statusClass=plugin.state==='公开 API 可用'?'green':/待部署|待评估|候选|需要连接/.test(plugin.state)?'amber':'blue';return `<article class="plugin-card"><div class="plugin-card-top"><span class="plugin-mark">${escapeHtml(plugin.name.slice(0,1))}</span><div><b>${escapeHtml(plugin.name)}</b><small>${escapeHtml(plugin.category)}</small></div><span id="plugin-status-${plugin.id}" class="tag ${statusClass}">${escapeHtml(plugin.state)}</span></div><p>${escapeHtml(plugin.description)}</p><div class="plugin-card-actions">${plugin.action?`<button class="secondary-button" data-action="${plugin.action}">${plugin.action==='channel-manage'?'管理接入':plugin.action==='open-knowledge'?'打开知识库':plugin.action==='web-search-settings'?'配置搜索':plugin.action==='searxng-settings'?'配置实例':plugin.action==='model-settings'?'配置模型':plugin.action==='skill-picker'?'在对话中选择技能':'打开'}</button>`:''}${plugin.url?`<a class="text-button" href="${escapeHtml(plugin.url)}" target="_blank" rel="noopener noreferrer">查看项目 ↗</a>`:''}</div></article>`;}).join('')}</div></section>`).join('')}</div>`;
  }
  function openChatSkillPicker() {
    let chat=chats.find((item)=>item.id===activeChat);if(!chat){newChat();chat=chats.find((item)=>item.id===activeChat);}
    chat.skills=Array.isArray(chat.skills)?chat.skills:[];
    openModal('选择对话技能', `<p class="tiny-muted">选中的技能会随本段对话持续生效；可在输入框上方移除。</p><div class="skill-picker-list">${skillCatalog.filter((skill)=>skillConfig[skill.id]!==false).map((skill)=>`<button class="skill-picker-option ${chat.skills.includes(skill.id)?'selected':''}" data-chat-skill="${skill.id}"><span class="skill-check">${chat.skills.includes(skill.id)?'✓':''}</span><span><b>${escapeHtml(skill.name)}</b><small>${escapeHtml(skill.description)}</small></span></button>`).join('')||'<div class="empty-state">当前没有启用的技能，请先到设置 → 技能中开启。</div>'}</div>`, { footer:`<button class="secondary-button" data-action="close-modal">完成</button><button class="text-button" data-action="settings-skills">管理技能</button>` });
  }
  function openSettings() {
    const tabs = ['通用','外观','模型配置','技能','插件','机器人接入','通知','数据与隐私','帮助与更新'];
    const content = currentSettingsTab === '机器人接入' ? renderChannelBotSettings() : currentSettingsTab === '模型配置' ? `<div class="settings-content"><h2>模型与连接</h2><p class="tiny-muted">选择模型服务商，自定义模型 ID 与 API 地址，测试连接后即可作为新对话和 HR 助手的当前默认模型。</p><div class="provider-list">${MODEL_PROVIDER_CATALOG.map((provider)=>`<div class="provider-row"><span class="provider-logo">${escapeHtml((provider.label||provider.id)[0])}</span><div class="provider-info"><b>${escapeHtml(provider.label||provider.id)} · ${escapeHtml(provider.model||'自定义模型 ID')}</b><small>${escapeHtml(provider.endpoint||'可选 SiliconFlow、OpenRouter、Ollama、LM Studio 或其他兼容地址')}</small></div>${modelConfig.provider===provider.id?'<span class="tag green">当前默认</span>':''}<button class="secondary-button" data-action="model-settings" data-provider="${escapeHtml(provider.id)}">配置</button></div>`).join('')}</div><div class="setting-row"><div><b>当前默认模型</b><small>${escapeHtml(MODEL_PROVIDER_CATALOG.find((item)=>item.id===modelConfig.provider)?.label||modelConfig.provider)} · ${escapeHtml(modelConfig.model)}　<span id="model-runtime-status" class="tag amber">检查连接状态…</span></small></div><button class="secondary-button" data-action="model-settings" data-provider="${escapeHtml(modelConfig.provider)}">修改配置</button></div></div>` : currentSettingsTab === '技能' ? renderSkillsSettings() : currentSettingsTab === '插件' ? renderPluginsSettings() : currentSettingsTab === '外观' ? `<div class="settings-content"><h2>外观设置</h2><div class="setting-row"><div><b>主题模式</b><small>选择天枢工作台的显示主题</small></div><select class="form-select" id="theme-select"><option value="dark" ${theme === 'dark' ? 'selected' : ''}>深色</option><option value='light' ${theme === 'light' ? 'selected' : ''}>浅色</option><option value="system">跟随系统</option></select></div><div class="setting-row"><div><b>减少动态效果</b><small>降低页面转场与数字动画</small></div><button class="switch" data-action="toggle-switch"></button></div></div>` : currentSettingsTab === '帮助与更新' ? `<div class="settings-content"><h2>帮助与更新</h2><div class="profile-info-card"><small>当前版本</small><b>Unicom 天枢 · 演示原型 0.1.0</b><p class="tiny-muted">本地浏览器原型，使用模拟数据。</p></div><div class="setting-row"><div><b>功能指南</b><small>了解工单、消息和数字员工工区的使用方式</small></div><button class="secondary-button" data-action="help-guide">查看指南</button></div><div class="setting-row"><div><b>检查更新</b><small>当前为本地演示版本</small></div><button class="secondary-button" data-action="check-update">检查更新</button></div></div>` : `<div class="settings-content"><h2>${currentSettingsTab}设置</h2>${(currentSettingsTab === '通用' ? [['默认工作区','联通政企服务部'],['默认角色','客户经理'],['快捷键','启用 Ctrl K 快速新对话']] : currentSettingsTab === '通知' ? [['工单状态变化','接收工单退回、转派和完成提醒'],['客户消息','接收客户跟进与回复提醒'],['运营日报','每日 18:00 生成服务运营摘要']] : [['演示数据','数据保存在当前浏览器 localStorage'],['清除演示数据','恢复初始工单与会话']]).map(([title,desc]) => `<div class="setting-row"><div><b>${title}</b><small>${desc}</small></div><button class="switch on" data-action="toggle-switch"></button></div>`).join('')}</div>`;
    openModal('设置', `<div class="settings-layout"><nav class="settings-nav">${tabs.map((tab) => `<button class="${currentSettingsTab === tab ? 'active' : ''}" data-settings-tab="${tab}">${tab}</button>`).join('')}</nav>${content}</div>`, { footer: `<button class="secondary-button" data-action="close-modal">关闭</button>` });
    if(currentSettingsTab==='模型配置'&&location.protocol!=='file:')apiRequest('/api/model/status').then((status)=>{const badge=$('#model-runtime-status');if(badge){badge.textContent=status.connected?`已连接 · ${status.provider}`:'未连接';badge.className=`tag ${status.connected?'green':'amber'}`;}}).catch(()=>{const badge=$('#model-runtime-status');if(badge){badge.textContent='服务不可用';badge.className='tag amber';}});
    if(currentSettingsTab==='插件'&&location.protocol!=='file:'){
      apiRequest('/api/model/status').then((status)=>{const badge=$('#plugin-status-deepseek');if(badge){badge.textContent=status.connected?'已连接': '待连接';badge.className=`tag ${status.connected?'green':'amber'}`;}}).catch(()=>{});
      apiRequest('/api/search/status').then((status)=>{const builtin=$('#plugin-status-builtin-search'),tavily=$('#plugin-status-tavily'),searxng=$('#plugin-status-searxng');if(builtin){builtin.textContent=status.connected&&status.provider==='Tavily'?'可用 · Tavily':status.connected&&status.provider==='SearXNG'?'可用 · SearXNG':'已启用 · 免配置';builtin.className='tag green';}if(tavily){const active=status.provider==='Tavily';tavily.textContent=active?'当前使用':'可选增强';tavily.className=`tag ${active?'green':'blue'}`;}if(searxng){const active=status.provider==='SearXNG';searxng.textContent=active?'当前使用':status.configuredEndpoint?'已配置 · 待连接':'可选 · 自托管';searxng.className=`tag ${active?'green':'blue'}`;}}).catch(()=>{});
    }  }
  function toggleProfile() {
    const pop = $('#profile-popover');
    if (!pop.classList.contains('hidden')) { pop.classList.add('hidden'); return; }
    pop.innerHTML = `<div class="profile-info-card" style="display:flex;align-items:center;gap:10px;margin-bottom:5px"><span class="avatar">林</span><div><b>林知夏</b><small>客户经理 · 联通政企服务部</small></div></div><button class="profile-menu-item" data-action="profile-home">◉　个人主页</button><button class="profile-menu-item" data-action="settings">⚙　设置中心</button><button class="profile-menu-item" data-action="theme-menu">◐　切换主题 <small>${theme === 'dark' ? '深色' : '浅色'}</small></button><div class="profile-menu-separator"></div><button class="profile-menu-item" data-action="help-guide">⌘　帮助与更新</button><button class="profile-menu-item" data-action="check-update">↻　检查更新 <small>0.1.0</small></button>`;
    pop.classList.remove('hidden');
  }

  document.addEventListener('click', (event) => {
    const insightRow = event.target.closest('.insight-row');
    if (insightRow && !event.target.closest('[data-action]')) { expandedInsight = expandedInsight === insightRow.dataset.insight ? '' : insightRow.dataset.insight; render(); return; }
    const analyticsTabEl = event.target.closest('[data-analytics-tab]');
    if (analyticsTabEl) { analyticsTab = analyticsTabEl.dataset.analyticsTab; if(analyticsTab==='人力资源')loadAnalyticsPersonnel(); render(); return; }
    const hrTabEl=event.target.closest('[data-hr-tab]');
    if(hrTabEl){hrTab=hrTabEl.dataset.hrTab;storage.write('hrTab',hrTab);if(hrTab==='quality'&&hrDemoRole==='hr_admin')refreshHrData().then(()=>{if(route==='knowledge')render();});render();return;}
    const hrStatusEl=event.target.closest('[data-hr-status]');
    if(hrStatusEl){hrArticleStatusFilter=hrStatusEl.dataset.hrStatus;render();return;}
    const hrConsultationFilterEl=event.target.closest('[data-hr-consultation-filter]');
    if(hrConsultationFilterEl){hrConsultationFilter=hrConsultationFilterEl.dataset.hrConsultationFilter;render();return;}
    const kbCategory = event.target.closest('[data-kb-category]');
    if (kbCategory) { knowledgeCategory = kbCategory.dataset.kbCategory; render(); return; }
    const kbNode = event.target.closest('[data-kb-node]');
    if (kbNode) { knowledgeSelectedId = kbNode.dataset.kbNode; render(); return; }
    const earlyAction = event.target.closest('[data-action="chat-menu"]');
    if (earlyAction) {
      event.stopPropagation();
      openModal('对话管理', `<p class="subheading">你可以重命名或删除这段本地演示对话。</p><input class="form-input" id="rename-chat" value="${escapeHtml(chats.find((c) => c.id === earlyAction.dataset.id)?.title || '')}" />`, { small: true, footer: `<button class="secondary-button" data-action="close-modal">取消</button><button class="secondary-button" data-action="delete-chat" data-id="${earlyAction.dataset.id}">删除</button><button class="primary-button" data-action="rename-chat-save" data-id="${earlyAction.dataset.id}">重命名</button>` });
      return;
    }
    const chatSkillEl = event.target.closest('[data-chat-skill]');
    if (chatSkillEl) { const chat=chats.find((item)=>item.id===activeChat); if(chat){chat.skills=Array.isArray(chat.skills)?chat.skills:[];const id=chatSkillEl.dataset.chatSkill;chat.skills=chat.skills.includes(id)?chat.skills.filter((item)=>item!==id):[...chat.skills,id];persist();openChatSkillPicker();} return; }
    const removeSkill = event.target.closest('[data-remove-skill]');
    if (removeSkill) { const chat=chats.find((item)=>item.id===activeChat); if(chat)chat.skills=(chat.skills||[]).filter((id)=>id!==removeSkill.dataset.removeSkill); persist(); render(); return; }
    const removeChip = event.target.closest('[data-remove-chip]');
    if (removeChip) { const chat=chats.find((item)=>item.id===activeChat); if(chat)chat.tools=(chat.tools||[]).filter((value)=>value!==removeChip.dataset.removeChip); persist(); render(); return; }
    const routeEl = event.target.closest('[data-route]');
    if (routeEl) { navigate(routeEl.dataset.route); return; }
    if(event.target.closest('[data-order-grid-edit]'))return;
    const orderEl = event.target.closest('[data-order]');
    if (orderEl) { navigate('order', { orderId: orderEl.dataset.order }); return; }
    const chatEl = event.target.closest('[data-chat-id]');
    if (chatEl) { activeChat = chatEl.dataset.chatId; route = 'chat'; render(); return; }
    const agentTabEl=event.target.closest('[data-agent-chat-tab]');
    if(agentTabEl){agentChatTab=agentTabEl.dataset.agentChatTab;renderAgentChatWindow();return;}
    const workerEl = event.target.closest('[data-worker]');
    if (workerEl) { selectWorker(workerEl.dataset.worker,{details:!workerEl.classList.contains('scene-agent-hit')}); return; }
    const messageFilterEl = event.target.closest('[data-message-filter]');
    if (messageFilterEl) { messageFilter = messageFilterEl.dataset.messageFilter; render(); return; }
    const settingsTab = event.target.closest('[data-settings-tab]');
    if (settingsTab) { currentSettingsTab = settingsTab.dataset.settingsTab; openSettings(); return; }
    const prompt = event.target.closest('[data-prompt]');
    if (prompt) { submitMessage(prompt.dataset.prompt); return; }
    const tool = event.target.closest('[data-tool]');
    if (tool) { let chat=chats.find((item)=>item.id===activeChat); if(!chat){newChat();chat=chats.find((item)=>item.id===activeChat);} chat.tools=Array.isArray(chat.tools)?chat.tools:[]; const value=tool.dataset.tool; chat.tools=chat.tools.includes(value)?chat.tools.filter((item)=>item!==value):[...chat.tools,value]; $('#tool-menu').classList.add('hidden'); persist(); render(); toast(`${value}模式已${chat.tools.includes(value)?'启用':'关闭'}`); return; }
    const actionEl = event.target.closest('[data-action]'); if (!actionEl) { if (!event.target.closest('#profile-popover')) $('#profile-popover').classList.add('hidden'); return; }
    const action = actionEl.dataset.action;
    if (action === 'backdrop-close' && event.target.closest('.modal')) return;
    switch (action) {
      case 'toggle-sidebar': $('#app').classList.toggle('sidebar-expanded'); break;
      case 'message-filter-collapse': messageFiltersCollapsed=!messageFiltersCollapsed;storage.write('messageFiltersCollapsed',messageFiltersCollapsed);render();break;
      case 'message-filter-side': messageFilterSide=messageFilterSide==='left'?'right':'left';storage.write('messageFilterSide',messageFilterSide);render();break;
      case 'hr-open-enterprise': knowledgeWorkspace='enterprise';storage.write('knowledgeWorkspace',knowledgeWorkspace);render();break;
      case 'hr-workspace-open': knowledgeWorkspace='hr';hrTab='assistant';storage.write('knowledgeWorkspace',knowledgeWorkspace);storage.write('hrTab',hrTab);refreshHrData().then(()=>{if(route==='knowledge')render();});render();break;
      case 'hr-contribute': openHrContributionEditor();break;
      case 'hr-contribute-files': $('#hr-knowledge-file-picker')?.click();break;
      case 'hr-contribution-submit': submitHrContribution();break;
      case 'hr-knowledge-search': runHrKnowledgeSearch($('#hr-knowledge-query')?.value); break;
      case 'hr-query-preset': { const query=actionEl.dataset.value||'';hrQuery=query;render();runHrKnowledgeSearch(query);break; }
      case 'hr-open-consultation': openHrConsultation();break;
      case 'hr-consultation-submit': submitHrConsultation();break;
      case 'hr-feedback': saveHrFeedback(actionEl.dataset.kind||'helpful',actionEl.dataset.id||'');break;
      case 'hr-feedback-draft': openHrKnowledgeGapDraft(actionEl.dataset.query||'',actionEl.dataset.id||'');break;
      case 'hr-refresh': refreshHrData().then(()=>render());break;
      case 'hr-article-new': openHrArticleEditor();break;
      case 'hr-knowledge-import': $('#hr-knowledge-file-picker')?.click();break;
      case 'hr-article-read': openHrArticleRead(actionEl.dataset.id);break;
      case 'hr-article-edit': openHrArticleEditor(actionEl.dataset.id);break;
      case 'hr-article-save': saveHrArticle(actionEl.dataset.id||'');break;
      case 'hr-article-status': confirmHrArticleStatus(actionEl.dataset.id,actionEl.dataset.next);break;
      case 'hr-article-status-confirm': updateHrArticleStatus(actionEl.dataset.id,actionEl.dataset.next);break;
      case 'hr-consultation-reply': openHrConsultationReply(actionEl.dataset.id);break;
      case 'hr-consultation-reply-save': saveHrConsultationReply(actionEl.dataset.id);break;
      case 'hr-consultation-details': openHrConsultationDetails(actionEl.dataset.id);break;
      case 'hr-consultation-start': setHrConsultationStatus(actionEl.dataset.id,'处理中');break;
      case 'knowledge-search': runKnowledgeSearch($('#knowledge-q')?.value); break;
      case 'knowledge-query-preset': { const query=actionEl.dataset.value||''; if($('#knowledge-q'))$('#knowledge-q').value=query; runKnowledgeSearch(query); break; }
      case 'knowledge-clear-search': knowledgeMatches=[];knowledgeQuery='';render();break;
      case 'knowledge-open': knowledgeSelectedId=actionEl.dataset.id;render();break;
      case 'knowledge-sources-toggle': knowledgeSourcesOpen=!knowledgeSourcesOpen;render();break;
      case 'knowledge-graph-fit': knowledgeCategory='全部';knowledgeQuery='';knowledgeMatches=[];render();break;
      case 'knowledge-new': openKnowledgeEditor();break;
      case 'knowledge-edit': openKnowledgeEditor(actionEl.dataset.id);break;
      case 'knowledge-save': {
        const id=actionEl.dataset.id||''; const original=knowledgeArticles.find((item)=>item.id===id);
        const body={title:$('#kb-editor-title').value.trim(),category:$('#kb-editor-category').value.trim()||'未分类',tags:$('#kb-editor-tags').value.split(/[，,]/).map((tag)=>tag.trim()).filter(Boolean),summary:$('#kb-editor-summary').value.trim(),content:$('#kb-editor-content').value,source:original?.source||'天枢企业知识库',sourceType:original?.sourceType||'internal',sourcePath:original?.sourcePath||''};
        if(!body.title||!body.content.trim()){toast('文章标题和 Markdown 正文不能为空。');break;}
        (async()=>{try{const saved=location.protocol==='file:'?{id:id||`kb-${Date.now()}`,...body,updatedAt:new Date().toISOString()}:await apiRequest(id?`/api/knowledge/articles/${encodeURIComponent(id)}`:'/api/knowledge/articles',{method:id?'PUT':'POST',body});if(id){const index=knowledgeArticles.findIndex((item)=>item.id===id);knowledgeArticles[index]=saved;}else knowledgeArticles.unshift(saved);knowledgeSelectedId=saved.id;persist();closeModal();render();toast('知识文章已保存。');}catch(error){toast(error.message);}})();break;
      }
      case 'knowledge-delete': openModal('删除知识文章',`<p class="summary-copy">确定删除“${escapeHtml(knowledgeArticles.find((item)=>item.id===actionEl.dataset.id)?.title||'这篇文章')}”？删除后无法从知识库检索。</p>`,{small:true,footer:`<button class="secondary-button" data-action="close-modal">取消</button><button class="primary-button danger-button" data-action="knowledge-delete-confirm" data-id="${escapeHtml(actionEl.dataset.id)}">删除文章</button>`});break;
      case 'knowledge-delete-confirm': {const id=actionEl.dataset.id;(async()=>{try{if(location.protocol!=='file:')await apiRequest(`/api/knowledge/articles/${encodeURIComponent(id)}`,{method:'DELETE'});knowledgeArticles=knowledgeArticles.filter((item)=>item.id!==id);knowledgeSelectedId=knowledgeArticles[0]?.id||'';knowledgeMatches=knowledgeMatches.filter((item)=>item.id!==id);persist();closeModal();render();toast('文章已删除。');}catch(error){toast(error.message);}})();break;}
      case 'knowledge-copy': {const article=knowledgeArticles.find((item)=>item.id===knowledgeSelectedId);if(article)navigator.clipboard?.writeText(article.content).then(()=>toast('Markdown 原文已复制。')).catch(()=>toast('复制失败，请手动选择原文。'));break;}
      case 'knowledge-import': $('#knowledge-file-picker').click();break;
      case 'knowledge-source-add': openKnowledgeSourceDialog();break;
      case 'knowledge-source-config': openKnowledgeSourceDialog(actionEl.dataset.id);break;
      case 'knowledge-source-save': {const id=actionEl.dataset.id||'';const provider=$('#kb-source-provider').value;const sourceBody={provider,name:$('#kb-source-name').value.trim(),workspaceId:$('#kb-source-workspace').value.trim(),workspaceUrl:provider==='obsidian'?'':$('#kb-source-url').value.trim(),vaultPath:provider==='obsidian'?$('#kb-source-url').value.trim():''};if(!sourceBody.name){toast('请填写知识源名称。');break;}(async()=>{try{const saved=location.protocol==='file:'?{id:id||`source-${Date.now()}`,provider,name:sourceBody.name,status:provider==='obsidian'?'待导入':'待授权',config:{workspaceId:sourceBody.workspaceId,workspaceUrl:sourceBody.workspaceUrl,vaultPath:sourceBody.vaultPath},description:provider==='obsidian'?'可从 Vault 选择 Markdown 文件导入；实时同步需连接适配器。':'登记了外部知识源信息；完成平台授权和连接服务部署后可同步。'}:await apiRequest(id?`/api/knowledge/sources/${encodeURIComponent(id)}`:'/api/knowledge/sources',{method:id?'PUT':'POST',body:sourceBody});if(id){const index=knowledgeSources.findIndex((item)=>item.id===id);knowledgeSources[index]=saved;}else knowledgeSources.unshift(saved);closeModal();render();toast('知识来源配置已保存，连接状态已如实标注。');}catch(error){toast(error.message);}})();break;}
      case 'knowledge-source-remove': openModal('移除知识来源','<p class="summary-copy">移除此来源记录不会删除已导入到天枢的 Markdown 文章。</p>',{small:true,footer:`<button class="secondary-button" data-action="close-modal">取消</button><button class="primary-button danger-button" data-action="knowledge-source-remove-confirm" data-id="${escapeHtml(actionEl.dataset.id)}">确认移除</button>`});break;
      case 'knowledge-source-remove-confirm': {const id=actionEl.dataset.id;(async()=>{try{if(location.protocol!=='file:')await apiRequest(`/api/knowledge/sources/${encodeURIComponent(id)}`,{method:'DELETE'});knowledgeSources=knowledgeSources.filter((item)=>item.id!==id);closeModal();render();toast('知识来源记录已移除。');}catch(error){toast(error.message);}})();break;}
      case 'knowledge-import-source': {const id=actionEl.dataset.id;closeModal();$('#knowledge-file-picker').click();break;}
      case 'new-chat': newChat(); break;
      case 'profile-menu': toggleProfile(); break;
      case 'settings': currentSettingsTab = '通用'; openSettings(); $('#profile-popover').classList.add('hidden'); break;
      case 'skill-picker': openChatSkillPicker(); break;
      case 'plugin-settings': currentSettingsTab='插件';openSettings();break;
      case 'settings-skills': currentSettingsTab='技能';openSettings();break;
      case 'skill-toggle': {const id=actionEl.dataset.id;skillConfig[id]=skillConfig[id]===false;if(skillConfig[id]===false)chats.forEach((chat)=>{chat.skills=(chat.skills||[]).filter((skillId)=>skillId!==id);});storage.write('skillConfig',skillConfig);persist();openSettings();break;}
      case 'open-knowledge': closeModal();navigate('knowledge');break;
      case 'new-order': openNewOrder(); break;
      case 'order-import': $('#order-file-picker')?.click(); break;
      case 'order-import-remap': suggestOrderImportMapping(); break;
      case 'order-import-prepare': prepareOrderImport(); break;
      case 'order-import-back': renderOrderImportMapping(); break;
      case 'order-import-confirm': importOrderRows(); break;
      case 'channel-add': openChannelBotDialog('',actionEl.dataset.platform||'wecom'); break;
      case 'channel-manage': currentSettingsTab='机器人接入';openSettings(); break;
      case 'channel-edit': openChannelBotDialog(actionEl.dataset.id); break;
      case 'channel-save': saveChannelBot(actionEl.dataset.id||'',actionEl.dataset.enable==='true',actionEl.dataset.draft==='true'); break;
      case 'channel-step-prev': setChannelWizardStep(channelWizardStep-1); break;
      case 'channel-step-next': if(validateChannelWizardStep(channelWizardStep))setChannelWizardStep(channelWizardStep+1); break;
      case 'channel-details': openChannelBotDetails(actionEl.dataset.id); break;
      case 'channel-check': checkChannelBot(actionEl.dataset.id); break;
      case 'channel-settings-back': currentSettingsTab='机器人接入';openSettings(); break;
      case 'channel-toggle': toggleChannelBot(actionEl.dataset.id); break;
      case 'channel-delete': confirmDeleteChannelBot(actionEl.dataset.id); break;
      case 'channel-delete-confirm': deleteChannelBot(actionEl.dataset.id); break;
      case 'close-modal': closeModal(); break;
      case 'backdrop-close': closeModal(); break;
      case 'create-order': {
        const customer = $('#new-customer').value.trim(); if (!customer) { toast('请先填写客户名称。'); $('#new-customer').focus(); break; }
        const draft = { customer, address: $('#new-address').value.trim() || '地址待补充', type: $('#new-type').value, deadline: $('#new-deadline').value, accessDate: $('#new-access').value, property: $('#new-property').value, notes: $('#new-notes').value.trim() };
        (async () => {
          try {
            const order = location.protocol === 'file:' ? { id: `UC-2025-${String(orders.length + 418).padStart(4,'0')}`, status: '待补充', priority: '中', owner: '林知夏', updated: '刚刚', createdAt: new Date().toISOString(), workWindow: '', ...draft } : await apiRequest('/api/orders', { method: 'POST', body: draft });
            orders.unshift(order); selectedOrderId = order.id; persist(); closeModal(); navigate('order', { orderId: order.id }); toast('工单已创建，信息完整性检查已完成。');
          } catch (error) { toast(error.message); }
        })(); break;
      }
      case 'save-order': saveOrder(); break;
      case 'back-orders': navigate('orders'); break;
      case 'copy-checklist':
      case 'compliance-review-checklist': openComplianceReview($('#checklist-copy')?.textContent||'',selectedOrderId||'');break;
      case 'compliance-review-message': {const bubble=actionEl.closest('.message-bubble');const text=bubble?.querySelector('.message-content')?.innerText?.trim()||'';openComplianceReview(text,chats.find((chat)=>chat.id===activeChat)?.contextOrder||'');break;}
      case 'compliance-check': runComplianceReviewCheck();break;
      case 'compliance-approve': confirmComplianceReview();break;
      case 'compliance-audit-log': openComplianceAuditLog();break;
      case 'draft-message': newChat(selectedOrderId); setTimeout(() => submitMessage('帮我起草一份政企开网客户确认清单'), 0); break;
      case 'assistant-order': newChat(selectedOrderId); break;
      case 'assistant': if(route==='twin')toggleAgentChat();else newChat(route === 'order' ? selectedOrderId : ''); break;
      case 'handoff': { const item = orders.find((o) => o.id === selectedOrderId); if (item) (async () => { try { const result = location.protocol === 'file:' ? { ...item, status: '待交付', owner: '交付团队' } : await apiRequest(`/api/orders/${encodeURIComponent(item.id)}/handoff`, { method: 'POST', body: {} }); Object.assign(item, result); persist(); render(); toast('转交完成：交付团队可核对班组排期。'); } catch (error) { toast(error.message); } })(); break; }
      case 'add-note': openModal('添加处理记录', `<textarea id="note-input" class="form-textarea" placeholder="记录联系结果、补充信息或下一步计划"></textarea>`, { small: true, footer: `<button class="secondary-button" data-action="close-modal">取消</button><button class="primary-button" data-action="save-note">保存记录</button>` }); break;
      case 'save-note': { const value = $('#note-input').value.trim(); closeModal(); toast(value ? '处理记录已添加到演示时间线。' : '请输入记录内容。'); break; }
      case 'toggle-tools': $('#tool-menu').classList.toggle('hidden'); break;
      case 'model-settings': openModelSettings(actionEl.dataset.provider||''); break;
      case 'save-model': {
        const temperature=Number($('#model-temperature').value),topP=Number($('#model-top-p').value),maxTokens=Number($('#model-max-tokens').value),timeoutSeconds=Number($('#model-timeout').value);
        if(!$('#model-name').value.trim()||!$('#model-endpoint').value.trim()||!Number.isFinite(temperature)||temperature<0||temperature>2||!Number.isFinite(topP)||topP<=0||topP>1||!Number.isInteger(maxTokens)||maxTokens<1||!Number.isFinite(timeoutSeconds)||timeoutSeconds<10||timeoutSeconds>180){toast('请检查模型 ID、服务地址及高级参数范围。');break;}
        const request={provider:$('#model-provider').value,model:$('#model-name').value.trim(),endpoint:$('#model-endpoint').value.trim(),temperature,topP,maxTokens,timeoutSeconds,apiKey:$('#model-key').value.trim()};
        if(location.protocol==='file:'){toast('请通过天枢本地服务保存模型配置，才能在重启后恢复加密密钥。');break;}
        (async()=>{
          try{
            const saved=await apiRequest('/api/model/config',{method:'PUT',body:request});
            modelConfig={provider:request.provider,model:request.model,endpoint:saved.endpoint||request.endpoint,temperature,topP,maxTokens,timeoutSeconds};
            persist();closeModal();render();
            toast(saved.hasSavedCredential?'模型配置与密钥已加密保存，重启后会自动恢复。':saved.ready?'模型参数已保存，可直接连接本机模型。':'模型参数已保存；填写 API Key 后即可连接。');
          }catch(error){toast(`模型配置保存失败：${error.message}`);}
        })();
        break;
      }
      case 'model-connect': testModelConnection(); break;
      case 'web-search-settings': openWebSearchSettings(); break;
      case 'web-search-connect': testWebSearchConnection(); break;
      case 'searxng-settings': openSearxngSettings(); break;
      case 'searxng-connect': testSearxngConnection(); break;
      case 'choose-directory': $('#directory-picker').click(); $('#tool-menu')?.classList.add('hidden'); break;
      case 'attach-file': $('#directory-picker').click(); break;
      case 'send-message': submitMessage(); break;
      case 'search-chats': $('#chat-search-wrap').classList.toggle('hidden'); $('#chat-search')?.focus(); break;
      case 'close-chat-search': $('#chat-search-wrap').classList.add('hidden'); $('#chat-search').value = ''; renderConversationList(); break;
      case 'delete-chat': chats = chats.filter((chat) => chat.id !== actionEl.dataset.id); if (activeChat === actionEl.dataset.id) { activeChat = null; route = 'dashboard'; } persist(); closeModal(); render(); toast('对话已删除。'); break;
      case 'rename-chat-save': { const chat = chats.find((c) => c.id === actionEl.dataset.id); if (chat) chat.title = $('#rename-chat').value.trim() || chat.title; persist(); closeModal(); render(); break; }
      case 'search-chats': break;
      case 'close-worker': workerSelected = null; workerDetailOpen=false; render(); break;
      case 'agent-chat-close': agentChatOpen=false; renderAgentChatWindow(); break;
      case 'agent-chat-send': sendAgentChat(); break;
      case 'agent-chat-dispatch': openTwinTaskDialog(agentChatWorkerId?[agentChatWorkerId]:[]); break;
      case 'agent-context-use': { let context=''; try{context=decodeURIComponent(actionEl.dataset.value||'');}catch{} agentChatTab='chat';renderAgentChatWindow();const input=$('#agent-chat-input');if(input){input.value=`请结合这段检索到的上下文继续处理：\n${context}\n\n我的问题：`;input.focus();}break; }
      case 'worker-message': toast('当前员工的任务记录：正在处理演示工单数据。'); break;
      case 'twin-refresh': (async()=>{try{if(location.protocol!=='file:'){const result=await apiRequest('/api/employees');if(Array.isArray(result.items))workers.splice(0,workers.length,...result.items);}render();toast('员工数据已从服务端刷新。');}catch(error){toast(error.message);}})(); break;
      case 'twin-view': twinView = twinView === 'angled' ? 'top' : 'angled'; render(); break;
      case 'twin-fullscreen': { const scene = $('#twin-scene'); if (scene?.requestFullscreen) scene.requestFullscreen().catch(() => toast('此浏览器未允许全屏显示。')); break; }
      case 'twin-theme': theme = theme === 'dark' ? 'light' : 'dark'; persist(); render(); toast(`已切换为${theme === 'dark'?'深色':'浅色'}主题。`); break;
      case 'twin-zoom-in': window.Tianshu3D?.zoomIn(); break;
      case 'twin-zoom-out': window.Tianshu3D?.zoomOut(); break;
      case 'twin-camera-reset': window.Tianshu3D?.resetCamera(); toast('3D 工区视角已重置。'); break;
      case 'twin-task': openTwinTaskDialog(workerSelected?[workerSelected]:[]); break;
      case 'assign-twin-task': { const select=$('#twin-task-worker'); const employeeIds=Array.from(select.selectedOptions).map((option)=>option.value); if(!employeeIds.length&&select.options[0])employeeIds.push(select.options[0].value); const task=$('#twin-task-input').value.trim(); if(!task){toast('请先填写任务说明。');break;} (async()=>{try{if(location.protocol!=='file:'){await apiRequest('/api/employees/tasks',{method:'POST',body:{employeeIds,task,priority:$('#twin-task-priority').value}});await refreshAgentState();}else{for(const id of employeeIds){const worker=workers.find((item)=>item.id===id);if(worker){worker.task=task;worker.status='工作中';worker.progress=0;}}}for(const id of employeeIds)agentChatLog(id).push({role:'system',content:`任务已派发：${task}`,createdAt:new Date().toISOString()});persist();const focusId=agentChatOpen&&employeeIds.includes(agentChatWorkerId)?agentChatWorkerId:employeeIds[0];closeModal();selectWorker(focusId,{details:true});if(agentChatOpen)renderAgentChatWindow();toast('已为 '+employeeIds.length+' 位员工分别派发任务，开始并行处理。');}catch(error){toast(error.message);}})(); break; }
      case 'twin-manage': openModal('数字员工与部门', `<div class="twin-staff-list">${workers.map((worker)=>`<div class="provider-row"><span class="worker-face">${escapeHtml(worker.glyph)}</span><div class="provider-info"><b>${escapeHtml(worker.name)} · ${escapeHtml(worker.role)}</b><small>${escapeHtml(worker.zone)}　|　${escapeHtml(worker.status)}　|　当前进度 ${worker.progress}%</small></div><button class="secondary-button" data-action="select-worker" data-value="${worker.id}">查看</button></div>`).join('')}</div>`, { footer:`<button class="secondary-button" data-action="close-modal">关闭</button>` }); break;
      case 'select-worker': workerSelected=actionEl.dataset.value; closeModal(); render(); break;
      case 'twin-activity-filter': toast('动态流正在展示最近的工单校验、交付排期和员工任务事件。'); break;
      case 'export': case 'export-orders': toast('工单列表导出功能可从分析报告页生成。'); break;
      case 'mark-read': notifications.forEach((message) => { message.read = true; message.readAt = new Date().toISOString(); }); if (location.protocol !== 'file:') fetch('/api/notifications/read', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).catch(() => {}); render(); toast('所有消息已标记为已读。'); break;
      case 'message-settings': currentSettingsTab = '通知'; openSettings(); break;
      case 'message-more': toast('消息操作：可在后续版本中加入归档与转派。'); break;
      case 'calendar-prev': dashboardCalendarCursor=new Date(dashboardCalendarCursor.getFullYear(),dashboardCalendarCursor.getMonth()-1,1);dashboardCalendarSelectedDate=new Date(dashboardCalendarCursor);render();break;
      case 'calendar-next': dashboardCalendarCursor=new Date(dashboardCalendarCursor.getFullYear(),dashboardCalendarCursor.getMonth()+1,1);dashboardCalendarSelectedDate=new Date(dashboardCalendarCursor);render();break;
      case 'calendar-day': {const key=actionEl.dataset.value;dashboardCalendarSelectedDate=new Date(`${key}T00:00:00`);const count=orders.filter((item)=>String(item.accessDate||'').slice(0,10)===key||String(item.deadline||'').slice(0,10)===key).length;render();toast(`${key}：${count} 张工单有关联排期或计划时限。`);break;}
      case 'date-range': toast('筛选项已打开（演示数据范围）。'); break;
      case 'chart-mode': dashboardChartMode=actionEl.dataset.value==='完成量'?'完成量':'工单量';render();break;
      case 'chart-download': toast('趋势摘要已准备好。'); break;
      case 'analytics-range': { const ranges = ['近 7 天','近 30 天','近 90 天','全部时间']; analyticsRange = ranges[(ranges.indexOf(analyticsRange) + 1) % ranges.length]; render(); break; }
      case 'analytics-hr-refresh': toast('正在从天枢平台刷新人员档案…'); loadAnalyticsPersonnel(true); break;
      case 'analytics-filter': {
        const regionOf=(item)=>item.address?.match(/^([^省]+?[市州])/u)?.[1]||'未标注区域';
        const options=(values,current)=>values.map((value)=>`<option value="${escapeHtml(value)}" ${current===value?'selected':''}>${escapeHtml(value)}</option>`).join('');
        const types=['全部服务类型',...new Set(orders.map((item)=>item.type).filter(Boolean))],regions=['全部区域',...new Set(orders.map(regionOf))],statuses=['全部状态',...new Set(orders.map((item)=>item.status).filter(Boolean))],owners=['全部负责人',...new Set(orders.map((item)=>item.owner).filter(Boolean))];
        openModal('筛选分析数据', `<div class="form-grid"><div class="form-field"><label>服务类型</label><select class="form-select" id="analytics-filter-type">${options(types,analyticsFilters.type)}</select></div><div class="form-field"><label>所属区域</label><select class="form-select" id="analytics-filter-region">${options(regions,analyticsFilters.region)}</select></div><div class="form-field"><label>工单状态</label><select class="form-select" id="analytics-filter-status">${options(statuses,analyticsFilters.status)}</select></div><div class="form-field"><label>负责人</label><select class="form-select" id="analytics-filter-owner">${options(owners,analyticsFilters.owner)}</select></div></div>`, { small:true, footer:`<button class="secondary-button" data-action="close-modal">取消</button><button class="primary-button" data-action="analytics-filter-apply">应用筛选</button>` }); break;
      }
      case 'analytics-filter-apply': analyticsFilters={type:$('#analytics-filter-type')?.value||'全部服务类型',region:$('#analytics-filter-region')?.value||'全部区域',status:$('#analytics-filter-status')?.value||'全部状态',owner:$('#analytics-filter-owner')?.value||'全部负责人'}; closeModal(); render(); toast('分析图表已按所选条件更新。'); break;
      case 'analytics-filter-clear': analyticsFilters={type:'全部服务类型',region:'全部区域',status:'全部状态',owner:'全部负责人'};analyticsDrillFilter=null;orderFilter='全部';render();break;
      case 'analytics-panel-menu': toast('图表数据已按当前周期和筛选条件计算。'); break;
      case 'analytics-drill': case 'analytics-customer-drill': {
        const field=actionEl.dataset.field,kind=actionEl.dataset.kind,value=actionEl.dataset.value;
        if(field&&value)analyticsDrillFilter={field,value,label:`${field==='type'?'服务类型':field==='owner'?'负责人':field==='customer'?'客户':field==='status'?'状态':'筛选'}：${value}`};
        else if(kind&&kind!=='all')analyticsDrillFilter={kind,label:({active:'未关闭工单',complete:'信息齐全工单',risk:'临近或超时工单',closed:'已闭环工单',closedInfo:'信息齐全的已闭环工单',handoff:'已进入交付工单'}[kind]||kind)};
        else analyticsDrillFilter=null;
        navigate('orders');toast('工单中心已按分析结果下钻筛选。');break;
      }
      case 'analytics-schedule-drill': resourceStatusFilter=actionEl.dataset.value||'全部';resourceDateFilter='全部日期';resourceQuery='';navigate('resources');toast('施工排期已按分析状态筛选。');break;
      case 'analytics-team-drill': resourceStatusFilter='全部';resourceDateFilter='全部日期';resourceQuery=actionEl.dataset.value||'';navigate('resources');toast('施工排期已按班组筛选。');break;
      case 'export-analytics': exportAnalyticsCsv(); break;
      case 'funnel-stage': navigate('orders'); toast(`正在查看「${actionEl.dataset.value}」阶段的工单。`); break;
      case 'channel-drill': analyticsDrillFilter={field:'type',value:actionEl.dataset.value,label:`服务类型：${actionEl.dataset.value}`};navigate('orders');toast(`已筛选「${actionEl.dataset.value}」相关服务请求。`);break;
      case 'insight-more': expandedInsight = expandedInsight === actionEl.dataset.value ? '' : actionEl.dataset.value; render(); break;
      case 'insight-action': navigate('orders'); toast('已打开相关服务工单。'); break;
      case 'analytics-goals': openModal('本月服务目标', `<div class="goal-list">${[['信息一次完整率','86.4%','90%'],['工单按时交付率','92.1%','95%'],['客户重复联系率','11.8%','10%'],['平均首次响应','18 分钟','15 分钟']].map(([label,current,target])=>`<div class="goal-item"><div class="goal-name"><b>${label}</b><small>当前 ${current}<span>目标 ${target}</span></small></div><div class="goal-track"><i class="blue" style="width:82%"></i></div></div>`).join('')}</div>`, { small:true, footer:`<button class="primary-button" data-action="close-modal">完成</button>` }); break;
      case 'analytics-search': $('#global-search')?.focus(); break;
      case 'reset-filter': orderFilter = '全部'; analyticsDrillFilter=null; render(); break;
      case 'new-slot': openNewResourceSlot(); break;
      case 'save-slot': saveResourceSlot(); break;
      case 'slot-edit': openEditResourceSlot(actionEl.dataset.slotId); break;
      case 'personnel-add': openPersonnelForm(); break;
      case 'personnel-edit': openPersonnelForm(actionEl.dataset.personId); break;
      case 'personnel-save': savePersonnel(actionEl.dataset.personId||''); break;
      case 'personnel-import': $('#personnel-file-picker')?.click(); break;
      case 'personnel-template': downloadPersonnelTemplate(); break;
      case 'personnel-import-confirm': importPersonnelRows(); break;
      case 'save-slot-edit': {const id=actionEl.dataset.slotId,slot=accessWindows.find((item)=>item.id===id);if(!slot)break;const updates={date:$('#slot-edit-date').value,start:$('#slot-edit-start').value,end:$('#slot-edit-end').value,team:$('#slot-edit-team').value,work:$('#slot-edit-work').value.trim()||'政企施工'};if(updates.end<=updates.start){toast('结束时间必须晚于开始时间。');break;}updateResourceSlot(id,updates);break;}
      case 'slot-confirm': updateResourceSlot(actionEl.dataset.slotId,{status:'已确认'}); break;
      case 'slot-cancel': {const slot=accessWindows.find((item)=>item.id===actionEl.dataset.slotId);openModal('取消施工排期',`<p class="summary-copy">确定取消「${escapeHtml(slot?.customer||'该客户')}」在 ${escapeHtml(slot?.date||'')} ${escapeHtml(slot?.start||'')}–${escapeHtml(slot?.end||'')} 的施工安排？</p>`,{small:true,footer:`<button class="secondary-button" data-action="close-modal">保留排期</button><button class="primary-button danger-button" data-action="slot-cancel-confirm" data-slot-id="${escapeHtml(actionEl.dataset.slotId)}">确认取消</button>`});break;}
      case 'slot-cancel-confirm': updateResourceSlot(actionEl.dataset.slotId,{status:'已取消'}); break;
      case 'group-qa-open': {const config=groupQaConfigurations.find((item)=>item.id===actionEl.dataset.id);if(config)openGroupQaWorkspace(config);break;}
      case 'group-qa-record': captureGroupQaQuestion(actionEl.dataset.configId); break;
      case 'group-qa-generate': generateGroupQaDraft(actionEl.dataset.id,actionEl.dataset.configId); break;
      case 'group-qa-publish': {const recordId=actionEl.dataset.id,configId=actionEl.dataset.configId,answer=$(`#group-qa-answer-${recordId}`)?.value?.trim()||'';if(!answer){toast('请先生成或填写答复内容。');break;}openModal('审核并发布本群 FAQ',`<p>确认把以下答复发布到“${escapeHtml(groupQaConfigurations.find((item)=>item.id===configId)?.groupName||'当前群')}”的已审核 FAQ 记忆？发布后可用于本群后续答疑检索；当前不会发送钉钉群消息。</p><textarea class="form-textarea" id="group-qa-publish-answer">${escapeHtml(answer)}</textarea>`,{footer:`<button class="secondary-button" data-action="close-modal">返回修改</button><button class="primary-button" data-action="group-qa-publish-confirm" data-id="${escapeHtml(recordId)}" data-config-id="${escapeHtml(configId)}">确认发布</button>`});break;}
      case 'group-qa-publish-confirm': {const answer=$('#group-qa-publish-answer')?.value?.trim()||'';publishGroupQaMemory(actionEl.dataset.id,actionEl.dataset.configId,answer);break;}
      case 'group-qa-handoff': handoffGroupQaRecord(actionEl.dataset.id,actionEl.dataset.configId); break;
      case 'group-qa-feedback': feedbackGroupQaRecord(actionEl.dataset.id,actionEl.dataset.configId,actionEl.dataset.kind||'resolved'); break;
      case 'create-rule': toast('已打开校验规则草稿，需管理员审核后发布。'); break;
      case 'profile-home': closeModal(); document.querySelector('#profile-popover').classList.add('hidden'); openModal('个人主页','<p>本地体验账号：林知夏</p>',{small:true}); break;
      case 'theme-menu': theme = theme === 'dark' ? 'light' : 'dark'; persist(); $('#profile-popover').classList.add('hidden'); render(); toast(`已切换为${theme === 'dark' ? '深色' : '浅色'}主题。`); break;
      case 'help-guide': openModal('帮助与快速指南', `<h3>开始使用 Unicom 天枢</h3><p class="summary-copy">从仪表盘查看服务概况；在工单详情中补全物业审批、进场日期和施工时段；使用新对话生成确认清单；数字员工工区展示模拟任务状态。所有操作均为本地演示。</p><p class="tiny-muted">新对话左下角「＋」可启用计划、目标、审核、技能、插件、工作目录和模型配置。</p>`, { small: true, footer: `<button class="primary-button" data-action="close-modal">知道了</button>` }); break;
      case 'toggle-switch': actionEl.classList.toggle('on'); break;
      case 'message-feedback': toast('感谢反馈。'); break;
      case 'copy-message': {const bubble=actionEl.closest('.message-bubble');openComplianceReview(bubble?.childNodes?.[0]?.textContent?.trim()||'',chats.find((chat)=>chat.id===activeChat)?.contextOrder||'');break;}
      default: break;
    }
  });

  document.addEventListener('input', (event) => {
    if(event.target.id==='resource-search'){
      resourceQuery=event.target.value;const cursor=event.target.selectionStart;render();const next=$('#resource-search');next?.focus();next?.setSelectionRange(cursor,cursor);
    }
    if(event.target.id==='personnel-search'){
      personnelSearch=event.target.value;const cursor=event.target.selectionStart;render();const next=$('#personnel-search');next?.focus();next?.setSelectionRange(cursor,cursor);
    }
    if(['slot-date','slot-start','slot-end','slot-team'].includes(event.target.id))updateResourceConflictPreview();
    if (event.target.id === 'order-search') {
      const q = event.target.value.toLowerCase();
      $('#orders-body').innerHTML = orders.filter((item) => [item.id,item.customer,item.address].some((value) => String(value||'').toLowerCase().includes(q)) && (orderFilter === '全部' || item.status === orderFilter) && matchesAnalyticsDrill(item)).map(orderRow).join('') || '<tr><td colspan="8"><div class="empty-state">没有符合条件的工单</div></td></tr>';
    }
    if (event.target.id === 'order-filter') { orderFilter = event.target.value; render(); }
    if (event.target.id === 'chat-search') { const q = event.target.value.toLowerCase(); $$('.conversation-item').forEach((item) => item.classList.toggle('hidden', !item.textContent.toLowerCase().includes(q))); }
    if (event.target.id === 'message-search') { const q = event.target.value.toLowerCase(); $$('.message-row').forEach((item) => item.classList.toggle('hidden', !item.textContent.toLowerCase().includes(q))); }
    if(event.target.id==='agent-chat-query'){agentChatQuery=event.target.value;const body=$('#agent-chat-content'),worker=workers.find((item)=>item.id===agentChatWorkerId);if(body&&worker)body.innerHTML=renderAgentChatContent(worker);}
    if (event.target.id === 'chat-input') { event.target.style.height = 'auto'; event.target.style.height = `${Math.min(event.target.scrollHeight,180)}px`; }
  });
  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); newChat(); }
    if (event.key === 'Escape') { closeModal(); $('#tool-menu')?.classList.add('hidden'); $('#profile-popover').classList.add('hidden'); }
    if (event.key === 'Enter' && !event.shiftKey && event.target.id === 'chat-input') { event.preventDefault(); submitMessage(); }
    if (event.key === 'Enter' && !event.shiftKey && event.target.id === 'agent-chat-input') { event.preventDefault(); sendAgentChat(); }
    if (event.key === 'Enter' && (event.ctrlKey||event.metaKey) && event.target.id === 'hr-knowledge-query') { event.preventDefault(); runHrKnowledgeSearch(event.target.value); }
    if (event.key === 'Enter' && !event.shiftKey && event.target.id === 'knowledge-q') { event.preventDefault(); runKnowledgeSearch(event.target.value); }
    if (event.key === 'Enter' && event.target.id === 'global-search') { const value = event.target.value.trim(); if (value) { orderFilter = '全部'; navigate('orders'); setTimeout(() => { const search = $('#order-search'); if (search) { search.value = value; search.dispatchEvent(new Event('input', { bubbles: true })); } }, 0); } }
  });
  document.addEventListener('change', (event) => {
    if(event.target.id==='personnel-file-picker'){const file=event.target.files?.[0];event.target.value='';previewPersonnelImport(file);}
    if(event.target.id==='order-file-picker'){const file=event.target.files?.[0];event.target.value='';previewOrderImport(file);}
    if(event.target.matches?.('[data-order-grid-edit]'))saveOrderGridField(event.target.dataset.orderId,event.target.dataset.orderGridEdit,event.target.value);
    if(event.target.matches?.('[data-order-header-name]')&&pendingOrderImport){const index=Number(event.target.dataset.orderHeaderName),value=event.target.value.trim();if(Number.isInteger(index)){if(value!==(pendingOrderImport.headerNames[index]||pendingOrderImport.headers[index]))pendingOrderImport.headerEdited[index]=true;pendingOrderImport.headerNames[index]=value||pendingOrderImport.headers[index];}}
    if(event.target.matches?.('[data-order-map-index]')&&pendingOrderImport){const index=Number(event.target.dataset.orderMapIndex),field=event.target.value;if(Number.isInteger(index)&&field&&!pendingOrderImport.headerEdited[index]){const normalized=orderImportFieldLabel(field),header=$(`[data-order-header-name="${index}"]`);if(header){header.value=normalized;pendingOrderImport.headerNames[index]=normalized;}}}
    if(event.target.id==='hr-demo-role'){hrDemoRole=event.target.value==='hr_admin'?'hr_admin':'employee';if(hrDemoRole!=='hr_admin')hrTab='assistant';storage.write('hrDemoRole',hrDemoRole);storage.write('hrTab',hrTab);hrSearchResult=null;refreshHrData().then(()=>{if(route==='knowledge')render();});render();}
    if (event.target.id === 'theme-select') { theme = event.target.value === 'system' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : event.target.value; persist(); render(); toast(`主题已更新为${theme === 'dark' ? '深色' : '浅色'}。`); }
    if(event.target.id==='resource-status-filter'){resourceStatusFilter=event.target.value;render();}
    if(event.target.id==='resource-date-filter'){resourceDateFilter=event.target.value;render();}
    if(['slot-date','slot-start','slot-end','slot-team'].includes(event.target.id))updateResourceConflictPreview();
  });
  $('#directory-picker').addEventListener('change', (event) => { const files = [...event.target.files]; const label = $('#directory-label'); if (label) label.textContent = files.length ? `已选工作目录 · ${files.length} 个文件` : ''; if (files.length) toast(`已读取 ${files.length} 个文件名；演示版不会上传文件内容。`); });
  $('#knowledge-file-picker').addEventListener('change', async (event) => {
    const files=[...event.target.files].filter((file)=>/\.(md|markdown)$/i.test(file.name));event.target.value='';
    if(!files.length){toast('所选目录中没有 Markdown 文档。');return;}
    try{
      let source=knowledgeSources.find((item)=>item.provider==='obsidian');
      if(!source){source=location.protocol==='file:'?{id:`source-${Date.now()}`,provider:'obsidian',name:'Obsidian Markdown 导入',status:'待导入',description:'从本机 Obsidian Vault 导入的 Markdown 文档。'}:await apiRequest('/api/knowledge/sources',{method:'POST',body:{provider:'obsidian',name:'Obsidian Markdown 导入',description:'从本机 Obsidian Vault 导入的 Markdown 文档。'}});knowledgeSources.unshift(source);}
      let imported=0;
      for(const file of files){const content=await file.text();if(!content.trim())continue;const relative=file.webkitRelativePath||file.name;const pieces=relative.split('/').filter(Boolean);const title=pieces.at(-1).replace(/\.(md|markdown)$/i,'');const category=pieces.length>1&&pieces.length>2?pieces[pieces.length-2]:'导入文档';const body={title,category,tags:['Obsidian 导入'],summary:content.replace(/[#>*`\n]/g,' ').trim().slice(0,180),content,source:source.name,sourceType:'obsidian',sourcePath:relative};const article=location.protocol==='file:'?{id:`kb-${Date.now()}-${imported}`,...body,updatedAt:new Date().toISOString()}:await apiRequest('/api/knowledge/articles',{method:'POST',body});const existingIndex=knowledgeArticles.findIndex((item)=>item.id===article.id);if(existingIndex>=0)knowledgeArticles[existingIndex]=article;else knowledgeArticles.unshift(article);imported++;}
      if(imported&&location.protocol!=='file:'){const updated=await apiRequest(`/api/knowledge/sources/${encodeURIComponent(source.id)}/imported`,{method:'POST',body:{count:imported}});Object.assign(source,updated);}
      knowledgeCategory='全部';knowledgeQuery='';knowledgeMatches=[];knowledgeSelectedId=knowledgeArticles[0]?.id||'';storage.write('knowledgeArticles',knowledgeArticles);render();toast(`已导入 ${imported} 篇 Markdown 文档，可从星链图打开原文。`);
    }catch(error){toast(`导入未完成：${error.message}`);}
  });
  $('#hr-knowledge-file-picker').addEventListener('change', async (event) => {
    const files=[...event.target.files].filter((file)=>/\.(md|markdown|txt)$/i.test(file.name));event.target.value='';
    if(!files.length){toast('请选择 Markdown 或 TXT 文件。');return;}
    try{
      let imported=0;
      for(const file of files){
        const content=await file.text();if(!content.trim())continue;
        const title=content.match(/^#\s+(.+)$/m)?.[1]?.trim()||file.name.replace(/\.(md|markdown|txt)$/i,'');
        if(hrDemoRole==='hr_admin'){
          const body={title,category:'待分类',tags:['本地导入','待审核'],summary:content.replace(/[#>*`\n]/g,' ').trim().slice(0,220),source:'本地 Markdown 导入',sourcePath:file.name,audience:'全员',owner:'HR 内容管理员（演示）',content};
          await apiRequest('/api/hr/knowledge/articles',{method:'POST',body});
        }else{
          await apiRequest('/api/hr/knowledge/submissions',{method:'POST',body:{title,content,category:'待 HR 分类',sourcePath:file.name,tags:['员工文件提交']}});
        }
        imported++;
      }
      await refreshHrData();
      if(hrDemoRole==='hr_admin'){hrTab='manage';hrArticleStatusFilter='草稿';render();toast(`已导入 ${imported} 篇 HR 文档为草稿；确认适用范围后再发布。`);}
      else {render();toast(`已提交 ${imported} 份整理资料，等待 HR 审核。`);}
    }catch(error){toast(`HR 文档导入失败：${error.message}`);}
  });
  render();
  hydrateFromServer();
  setInterval(() => { if (route === 'twin') refreshAgentState().catch(() => {}); }, 2200);
  setInterval(() => { refreshSlaAndNotifications(); }, 15000);
})();
