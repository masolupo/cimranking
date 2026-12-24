"use client";

import { useSyncExternalStore } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";

type InstallPromptEvent = Event & { prompt: () => Promise<unknown> };

let promptEvent: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function setPromptEvent(event: InstallPromptEvent | null) {
  promptEvent = event;
  listeners.forEach((l) => l());
}

// A livello di modulo: l'evento può arrivare prima che il menu sia montato.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    setPromptEvent(e as InstallPromptEvent);
  });
  window.addEventListener("appinstalled", () => setPromptEvent(null));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// iOS non ha un prompt di installazione: si passa dal menu Condividi.
function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

function installMode() {
  if (window.matchMedia("(display-mode: standalone)").matches) return null;
  if (promptEvent) return "prompt";
  return isIos() ? "ios" : null;
}

export function InstallAppItem() {
  const mode = useSyncExternalStore(subscribe, installMode, () => null);
  if (!mode) return null;

  async function install() {
    if (!promptEvent) {
      toast("Condividi → Aggiungi alla schermata Home");
      return;
    }
    await promptEvent.prompt();
    // il prompt si può usare una volta sola
    setPromptEvent(null);
  }

  return (
    <DropdownMenuItem onClick={install}>
      <Download /> Crea collegamento
    </DropdownMenuItem>
  );
}
