import { forwardRef, useCallback, useState } from "react";
import { type VariantProps } from "class-variance-authority";
import { Loader2, LogIn, LogOut } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useAuthActions } from "@convex-dev/auth/react";
import { useConvexAuth } from "convex/react";
import { Button, buttonVariants } from "@/components/ui/button.tsx";
import { buildAuthUrl } from "@/lib/auth-helpers.ts";

export interface SignInButtonProps
  extends
    Omit<React.ComponentProps<"button">, "onClick">,
    VariantProps<typeof buttonVariants> {
  onClick?: (event: React.MouseEvent<HTMLButtonElement>) => void;
  showIcon?: boolean;
  signInText?: string;
  signOutText?: string;
  loadingText?: string;
  authMode?: "signIn" | "signUp";
  redirectTo?: string;
  asChild?: boolean;
}

export const SignInButton = forwardRef<HTMLButtonElement, SignInButtonProps>(
  (
    {
      onClick,
      disabled,
      showIcon = true,
      signInText = "Sign In",
      signOutText = "Sign Out",
      loadingText,
      authMode = "signIn",
      redirectTo,
      className,
      variant,
      size,
      asChild = false,
      ...props
    },
    ref,
  ) => {
    const { isAuthenticated, isLoading } = useConvexAuth();
    const { signOut } = useAuthActions();
    const navigate = useNavigate();
    const location = useLocation();
    const [submitting, setSubmitting] = useState(false);

    const handleClick = useCallback(
      async (event: React.MouseEvent<HTMLButtonElement>) => {
        onClick?.(event);
        if (event.defaultPrevented) return;

        if (isAuthenticated) {
          try {
            setSubmitting(true);
            await signOut();
            if (
              typeof window !== "undefined" &&
              window.location.pathname.startsWith("/w/")
            ) {
              window.location.assign("/");
            }
          } catch (err) {
            console.error("Sign out error:", err);
            toast.error("Could not sign out");
          } finally {
            setSubmitting(false);
          }
          return;
        }

        const currentTarget =
          redirectTo ?? `${location.pathname}${location.search}`;
        const targetUrl = buildAuthUrl(
          authMode === "signUp" ? "/signup" : "/login",
          {
            redirect: currentTarget !== "/" ? currentTarget : undefined,
          },
        );
        navigate(targetUrl);
      },
      [
        authMode,
        isAuthenticated,
        location.pathname,
        location.search,
        navigate,
        onClick,
        redirectTo,
        signOut,
      ],
    );

    const busy = isLoading || submitting;
    const isDisabled = disabled || busy;
    const defaultLoadingText = isAuthenticated
      ? "Signing Out..."
      : "Loading...";
    const currentLoadingText = loadingText || defaultLoadingText;
    const buttonText = busy
      ? currentLoadingText
      : isAuthenticated
        ? signOutText
        : signInText;

    const icon = busy ? (
      <Loader2 className="size-4 animate-spin" />
    ) : isAuthenticated ? (
      <LogOut className="size-4" />
    ) : (
      <LogIn className="size-4" />
    );

    return (
      <Button
        ref={ref}
        onClick={(e) => void handleClick(e)}
        disabled={isDisabled}
        variant={variant}
        size={size}
        className={className}
        asChild={asChild}
        aria-label={
          isAuthenticated
            ? "Sign out of your account"
            : authMode === "signUp"
              ? "Create a new account"
              : "Sign in to your account"
        }
        {...props}
      >
        {showIcon && icon}
        {buttonText}
      </Button>
    );
  },
);

SignInButton.displayName = "SignInButton";
