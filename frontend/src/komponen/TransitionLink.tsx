"use client";

import Link, { type LinkProps } from "next/link";
import { useRouter } from "next/navigation";
import type { AnchorHTMLAttributes, MouseEvent, ReactNode } from "react";

type TransitionLinkProps = LinkProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof LinkProps> & {
    children: ReactNode;
  };

/**
 * Prefetch-enabled Link that uses the native View Transitions API when available
 * and respects prefers-reduced-motion, keeping keyboard modifiers untouched.
 */
export function TransitionLink({
  href,
  onClick,
  prefetch = true,
  children,
  ...props
}: TransitionLinkProps) {
  const router = useRouter();

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }

    const target = typeof href === "string" ? href : href.pathname ?? "";
    if (!target || target.startsWith("http") || target.startsWith("#")) return;

    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { finished: Promise<void> };
    };

    if (reduceMotion || typeof doc.startViewTransition !== "function") {
      return;
    }

    event.preventDefault();
    try {
      const transition = doc.startViewTransition(() => {
        router.push(target);
      });
      transition.finished.finally(() => {
        const heading = document.querySelector<HTMLElement>("main h1, #main-content");
        heading?.focus({ preventScroll: true });
      });
    } catch {
      router.push(target);
    }
  }

  return (
    <Link href={href} prefetch={prefetch} onClick={handleClick} {...props}>
      {children}
    </Link>
  );
}
