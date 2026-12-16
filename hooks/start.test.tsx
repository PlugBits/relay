import { expect, test } from 'claude-code/testing'

import { createPrompt, filterApps, fixPrompt, renderStart, START_COMPOSE } from './start'
import type { StartActions, StartStep } from './start'

const apps = [{ id: '42', name: 'サンプルA' }, { id: '43', name: 'サンプルB' }, { id: '44', name: 'サンプルC' }]

function setup(v: StartStep) {
  const calls: string[] = []
  const a: StartActions = {
    onCreate: () => calls.push('create'),
    onFix: () => calls.push('fix'),
    onConn: () => calls.push('conn'),
    onBack: () => calls.push('back'),
    onPickCreateApp: id => calls.push(`pc:${id}`),
    onPickFixApp: id => calls.push(`pf:${id}`),
    onPickPlugin: n => calls.push(`pp:${n}`),
  }
  return { calls, a, v }
}

const mountProps = { plugin: 'x', component: 'Pane', requestId: 's', props: { title: 't', isFocused: true, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 9 }, view: {} } }

test('menu: 3 cards, go buttons call actions', async ($, on) => {
  const { calls, a } = setup({ step: 'menu' })
  on('ui.render', ($, e) => renderStart($.ui.resolve(e), e.surface, { step: 'menu' }, a))
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...mountProps, surface } as any)
    for (const k of ['start-create', 'start-fix', 'start-conn']) expect(await ui.find({ key: k })).toBeTruthy()
    for (const k of ['start-create-go', 'start-fix-go', 'start-conn-go']) await ui.press({ plugin: 'test', key: k })
    await ui.unmount()
  }
  expect(calls).toEqual(['create', 'fix', 'conn', 'create', 'fix', 'conn'])
})

test('create: app buttons call onPickCreateApp, fix calls onPickFixApp, back', async ($, on) => {
  const c = setup({ step: 'create', apps })
  const f = setup({ step: 'fix', apps })
  let cur = c
  on('ui.render', ($, e) => renderStart($.ui.resolve(e), e.surface, cur.v, cur.a))
  const ui = await $.ui.mount({ ...mountProps, surface: 'terminal' } as any)
  await ui.press({ plugin: 'test', key: 'start-app-42' })
  await ui.press({ plugin: 'test', key: 'start-back' })
  await ui.unmount()
  expect(c.calls).toEqual(['pc:42', 'back'])
  cur = f
  const ui2 = await $.ui.mount({ ...mountProps, requestId: 's2', surface: 'terminal' } as any)
  await ui2.press({ plugin: 'test', key: 'start-app-43' })
  await ui2.unmount()
  expect(f.calls).toEqual(['pf:43'])
})

test('fix-plugin: empty shows start-fix-create; plugins list', async ($, on) => {
  const e1 = setup({ step: 'fix-plugin', appId: '42', appName: 'サンプルA', plugins: [] })
  const l = setup({ step: 'fix-plugin', appId: '42', plugins: ['alpha', 'beta'] })
  let cur = e1
  on('ui.render', ($, e) => renderStart($.ui.resolve(e), e.surface, cur.v, cur.a))
  const ui = await $.ui.mount({ ...mountProps, surface: 'desktop' } as any)
  await ui.press({ plugin: 'test', key: 'start-fix-create' })
  await ui.unmount()
  expect(e1.calls).toEqual(['pc:42'])
  cur = l
  const ui2 = await $.ui.mount({ ...mountProps, requestId: 's3', surface: 'terminal' } as any)
  await ui2.press({ plugin: 'test', key: 'start-plugin-1' })
  await ui2.unmount()
  expect(l.calls).toEqual(['pp:beta'])
})

test('prompts and compose section', () => {
  expect(createPrompt('42')).toBe('アプリ 42 に、<やりたいこと> を作って')
  expect(fixPrompt('42', 'alpha')).toBe('アプリ 42 の alpha を <直したいこと> に直して')
  expect(START_COMPOSE.id).toBe('plugbits-relay-start')
  expect(START_COMPOSE.text).toContain('新しくプラグインを作る')
})

// v1.2.3 アプリが少ない時は今の動きのまま(8 件以下=ボタン・9〜64 件=Select)。65 件以上は入力欄+ボタン
const nApps = (n: number) => Array.from({ length: n }, (_, i) => ({ id: String(i + 1), name: `アプリ${i + 1}` }))
test('few apps unchanged: <=8 buttons, 9..64 Select (terminal and desktop)', async ($, on) => {
  let cur = setup({ step: 'create', apps: nApps(8) })
  on('ui.render', ($, e) => renderStart($.ui.resolve(e), e.surface, cur.v, { ...cur.a, onFilter: () => undefined }))
  for (const surface of ['terminal', 'desktop'] as const) {
    cur = setup({ step: 'create', apps: nApps(8) })
    let ui = await $.ui.mount({ ...mountProps, surface } as any)
    expect(await ui.find({ key: 'start-app-8' })).toBeDefined()
    expect(await ui.find({ key: 'start-app' })).toBeUndefined()
    expect(await ui.find({ key: 'start-filter' })).toBeUndefined()
    await ui.unmount()
    for (const n of [9, 64]) {
      cur = setup({ step: 'fix', apps: nApps(n) })
      ui = await $.ui.mount({ ...mountProps, requestId: `s-${surface}-${n}`, surface } as any)
      expect(await ui.find({ key: 'start-app' })).toBeDefined()
      expect(await ui.find({ key: 'start-filter' })).toBeUndefined()
      await ui.select({ plugin: 'test', key: 'start-app', value: String(n) })
      await ui.unmount()
      expect(cur.calls).toEqual([`pf:${n}`])
    }
  }
})

test('65+ apps: filter + at most 20 buttons; without onFilter falls back to 30 buttons (never a Select over 64)', async ($, on) => {
  let withFilter = true
  const cur = setup({ step: 'create', apps: nApps(65), q: '', recent: ['60'] })
  on('ui.render', ($, e) => renderStart($.ui.resolve(e), e.surface, cur.v, withFilter ? { ...cur.a, onFilter: () => undefined } : cur.a))
  let ui = await $.ui.mount({ ...mountProps, surface: 'desktop' } as any)
  expect(await ui.find({ key: 'start-app' })).toBeUndefined()
  expect(await ui.find({ key: 'start-filter' })).toBeDefined()
  const keys = (await ui.findAll({})).map((n: any) => String(n.key ?? '')).filter(k => k.startsWith('start-app-'))
  expect(keys.length).toBe(20)
  expect(keys[0]).toBe('start-app-60')
  await ui.unmount()
  withFilter = false
  ui = await $.ui.mount({ ...mountProps, requestId: 's-nf', surface: 'terminal' } as any)
  expect(await ui.find({ key: 'start-app' })).toBeUndefined()
  const k2 = (await ui.findAll({})).map((n: any) => String(n.key ?? '')).filter(k => k.startsWith('start-app-'))
  expect(k2.length).toBe(30)
  await ui.unmount()
})

test('filterApps: name part or number prefix, recent first', () => {
  const apps = [{ id: '7', name: '在庫' }, { id: '70', name: '日報' }, { id: '12', name: '在庫一覧' }]
  expect(filterApps(apps, '在庫').map(a => a.id)).toEqual(['7', '12'])
  expect(filterApps(apps, '7').map(a => a.id)).toEqual(['7', '70'])
  expect(filterApps(apps, '', ['12']).map(a => a.id)).toEqual(['12', '7', '70'])
  expect(filterApps(apps, 'なし')).toEqual([])
})
