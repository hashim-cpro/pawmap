import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useMutation } from '@tanstack/react-query'
import { useAuth } from '../../lib/auth'
import { rpc } from '../../lib/supabase'
import { motion } from '../../lib/motion'
import { Alert, Button, Card, ErrorBox, Icon, Loading, Page, PageHeader } from '../../ui'
import { NeedAccount } from '../community/shared'
import { BODY_SCORES } from './walkState'

const QUIZ = [
  {
    q: 'You see the same brown dog at the start of your walk and again ten minutes later. How many times do you tap?',
    options: ['Once', 'Twice', 'Not at all'],
    answer: 0,
    why: 'Count each dog once per walk. If you’re not sure it’s the same dog, count it once anyway and keep going.',
  },
  {
    q: 'A dog has a small V-shaped notch cut from the tip of one ear. What do you tap?',
    options: ['Not marked', 'Marked', 'Can’t tell'],
    answer: 1,
    why: 'An ear-notch is the most common sign a dog was vaccinated and neutered by a programme.',
  },
  {
    q: 'A dog is lying far away. You can’t see its ears and there’s no collar or paint. What do you tap?',
    options: ['Marked', 'Not marked', 'Can’t tell'],
    answer: 2,
    why: '“Can’t tell” keeps the numbers honest. Only tap “Not marked” when you can clearly see there’s no mark.',
  },
  {
    q: 'You walked Market Road last month. Which walk helps most this month?',
    options: ['A new street each time', 'Market Road again, at about the same time of day', 'Whichever street has the most dogs'],
    answer: 1,
    why: 'Walking the same route at a similar time is what lets us compare months and see real change.',
  },
  {
    q: 'A dog on your route is growling and stiff. What do you do?',
    options: ['Get closer to check for a mark', 'Keep your distance; count it from afar or skip it', 'Chase it away'],
    answer: 1,
    why: 'Your safety comes first. Never approach an aggressive animal. “Can’t tell” is a perfectly good answer.',
  },
]

export default function TrainingPage() {
  const { ready, isMember, isAnonymous } = useAuth()
  if (!ready) return <Page narrow><Loading /></Page>
  if (!isMember) {
    return (
      <Page narrow>
        <PageHeader eyebrow="Survey walks" title="How to count" />
        <NeedAccount anonymous={isAnonymous} title="Training needs a free account">
          So we can remember that you’ve done it and log your survey hours.
        </NeedAccount>
      </Page>
    )
  }
  return <Training />
}

