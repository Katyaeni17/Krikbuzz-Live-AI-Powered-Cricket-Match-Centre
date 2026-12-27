import "./globals.css";
import type { Metadata } from "next";
import { Shell } from "../components/Shell";
export const metadata: Metadata = { title: "Krikbuzz Live · Match Centre", description: "The live cricket match centre for every fan." };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body><Shell>{children}</Shell></body></html>; }
