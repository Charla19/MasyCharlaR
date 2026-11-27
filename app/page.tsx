import { cookies, headers } from "next/headers";
import { unstable_cache } from "next/cache";
import Home from "./home-client";
import { prisma } from "../lib/db";

export const dynamic = "force-dynamic";

const getPublishedContent = unstable_cache(async () => Promise.all([
  prisma.project.findMany({
    where: { published: true },
    orderBy: [{ position: "asc" }, { featured: "desc" }, { createdAt: "asc" }, { id: "asc" }],
    select: { title: true, titleEn: true, summary: true, summaryEn: true, stack: true, outcome: true, outcomeEn: true, href: true, featured: true },
  }),
  prisma.portfolioEntry.findMany({
    where: { published: true },
    orderBy: [{ kind: "asc" }, { position: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    select: { kind: true, title: true, titleEn: true, subtitle: true, subtitleEn: true, description: true, descriptionEn: true, organization: true, period: true, location: true, tags: true, tagsEn: true, metric: true, metricEn: true, href: true },
  }),
]), ["published-portfolio-content"], { tags: ["portfolio-content"], revalidate: 3600 });

export default async function Page() {
  const [cookieStore, requestHeaders] = await Promise.all([cookies(), headers()]);
  const savedLanguage = cookieStore.get("portfolio-language")?.value;
  const browserLanguage = requestHeaders.get("accept-language")?.split(",")[0]?.toLowerCase() ?? "";
  const initialLanguage = savedLanguage === "fr" || savedLanguage === "en"
    ? savedLanguage
    : browserLanguage.startsWith("fr") ? "fr" : "en";

  let initialProjects: Awaited<ReturnType<typeof getPublishedContent>>[0] = [];
  let initialEntries: Awaited<ReturnType<typeof getPublishedContent>>[1] = [];
  let contentUnavailable = false;
  try {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      [initialProjects, initialEntries] = await Promise.race([
        getPublishedContent(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("Portfolio database timed out")), 5000);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  } catch (error) {
    console.error("Portfolio content is temporarily unavailable", error);
    contentUnavailable = true;
    const { entries } = require("../prisma/seed.cjs");
    initialEntries = entries;
  }

  return <Home initialLanguage={initialLanguage} initialProjects={initialProjects} initialEntries={initialEntries} contentUnavailable={contentUnavailable} />;
}
