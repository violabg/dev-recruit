"use client";

import type { CommandSearchItem } from "@/app/api/command-search/route";
import { toggleCopilotSheet } from "@/components/dashboard/copilot-events";
import { sidebarGroupsFor } from "@/components/dashboard/sections";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBackdrop,
  DialogContent,
  DialogShortcut,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/react/dialog";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandItemIcon,
  CommandItemText,
  CommandList,
  CommandPage,
  CommandSeparator,
  createCommandController,
} from "@ui-sdk/react/command";
import { useAsyncOptions } from "@ui-sdk/react/async-options";
import { shortcuts, useShortcutHint } from "@ui-sdk/react/shortcuts";
import type { ActorType } from "@/lib/prisma/client";
import { routes } from "@/lib/routes";
import {
  ArrowLeft,
  Briefcase,
  CalendarClock,
  CircleHelp,
  Keyboard,
  Loader2,
  Monitor,
  Moon,
  Plus,
  Search,
  Sparkles,
  Sun,
  User,
  UserPlus,
  Users,
} from "lucide-react";
import type { Route } from "next";
import {
  ScrollArea,
  ScrollAreaContent,
  ScrollAreaScrollbar,
  ScrollAreaThumb,
  ScrollAreaViewport,
} from "@/components/ui/scroll-area";
import { useAppTheme } from "@/lib/preferences";
import { usePathname, useRouter } from "next/navigation";
import { useMemo, useState } from "react";

type ShortcutSnapshot = {
  keys: string;
  hint: string;
  description?: string;
};

const itemClassName =
  "relative flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4";

function SearchKindIcon({ kind }: { kind: CommandSearchItem["kind"] }) {
  switch (kind) {
    case "position":
      return <Briefcase className="text-section-positions" />;
    case "candidate":
      return <Users className="text-section-candidates" />;
    case "session":
      return <CalendarClock className="text-primary" />;
  }
}

