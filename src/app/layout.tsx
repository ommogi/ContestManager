import type { Metadata, Viewport } from 'next'
import { AuthProvider } from '@/components/auth/auth-provider'
import { AppThemeProvider } from '@/components/theme-provider'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import './globals.css'

export const metadata: Metadata = {
  title: { default: 'ContestManager', template: '%s · ContestManager' },
}

export const viewport: Viewport = { width: 'device-width', initialScale: 1 }

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="es" suppressHydrationWarning className="h-full antialiased">
      {/* Satoshi, the brand typeface. React hoists both into <head>. */}
      <link rel="preconnect" href="https://cdn.fontshare.com" crossOrigin="anonymous" />
      <link rel="stylesheet" precedence="default" href="https://api.fontshare.com/v2/css?f[]=satoshi@1,2,300,400,500,700,900&display=swap" />
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <AppThemeProvider>
          <TooltipProvider>
            <AuthProvider>{children}</AuthProvider>
          </TooltipProvider>
          <Toaster richColors position="top-center" />
        </AppThemeProvider>
      </body>
    </html>
  )
}
