/** 登录用户的云端数据同步：登录时拉取云端作品，日常改动自动推送（防抖 1.5 秒）。 */

import { authFetch, getToken } from '@/services/authService'

const PROJECT_STORAGE_KEY = 'co-writing-workshop.projects.v1'
const GENERATION_STORAGE_KEY = 'co-writing-workshop.generations.v1'
const CUSTOM_CATEGORY_STORAGE_KEY = 'co-writing-workshop.categories.v1'

function readKey(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

let syncTimer: number | null = null

async function pushCloudData() {
  if (!getToken()) return
  await authFetch('/api/user/data', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      projects: readKey(PROJECT_STORAGE_KEY),
      generations: readKey(GENERATION_STORAGE_KEY),
      categories: readKey(CUSTOM_CATEGORY_STORAGE_KEY),
    }),
  })
}

/** 作品数据变更后调用：已登录则防抖推送到云端，未登录什么都不做。 */
export function scheduleCloudSync() {
  if (!getToken()) return
  if (syncTimer !== null) window.clearTimeout(syncTimer)
  syncTimer = window.setTimeout(() => {
    syncTimer = null
    void pushCloudData()
  }, 1500)
}

/**
 * 登录成功后的首次同步：
 * - 云端已有数据：拉取覆盖本地（返回 true，页面需要刷新数据）；
 * - 云端为空（新账号）：把本地现有作品推送上去（返回 false）。
 */
export async function syncAfterLogin(): Promise<boolean> {
  const response = await authFetch('/api/user/data')
  if (!response || !response.ok) return false

  const data = (await response.json().catch(() => ({}))) as {
    projects?: unknown[]
    generations?: unknown[]
    categories?: unknown[]
  }

  const hasCloudData = (data.projects?.length ?? 0) > 0 || (data.generations?.length ?? 0) > 0
  if (!hasCloudData) {
    await pushCloudData()
    return false
  }

  window.localStorage.setItem(PROJECT_STORAGE_KEY, JSON.stringify(data.projects ?? []))
  window.localStorage.setItem(GENERATION_STORAGE_KEY, JSON.stringify(data.generations ?? []))
  window.localStorage.setItem(CUSTOM_CATEGORY_STORAGE_KEY, JSON.stringify(data.categories ?? []))
  return true
}
