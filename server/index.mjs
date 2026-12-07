import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'

const root = dirname(dirname(fileURLToPath(import.meta.url)))

// 轻量加载 .env（不引入额外依赖；进程里已有的变量优先）
const envPath = join(root, '.env')
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    if (line.trim().startsWith('#')) continue
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/)
    if (!match) continue
    const [, key, raw] = match
    if (process.env[key] !== undefined) continue
    process.env[key] = raw.replace(/^["']|["']$/g, '').trim()
  }
}

const TYPE_LABELS = {
  worldview: '世界观构思',
  character: '角色设定',
  continuation: '小说续写',
  polish: '文本修改',
}

const DEFAULT_API_BASE = 'https://api.moonshot.cn/v1'
const DEFAULT_MODEL = 'kimi-k2.6'

function buildPrompt({ type, worldview, characters, previousText, requirement }) {
  const req = requirement?.trim() || '无额外要求，请根据已有信息自由发挥。'

  switch (type) {
    case 'worldview':
      return [
        '你是一位小说世界观设定助手。请根据下面的创作要求，写出一段完整、有细节、可以直接用于小说创作的世界观设定。',
        '要求：300-600字，包含世界的基本规则、独特的核心设定，以及与故事主题相关的矛盾或张力；只输出设定正文，不要标题、不要分点、不要寒暄。',
        '',
        `创作要求：${req}`,
        '',
        `当前世界观（如已有内容，请在此基础上优化整合，不要丢失关键信息）：\n${worldview?.trim() || '（尚未设定）'}`,
      ].join('\n')

    case 'character':
      return [
        '你是一位小说角色设定助手。请根据世界观和创作要求，设计一个有个性的主要角色。',
        '输出格式必须严格为五行，每行以指定前缀开头，不要输出其他任何内容：',
        '姓名：（角色名字）',
        '身份：（一句话身份）',
        '目标：（这个角色想要什么）',
        '弱点：（这个角色害怕或缺失什么）',
        '简介：（50-150字，写出性格、习惯和记忆点）',
        '',
        `世界观：\n${worldview?.trim() || '（尚未设定）'}`,
        `已有角色（避免重复）：\n${characters?.trim() || '（暂无）'}`,
        '',
        `创作要求：${req}`,
      ].join('\n')

    case 'continuation':
      return [
        '你是一位小说续写助手。请根据世界观、角色信息和所选章节的结尾，续写下一章正文。',
        '要求：保持原文的语言风格和人物口吻一致，情节要有推进并留下新的悬念；800-1500字；只输出正文，不要章节标题、不要任何解释。',
        '',
        `世界观：\n${worldview?.trim() || '（尚未设定）'}`,
        `主要角色：\n${characters?.trim() || '（暂无）'}`,
        `所选章节结尾（请在剧情上承接）：\n${previousText?.trim() || '（尚无章节内容）'}`,
        '',
        `续写要求：${req}`,
      ].join('\n')

    case 'polish':
      return [
        '你是一位小说文本修改助手。请按修改要求处理下面的原文。',
        '要求：保留原有情节、人物设定和关键信息不变，提升文字的表现力与流畅度；只输出修改后的正文，不要解释修改了哪里。',
        '',
        `原文：\n${previousText?.trim() || '（未提供原文）'}`,
        '',
        `修改要求：${req}`,
      ].join('\n')

    default:
      return ''
  }
}

const app = express()
app.use(express.json({ limit: '256kb' }))

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    aiConfigured: Boolean(process.env.AI_API_KEY),
    model: process.env.AI_MODEL || DEFAULT_MODEL,
    types: Object.keys(TYPE_LABELS),
  })
})

