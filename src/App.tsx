import { useMemo, useRef, useState } from 'react'
import { collect, type Report } from './collect'
import { narrative } from './narrative'
import { Poster } from './Poster'
import './App.css'
import './poster-themes.css'

const backgrounds = { paper: '#F6F2E9', vinyl: '#0D0F12', chronicle: '#EFECE4' }
type Theme = keyof typeof backgrounds
const fmt = (n: number) => n.toLocaleString('zh-CN')

function download(name: string, file: Blob | string) {
  const a = document.createElement('a')
  a.href = typeof file === 'string' ? file : URL.createObjectURL(file)
  a.download = name
  a.click()
  if (file instanceof Blob) setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}

function buildMarkdown(r: Report, story: ReturnType<typeof narrative>) {
  const top = story.repos.slice(0,5)
  return `# ${r.year} GitHub 年度报告：@${r.user.login}

## ${story.kicker}

${story.caption}

- Commit：${fmt(r.totals.commits)}
- 创建 Pull Request：${fmt(r.totals.pullRequests)}
- 合并 Pull Request：${fmt(r.totals.mergedPullRequests)}
- Issue：${fmt(r.totals.issues)}
- Release：${fmt(r.totals.releases)}
- 今年创建的仓库：${fmt(r.totals.createdRepositories)}
- 最长连续活动：${r.longestStreak} 天

## 代码时间

${story.cycle.note}

- 最活跃月份：${story.cycle.month || '—'}
- 最活跃日期：${story.day || '—'}
- 常见活动时间：${story.clock || '—'}

## 代表性项目

${top.map((x,i) => `${i+1}. [${x.name}](${x.html_url})：${x.commits} 次 Commit${x.language ? `，主要语言：${x.language}` : ''}`).join('\n') || '今年没有获取到仓库提交记录。'}

## 技术偏好

${story.languages.slice(0,8).map(x => `- ${x.name}`).join('\n') || '- 暂无数据'}

## 当前 GitHub 状态

- Followers：${fmt(r.user.followers)}
- Following：${fmt(r.user.following)}
- 公开仓库：${fmt(r.user.public_repos)}

## ${story.title}

${story.archive.map(x => `- ${x.label}：${x.value}`).join('\n')}

${story.ending.join('  \n')}

${story.wish}`
}

export default function App() {
  const [login, setLogin] = useState('')
  const [today] = useState(() => new Date())
  const [year, setYear] = useState(today.getFullYear() - 1)
  const [timezone, setTimezone] = useState('Asia/Shanghai')
  const [token, setToken] = useState('')
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [report, setReport] = useState<Report | null>(null)
  const [copied, setCopied] = useState(false)
  const [theme, setTheme] = useState<Theme>('paper')
  const [exporting, setExporting] = useState(false)
  const posterRef = useRef<HTMLElement>(null)
  const story = useMemo(() => report && narrative(report), [report])

  async function generate() {
    if (status) return
    if (!login.trim()) return setError('请输入 GitHub 用户名')
    setError('')
    try { setReport(await collect(login.trim(), year, timezone, token.trim(), setStatus)) }
    catch (e) { setError(`生成失败：${e instanceof Error ? e.message : '未知错误'}`) }
    finally { setStatus('') }
  }
  async function savePoster() {
    if (!posterRef.current || !report || exporting) return
    setExporting(true); setError('')
    try {
      const { exportPoster } = await import('./exportPoster')
      const png = await exportPoster(posterRef.current, backgrounds[theme])
      download(`year-in-git-${report.user.login}-${report.year}.png`,png)
    } catch { setError('长图未能完整生成，请稍后重试。') }
    finally { setExporting(false) }
  }
  const prompt = report && story ? `请生成一张个人 GitHub ${report.year} 年度总结海报。用户：@${report.user.login}。${story.kicker}。${story.caption}${story.cycle.note}核心数字：${story.hero.value} ${story.hero.unit}。${story.stats.length ? story.stats.map(s => s.label + ' ' + s.value).join('；') + '。' : ''}${story.languages.length ? `主要语言：${story.languages.slice(0,5).map(x => x.name).join('、')}。` : ''}适合社交平台长图，不添加数据之外的数字或排名。` : ''
  return <main className={`app theme-${theme}`}>
    <header className="topbar"><span className="brand">YEAR IN GIT</span><span className="year-label">你的代码年度回顾</span></header>
    {!report || !story ? <section className="landing">
      <div className="eyebrow">GitHub 年度报告</div>
      <h1>这一年，<br /><em>你在 GitHub 上留下了什么？</em></h1>
      <p className="lead">输入用户名，根据公开的提交和项目生成年度报告。</p>
      <div className="form-card">
        <label>GitHub 用户名<input value={login} onChange={(e) => setLogin(e.target.value)} placeholder="例如 octocat" onKeyDown={(e) => e.key === 'Enter' && generate()} /></label>
        <div className="row"><label>报告年份<input type="number" min="2008" max={today.getFullYear()} value={year} onChange={(e) => setYear(Number(e.target.value))} /></label><label>时区<select value={timezone} onChange={(e) => setTimezone(e.target.value)}><option>Asia/Shanghai</option><option>Asia/Tokyo</option><option>Europe/London</option><option>America/New_York</option><option>UTC</option></select></label></div>
        <details><summary>可选：GitHub Token（提高 API 限额）</summary><input type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder="只保存在当前页面，不会上传" /></details>
        <button className="primary" disabled={!!status} onClick={generate}>生成我的年度报告 <span>→</span></button>
        {status && <p className="status">{status}</p>}{error && <p className="error">{error}</p>}
      </div>
      <p className="theme-note">支持 纸感杂志 · 深夜黑胶 · 复古特刊 三种海报导出</p><div className="principles"><span>本地运行</span><span>不保存数据</span><span>可开源</span><span>支持自定义生图提示词</span></div>
    </section> : <section className="report-shell">
      <div className="report-toolbar">
        <button disabled={exporting} onClick={() => {setReport(null); setError(''); setCopied(false)}}>重新生成</button>
        <label className="theme-picker">主题 <select disabled={exporting} value={theme} onChange={e => setTheme(e.target.value as Theme)}>
          <option value="paper">纸感杂志</option><option value="vinyl">深夜黑胶</option><option value="chronicle">复古特刊</option>
        </select></label>
        <button className="save-button" disabled={exporting} onClick={savePoster}>{exporting ? '正在生成高清图…' : '导出高清长图'}</button>
        <button onClick={() => download(`github-${report.user.login}-${report.year}.md`, new Blob([buildMarkdown(report,story)],{type:'text/markdown'}))}>下载 Markdown</button>
        <button onClick={async () => {
          try { await navigator.clipboard.writeText(prompt); setCopied(true); setError('') }
          catch { setError('请允许浏览器访问剪贴板后重试。') }
        }}>{copied ? '已复制生图提示词' : '复制生图提示词'}</button>
        {error && <p role="alert" className="error">{error}</p>}
        {!!report.warnings.length && <details><summary>数据读取详情</summary>{report.warnings.map(w => <p key={w}>{w}</p>)}</details>}
      </div>
      <div className="stage"><article className="poster" ref={posterRef}>
        <Poster report={report} story={story} today={today}/>
      </article></div>
    </section>}
  </main>
}
