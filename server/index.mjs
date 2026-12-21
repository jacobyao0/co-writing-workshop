import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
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
app.use(express.json({ limit: '2mb' }))

/* ---------------- 账号系统：注册 / 登录 / 云端数据同步 ----------------
 * 密码用 scrypt 加盐哈希存储，绝不保存明文；
 * 登录令牌为 HMAC-SHA256 签名的 JSON（含过期时间），无状态、可校验；
 * 每个账号的作品数据单独存在一个 JSON 文件里（data/userdata/<uid>.json）。
 */

const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000 // 7 天
const dataDir = join(root, 'data')
const usersFile = join(dataDir, 'users.json')
const userDataDir = join(dataDir, 'userdata')

function loadUsers() {
  try {
    if (!existsSync(usersFile)) return []
    const parsed = JSON.parse(readFileSync(usersFile, 'utf8'))
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function saveUsers(users) {
  mkdirSync(dataDir, { recursive: true })
  writeFileSync(usersFile, JSON.stringify(users, null, 2))
}

function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  const hash = scryptSync(password, salt, 64).toString('hex')
  return `scrypt$${salt}$${hash}`
}

function verifyPassword(password, stored) {
  const parts = String(stored).split('$')
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false
  const expected = Buffer.from(parts[2], 'hex')
  const actual = scryptSync(password, parts[1], 64)
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

function authSecret() {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET
  // 本地开发默认值：仅用于未配置时的本机演示，生产环境务必在 .env 里设置 AUTH_SECRET。
  return 'co-writing-workshop-dev-secret'
}

function signToken(uid) {
  const payload = Buffer.from(JSON.stringify({ uid, exp: Date.now() + TOKEN_TTL_MS })).toString(
    'base64url',
  )
  const sig = createHmac('sha256', authSecret()).update(payload).digest('base64url')
  return `${payload}.${sig}`
}

function verifyToken(token) {
  const [payload, sig] = String(token).split('.')
  if (!payload || !sig) return null
  const expected = createHmac('sha256', authSecret()).update(payload).digest()
  const actual = Buffer.from(sig, 'base64url')
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    if (!data.uid || typeof data.exp !== 'number' || data.exp < Date.now()) return null
    return data.uid
  } catch {
    return null
  }
}

function authenticate(req, res, next) {
  const header = req.headers.authorization ?? ''
  const uid = verifyToken(header.startsWith('Bearer ') ? header.slice(7) : '')
  if (!uid) {
    return res.status(401).json({ error: '未登录或登录已过期，请重新登录。' })
  }
  const user = loadUsers().find((item) => item.id === uid)
  if (!user) {
    return res.status(401).json({ error: '账号不存在，请重新登录。' })
  }
  req.user = { id: user.id, username: user.username }
  next()
}

function validateCredentials(username, password) {
  if (!/^[\w一-龥]{2,20}$/.test(username)) {
    return '用户名需为 2-20 位字母、数字、下划线或中文。'
  }
  if (typeof password !== 'string' || password.length < 6 || password.length > 64) {
    return '密码长度需为 6-64 位。'
  }
  return ''
}

app.post('/api/auth/register', (req, res) => {
  const { username = '', password = '' } = req.body ?? {}
  const message = validateCredentials(String(username).trim(), password)
  if (message) return res.status(400).json({ error: message })

  const name = String(username).trim()
  const users = loadUsers()
  if (users.some((item) => item.username === name)) {
    return res.status(409).json({ error: '该用户名已被注册。' })
  }

  const user = { id: randomBytes(8).toString('hex'), username: name, pass: hashPassword(password), createdAt: new Date().toISOString() }
  users.push(user)
  saveUsers(users)
  res.json({ token: signToken(user.id), user: { id: user.id, username: user.username } })
})

app.post('/api/auth/login', (req, res) => {
  const { username = '', password = '' } = req.body ?? {}
  const user = loadUsers().find((item) => item.username === String(username).trim())
  if (!user || !verifyPassword(password, user.pass)) {
    return res.status(401).json({ error: '用户名或密码不正确。' })
  }
  res.json({ token: signToken(user.id), user: { id: user.id, username: user.username } })
})

app.get('/api/auth/me', authenticate, (req, res) => {
  res.json({ user: req.user })
})

function userDataFile(uid) {
  return join(userDataDir, `${uid}.json`)
}

app.get('/api/user/data', authenticate, (req, res) => {
  try {
    const file = userDataFile(req.user.id)
    if (!existsSync(file)) return res.json({ projects: [], generations: [], categories: [] })
    res.json(JSON.parse(readFileSync(file, 'utf8')))
  } catch {
    res.status(500).json({ error: '读取云端数据失败。' })
  }
})

app.put('/api/user/data', authenticate, (req, res) => {
  try {
    const body = req.body ?? {}
    mkdirSync(userDataDir, { recursive: true })
    writeFileSync(
      userDataFile(req.user.id),
      JSON.stringify({
        projects: Array.isArray(body.projects) ? body.projects : [],
        generations: Array.isArray(body.generations) ? body.generations : [],
        categories: Array.isArray(body.categories) ? body.categories : [],
      }),
    )
    res.json({ ok: true })
  } catch {
    res.status(500).json({ error: '保存云端数据失败。' })
  }
})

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
