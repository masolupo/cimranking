import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ImpostorRoomView } from "@/components/impostor-room";
import { requireProfile } from "@/lib/auth";
import { getPlayerCards } from "@/lib/data";
import { fetchImpostorSnapshot } from "@/lib/impostor";

export const metadata: Metadata = { title: "L'impostore" };

export default async function ImpostorRoomPage({ params }: PageProps<"/impostore/[id]">) {
  const { id } = await params;
  const { supabase, profile } = await requireProfile();
  const [snapshot, players] = await Promise.all([fetchImpostorSnapshot(supabase, id), getPlayerCards(supabase)]);
  if (!snapshot) notFound();

  return (
    <div className="mx-auto max-w-xl">
      <ImpostorRoomView roomId={id} initial={snapshot} players={players} currentUserId={profile.id} />
    </div>
  );
}
