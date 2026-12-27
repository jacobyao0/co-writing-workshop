/**
 * 阅读页章节情绪轨道：纯本地关键词规则，不请求任何接口。
 * 把章节文本切成小窗口打分，再做滑动平均与“连续确认”防抖，
 * 只有连续多个窗口指向同一种情绪时才切换，避免单句关键词造成闪烁。
 */

export const EMOTIONS = ['calm', 'tense', 'sad', 'warm', 'mysterious', 'intense'] as const

export type Emotion = (typeof EMOTIONS)[number]

/** 同分时的优先顺序：氛围感与强情绪优先于默认的平静。 */
const PRIORITY: Emotion[] = ['mysterious', 'intense', 'tense', 'sad', 'warm', 'calm']

const KEYWORDS: Record<Emotion, string[]> = {
  calm: [
    '安静', '寂静', '平静', '安宁', '缓缓', '轻轻', '月光', '清晨', '沉睡', '温柔',
    '海风', '潮声', '夜色', '安静地', '慢慢地', '稳稳',
  ],
  tense: [
    '突然', '猛地', '急促', '紧张', '屏住', '握紧', '心跳', '脚步', '敲门', '倒计时',
    '危险', '僵住', '缩回', '追', '逃', '咬紧', '不敢', '逼近',
  ],
  sad: [
    '哭', '泪', '失去', '离开', '死', '告别', '遗忘', '孤独', '遗憾', '空荡',
    '消失', '沉默', '湿漉漉', '葬', '冷清', '缺位', '再也', '错过',
  ],
  warm: [
    '笑', '温暖', '拥抱', '热茶', '家', '守候', '放心', '柔软', '灯火', '铜灯',
    '薪火', '安心', '陪伴', '团聚', '轻声',
  ],
  mysterious: [
    '雾', '影子', '谜', '奇怪', '似乎', '仿佛', '秘密', '无声', '黑影', '陌生',
    '诡异', '传说', '看不见', '记忆', '码头', '深夜', '阴影', '怪谈', '回声',
  ],
  intense: [
    '吼', '喊', '冲', '撞', '爆炸', '血', '撕裂', '暴雨', '狂风', '奔跑',
    '挣脱', '破碎', '火光', '雷', '尖叫', '崩塌', '扑', '砸',
  ],
}

const WINDOW_SIZE = 150
const MAX_WINDOW = 180
const CONFIRM_WINDOWS = 2

function emptyScores(): Record<Emotion, number> {
  return { calm: 0, tense: 0, sad: 0, warm: 0, mysterious: 0, intense: 0 }
}

/** 超长段落按标点切成约 150 字的块。 */
function chunkLong(text: string, size: number): string[] {
  if (text.length <= size) return [text]
  const chunks: string[] = []
  let rest = text
  while (rest.length > size) {
    let cut = -1
    for (const mark of ['。', '！', '？', '；', '…']) {
      const index = rest.lastIndexOf(mark, size)
      if (index > cut) cut = index
    }
    if (cut < size * 0.55) cut = size - 1
    chunks.push(rest.slice(0, cut + 1))
    rest = rest.slice(cut + 1)
  }
  if (rest.trim()) chunks.push(rest)
  return chunks
}

