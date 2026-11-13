import { createFileRoute } from "@tanstack/react-router";
import { NewCasePage } from "./new-case";

export const Route = createFileRoute("/automatic-assessment")({
  head: () => ({
    meta: [
      { title: "Automatic Posture Assessment — Posture Assessment Portal" },
      {
        name: "description",
        content:
          "AI-assisted Front and Side view posture assessment: upload photographs, run automatic landmark detection, review placement and validate measurements.",
      },
      {
        property: "og:title",
        content: "Automatic Posture Assessment — Posture Assessment Portal",
      },
      {
        property: "og:description",
        content:
          "Front and Side view posture analysis with automatic landmark detection and expert correction.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <NewCasePage module="automatic" />,
});
