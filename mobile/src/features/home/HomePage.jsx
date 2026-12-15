import { ScrollView, View } from 'react-native'
import Svg, { Defs, LinearGradient as SvgGradient, Polygon, Stop } from 'react-native-svg'
import { useAuth } from '../../lib/auth'
import { border, fonts, lift, palette, radius, useTheme } from '../../theme'
import { Button, Card, Icon, Marker, Signature, SunsetButton, SunsetText, T, TextLink } from '../../ui'
import AuthOptions from '../me/AuthOptions'

// Mirrors app/src/features/home/HomePage.jsx (and frontend/home.html).
// Change it there first, then here.

const STEPS = [
  ['See', 'A dog limping, a litter of puppies, a cat that looks lost. Anything that needs a second look.'],
  ['Report', 'Snap a photo, tap the spot. It saves on your phone and sends when you have signal.'],
  ['Help arrives', 'The nearest rescuer, vet or council team gets it, accepts it and posts updates.'],
  ['Proof', 'You get a receipt with the outcome. Your area’s map and vaccination meter move.'],
]

const AUDIENCES = [
  ['heart', 'Neighbours & volunteers', 'Report in seconds, walk a survey route, confirm what others saw. Earn badges and signed volunteer hours.', '/survey'],
  ['hospital', 'Rescuers & vets', 'A case inbox for your area, a team log, drive planning and donor-ready reports, free.', '/org'],
  ['building', 'Councils & health teams', 'Area-level counts, vaccination coverage toward the 70% that stops rabies, and open data.', '/open-data'],
]

const PROMISES = [
  'The public sees hexagons and counts, a day late, never pins.',
  'Only verified rescuers in that area see exact spots.',
  'Your name and email are never shown to anyone.',
  'Reporting never needs an account.',
]

/** Hexagon in the signature bands (`pm-hero__hex`). */
function Hex({ size, style, opacity = 0.85 }) {
  const { c } = useTheme()
  const h = size * 1.1547
  const stops = c.signatureStops
  return (
    <Svg width={size} height={h} viewBox="0 0 100 115.47" style={[{ position: 'absolute', opacity }, style]}>
      <Defs>
        <SvgGradient id="sig" x1="0" y1="0" x2="0" y2="1">
          {c.signature.flatMap((col, i) => [
            <Stop key={`a${i}`} offset={stops[i]} stopColor={col} />,
            <Stop key={`b${i}`} offset={stops[i + 1]} stopColor={col} />,
          ])}
        </SvgGradient>
      </Defs>
      <Polygon points="50,0 100,28.87 100,86.6 50,115.47 0,86.6 0,28.87" fill="url(#sig)" />
    </Svg>
  )
}

/** The little sticker "map" (`pm-hero__art`). Pure decoration. */
function HeroArt() {
  const { c } = useTheme()
  const W = 320
  return (
    <View style={{ alignSelf: 'center', width: '100%', maxWidth: 440, marginTop: 40 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View
        style={[
          {
            aspectRatio: 1 / 0.92,
            borderWidth: border.thick,
            borderColor: c.outline,
            ...radius.stickerUneven,
            backgroundColor: c.surface,
            transform: [{ rotate: '2deg' }],
          },
          lift(c.outline, 8),
        ]}
      >
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden', ...radius.stickerUneven }}>
          {/* streets */}
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <View key={`a${i}`} style={{ position: 'absolute', left: -80 + i * 70, top: -40, width: 6, height: 520, backgroundColor: c.surfaceSunk, transform: [{ rotate: '25deg' }] }} />
          ))}
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <View key={`b${i}`} style={{ position: 'absolute', left: -100, top: 20 + i * 70, width: 600, height: 8, backgroundColor: c.surfaceSunk, transform: [{ rotate: '-25deg' }] }} />
          ))}
          <View style={{ position: 'absolute', right: '12%', top: '12%', width: '36%', aspectRatio: 1, borderRadius: 999, backgroundColor: c.accentSoft }} />
        </View>
        <Hex size={W * 0.34} style={{ left: '14%', top: '16%' }} />
        <Hex size={W * 0.34} style={{ left: '46%', top: '34%' }} opacity={0.55} />
        <Marker family="injured" icon="dog" style={{ position: 'absolute', left: '28%', top: '30%' }} />
        <Marker family="found" icon="cat" style={{ position: 'absolute', left: '66%', top: '18%' }} />
        <Marker family="sighting" icon="paw" style={{ position: 'absolute', left: '58%', top: '58%' }} />
        <T v="note" style={{ position: 'absolute', left: '-6%', bottom: '8%', maxWidth: '62%', transform: [{ rotate: '-4deg' }] }}>
          a rescuer is on it ✿
        </T>
      </View>
    </View>
  )
}

function Band({ tone, children, style }) {
  const { c } = useTheme()
  const bg = tone === 'sunk' ? c.surfaceSunk : tone === 'teal' ? c.navBg : 'transparent'
  return <View style={[{ paddingVertical: 40, paddingHorizontal: 16, backgroundColor: bg }, style]}>{children}</View>
}

function BandHead({ caption, title, children, captionColor, titleColor }) {
  return (
    <View style={{ gap: 8, marginBottom: 32 }}>
      <T v="caption" color={captionColor}>
        {caption}
      </T>
      <T v="h2" color={titleColor} accessibilityRole="header">
        {title}
      </T>
      {children}
    </View>
  )
}

