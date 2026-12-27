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

function buildPrompt({ type, worldview, characters, previousText, requirement, memoryContext }) {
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

    case 'continuation': {
      const memory = typeof memoryContext === 'string' ? memoryContext.trim() : ''
      const continuityRules = [
        '硬性连续性规则：',
        '1. 不得让角色知道台账中标记为“尚不知道”的信息，不得提前说破未回收伏笔；',
        '2. 已死亡或明确离场的角色不能无故出现，除非本次要求明确安排返场；',
        '3. 地点、人物关系、时间线必须沿用台账中的最新状态，不得回退到旧状态；',
        '4. 只使用长期记忆中与当前情节相关的信息，不要罗列设定，不要剧透主线结局。',
      ].join('\n')

      return [
        '你是一位小说续写助手。请根据长期记忆、角色状态和所选章节的结尾，续写下一章正文。',
        '要求：保持原文的语言风格和人物口吻一致，情节要有推进并留下新的悬念；600-1000字（不超过1000字）；只输出正文，不要章节标题、不要任何解释。',
        '',
        continuityRules,
        '',
        memory
          ? `【长期记忆（按优先级整理，已做预算裁剪）】\n${memory}`
          : `世界观：\n${worldview?.trim() || '（尚未设定）'}\n主要角色：\n${characters?.trim() || '（暂无）'}`,
        '',
        `所选章节结尾（必须在剧情与场景上自然承接）：\n${previousText?.trim() || '（尚无章节内容）'}`,
        '',
        `续写要求：${req}`,
      ].join('\n')
    }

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
  const { type, worldview = '', characters = '', previousText = '', requirement = '', memoryContext = '' } = req.body ?? {}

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
  const prompt = buildPrompt({ type, worldview, characters, previousText, requirement, memoryContext })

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

/* ---------------- 小说续写流式接口 ----------------
 * 只服务续写：上游 SSE 的正文增量立即转发给前端，首字即到即显示。
 * 思考过程不下发，避免把推理内容混进正文；关闭思考以压缩首字延迟。
 */
app.post('/api/ai/generate/stream', async (req, res) => {
  const { type, worldview = '', characters = '', previousText = '', requirement = '', memoryContext = '' } =
    req.body ?? {}

  if (type !== 'continuation') {
    return res.status(400).json({ error: '流式生成仅支持小说续写。' })
  }

  const apiKey = process.env.AI_API_KEY
  if (!apiKey) {
    return res.status(400).json({
      error: '尚未配置 AI_API_KEY。请把 .env.example 复制为 .env，填入 API Key 后重启本地服务。',
    })
  }

  const base = (process.env.AI_API_BASE || DEFAULT_API_BASE).replace(/\/+$/, '')
  const model = process.env.AI_MODEL || DEFAULT_MODEL
  const prompt = buildPrompt({ type, worldview, characters, previousText, requirement, memoryContext })

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
  res.setHeader('Cache-Control', 'no-cache, no-transform')
  res.setHeader('Connection', 'keep-alive')
  res.setHeader('X-Accel-Buffering', 'no')
  res.flushHeaders?.()

  const send = (payload) => {
    if (!res.writableEnded) res.write(`data: ${JSON.stringify(payload)}\n\n`)
  }
  // 上游思考阶段可能暂时没有正文，定时发注释行保持连接不被代理掐断。
  const ping = setInterval(() => {
    if (!res.writableEnded) res.write(': ping\n\n')
  }, 5_000)
  const controller = new AbortController()
  const timeoutMs = Number(process.env.AI_TIMEOUT_MS) || 180_000
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const onClose = () => {
    // 客户端断开（刷新/关页）时才中止上游；req 的 close 在请求体读完就会触发，不能用来判断。
    if (res.writableEnded) return
    clearInterval(ping)
    clearTimeout(timer)
    controller.abort()
  }
  res.on('close', onClose)

  try {
    const requestBody = (disableThinking) => ({
      model,
      max_tokens: Number(process.env.AI_MAX_TOKENS) || 8000,
      messages: [{ role: 'user', content: prompt }],
      stream: true,
      ...(disableThinking ? { thinking: { type: 'disabled' } } : {}),
    })
    const post = (disableThinking) =>
      fetch(`${base}/chat/completions`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(requestBody(disableThinking)),
      })

    // 续写要的是正文，思考会明显推迟首字；个别模型不识别 thinking 字段时回退。
    let upstream = await post(true)
    if (upstream.status === 400) {
      upstream = await post(false)
    }

    if (!upstream.ok || !upstream.body) {
      const data = await upstream.json().catch(() => ({}))
      const message = data?.error?.message ?? data?.error?.messages ?? data?.error
      send({ error: `AI 接口调用失败：${typeof message === 'string' ? message : `状态码 ${upstream.status}`}` })
      return res.end()
    }

    let content = ''
    let streamError = ''
    let buffer = ''
    const decoder = new TextDecoder()
    for await (const chunk of upstream.body) {
      buffer += decoder.decode(chunk, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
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
          if (typeof delta.content === 'string' && delta.content) {
            content += delta.content
            send({ delta: delta.content })
          }
        } catch {
          // 跳过不完整的 JSON 行
        }
      }
    }

    if (streamError) {
      send({ error: `AI 接口调用失败：${streamError}` })
    } else if (!content.trim()) {
      send({ error: 'AI 接口返回的内容为空，请稍后重试。' })
    } else {
      send({ done: true })
    }
    res.end()
  } catch (error) {
    const message =
      error?.name === 'AbortError'
        ? 'AI 接口请求超时，请稍后重试。'
        : `无法连接 AI 接口：${error?.message ?? '未知错误'}`
    send({ error: message })
    if (!res.writableEnded) res.end()
  } finally {
    clearInterval(ping)
    clearTimeout(timer)
    res.off('close', onClose)
  }
})

