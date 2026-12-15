// Mirrors app/src/features/org/DashboardPage.jsx. Change it there first, then here.
// The web draws its four charts with recharts; here they are small SVG charts
// with the same series, colours, 70% target line and legends.
import { useState } from 'react'
import { View } from 'react-native'
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { rpc, supabase, unwrap } from '../../lib/supabase'
import { num, pct } from '../../lib/format'
import { fonts, palette, text, useTheme } from '../../theme'
import { Alert, Card, Check, Empty, ErrorBox, Meter, Skeleton, Stat, Stats, T, TextLink } from '../../ui'
import { H } from './OrgBits'
import { OrgPage } from './OrgLayout'
import { friendly, monthName, useOrg, useOrgRole } from './shared'

/** Chart colours from the design tokens (the theme re-renders on switch). */
function useChartColours() {
  const { c } = useTheme()
  return {
    a: c.accentStrong || c.accent,
    b: c.accent2,
    c: palette.teal600,
    d: c.status.urgent.solid,
    grid: c.outlineSoft,
    text: c.textMuted,
    surface: c.surface,
    outline: c.outline,
  }
}

export default function DashboardPage() {
  const { org } = useOrg()
  const active = org.status === 'verified' || org.status === 'demo'
  const q = useQuery({
    queryKey: ['org-dashboard', org.id],
    enabled: active,
    queryFn: () => rpc('org_dashboard', { o: org.id, months: 6 }),
  })
  const colours = useChartColours()
  const { isOrgAdmin } = useOrgRole(org.id)

  const frame = (body) => <OrgPage onRefresh={q.refetch}>{body}</OrgPage>

  if (!active) {
    return frame(
      <Empty title="The dashboard opens once you’re vetted" icon="clock">
        Add your coverage area now so the numbers are ready from day one.
      </Empty>,
    )
  }
  if (q.isLoading) return frame(<Skeleton lines={6} />)
  if (q.error) return frame(<ErrorBox error={friendly(q.error)} retry={q.refetch} />)
  const d = q.data
  if (!d) return frame(null)
  const f = d.five ?? {}
  const series = (d.series ?? []).map((s) => ({ ...s, label: monthName(s.month) }))
  const ch = d.cruelty_handling ?? {}

  if (!d.areas) {
    return frame(
      <Empty title="No coverage area yet" icon="map">
        The dashboard counts everything inside your coverage area. Add one on the Coverage tab and the five numbers will start
        filling in.
      </Empty>,
    )
  }

  return frame(
    <View style={{ gap: 32 }}>
      <View>
        <H v="h3" style={{ marginBottom: 16 }}>
          The five numbers
        </H>
        <T muted style={{ marginBottom: 16 }}>
          Across the {d.areas} area{d.areas > 1 ? 's' : ''} your coverage touches. Survey numbers use the last 12 months; reports
          and cases use the last 30 days.
        </T>
        <Card style={{ gap: 16 }}>
          <Meter
            label="Dogs vaccinated (ear-notch or collar seen)"
            value={f.coverage}
            target={70}
            caption={
              f.coverage == null
                ? 'Not enough survey sightings yet. Ten dogs checked for a mark gives a first figure.'
                : f.coverage >= 70
                  ? 'Above the 70% level that stops rabies spreading. Keep it there.'
                  : `${Math.round(70 - f.coverage)} points below the 70% target.`
            }
          />
        </Card>
        <View style={{ marginTop: 16 }}>
          <Stats>
            <Stat icon="route" value={f.dogs_per_km ?? '—'} label="Dogs per km walked" />
            <Stat icon="syringe" value={num(f.vaccinated_12m)} label="Vaccinated (12 months)" />
            <Stat icon="heart" value={num(f.neutered_12m)} label="Neutered (12 months)" />
            <Stat icon="alert" value={num(f.bites_30d)} label="Bites (30 days)" />
            <Stat icon="alert" value={num(f.rabies_30d)} label="Possible rabies (30 days)" />
            <Stat icon="clock" value={f.median_accept_h == null ? '—' : `${f.median_accept_h} h`} label="Median time to accept" />
            <Stat icon="check" value={pct(f.resolution_rate)} label={`Cases resolved (of ${num(f.cases_30d ?? 0)})`} />
            <Stat icon="paw" value={num(f.litters_30d)} label="Litters (30 days)" />
            <Stat icon="list" value={num(f.open_cases)} label="Open cases now" />
          </Stats>
        </View>
      </View>

      {isOrgAdmin && <PublishToggle org={org} />}

      <View style={{ gap: 16 }}>
        <H v="h3">Cruelty and culling reports (90 days)</H>
        <Stats>
          <Stat icon="shield" value={num(ch.reported)} label="Reported" />
          <Stat icon="check" value={num(ch.accepted)} label="Taken up by a team" />
          <Stat icon="heart" value={num(ch.resolved)} label="Closed with an outcome" />
        </Stats>
        {ch.reported > 0 && ch.accepted < ch.reported && (
          <Alert kind="warning" icon="shield" style={{ marginTop: 24 }}>
            {`${ch.reported - ch.accepted} cruelty report${ch.reported - ch.accepted > 1 ? 's have' : ' has'} not been taken up yet. Officials and courts look at how these are handled.`}
          </Alert>
        )}
      </View>

      <View style={{ gap: 16 }}>
        <H v="h3">The last six months</H>
        <ChartCard
          title="Vaccination coverage (%)"
          label={`Coverage by month: ${series.map((s) => `${s.label} ${s.coverage ?? 'not measured'}`).join(', ')}`}
        >
          <LineChart
            data={series}
            colours={colours}
            yMax={100}
            target={{ y: 70, label: '70% target', color: colours.d }}
            lines={[{ key: 'coverage', name: 'Coverage %', color: colours.c, dots: true, connectNulls: true }]}
          />
        </ChartCard>

        <ChartCard
          title="Vaccinations and neuterings logged"
          label={`Vaccinated and neutered by month: ${series.map((s) => `${s.label} ${s.vaccinated} vaccinated, ${s.neutered} neutered`).join('; ')}`}
        >
          <BarChart
            data={series}
            colours={colours}
            bars={[
              { key: 'vaccinated', name: 'Vaccinated', color: colours.c },
              { key: 'neutered', name: 'Neutered', color: colours.b },
            ]}
          />
        </ChartCard>

        <ChartCard
          title="Bites, possible rabies and cruelty reports"
          label={`Reports by month: ${series.map((s) => `${s.label} ${s.bites} bites, ${s.rabies} possible rabies, ${s.cruelty} cruelty`).join('; ')}`}
        >
          <LineChart
            data={series}
            colours={colours}
            legend
            lines={[
              { key: 'bites', name: 'Bites', color: colours.d },
              { key: 'rabies', name: 'Possible rabies', color: colours.b, dash: '6 3' },
              { key: 'cruelty', name: 'Cruelty', color: colours.c, dash: '2 3' },
            ]}
          />
        </ChartCard>

        <ChartCard
          title="Cases resolved and time to accept"
          label={`Cases by month: ${series.map((s) => `${s.label} ${s.resolved} resolved, median ${s.median_accept_h ?? 'no'} hours to accept`).join('; ')}`}
        >
          <BarChart
            data={series}
            colours={colours}
            dual
            bars={[
              { key: 'resolved', name: 'Resolved', color: colours.a },
              { key: 'median_accept_h', name: 'Median hours to accept', color: colours.c },
            ]}
          />
        </ChartCard>
      </View>
    </View>,
  )
}

