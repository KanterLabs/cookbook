import {endLogin, sessionName} from '$lib/server/owner-login.js';
import type {RequestHandler} from './$types';

export const POST:RequestHandler=({cookies})=>endLogin(cookies.get(sessionName()));
