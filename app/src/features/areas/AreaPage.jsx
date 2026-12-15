import { useParams, Link } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../lib/auth'
import { rpc } from '../../lib/supabase'
import { OUTCOMES, dateOnly, typeLabel, whatsappUrl } from '../../lib/format'
import { Button, Card, Chip, ErrorBox, Icon, Loading, Meter, Page, PageHeader, Stat } from '../../ui'

export default function AreaPage() {
  const { id } = useParams()
  const aid = Number(id)
  const { isMember, user } = useAuth()
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['area', aid, user?.id], queryFn: () => rpc('get_area', { aid }) })
  const follow = useMutation({
    mutationFn: (on) => rpc('follow_area', { aid, follow: on }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['area', aid] }),
  })

  if (q.isLoading) return <Loading />
  if (q.error) return <Page narrow><ErrorBox error={q.error} retry={q.refetch} /></Page>
  const a = q.data
  if (!a) return <Page narrow><ErrorBox error={new Error('Area not found')} /></Page>
  const s = a.stats ?? {}
  const prev = a.previous ?? {}
  const change = s.coverage != null && prev.coverage != null ? Math.round(s.coverage - prev.coverage) : null
  const url = `${window.location.origin}/area/${aid}`

  return (
    <Page narrow>
      <PageHeader
        eyebrow="Safe Streets meter"
        title={a.name || 'This area'}
        actions={
          isMember && (
            <Button variant={a.following ? 'ghost' : 'teal'} icon={a.following ? 'check' : 'plus'} busy={follow.isPending} onClick={() => follow.mutate(!a.following)}>
              {a.following ? 'Following' : 'Follow this area'}
            </Button>
          )
        }
      >
        About half a kilometre across. Numbers are shown a day late and small counts are hidden, to keep animals safe.
      </PageHeader>

      <div className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-6)' }}>
        <Card className="pm-stack">
          <Meter
            label="Dogs vaccinated"
            value={s.coverage}
            target={70}
            caption={
              s.coverage == null
                ? 'Not measured yet. Survey walks give this number.'
                : change
                  ? `${change > 0 ? 'Up' : 'Down'} ${Math.abs(change)} points in the last month. 70% stops rabies spreading.`
                  : '70% stops rabies spreading.'
            }
          />
          {s.coverage >= 70 && <p className="pm-note">This area is in the 70% Club ✿</p>}
          <div className="pm-stats">
            <Stat value={s.dogs_per_km ?? '—'} label="Dogs per km of street" />
            <Stat value={s.last_survey_at ? dateOnly(s.last_survey_at) : 'Never'} label="Last survey walk" />
            <Stat value={s.open_cases ?? 0} label="Open cases" />
            <Stat value={a.outcomes?.helped ?? 0} label="Animals helped (30 days)" />
            <Stat value={s.vaccinated_logged ?? 0} label="Vaccinations logged (12 months)" />
            <Stat value={s.bites ?? 0} label="Bites reported (30 days)" />
          </div>
          {(a.outcomes?.died > 0 || a.outcomes?.not_found > 0) && (
            <p className="pm-body-sm pm-muted">
              Last month, honestly: {a.outcomes.helped} helped
              {a.outcomes.died ? `, ${a.outcomes.died} didn’t survive` : ''}
              {a.outcomes.not_found ? `, ${a.outcomes.not_found} couldn’t be found` : ''}.
            </p>
          )}
        </Card>

        {a.stories?.length > 0 && (
          <section className="pm-stack">
            <h2 className="pm-h3">Good news from here</h2>
            <ul className="pm-list">
              {a.stories.map((st) => (
                <li key={st.code}>
                  <Link className="pm-row" to={`/r/${st.code}`}>
                    <span className="pm-row__icon">
                      <Icon name="heart" />
                    </span>
                    <span className="pm-row__main">
                      <span className="pm-row__title">{typeLabel(st.type, st.species)}</span>
                      <span className="pm-row__meta"> · {OUTCOMES[st.outcome]} · {dateOnly(st.at)}</span>
                    </span>
                    <Chip status="resolved">Helped</Chip>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <Card variant="flat" className="pm-stack">
          <h2 className="pm-h4">Help this area reach 70%</h2>
          <div className="pm-cluster">
            <Button to="/report" icon="plus">
              Report what you see
            </Button>
            <Button to="/survey" variant="ghost" icon="route">
              Do a survey walk
            </Button>
            <a className="pm-btn pm-btn--ghost" href={whatsappUrl(`${a.name || 'Our area'} is ${s.coverage != null ? `${Math.round(s.coverage)}% vaccinated` : 'not measured yet'}. Target 70%.`, url)} target="_blank" rel="noreferrer">
              <Icon name="chat" />
              Share with your WhatsApp group
            </a>
          </div>
        </Card>
      </div>
    </Page>
  )
}
