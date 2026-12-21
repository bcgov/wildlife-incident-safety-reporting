import { lazy, Suspense, useEffect } from 'react'
import { AppSidebar } from '@/components/app-sidebar'
import { DataPageSkeleton } from '@/components/data-page-skeleton'
import { ErrorBoundary } from '@/components/error-boundary'
import { ErrorNotice } from '@/components/error-notice'
import { SiteHeader } from '@/components/site-header'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { Spinner } from '@/components/ui/spinner'
import { Tabs, TabsContent } from '@/components/ui/tabs'
import { Component as MapView } from '@/features/map'
import { useShowLoading } from '@/hooks/use-min-loading'
import { useAuthStore } from '@/stores/auth-store'
import { useTabStore } from '@/stores/tab-store'

const DataPage = lazy(() =>
  import('@/features/charts').then((m) => ({ default: m.Component })),
)

export function Component() {
  const { status, login } = useAuthStore()
  const { activeTab, setActiveTab } = useTabStore()

  useEffect(() => {
    if (status === 'unauthenticated') {
      login()
    }
  }, [status, login])

  const authPending = status === 'initializing' || status === 'unauthenticated'
  const showAuthLoader = useShowLoading(authPending)

  if (showAuthLoader) {
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner className="text-muted-foreground size-8" />
      </div>
    )
  }

  if (authPending) return null

  if (status === 'failed') {
    return (
      <ErrorNotice
        title="Sign in failed"
        description="We could not sign you in. Try again in a moment."
        actionLabel="Sign in again"
        onAction={() => login()}
      />
    )
  }

  return (
    <div className="[--header-height:calc(--spacing(14))]">
      <Tabs value={activeTab} onValueChange={setActiveTab} className="gap-0">
        <SidebarProvider
          className="flex flex-col"
          style={
            {
              '--sidebar-width': '18rem',
            } as React.CSSProperties
          }
        >
          <SiteHeader />
          <div className="flex flex-1">
            <AppSidebar />
            <SidebarInset className="min-w-0">
              <TabsContent
                value="map"
                keepMounted
                className="[&:not([hidden])]:flex flex-1 overflow-hidden"
              >
                <MapView />
              </TabsContent>
              <TabsContent
                value="data"
                keepMounted
                className="[&:not([hidden])]:flex flex-1 overflow-hidden"
              >
                <ErrorBoundary
                  fallback={
                    <ErrorNotice
                      title="Data view unavailable"
                      description="The data view could not be displayed. Reload to try again."
                      actionLabel="Reload"
                      onAction={() => window.location.reload()}
                    />
                  }
                >
                  <Suspense fallback={<DataPageSkeleton />}>
                    <DataPage />
                  </Suspense>
                </ErrorBoundary>
              </TabsContent>
            </SidebarInset>
          </div>
        </SidebarProvider>
      </Tabs>
    </div>
  )
}

Component.displayName = 'AppLayout'
