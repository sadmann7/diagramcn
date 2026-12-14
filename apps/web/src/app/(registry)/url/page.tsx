import type { Metadata } from "next";

import { redirect } from "next/navigation";

import { getParam, type PageSearchParams } from "@/lib/search-params";

import { getItem, ItemView } from "../components/item-view";

interface UrlItemPageProps {
  searchParams: PageSearchParams<"q" | "style">;
}

export async function generateMetadata({
  searchParams,
}: UrlItemPageProps): Promise<Metadata> {
  const q = getParam((await searchParams).q);
  if (!q) return {};
  const { specifier, item } = await getItem(q);
  return {
    title: item?.name ?? specifier,
    description: item?.description,
    robots: { index: false },
  };
}

/** The item page for items known only by URL: `/url?q=<item url>`. */
export default async function UrlItemPage({ searchParams }: UrlItemPageProps) {
  const params = await searchParams;
  const q = getParam(params.q);
  const style = getParam(params.style);
  if (!q) redirect("/");
  return <ItemView input={q} style={style} />;
}
