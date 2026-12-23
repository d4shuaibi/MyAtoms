# MyAtoms 开发说明

## 运行与配置

- Node.js 22.18+，npm ci、npm run dev。Tailwind 的 PostCSS 构建依赖本机进程间通信。
- 在 .env.local 设置服务端变量，修改后重启服务。生产环境的 AI 接口需要 BUILD_TOKEN，网页上的访问码仅填写该值。密钥不得发送给浏览器或写入 Git。
- npm test 使用 Node 内置测试器与模拟请求。npm run build 同时进行类型检查，npm start 启动构建产物。测试不消耗真实模型配额。
- vercel.json 指定 Next.js 与 API 执行时间，next.config.mjs 将设计表和模板包含在输出追踪中。部署时核对运行环境对函数时长的支持。开发实例内的每小时限流不会跨实例共享，公开启用 AI 前还需持久配额和请求体上限。当前没有自动部署或推送到远端。

## 模型选择

AI_PROVIDER 默认 qwen。服务端按下表读取密钥和模型，配置任意一家即可。

| AI_PROVIDER | 服务端密钥 | 默认模型配置 | 接口 |
| --- | --- | --- | --- |
| qwen | DASHSCOPE_API_KEY | QWEN_MODEL=qwen3.6-plus | 百炼 Chat Completions |
| deepseek | DEEPSEEK_API_KEY | DEEPSEEK_MODEL=deepseek-v4-pro | Chat Completions |
| openai | OPENAI_API_KEY | OPENAI_MODEL=gpt-5.4-mini | Responses |

百炼默认 QWEN_REGION=cn-beijing。密钥须与地域匹配。推荐填写 QWEN_WORKSPACE_ID 使用[业务空间专属域名](https://help.aliyun.com/zh/model-studio/compatibility-of-openai-with-dashscope)。北京、新加坡（ap-southeast-1）留空时使用对应的公共域名。东京和弗吉尼亚需要业务空间 ID，请先确认地域支持目标模型。

新项目默认选中已配置的首选模型，否则进入本地模式。AI 请求可指定 provider，服务端决定地址、密钥和模型。手动切换后下一轮会将项目文件与当前分支的对话上下文发给所选服务商。自动修复沿用生成该版本的服务商。请求失败不会自动切换。历史版本中的模型名记录生成时的配置，后续请求使用服务端当前配置。

## 事件和版本

POST /api/build 使用 JSON。design 返回单套方案，proposals 返回三套候选。local 和 ai 响应为 application/x-ndjson。必须收到含有效入口的 result 才能保存。即使 HTTP 为 200，也须处理流中的 error。取消、超时和传输失败保留上一版本。最近一次失败可重试。

- lib/design.mjs 从七张 CSV 检索产品、色板、字体、风格、决策、交互与图表。中文别名优先，其次按英文关键词匹配。产品 180 提供平台设计。lib/preferences.mjs 合并上次偏好、当前指令与设计面板选项。自选主色自动匹配黑白前景。
- lib/local.mjs 输出真实生成事件和三个文件。app/templates/prototype.tsx 负责交互。预览使用仓库内置组件，历史快照和导出保留生成时源码。模板实现升级后，旧版预览可能与旧源码存在差异。
- lib/agent.mjs 提供 search_design、review_design、write_file、edit_file 和 finish 工具。最多 7 轮、18 个文件、序列化文件总长 75000 字符。模型请求携带原始需求、当前文件和最多 10 轮祖先版本摘要。代码和提示会发送至模型服务，生成代码由第三方 Sandpack 运行。避免输入私密数据。
- app/projects.ts 将旧 myatoms.versions 迁入 IndexedDB 的 myatoms.studio，保留原 localStorage 数据。旧快照缺少父版本信息，迁移时按同一项目的时间顺序建立链。新版本按实际父版本记录。历史不再共用 15 条上限，容量受浏览器限制。并发在多个标签页编辑同一项目可能覆盖修改。
- 模板业务数据按项目保存在 localStorage，回退代码不回退账目或任务。回收站只做软删除。清理站点数据会丢失本地记录。ZIP 不含模板数据和历史。
- app/inspector.tsx 通过 ResizeObserver、MutationObserver 和浏览器计算样式检查本地画布。基础色对比度不涵盖图片、复杂背景和所有状态。app/source-view.tsx 在加载源码时才载入高亮与差异工具。

## 云端适配准备

supabase/schema.sql 为独立 Supabase 项目准备，包含项目快照、版本号与按用户隔离的行级策略。lib/cloud.ts 的 cloudStore 接受项目 URL、公开客户端密钥和返回当前用户令牌的函数。首次写入使用 saveProject(project)，更新时传入上次返回的 revision。冲突时重新读取并由用户决定保留哪个版本。尚未连接登录流程，默认工作台只用本地存储，不自动上传任何项目。模板业务数据和访问码不在云快照中。

## 人工验收

按 DEMO.md 完成无密钥流程。再验证记账本录入 18.50 元后总支出从 170 变为 188.50、清单筛选、画廊收藏及 Escape 关窗。开启模型后测试多轮修改、取消、超时、重新生成及一次自动修复上限。
