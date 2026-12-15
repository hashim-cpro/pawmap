import { Link } from 'react-router'
import { useAuth } from '../../lib/auth'
import { Button, Icon } from '../../ui'
import AuthOptions from '../me/AuthOptions'

// Mirrors the design system's home page pattern (frontend/home.html).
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

export default function HomePage() {
  const { isMember, ready } = useAuth()

  return (
    <main className="pm-home">
      <section className="pm-hero">
        <Icon name="bone" className="pm-hero__doodle" style={{ top: '4%', left: '44%', rotate: '-14deg' }} />
        <Icon name="bird" className="pm-hero__doodle" style={{ bottom: '6%', right: '3%', rotate: '12deg' }} />
        <div className="pm-container pm-hero__grid">
          <div className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-5)' }}>
            <span className="pm-caption">Street animals · anywhere in the world</span>
            <h1 className="pm-hero__title">
              Every street animal,
              <br />
              <span className="pm-sunset-text">seen and helped.</span>
            </h1>
            <p className="pm-hero__lede">
              Spot a hurt, lost or new animal? Drop it on the map in seconds, no account needed. Local rescuers and vets get
              the alert, you get told how it ended, and every report adds to the evidence that makes streets safer for animals
              and people.
            </p>
            <div className="pm-cluster">
              <Button to="/map" variant="sunset" size="lg" icon="map">
                Open the map
              </Button>
              <Button to="/report" variant="ghost" size="lg" icon="plus">
                Report an animal
              </Button>
            </div>
            <p className="pm-caption pm-muted">
              Bitten or scratched? <Link to="/bitten">First aid, right now</Link>, works offline.
            </p>
          </div>
          <div className="pm-hero__art" aria-hidden="true">
            <span className="pm-hero__hex" style={{ left: '14%', top: '16%' }} />
            <span className="pm-hero__hex" style={{ left: '46%', top: '34%', opacity: 0.55 }} />
            <div className="pm-marker pm-marker--injured" style={{ left: '28%', top: '30%' }}>
              <Icon name="dog" />
            </div>
            <div className="pm-marker pm-marker--found" style={{ left: '66%', top: '18%' }}>
              <Icon name="cat" />
            </div>
            <div className="pm-marker pm-marker--sighting" style={{ left: '58%', top: '58%' }}>
              <Icon name="paw" />
            </div>
            <p className="pm-note pm-hero__note">a rescuer is on it ✿</p>
          </div>
        </div>
      </section>

      <section className="pm-band pm-band--sunk">
        <div className="pm-container">
          <header className="pm-band__head">
            <span className="pm-caption">How it works</span>
            <h2 className="pm-h2">One report starts the whole loop</h2>
          </header>
          <ol className="pm-steps">
            {STEPS.map(([title, body]) => (
              <li className="pm-step" key={title}>
                <h3 className="pm-h4">{title}</h3>
                <p>{body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="pm-band">
        <div className="pm-container">
          <header className="pm-band__head">
            <span className="pm-caption">Who it’s for</span>
            <h2 className="pm-h2">Built for everyone who shares the street</h2>
          </header>
          <div className="pm-audience">
            {AUDIENCES.map(([icon, title, body, to]) => (
              <Link className="pm-card pm-card--interactive" to={to} key={title}>
                <span className="pm-audience__icon">
                  <Icon name={icon} />
                </span>
                <h3 className="pm-h4">{title}</h3>
                <p className="pm-muted">{body}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="pm-band pm-band--teal">
        <div className="pm-container pm-hero__grid">
          <header className="pm-band__head" style={{ margin: 0 }}>
            <span className="pm-caption" style={{ color: 'var(--pm-sun-300)' }}>
              Our promise
            </span>
            <h2 className="pm-h2">Safe for animals, private for you</h2>
            <p className="pm-muted">The map shows areas, not doorsteps. That rule lives in the database, so no bug can break it.</p>
          </header>
          <ul className="pm-promise">
            {PROMISES.map((p) => (
              <li key={p}>
                <Icon name="check" />
                {p}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {ready && !isMember && (
        <section className="pm-band">
          <div className="pm-container pm-hero__grid">
            <header className="pm-band__head" style={{ margin: 0 }}>
              <span className="pm-caption">Join in</span>
              <h2 className="pm-h2">Keep your reports, earn your hours</h2>
              <p className="pm-muted">
                An account lets you confirm reports, walk surveys, follow your areas and join a rescue team.
              </p>
            </header>
            <AuthOptions idPrefix="home" />
          </div>
        </section>
      )}

      <section className="pm-band" style={isMember ? undefined : { paddingTop: 0 }}>
        <div className="pm-container">
          <div className="pm-cta">
            <h2 className="pm-h2">Your street is on the map already</h2>
            <p>The map opens where you are. Be the first to put your area on it.</p>
            <Button to="/map" variant="teal" size="lg" icon="map">
              Open the map
            </Button>
          </div>
        </div>
      </section>
    </main>
  )
}
