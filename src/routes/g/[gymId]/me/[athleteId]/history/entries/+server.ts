import { entriesEndpoint } from '$lib/server/historyRoutes';
import type { RequestHandler } from './$types';

/** Next page of history ("Load more"), as JSON. Only for an athlete linked to this login. */
export const GET: RequestHandler = (event) => entriesEndpoint(event, 'me');
