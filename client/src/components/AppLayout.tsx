import { useEffect, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { DashboardSmallScreenNotice } from './DashboardSmallScreenNotice'
import { Sidebar } from './Sidebar'
import './AppLayout.css'

const SMALL_SCREEN_QUERY = '(max-width: 1024px)'

function useIsSmallScreen() {
  const [isSmallScreen, setIsSmallScreen] = useState(() =>
    window.matchMedia(SMALL_SCREEN_QUERY).matches,
  )

  useEffect(() => {
    const media = window.matchMedia(SMALL_SCREEN_QUERY)
    const onChange = () => setIsSmallScreen(media.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  return isSmallScreen
}

export function AppLayout() {
  const isSmallScreen = useIsSmallScreen()

  if (isSmallScreen) {
    return <DashboardSmallScreenNotice />
  }

  return (
    <div className="app-layout" dir="rtl">
      <Sidebar />
      <main className="app-content">
        <Outlet />
      </main>
    </div>
  )
}
