import type { NovelProject } from '@/types/novel'

export function buildShareText(project: NovelProject) {
  const excerpt = project.chapters[0]?.content.replace(/\n+/g, ' ').trim().slice(0, 120) ?? ''
  const description = project.description.trim() || '（暂无简介）'

  return [
    `《${project.title}》`,
    `分类：${project.category}`,
    `简介：${description}`,
    `开篇：${excerpt ? `${excerpt}${excerpt.length >= 120 ? '……' : ''}` : '（尚未开始写作）'}`,
    '',
    '—— 来自共创小说工坊',
  ].join('\n')
}

export function buildFullText(project: NovelProject) {
  const characters = project.characters
    .map((character) => [
      character.name,
      `身份：${character.identity}`,
      `目标：${character.goal}`,
      `弱点：${character.weakness}`,
      character.description,
    ].join('\n'))
    .join('\n\n')

  const chapters = project.chapters
    .map((chapter) => `${chapter.title}\n\n${chapter.content}`)
    .join('\n\n\n')

  return [
    `《${project.title}》`,
    `作者：${project.author}`,
    `分类：${project.category}`,
    `标签：${project.tags.length > 0 ? project.tags.join('、') : '（暂无标签）'}`,
    '',
    '作品简介',
    project.description.trim() || '（暂无简介）',
    '',
    '世界观',
    project.worldview.trim() || '（尚未设定）',
    '',
    '主要角色',
    characters || '暂无角色设定',
    '',
    chapters || '暂无章节',
    '',
  ].join('\n')
}

export function safeFileName(title: string) {
  return title.replace(/[\\/:*?"<>|\s]+/g, '-').replace(/^-+|-+$/g, '') || '共创小说'
}

export async function copyText(text: string) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text)
      return
    } catch {
      // 浏览器拒绝剪贴板权限时，继续使用传统复制方式。
    }
  }

  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  textarea.setAttribute('readonly', '')
  document.body.appendChild(textarea)
  textarea.focus()
  textarea.select()
  const copied = document.execCommand('copy')
  textarea.remove()

  if (!copied) throw new Error('COPY_FAILED')
}

export function downloadTextFile(fileName: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')

  anchor.href = url
  anchor.download = `${fileName}.txt`
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
