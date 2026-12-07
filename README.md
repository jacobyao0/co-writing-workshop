# 共创小说工坊

AI 创意与智能体类课程设计项目，围绕“世界观构思、角色设定、小说续写、修改与阅读分享”完成一条可演示的创作流程。

## 当前完成进度

- 项目骨架：React 19、TypeScript、Vite、Tailwind CSS、shadcn/ui
- 数据契约：作品、角色、章节、生成记录
- 示例内容：3 部作品、世界观、角色与章节
- 本地数据接口：作品读取、保存、生成记录预留
- 作品库首页：作品卡片、分类筛选、关键词搜索、空结果提示
- 阅读页：章节列表、正文排版、上一章／下一章、世界观与角色信息
- 移动端阅读：章节下拉选择、可展开的角色设定
- 分享导出：复制作品分享文案、导出包含设定与全部章节的 TXT 文件
- AI 创作工作台：世界观构思、角色设定、小说续写、文本修改，生成结果可编辑后保存
- 本地 AI 服务：`POST /api/ai/generate`，支持 OpenAI 兼容接口，API Key 由服务端持有
- 生成记录：每次 AI 生成自动留档，可按作品回看

尚未接入：在 `.env` 填入 `AI_API_KEY` 后 AI 生成即可使用；未配置时页面会明确提示。

天驰接手开发前，请先阅读根目录的 `HANDOFF.md`，其中包含运行步骤、任务范围、AI 提示词和 GitHub 提交方法。

## 运行方法

安装依赖：

```bash
npm install
```

同时启动页面和本地 AI 服务（开发推荐）：

```bash
npm run dev:all
```

也可以分开启动：页面用 `npm run dev`，AI 服务用 `npm run dev:server`。

构建并整体运行（构建后同一端口同时托管页面和 API）：

```bash
npm run build
npm start
```

## AI 接口配置

复制 `.env.example` 为 `.env`，填入 OpenAI 兼容接口的 Key：

```bash
cp .env.example .env
```

```env
AI_API_BASE=https://api.moonshot.cn/v1
AI_API_KEY=你的APIKey
AI_MODEL=moonshot-v1-8k
PORT=8787
```

Kimi、DeepSeek、智谱等 OpenAI 兼容接口都可以直接改 `AI_API_BASE` 和 `AI_MODEL` 使用。未配置 Key 时，创作工作台会显示明确提示，其他功能不受影响。

## 目录说明

```text
server/index.mjs         本地 AI 服务（OpenAI 兼容接口代理，可托管构建产物）
src/
├── components/          通用界面组件
├── data/sampleData.ts   示例作品数据
├── pages/               页面
├── services/            数据读写与 AI 接口预留
├── types/novel.ts       项目核心数据类型
└── lib/share.ts         分享文案、TXT 导出与剪贴板工具
```

## 当前路由

- `/`：作品库首页
- `/read/:projectId`：小说阅读页，支持章节切换和设定查看
- `/write/:projectId`：AI 创作工作台，支持世界观构思、角色设定、续写和修改
- 其他路径：统一显示建设中提示

## 开发约定

- `main` 分支始终保持可以安装、构建、运行
- 新功能使用 `feature/功能名称` 分支开发
- 不提交 `node_modules`、`dist`、真实 `.env` 或任何密钥
- 页面组件负责展示；数据读写统一放在 `src/services`
