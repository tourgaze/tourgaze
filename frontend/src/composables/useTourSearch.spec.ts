import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { ref } from 'vue'
import type { ActivitySummary, EventType, Tag } from '@/api/client'
import { FIELDS, tokenize, useTourSearch } from './useTourSearch'

const tags = [
  { id: 'pass', name: 'Pass' },
  { id: 'jaufen', name: 'Jaufenpass', parentId: 'pass' },
  { id: 'east', name: 'East side', parentId: 'jaufen' },
  { id: 'anna', name: 'Anna' },
] as Tag[]
const rides = [
  { id: 'a', name: 'Sunday ride', activityType: 'cycling', startTime: '2020-06-01T08:00:00Z', distanceKm: 60, gearName: 'Race Bike', tagIds: ['east', 'anna'],
    events: [{ type: 'DRINK_BREAK' }] },
  { id: 'b', name: 'Commute', description: 'on a rainy sunday', activityType: 'cycling', startTime: '2021-06-01T08:00:00Z', distanceKm: 9, gearName: 'Old Bike', tagIds: ['pass'] },
  { id: 'c', name: 'Woods', activityType: 'running', startTime: '2020-07-01T08:00:00Z', distanceKm: 12, tagIds: [], events: [{ type: 'WEATHER_RAIN' }] },
] as unknown as ActivitySummary[]
const eventTypes = [{ key: 'DRINK_BREAK', name: 'Drink break' }, { key: 'WEATHER_RAIN', name: 'Rainfall' }] as EventType[]

function searching(typed: string) {
  const s = useTourSearch({ activities: ref(rides), tags: ref(tags), eventTypes: ref(eventTypes) })
  s.query.value = typed
  const found = () => rides.filter(s.matches.value).map(r => r.id).join('')
  return { s, found, chips: () => s.activeFilters.value.map(f => f.label) }
}
/** Type and press Enter. */
function enter(typed: string) {
  const t = searching(typed)
  t.s.commitTyped()
  return t
}

describe('Enter', () => {
  it('applies every filter, not only the last one', () => {
    const t = enter('sport:cycling year:2020')
    expect(t.chips()).toEqual(['sport:cycling', 'year:2020'])
    expect(t.s.query.value).toBe('')
    expect(t.found()).toBe('a')
  })
  it('understands quotes, also one left open', () => {
    expect(enter('gear:"Race Bike"').found()).toBe('a')
    expect(enter('year:2020 gear:"race bike').found()).toBe('a')
    expect(enter('gear:"Race Bike" year:2021').found()).toBe('')
  })
  it('keeps plain words as text', () => {
    const t = enter('sunday sport:cycling year:2021')
    expect(t.s.query.value).toBe('sunday')
    expect(t.found()).toBe('b')
    expect(enter('"sunday"').found()).toBe('ab')
    expect(enter('unknown:thing').chips()).toEqual([])
  })
  it('finds the tags below a tag', () => {
    expect(enter('tag:pass').found()).toBe('ab')
    expect(enter('tag:pass tag:anna').found()).toBe('a')
    expect(enter('tag:"east side"').found()).toBe('a')
    expect(enter('tag:jaufen').found()).toBe('')
  })
  it('finds events by key and by name', () => {
    expect(enter('event:"drink break"').found()).toBe('a')
    expect(enter('event:drink').found()).toBe('a')
    expect(enter('event:rainfall').found()).toBe('c')
    expect(enter('event:rain').found()).toBe('c')
  })
})

describe('typing', () => {
  it('does not take an unfinished filter for a plain word', () => {
    expect(searching('sport:cyc').found()).toBe('abc')
    expect(searching('sunday sport:cyc').found()).toBe('ab')
  })
  it('suggests values inside an open quote', () => {
    const { s, chips } = searching('sport:cycling gear:"race b')
    expect(s.suggestions.value).toEqual(['Race Bike'])
    s.applySuggestion('Race Bike')
    expect(chips()).toEqual(['sport:cycling', 'gear:"Race Bike"'])
    expect(s.query.value).toBe('')
  })
  it('keeps plain words when a suggestion is picked', () => {
    const { s, chips } = searching('sunday year:>20')
    s.applySuggestion('2020')
    expect(chips()).toEqual(['year:>2020'])
    expect(s.query.value).toBe('sunday ')
  })
})

it('a saved search comes back as it was', () => {
  const saved = enter('sunday gear:"Race Bike" year:2014..2018 dist:50+ elev:<=900').s.serialize()
  const { s } = searching('')
  s.load(saved)
  expect(s.serialize()).toBe(saved)
  expect(s.activeFilters.value).toHaveLength(4)
})

describe('user guide', () => {
  const root = path.join(import.meta.dirname, '../../..')
  const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n')
  const examples = ['doc/search.md', 'doc/tags.md', 'README.md'].flatMap((file) => {
    const blocks = [...read(file).matchAll(/```text\n([\s\S]*?)```/g)].flatMap(m => m[1]!.split('\n'))
    const code = [...read(file).matchAll(/`([^`\n]+)`/g)].map(m => m[1]!)
    return [...blocks, ...code].filter(e => /(^|\s)\w+:["\w<>=]/.test(e) && !/[/\\@{]/.test(e)).map(e => [file, e] as const)
  })
  const names = FIELDS.flatMap(f => f.aliases)

  it('has examples', () => expect(examples.length).toBeGreaterThan(40))
  it.each(examples)('%s: %s', (_file, example) => {
    const { filters } = tokenize(example)
    expect(filters).toHaveLength([...example.replace(/"[^"]*"/g, '""').matchAll(/(?:^|\s)\w+:/g)].length)
    for (const f of filters) if (f.op !== '=' || /^(year|dist|elev|hr|speed)$/.test(f.field)) expect(Number(f.value)).not.toBeNaN()
  })
  it('explains every filter and no other', () => {
    const explained = [...read('doc/search.md').matchAll(/`(\w+):`/g)].map(m => m[1])
    expect([...new Set(explained)].sort()).toEqual([...names].sort())
  })
})
