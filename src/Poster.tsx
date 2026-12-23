import type { Report } from './collect'
import { calendar, narrative } from './narrative'

type Story = ReturnType<typeof narrative>
const fmt = (n: number) => n.toLocaleString('zh-CN')
const pct = (n: number) => `${n < .1 && n > 0 ? '<0.1' : +n.toFixed(1)}%`

function Heatmap({ report }: { report: Report }) {
  const days = calendar(report)
  const peak = Math.max(1,...days)
  return <div className="card heat">
    <div className="between"><b>年度贡献热力图</b><span className="legend">少{[0,1,2,3,4].map(i => <i key={i} data-level={i}/>)}多</span></div>
    <div className="cells">{days.map((n,i) => <i key={i} data-level={Math.ceil(n*4/peak)} title={`${n} 次提交`}/>)}</div>
  </div>
}

function Heading({lines}: {lines: string[]}) {
  return <h2>{lines.map(line => <span key={line}>{line}</span>)}</h2>
}

function Chart({months, cycle}: {months: number[]; cycle: Story['cycle']}) {
  const {start,end,peak,bracket} = cycle
  const center = Math.min(83,Math.max(17,(start+end-1)*100/24))
  return <div className="chart">
    {bracket && <><div className="range-label" style={{marginLeft:`${center}%`}}>{bracket}</div>
      <div className="range-grid"><div className="bracket" style={{gridColumn:`${start} / ${end+1}`}}/></div></>}
    <div className="bars">{months.map((n,i) => {
      const high = peak > 0 && n === peak
      return <div key={i} className={`column ${high ? 'peak' : ''}`} title={`${i+1}月 ${n} 次提交`}>
        <div className="bar-label">{high && <b>峰值</b>}<span>{n >= 10000 ? `${+(n/1000).toFixed(1)}k` : n}</span></div>
        <i className="bar" style={{height:Math.max(4,n*120/Math.max(peak,1))}}/>
        <span className="month">{String(i+1).padStart(2,'0')}</span>
      </div>
    })}</div>
  </div>
}

function Track({percent}: {percent:number}) {
  return <div className="track"><i style={{width:`${percent}%`}}/></div>
}

function Languages({ story }: { story: Story }) {
  const [lead,...rest] = story.languages
  if (!lead) return null
  return <section className="poster-section stack">
    <h3>04 · 常用语言</h3>
    <div className="card major feature language">
      <div className="between"><strong>{lead.name}</strong><b>{pct(lead.percent)}</b></div>
      <div className="wave" aria-hidden="true">{Array.from({length:60},(_,i) => <i key={i} style={{height:4+Math.abs(Math.sin(i*.42)*Math.cos(i*.13))*32}}/>)}</div>
      <p>{story.languageNote}</p>
      <Track percent={lead.percent}/>
    </div>
    {rest.length > 0 && <div className="secondary">
      <p>{story.secondaryNote}</p>
      {rest.map(x => <div className="mix" key={x.name}><b>{x.name}</b><Track percent={x.percent}/><span>{pct(x.percent)}</span></div>)}
    </div>}
  </section>
}

function RepoCopy({text, name}: {text:string; name?:string}) {
  const index = name ? text.indexOf(name) : -1
  if (!name || index < 0) return <p>{text}</p>
  return <p>{text.slice(0,index)}<span className="repo-inline truncate" title={name}>{name}</span>{text.slice(index+name.length)}</p>
}

export function Poster({report:r,story:s,today}: {report:Report; story:Story; today:Date}) {
  const {user,year,longestStreak} = r
  const streak = longestStreak >= 3
  const number = fmt(s.hero.value)
  return <>
    <section className="poster-section cover">
      <div className="between"><span className="stamp">GITHUB WRAPPED · {year}</span><span>年度回顾</span></div>
      <div className="avatar">{user.login[0].toUpperCase()}
        {user.avatar_url && <img crossOrigin="anonymous" referrerPolicy="no-referrer" src={user.avatar_url} alt="" onError={e => {e.currentTarget.hidden = true}}/>}
      </div>
      <h1 className="poster-title"><span>{year}</span><span>留在仓库里的这一年</span></h1>
      <div className="author"><b>@{user.login}</b>{user.name && <span>{user.name}</span>}</div>
      <Heatmap report={r}/>
    </section>
    <section className="poster-section score">
      <h3>01 · 年度数字</h3>
      <div className="card major feature">
        <div className="hero"><strong style={{fontSize:Math.min(70,395/number.length)}}>{number}</strong><span>{s.hero.unit}</span></div>
        {!!s.stats.length && <div className={`stats count-${s.stats.length}`}>{s.stats.map(x => <div key={x.label}><b>{x.value}</b><span>{x.label}</span></div>)}</div>}
      </div>
      <RepoCopy text={s.caption} name={s.first === 'depth' ? s.top : undefined}/>
    </section>
    <section className="poster-section rhythm">
      <h3>02 · 编码节律</h3>
      {s.clock && <div className="clock"><strong>{s.clock}</strong><p>{s.timeHeading.map(line => <span key={line}>{line}</span>)}</p></div>}
      {s.day && <div className="card day"><span>最忙碌的一天</span><strong><time>{s.day}</time>，是你这一年最忙碌的一天</strong><p>那天一定有很想早点写完的东西吧。</p></div>}
      <Chart months={r.months} cycle={s.cycle}/>
      {s.cycle.note && <div className="bento"><div className="card"><span>{streak ? '最长连续提交' : '全年活跃月份'}</span><div><b>{streak ? longestStreak : s.cycle.active}</b>{streak ? ' 天' : ' 个月'}</div></div><p className="card">{s.cycle.note}</p></div>}
    </section>
    {!!s.repos.length && <section className="poster-section projects">
      <h3>03 · 常驻仓库</h3>
      <Heading lines={['这一年','花心思最多的项目']}/>
      <RepoCopy text={s.intro} name={r.totals.createdRepositories < 5 ? s.top : undefined}/>
      <div className="playlist">{s.repos.slice(0,5).map((repo,i) => {
        const percent = repo.commits*100/s.repoTotal
        return <div className="card rank" key={repo.name}>
          <span className="badge">{i ? `0${i+1}` : 'TOP 1'}</span>
          <b className="truncate" title={repo.name}>{repo.name}</b>
          <div className="between">{repo.language && <span className="lang-dot">{repo.language}</span>}<span>{fmt(repo.commits)} 次提交</span><b>{pct(percent)}</b></div>
          <Track percent={percent}/>
        </div>
      })}</div>
    </section>}
    <Languages story={s}/>
    <section className="poster-section closing">
      <h3>05 · 年度档案</h3>
      <Heading lines={s.ending}/>
      {!!s.archive.length && <div className="card archive">{s.archive.map(x => <div key={x.label}><span>{x.label}</span><b className="truncate" title={String(x.value)}>{x.value}</b></div>)}</div>}
      <p>{s.wish}</p>
      <footer><i/><span>YEAR IN GIT · {today.toLocaleDateString('zh-CN')}</span><b>#{year}</b></footer>
    </section>
  </>
}
