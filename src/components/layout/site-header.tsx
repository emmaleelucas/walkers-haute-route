import Link from "next/link";
import { UnitsToggle } from "@/components/units/units-toggle";
import { PAGES } from "@/lib/paths";

// Full width: the title flush left, in the page's light display type (as "Day 5" and the trip's title), the units
// switch flush right.
export function SiteHeader({ title }: { title: string }) {
  return (
    <header className="border-b bg-background">
      <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6">
        <Link href={PAGES.explore} className="truncate font-sans text-xl font-light tracking-[-0.03em] sm:text-2xl">
          {title}
        </Link>
        <UnitsToggle />
      </div>
    </header>
  );
}
