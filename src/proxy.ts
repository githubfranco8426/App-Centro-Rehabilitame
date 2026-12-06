import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";
import { COOKIE_LINEA, esLinea, type Linea } from "@/lib/linea-base";

function redirectTo(request: NextRequest, response: NextResponse, pathname: string) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  const redirect = NextResponse.redirect(url);
  response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  for (const name of ["Cache-Control", "X-Robots-Tag", "Referrer-Policy"]) {
    const value = response.headers.get(name);
    if (value) redirect.headers.set(name, value);
  }
  return redirect;
}

const SERVICIO_EN_RUTA = /^\/(?:reservar|mis-horas\/[^/]+\/reagendar)\/([0-9a-f-]{36})(?:\/|$)/i;

/**
 * Decide la línea (adultos/kids) de esta visita: `/kids`, `?linea=kids|adultos`,
 * o la línea del servicio que se está reservando (así los enlaces que ya
 * usa rehabilitame.cl hacia /reservar/<id> entran con la marca Kids sin
 * cambiar nada en el sitio). Devuelve null si no hay que cambiar la cookie.
 */
async function resolverLinea(
  request: NextRequest,
  supabase: Awaited<ReturnType<typeof updateSession>>["supabase"],
): Promise<Linea | null> {
  const { pathname, searchParams } = request.nextUrl;
  const parametro = searchParams.get("linea");
  if (esLinea(parametro)) return parametro;
  if (pathname === "/kids" || pathname.startsWith("/kids/")) return "kids";
  const servicioId = pathname.match(SERVICIO_EN_RUTA)?.[1];
  if (servicioId) {
    const { data } = await supabase.from("servicios").select("linea").eq("id", servicioId).maybeSingle();
    if (esLinea(data?.linea)) return data.linea;
  }
  return null;
}

export async function proxy(request: NextRequest) {
  const sesion = await updateSession(request);
  const { user, supabase } = sesion;
  let { response } = sesion;
  const { pathname } = request.nextUrl;

  const linea = await resolverLinea(request, supabase);
  if (linea && request.cookies.get(COOKIE_LINEA)?.value !== linea) {
    // Se escribe también en la request para que el render de esta misma
    // visita ya use la marca correcta.
    request.cookies.set(COOKIE_LINEA, linea);
    const anterior = response;
    response = NextResponse.next({ request });
    anterior.cookies.getAll().forEach((cookie) => response.cookies.set(cookie));
    response.cookies.set(COOKIE_LINEA, linea, { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 30 });
  }
  if (pathname === "/kids") {
    return redirectTo(request, response, "/reservar");
  }

  if (pathname.startsWith("/mis-horas") && !user) {
    return redirectTo(request, response, "/login");
  }

  if (pathname.startsWith("/admin") || pathname.startsWith("/api/google")) {
    response.headers.set("Cache-Control", "private, no-store, max-age=0");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    response.headers.set("Referrer-Policy", "no-referrer");
    if (!user) {
      return redirectTo(request, response, "/login");
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("rol")
      .eq("id", user.id)
      .single();

    if (profile?.rol !== "admin") {
      return redirectTo(request, response, "/");
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