export function CommandPalette({ actor }: { actor: ActorType }) {
  const router = useRouter();
  const pathname = usePathname();
  const inDashboard =
    pathname === "/dashboard" || pathname.startsWith("/dashboard/");
  const { setTheme } = useAppTheme();
  const copilotHint = useShortcutHint("mod+j");

  const [open, setOpen] = useState(false);
  const [pages, setPages] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [activeShortcuts, setActiveShortcuts] = useState<ShortcutSnapshot[]>(
    [],
  );
  const [command] = useState(() => createCommandController());

  const search = useAsyncOptions<CommandSearchItem>(
    async (text, { signal }) => {
      const response = await fetch(
        `/api/command-search?q=${encodeURIComponent(text)}`,
        { signal },
      );
      if (!response.ok) return [];
      const data = (await response.json()) as { items?: CommandSearchItem[] };
      return data.items ?? [];
    },
    { debounce: 200, minLength: 2 },
  );

  const navGroups = useMemo(
    () => sidebarGroupsFor(actor, pathname),
    [actor, pathname],
  );

  const navHrefMap = useMemo(() => {
    const map = new Map<string, Route>();
    for (const group of navGroups) {
      for (const item of group.items) {
        map.set(`nav:${item.key}`, item.href);
      }
    }
    map.set("nav:guide", "/guida" as Route);
    map.set("nav:profile", routes.profile());
    return map;
  }, [navGroups]);

  const searchHrefMap = useMemo(() => {
    const map = new Map<string, Route>();
    for (const item of search.items) {
      map.set(`search:${item.id}`, item.href as Route);
    }
    return map;
  }, [search.items]);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setActiveShortcuts(
        shortcuts
          .list()
          .filter((entry) => Boolean(entry.description))
          .map((entry) => ({
            keys: entry.keys,
            hint: entry.hint,
            description: entry.description,
          })),
      );
    } else {
      setPages([]);
      setQuery("");
      search.setQuery("");
    }
  };

  const handleQueryChange = (nextQuery: string) => {
    setQuery(nextQuery);
    if (pages.length === 0) {
      search.setQuery(nextQuery);
    }
  };

  const closePalette = () => {
    setOpen(false);
    setPages([]);
    setQuery("");
    search.setQuery("");
  };

  const navigateAndClose = (href: Route) => {
    closePalette();
    router.push(href);
  };

  const handleAction = (value: string) => {
    if (value === "back") {
      command.pop();
      return;
    }

    if (value === "action:new-position") {
      navigateAndClose(routes.newPosition());
      return;
    }

    if (value === "action:new-candidate") {
      navigateAndClose(routes.newCandidate());
      return;
    }

    if (value === "action:copilot") {
      closePalette();
      toggleCopilotSheet();
      return;
    }

    if (value === "theme:light" || value === "theme:dark" || value === "theme:system") {
      setTheme(
        value === "theme:light"
          ? "light"
          : value === "theme:dark"
            ? "dark"
            : "system",
      );
      closePalette();
      return;
    }

    const searchHref = searchHrefMap.get(value);
    if (searchHref) {
      navigateAndClose(searchHref);
      return;
    }

    const navHref = navHrefMap.get(value);
    if (navHref) {
      navigateAndClose(navHref);
    }
  };

  const currentPage = pages[pages.length - 1];
  const inputPlaceholder =
    currentPage === "theme"
      ? "Scegli il tema…"
      : currentPage === "shortcuts"
        ? "Filtra scorciatoie…"
        : "Cerca posizioni, candidati, sessioni o comandi…";

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        shortcut="mod+k"
        render={
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="Ricerca rapida e comandi"
            className="h-8 gap-2 px-2.5 text-muted-foreground hover:text-foreground"
          />
        }
      >
        <Search className="size-3.5" aria-hidden="true" />
        <span className="hidden md:inline text-xs font-normal">Cerca…</span>
        <DialogShortcut className="hidden sm:inline-flex items-center rounded border bg-muted px-1.5 py-0.5 font-mono text-[10px] leading-none text-muted-foreground" />
      </DialogTrigger>
      <DialogBackdrop className="fixed inset-0 z-50 bg-black/20 transition-opacity duration-150 data-starting-style:opacity-0 data-ending-style:opacity-0 supports-backdrop-filter:backdrop-blur-xs" />
      <DialogContent
        aria-label="Ricerca rapida e comandi"
        className="fixed top-[15vh] left-1/2 z-50 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 overflow-hidden rounded-xl bg-popover text-popover-foreground shadow-xl ring-1 ring-foreground/10 outline-none transition-[opacity,scale] duration-150 data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0 motion-reduce:transition-none"
      >
        <DialogTitle className="sr-only">Ricerca rapida e comandi</DialogTitle>
        <Command
          controller={command}
          pages={pages}
          onPagesChange={setPages}
          query={query}
          onQueryChange={handleQueryChange}
          onAction={handleAction}
          className="flex flex-col"
        >
          <div className="flex items-center gap-2 border-b px-3 py-2.5">
            {pages.length > 0 ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label="Torna alla schermata precedente"
                onClick={() => command.pop()}
              >
                <ArrowLeft className="size-3.5" aria-hidden="true" />
              </Button>
            ) : search.status === "loading" ? (
              <Loader2
                className="size-4 shrink-0 animate-spin text-muted-foreground"
                aria-hidden="true"
              />
            ) : (
              <Search
                className="size-4 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            )}
            <CommandInput
              aria-label="Cerca posizioni, candidati, sessioni o comandi"
              placeholder={inputPlaceholder}
              className="h-7 w-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
            <kbd
              aria-hidden="true"
              className="hidden sm:inline-flex shrink-0 items-center rounded border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
            >
              Esc
            </kbd>
          </div>

          <CommandEmpty className="py-8 text-center text-sm text-muted-foreground">
            {search.status === "loading"
              ? "Ricerca in corso…"
              : "Nessun risultato trovato."}
          </CommandEmpty>

          <ScrollArea className="max-h-[min(24rem,60dvh)]">
            <ScrollAreaViewport>
              <ScrollAreaContent>
                <CommandList className="p-1.5">
            <CommandPage>
              {search.items.length > 0 && (
                <>
                  <CommandGroup className="p-1">
                    <CommandGroupLabel className="px-2 py-1 text-xs font-medium text-muted-foreground">
                      Risultati
                    </CommandGroupLabel>
                    {search.items.map((item) => (
                      <CommandItem
                        key={item.id}
                        value={`search:${item.id}`}
                        keywords={[item.label, item.subtitle, query]}
                        className={itemClassName}
                      >
                        <CommandItemIcon>
                          <SearchKindIcon kind={item.kind} />
                        </CommandItemIcon>
                        <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                          <CommandItemText className="truncate font-medium [&>mark]:rounded-xs [&>mark]:bg-primary/15 [&>mark]:text-foreground">
                            {item.label}
                          </CommandItemText>
                          <span className="shrink-0 truncate text-xs text-muted-foreground max-w-44">
                            {item.subtitle}
                          </span>
                        </div>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                  <CommandSeparator className="my-1 h-px bg-border" />
                </>
              )}

              <CommandGroup className="p-1">
                <CommandGroupLabel className="px-2 py-1 text-xs font-medium text-muted-foreground">
                  Azioni rapide
                </CommandGroupLabel>
                {actor !== "interviewer" && (
                  <>
                    <CommandItem
                      value="action:new-position"
                      keywords={["crea", "nuova", "offerta", "posizione"]}
                      className={itemClassName}
                    >
                      <CommandItemIcon>
                        <Plus className="text-section-positions" />
                      </CommandItemIcon>
                      <CommandItemText className="[&>mark]:rounded-xs [&>mark]:bg-primary/15 [&>mark]:text-foreground">
                        Nuova posizione
                      </CommandItemText>
                    </CommandItem>
                    <CommandItem
                      value="action:new-candidate"
                      keywords={["crea", "nuovo", "candidato", "cv"]}
                      className={itemClassName}
                    >
                      <CommandItemIcon>
                        <UserPlus className="text-section-candidates" />
                      </CommandItemIcon>
                      <CommandItemText className="[&>mark]:rounded-xs [&>mark]:bg-primary/15 [&>mark]:text-foreground">
                        Nuovo candidato
                      </CommandItemText>
                    </CommandItem>
                  </>
                )}
                {inDashboard && (
                  <CommandItem
                    value="action:copilot"
                    keywords={["ai", "chat", "copilot", "assistente"]}
                    className={itemClassName}
                  >
                    <CommandItemIcon>
                      <Sparkles className="text-primary" />
                    </CommandItemIcon>
                    <CommandItemText className="flex-1 [&>mark]:rounded-xs [&>mark]:bg-primary/15 [&>mark]:text-foreground">
                      Apri Assistente AI
                    </CommandItemText>
                    <kbd
                      aria-hidden="true"
                      className="ml-auto font-mono text-[11px] text-muted-foreground"
                    >
                      {copilotHint.text}
                    </kbd>
                  </CommandItem>
                )}
                <CommandItem
                  value="page:theme"
                  page="theme"
                  keywords={["tema", "chiaro", "scuro", "dark", "light"]}
                  className={itemClassName}
                >
                  <CommandItemIcon>
                    <Sun />
                  </CommandItemIcon>
                  <CommandItemText className="[&>mark]:rounded-xs [&>mark]:bg-primary/15 [&>mark]:text-foreground">
                    Cambia tema…
                  </CommandItemText>
                </CommandItem>
                <CommandItem
                  value="page:shortcuts"
                  page="shortcuts"
                  keywords={["tastiera", "hotkeys", "comandi", "scorciatoie"]}
                  className={itemClassName}
                >
                  <CommandItemIcon>
                    <Keyboard />
                  </CommandItemIcon>
                  <CommandItemText className="[&>mark]:rounded-xs [&>mark]:bg-primary/15 [&>mark]:text-foreground">
                    Scorciatoie da tastiera…
                  </CommandItemText>
                </CommandItem>
              </CommandGroup>

              <CommandSeparator className="my-1 h-px bg-border" />

              {navGroups.map((group) => (
                <CommandGroup
                  key={group.label ?? "navigazione"}
                  className="p-1"
                >
                  <CommandGroupLabel className="px-2 py-1 text-xs font-medium text-muted-foreground">
                    {group.label ?? "Navigazione"}
                  </CommandGroupLabel>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <CommandItem
                        key={item.key}
                        value={`nav:${item.key}`}
                        className={itemClassName}
                      >
                        <CommandItemIcon>
                          <Icon className={item.text} />
                        </CommandItemIcon>
                        <CommandItemText className="[&>mark]:rounded-xs [&>mark]:bg-primary/15 [&>mark]:text-foreground">
                          {item.label}
                        </CommandItemText>
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              ))}

              <CommandGroup className="p-1">
                <CommandGroupLabel className="px-2 py-1 text-xs font-medium text-muted-foreground">
                  Altro
                </CommandGroupLabel>
                <CommandItem
                  value="nav:profile"
                  keywords={["account", "profilo"]}
                  className={itemClassName}
                >
                  <CommandItemIcon>
                    <User />
                  </CommandItemIcon>
                  <CommandItemText className="[&>mark]:rounded-xs [&>mark]:bg-primary/15 [&>mark]:text-foreground">
                    Profilo
                  </CommandItemText>
                </CommandItem>
                <CommandItem
                  value="nav:guide"
                  keywords={["aiuto", "documentazione", "guida"]}
                  className={itemClassName}
                >
                  <CommandItemIcon>
                    <CircleHelp />
                  </CommandItemIcon>
                  <CommandItemText className="[&>mark]:rounded-xs [&>mark]:bg-primary/15 [&>mark]:text-foreground">
                    Guida operativa
                  </CommandItemText>
                </CommandItem>
              </CommandGroup>
            </CommandPage>

            <CommandPage value="theme">
              <CommandGroup className="p-1">
                <CommandGroupLabel className="px-2 py-1 text-xs font-medium text-muted-foreground">
                  Aspetto
                </CommandGroupLabel>
                <CommandItem value="theme:light" className={itemClassName}>
                  <CommandItemIcon>
                    <Sun />
                  </CommandItemIcon>
                  Chiaro
                </CommandItem>
                <CommandItem value="theme:dark" className={itemClassName}>
                  <CommandItemIcon>
                    <Moon />
                  </CommandItemIcon>
                  Scuro
                </CommandItem>
                <CommandItem value="theme:system" className={itemClassName}>
                  <CommandItemIcon>
                    <Monitor />
                  </CommandItemIcon>
                  Sistema
                </CommandItem>
              </CommandGroup>
            </CommandPage>

            <CommandPage value="shortcuts">
              <CommandGroup className="p-1">
                <CommandGroupLabel className="px-2 py-1 text-xs font-medium text-muted-foreground">
                  Scorciatoie attive
                </CommandGroupLabel>
                {activeShortcuts.map((shortcut) => (
                  <CommandItem
                    key={`${shortcut.keys}-${shortcut.description}`}
                    value={`shortcut:${shortcut.keys}`}
                    disabled
                    className={itemClassName}
                  >
                    <span className="flex-1">{shortcut.description}</span>
                    <kbd
                      aria-hidden="true"
                      className="ml-auto rounded border bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground"
                    >
                      {shortcut.hint}
                    </kbd>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandPage>

            {pages.length > 0 && (
              <>
                <CommandSeparator className="my-1 h-px bg-border" />
                <CommandItem value="back" className={itemClassName}>
                  <CommandItemIcon mirror>
                    <ArrowLeft />
                  </CommandItemIcon>
                  Torna indietro
                </CommandItem>
              </>
            )}
          </CommandList>
              </ScrollAreaContent>
            </ScrollAreaViewport>
            <ScrollAreaScrollbar orientation="vertical">
              <ScrollAreaThumb />
            </ScrollAreaScrollbar>
          </ScrollArea>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
