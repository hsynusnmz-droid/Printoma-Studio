import type { Metadata } from "next";
import { Inter, Roboto, Open_Sans, Montserrat, Oswald, Pacifico, Playfair_Display, Bebas_Neue } from "next/font/google";
import "./globals.css";
import AuthListener from "@/components/AuthListener";
import { FontLoader } from "@/components/FontLoader";

// ============================================================================
// GOOGLE FONTS FOR FABRIC.JS TEXT EDITING
// ============================================================================

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const roboto = Roboto({
  variable: "--font-roboto",
  weight: ["400", "500", "700"],
  subsets: ["latin"],
  display: "swap",
});

const openSans = Open_Sans({
  variable: "--font-open-sans",
  subsets: ["latin"],
  display: "swap",
});

const montserrat = Montserrat({
  variable: "--font-montserrat",
  subsets: ["latin"],
  display: "swap",
});

const oswald = Oswald({
  variable: "--font-oswald",
  subsets: ["latin"],
  display: "swap",
});

const pacifico = Pacifico({
  variable: "--font-pacifico",
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});

const playfairDisplay = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  display: "swap",
});

const bebasNeue = Bebas_Neue({
  variable: "--font-bebas",
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Printoma Studio",
  description: "Create custom t-shirt designs",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr">
      <body
        className={`${inter.variable} ${roboto.variable} ${openSans.variable} ${montserrat.variable} ${oswald.variable} ${pacifico.variable} ${playfairDisplay.variable} ${bebasNeue.variable} antialiased font-sans`}
      >
        <div className="fixed inset-0 pointer-events-none z-50">
          <AuthListener />
        </div>
        <FontLoader />
        {children}
      </body>
    </html>
  );
}
