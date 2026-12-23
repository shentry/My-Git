import type { Report } from './collect'

const sum = (values: number[]) => values.reduce((a,b) => a+b, 0)
const log = (n: number) => Math.log2(1+n)

// 52 columns leave one or two extra calendar days. Include them in the final cell.
export function calendar({daily, year}: Pick<Report,'daily'|'year'>) {
  const cells = Array<number>(364).fill(0)
  for (const [date,count] of Object.entries(daily)) {
    const index = (Date.parse(date) - Date.UTC(year,0,1)) / 86400000
    cells[Math.min(index,363)] += count
  }
  return cells
}

function season(month: number) {
  if (month >= 3 && month <= 6) return '想必好天气给你带来了好心情和好状态。'
  if (month >= 7 && month <= 8) return '盛夏时节，你写代码的状态也跟着一路升温。'
  if (month >= 9 && month <= 11) return '秋高气爽，正适合静下心来好好打磨代码。'
  return '窗外天冷，屋里敲代码的心思反而格外热乎。'
}

export function rhythm(months: number[]) {
  const total = sum(months), peak = Math.max(...months), active = months.filter(Boolean).length
  const pivot = months.indexOf(peak)
  // Expand around the peak through consecutive months of comparable activity.
  let left = pivot, right = pivot
  while (left > 0 && months[left-1] >= peak / 2) left--
  while (right < months.length-1 && months[right+1] >= peak / 2) right++
  const start = left+1, end = right+1
  const range = start === end ? `${start}月` : `${start}月到${end}月`
  const concentrated = peak > total * .35 || (end-start < 7 && sum(months.slice(left,right+1)) > total * .6)
  const note = !total ? '' : concentrated ? `${range}期间你的提交最勤，${season(pivot+1)}`
    : active >= 8 ? `全年有 ${active} 个月都在稳稳推进，这份细水长流的节奏格外难得。`
    : `全年有 ${active} 个月留下了提交记录，每次打开编辑器都带来了新进展。`
  const span = `${start === end ? start : `${start}—${end}`}月`
  return { peak, active, start, end, month: peak ? `${pivot+1}月` : '', note,
    bracket: !peak ? '' : end-start >= 3 ? `${span} · 持续活跃` : concentrated ? `${span} · 高频推进` : span }
}

function formatDay(date: string, year: number) {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return ''
  const [y,m,d] = date.split('-').map(Number)
  return y === year && new Date(Date.UTC(y,m-1,d)).toISOString().startsWith(date) ? `${m}月${d}日` : ''
}

function timeCopy(hour: number) {
  if (hour < 0) return []
  if (hour < 6) return ['深夜安静下来后','你的思路格外清晰']
  if (hour < 12) return ['上午精力最充沛','写起代码来格外顺手']
  if (hour === 12) return ['午间这一小段空档','也顺手推进了不少改动']
  if (hour < 18) return ['午后阳光正好','写起代码来也格外顺畅']
  if (hour < 22) return ['傍晚之后的清静时光','你留给了自己的项目']
  return ['睡前把改动推上去','这一天才算稳稳收尾']
}

function languageCopy(data: Report['languages']) {
  const valid = data.filter(x => x.name?.trim() && x.count > 0).sort((a,b) => b.count-a.count)
  const total = sum(valid.map(x => x.count))
  const languages = valid.map(x => ({name:x.name.trim(), percent:100*x.count/total}))
  const lead = languages[0]?.name
  const others = languages.slice(1).map(x => x.name).join('、')
  const languageNote = !lead ? '' : !others ? `一整年都在和 ${lead} 打交道，想必你对它已经熟门熟路了。`
    : `在用过的 ${languages.length} 种语言里，${lead} 的频率最高，想必你为了掌握它花了不少时间和心思。`
  const secondaryNote = others ? `遇到合拍的场景，你也会顺手拉上 ${others} 一起帮忙。` : ''
  return { languages, lead, languageNote, secondaryNote }
}

const labels = { collaboration:'开源协作', community:'社区关注', delivery:'版本交付', maker:'独立建仓', depth:'单仓深耕', light:'轻度记录', general:'年度记录' }
type Focus = keyof typeof labels

