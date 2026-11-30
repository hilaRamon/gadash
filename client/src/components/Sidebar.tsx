import { useEffect, useState } from 'react'
import { NavLink, type NavLinkProps, useLocation, useNavigate } from 'react-router-dom'
import styled, { css } from 'styled-components'
import { buttonHoverLighten } from "@/styles/buttonStyles"
import { useAuth } from "@/context/AuthContext"
import { SeasonSelect } from './collection/SeasonSelect'
import { LogoutIcon } from './collection/Icons'

/** Merges styled-components className with NavLink active state. */
function NavLinkWithActiveClass({
  activeClassName,
  className,
  ...props
}: NavLinkProps & { activeClassName: string; className?: string }) {
  return (
    <NavLink
      {...props}
      end
      className={({ isActive }) =>
        [className, isActive && activeClassName].filter(Boolean).join(' ')
      }
    />
  )
}
import {
  baleTrackingCollections,
  customerBillingTrackingCollections,
  invoiceTrackingCollections,
  contractorTrackingCollections,
  transportTrackingCollections,
  dataCollections,
  fuelTrackingCollections,
  materialTrackingCollections,
  operationsTrackingCollections,
  reportCollections,
  sidebarSections,
  summaryCollections,
  employeeAppNav,
} from "@/config/navigation"

type SidebarProps = {
  isOpen: boolean
  isOverlay: boolean
  onToggle: () => void
}

function OpenMenuIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M4 7h16M4 12h16M4 17h16"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  )
}

function CloseMenuIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M9 6l6 6-6 6"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function Sidebar({ isOpen, isOverlay, onToggle }: SidebarProps) {
  const location = useLocation()
  const navigate = useNavigate()
  const { logout, user } = useAuth()
  const hasActiveMaterialTracking = materialTrackingCollections.some((item) =>
    location.pathname.startsWith(item.path),
  )
  const hasActiveOperationsTracking = operationsTrackingCollections.some((item) =>
    location.pathname.startsWith(item.path),
  )
  const hasActiveTransportTracking = transportTrackingCollections.some((item) =>
    location.pathname.startsWith(item.path),
  )
  const [isMaterialsOpen, setIsMaterialsOpen] = useState(hasActiveMaterialTracking)
  const [isOperationsOpen, setIsOperationsOpen] = useState(hasActiveOperationsTracking)
  const [isTransportOpen, setIsTransportOpen] = useState(hasActiveTransportTracking)

  useEffect(() => {
    if (hasActiveMaterialTracking) {
      setIsMaterialsOpen(true)
    }
  }, [hasActiveMaterialTracking])

  useEffect(() => {
    if (hasActiveOperationsTracking) {
      setIsOperationsOpen(true)
    }
  }, [hasActiveOperationsTracking])

  useEffect(() => {
    if (hasActiveTransportTracking) {
      setIsTransportOpen(true)
    }
  }, [hasActiveTransportTracking])

  const menuLabel = isOpen ? 'סגירת תפריט' : 'פתיחת תפריט'

  return (
    <SidebarContainer $open={isOpen} $overlay={isOverlay} aria-label="ניווט ראשי">
      <SidebarBrand $open={isOpen}>
        <SidebarHeader $open={isOpen}>
          <MenuToggleButton
            type="button"
            aria-expanded={isOpen}
            aria-label={menuLabel}
            onClick={onToggle}
          >
            {isOpen ? <CloseMenuIcon /> : <OpenMenuIcon />}
          </MenuToggleButton>
          {isOpen ? <SidebarBrandTitle>גד״ש עוז</SidebarBrandTitle> : null}
        </SidebarHeader>
        {isOpen && user ? <SidebarUser>{user.name}</SidebarUser> : null}
        {isOpen ? <SeasonSelect /> : null}
      </SidebarBrand>

      {isOpen ? (
        <>
      <SidebarNav>
        <SidebarSection>
          <SidebarSectionTitle>{sidebarSections[0].title}</SidebarSectionTitle>
          <SidebarList>
            {dataCollections.map((item) => (
              <li key={item.id}>
                <SidebarLink to={item.path} activeClassName="sidebar-link--active">
                  {item.label}
                </SidebarLink>
              </li>
            ))}
          </SidebarList>
        </SidebarSection>

        <SidebarSection>
          <SidebarSectionTitle>{sidebarSections[1].title}</SidebarSectionTitle>
          <SidebarGroup
            open={isMaterialsOpen}
            onToggle={(event) => setIsMaterialsOpen(event.currentTarget.open)}
          >
            <SidebarGroupSummary>חומרים</SidebarGroupSummary>
            <SidebarListNested>
              {materialTrackingCollections.map((item) => (
                <li key={item.id}>
                  <SidebarNestedLink
                    to={item.path}
                    activeClassName="sidebar-link--active"
                  >
                    {item.label}
                  </SidebarNestedLink>
                </li>
              ))}
            </SidebarListNested>
          </SidebarGroup>

          <SidebarGroup
            open={isOperationsOpen}
            onToggle={(event) => setIsOperationsOpen(event.currentTarget.open)}
          >
            <SidebarGroupSummary>משימות</SidebarGroupSummary>
            <SidebarListNested>
              {operationsTrackingCollections.map((item) => (
                <li key={item.id}>
                  <SidebarNestedLink
                    to={item.path}
                    activeClassName="sidebar-link--active"
                  >
                    {item.label}
                  </SidebarNestedLink>
                </li>
              ))}
            </SidebarListNested>
          </SidebarGroup>

          <SidebarGroup
            open={isTransportOpen}
            onToggle={(event) => setIsTransportOpen(event.currentTarget.open)}
          >
            <SidebarGroupSummary>הובלות</SidebarGroupSummary>
            <SidebarListNested>
              {transportTrackingCollections.map((item) => (
                <li key={item.id}>
                  <SidebarNestedLink
                    to={item.path}
                    activeClassName="sidebar-link--active"
                  >
                    {item.label}
                  </SidebarNestedLink>
                </li>
              ))}
            </SidebarListNested>
          </SidebarGroup>

          <SidebarList>
            {contractorTrackingCollections.map((item) => (
              <li key={item.id}>
                <SidebarLink to={item.path} activeClassName="sidebar-link--active">
                  {item.label}
                </SidebarLink>
              </li>
            ))}
            {fuelTrackingCollections.map((item) => (
              <li key={item.id}>
                <SidebarLink to={item.path} activeClassName="sidebar-link--active">
                  {item.label}
                </SidebarLink>
              </li>
            ))}
            {baleTrackingCollections.map((item) => (
              <li key={item.id}>
                <SidebarLink to={item.path} activeClassName="sidebar-link--active">
                  {item.label}
                </SidebarLink>
              </li>
            ))}
            {customerBillingTrackingCollections.map((item) => (
              <li key={item.id}>
                <SidebarLink to={item.path} activeClassName="sidebar-link--active">
                  {item.label}
                </SidebarLink>
              </li>
            ))}
            {invoiceTrackingCollections.map((item) => (
              <li key={item.id}>
                <SidebarLink to={item.path} activeClassName="sidebar-link--active">
                  {item.label}
                </SidebarLink>
              </li>
            ))}
          </SidebarList>
        </SidebarSection>

        <SidebarSection>
          <SidebarSectionTitle>{sidebarSections[2].title}</SidebarSectionTitle>
          <SidebarList>
            {reportCollections.map((item) => (
              <li key={item.id}>
                <SidebarLink to={item.path} activeClassName="sidebar-link--active">
                  {item.label}
                </SidebarLink>
              </li>
            ))}
          </SidebarList>
        </SidebarSection>

        <SidebarSection>
          <SidebarSectionTitle>{sidebarSections[3].title}</SidebarSectionTitle>
          <SidebarList>
            {summaryCollections.map((item) => (
              <li key={item.id}>
                <SidebarLink to={item.path} activeClassName="sidebar-link--active">
                  {item.label}
                </SidebarLink>
              </li>
            ))}
          </SidebarList>
        </SidebarSection>
      </SidebarNav>

      <SidebarFooter>
        <SidebarAppLink
          to={employeeAppNav.path}
          activeClassName="sidebar-link--active"
        >
          {employeeAppNav.label}
        </SidebarAppLink>
        <SidebarLogoutButton
          type="button"
          onClick={() => {
            logout()
            navigate('/login', { replace: true })
          }}
        >
          <LogoutIcon size={18} />
          התנתק
        </SidebarLogoutButton>
      </SidebarFooter>
        </>
      ) : null}
    </SidebarContainer>
  )
}

