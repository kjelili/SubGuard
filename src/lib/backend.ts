import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createLocalRepo } from './localRepo';
import type { Repo } from './repo';
import { createSupabaseRepo } from './supabaseRepo';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Supabase is used when both env vars are set; otherwise the app runs in demo mode (browser storage). */
export const supabase: SupabaseClient | null = url && anonKey ? createClient(url, anonKey) : null;

export const repo: Repo = supabase ? createSupabaseRepo(supabase) : createLocalRepo();

const PROFILE_KEY = 'subguard.profile.v1';

export interface SenderProfile {
  senderName: string;
}

export function loadProfile(): SenderProfile {
  try {
    return { senderName: '', ...(JSON.parse(localStorage.getItem(PROFILE_KEY) ?? '{}') as Partial<SenderProfile>) };
  } catch {
    return { senderName: '' };
  }
}

export function saveProfile(p: SenderProfile): void {
  localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
}
