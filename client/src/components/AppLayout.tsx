import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { DashboardSmallScreenNotice } from './DashboardSmallScreenNotice'
import { Sidebar } from './Sidebar'
import './AppLayout.css'

const PORTRAIT_PHONE_QUERY = '(orientation: portrait) and (max-width: 1024px)'
const LARGE_SCREEN_QUERY = '(min-width: 1025px)'

function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches)

  useEffect(() => {
    const media = window.matchMedia(query)
    const onChange = () => setMatches(media.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [query])

  return matches
}

export function AppLayout() {
  const isPortraitPhone = useMediaQuery(PORTRAIT_PHONE_QUERY)
  const isLargeScreen = useMediaQuery(LARGE_SCREEN_QUERY)
  const [isMenuOpen, setIsMenuOpen] = useState(isLargeScreen)
  const location = useLocation()

  useEffect(() => {
    setIsMenuOpen(isLargeScreen)
  }, [isLargeScreen])

  useEffect(() => {
    if (!isLargeScreen) {
      setIsMenuOpen(false)
    }
  }, [location.pathname, isLargeScreen])

  if (isPortraitPhone) {
    return <DashboardSmallScreenNotice />
  }

  const isMenuOverlay = isMenuOpen && !isLargeScreen

  return (
    <div className="app-layout" dir="rtl">
      {isMenuOverlay ? (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label="סגירת תפריט"
          onClick={() => setIsMenuOpen(false)}
        />
      ) : null}
      <Sidebar
        isOpen={isMenuOpen}
        isOverlay={isMenuOverlay}
        onToggle={() => setIsMenuOpen((open) => !open)}
      />
      <main className="app-content">
        <Outlet />
      </main>
    </div>
  )
}
