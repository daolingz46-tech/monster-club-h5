import { ref } from 'vue';
import { api, backendEnabled } from './backend.js';

export const account = ref(null);
export const smsMode = ref('unconfigured');

export async function loadAccount() {
  if (!backendEnabled) return;
  const result = await api('/session');
  account.value = result.account;
  smsMode.value = result.smsMode;
}

export async function signIn(input) {
  const result = await api('/auth/login', { method: 'POST', body: input });
  account.value = result.account;
}

export async function signOut() {
  await api('/auth/logout', { method: 'POST' });
  account.value = null;
}
