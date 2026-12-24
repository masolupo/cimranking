import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { ImpostorSetup } from "@/components/impostor-setup";
import { PageHeader, SectionTitle } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { requireProfile } from "@/lib/auth";
import { getPlayerCards } from "@/lib/data";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "L'impostore" };

export default async function ImpostorePage() {
  const { supabase, profile } = await requireProfile();
  const [players, { data: active }] = await Promise.all([
    getPlayerCards(supabase),
    supabase
      .from("impostor_rooms")
      .select("id, created_at")
      .neq("status", "done")
      .order("created_at", { ascending: false }),
  ]);

  return (
    <div className="mx-auto max-w-xl">
      <PageHeader
        title="L'impostore"
        action={
          <Link href="/giochi/impostore" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-10 px-4")}>
            Classifica
          </Link>
        }
      />
      {active && active.length > 0 && (
        <section className="mb-8">
          <SectionTitle>In corso</SectionTitle>
          <ul className="grid gap-2">
            {active.map((r) => (
              <li key={r.id}>
                <Link
                  href={`/impostore/${r.id}`}
                  className="flex min-h-12 items-center justify-between rounded-xl border bg-card px-4 font-medium hover:bg-muted"
                >
                  {new Date(r.created_at).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}
                  <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <SectionTitle>Nuova partita</SectionTitle>
      <ImpostorSetup players={players} currentUserId={profile.id} />
    </div>
  );
}