export function narrative(r: Report) {
  const { commits: c, pullRequests: pr, mergedPullRequests: merged, issues, releases, createdRepositories: created } = r.totals
  const { followers, public_repos: published } = r.user
  const cycle = rhythm(r.months)
  const day = formatDay(r.mostActiveDate, r.year)
  const hour = r.hours.some(Boolean) ? r.hours.indexOf(Math.max(...r.hours)) : -1
  const clock = hour < 0 ? '' : `${String(hour).padStart(2,'0')}:00`
  const repos = r.repos.filter(x => x.commits > 0).sort((a,b) => b.commits-a.commits)
  const repoTotal = sum(repos.map(x => x.commits))
  const top = repos[0]?.name?.trim()
  const share = repoTotal ? repos[0].commits/repoTotal : 0
  const percent = Math.round(share*100)
  const language = languageCopy(r.languages)
  const scores = {
    collaboration: (merged >= 3 ? 100 : 0) + 8*log(merged) + 4*log(pr) + 3*log(issues),
    community: (followers >= 20 ? pr < 3 ? 100 : 55 : 0) + 4*log(followers) + 2*log(published),
    delivery: releases ? 100 + 8*log(releases) : 0,
    maker: created ? (c >= 50 && created >= 3 ? 70 : 0) + 3*log(c) + 6*log(created) : 0,
    depth: (share >= .45 ? 65 : 0) + 30*share,
    light: c < 30 && pr < 3 && merged < 3 && !releases && followers < 20 ? 99 : 0,
  }
  type Dimension = keyof typeof scores
  const ranked = (Object.keys(scores) as Dimension[]).filter(k => scores[k] > 0).sort((a,b) => scores[b]-scores[a])
  const eligible = { collaboration: merged > 0, community: followers >= 20, delivery: !!releases,
    maker: c > 0 && created >= 3, depth: !!top && share >= .45, light: c > 0 && !!(day || cycle.month) }
  const first: Focus = ranked.find(k => eligible[k]) ?? 'general'
  const highlights = ranked.filter(k => k !== first).slice(0,2)
  const captions = {
    collaboration: `今年有 ${merged} 个 PR 合进了别人的项目，你的代码正在帮到更多人。`,
    community: `${published} 个公开仓库收获了 ${followers} 位关注者，你写下的东西一直有人在看。`,
    delivery: `这一年共发布了 ${releases} 个正式版本，把阶段成果稳稳交了出去。`,
    maker: `这一年一共留下 ${c} 次提交，把一个个零散的念头都变成了真代码。`,
    depth: `全年 ${c} 次提交里，有 ${percent}% 都留给了 ${top}，看得出来你对它格外上心。`,
    light: `今年一共推了 ${c} 次代码，忙碌生活之余，依然留了时间给热爱的东西。`,
    general: `这一年一共留下 ${c} 次提交，稳稳记录着你走过的每一步。`,
  }
  const metrics = {
    merged: [merged,'合并 PR','个 PR 被合并'], pr: [pr,'创建 PR'], issues: [issues,'提出 Issue'],
    followers: [followers,'关注者','位关注者'], published: [published,'公开仓库'],
    releases: [releases,'正式发版','个正式版本'], commits: [c,'年度总提交','次提交'], created: [created,'新建仓库'],
    streak: [r.longestStreak,'最长连续提交'], share: [percent,'首位仓库提交占比'], active: [cycle.active,'活跃月份'],
  } as const
  type Metric = keyof typeof metrics
  const orders: Record<Focus, Metric[]> = {
    collaboration: ['merged','pr','issues','commits'], community: ['followers','published','commits','created'],
    delivery: ['releases','commits'], maker: ['commits','created'], depth: ['commits','share'],
    light: ['commits','active'], general: ['commits'],
  }
  const heroKey = first === 'collaboration' ? 'merged' : first === 'community' ? 'followers' : first === 'delivery' ? 'releases' : 'commits'
  const [value,label,unit] = metrics[heroKey]
  const secondary = highlights.map(k => orders[k].find(key => !orders[first].includes(key) && metrics[key][0] > 0))
  const keys = new Set([...orders[first], ...secondary, 'streak','created','active','share','published','followers'] as const)
  const stats = [...keys].filter((k): k is Metric => !!k && k !== heroKey && metrics[k][0] > 0 && (k !== 'streak' || r.longestStreak >= 3)).slice(0,4)
    .map(k => ({ label: metrics[k][1], value: metrics[k][0].toLocaleString('zh-CN') + (k === 'share' ? '%' : k === 'streak' ? ' 天' : '') }))
  const facts = {
    merged: ['合并 PR 数', merged], repo: ['最常打理仓库', top], day: ['最忙碌的一天', day],
    followers: ['收获关注者', followers], published: ['公开仓库数', published], language: ['最常用语言', language.lead],
    releases: ['正式发版数', releases], streak: ['最长连续提交', r.longestStreak && `${r.longestStreak} 天`],
    commits: ['年度总提交', c], active: ['活跃月份数', cycle.active], created: ['新建仓库数', created],
    pr: ['创建 PR 数', pr], issues: ['提出 Issue 数', issues],
  } as const
  type Fact = keyof typeof facts
  const personal: Fact[] = ['repo','day','streak']
  const priorities: Record<Focus, Fact[]> = {
    collaboration: ['merged','repo','day'], community: ['followers','published','language'], delivery: ['releases','repo','day'],
    maker: personal, depth: personal, general: personal, light: ['commits','active','language'],
  }
  const candidates = new Set([...priorities[first], ...highlights.flatMap(k => priorities[k]), ...Object.keys(facts) as Fact[]])
  const archive = [...candidates].filter(k => facts[k][1]).slice(0,3).map(k => ({label: facts[k][0], value: facts[k][1]}))
  const intro = created >= 5 ? `今年新建了 ${created} 个仓库，但你最放心不下的还是它们。`
    : top && share >= .45 ? `${top} 占了今年 ${percent}% 的提交，大半心思都花在它身上了。`
    : '按提交次数排下来，今年最常打理的项目都在这里。'
  return { scores, first, highlights, cycle, day, clock, timeHeading: timeCopy(hour), kicker: labels[first],
    hero: { value,label,unit }, stats, caption: captions[first], top, repos: repos.filter(x => x.name?.trim()), repoTotal, intro,
    ...language, archive, title: `${r.year} 年度档案`, ending: [`翻过 ${r.year}，`,'明年再开新的一页'],
    wish: '愿明年敲下的每一行代码，都能顺顺利利跑通。' }
}