const SidebarContainer = styled.aside<{ $open: boolean; $overlay: boolean }>`
  width: ${({ $open }) => ($open ? '260px' : '56px')};
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  background: var(--sidebar-bg);
  border-inline-start: 1px solid var(--border-color);
  height: 100vh;
  position: sticky;
  top: 0;
  overflow-y: auto;
  box-sizing: border-box;

  ${({ $overlay }) =>
    $overlay &&
    css`
      position: fixed;
      z-index: 40;
      inset-block: 0;
      inset-inline-start: 0;
      width: min(280px, 86vw);
      box-shadow: 0 0 24px rgba(0, 0, 0, 0.28);
    `}
`

const SidebarBrand = styled.div<{ $open: boolean }>`
  padding: ${({ $open }) => ($open ? '0.75rem 0.75rem 1.25rem' : '0.75rem 0')};
  border-bottom: ${({ $open }) =>
    $open ? '1px solid var(--border-color)' : 'none'};
`

const SidebarHeader = styled.div<{ $open: boolean }>`
  display: flex;
  flex-direction: column;
  align-items: ${({ $open }) => ($open ? 'flex-start' : 'center')};
  gap: 0.15rem;
`

const MenuToggleButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  flex-shrink: 0;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--text-primary);
  cursor: pointer;

  &:hover:not(:disabled) {
    color: var(--accent);
  }
`

const SidebarBrandTitle = styled.span`
  font-size: 1.25rem;
  font-weight: 700;
  letter-spacing: 0.02em;
  color: var(--accent);
`

const SidebarUser = styled.div`
  margin-top: 0.35rem;
  font-size: 0.875rem;
  color: var(--text-secondary);
`

const SidebarFooter = styled.div`
  padding: 1rem 1.5rem 1.5rem;
  border-top: 1px solid var(--border-color);
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
`

const SidebarAppLink = styled(NavLinkWithActiveClass)`
  display: block;
  padding: 0.65rem 0.75rem;
  border-radius: 8px;
  border: none;
  font-size: 0.9375rem;
  font-weight: 600;
  background: var(--accent);
  color: var(--text-on-primary);
  text-decoration: none;
  text-align: center;

  ${buttonHoverLighten};
`

const SidebarLogoutButton = styled.button`
  width: 100%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.65rem 0.75rem;
  border-radius: 8px;
  border: none;
  background: var(--color-employee-material);
  color: var(--text-on-brand);
  font: inherit;
  font-size: 0.9375rem;
  font-weight: 600;
  cursor: pointer;

  ${buttonHoverLighten};
`

const SidebarNav = styled.nav`
  flex: 1;
  padding: 0.75rem 0 1.5rem;
`

const SidebarSection = styled.section`
  margin-bottom: 1.25rem;
`

const sidebarSectionTitleBase = css`
  display: block;
  margin: 0 0 0.75rem;
  padding: 0.875rem 1.5rem 0.625rem;
  font-size: 0.8125rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--color-employee-material);
  border-bottom: 1px solid var(--color-employee-material-soft);
`

const SidebarSectionTitle = styled.h2`
  ${sidebarSectionTitleBase};
`

const SidebarList = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0.25rem 0 0;
`

const SidebarLink = styled(NavLinkWithActiveClass)`
  display: block;
  padding: 0.5rem 1.5rem;
  font-size: 0.9375rem;
  color: var(--text-secondary);
  text-decoration: none;
  border-inline-end: 3px solid transparent;
  transition: background 0.15s, color 0.15s, border-color 0.15s;

  &:hover {
    background: var(--hover-bg);
    color: var(--text-primary);
  }

  &.sidebar-link--active {
    background: var(--active-bg);
    color: var(--accent);
    border-inline-end-color: var(--accent);
    font-weight: 600;
  }
`

const SidebarGroup = styled.details`
  margin: 0;
`

const SidebarGroupSummary = styled.summary`
  display: block;
  list-style: none;
  cursor: pointer;
  padding: 0.5rem 1.5rem;
  font-size: 0.9375rem;
  color: var(--text-secondary);
  text-decoration: none;
  border-inline-end: 3px solid transparent;
  transition: background 0.15s, color 0.15s, border-color 0.15s;

  &:hover {
    background: var(--hover-bg);
    color: var(--text-primary);
  }

  &::-webkit-details-marker {
    display: none;
  }
`

const SidebarListNested = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  padding-inline-start: 0.5rem;
`

const SidebarNestedLink = styled(SidebarLink)`
  padding-inline-start: 2.25rem;
`
