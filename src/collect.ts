type Repo = {
  name: string
  html_url: string
  created_at: string
  language: string | null
  fork: boolean
  commits: number
}

type User = {
  login: string; name: string | null; avatar_url: string
  public_repos: number; followers: number; following: number
}

type Commit = { commit: { author?: {date: string}; committer?: {date: string} } }
type Release = { author?: {login: string}; published_at: string | null; draft: boolean }

export type Report = Awaited<ReturnType<typeof collect>>

export async function collect(login: string, year: number, timezone: string, token: string, progress: (s: string) => void) {
  async function github<T>(path: string): Promise<T> {
    const response = await fetch(`https://api.github.com${path}`, { headers: {
      Accept: 'application/vnd.github+json', ...(token ? { Authorization: `Bearer ${token}` } : {}),
    } })
    if (!response.ok) {
      const remaining = response.headers.get('x-ratelimit-remaining')
      const reset = response.headers.get('x-ratelimit-reset')
      let detail = ''
      try {
        const body = await response.json() as { message?: string }
        detail = body.message || ''
      } catch { /* response may not be JSON */ }
      if (response.status === 403 || response.status === 429) {
        const resetText = reset ? new Date(Number(reset) * 1000).toLocaleTimeString() : ''
        const reason = remaining === '0' || /rate limit/i.test(detail)
          ? `GitHub API 请求额度已用完${resetText ? `，约在 ${resetText} 重置` : ''}。请在首页展开「可选：GitHub Token」，填写个人 Access Token 后重试。`
          : `GitHub 拒绝了请求（403）：${detail || '可能是网络代理或 API 权限限制'}。请稍后重试，或填写 GitHub Token。`
        throw new Error(reason)
      }
      throw new Error(`GitHub API ${response.status} ${response.statusText}${detail ? `：${detail}` : ''}`)
    }
    return response.json()
  }
  async function* pages<T>(path: string) {
    const separator = path.includes('?') ? '&' : '?'
    for (let page = 1; ; page++) {
      const batch = await github<T[]>(`${path}${separator}per_page=100&page=${page}`)
      yield* batch
      if (batch.length < 100) break
    }
  }
  const warnings: string[] = []
  const owner = encodeURIComponent(login)
  progress('读取 GitHub 用户资料…')
  const user = await github<User>(`/users/${owner}`)
  progress('读取公开仓库…')
  const repos: Repo[] = []
  for await (const repo of pages<Repo>(`/users/${owner}/repos?type=owner&sort=updated`)) {
    if (!repo.fork) repos.push({ ...repo, commits: 0 })
  }
  const months: number[] = Array(12).fill(0)
  const hours: number[] = Array(24).fill(0)
  const days = new Map<string, number>()
  const languageCounts = new Map<string, number>()
  const local = new Intl.DateTimeFormat('sv-SE', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })
  // Pad UTC bounds before filtering dates in the selected timezone.
  const range = `since=${year - 1}-12-31T00:00:00Z&until=${year + 1}-01-02T00:00:00Z`
  const path = (repo: Repo) => `/repos/${owner}/${encodeURIComponent(repo.name)}`
  let commits = 0
  for (const [i, repo] of repos.entries()) {
    progress(`读取提交记录（${i + 1}/${repos.length}）：${repo.name}`)
    try {
      for await (const item of pages<Commit>(`${path(repo)}/commits?author=${owner}&${range}`)) {
        const raw = item.commit.author?.date || item.commit.committer?.date
        if (!raw) continue
        const parts = local.formatToParts(new Date(raw))
        const get = (type: string) => parts.find(p => p.type === type)?.value || '0'
        if (+get('year') !== year) continue
        const day = `${year}-${get('month')}-${get('day')}`
        days.set(day, (days.get(day) || 0) + 1)
        months[+get('month') - 1]++
        hours[+get('hour')]++
        commits++
        repo.commits++
      }
    } catch { warnings.push(`仓库 ${repo.name} 的提交记录未能完整读取`) }
    if (repo.language && repo.commits) languageCounts.set(repo.language, (languageCounts.get(repo.language) || 0) + repo.commits)
  }
  progress('统计 Pull Request、Issue 和 Release…')
  async function count(filter: string) {
    const q = `author:${user.login} is:public ${filter}:${year}-01-01..${year}-12-31`
    try {
      const result = await github<{total_count: number}>(`/search/issues?q=${encodeURIComponent(q)}&per_page=1`)
      return result.total_count
    } catch { warnings.push(`未能读取 ${filter} 统计`); return 0 }
  }
  const pullRequests = await count('is:pr created')
  const mergedPullRequests = await count('is:pr is:merged merged')
  const issues = await count('is:issue created')
  let releases = 0
  for (const [i, repo] of repos.entries()) {
    progress(`读取发布记录（${i + 1}/${repos.length}）`)
    try {
      for await (const release of pages<Release>(`${path(repo)}/releases`)) {
        if (!release.draft && release.author?.login === user.login && release.published_at?.startsWith(`${year}-`)) releases++
      }
    } catch { warnings.push(`仓库 ${repo.name} 的发布记录未能完整读取`) }
  }
  let longestStreak = 0, streak = 0, previous = 0, mostActiveDate = ''
  for (const day of [...days.keys()].sort()) {
    const time = Date.parse(day)
    streak = time - previous === 86400000 ? streak + 1 : 1
    longestStreak = Math.max(streak, longestStreak)
    previous = time
    if ((days.get(day) || 0) > (days.get(mostActiveDate) || 0)) mostActiveDate = day
  }
  const languages = [...languageCounts].map(([name, count]) => ({name, count})).sort((a,b) => b.count - a.count)
  const createdRepositories = repos.filter(r => r.created_at.startsWith(`${year}-`)).length
  const participatedRepositories = repos.filter(r => r.commits).length
  const totals = { commits, pullRequests, mergedPullRequests, issues, releases, createdRepositories, participatedRepositories }
  return { user, year, timezone, totals, months, hours, daily: Object.fromEntries(days), longestStreak, mostActiveDate, languages, repos: repos.sort((a,b) => b.commits - a.commits), warnings }
}