/** Org admins choose whether to publish an area-level public progress page. */
function PublishToggle({ org }) {
  const qc = useQueryClient()
  const m = useMutation({
    mutationFn: async (value) => {
      const rows = unwrap(await supabase.from('orgs').update({ public_progress: value }).eq('id', org.id).select('id'))
      if (!rows?.length) throw new Error('Only admins of this organisation can change this.')
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['org', org.id] }),
  })
  return (
    <Card style={{ gap: 16 }}>
      <Check
        label="Publish a public progress page"
        checked={Boolean(org.public_progress)}
        disabled={m.isPending}
        onChange={(v) => m.mutate(v)}
      />
      <T v="caption">
        It shows only area-level coverage, vaccinations, neuterings and animals helped, never locations or people. It can help
        show residents that the humane approach works. You can switch it off at any time.
        {org.public_progress && (
          <>
            {' '}
            <TextLink caption to={`/progress/${org.id}`}>
              See the page
            </TextLink>
            .
          </>
        )}
      </T>
      <ErrorBox error={friendly(m.error)} />
    </Card>
  )
}

// ---- Charts -------------------------------------------------------------------

const CH = 260
const PAD = { top: 12, right: 16, bottom: 28, left: 34 }

function ChartCard({ title, label, children }) {
  return (
    <Card style={{ gap: 8 }}>
      <H>{title}</H>
      <View accessible accessibilityRole="image" accessibilityLabel={label}>
        {children}
      </View>
    </Card>
  )
}

