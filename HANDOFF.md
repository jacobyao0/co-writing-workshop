# 共创小说工坊：交接说明

## 最新状态（2026-12-07）

创作工作台和本地 AI 服务接口已由 Soren 完成并推送到 `main`：

- `/write/:projectId` 创作工作台：世界观构思、角色设定、小说续写、文本修改。
- 生成结果可编辑，保存后阅读页同步更新；每次生成自动记录。
- 本地服务 `server/index.mjs` 提供 `POST /api/ai/generate`，支持 OpenAI 兼容接口（Kimi、DeepSeek 等），API Key 放在服务端 `.env`。
- 尚未配置 Key 时页面会明确提示，不会伪造生成结果。

答辩演示前唯一必须做的事：把 `.env.example` 复制为 `.env`，填入可用的 `AI_API_KEY`（可选改 `AI_MODEL`），重启服务即可真机生成。下面的历史分工内容保留作参考。

## 1. 先把项目拉下来

仓库地址：`https://github.com/jacobyao0/co-writing-workshop`

这是私有仓库。如果打开后没有权限，先让 Soren 把你的 GitHub 账号加为协作者。

第一次下载：

```bash
git clone https://github.com/jacobyao0/co-writing-workshop.git
cd co-writing-workshop
```

如果之前已经下载过，不要重新克隆，进入项目后更新：

```bash
git checkout main
git pull origin main
```

## 2. 在自己电脑跑起来

先确认已经安装 Node.js，建议使用 Node.js 22 的较新版本：

```bash
node -v
npm -v
```

安装依赖并启动：

```bash
npm install
npm run dev
```

终端会显示一个本地地址，一般是 `http://localhost:5173`，用浏览器打开即可。

启动后先检查：

1. 首页能看到 3 部示例作品。
2. 分类筛选和关键词搜索能用。
3. 点击作品能进入阅读页。
4. 阅读页能切换章节、查看世界观和角色。
5. 右上角“分享作品”能打开弹窗，并能导出 TXT。

如果这些已有功能出问题，先别覆盖旧代码，把报错发给 Soren。

## 3. 现在已经完成什么

- React + TypeScript + Vite 项目骨架。
- 作品、角色、章节、AI 生成记录的数据类型。
- 本地数据读写，使用浏览器 `localStorage` 保存。
- 作品库首页、分类筛选、搜索。
- 阅读页、章节切换、世界观与角色展示。
- 分享文案复制、TXT 导出。

目前还没有创作工作台，也没有真实 AI 生成。`generateNovelContent` 现在会明确返回“尚未接入”，这是故意留的接口，不是 bug。

## 4. 你负责完成什么

建议按下面顺序做，不要一口气全塞给 AI。

### 第一步：创作工作台页面

新增一个创作路由，例如 `/write/:projectId`，并从首页或阅读页加入口。

页面先做出四个功能入口：

- 世界观构思：输入题材、风格和要求，生成或修改世界观。
- 角色设定：根据世界观和要求生成角色。
- 小说续写：参考世界观、角色和上一章内容续写。
- 文本修改：粘贴或选择原文，按“润色、扩写、压缩”等要求修改。

生成结果必须可以编辑，不要只做成一段只能看的 AI 输出。用户确认后，再把内容保存到对应作品。

### 第二步：接通保存和阅读

保存时统一使用 `src/services/novelService.ts` 里的方法：

- `getProject(projectId)`：读取一部作品。
- `saveProject(project)`：新增或更新作品。
- `saveGenerationRecord(record)`：保存一次生成记录。
- `listGenerationRecords(projectId)`：读取某部作品的生成记录。

保存后回到阅读页，应该能看到新设定或新章节。不要另外造一套作品数据结构。

### 第三步：接入真实 AI

前端统一调用 `generateNovelContent(request)`，它已经定义在 `src/services/novelService.ts`。

建议由后端提供 `POST /api/ai/generate`，前端只请求这个接口。API Key 放在服务端环境变量里，不要写进 React 代码，也不要提交 `.env`。

请求类型已经定义好：

- `worldview`：世界观构思。
- `character`：角色设定。
- `continuation`：小说续写。
- `polish`：文本修改。

接口失败、超时或没有配置 Key 时，要在页面上显示真实错误，不能用提前写好的小说假装 AI 生成成功。

## 5. 关键文件在哪里

```text
src/
├── types/novel.ts          所有核心数据类型，先读这个
├── services/novelService.ts 本地保存、生成记录、AI 接口预留
├── pages/Home.tsx          首页
├── pages/Reader.tsx        阅读页
├── lib/share.ts            分享与 TXT 导出
├── components/ShareDialog.tsx 分享弹窗
└── App.tsx                 路由入口，新页面在这里注册
```

`GenerationRequest` 已包含 `type`、`projectId`、`worldview`、`characters`、`previousText` 和 `requirement`。不同类型按需使用这些字段即可。

## 6. 可以直接发给 AI 的第一段提示

```text
你在 React 19 + TypeScript + Vite 项目“共创小说工坊”里继续开发。先阅读 HANDOFF.md、src/types/novel.ts、src/services/novelService.ts 和 src/App.tsx。

这次只完成第一步：新增 /write/:projectId 创作工作台页面，并从现有作品进入。页面包含世界观构思、角色设定、小说续写、文本修改四个区域，使用现有 GenerationRequest 类型，统一调用 generateNovelContent。

生成结果必须可编辑，并能通过 saveProject 保存；保存后阅读页能看到更新。暂时不要接真实 AI，也不要伪造生成结果。不要重写首页、阅读页和分享导出。完成后运行 npm run build，并列出改动文件和仍需我处理的事项。
```

第一步确认能运行后，再让 AI 单独接真实接口。这样报错时更容易定位，也不容易把已有功能改坏。

## 7. 做完怎么推回 GitHub

每块功能单独开分支，不要直接在 `main` 上改：

```bash
git checkout main
git pull origin main
git checkout -b feature/ai-writing
```

完成后先检查：

```bash
npm run build
git status
```

确认没有 `.env`、API Key、无关文件后再提交：

```bash
git add .
git commit -m "完成AI创作工作台"
git push -u origin feature/ai-writing
```

然后在 GitHub 创建 Pull Request，把链接发给 Soren 检查合并。如果还有后续修改，继续在原分支提交并推送即可。

## 8. 最后一起验收

- 能完成“构思世界观 → 生成角色 → 续写章节 → 修改正文”的完整流程。
- AI 结果能编辑、能保存，刷新后仍然存在。
- 阅读页能看到保存后的设定和章节。
- 分享和 TXT 导出包含最新内容。
- AI 失败时有明确提示，不伪造成功结果。
- 手机宽度下基本可用。
- `npm run build` 通过。
- 仓库里没有 API Key、`.env`、`node_modules` 或 `dist`。
