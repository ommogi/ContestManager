// Every API request goes to the h3 app in server/. The handlers, their auth
// gates and the rate limiter live there; Next only carries the request.
import { handleApiRequest } from '~~/server/h3-app'

const handler = (request: Request) => handleApiRequest(request)

export { handler as GET, handler as HEAD, handler as POST, handler as PUT, handler as PATCH, handler as DELETE }
