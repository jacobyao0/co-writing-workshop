/** 账号系统：注册 / 登录 / 当前登录态。令牌保存在 localStorage，请求时带 Authorization 头。 */

const AUTH_STORAGE_KEY = 'co-writing-workshop.auth.v1'

export interface AuthUser {
  id: string
  username: string
}

interface StoredAuth {
  token: string
  user: AuthUser
}

function readStored(): StoredAuth | null {
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as StoredAuth
    return parsed?.token && parsed?.user?.id ? parsed : null
  } catch {
    return null
  }
}

export function getToken(): string | null {
  return readStored()?.token ?? null
}

export function getCurrentUser(): AuthUser | null {
  return readStored()?.user ?? null
}

export function logout() {
  window.localStorage.removeItem(AUTH_STORAGE_KEY)
}

function storeAuth(data: StoredAuth) {
  window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(data))
}

export type AuthResult = { ok: true; user: AuthUser } | { ok: false; error: string }

async function requestAuth(path: string, username: string, password: string): Promise<AuthResult> {
  try {
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    })
    const data = (await response.json().catch(() => ({}))) as {
      token?: string
      user?: AuthUser
      error?: string
    }
    if (!response.ok || !data.token || !data.user) {
      return { ok: false, error: data.error ?? `服务返回错误（${response.status}）` }
    }
    storeAuth({ token: data.token, user: data.user })
    return { ok: true, user: data.user }
  } catch {
    return { ok: false, error: '无法连接本地服务，请确认服务已启动（npm run dev:server）。' }
  }
}

export function register(username: string, password: string): Promise<AuthResult> {
  return requestAuth('/api/auth/register', username, password)
}

export function login(username: string, password: string): Promise<AuthResult> {
  return requestAuth('/api/auth/login', username, password)
}

/** 携带登录令牌的通用请求；401 时自动清理本地登录态。 */
export async function authFetch(path: string, init: RequestInit = {}): Promise<Response | null> {
  const token = getToken()
  if (!token) return null
  const headers = new Headers(init.headers)
  headers.set('Authorization', `Bearer ${token}`)
  try {
    const response = await fetch(path, { ...init, headers })
    if (response.status === 401) logout()
    return response
  } catch {
    return null
  }
}
