import { createBrowserRouter, Navigate } from 'react-router-dom'
import { ErrorNotice } from '@/components/error-notice'
import { Component as AppLayout } from '@/layouts/app'
import RootLayout from '@/layouts/root'

export const router = createBrowserRouter([
  {
    path: '/',
    element: (
      <RootLayout>
        <AppLayout />
      </RootLayout>
    ),
    errorElement: (
      <RootLayout>
        <ErrorNotice
          title="Something went wrong"
          description="The page could not be displayed. Reload to try again."
          actionLabel="Reload"
          onAction={() => window.location.reload()}
        />
      </RootLayout>
    ),
  },
  {
    path: '*',
    element: <Navigate to="/" replace />,
  },
])
