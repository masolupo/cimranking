"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { makeOffer } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Offerta d'acquisto per un oggetto esclusivo che ha già un proprietario. */
export function OfferForm({
  itemId,
  minAmount,
  maxAmount,
}: {
  itemId: string;
  minAmount: number;
  maxAmount: number;
}) {
  const [amount, setAmount] = useState(String(minAmount));
  const [pending, startTransition] = useTransition();
  const value = Number.parseInt(amount, 10);
  const valid = Number.isInteger(value) && value >= minAmount && value <= maxAmount;

  return (
    <form
      className="flex gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        startTransition(async () => {
          const res = await makeOffer(itemId, value);
          if (res?.error) toast.error(res.error);
          else if (res?.success) toast.success(res.success);
        });
      }}
    >
      <Input
        type="number"
        inputMode="numeric"
        min={minAmount}
        max={maxAmount}
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        aria-label="Importo dell'offerta in monete"
        className="min-w-0 flex-1"
      />
      <Button type="submit" disabled={pending || !valid}>
        Offri
      </Button>
    </form>
  );
}
