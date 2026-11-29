import { WishItem } from '../types';

export interface CreateEventRequest {
  instructions?: string;
  participants: { id: string; name: string; hint?: string; wishlist?: WishItem[] }[];
  pairings: { giverId: string; receiverId: string }[];
}

export interface CreateEventResponse {
  adminToken: string;
  participants: { name: string; token: string }[];
}

export interface AdminResponse {
  event: { instructions?: string; createdAt: string };
  participants: { name: string; token: string; wishCount: number; updatedAt?: string }[];
}

export interface ParticipantResponse {
  event: { instructions?: string };
  me: { name: string; hint?: string; wishlist: WishItem[] };
  receiver: { name: string; hint?: string; wishlist: WishItem[] };
}

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const apiUrl = (path: string) => `${import.meta.env.BASE_URL}api/${path}`;

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(apiUrl(path), {
    ...init,
    headers: { 'content-type': 'application/json', ...init?.headers },
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new ApiError(response.status, data.error ?? response.statusText);

  return data as T;
}

let healthCheck: Promise<boolean> | null = null;

// The static (GitHub Pages) build has no server: online mode is only offered when the API answers
export function isOnlineModeAvailable() {
  return healthCheck ??= fetch(apiUrl('health'))
    .then(response => response.ok && response.headers.get('content-type')?.includes('application/json') === true)
    .catch(() => false);
}

export const createEvent = (body: CreateEventRequest) =>
  request<CreateEventResponse>('events', { method: 'POST', body: JSON.stringify(body) });

export const getAdmin = (token: string) =>
  request<AdminResponse>(`admin/${encodeURIComponent(token)}`);

export const getParticipant = (token: string) =>
  request<ParticipantResponse>(`participants/${encodeURIComponent(token)}`);

export const updateParticipant = (token: string, body: { hint?: string; wishlist: WishItem[] }) =>
  request<{ hint?: string; wishlist: WishItem[] }>(`participants/${encodeURIComponent(token)}`, { method: 'PUT', body: JSON.stringify(body) });

export const participantUrl = (token: string) =>
  `${window.location.origin}${import.meta.env.BASE_URL}p/${token}`;

export const adminUrl = (token: string) =>
  `${window.location.origin}${import.meta.env.BASE_URL}admin/${token}`;
