# 共创小说工坊

AI 创意与智能体类课程设计项目，围绕“世界观构思、角色设定、小说续写、修改与阅读分享”完成一条可演示的创作流程。

## 当前完成进度

- 项目骨架：React 19、TypeScript、Vite、Tailwind CSS、shadcn/ui
- 数据契约：作品、角色、章节、生成记录
- 示例内容：3 部作品、世界观、角色与章节
- 本地数据接口：作品读取、保存、生成记录预留
- 作品库首页：作品卡片、分类筛选、关键词搜索、空结果提示

尚未接入：阅读页、分享导出、创作工作台、真实 AI 接口。

## 运行方法

```bash
npm install
npm run dev
```

构建生产版本：

```bash
npm run build
```

## 目录说明

```text
src/
├── components/          通用界面组件
├── data/sampleData.ts   示例作品数据
├── pages/               页面
├── services/            数据读写与 AI 接口预留
└── types/novel.ts       项目核心数据类型
```

## 当前路由

- `/`：作品库首页
- `/read/:projectId`：阅读页占位，下一步实现
- 其他路径：统一显示待实现提示

## 开发约定

- `main` 分支始终保持可以安装、构建、运行
- 新功能使用 `feature/功能名称` 分支开发
- 不提交 `node_modules`、`dist`、真实 `.env` 或任何密钥
- 页面组件负责展示；数据读写统一放在 `src/services`
