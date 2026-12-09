import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export class GameFault extends Error {
  constructor(readonly status: number, message: string) { super(message) }
}
export type MemberRow = {
  slot: number; user_id: string; name: string; nickname: string
  enabled: boolean; birthday: string | null; avatar_path: string | null
}
export function memberView(row: MemberRow) {
  return { id: row.user_id, slot: row.slot, name: row.name, nickname: row.nickname,
    isAdmin: row.slot === 1, birthday: row.birthday, avatarPath: row.avatar_path, enabled: row.enabled }
}
let database: SupabaseClient | undefined
export function serviceDatabase() {
  if (!database) {
    const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!url || !key) throw new GameFault(503, 'Özel oyun sunucusu henüz yapılandırılmadı.')
    database = createClient(url, key, {auth: {persistSession: false, autoRefreshToken: false, detectSessionInUrl: false}})
  }
  return database
}
export async function authenticate(token: string) {
  if (!token || token.length > 12000) throw new GameFault(401, 'Giriş yapmalısın.')
  const db = serviceDatabase()
  const {data, error} = await db.auth.getUser(token)
  if (error || !data.user) throw new GameFault(401, 'Oturumun sona erdi. Tekrar giriş yap.')
  return {db, userId: data.user.id}
}
export async function authorize(token: string) {
  const {db,userId} = await authenticate(token)
  const member = await db.from('pis_members').select('*').eq('user_id', userId).eq('enabled', true).maybeSingle()
  if (member.error) throw new GameFault(503, 'Üyelik bilgileri şu an okunamıyor.')
  if (!member.data) throw new GameFault(403, 'Bu masaya erişim iznin yok.')
  return {db, userId, member: memberView(member.data as MemberRow)}
}
