import { connected, disconnect, resource } from '$lib/server/chat-auth.js';
import { redirect } from '@sveltejs/kit';

export function load() { return {connected:connected(),endpoint:resource()}; }
export const actions={
 revoke() { disconnect(); redirect(303,'/owner/chatgpt'); }
};
