// The whole API as one h3 app, served by src/app/api/[...path]/route.ts.
//
// Middleware runs in the order Nitro ran it: auth first, because the rate
// limiter counts by user when there is one.
import { createApp, createRouter, lazyEventHandler, toWebHandler } from 'h3'
import { z } from 'zod'
import auth from './middleware/auth'
import bodyLimit from './middleware/body-limit'
import rateLimit from './middleware/rate-limit'
import { routes } from './routes'
import { handleApiError } from './utils/error-handler'

// zod registers its English messages as an import side effect, and the bundler
// drops it: every issue then reads just "Invalid input".
z.config(z.locales.en())

export function createApiApp() {
  const app = createApp({ onError: handleApiError })
  app.use(auth)
  app.use(bodyLimit)
  app.use(rateLimit)

  const router = createRouter()
  for (const [method, path, load] of routes) {
    router[method](path, lazyEventHandler(async () => (await load()).default))
  }
  return app.use(router)
}

export const handleApiRequest = toWebHandler(createApiApp())
