import Link from "next/link";
import type { Linea } from "@/lib/linea-base";

/** Enlace para pasar de la agenda de adultos a la infantil y viceversa. */
export function CambiarLinea({ linea }: { linea: Linea }) {
  return linea === "kids" ? (
    <p className="text-sm text-muted-foreground">
      ¿Buscas atención para un adulto?{" "}
      <Link href="/reservar?linea=adultos" className="font-semibold text-primary underline underline-offset-2">
        Ver agenda de adultos
      </Link>
    </p>
  ) : (
    <p className="text-sm text-muted-foreground">
      ¿Es para un niño o niña de 0 a 3 años?{" "}
      <Link href="/reservar?linea=kids" className="font-semibold text-primary underline underline-offset-2">
        Ver agenda Rehabilítame Kids
      </Link>
    </p>
  );
}
