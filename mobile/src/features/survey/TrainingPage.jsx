import { useRef, useState } from 'react'
import { ScrollView, View } from 'react-native'
import { router } from 'expo-router'
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg'
import { useMutation } from '@tanstack/react-query'
import { useAuth } from '../../lib/auth'
import { rpc } from '../../lib/supabase'
import { border, fonts, palette, radius, useTheme } from '../../theme'
import { Alert, AlertText, Button, Card, Check, Cluster, ErrorBox, Icon, Loading, Page, PageHeader, Stack, T, motion } from '../../ui'
import { NeedAccount } from '../community/shared'
import { BODY_SCORES } from './walkState'

// Mirrors app/src/features/survey/TrainingPage.jsx. Change it there first, then here.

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
  if (!ready) return <Page><Loading /></Page>
  if (!isMember) {
    return (
      <Page>
        <PageHeader eyebrow="Survey walks" title="How to count" />
        <NeedAccount anonymous={isAnonymous} title="Training needs a free account">
          So we can remember that you’ve done it and log your survey hours.
        </NeedAccount>
      </Page>
    )
  }
  return <Training />
}

const B = ({ children }) => <T style={{ fontFamily: fonts.bodyBlack }}>{children}</T>

/** `pm-illus`: a small drawing of a mark in a sunny tile. */
function Illus({ children }) {
  const { c } = useTheme()
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: 96,
        height: 96,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radius.md,
        borderWidth: border.thin,
        borderColor: c.outline,
        backgroundColor: c.accentWash,
      }}
    >
      <Svg width={76} height={76} viewBox="0 0 80 80">
        {children}
      </Svg>
    </View>
  )
}

/** `pm-lesson`: illustration beside its explanation. */
function Lesson({ art, children }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 16 }}>
      {art}
      <T style={{ flex: 1 }}>{children}</T>
    </View>
  )
}