/* ---------------- 长篇续写记忆（独立接口） ----------------
 * 只负责从章节正文提取摘要/台账 JSON；失败、超时、未配置 Key 一律 200 + null，
 * 前端改用本地摘要，不阻塞章节保存与续写。
 */

const MEMORY_MAX_TOKENS = 8000
const MEMORY_TIMEOUT_MS = 90_000

function buildMemoryPrompt({ projectTitle, category, worldview, characters, styleHint, existingBible, chapters }) {
  const chapterBlocks = chapters
    .map((chapter, index) => {
      const content = String(chapter?.content ?? '').slice(-6000)
      return [
        `【第 ${index + 1} 章】`,
        `chapterId: ${String(chapter?.id ?? '')}`,
        `标题: ${String(chapter?.title ?? '')}`,
        '正文:',
        content,
      ].join('\n')
    })
    .join('\n\n')

  return [
    '你是一位严谨的小说连续性编辑。请从给定章节中提取“章节摘要”和“故事台账”，用于后续长篇续写。',
    '只输出一个 JSON 对象，不要 Markdown 代码块，不要解释。',
    'JSON 结构如下：',
    '{',
    '  "storyBible": {"mainline": "故事主线，不超过120字", "coreSettings": "核心设定，不超过220字", "style": "文风要求，不超过60字", "hardRules": ["不可违背的硬规则，最多6条"]},',
    '  "chapterSummaries": [{"chapterId": "必须原样回填", "time": "时间", "place": "地点", "characters": ["出场人物"], "events": "关键事件", "outcome": "结果", "cliffhanger": "遗留悬念", "summary": "150-250字完整摘要"}],',
    '  "ledger": {',
    '    "characters": [{"name": "姓名", "location": "当前所在地点", "goal": "当前目标", "abilities": "能力边界", "relationships": "关系变化", "alive": true, "present": true, "known": "该角色已经知道的信息", "unknown": "该角色尚不知道、续写不得让其说破的信息"}],',
    '    "facts": [{"text": "已发生的关键事实/地点/时间线/世界规则", "type": "event|place|timeline|rule"}],',
    '    "foreshadowing": [{"content": "伏笔或悬念", "status": "open|resolved"}]',
    '  }',
    '}',
    '规则：',
    '1. 每章都必须输出一条 chapterSummaries，chapterId 必须与输入完全一致；summary 必须 150-250 字。',
    '2. 只记录正文能够证实的信息；不确定就留空字符串，绝不臆造。',
    '3. characters 只记录本章出场或被明确提及的角色；alive/present 必须根据正文判断。',
    '4. unknown 写“角色尚不知道的信息”，后续续写不能让其知道；没有就留空。',
    '5. foreshadowing 只记录尚未回收的悬念；本章明确回收的旧伏笔标记 status=resolved。',
    '6. storyBible 在已有内容基础上增量补充，不要覆盖主线与核心设定。',
    '',
    `作品名：${projectTitle || '未命名'}`,
    `分类/标签：${category || '未填写'}`,
    `简介：${styleHint || '（空）'}`,
    `当前世界观：${worldview || '（空）'}`,
    `主要角色设定：\n${characters || '（空）'}`,
    `已有故事主线：${existingBible?.mainline || '（空）'}`,
    `已有核心设定：${existingBible?.coreSettings || '（空）'}`,
    '',
    '待提取章节：',
    chapterBlocks,
  ].join('\n')
}

