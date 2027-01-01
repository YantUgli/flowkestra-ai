import { Link } from "react-router-dom";
import { Authenticated, Unauthenticated } from "convex/react";
import { Button } from "@/components/ui/button.tsx";
import { SignInButton } from "@/components/ui/signin.tsx";
import BrandMark from "@/components/brand-mark.tsx";
import ThemeToggle from "@/components/theme-toggle.tsx";

export default function SiteHeader() {
  return (
    <header className="relative mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
      <Link to="/" aria-label="Home">
        <BrandMark />
      </Link>
      <nav aria-label="Primary" className="flex items-center gap-2.5 text-sm">
        <Link
          to="/pricing"
          className="cursor-pointer px-2 text-muted-foreground hover:text-foreground"
        >
          Pricing
        </Link>
        <ThemeToggle />
        <Unauthenticated>
          <Button asChild variant="ghost" size="sm">
            <Link to="/login">Sign In</Link>
          </Button>
          <Button asChild size="sm">
            <Link to="/signup">Start Free Trial</Link>
          </Button>
        </Unauthenticated>
        <Authenticated>
          <Button asChild variant="ghost" size="sm">
            <Link to="/">Workspaces</Link>
          </Button>
          <SignInButton size="sm" variant="outline" />
        </Authenticated>
      </nav>
    </header>
  );
}
