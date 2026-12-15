import { describe, expect, it } from 'vitest'
import { circlePolygon, distanceLabel, lineWkt, metresBetween, polygonWkt } from './geo'
import { familyOf, typeLabel, timeAgo, pct, REPORT_TYPES, PRIMARY_TYPES, MORE_TYPES } from './format'
import { pointWkt } from './supabase'

describe('geo helpers', () => {
  it('formats distances', () => {
    expect(distanceLabel(84)).toBe('80 m')
    expect(distanceLabel(1530)).toBe('1.5 km')
    expect(distanceLabel(23000)).toBe('23 km')
  })

  it('measures distance roughly right', () => {
    const d = metresBetween({ lng: 0, lat: 0 }, { lng: 0, lat: 1 })
    expect(d).toBeGreaterThan(110000)
    expect(d).toBeLessThan(112000)
  })

  it('builds a closed circle ring of the right radius', () => {
    const ring = circlePolygon(74.3, 31.5, 1000)
    expect(ring[0]).toEqual(ring.at(-1))
    for (const [lng, lat] of ring) {
      expect(Math.abs(metresBetween({ lng: 74.3, lat: 31.5 }, { lng, lat }) - 1000)).toBeLessThan(5)
    }
  })

  it('writes EWKT the database accepts', () => {
    expect(pointWkt(1.5, -2)).toBe('SRID=4326;POINT(1.5 -2)')
    expect(polygonWkt([[0, 0], [1, 0], [1, 1], [0, 0]])).toMatch(/^SRID=4326;MULTIPOLYGON\(\(\(0\.000000 0\.000000,/)
    expect(lineWkt([{ lng: 1, lat: 2 }, { lng: 3, lat: 4 }])).toBe('SRID=4326;LINESTRING(1.000000 2.000000,3.000000 4.000000)')
  })
})

describe('format helpers', () => {
  it('maps every report type to a colour family', () => {
    for (const t of [...PRIMARY_TYPES, ...MORE_TYPES]) {
      expect(REPORT_TYPES[t]).toBeTruthy()
      expect(['urgent', 'sighting', 'litter', 'evidence', 'lost', 'found']).toContain(familyOf(t))
    }
  })

  it('labels reports in plain words', () => {
    expect(typeLabel('injured', 'dog')).toBe('Injured dog')
    expect(typeLabel('litter', 'cat')).toBe('Litter of kittens')
    expect(typeLabel('sighting', 'dog', 3)).toBe('3 dogs seen')
  })

  it('formats time and percentages', () => {
    expect(timeAgo(new Date().toISOString())).toBe('just now')
    expect(timeAgo(new Date(Date.now() - 5 * 60000).toISOString())).toBe('5 min ago')
    expect(pct(null)).toBe('—')
    expect(pct(61.4)).toBe('61%')
  })
})
