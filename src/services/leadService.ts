import { supabase } from '../lib/supabase';

export interface LeadPayload {
  email: string;
  message: string;
  source?: string;
}

export async function submitLead(payload: LeadPayload): Promise<void> {
  const { error } = await supabase.from('leads').insert(payload);
  if (error) throw new Error(error.message);
}
