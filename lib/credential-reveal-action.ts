"use server"

import { createClient } from "@/lib/supabase/server"

export async function revealCredentialField(kind: "team" | "client", id: string, field: "password" | "notes") {
  const supabase = await createClient()
  // The database checks permission on each reveal and records only the field identity.
  const { data, error } = await supabase.rpc("reveal_credential_field", { p_kind: kind, p_id: id, p_field: field })
  return { value: error ? null : data as string | null, error: error ? "Unable to read this credential" : null }
}
