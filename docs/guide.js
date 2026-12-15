'use strict'
const find = selector => document.querySelector(selector)

function gallery(selector, image, describe) {
  const buttons = [...document.querySelectorAll(selector)]
  for (const button of buttons) {
    button.onclick = () => {
      for (const item of buttons) item.setAttribute('aria-pressed', String(item === button))
      const { name } = button.dataset
      image.parentNode.href = image.src = 'images/' + name + '.jpg?v=3'
      image.alt = button.firstChild.textContent + '实机示例'
      describe(button)
    }
  }
}

const tips = {
  studio: '点「记位置」或按 N 加书签，点铅笔改名。演示时，点目录里的名字就能跳回来。',
  cuts: '5 分钟里有 2 分钟保持原速，其余 3 分钟用 1.5×，预计成片 4 分钟。',
  labels: '按 R 沿边缘点出一个范围，点「完成绘制」，再调颜色和浓度。',
  present: '点「演示」后，点击左侧步骤名。暂停时跳转，画面也会保持暂停。'
}
gallery('.switcher button', find('#shot'), button => {
  find('.tip').textContent = tips[button.dataset.name]
})
gallery('#toolList button', find('#preview'), button => {
  find('#how').textContent = button.dataset.how
})

// The example seeks to the end for the visitor. In the editor the doctor chooses both points.
const practice = find('#practice')
const mark = find('#mark')
const stages = [
  ['想保留', '已停在 01:10，点下方按钮记住开头。', '开始保留'],
  ['正在保留', '从 01:10 开始，示例已走到 02:10。再按一次 K 结束。', '结束保留'],
  ['✓ 已保留', '保留 01:10 到 02:10，共 60 秒。前后两段没选中，原片不变。', '再练一次']
]
function showStage(index) {
  practice.dataset.state = index
  const [range, lesson, label] = stages[index]
  find('.inside').textContent = range
  find('#lesson').textContent = lesson
  mark.querySelector('kbd').hidden = index === 2
  mark.lastChild.textContent = ' ' + label
}
mark.onclick = () => showStage((Number(practice.dataset.state) + 1) % stages.length)
find('#reset').onclick = () => showStage(0)
document.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.repeat ||
      event.target.closest('input,textarea,select,[contenteditable]')) return
  const rect = practice.getBoundingClientRect()
  if (rect.top < 0 || rect.bottom > innerHeight) return
  if (event.key.toLowerCase() === 'k' && practice.dataset.state !== '2') mark.click()
  if (event.key === 'Escape' && practice.dataset.state === '1') showStage(0)
})

const calc = find('#calc')
function seconds(value) {
  const match = /^(\d{1,6}):([0-5]\d)$/.exec(value.trim().replace('：', ':'))
  return match ? Number(match[1]) * 60 + Number(match[2]) : NaN
}
function clock(t) {
  return [Math.floor(t / 60), t % 60].map(x => String(x).padStart(2, '0')).join(':')
}
function result(title, message) {
  find('#answer').textContent = title
  find('#equation').textContent = message
}
// Unlike project data, the two fixed amounts here are already measured in output seconds.
function calculate() {
  const [total, target, fixed, hold] = ['total','target','fixed','hold']
    .map(key => seconds(calc.elements.namedItem(key).value))
  if (![total,target,fixed,hold].every(Number.isFinite) || !total || !target)
    return result('请用分:秒填写', '例如 10:00 代表 10 分钟。没有原速片段或定格时填 00:00。')
  if (fixed > total) return result('请检查原速时长', '保持原速的部分不能长于全部保留片段。')
  const flexible = total - fixed
  const available = target - fixed - hold
  if (!flexible) return result('全部原速，预计 ' + clock(total + hold), '要调整速度，请在「成片」中把至少一段设为「跟随」。')
  if (available <= 0) return result('原速和定格已占满时间', '缩短原速片段或减少定格，给其他片段留出时间。')
  const rate = flexible / available
  if (rate > 2) return result('最快也要 ' + clock(Math.ceil(flexible / 2) + fixed + hold),
    '保持当前原速段和定格，需从可调速的部分再剪掉至少 ' + clock(flexible - available * 2) + '，才能在 2× 以内放完。')
  if (rate < .5) return result('最慢 0.5×，预计 ' + clock(flexible * 2 + fixed + hold),
    '时间足够。若无需刚好用满，可以保留自然节奏。')
  const speed = Number((Math.round(rate * 1e5) / 1e5).toFixed(3))
  const parts = []
  if (fixed) parts.push('原速 ' + clock(fixed))
  parts.push((rate > 1 ? '加速后 ' : rate < 1 ? '减速后 ' : '其他片段 ') + clock(available))
  if (hold) parts.push('定格 ' + clock(hold))
  result((fixed ? '其他片段用 ' : '全部片段用 ') + speed + '×', parts.join(' ＋ ') + ' ＝ ' + clock(target))
}
calc.addEventListener('input', calculate)
calc.onsubmit = event => { event.preventDefault(); calculate() }
for (const example of calc.querySelectorAll('[data-times]')) {
  example.onclick = () => {
    const values = example.dataset.times.split(',')
    ;['total','target','fixed','hold'].forEach((key, i) => {
      calc.elements.namedItem(key).value = values[i] || '00:00'
    })
    calculate()
  }
}
calculate()

const copy = find('#copy'), msg = find('#status'), field = find('textarea')
copy.hidden = false
copy.onclick = async () => {
  try {
    await navigator.clipboard.writeText(field.value)
    msg.textContent = '已复制，粘贴给助手即可。'
  } catch {
    field.focus()
    field.select()
    msg.textContent = '已选中，请手动复制。'
  }
}

const tutorial = find('#lesson-video')
const chapters = [...document.querySelectorAll('[data-seek]')]
function highlightChapter() {
  const current = chapters.findLast(button => tutorial.currentTime >= Number(button.dataset.seek))
  for (const button of chapters) {
    if (button === current) button.setAttribute('aria-current', 'step')
    else button.removeAttribute('aria-current')
  }
}
for (const button of chapters) {
  button.onclick = () => {
    tutorial.currentTime = Number(button.dataset.seek)
    tutorial.play().catch(() => tutorial.focus())
  }
}
tutorial.addEventListener('timeupdate', highlightChapter)
highlightChapter()
for (const video of document.querySelectorAll('video')) {
  video.addEventListener('play', () => {
    for (const other of document.querySelectorAll('video')) if (video !== other) other.pause()
  })
}
