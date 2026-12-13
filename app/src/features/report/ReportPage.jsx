import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useAuth } from '../../lib/auth'
import { enqueue } from '../../lib/outbox'
import { preparePhoto } from '../../lib/image'
import { AGES, MARKS, MORE_TYPES, PRIMARY_TYPES, REPORT_TYPES, SPECIES } from '../../lib/format'
import { motion } from '../../lib/motion'
import { Alert, Button, Check, Field, Icon, Page, Segmented, Textarea } from '../../ui'
import { FirstAidSteps, NearestCentres, SafetyNote } from '../bitten/FirstAid'
import LocationPicker from './LocationPicker'

const GRAPHIC_TYPES = ['injured', 'dead', 'cruelty', 'working_animal']

/**
 * The quick report: What → Where → Details → Send. Aim: under 20 seconds,
 * no sign-up. Saved to the phone first, so it works with no signal.
 */
export default function ReportPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { ensureSession } = useAuth()
  const initialType = REPORT_TYPES[params.get('type')] ? params.get('type') : null
  const [step, setStep] = useState(initialType ? (initialType === 'bite' ? 'aid' : 'where') : 'what')
  const [showMore, setShowMore] = useState(false)
  const [r, setR] = useState({
    type: initialType,
    species: 'dog',
    count: 1,
    mark: 'unsure',
    age: 'adult',
    behaviour: null,
    severe: false,
    note: '',
    anonymous: initialType === 'cruelty',
    allowContact: false,
  })
  const [where, setWhere] = useState(null)
  const [photos, setPhotos] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const sendRef = useRef(null)
  const set = (patch) => setR((x) => ({ ...x, ...patch }))

  useEffect(() => () => photos.forEach((p) => URL.revokeObjectURL(p.url)), [photos])

  const pickType = (t) => {
    set({ type: t, anonymous: t === 'cruelty' ? true : r.anonymous, age: t === 'litter' ? 'puppy' : r.age })
    setStep(t === 'bite' ? 'aid' : 'where')
  }

  const addPhotos = async (files) => {
    const room = 3 - photos.length
    const out = []
    for (const f of [...files].slice(0, room)) {
      try {
        const blob = await preparePhoto(f)
        out.push({ blob, url: URL.createObjectURL(blob), graphic: GRAPHIC_TYPES.includes(r.type) })
      } catch {
        setError(new Error('That photo couldn’t be read. Try another one.'))
      }
    }
    setPhotos((p) => [...p, ...out])
  }

  const send = async () => {
    if (!where) {
      setError(new Error('Set the spot on the map first.'))
      setStep('where')
      return
    }
    setBusy(true)
    setError(null)
    try {
      if (navigator.onLine) await ensureSession()
      const id = await enqueue(
        'report',
        {
          ...r,
          lng: where.lng,
          lat: where.lat,
          accuracy: where.accuracy,
          placeLabel: where.label,
          countryCode: where.countryCode,
          observedAt: Date.now(),
        },
        photos.map(({ blob, graphic }) => ({ blob, graphic })),
      )
      navigate(`/report/sent/${id}`, { replace: true })
    } catch (e) {
      setError(e)
      motion.shake(sendRef.current)
      setBusy(false)
    }
  }

  const steps = ['what', 'where', 'details']
  const idx = step === 'aid' ? 0 : steps.indexOf(step)
  const meta = REPORT_TYPES[r.type]

  return (
    <Page narrow>
      <div className="pm-steps" aria-hidden="true">
        {steps.map((s, i) => (
          <span key={s} className={i <= idx ? 'is-done' : undefined} />
        ))}
      </div>

      {step === 'what' && (
        <section className="pm-stack">
          <h1 className="pm-h2">What did you see?</h1>
          <div className="pm-type-grid">
            {(showMore ? [...PRIMARY_TYPES, ...MORE_TYPES] : PRIMARY_TYPES).map((t) => (
              <button key={t} type="button" className="pm-type-tile" data-family={REPORT_TYPES[t].family} onClick={() => pickType(t)}>
                <span className="pm-type-tile__icon">
                  <Icon name={REPORT_TYPES[t].icon} />
                </span>
                <b>{REPORT_TYPES[t].label}</b>
                <small>{REPORT_TYPES[t].help}</small>
              </button>
            ))}
            {!showMore && (
              <button type="button" className="pm-type-tile" onClick={() => setShowMore(true)}>
                <span className="pm-type-tile__icon">
                  <Icon name="menu" />
                </span>
                <b>Something else</b>
                <small>Dead animal, cruelty, working animal, lost or found pet</small>
              </button>
            )}
          </div>
          <SafetyNote />
        </section>
      )}

      {step === 'aid' && (
        <section className="pm-stack">
          <h1 className="pm-h2">Bitten or scratched? Do this first</h1>
          <FirstAidSteps />
          <h2 className="pm-h4">Nearest rabies vaccine centres</h2>
          <NearestCentres limit={3} />
          <div className="pm-sticky-actions">
            <Button variant="ghost" onClick={() => setStep('what')}>
              Back
            </Button>
            <Button onClick={() => setStep('where')}>Now report the dog</Button>
          </div>
        </section>
      )}

      {step === 'where' && (
        <section className="pm-stack">
          <h1 className="pm-h2">Where?</h1>
          <LocationPicker value={where} onChange={setWhere} tall />
          {where?.label && <p className="pm-body-sm">Near {where.label}</p>}
          <p className="pm-caption pm-muted">
            The exact spot is only shared with vetted rescuers. The public map shows areas, never pins.
          </p>
          <div className="pm-sticky-actions">
            <Button variant="ghost" onClick={() => setStep(r.type === 'bite' ? 'aid' : 'what')}>
              Back
            </Button>
            <Button onClick={() => setStep('details')} disabled={!where}>
              This is the spot
            </Button>
          </div>
        </section>
      )}

      {step === 'details' && meta && (
        <section className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-5)' }}>
          <div>
            <span className="pm-caption">{meta.label}</span>
            <h1 className="pm-h2">A few quick details</h1>
            <p className="pm-muted">All optional. Send as soon as you like.</p>
          </div>

          <Segmented
            legend="Animal"
            name="species"
            value={r.species}
            onChange={(v) => set({ species: v })}
            options={Object.entries(SPECIES).map(([value, s]) => ({ value, label: s.label }))}
          />

          {r.type !== 'cruelty' && (
            <div className="pm-field">
              <span className="pm-label">How many?</span>
              <div className="pm-stepper">
                <Button variant="ghost" iconOnly aria-label="One fewer" onClick={() => set({ count: Math.max(1, r.count - 1) })}>
                  −
                </Button>
                <output aria-live="polite">{r.count}</output>
                <Button variant="ghost" iconOnly aria-label="One more" onClick={() => set({ count: Math.min(200, r.count + 1) })}>
                  +
                </Button>
              </div>
            </div>
          )}

          {['sighting', 'injured', 'bite', 'rabies_suspect', 'litter', 'working_animal'].includes(r.type) && r.species === 'dog' && (
            <Segmented
              legend={
                <>
                  Vaccination mark (ear-notch or collar)? <a href="/learn/marks" target="_blank" rel="noreferrer">What’s that?</a>
                </>
              }
              name="mark"
              value={r.mark}
              onChange={(v) => set({ mark: v })}
              options={Object.entries(MARKS).map(([value, label]) => ({
                value,
                label,
                status: value === 'seen' ? 'found' : value === 'not_seen' ? 'injured' : undefined,
              }))}
            />
          )}

          {r.type !== 'litter' && r.type !== 'cruelty' && (
            <Segmented legend="Age" name="age" value={r.age} onChange={(v) => set({ age: v })} options={Object.entries(AGES).map(([value, label]) => ({ value, label }))} />
          )}

          {['sighting', 'bite', 'rabies_suspect'].includes(r.type) && (
            <Segmented
              legend="How was it behaving?"
              name="behaviour"
              value={r.behaviour}
              onChange={(v) => set({ behaviour: v })}
              options={[
                { value: 'calm', label: 'Calm' },
                { value: 'fearful', label: 'Fearful' },
                { value: 'aggressive', label: 'Aggressive', status: 'injured' },
              ]}
            />
          )}
          {r.type === 'sighting' && r.behaviour === 'aggressive' && (
            <Alert icon="megaphone">This will be sent to the local animal team, if one is on PawMap here, to catch, vaccinate and assess the dog.</Alert>
          )}

          {['injured', 'working_animal'].includes(r.type) && (
            <Check label="It looks serious (can’t walk, bleeding heavily, very weak)" checked={r.severe} onChange={(e) => set({ severe: e.target.checked })} />
          )}

          <Field label="Anything that helps someone find or recognise it" optional htmlFor="note">
            <Textarea id="note" maxLength={600} value={r.note} onChange={(e) => set({ note: e.target.value })} placeholder="e.g. brown dog, limping, near the bus stop" />
          </Field>

          <div className="pm-field">
            <span className="pm-label">
              Photos <span className="pm-optional">(optional, up to 3)</span>
            </span>
            <div className="pm-photos">
              {photos.map((p, i) => (
                <div className="pm-photos__item" key={p.url}>
                  <img src={p.url} alt={`Photo ${i + 1}`} />
                  <Button size="sm" iconOnly variant="ghost" icon="close" aria-label="Remove photo" onClick={() => setPhotos((ps) => ps.filter((x) => x !== p))} />
                </div>
              ))}
              {photos.length < 3 && (
                <label className="pm-dropzone" style={{ minHeight: 84, padding: 12 }}>
                  <Icon name="camera" />
                  <b>Add photo</b>
                  <input type="file" accept="image/*" capture="environment" multiple onChange={(e) => addPhotos(e.target.files)} />
                </label>
              )}
            </div>
            <p className="pm-help">Location data is removed from photos on your phone before they’re sent. Avoid faces and number plates.</p>
          </div>

          <div className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-2)' }}>
            <Check label="Don’t show my name to anyone, even responders" checked={r.anonymous} onChange={(e) => set({ anonymous: e.target.checked })} />
            {!r.anonymous && (
              <Check label="Responders may contact me about this" checked={r.allowContact} onChange={(e) => set({ allowContact: e.target.checked })} />
            )}
          </div>

          {r.type === 'cruelty' && (
            <Alert icon="shield">This is logged as evidence with a timestamp and shared only with vetted legal and NGO partners. Stay safe: don’t confront anyone.</Alert>
          )}
          {r.type === 'rabies_suspect' && (
            <Alert kind="warning" icon="alert">Keep everyone, especially children, away from the animal. People who follow this area will get a safety alert.</Alert>
          )}

          {error && (
            <Alert kind="error" icon="alert">
              {error.message}
              {error.code === 'anon_disabled' && (
                <>
                  {' '}
                  <a href="/signin">Sign in</a>
                </>
              )}
            </Alert>
          )}

          <div className="pm-sticky-actions">
            <Button variant="ghost" onClick={() => setStep('where')}>
              Back
            </Button>
            <Button ref={sendRef} variant="sunset" size="lg" icon="paw" busy={busy} onClick={send}>
              Send report
            </Button>
          </div>
        </section>
      )}
    </Page>
  )
}
