import { test } from 'node:test'
import assert from 'node:assert/strict'
import { calendar, narrative, rhythm } from '../src/narrative.ts'

function report(months, totals = {}, followers = 5, date = '2026-04-12') {
  const commits = months.reduce((a,b) => a+b)
  return {
    year: 2026, months, mostActiveDate: date, longestStreak: 2,
    hours: Array.from({length:24}, (_,i) => i === 22 ? commits : 0),
    user: {followers,public_repos:8}, languages:[{name:'Go',count:commits}],
    repos: [{name:'demo', commits}],
    totals:{ commits, createdRepositories:1, issues:0, releases:0, mergedPullRequests:0, pullRequests:0, ...totals },
  }
}
const cases = [
  [report(Array(12).fill(10), {mergedPullRequests:28,pullRequests:35,issues:6}), 'collaboration',28,'细水长流',['合并 PR 数','最常打理仓库','最忙碌的一天']],
  [report([0,0,0,5,0,0,0,1,0,0,0,1],{},80), 'community',80,'4月期间',['收获关注者','公开仓库数','最常用语言']],
  [report([0,0,0,50,45,40,5,5,5,5,5,5], {createdRepositories:5}), 'maker',165,'4月到6月期间',['最常打理仓库','最忙碌的一天','最长连续提交']],
  [report([1,0,2,0,0,3,0,2,0,2,0,2],{},1,''), 'light',12,'全年有 6 个月留下了提交记录',['年度总提交','活跃月份数','最常用语言']],
]
for (const [data,focus,value,note,labels] of cases) test(focus, () => {
  const story = narrative(data)
  assert.equal(story.first,focus)
  assert.equal(story.hero.value,value)
  assert.ok(story.cycle.note.includes(note))
  assert.deepEqual(story.archive.map(x => x.label),labels)
  assert.ok(story.archive.every(x => x.value))
  assert.equal(story.highlights.length,2)
  assert.ok(story.stats.every(x => x.value !== '0'))
  if (focus === 'community') assert.ok(!JSON.stringify(story.stats).includes('PR'))
  if (focus === 'maker') assert.match(story.intro,/今年新建了 5 个仓库/)
})
test('24 hour clock and missing hour', () => {
  const data = report([12])
  const periods = ['深夜安静下来后','上午精力最充沛','午间这一小段空档','午后阳光正好','傍晚之后的清静时光','睡前把改动推上去']
  for (let h=0;h<24;h++) {
    data.hours = Array.from({length:24},(_,i) => +(i===h))
    const story = narrative(data)
    assert.equal(story.clock, `${String(h).padStart(2,'0')}:00`)
    assert.equal(story.timeHeading[0],periods[[6,12,13,18,22,24].findIndex(end => h < end)])
    assert.equal(story.timeHeading.length,2)
  }
  data.hours.fill(0)
  assert.deepEqual(narrative(data).timeHeading,[])
})
test('missing names and language shares', () => {
  const data = report(Array(12).fill(5))
  data.repos[0].name = ' '
  data.languages = [{}, {name:' '}]
  assert.equal(narrative(data).languageNote,'')
  assert.equal(narrative(data).first,'general')
  data.languages = [{name:'TypeScript',count:15}]
  assert.equal(narrative(data).secondaryNote,'')
  data.languages.push({name:'PowerShell',count:45})
  assert.deepEqual(narrative(data).languages,[{name:'PowerShell',percent:75},{name:'TypeScript',percent:25}])
})
test('thresholds, missing facts and dates', () => {
  const data = report(Array(12).fill(5),{},1,'2026-02-29')
  data.repos = [27,18,15].map((commits,i)=>({name:`repo-${i}`,commits}))
  const story = narrative(data)
  assert.equal(story.day,'')
  assert.equal(story.first,'depth')
  assert.ok(story.caption.includes('45%'))
  assert.equal(story.archive.length,3)
  data.totals.releases = 1
  assert.equal(narrative(data).first,'delivery')
})
test('calendar retains all days of a leap year',()=>{
  const daily = Object.fromEntries(Array.from({length:366},(_,i)=>[new Date(Date.UTC(2024,0,i+1)).toISOString().slice(0,10),1]))
  const cells = calendar({year:2024,daily})
  assert.equal(cells.length,364)
  assert.equal(cells.at(-1),3)
  assert.equal(cells.reduce((a,b)=>a+b),366)
})
test('rhythm summary and seasons',()=>{
  const early = rhythm([0,0,0,0,50,45,1])
  assert.equal(early.month,'5月')
  assert.match(early.note,/好天气/)
  assert.ok(!('bracket' in early))
  const sustained = rhythm([0,0,0,0,0,0,5,5,5,5,5,0])
  assert.equal(sustained.active,5)
  assert.ok(!('bracket' in sustained))
  for(const [i,word] of [[1,'窗外天冷'],[4,'好天气'],[7,'盛夏'],[9,'秋高气爽']]) {
    const months=Array(12).fill(0)
    months[i]=10
    assert.ok(rhythm(months).note.includes(word))
  }
  assert.ok(!('bracket' in rhythm(Array(12).fill(0))))
})
