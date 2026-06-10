import { Suspense } from "react";
import { BuyerFlow } from "@/components/buyer/buyer-flow";

export const metadata = {
  title: "Claim — Dibs",
  description: "Claim your unit. Exactly-once allocation, globally.",
};

export default async function DropPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ id?: string }>;
}) {
  const { slug } = await params;
  const { id } = await searchParams;

  return (
    <main className="min-h-dvh px-4 py-10 md:py-16">
      <Suspense fallback={null}>
        <BuyerFlow slug={slug} dropId={id ?? null} />
      </Suspense>
    </main>
  );
}