/** 约 120-180 字一块，或每 2 段一块；用于情绪轨道。 */
function splitWindows(text: string): string[] {
  const normalized = text.replace(/\r/g, '').replace(/[ \t]+/g, ' ').trim()
  if (!normalized) return []

  const paragraphs = normalized
    .split(/\n{2,}/)
    .map((item) => item.trim())
    .filter(Boolean)
  const units =
    paragraphs.length > 1
      ? paragraphs
      : normalized.split(/(?<=[。！？!?；;…])/).filter((item) => item.trim().length > 0)
  if (units.length === 0) return [normalized]

  const windows: string[] = []
  let buffer = ''
  let count = 0
  for (const unit of units) {
    const pieces = unit.length > MAX_WINDOW ? chunkLong(unit, WINDOW_SIZE) : [unit]
    for (const piece of pieces) {
      const extra = buffer ? 1 : 0
      if (buffer && (count >= 2 || buffer.length + piece.length + extra > MAX_WINDOW)) {
        windows.push(buffer)
        buffer = ''
        count = 0
      }
      buffer = buffer ? `${buffer}\n${piece}` : piece
      count += 1
      if (buffer.length >= WINDOW_SIZE && count >= 2) {
        windows.push(buffer)
        buffer = ''
        count = 0
      }
    }
  }
  if (buffer.trim()) windows.push(buffer)
  return windows.length > 0 ? windows : [normalized]
}

function scoreWindow(text: string): Record<Emotion, number> {
  const scores = emptyScores()
  for (const emotion of EMOTIONS) {
    for (const keyword of KEYWORDS[emotion]) {
      let from = 0
      while (from < text.length) {
        const index = text.indexOf(keyword, from)
        if (index < 0) break
        scores[emotion] += 1
        from = index + keyword.length
      }
    }
  }
  return scores
}

function pickEmotion(scores: Record<Emotion, number>, fallback: Emotion): Emotion {
  let best = fallback
  let bestScore = 0
  for (const emotion of PRIORITY) {
    if (scores[emotion] > bestScore) {
      best = emotion
      bestScore = scores[emotion]
    }
  }
  return best
}

/** 仅根据文本推断一个基础情绪（用于无章节的作品）。 */
export function inferEmotion(text: string): Emotion {
  const scores = scoreWindow(text)
  let best: Emotion = 'calm'
  let bestScore = 0
  for (const emotion of PRIORITY) {
    if (scores[emotion] > bestScore) {
      best = emotion
      bestScore = scores[emotion]
    }
  }
  if (bestScore > 0) return best

  if (/恐怖|惊悚|诡异|怪谈|悬疑|谜|雾|深夜|阴影/.test(text)) return 'mysterious'
  if (/末日|战斗|逃亡|爆炸|危机|追杀/.test(text)) return 'intense'
  if (/爱情|温暖|家人|青春|校园|治愈/.test(text)) return 'warm'
  if (/死亡|离别|遗忘|失去|悲伤|孤独/.test(text)) return 'sad'
  return 'calm'
}

/**
 * 生成章节情绪：窗口打分 → 滑动平均 → 连续确认后才切换。
 * 文本为空时返回 fallback。
 */
export function analyzeEmotion(text: string, fallback?: Emotion): Emotion {
  const windows = splitWindows(text)
  if (windows.length === 0) return fallback ?? 'calm'

  const raw = windows.map(scoreWindow)
  const smoothed = raw.map((_, index) => {
    const merged = emptyScores()
    let weight = 0
    for (let offset = -1; offset <= 1; offset += 1) {
      const target = raw[index + offset]
      if (!target) continue
      const itemWeight = offset === 0 ? 2 : 1
      for (const emotion of EMOTIONS) merged[emotion] += target[emotion] * itemWeight
      weight += itemWeight
    }
    if (weight > 0) {
      for (const emotion of EMOTIONS) merged[emotion] /= weight
    }
    return merged
  })

  const baseFallback = fallback ?? inferEmotion(text)
  const candidates = smoothed.map((scores) => pickEmotion(scores, baseFallback))

  let current = candidates[0]
  let pending: Emotion | null = null
  let pendingCount = 0
  for (const candidate of candidates.slice(1)) {
    if (candidate === current) {
      pending = null
      pendingCount = 0
      continue
    }
    if (candidate === pending) {
      pendingCount += 1
    } else {
      pending = candidate
      pendingCount = 1
    }
    if (pendingCount >= CONFIRM_WINDOWS) {
      current = candidate
      pending = null
      pendingCount = 0
    }
  }
  return current
}
