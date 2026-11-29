"use client";

import Image from "next/image";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { XIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Avvolge un avatar: toccandolo si apre la foto a schermo intero.
 * Senza foto (solo iniziali) mostra l'avatar e basta.
 */
export function AvatarLightbox({
  src,
  name,
  className,
  children,
}: {
  src: string | null;
  name: string;
  className?: string;
  children: React.ReactNode;
}) {
  if (!src) return <div className={className}>{children}</div>;

  return (
    <DialogPrimitive.Root>
      <DialogPrimitive.Trigger
        className={cn("cursor-zoom-in rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring", className)}
        aria-label={`Foto di ${name} a schermo intero`}
      >
        {children}
      </DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-black/90 duration-150 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
        <DialogPrimitive.Popup className="fixed inset-0 z-50 flex flex-col outline-none duration-150 data-open:animate-in data-open:zoom-in-95 data-closed:animate-out data-closed:zoom-out-95">
          <div className="flex items-center justify-between gap-4 px-4 py-3 text-white">
            <DialogPrimitive.Title className="truncate font-heading text-lg font-semibold">{name}</DialogPrimitive.Title>
            <DialogPrimitive.Close
              className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20"
              aria-label="Chiudi"
            >
              <XIcon className="size-5" />
            </DialogPrimitive.Close>
          </div>
          <DialogPrimitive.Close className="relative flex-1 cursor-zoom-out" aria-label="Chiudi" tabIndex={-1}>
            <Image src={src} alt={`Foto di ${name}`} fill sizes="100vw" className="object-contain p-4" />
          </DialogPrimitive.Close>
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
