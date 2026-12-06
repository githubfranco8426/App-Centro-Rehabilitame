import { cookies } from "next/headers";
import { COOKIE_LINEA, type Linea } from "./linea-base";

export * from "./linea-base";

export async function obtenerLinea(): Promise<Linea> {
  const valor = (await cookies()).get(COOKIE_LINEA)?.value;
  return valor === "kids" ? "kids" : "adultos";
}