function Training() {
  const { profile, refreshProfile } = useAuth()
  const navigate = useNavigate()
  const [answers, setAnswers] = useState(() => QUIZ.map(() => null))
  const [checked, setChecked] = useState(false)
  const score = answers.reduce((n, a, i) => n + (a === QUIZ[i].answer ? 1 : 0), 0)
  const allAnswered = answers.every((a) => a != null)

  const finish = useMutation({
    mutationFn: () => rpc('complete_survey_training', { score }),
    onSuccess: async (ok) => {
      if (!ok) return
      await refreshProfile()
      motion.celebrate('You’re ready to walk!')
      navigate('/survey/walk')
    },
  })

  function submit(e) {
    e.preventDefault()
    setChecked(true)
    if (score >= 4) finish.mutate()
  }

  function retry() {
    setAnswers(QUIZ.map(() => null))
    setChecked(false)
    finish.reset()
    window.scrollTo({ top: document.getElementById('quiz')?.offsetTop ?? 0, behavior: 'smooth' })
  }

  return (
    <Page narrow>
      <PageHeader eyebrow="Survey walks" title="How to count, in 5 minutes">
        {profile?.survey_trained_at ? 'You’ve done this already. Here it is again for a refresher.' : 'Read this once, answer 5 quick questions, and you’re ready.'}
      </PageHeader>

      <div className="pm-stack">
        <Card className="pm-stack">
          <h2 className="pm-h3">1. Look for a mark</h2>
          <div className="pm-lesson">
            <span className="pm-illus" aria-hidden="true">
              <svg viewBox="0 0 80 80">
                <path className="pm-illus__fill" d="M14 70 L28 10 L40 22 L52 10 L66 70 Z" />
                <path className="pm-illus__mark" d="M24 27 L28 10 L34 17 Z" />
              </svg>
            </span>
            <div>
              <b>Ear-notch.</b> A small V cut from the tip of one ear, or the tip clipped flat. It’s done under anaesthetic when a dog is
              neutered and vaccinated. It’s the most reliable sign.
            </div>
          </div>
          <div className="pm-lesson">
            <span className="pm-illus" aria-hidden="true">
              <svg viewBox="0 0 80 80">
                <circle className="pm-illus__fill" cx="40" cy="30" r="20" />
                <rect className="pm-illus__mark" x="18" y="52" width="44" height="10" rx="5" />
                <circle className="pm-illus__fill" cx="40" cy="70" r="5" />
              </svg>
            </span>
            <div>
              <b>Collar or tag.</b> Many vaccination drives put on a coloured collar. A collar also often means the dog is owned; owned dogs
              count toward the 70% too.
            </div>
          </div>
          <div className="pm-lesson">
            <span className="pm-illus" aria-hidden="true">
              <svg viewBox="0 0 80 80">
                <ellipse className="pm-illus__fill" cx="40" cy="44" rx="30" ry="18" />
                <path className="pm-illus__line" d="M24 40 Q40 30 56 40" />
                <path className="pm-illus__mark" d="M30 50 h20 v6 h-20 Z" />
              </svg>
            </span>
            <div>
              <b>Paint mark.</b> Some teams spray a temporary colour on the head or back. It fades after a few weeks, so it only shows recent
              vaccination.
            </div>
          </div>
          <Alert icon="eye-off">If you can’t see clearly, tap <b>Can’t tell</b>. An honest “not sure” is better than a guess.</Alert>
        </Card>

        <Card className="pm-stack">
          <h2 className="pm-h3">2. Count each dog once</h2>
          <p>One tap per dog. Dogs wander, so if you think you’ve seen one before on this walk, don’t count it again.</p>
          <h2 className="pm-h3">3. Walk the same route each time</h2>
          <p>
            Same streets, a similar time of day (early morning is best: dogs are out, traffic is low). That way, next month’s number can be
            compared with this month’s.
          </p>
        </Card>

        <Card className="pm-stack">
          <h2 className="pm-h3">4. A few details, only if you can see them</h2>
          <p>
            After each tap you can add details. One tap is enough if you’re busy. The most useful extra is a <b>nursing female</b> (swollen
            teats): it means puppies nearby and that neutering is behind.
          </p>
          <p><b>Body condition</b>, from 1 to 5:</p>
          <ul className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-1)', margin: 0, paddingInlineStart: '1.2em' }}>
            {BODY_SCORES.map((b) => (
              <li key={b.v}>
                <b>{b.v} {b.label}</b>: {b.help}
              </li>
            ))}
          </ul>
          <p>Also note skin problems (bald or scabby patches) and visible injuries.</p>
        </Card>

        <Card className="pm-stack">
          <div className="pm-cluster">
            <Icon name="heart" />
            <h2 className="pm-h3">A note on care</h2>
          </div>
          <p>
            You will see animals that are thin, sick or hurt. You can’t save every animal, and that’s okay. Counting them is already helping:
            it’s how teams know where to go. If one needs help now, make a quick report, then carry on or stop for the day.
          </p>
          <p className="pm-note">Never approach an aggressive dog. Walk in daylight. Bring a friend if you can.</p>
        </Card>

        <form id="quiz" className="pm-stack" onSubmit={submit}>
          <h2 className="pm-h2">Quick check</h2>
          <p className="pm-muted">Get 4 out of 5 to unlock survey walks. You can try as many times as you like.</p>
          {QUIZ.map((item, i) => {
            const right = answers[i] === item.answer
            return (
              <Card key={item.q} as="fieldset" className="pm-stack" style={{ margin: 0 }}>
                <legend className="pm-h4" style={{ padding: 0, float: 'left', width: '100%' }}>
                  {i + 1}. {item.q}
                </legend>
                {item.options.map((o, j) => (
                  <label key={o} className="pm-quiz-option">
                    <input
                      type="radio"
                      name={`q${i}`}
                      checked={answers[i] === j}
                      disabled={checked && score >= 4}
                      onChange={() => {
                        setAnswers((cur) => cur.map((a, k) => (k === i ? j : a)))
                        setChecked(false)
                      }}
                    />
                    {o}
                  </label>
                ))}
                {checked && answers[i] != null && (
                  <Alert kind={right ? 'success' : 'warning'} icon={right ? 'check' : 'alert'}>
                    {right ? 'Right. ' : 'Not quite. '}
                    {item.why}
                  </Alert>
                )}
              </Card>
            )
          })}

          {checked && score < 4 && (
            <Alert kind="warning" icon="paw">
              {score} out of 5. Have another look at the notes above, then try again. It gets easier.
            </Alert>
          )}
          {finish.data === false && <Alert kind="warning">The server needs 4 out of 5. Try again.</Alert>}
          <ErrorBox error={finish.error} />

          <div className="pm-cluster">
            {checked && score < 4 ? (
              <Button variant="sun" onClick={retry}>
                Try again
              </Button>
            ) : (
              <Button type="submit" variant="sun" size="lg" icon="check" disabled={!allAnswered} busy={finish.isPending}>
                Check my answers
              </Button>
            )}
          </div>
        </form>
      </div>
    </Page>
  )
}
