import type { Metadata } from "next";
import Link from "next/link";
import { ImpostorGame } from "@/components/impostor-game";
import { PageHeader } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { requireProfile } from "@/lib/auth";
import { getActivePlayerCards } from "@/lib/data";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "L'impostore" };

export default async function ImpostorePage() {
  const { supabase, profile } = await requireProfile();
  const players = await getActivePlayerCards(supabase);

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
      <ImpostorGame players={players} currentUserId={profile.id} />
    </div>
  );
}
