import { readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { routes } from './routes'

const apiDir = path.join(import.meta.dirname, 'api')

/** The route a file answered under Nuxt's file-name convention. */
function routeOf(file: string): string {
  const match = /^(.*)\.(get|post|put|patch|delete)\.ts$/.exec(file)
  if (!match) return `unrecognised file name: ${file}`
  const url = `/${match[1]}`.replace(/\/index$/, '').replace(/\[(\w+)\]/g, ':$1')
  return `${match[2]} /api${url}`
}

const files = (readdirSync(apiDir, { recursive: true }) as string[])
  .map(f => f.split(path.sep).join('/'))
  .filter(f => f.endsWith('.ts') && !f.endsWith('.test.ts'))

describe('route table', () => {
  it('lists every handler in server/api, once, and nothing else', () => {
    expect(routes.map(([method, url]) => `${method} ${url}`).sort()).toEqual(files.map(routeOf).sort())
  })

  it('loads the file each route is named after', () => {
    for (const [method, url, load] of routes) {
      const file = files.find(f => routeOf(f) === `${method} ${url}`)!
      expect(load.toString(), `${method} ${url}`).toContain(`/api/${file.replace(/\.ts$/, '')}`)
    }
  })
})
