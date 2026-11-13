import { createFileRoute } from "@tanstack/react-router";
import { LocalAuthPanel } from "@/components/LocalAuthPanel";

export const Route = createFileRoute("/auth")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Sign In — Posture Assessment Portal" },
      {
        name: "description",
        content:
          "Secure local clinician sign in for the Posture Assessment physiotherapy assessment system.",
      },
      { property: "og:title", content: "Sign In — Posture Assessment Portal" },
      {
        property: "og:description",
        content: "Secure local clinician sign in for the Posture Assessment portal.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthPage,
});

/** Local desktop authentication is the only authentication path. */
function AuthPage() {
  return <LocalAuthPanel />;
}