function Training() {
  const { c } = useTheme()
  const { profile, refreshProfile } = useAuth()
  const scrollRef = useRef(null)
  const stackY = useRef(0)
  const quizY = useRef(0)
  const [answers, setAnswers] = useState(() => QUIZ.map(() => null))
  const [checked, setChecked] = useState(false)
  const score = answers.reduce((n, a, i) => n + (a === QUIZ[i].answer ? 1 : 0), 0)
  const allAnswered = answers.every((a) => a != null)

  const fill = { fill: palette.sun200, stroke: c.outline, strokeWidth: 3, strokeLinejoin: 'round' }
  const mark = { fill: c.accent2, stroke: c.outline, strokeWidth: 3 }
  const line = { fill: 'none', stroke: c.outline, strokeWidth: 3, strokeLinecap: 'round' }

  const finish = useMutation({
    mutationFn: () => rpc('complete_survey_training', { score }),
    onSuccess: async (ok) => {
      if (!ok) return
      await refreshProfile()
      motion.celebrate('You’re ready to walk!')
      router.push('/survey/walk')
    },
  })

  function submit() {
    setChecked(true)
    if (score >= 4) finish.mutate()
  }

  function retry() {
    setAnswers(QUIZ.map(() => null))
    setChecked(false)
    finish.reset()
    scrollRef.current?.scrollTo({ y: stackY.current + quizY.current, animated: true })
  }

  return (
    // Page's own ScrollView has no ref, so this screen brings its own to scroll back to the quiz.
    <Page scroll={false}>
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 24, paddingBottom: 48 }}
        keyboardShouldPersistTaps="handled"
      >
        <PageHeader eyebrow="Survey walks" title="How to count, in 5 minutes">
          {profile?.survey_trained_at ? 'You’ve done this already. Here it is again for a refresher.' : 'Read this once, answer 5 quick questions, and you’re ready.'}
        </PageHeader>

        <Stack onLayout={(e) => (stackY.current = e.nativeEvent.layout.y)}>
          <Card style={{ gap: 16 }}>
            <T v="h3" accessibilityRole="header">
              1. Look for a mark
            </T>
            <Lesson
              art={
                <Illus>
                  <Path {...fill} d="M14 70 L28 10 L40 22 L52 10 L66 70 Z" />
                  <Path {...mark} d="M24 27 L28 10 L34 17 Z" />
                </Illus>
              }
            >
              <B>Ear-notch.</B> A small V cut from the tip of one ear, or the tip clipped flat. It’s done under anaesthetic when a dog is neutered
              and vaccinated. It’s the most reliable sign.
            </Lesson>
            <Lesson
              art={
                <Illus>
                  <Circle {...fill} cx="40" cy="30" r="20" />
                  <Rect {...mark} x="18" y="52" width="44" height="10" rx="5" />
                  <Circle {...fill} cx="40" cy="70" r="5" />
                </Illus>
              }
            >
              <B>Collar or tag.</B> Many vaccination drives put on a coloured collar. A collar also often means the dog is owned; owned dogs count
              toward the 70% too.
            </Lesson>
            <Lesson
              art={
                <Illus>
                  <Ellipse {...fill} cx="40" cy="44" rx="30" ry="18" />
                  <Path {...line} d="M24 40 Q40 30 56 40" />
                  <Path {...mark} d="M30 50 h20 v6 h-20 Z" />
                </Illus>
              }
            >
              <B>Paint mark.</B> Some teams spray a temporary colour on the head or back. It fades after a few weeks, so it only shows recent
              vaccination.
            </Lesson>
            <Alert icon="eye-off">
              <AlertText>
                If you can’t see clearly, tap <AlertText style={{ fontFamily: fonts.bodyBlack }}>Can’t tell</AlertText>. An honest “not sure” is
                better than a guess.
              </AlertText>
            </Alert>
          </Card>

          <Card style={{ gap: 16 }}>
            <T v="h3" accessibilityRole="header">
              2. Count each dog once
            </T>
            <T>One tap per dog. Dogs wander, so if you think you’ve seen one before on this walk, don’t count it again.</T>
            <T v="h3" accessibilityRole="header">
              3. Walk the same route each time
            </T>
            <T>
              Same streets, a similar time of day (early morning is best: dogs are out, traffic is low). That way, next month’s number can be
              compared with this month’s.
            </T>
          </Card>

          <Card style={{ gap: 16 }}>
            <T v="h3" accessibilityRole="header">
              4. A few details, only if you can see them
            </T>
            <T>
              After each tap you can add details. One tap is enough if you’re busy. The most useful extra is a <B>nursing female</B> (swollen
              teats): it means puppies nearby and that neutering is behind.
            </T>
            <T>
              <B>Body condition</B>, from 1 to 5:
            </T>
            <View style={{ gap: 4 }}>
              {BODY_SCORES.map((b) => (
                <View key={b.v} style={{ flexDirection: 'row', gap: 8 }}>
                  <T>•</T>
                  <T style={{ flex: 1 }}>
                    <B>
                      {b.v} {b.label}
                    </B>
                    : {b.help}
                  </T>
                </View>
              ))}
            </View>
            <T>Also note skin problems (bald or scabby patches) and visible injuries.</T>
          </Card>

          <Card style={{ gap: 16 }}>
            <Cluster>
              <Icon name="heart" />
              <T v="h3" accessibilityRole="header">
                A note on care
              </T>
            </Cluster>
            <T>
              You will see animals that are thin, sick or hurt. You can’t save every animal, and that’s okay. Counting them is already helping:
              it’s how teams know where to go. If one needs help now, make a quick report, then carry on or stop for the day.
            </T>
            <T v="note">Never approach an aggressive dog. Walk in daylight. Bring a friend if you can.</T>
          </Card>

          <Stack onLayout={(e) => (quizY.current = e.nativeEvent.layout.y)}>
            <T v="h2" accessibilityRole="header">
              Quick check
            </T>
            <T muted>Get 4 out of 5 to unlock survey walks. You can try as many times as you like.</T>
            {QUIZ.map((item, i) => {
              const right = answers[i] === item.answer
              const kind = right ? 'success' : 'warning'
              return (
                <Card key={item.q} style={{ gap: 8 }} accessibilityRole="radiogroup">
                  <T v="h4" style={{ marginBottom: 8 }}>
                    {i + 1}. {item.q}
                  </T>
                  {item.options.map((o, j) => (
                    <Check
                      key={o}
                      radio
                      label={o}
                      checked={answers[i] === j}
                      disabled={checked && score >= 4}
                      onChange={() => {
                        setAnswers((cur) => cur.map((a, k) => (k === i ? j : a)))
                        setChecked(false)
                      }}
                    />
                  ))}
                  {checked && answers[i] != null && (
                    <Alert kind={kind} icon={right ? 'check' : 'alert'}>
                      <AlertText kind={kind}>
                        {right ? 'Right. ' : 'Not quite. '}
                        {item.why}
                      </AlertText>
                    </Alert>
                  )}
                </Card>
              )
            })}

            {checked && score < 4 && (
              <Alert kind="warning" icon="paw">
                {`${score} out of 5. Have another look at the notes above, then try again. It gets easier.`}
              </Alert>
            )}
            {finish.data === false && <Alert kind="warning">The server needs 4 out of 5. Try again.</Alert>}
            <ErrorBox error={finish.error} />

            <Cluster>
              {checked && score < 4 ? (
                <Button variant="sun" onPress={retry}>
                  Try again
                </Button>
              ) : (
                <Button variant="sun" size="lg" icon="check" disabled={!allAnswered} busy={finish.isPending} onPress={submit}>
                  Check my answers
                </Button>
              )}
            </Cluster>
          </Stack>
        </Stack>
      </ScrollView>
    </Page>
  )
}
