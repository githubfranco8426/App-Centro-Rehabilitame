import "server-only";
import { createClient } from "@/lib/supabase/server";

export async function requireAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Debes iniciar sesión como administrador.");
  const { data } = await supabase.from("profiles").select("rol").eq("id", user.id).single();
  if (data?.rol !== "admin") throw new Error("Acceso reservado al equipo.");
  return supabase;
}
export async function domicilioHabilitado() {
  const supabase = await createClient();
  const { data } = await supabase.from("configuracion_domicilio").select("habilitado").eq("id", true).maybeSingle();
  return data?.habilitado === true;
}
