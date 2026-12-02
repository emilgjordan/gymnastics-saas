import { entriesEndpoint } from '$lib/server/historyRoutes';
import type { RequestHandler } from './$types';

/** Next page of an athlete's history ("Load more"), as JSON. Staff only. */
export const GET: RequestHandler = (event) => entriesEndpoint(event, 'staff');
