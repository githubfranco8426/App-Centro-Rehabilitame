import type { Metadata } from "next";
import { Geist, Geist_Mono, Manrope, Nunito } from "next/font/google";
import { ClinicalSafeAnalytics } from "@/components/clinical-safe-analytics";
import { SiteHeader } from "@/components/site-header";
import { ConditionalHeader } from "@/components/conditional-header";
import { obtenerLinea } from "@/lib/linea";
import "./globals.css";

const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const nunito = Nunito({
  variable: "--font-nunito",
  subsets: ["latin"],
});

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Rehabilitame — Agenda tu atención",
  description: "Reserva tu atención de Kinesiología o Fonoaudiología en consulta, o solicita una evaluación domiciliaria en Iquique y Alto Hospicio.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const linea = await obtenerLinea();
  return (
    <html
      lang="es"
      data-scroll-behavior="smooth"
      className={`${geistSans.variable} ${geistMono.variable} ${manrope.variable} ${nunito.variable} h-full antialiased`}
    >
      <body data-linea={linea} className="min-h-full flex flex-col">
        <ConditionalHeader>
          <SiteHeader />
        </ConditionalHeader>
        {children}
      </body>
      {GA_MEASUREMENT_ID && <ClinicalSafeAnalytics id={GA_MEASUREMENT_ID} />}
    </html>
  );
}
