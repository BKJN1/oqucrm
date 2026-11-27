"use client";

import { useState } from "react";
import { CheckIcon, ChevronsUpDownIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type ContactOption = { id: string; full_name: string; phone: string | null };

/** Searchable contact picker (Popover + cmdk). Search matches name and phone. */
export function ContactCombobox({
  contacts,
  value,
  onChange,
  placeholder,
  searchPlaceholder,
  emptyText,
  disabled,
}: {
  contacts: ContactOption[];
  value: string;
  onChange: (id: string) => void;
  placeholder: string;
  searchPlaceholder: string;
  emptyText: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const selected = contacts.find((c) => c.id === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={<Button type="button" variant="outline" disabled={disabled} className="w-full justify-between font-normal" />}
      >
        <span className={cn("truncate", !selected && "text-muted-foreground")}>{selected ? selected.full_name : placeholder}</span>
        <ChevronsUpDownIcon className="size-4 opacity-50" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--anchor-width) min-w-64 p-0">
        <Command>
          <CommandInput placeholder={searchPlaceholder} />
          <CommandList>
            <CommandEmpty>{emptyText}</CommandEmpty>
            {contacts.map((c) => (
              <CommandItem
                key={c.id}
                value={`${c.full_name} ${c.phone ?? ""}`}
                onSelect={() => {
                  onChange(c.id);
                  setOpen(false);
                }}
              >
                <span className="truncate">{c.full_name}</span>
                {c.phone && <span className="ml-auto text-xs text-muted-foreground">{c.phone}</span>}
                {c.id === value && <CheckIcon className="size-4" />}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