export default function HomePage() {
  const { c } = useTheme()
  const { isMember, ready } = useAuth()
  const stepColours = [c.accent, c.accent2, c.status.found.solid, null]

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ paddingBottom: 24 }}>
      {/* Hero */}
      <View style={{ paddingTop: 32, paddingBottom: 40, paddingHorizontal: 16, overflow: 'hidden' }}>
        <Icon name="bone" size={56} color={c.outlineSoft} style={{ position: 'absolute', top: '4%', left: '44%', transform: [{ rotate: '-14deg' }] }} />
        <Icon name="bird" size={56} color={c.outlineSoft} style={{ position: 'absolute', bottom: '6%', right: '3%', transform: [{ rotate: '12deg' }] }} />
        <View style={{ gap: 20 }}>
          <T v="caption">Street animals · anywhere in the world</T>
          <View accessibilityRole="header">
            <T style={{ fontFamily: fonts.displayBold, fontSize: 44, lineHeight: 43, letterSpacing: -0.44 }}>Every street animal,</T>
            <SunsetText style={{ fontFamily: fonts.displayBold, fontSize: 44, lineHeight: 46, letterSpacing: -0.44 }}>seen and helped.</SunsetText>
          </View>
          <T v="bodyLg" muted>
            Spot a hurt, lost or new animal? Drop it on the map in seconds, no account needed. Local rescuers and vets get the alert, you get told
            how it ended, and every report adds to the evidence that makes streets safer for animals and people.
          </T>
          <View style={{ gap: 16 }}>
            <SunsetButton to="/map" size="lg" icon="map">
              Open the map
            </SunsetButton>
            <Button to="/report" variant="ghost" size="lg" icon="plus">
              Report an animal
            </Button>
          </View>
          <T v="caption">
            Bitten or scratched?{' '}
            <TextLink to="/bitten" caption>
              First aid, right now
            </TextLink>
            , works offline.
          </T>
        </View>
        <HeroArt />
      </View>

      {/* How it works */}
      <Band tone="sunk">
        <BandHead caption="How it works" title="One report starts the whole loop" />
        <View style={{ gap: 24 }}>
          {STEPS.map(([title, body], i) => (
            <View key={title}>
              <View
                style={[
                  {
                    width: 44,
                    height: 44,
                    marginBottom: 12,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: border.thin,
                    borderColor: c.outline,
                    ...radius.blob(44),
                    backgroundColor: stepColours[i] ?? 'transparent',
                    overflow: 'hidden',
                  },
                  lift(c.outline, 3),
                ]}
              >
                {stepColours[i] == null && <Signature style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />}
                <T style={{ fontFamily: fonts.displayBold, fontSize: 19, color: c.accentOn }}>{i + 1}</T>
              </View>
              <T v="h4" style={{ marginBottom: 4 }}>
                {title}
              </T>
              <T>{body}</T>
            </View>
          ))}
        </View>
      </Band>

      {/* Who it's for */}
      <Band>
        <BandHead caption="Who it’s for" title="Built for everyone who shares the street" />
        <View style={{ gap: 20 }}>
          {AUDIENCES.map(([icon, title, body, to]) => (
            <Card key={title} to={to} style={{ gap: 8 }}>
              <View
                style={{
                  width: 56,
                  height: 56,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderWidth: border.thin,
                  borderColor: c.outline,
                  ...radius.blob(56),
                  backgroundColor: c.accentSoft,
                }}
              >
                <Icon name={icon} size={28} color={c.iconAccent} />
              </View>
              <T v="h4">{title}</T>
              <T muted>{body}</T>
            </Card>
          ))}
        </View>
      </Band>

      {/* Promise */}
      <Band tone="teal">
        <BandHead caption="Our promise" title="Safe for animals, private for you" captionColor={palette.sun300} titleColor={c.textOnTeal}>
          <T color={palette.teal100}>The map shows areas, not doorsteps. That rule lives in the database, so no bug can break it.</T>
        </BandHead>
        <View style={{ gap: 12 }}>
          {PROMISES.map((p) => (
            <View key={p} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
              <Icon name="check" color={c.accent} style={{ marginTop: 2 }} />
              <T color={c.textOnTeal} style={{ flex: 1 }}>
                {p}
              </T>
            </View>
          ))}
        </View>
      </Band>

      {/* Join in */}
      {ready && !isMember && (
        <Band>
          <BandHead caption="Join in" title="Keep your reports, earn your hours">
            <T muted>An account lets you confirm reports, walk surveys, follow your areas and join a rescue team.</T>
          </BandHead>
          <AuthOptions />
        </Band>
      )}

      {/* Closing call to action */}
      <Band style={isMember ? undefined : { paddingTop: 0 }}>
        <View
          style={[
            {
              alignItems: 'center',
              gap: 20,
              paddingVertical: 40,
              paddingHorizontal: 24,
              borderWidth: border.thick,
              borderColor: c.outline,
              ...radius.stickerUneven,
            },
            lift(c.outline, 8),
          ]}
        >
          <Signature style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, ...radius.stickerUneven }} />
          <T v="h2" center color={palette.ink}>
            Your street is on the map already
          </T>
          <T center color={palette.ink}>
            The map opens where you are. Be the first to put your area on it.
          </T>
          <Button to="/map" variant="teal" size="lg" icon="map">
            Open the map
          </Button>
        </View>
      </Band>
    </ScrollView>
  )
}