function parseMemoryJson(text) {
  if (!text) return null
  const cleaned = String(text)
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim()
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try {
    return JSON.parse(cleaned.slice(start, end + 1))
  } catch {
    return null
  }
}

app.post('/api/ai/memory', async (req, res) => {
  const body = req.body ?? {}
  const chapters = Array.isArray(body.chapters) ? body.chapters.slice(0, 3) : []
  if (chapters.length === 0) return res.json({ memory: null })

  const apiKey = process.env.AI_API_KEY
  if (!apiKey) return res.json({ memory: null })

  const base = (process.env.AI_API_BASE || DEFAULT_API_BASE).replace(/\/+$/, '')
  const model = process.env.AI_MODEL || DEFAULT_MODEL
  const prompt = buildMemoryPrompt({
    projectTitle: body.projectTitle,
    category: body.category,
    worldview: body.worldview,
    characters: body.characters,
    styleHint: body.styleHint,
    existingBible: body.existingBible,
    chapters,
  })

  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), MEMORY_TIMEOUT_MS)
    const requestBody = (disableThinking) => ({
      model,
      max_tokens: MEMORY_MAX_TOKENS,
      messages: [{ role: 'user', content: prompt }],
      stream: true,
      ...(disableThinking ? { thinking: { type: 'disabled' } } : {}),
    })
    const post = (disableThinking) =>
      fetch(`${base}/chat/completions`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(requestBody(disableThinking)),
      })

    // 摘要是结构化提取，关闭思考可避免推理占满 token 额度导致 JSON 截断；
    // 个别模型不识别 thinking 字段时（400），回退为普通请求。
    let upstream = await post(true)
    if (upstream.status === 400) {
      upstream = await post(false)
    }

    if (!upstream.ok || !upstream.body) {
      clearTimeout(timer)
      return res.json({ memory: null })
    }

    let content = ''
    let reasoning = ''
    const decoder = new TextDecoder()
    let buffer = ''
    for await (const chunk of upstream.body) {
      buffer += decoder.decode(chunk, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed.startsWith('data:')) continue
        const data = trimmed.slice(5).trim()
        if (!data || data === '[DONE]') continue
        try {
          const json = JSON.parse(data)
          const delta = json.choices?.[0]?.delta ?? {}
          if (typeof delta.content === 'string') content += delta.content
          if (typeof delta.reasoning_content === 'string') reasoning += delta.reasoning_content
        } catch {
          // 忽略不完整行
        }
      }
    }
    clearTimeout(timer)

    const memory = parseMemoryJson(content) || parseMemoryJson(reasoning)
    return res.json({ memory })
  } catch {
    return res.json({ memory: null })
  }
})

