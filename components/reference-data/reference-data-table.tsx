"use client";

import { keepOpen } from "@/components/ui/dialog-guard";
import { Button } from "@/components/ui/button";
import { DeleteWithConfirm } from "@/components/ui/delete-with-confirm";
import {
  createDialogController,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  SortableHandle,
  SortableItem,
  SortableList,
} from "@/components/ui/sortable-list-parts";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { useAction } from "@/hooks/use-action";
import {
  deleteReferenceDataAction,
  reorderReferenceDataAction,
} from "@/lib/actions/reference-data";
import { type ReferenceCategory } from "@/lib/constants/reference-categories";
import { GripVertical, Pencil, Trash2 } from "lucide-react";
import { useCallback, useMemo, useRef, useState } from "react";
import { ReferenceDataForm } from "./reference-data-form";

interface Item {
  id: string;
  label: string;
  category: ReferenceCategory | string;
  order: number;
  isActive: boolean;
}

interface ReferenceDataTableProps {
  data: Item[];
  category: ReferenceCategory | string;
  /** Edit, reorder and delete: an admin only */
  canManage?: boolean;
}

export function ReferenceDataTable({
  data,
  category,
  canManage = false,
}: ReferenceDataTableProps) {
  const [editor] = useState(() => createDialogController<Item>());
  const editorDirtyRef = useRef(false);
  const handleEditorDirtyChange = useCallback((dirty: boolean) => {
    editorDirtyRef.current = dirty;
  }, []);
  const [items, setItems] = useState<Item[]>(data);
  const { run, isPending } = useAction();
  const [prevData, setPrevData] = useState<Item[]>(data);
  if (data !== prevData) {
    setPrevData(data);
    setItems(data);
  }

  const byId = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items],
  );
  const itemIds = useMemo(() => items.map((item) => item.id), [items]);

  function handleReorder(nextIds: string[]) {
    const previous = items;
    const next = nextIds
      .map((id) => byId.get(id))
      .filter((item): item is Item => item !== undefined);
    if (next.length !== previous.length) return;
    setItems(next);

    run(
      () =>
        reorderReferenceDataAction({
          category: category as ReferenceCategory,
          itemIds: nextIds,
        }),
      {
        success: "Ordine aggiornato",
        error: "Errore durante il riordinamento",
        onError: (message) => {
          setItems(previous);
          toast.error(message);
        },
      },
    );
  }

  return (
    <div>
      <Table>
        <TableHeader>
          <TableRow>
            {canManage && <TableHead className="w-12" />}
            <TableHead>Etichetta</TableHead>
            {canManage && <TableHead className="w-32">Azioni</TableHead>}
          </TableRow>
        </TableHeader>
        <SortableList
          aria-label={`Ordine voci ${category}`}
          value={itemIds}
          items={items.map((item) => ({
            value: item.id,
            label: item.label,
          }))}
          onValueChange={handleReorder}
          disabled={isPending || !canManage}
          render={<TableBody />}
        >
          {({ order }) =>
            order.map((id) => {
              const item = byId.get(id);
              if (!item) return null;
              return (
                <SortableItem
                  key={item.id}
                  value={item.id}
                  render={
                    <TableRow className="data-dragging:relative data-dragging:z-10 data-dragging:bg-background data-dragging:shadow-md data-moving:ring-2 data-moving:ring-ring data-dragging:[translate:var(--drag-x,0)_var(--drag-y,0)]" />
                  }
                >
                  {canManage && (
                    <TableCell>
                      <SortableHandle
                        value={item.id}
                        aria-label={`Riordina ${item.label}`}
                        className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:text-foreground cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-moving:bg-accent data-moving:text-accent-foreground"
                      >
                        <GripVertical className="size-4" aria-hidden="true" />
                      </SortableHandle>
                    </TableCell>
                  )}
                  <TableCell>{item.label}</TableCell>
                  {canManage && (
                    <TableCell>
                      <div className="flex gap-2">
                        <DialogTrigger
                          controller={editor}
                          payload={item}
                          render={
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label={`Modifica ${item.label}`}
                            />
                          }
                        >
                          <Pencil className="size-4" aria-hidden="true" />
                        </DialogTrigger>

                        <DeleteWithConfirm
                          deleteAction={() =>
                            deleteReferenceDataAction(item.id)
                          }
                          label={`Elimina ${item.label}`}
                          variant="ghost"
                          size="sm"
                          successMessage="Elemento eliminato"
                        >
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`Elimina ${item.label}`}
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </Button>
                        </DeleteWithConfirm>
                      </div>
                    </TableCell>
                  )}
                </SortableItem>
              );
            })
          }
        </SortableList>
      </Table>

      <Dialog
        controller={editor}
        onOpenChange={(nextOpen, details) => {
          if (
            !nextOpen &&
            keepOpen(details, { isDirty: editorDirtyRef.current })
          ) {
            return;
          }
          if (!nextOpen) {
            editorDirtyRef.current = false;
          }
        }}
      >
        <DialogContent<Item>>
          {({ payload }) => (
            <>
              <DialogHeader>
                <DialogTitle>Modifica elemento</DialogTitle>
              </DialogHeader>
              {payload && (
                <ReferenceDataForm
                  key={payload.id}
                  category={category as ReferenceCategory}
                  defaultValues={{
                    id: payload.id,
                    label: payload.label,
                    isActive: payload.isActive,
                    order: payload.order,
                  }}
                  onDirtyChange={handleEditorDirtyChange}
                  onSuccess={() => {
                    editorDirtyRef.current = false;
                    editor.close();
                  }}
                />
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
