import { useEffect, useState } from 'react'
import { NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../lib/auth'
import { supabase } from '../lib/supabase'
import { onOutboxChange, pendingCount } from '../lib/outbox'
import { Icon } from '../ui'

function useUnread(user) {
  return useQuery({
    queryKey: ['unread', user?.id],
    enabled: Boolean(user),
    refetchInterval: 60_000,
    queryFn: async () => {
      const { count } = await supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .is('read_at', null)
      return count ?? 0
    },
  })
}

function useOnline() {
  const [online, setOnline] = useState(navigator.onLine)
  const [pending, setPending] = useState(0)
  useEffect(() => {
    const up = () => setOnline(true)
    const down = () => setOnline(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    const refresh = () => pendingCount().then(setPending)
    refresh()
    const off = onOutboxChange(refresh)
    return () => {
      window.removeEventListener('online', up)
      window.removeEventListener('offline', down)
      off()
    }
  }, [])
  return { online, pending }
}

export default function Layout() {
  const { user, orgs, isAdmin } = useAuth()
  const unread = useUnread(user).data ?? 0
  const { online, pending } = useOnline()
  const { pathname } = useLocation()
  const onMap = pathname === '/map'

  return (
    <div className="pm-app pm-has-tabbar">
      <a className="pm-visually-hidden" href="#main">
        Skip to content
      </a>
      <nav className="pm-nav" aria-label="Main">
        <NavLink className="pm-nav__brand" to="/" aria-label="PawMap home">
          <img className="pm-logo-mark" src="/design/assets/favicon.svg" alt="" />
          <img className="pm-logo-full" src="/design/assets/logo.svg" alt="PawMap" />
        </NavLink>
        <ul className="pm-nav__links">
          <li>
            <NavLink className="pm-nav__link" to="/" end>
              Home
            </NavLink>
          </li>
          <li>
            <NavLink className="pm-nav__link" to="/map">
              Map
            </NavLink>
          </li>
          <li>
            <NavLink className="pm-nav__link" to="/report">
              Report
            </NavLink>
          </li>
          <li>
            <NavLink className="pm-nav__link" to="/bitten">
              Bitten?
            </NavLink>
          </li>
          <li>
            <NavLink className="pm-nav__link" to="/places">
              Clinics
            </NavLink>
          </li>
          {orgs.length > 0 && (
            <li>
              <NavLink className="pm-nav__link" to="/org">
                My team
              </NavLink>
            </li>
          )}
          {isAdmin && (
            <li>
              <NavLink className="pm-nav__link" to="/admin">
                Admin
              </NavLink>
            </li>
          )}
          <li>
            <NavLink className="pm-nav__link" to="/me">
              Me
            </NavLink>
          </li>
        </ul>
        <div className="pm-nav__actions">
          {user && (
            <NavLink className="pm-nav__icon-link" to="/inbox" aria-label={`Updates${unread ? `, ${unread} new` : ''}`}>
              <Icon name="chat" />
              {unread > 0 && <span className="pm-nav__badge">{unread > 9 ? '9+' : unread}</span>}
            </NavLink>
          )}
          <button
            className="pm-daynight"
            type="button"
            role="switch"
            aria-checked={document.documentElement.dataset.theme === 'night'}
            aria-label="Night map"
            data-pm-theme-switch
          >
            <span className="pm-daynight__knob" />
          </button>
        </div>
      </nav>

      {(!online || pending > 0) && (
        <div className="pm-offline-bar" role="status">
          <Icon name="clock" />
          {!online
            ? `You're offline. ${pending ? `${pending} saved on your phone, ` : ''}they'll send when you're back online.`
            : `Sending ${pending} saved item${pending > 1 ? 's' : ''}…`}
        </div>
      )}

      <div id="main" className="pm-app__main" data-map={onMap || undefined}>
        <Outlet />
      </div>

      <nav className="pm-tabbar" aria-label="Sections">
        <NavLink to="/map">
          <Icon name="map" />
          Map
        </NavLink>
        <NavLink to="/report">
          <Icon name="plus" />
          Report
        </NavLink>
        <NavLink to="/bitten">
          <Icon name="alert" />
          Bitten?
        </NavLink>
        <NavLink to={orgs.length ? '/org' : '/places'}>
          <Icon name={orgs.length ? 'users' : 'hospital'} />
          {orgs.length ? 'Team' : 'Clinics'}
        </NavLink>
        <NavLink to="/me">
          <Icon name="user" />
          Me
          {unread > 0 && <span className="pm-nav__badge">{unread > 9 ? '9+' : unread}</span>}
        </NavLink>
      </nav>
      <ScrollRestoration />
    </div>
  )
}