/* ---------------- 阅读页自动氛围壁纸 ----------------
 * 与上面的 /api/ai/generate 完全隔离：独立 system prompt、独立模型配置、独立超时。
 * 任何异常（未配置 Key、超时、上游报错、JSON 不合法）都返回 200 + null，
 * 由前端静默回退到现有纸墨主题，不影响阅读、共创与分享功能。
 */

const WALLPAPER_MAX_TOKENS = 340
const WALLPAPER_TIMEOUT_MS = 4000
const WALLPAPER_ALLOWED_MOTIFS = [
  'fog',
  'rain',
  'snow',
  'stars',
  'petals',
  'bubbles',
  'glow',
  'mountains',
  'horizon',
  'waves',
  'cloud',
]

// 模型偶尔仍返回旧版具象图层，这里统一降级到抽象天气/底景。
const WALLPAPER_MOTIF_ALIASES = {
  mist: 'fog',
  wave: 'waves',
  star: 'stars',
  clouds: 'cloud',
  flower: 'petals',
  bubble: 'bubbles',
  lightshaft: 'glow',
  lighthouse: 'glow',
  lamp: 'glow',
  streetlight: 'glow',
  moon: 'glow',
  ink: 'glow',
  city: 'glow',
  tower: 'glow',
  window: 'glow',
  bookshelf: 'glow',
  book: 'glow',
  signboard: 'glow',
  pier: 'waves',
  boat: 'waves',
  vortex: 'waves',
  whale: 'bubbles',
  seabed: 'horizon',
  plankton: 'stars',
}

const WALLPAPER_SYSTEM_PROMPT = [
  '你是一位书籍阅读界面的氛围美术指导。请根据书名、简介和分类/标签，设计一张克制、极简、低饱和的抽象情绪壁纸配方。',
  '只输出一个 JSON 对象，不要 Markdown 代码块，不要任何解释。',
  'JSON 字段必须完整，格式如下：',
  '{',
  '  "scene": "一句话氛围意象，不超过30字",',
  '  "keywords": ["3-6个氛围关键词"],',
  '  "palette": ["#rrggbb", "3-5个低饱和纸墨/水彩配色，从浅到深排列"],',
  '  "motifs": ["从 fog, rain, snow, stars, petals, bubbles, glow, mountains, horizon, waves, cloud 中选择3-6个"],',
  '  "opacity": 0.18,',
  '  "image_prompt": "英文绘图提示词，不超过60词"',
  '}',
  '核心要求：只做抽象情绪与色调，不画任何具象物体。',
  '禁止出现：鲸鱼/鲸骨、钟楼钟面、古寺飞檐、灯塔、码头/木桩/帆船、高楼/阶梯楼/城市天际线、书架/黑板/窗户、人物与文字。',
  '天气与底景只用抽象粒子：雾、雨丝、雪点、星点、花瓣、气泡光点、柔光晕；底景只用柔和远山/地平线/水波/云层，且只放在画面边缘。',
  '示例：深海题材给冷蓝青幽暗渐变 + 微光点/气泡感；古寺题材给青灰山雾 + 暖光晕；海港题材给蓝灰雨雾 + 暖光晕；荒原/钟楼给灰蓝荒凉薄雾 + 孤光。',
  '恐怖/悬疑只让色调更冷更暗、雾更重，不要画具体地点；城市/科幻标签也不能盖掉整体抽象氛围。',
  '画面中央必须安静留白，元素只放在四周；opacity 取值范围 0.08-0.35。',
  '避免紫色、粉色与霓虹色；配色必须与题材一致，不能所有题材都用同一套颜色。',
].join('\n')

