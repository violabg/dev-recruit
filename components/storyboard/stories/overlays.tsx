"use client";

import { Row, Story } from "@/components/storyboard/story";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { confirmDialog } from "@/components/ui/confirm-dialog";
import { DeleteWithConfirm } from "@/components/ui/delete-with-confirm";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EntityActionsMenu } from "@/components/ui/entity-actions-menu";
import { HelpTip } from "@/components/ui/help-tip";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Copy, Pencil, Trash2 } from "lucide-react";

/** Deletes nothing: the dialogs only need an action that succeeds. */
const fakeDelete = async () => {};

function DemoDialog({ label, long }: { label: string; long?: boolean }) {
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" />}>
        {label}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Modifica fase</DialogTitle>
          <DialogDescription>
            Intestazione e chiusura restano in vista mentre il contenuto scorre.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          {Array.from({ length: long ? 14 : 2 }, (_, index) => (
            <div key={index} className="flex flex-col gap-2">
              <Label htmlFor={`sb-dialog-${index}`}>Campo {index + 1}</Label>
              <Input id={`sb-dialog-${index}`} />
            </div>
          ))}
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>
            Annulla
          </DialogClose>
          <DialogClose render={<Button />}>Salva</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function OverlayStories() {
  return (
    <>
      <Story title="Dialog" file="ui/dialog">
        <Row label="Da aprire">
          <DemoDialog label="Dialog breve" />
          <DemoDialog label="Dialog che scorre" long />
        </Row>
      </Story>
      <Story
        title="Conferme"
        file="ui/alert-dialog, ui/confirm-dialog, ui/delete-with-confirm"
        note="Sono prove: non eliminano nulla."
      >
        <Row label="Da aprire">
          <AlertDialog>
            <AlertDialogTrigger render={<Button variant="outline" />}>
              AlertDialog
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Chiudere la posizione?</AlertDialogTitle>
                <AlertDialogDescription>
                  Le candidature aperte restano visibili.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Annulla</AlertDialogCancel>
                <AlertDialogAction>Chiudi posizione</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          <Button
            variant="outline"
            onClick={() =>
              void confirmDialog({
                title: "Inviare l'invito?",
                description: "Il candidato riceve il link alla prova.",
                confirmLabel: "Invia",
              })
            }
          >
            confirmDialog
          </Button>
          <DeleteWithConfirm deleteAction={fakeDelete} size="default" />
          <DeleteWithConfirm deleteAction={fakeDelete} iconOnly size="icon" />
        </Row>
      </Story>
      <Story title="Sheet" file="ui/sheet">
        <Row label="Lati">
          {(["right", "left", "bottom"] as const).map((side) => (
            <Sheet key={side} side={side}>
              <SheetTrigger render={<Button variant="outline" />}>
                {side}
              </SheetTrigger>
              <SheetContent>
                <SheetHeader>
                  <SheetTitle>Dettagli candidato</SheetTitle>
                  <SheetDescription>Pannello laterale.</SheetDescription>
                </SheetHeader>
              </SheetContent>
            </Sheet>
          ))}
        </Row>
      </Story>
      <Story
        title="Menu"
        file="ui/dropdown-menu, ui/entity-actions-menu"
      >
        <Row label="Da aprire">
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" />}>
              Menu completo
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-56">
              <DropdownMenuGroup>
                <DropdownMenuLabel>Azioni</DropdownMenuLabel>
                <DropdownMenuItem>
                  <Pencil /> Modifica
                  <DropdownMenuShortcut>⌘E</DropdownMenuShortcut>
                </DropdownMenuItem>
                <DropdownMenuItem disabled>
                  <Copy /> Duplica
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuCheckboxItem defaultChecked>
                Solo le mie
              </DropdownMenuCheckboxItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive">
                <Trash2 /> Elimina
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <EntityActionsMenu
            entityId="demo"
            entityLabel="voce di prova"
            deleteAction={fakeDelete}
          />
        </Row>
      </Story>
      <Story
        title="Tooltip, Popover e HoverCard"
        file="ui/tooltip, ui/popover, ui/hover-card, ui/help-tip"
      >
        <Row label="Da aprire con il mouse o la tastiera">
          <Tooltip>
            <TooltipTrigger render={<Button variant="outline" />}>
              Tooltip
            </TooltipTrigger>
            <TooltipContent>Spiegazione breve</TooltipContent>
          </Tooltip>
          <Popover>
            <PopoverTrigger render={<Button variant="outline" />}>
              Popover
            </PopoverTrigger>
            <PopoverContent>
              <PopoverTitle>Dettagli rapidi</PopoverTitle>
              <PopoverDescription>
                Contenuto interattivo ancorato al pulsante.
              </PopoverDescription>
            </PopoverContent>
          </Popover>
          <HoverCard>
            <HoverCardTrigger
              render={
                <a
                  href="#hover-demo"
                  className="text-sm font-medium text-primary underline underline-offset-4"
                />
              }
            >
              HoverCard
            </HoverCardTrigger>
            <HoverCardContent>
              <p className="font-medium">Anteprima link</p>
              <p className="mt-1 text-muted-foreground">
                Mostra contesto ricco al passaggio del mouse o focus tastiera.
              </p>
            </HoverCardContent>
          </HoverCard>
          <span className="inline-flex items-center gap-1 text-sm">
            Fase pronta
            <HelpTip text="Una fase è pronta quando ha checklist e intervistatori." />
          </span>
        </Row>
      </Story>
      <Story title="Toast" file="ui/toast">
        <Row label="Da aprire">
          <Button
            variant="outline"
            onClick={() => toast.success("Posizione salvata")}
          >
            Successo
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              toast.error("Salvataggio non riuscito", {
                description: "Controlla la connessione e riprova.",
              })
            }
          >
            Errore
          </Button>
          <Button
            variant="outline"
            onClick={() => toast.warning("Modifiche non salvate")}
          >
            Avviso
          </Button>
          <Button
            variant="outline"
            onClick={() => toast.info("Sessione aggiornata")}
          >
            Informazione
          </Button>
        </Row>
      </Story>
    </>
  );
}
