import { MenuIcon } from 'lucide-react'
import { useState } from 'react'
import { NavLink, Outlet } from 'react-router'

import { useHealth } from '@/api/health'
import { Button } from '@/components/ui/button'

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/patients', label: 'Patients', end: false },
]

function navClass({ isActive }: { isActive: boolean }) {
  return [
    'block rounded-md px-3 py-2 text-sm font-medium transition-colors',
    isActive
      ? 'bg-accent text-accent-foreground'
      : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
  ].join(' ')
}

function ApiStatus() {
  const { data, isError, isPending } = useHealth()
  const ok = data?.status === 'ok'
  const label = isPending ? 'Checking API' : ok && !isError ? 'API online' : 'API offline'
  const dot = isPending
    ? 'bg-muted-foreground/40'
    : ok && !isError
      ? 'bg-emerald-500'
      : 'bg-rose-500'
  return (
    <span className="text-muted-foreground flex items-center gap-2 text-xs" role="status">
      <span className={`size-2 rounded-full ${dot}`} aria-hidden />
      {label}
    </span>
  )
}

export function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="bg-background sticky top-0 z-30 flex h-14 items-center gap-3 border-b px-4">
        <Button
          variant="ghost"
          size="icon"
          className="md:hidden"
          aria-label="Toggle navigation"
          aria-expanded={sidebarOpen}
          aria-controls="sidebar"
          onClick={() => setSidebarOpen((open) => !open)}
        >
          <MenuIcon aria-hidden />
        </Button>
        <NavLink to="/" className="font-semibold">
          Healthcare Dashboard
        </NavLink>
        <nav className="ml-6 hidden gap-1 sm:flex" aria-label="Primary">
          {NAV_ITEMS.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={navClass}>
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto">
          <ApiStatus />
        </div>
      </header>

      <div className="flex flex-1">
        {/* Below md, the sidebar is an overlay drawer; at md and up it's a fixed column. */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 z-20 bg-black/30 md:hidden"
            onClick={() => setSidebarOpen(false)}
            aria-hidden
          />
        )}
        <aside
          id="sidebar"
          className={[
            'bg-background fixed inset-y-0 left-0 z-20 w-60 border-r pt-16 transition-transform md:static md:translate-x-0 md:pt-4',
            sidebarOpen ? 'translate-x-0' : '-translate-x-full',
          ].join(' ')}
        >
          <nav className="space-y-1 px-3" aria-label="Sidebar">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={navClass}
                onClick={() => setSidebarOpen(false)}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </aside>

        <main className="min-w-0 flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