function parseJsonObject(text) {
  if (typeof text !== 'string') return null
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```$/, '')
    .trim()

  const candidates = [cleaned]
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start >= 0 && end > start) candidates.push(cleaned.slice(start, end + 1))

  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate)
    } catch {
      // 尝试下一个候选文本
    }
  }
  return null
}

function normalizeHexColor(value) {
  if (typeof value !== 'string') return ''
  const color = value.trim().toLowerCase()
  if (/^#[0-9a-f]{6}$/.test(color)) return color
  if (/^#[0-9a-f]{3}$/.test(color)) {
    return `#${color
      .slice(1)
      .split('')
      .map((char) => char + char)
      .join('')}`
  }
  return ''
}

function normalizeWallpaperRecipe(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null

  const scene = typeof value.scene === 'string' ? value.scene.trim().slice(0, 60) : ''
  const keywords = Array.isArray(value.keywords)
    ? value.keywords
        .filter((item) => typeof item === 'string')
        .map((item) => item.trim().slice(0, 16))
        .filter(Boolean)
        .slice(0, 6)
    : []
  const palette = Array.isArray(value.palette)
    ? Array.from(new Set(value.palette.map(normalizeHexColor).filter(Boolean))).slice(0, 5)
    : []
  const motifs = Array.isArray(value.motifs)
    ? Array.from(
        new Set(
          value.motifs
            .filter((item) => typeof item === 'string')
            .map((item) => {
              const key = item.trim().toLowerCase()
              return WALLPAPER_MOTIF_ALIASES[key] || key
            })
            .filter((item) => WALLPAPER_ALLOWED_MOTIFS.includes(item)),
        ),
      ).slice(0, 8)
    : []
  const rawOpacity = Number(value.opacity)
  const opacity = Number.isFinite(rawOpacity) ? Math.min(0.35, Math.max(0.08, rawOpacity)) : 0.16
  const imagePrompt =
    typeof value.image_prompt === 'string' ? value.image_prompt.trim().slice(0, 400) : ''

  // 完全没有有效美术信息时视为失败，前端继续使用纸墨默认。
  if (!scene && keywords.length === 0 && palette.length === 0 && !imagePrompt) return null

  return {
    scene,
    keywords,
    palette: palette.length > 0 ? palette : ['#efe9dc', '#c9d2cb', '#8b9a94'],
    motifs: motifs.length > 0 ? motifs : ['mist', 'glow'],
    opacity,
    image_prompt: imagePrompt,
  }
}

async function requestWallpaperRecipe({ title, summary, theme }) {
  // 独立可配置：优先 WALLPAPER_*，未配置时才复用已有的 AI Key（不修改其配置）。
  const apiKey = process.env.WALLPAPER_API_KEY || process.env.AI_API_KEY
  if (!apiKey) return null

  const base = (process.env.WALLPAPER_API_BASE || 'https://api.deepseek.com').replace(/\/+$/, '')
  const model = process.env.WALLPAPER_MODEL || 'deepseek-chat'
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), WALLPAPER_TIMEOUT_MS)

  try {
    const upstream = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        max_tokens: WALLPAPER_MAX_TOKENS,
        temperature: 0.7,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: WALLPAPER_SYSTEM_PROMPT },
          {
            role: 'user',
            content: [
              `书名：${title}`,
              `简介：${summary || '（暂无简介）'}`,
              `分类/主题：${theme || '（未填写）'}`,
            ].join('\n'),
          },
        ],
      }),
    })

    if (!upstream.ok) return null

    const data = await upstream.json().catch(() => null)
    const content = data?.choices?.[0]?.message?.content
    return normalizeWallpaperRecipe(parseJsonObject(content))
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

app.post('/api/wallpaper-recipe', async (req, res) => {
  res.set('Cache-Control', 'no-store')

  // 只读取这三个字段，其余字段一律忽略。
  const body = req.body ?? {}
  const title = typeof body.title === 'string' ? body.title.trim() : ''
  const summary = typeof body.summary === 'string' ? body.summary.trim() : ''
  const theme = typeof body.theme === 'string' ? body.theme.trim() : ''

  if (!title) return res.json(null)

  const recipe = await requestWallpaperRecipe({
    title: title.slice(0, 120),
    summary: summary.slice(0, 400),
    theme: theme.slice(0, 60),
  })
  res.json(recipe)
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
