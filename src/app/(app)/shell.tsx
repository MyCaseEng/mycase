"use client";
import { useState } from "react";
import { LogoMark, Wordmark } from "@/components/logo";
import Nav from "./nav";
import SupportButton from "@/components/support";
import AccountSwitcher from "@/components/account-switcher";
import ModeSwitch from "@/components/mode-switch";
import type { Mode } from "@/lib/office-cookie";

// Wide screens: letterhead, then a top bar with the pages laid out horizontally (it stays on screen when scrolling).
// Narrower screens: the same bar with a ☰ button that opens the pages as a side menu.
export default function Shell({
  officeName,
  user,
  signOut,
  bell,
  letterhead,
  theme,
  owner,
  offices,
  officeId,
  canCreateOffice,
  activities,
  mode,
  children,
}: {
  activities: Mode[];
  mode: Mode;
  owner: boolean;
  theme: React.CSSProperties;
  letterhead: React.ReactNode;
  bell: React.ReactNode;
  officeName: string;
  user: { id: string; name: string; role: string; email: string };
  offices: { id: string; name: string }[];
  officeId: string;
  canCreateOffice: boolean;
  signOut: () => Promise<void>;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const logo = (
    <div className="flex shrink-0 flex-col items-center gap-1" title={officeName}>
      {/* used in the side menu; the letterhead above carries the logo on every page */}
      <LogoMark size={34} badge badgeColor="var(--brand)" />
      <Wordmark width={100} className="block text-[#141414]" />
    </div>
  );
  return (
    <div className="flex min-h-dvh flex-col" style={theme}>
      {letterhead}
      <header className="sticky top-0 z-30 border-b border-line bg-white">
        <div className="mx-auto flex max-w-[1680px] items-center gap-4 px-4 lg:px-8">
          <button onClick={() => setOpen(true)} aria-label="القائمة" className="my-2 rounded-lg border border-line px-2.5 py-1 text-lg min-[1600px]:hidden">
            ☰
          </button>
          <div className="hidden min-w-0 flex-1 justify-center min-[1600px]:flex">
            <Nav horizontal owner={owner} mode={mode} activities={activities} />
          </div>
          <div className="ms-auto flex shrink-0 items-center gap-2 min-[1600px]:ms-0">
            {activities.length > 1 && <ModeSwitch mode={mode} />}
            <SupportButton />
            {bell}
            <AccountSwitcher user={user} offices={offices} officeId={officeId} canCreateOffice={canCreateOffice} signOut={signOut} />
          </div>
        </div>
      </header>
      {open && (
        <div className="fixed inset-0 z-40 min-[1600px]:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-black/30" />
          <aside className="absolute inset-y-0 right-0 flex w-64 flex-col gap-5 bg-white p-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
            {logo}
            <Nav onNavigate={() => setOpen(false)} owner={owner} mode={mode} activities={activities} />
            <div className="mt-auto border-t border-line pt-3 text-sm">
              <div className="font-semibold">{user.name}</div>
              <div className="text-xs text-muted">{user.role}</div>
              <form action={signOut}>
                <button className="mt-2 text-xs text-muted hover:text-red-700">تسجيل الخروج</button>
              </form>
            </div>
          </aside>
        </div>
      )}
      <main className="flex-1 px-4 py-5 md:px-8 md:py-8">
        {/* one content width for every page, lined up with the top bar */}
        <div className="mx-auto w-full max-w-[1500px]">{children}</div>
      </main>
    </div>
  );
}