/** Round numbers for an axis from 0 to at least `max`. */
function ticks(max, count = 4, integers = true) {
  if (!max || max <= 0) return [0, 1]
  const raw = max / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  let step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw
  if (integers) step = Math.max(1, Math.round(step))
  const out = []
  for (let v = 0; v <= max + step * 0.001; v += step) out.push(Number(v.toFixed(6)))
  if (out[out.length - 1] < max) out.push(Number((out[out.length - 1] + step).toFixed(6)))
  return out
}

function useWidth() {
  const [w, setW] = useState(0)
  return [w, (e) => setW(e.nativeEvent.layout.width)]
}

function Grid({ w, yTicks, yMax, colours, right }) {
  const ih = CH - PAD.top - PAD.bottom
  const y = (v) => PAD.top + ih - (v / yMax) * ih
  return (
    <>
      {yTicks.map((t) => (
        <Line key={`g${t}`} x1={PAD.left} x2={w - PAD.right} y1={y(t)} y2={y(t)} stroke={colours.grid} strokeDasharray="3 3" />
      ))}
      {yTicks.map((t) => (
        <SvgText key={`t${t}`} x={PAD.left - 6} y={y(t) + 4} fontSize={12} fill={colours.text} textAnchor="end" fontFamily={fonts.body}>
          {t}
        </SvgText>
      ))}
      {right &&
        right.ticks.map((t) => (
          <SvgText
            key={`r${t}`}
            x={w - PAD.right + 4}
            y={PAD.top + ih - (t / right.max) * ih + 4}
            fontSize={12}
            fill={colours.text}
            textAnchor="start"
            fontFamily={fonts.body}
          >
            {t}
          </SvgText>
        ))}
    </>
  )
}

function XLabels({ data, x, colours }) {
  return data.map((d, i) => (
    <SvgText key={d.month ?? i} x={x(i)} y={CH - 8} fontSize={11} fill={colours.text} textAnchor="middle" fontFamily={fonts.body}>
      {String(d.label).split(' ')[0]}
    </SvgText>
  ))
}

function Legend({ items }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12, marginTop: 4 }}>
      {items.map((it) => (
        <View key={it.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 14, height: it.line ? 3 : 10, backgroundColor: it.color, borderRadius: 2 }} />
          <T v="bodySm" style={{ color: it.color, fontSize: text.xs }}>
            {it.name}
          </T>
        </View>
      ))}
    </View>
  )
}

