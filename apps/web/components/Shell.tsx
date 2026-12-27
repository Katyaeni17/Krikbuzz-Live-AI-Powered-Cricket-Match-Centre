"use client";
import Link from "next/link";
import { clearSession, useSession } from "../lib/session";
export function Shell({ children }: { children: React.ReactNode }) {
  const { user, mode } = useSession();
  const name = user?.name || "";
  function logout() { clearSession(); location.href = "/"; }
  return <><header className="sticky top-0 z-20 border-b border-white/10 bg-ink/90 backdrop-blur"><div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4"><Link href="/" className="flex items-center gap-2 font-black tracking-tight"><span className="grid h-8 w-8 place-items-center rounded-lg bg-pitch text-ink">K</span><span>KRIK<span className="text-pitch">BUZZ</span></span><span className="ml-1 rounded-full border border-white/10 px-2 py-0.5 text-[9px] font-bold tracking-widest text-muted">LIVE</span></Link><nav className="hidden items-center gap-7 text-sm text-muted md:flex"><Link href="/match/demo">Live match</Link><Link href="/predictions">Predictions</Link><Link href="/leaderboard">Leaderboard</Link><Link href="/chat">Fan chat</Link><Link href="/ask">Ask the match</Link></nav><div className="flex items-center gap-3">{name ? <><span className="hidden text-sm text-muted sm:inline">{name}</span><button onClick={logout} className="rounded-lg border border-white/10 px-3 py-2 text-xs">Log out</button></> : <><Link href="/login" className="text-sm text-muted">Log in</Link><Link href="/signup" className="rounded-lg bg-pitch px-4 py-2 text-sm font-bold text-ink">Join free</Link></>}</div></div></header><MobileNav/>{mode === "local-demo" && <div className="border-b border-amber-300/20 bg-amber-300/10 px-5 py-2 text-center text-xs text-amber-200">Local demo mode · Accounts and predictions are stored on this computer.</div>}<main className="min-h-[calc(100vh-70px)]">{children}</main><footer className="border-t border-white/10 py-6 text-center text-xs text-muted">A better seat for every cricket fan · Krikbuzz Live</footer></>;
}

function MobileNav() {
  const links = [
    ["/match/demo", "Live match"], ["/predictions", "Predictions"],
    ["/leaderboard", "Leaderboard"], ["/chat", "Fan chat"], ["/ask", "Ask the match"]
  ];
  return <nav aria-label="Match navigation" className="flex gap-5 overflow-x-auto border-b border-white/10 px-5 py-3 text-sm text-muted md:hidden">
    {links.map(([href, label]) => <Link key={href} href={href} className="whitespace-nowrap hover:text-pitch">{label}</Link>)}
  </nav>;
}