app.post('/api/ai/generate', async (req, res) => {
  const { type, worldview = '', characters = '', previousText = '', requirement = '' } = req.body ?? {}

  if (!TYPE_LABELS[type]) {
    return res.status(400).json({ error: `不支持的生成类型：${String(type)}` })
  }

  const apiKey = process.env.AI_API_KEY
  if (!apiKey) {
    return res.status(400).json({
      error: '尚未配置 AI_API_KEY。请把 .env.example 复制为 .env，填入 API Key 后重启本地服务。',
    })
  }

  const base = (process.env.AI_API_BASE || DEFAULT_API_BASE).replace(/\/+$/, '')
  const model = process.env.AI_MODEL || DEFAULT_MODEL
  const prompt = buildPrompt({ type, worldview, characters, previousText, requirement })

  try {
    // 思考型模型生成较慢，默认放宽到 180 秒；可用 AI_TIMEOUT_MS 覆盖
    const timeoutMs = Number(process.env.AI_TIMEOUT_MS) || 180_000
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)

    // 部分新模型只允许 temperature=1，默认不发送该参数；需要时可用 AI_TEMPERATURE 覆盖
    // 推理模型会先生成思考过程，额度要给足，否则正文可能为空
    const payload = {
      model,
      max_tokens: Number(process.env.AI_MAX_TOKENS) || 8000,
      messages: [{ role: 'user', content: prompt }],
    }
    if (process.env.AI_TEMPERATURE) {
      payload.temperature = Number(process.env.AI_TEMPERATURE)
    }

    const upstream = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      // 统一使用流式调用：思考型模型（Kimi、GLM Flash 等）非流式时正文可能为空
      body: JSON.stringify({ ...payload, stream: true }),
    })

    if (!upstream.ok || !upstream.body) {
      clearTimeout(timer)
      const data = await upstream.json().catch(() => ({}))
      const message = data?.error?.messages ?? data?.error?.message ?? data?.error
      const detail = typeof message === 'string' ? message : `状态码 ${upstream.status}`
      return res.status(502).json({ error: `AI 接口调用失败：${detail}` })
    }

    // 逐行解析 SSE，拼接正文；正文为空时退回思考内容
    let content = ''
    let reasoning = ''
    let streamError = ''
    const decoder = new TextDecoder()
    let sseBuffer = ''
    for await (const chunk of upstream.body) {
      sseBuffer += decoder.decode(chunk, { stream: true })
      const lines = sseBuffer.split('\n')
      sseBuffer = lines.pop() ?? ''
      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed.startsWith('data:')) continue
        const data = trimmed.slice(5).trim()
        if (!data || data === '[DONE]') continue
        try {
          const json = JSON.parse(data)
          if (json.error) {
            streamError =
              typeof json.error === 'string'
                ? json.error
                : (json.error.messages ?? json.error.message ?? JSON.stringify(json.error))
            continue
          }
          const delta = json.choices?.[0]?.delta ?? {}
          if (typeof delta.content === 'string') content += delta.content
          if (typeof delta.reasoning_content === 'string') reasoning += delta.reasoning_content
        } catch {
          // 跳过不完整的 JSON 行
        }
      }
    }
    clearTimeout(timer)

    if (streamError) {
      return res.status(502).json({ error: `AI 接口调用失败：${streamError}` })
    }

    const finalText = content.trim() || reasoning.trim()
    if (!finalText) {
      return res.status(502).json({ error: 'AI 接口返回的内容为空，请稍后重试。' })
    }

    res.json({ content: finalText })
  } catch (error) {
    if (error?.name === 'AbortError') {
      return res.status(504).json({ error: 'AI 接口请求超时，请稍后重试。' })
    }
    res.status(502).json({ error: `无法连接 AI 接口：${error?.message ?? '未知错误'}` })
  }
})

// 生产模式：如果已经构建过，直接用同一端口托管前端页面
const distDir = join(root, 'dist')
if (existsSync(distDir)) {
  app.use(express.static(distDir))
  app.get(/^\/(?!api\/).*/, (_req, res) => {
    res.sendFile(join(distDir, 'index.html'))
  })
}

const port = Number(process.env.PORT) || 8787
app.listen(port, () => {
  console.log(`共创小说工坊服务已启动：http://localhost:${port}`)
  console.log(`AI 接口：${process.env.AI_API_KEY ? '已配置' : '未配置（缺少 AI_API_KEY）'} · 模型 ${process.env.AI_MODEL || DEFAULT_MODEL}`)
})
