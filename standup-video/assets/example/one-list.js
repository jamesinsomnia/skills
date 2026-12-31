// Three inboxes become one list. Before: messages in three places. Now: the same messages, in one list, in order.
const two = Math.max(1.7, k.len * .3), W = 640, x = 1070
const places = [['Email', 330], ['Chat', 960], ['Phone', 1590]]
const box = (h, l, t, w, he, css = '') => k.add(`<div style="position:absolute;left:${l}px;top:${t}px;width:${w}px;height:${he}px;border-radius:18px;${css}">${h}</div>`)

// before: three inboxes over the full stage
places.forEach(([name, cx], i) => {
  const e = box(name, cx - 210, 330, 420, 440, 'border:4px dashed var(--edge);text-align:center;padding-top:24px;color:var(--soft)')
  k.move(e, [{ opacity: 0, transform: 'translateY(60px)' }, { opacity: 1, transform: 'none' }], .1 + i * .12, .6)
  k.move(e, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.9)' }], two + .2, .4, k.LEAVE, 'forwards')
})

// now: one list on the right. Each message stands at its final place and comes from its inbox
const list = box('', x - 30, 210, W + 60, 690, 'background:var(--panel);border:3px solid var(--edge)')
k.move(list, [{ opacity: 0, transform: 'translateY(80px)' }, { opacity: 1, transform: 'none' }], two - .1, .7)
for (let i = 0; i < 6; i++) {
  const [name, cx] = places[i % 3], from = [cx, 460 + Math.floor(i / 3) * 130, .56], start = two + .35 + i * .2
  const m = box(name, x, 240 + i * 106, W, 88, 'background:var(--ac);color:var(--on);padding:20px 30px;border-radius:12px')
  k.fly(m, from, start, .8)
  k.every(t => { m.style.opacity = Math.min(1, Math.max(0, (t - .4 - i * .06) / .3)) })
  k.sound('pop', start + .75, 3 + i)
}
const done = two + .35 + 5 * .2 + .8
k.sound('chime', done)
k.text(done - .2) // the way is free now
if (done + 1.5 > k.len) k.warn('too short: nobody can read the text after the last landing')
