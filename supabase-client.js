/* VAYLO browser client starter.
   Add the Supabase JS v2 CDN script before this file, then fill in config.js.
   NEVER put a Supabase secret/service_role key in browser code. */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './config.js';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

export async function signUp({ email, password, displayName, accountType }) {
  if (!['talent', 'business'].includes(accountType)) throw new Error('Choose a valid account type.');
  return supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: 'https://yzkhid.github.io/VAYLO-/', data: { display_name: displayName, account_type: accountType } }
  });
}

export async function signIn(email, password) {
  return supabase.auth.signInWithPassword({ email, password });
}

export async function signOut() {
  return supabase.auth.signOut();
}

export async function getPublicTalent() {
  return supabase.from('profiles')
    .select('id, display_name, city, bio, avatar_url, talent_categories, verified')
    .eq('account_type', 'talent').eq('is_public', true).eq('suspended', false)
    .order('created_at', { ascending: false });
}

export async function publishTalentVideo(file, { caption, category }) {
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!user) throw new Error('Sign in before uploading.');
  if (!file || file.size > 50 * 1024 * 1024) throw new Error('Choose a video/image under 50 MB.');
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '-');
  const path = `${user.id}/${crypto.randomUUID()}-${safeName}`;
  const { error: uploadError } = await supabase.storage.from('talent-media').upload(path, file, { upsert: false, contentType: file.type });
  if (uploadError) throw uploadError;
  const { data, error } = await supabase.from('talent_media').insert({ owner_id: user.id, storage_path: path, caption, category, media_type: file.type.startsWith('video/') ? 'video' : 'image' }).select().single();
  if (error) {
    await supabase.storage.from('talent-media').remove([path]);
    throw error;
  }
  return data; // moderation_status starts as pending; admin approval is required before public display.
}

export async function getOpenOpportunities() {
  return supabase.from('opportunities').select('*, profiles:business_id(display_name, city)')
    .eq('status', 'open').order('created_at', { ascending: false });
}

export async function createOpportunity({ title, category, location, details, compensation, deadline }) {
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!user) throw new Error('Sign in first.');
  return supabase.from('opportunities').insert({ business_id: user.id, title, category, location, details, compensation, deadline }).select().single();
}

export async function applyToOpportunity(opportunityId, message) {
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!user) throw new Error('Sign in first.');
  return supabase.from('applications').insert({ opportunity_id: opportunityId, talent_id: user.id, message }).select().single();
}

export async function startConversation(otherUserId) {
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!user) throw new Error('Sign in first.');
  if (user.id === otherUserId) throw new Error('You cannot message yourself.');
  const [user_one, user_two] = [user.id, otherUserId].sort();
  const existing = await supabase.from('conversations').select('*').eq('user_one', user_one).eq('user_two', user_two).maybeSingle();
  if (existing.error) throw existing.error;
  if (existing.data) return existing.data;
  const created = await supabase.from('conversations').insert({ user_one, user_two }).select().single();
  if (created.error) throw created.error;
  return created.data;
}

export async function sendMessage(conversationId, body) {
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!user) throw new Error('Sign in first.');
  return supabase.from('messages').insert({ conversation_id: conversationId, sender_id: user.id, body }).select().single();
}
