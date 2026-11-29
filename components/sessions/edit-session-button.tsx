"use client";

import { Button } from "@/components/ui/button";
import type { UserOption } from "@/lib/data/users";
import { Pencil } from "lucide-react";
import { useState } from "react";
import {
  RescheduleSessionDialog,
  type RescheduleSessionDefaults,
} from "./reschedule-session-dialog";

/** "Modifica" on the session details: date, duration, meeting link, panel. */
export function EditSessionButton({
  session,
  users,
}: {
  session: RescheduleSessionDefaults;
  users: UserOption[];
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
      >
        <Pencil className="size-4" />
        Modifica
      </Button>
      <RescheduleSessionDialog
        open={open}
        onOpenChange={setOpen}
        session={session}
        users={users}
      />
    </>
  );
}
