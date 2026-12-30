import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { signOut } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Account sospeso" };

export default async function SospesoPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("banned").eq("id", userId).single();
  if (!profile?.banned) redirect("/");

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-12">
      <h1 className="font-heading text-3xl font-bold tracking-tight">Account sospeso</h1>
      <form action={signOut}>
        <Button size="lg" variant="outline">
          Esci
        </Button>
      </form>
    </main>
  );
}
