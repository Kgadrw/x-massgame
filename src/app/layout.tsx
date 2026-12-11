import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "HomeHelp Holiday Spin & Win",
  description:
    "Holiday Spin & Win with HomeHelp. Enter your details, spin the wheel, and stand a chance to win free coffee or snacks.",
  openGraph: {
    title: "HomeHelp Holiday Spin & Win",
    description:
      "Scan, register, spin — and win free coffee or snacks from HomeHelp this holiday season.",
    type: "website",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0b1c3a",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Great+Vibes&family=Google+Sans:GRAD,opsz,wght@0,17..18,400..700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-full antialiased google-sans">{children}</body>
    </html>
  );
}
