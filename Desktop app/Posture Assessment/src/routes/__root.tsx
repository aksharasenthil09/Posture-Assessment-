import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  useNavigate,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { LogOut } from "lucide-react";

import appCss from "../styles.css?url";
import { CaseProvider } from "../lib/case-store";
import { LocalAuthProvider, useLocalAuth } from "../lib/local-auth-session";

import {
  TransitionProvider,
  useTransitionState,
  transitionCopy,
  REPORT_STATUS_MESSAGES,
} from "../lib/transition-store";
import { ProcessingOverlay } from "@/components/ProcessingOverlay";
import { Toaster } from "@/components/ui/sonner";


import { clearCloudCaseRegistry } from "@/lib/cloudCases";
import { clearEditSession } from "@/lib/cloudEditSession";
import { clearAllPendingValidations } from "@/lib/pendingValidation";
import {
  purgeLegacyCaseStorage,
  clearAssessmentBrowserState,
} from "@/lib/browserStorageHygiene";
import { useCase } from "../lib/case-store";



function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-primary">404</h1>
        <h2 className="mt-4 text-xl font-semibold">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold">This page didn't load</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong. You can try again or return home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Posture Assessment" },
      {
        name: "description",
        content:
          "AI-Assisted Physiotherapy Assessment System for posture analysis and clinical validation.",
      },
      { property: "og:title", content: "Posture Assessment" },
      {
        property: "og:description",
        content:
          "AI-Assisted Physiotherapy Assessment System for posture analysis and clinical validation.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://posture-assessment.onrender.com/" },
      { property: "og:image", content: "https://posture-assessment.onrender.com/og-image.png" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Posture Assessment" },
      { name: "twitter:description", content: "AI-Assisted Physiotherapy Assessment System for posture analysis and clinical validation." },
      { name: "twitter:image", content: "https://posture-assessment.onrender.com/og-image.png" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.png", type: "image/png" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function Header() {
  const linkCls =
    "px-3 py-2 text-sm font-medium text-heading rounded-md hover:text-primary hover:bg-accent/60 transition-colors";
  const activeCls = "text-primary bg-muted";
  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-3">
          <img
            src={"/posture-logo.png"}
            alt="Posture Assessment logo"
            className="h-14 w-14 object-contain"
          />
          <div className="flex flex-col leading-tight">
            <span className="text-sm font-semibold text-heading">Posture Assessment</span>
            <span className="text-[11px] text-muted-foreground">Physiotherapy Assessment System</span>
          </div>
        </Link>
        <nav className="flex items-center gap-1">
          <Link to="/" className={linkCls} activeProps={{ className: `${linkCls} ${activeCls}` }} activeOptions={{ exact: true }}>
            Home
          </Link>
          <Link to="/saved-cases" className={linkCls} activeProps={{ className: `${linkCls} ${activeCls}` }}>
            Saved Cases
          </Link>
          <Link to="/about" className={linkCls} activeProps={{ className: `${linkCls} ${activeCls}` }}>
            About
          </Link>
          <SignOutButton />
        </nav>
      </div>
    </header>
  );
}

function SignOutButton() {
  const navigate = useNavigate();
  const local = useLocalAuth();
  const { reset } = useCase();
  const authed = local.signedIn;
  if (!authed) return null;
  return (
    <button
      type="button"
      onClick={() => {
        clearCloudCaseRegistry();
        clearEditSession();
        // Nothing pending may survive a sign-out.
        clearAllPendingValidations();
        local.signOut();
        // Only after the sign-out completes: drop every assessment-scoped
        // browser value and the in-memory case (photographs included).
        clearAssessmentBrowserState();
        reset();
        navigate({ to: "/auth", replace: true });
      }}
      className="ml-1 inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-primary"
    >
      <LogOut className="h-4 w-4" />
      Sign Out
    </button>
  );
}


function Footer() {
  return (
    <footer className="border-t bg-muted/40">
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <p className="text-center text-xs text-muted-foreground">
          For professional software evaluation and research only. Not a diagnostic tool.
        </p>
      </div>
    </footer>
  );
}

const PUBLIC_PATHS = ["/auth"];

/** Gates the entire portal: only the authentication screens are public. */
function AuthGate({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const local = useLocalAuth();
  const authed = local.signedIn;
  const loading = local.loading;
  const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));

  useEffect(() => {
    if (!loading && !authed && !isPublic) {
      navigate({ to: "/auth", replace: true });
      return;
    }
    // An active in-memory session must never land back on the sign-in screen.
    if (!loading && authed && pathname.startsWith("/auth")) {
      navigate({ to: "/", replace: true });
    }
  }, [loading, authed, isPublic, pathname, navigate]);

  if (isPublic) return <>{children}</>;

  if (loading || !authed) {

    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <p className="text-sm text-muted-foreground">Checking your session…</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header />
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  );
}

function TransitionOverlay() {
  const { phase, busy, error, dismissError } = useTransitionState();
  const copy = transitionCopy(phase);
  const isReport = phase === "preparing_report";
  return (
    <>
      <ProcessingOverlay
        open={busy}
        title={copy.title}
        subtitle={copy.subtitle}
        variant={isReport ? "report" : "spinner"}
        messages={isReport ? REPORT_STATUS_MESSAGES : undefined}
      />
      {error && !busy && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label={error.title}
          className="fixed inset-0 z-[110] flex items-center justify-center bg-foreground/40 px-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-2xl border border-destructive/30 bg-card p-6 shadow-2xl">
            <h2 className="text-base font-bold text-destructive">{error.title}</h2>
            <p className="mt-2 text-sm text-heading">{error.message}</p>
            <div className="mt-5 flex justify-end gap-2">
              {error.retry && (
                <button
                  type="button"
                  onClick={() => {
                    const retry = error.retry;
                    dismissError();
                    retry?.();
                  }}
                  className="rounded-md border border-border px-4 py-2 text-sm font-medium text-heading hover:bg-accent/60"
                >
                  Retry
                </button>
              )}
              <button
                type="button"
                autoFocus
                onClick={dismissError}
                className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}


function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      <LocalAuthProvider>
        <CaseProvider>

          <TransitionProvider>
            <AuthGate>
              <Outlet />
            </AuthGate>
            <TransitionOverlay />
            <Toaster />
          </TransitionProvider>

        </CaseProvider>
      </LocalAuthProvider>

    </QueryClientProvider>
  );
}