function LineChart({ data, lines, colours, yMax: fixedMax, target, legend }) {
  const [w, onLayout] = useWidth()
  const vals = data.flatMap((d) => lines.map((l) => Number(d[l.key])).filter(Number.isFinite))
  const yTicks = fixedMax ? [0, 25, 50, 75, 100] : ticks(Math.max(1, ...vals))
  const yMax = fixedMax ?? yTicks[yTicks.length - 1]
  const iw = Math.max(1, w - PAD.left - PAD.right)
  const ih = CH - PAD.top - PAD.bottom
  const x = (i) => PAD.left + (data.length <= 1 ? iw / 2 : (i / (data.length - 1)) * iw)
  const y = (v) => PAD.top + ih - (Math.min(v, yMax) / yMax) * ih
  return (
    <View onLayout={onLayout}>
      {w > 0 && (
        <Svg width={w} height={CH}>
          <Grid w={w} yTicks={yTicks} yMax={yMax} colours={colours} />
          {target && (
            <>
              <Line x1={PAD.left} x2={w - PAD.right} y1={y(target.y)} y2={y(target.y)} stroke={target.color} strokeDasharray="6 4" strokeWidth={2} />
              <SvgText x={PAD.left + 4} y={y(target.y) - 6} fontSize={12} fill={colours.text} fontFamily={fonts.body}>
                {target.label}
              </SvgText>
            </>
          )}
          {lines.map((l) => {
            const pts = data.map((d, i) => [i, d[l.key] == null ? null : Number(d[l.key])])
            let dStr = ''
            let pen = false
            pts.forEach(([i, v]) => {
              if (v == null || !Number.isFinite(v)) {
                if (!l.connectNulls) pen = false
                return
              }
              dStr += `${pen ? 'L' : 'M'}${x(i)},${y(v)} `
              pen = true
            })
            return (
              <Path key={l.key} d={dStr} stroke={l.color} strokeWidth={3} fill="none" strokeDasharray={l.dash} strokeLinejoin="round" strokeLinecap="round" />
            )
          })}
          {lines
            .filter((l) => l.dots)
            .flatMap((l) =>
              data.map((d, i) =>
                d[l.key] == null ? null : (
                  <Circle key={`${l.key}${i}`} cx={x(i)} cy={y(Number(d[l.key]))} r={4} fill={colours.surface} stroke={l.color} strokeWidth={2} />
                ),
              ),
            )}
          <XLabels data={data} x={x} colours={colours} />
        </Svg>
      )}
      {legend && <Legend items={lines.map((l) => ({ name: l.name, color: l.color, line: true }))} />}
    </View>
  )
}

function BarChart({ data, bars, colours, dual }) {
  const [w, onLayout] = useWidth()
  const maxOf = (k) => Math.max(1, ...data.map((d) => Number(d[k])).filter(Number.isFinite))
  const left = ticks(dual ? maxOf(bars[0].key) : Math.max(...bars.map((b) => maxOf(b.key))))
  const leftMax = left[left.length - 1]
  const right = dual ? ticks(maxOf(bars[1].key), 4, false) : null
  const rightMax = right ? right[right.length - 1] : null
  const pad = { ...PAD, right: dual ? 34 : PAD.right }
  const iw = Math.max(1, w - pad.left - pad.right)
  const ih = CH - pad.top - pad.bottom
  const slot = iw / Math.max(1, data.length)
  const bw = Math.min(22, (slot * 0.7) / bars.length)
  const x = (i) => pad.left + slot * i + slot / 2
  return (
    <View onLayout={onLayout}>
      {w > 0 && (
        <Svg width={w} height={CH}>
          <Grid w={w + PAD.right - pad.right} yTicks={left} yMax={leftMax} colours={colours} right={dual ? { ticks: right, max: rightMax } : null} />
          {data.map((d, i) =>
            bars.map((b, j) => {
              const v = Number(d[b.key])
              if (!Number.isFinite(v) || v <= 0) return null
              const max = dual && j === 1 ? rightMax : leftMax
              const h = (v / max) * ih
              const bx = x(i) - (bw * bars.length) / 2 + j * bw
              return (
                <Rect key={`${b.key}${i}`} x={bx} y={pad.top + ih - h} width={bw} height={h} rx={4} fill={b.color} stroke={colours.outline} strokeWidth={1.5} />
              )
            }),
          )}
          <XLabels data={data} x={x} colours={colours} />
        </Svg>
      )}
      <Legend items={bars.map((b) => ({ name: b.name, color: b.color }))} />
    </View>
  )
}
