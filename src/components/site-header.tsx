import Link from "next/link";
import Image from "next/image";
import { createClient } from "@/lib/supabase/server";
import { logout } from "@/lib/auth/actions";
import { Button } from "@/components/ui/button";
import { MARCA, obtenerLinea } from "@/lib/linea";

export async function SiteHeader() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const linea = await obtenerLinea();

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b bg-white px-4 py-3 sm:px-6 dark:bg-background">
      {linea === "kids" ? (
        <a href={MARCA.kids.sitio} aria-label="Rehabilítame Kids — volver al sitio" className="flex items-center">
          <Image src="/marca-kids.webp" alt="Rehabilítame Kids" width={620} height={112} className="h-9 w-auto" priority />
        </a>
      ) : (
        <Link href="/" aria-label="Rehabilitame — inicio" className="flex items-center gap-2 font-heading text-lg font-semibold tracking-tight text-[#12304A] dark:text-foreground">
          <Image
            src="/logo-rehabilitame.webp"
            alt=""
            width={66}
            height={44}
            className="h-11 w-[66px] rounded-lg bg-white object-contain"
            priority
          />
          Rehabilitame
        </Link>
      )}
      <nav aria-label="Tu cuenta" className="flex items-center gap-3 text-xs sm:text-sm">
        {user ? (
          <>
            <Link href="/mis-horas" className="hover:underline">
              Mis horas
            </Link>
            <form action={logout}>
              <Button type="submit" variant="outline" size="sm">
                Cerrar sesión
              </Button>
            </form>
          </>
        ) : (
          <>
            <Link href="/login" className="hover:underline">
              Iniciar sesión
            </Link>
            <Link href="/registro" className="hover:underline">
              Registrarse
            </Link>
          </>
        )}
      </nav>
    </header>
  );
}
