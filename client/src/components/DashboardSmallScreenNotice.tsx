import { Link, useNavigate } from 'react-router-dom'
import styled from 'styled-components'
import { employeeAppNav } from '@/config/navigation'
import { useAuth } from '@/context/AuthContext'
import { buttonHoverLighten } from '@/styles/buttonStyles'
import { LogoutIcon } from './collection/Icons'

export function DashboardSmallScreenNotice() {
  const navigate = useNavigate()
  const { logout } = useAuth()

  const handleLogout = () => {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <NoticeShell dir="rtl">
      <NoticeCard>
        <NoticeTitle>לוח הבקרה זמין רק במסך גדול</NoticeTitle>
        <NoticeText>
          כדי להשתמש בלוח הבקרה, פתחו אותו במחשב. מכאן אפשר לעבור לאפליקציית
          העובדים או להתנתק.
        </NoticeText>
        <NoticeActions>
          <EmployeeAppButton to={employeeAppNav.path}>
            {employeeAppNav.label}
          </EmployeeAppButton>
          <LogoutButton type="button" onClick={handleLogout}>
            <LogoutIcon size={18} />
            התנתק
          </LogoutButton>
        </NoticeActions>
      </NoticeCard>
    </NoticeShell>
  )
}

const NoticeShell = styled.div`
  min-height: 100vh;
  min-height: 100dvh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.25rem;
  box-sizing: border-box;
  background: var(--page-bg);
  color: var(--text-primary);
`

const NoticeCard = styled.div`
  width: 100%;
  max-width: 420px;
  padding: 1.5rem 1.25rem;
  border-radius: 16px;
  background: var(--card-bg);
  border: 1px solid var(--border-color);
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.08);
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  box-sizing: border-box;
`

const NoticeTitle = styled.h1`
  margin: 0;
  font-size: 1.25rem;
  font-weight: 600;
  line-height: 1.35;
`

const NoticeText = styled.p`
  margin: 0;
  font-size: 0.95rem;
  line-height: 1.5;
  color: var(--text-secondary);
`

const NoticeActions = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-top: 0.5rem;
`

const EmployeeAppButton = styled(Link)`
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 52px;
  padding: 0.75rem 1rem;
  border-radius: 10px;
  background: var(--accent);
  color: var(--text-on-primary);
  font-size: 1rem;
  font-weight: 600;
  text-decoration: none;
  text-align: center;
  box-sizing: border-box;

  ${buttonHoverLighten};
`

const LogoutButton = styled.button`
  width: 100%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  min-height: 52px;
  padding: 0.75rem 1rem;
  border: none;
  border-radius: 10px;
  background: var(--color-employee-material);
  color: var(--text-on-brand);
  font: inherit;
  font-size: 1rem;
  font-weight: 600;
  cursor: pointer;
  box-sizing: border-box;

  ${buttonHoverLighten};
`
