"use client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ArrowUpDown,
  Briefcase,
  Loader2,
  Search as SearchIcon,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ReactNode,
  Suspense,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { useDebouncedCallback } from "use-debounce";

type SelectOption = {
  value: string;
  label: string;
};

const sortOptions: SelectOption[] = [
  { value: "newest", label: "Più recenti" },
  { value: "oldest", label: "Più vecchi" },
  { value: "a-z", label: "A-Z" },
  { value: "z-a", label: "Z-A" },
];

export const SearchAndFilterExercises = ({
  levelsOptions,
  positionItems = [],
}: {
  levelsOptions: ReactNode;
  positionItems?: SelectOption[];
}) => {
  const searchParams = useSearchParams();
  const { replace } = useRouter();
  const [isPending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  // Track local input separately from URL
  const urlSearch = searchParams.get("search") || "";
  const [inputValue, setInputValue] = useState(urlSearch);
  // Track the last URL value to detect external changes (e.g., reset button)
  const [lastUrlSearch, setLastUrlSearch] = useState(urlSearch);

  // Sync input when URL changes externally (e.g., reset button click)
  if (urlSearch !== lastUrlSearch) {
    setLastUrlSearch(urlSearch);
    setInputValue(urlSearch);
  }

  // Focus input when there's a search term in URL on mount
  useEffect(() => {
    if (urlSearch && inputRef.current) {
      inputRef.current.focus();
    }
  }, [urlSearch]);

  const handleSearch = useDebouncedCallback((term: string) => {
    const params = new URLSearchParams(searchParams);
    params.set("page", "1");
    if (term) {
      params.set("search", term);
    } else {
      params.delete("search");
    }
    startTransition(() => {
      replace(`/dashboard/exercises?${params.toString()}`);
    });
  }, 800);

  const handleSort = (value: string | null) => {
    const params = new URLSearchParams(searchParams);
    params.set("page", "1");
    if (value) {
      params.set("sort", value);
    } else {
      params.delete("sort");
    }
    startTransition(() => {
      replace(`/dashboard/exercises?${params.toString()}`);
    });
  };

  const handleFilter = (value: string | null) => {
    const params = new URLSearchParams(searchParams);
    params.set("page", "1");
    if (value && value !== "Tutti i livelli") {
      params.set("filter", value);
    } else {
      params.delete("filter");
    }
    startTransition(() => {
      replace(`/dashboard/exercises?${params.toString()}`);
    });
  };

  const handlePosition = (value: string | null) => {
    const params = new URLSearchParams(searchParams);
    params.set("page", "1");
    if (value && value !== "all") {
      params.set("positionId", value);
    } else {
      params.delete("positionId");
    }
    startTransition(() => {
      replace(`/dashboard/exercises?${params.toString()}`);
    });
  };

  const currentSearch = searchParams.get("search") || "";
  const currentSort = searchParams.get("sort") || "newest";
  const currentFilter = searchParams.get("filter") || "Tutti i livelli";
  const currentPosition = searchParams.get("positionId") || "all";

  return (
    <div className="flex @[800px]:flex-row flex-col gap-4">
      <div className="relative flex-1">
        {isPending ? (
          <Loader2 className="top-2.5 left-2.5 absolute size-4 animate-spin" />
        ) : (
          <SearchIcon className="top-2.5 left-2.5 absolute size-4 text-muted-foreground" />
        )}
        <Input
          ref={inputRef}
          type="search"
          name="search"
          placeholder="Cerca esercizio..."
          className="pl-8"
          value={inputValue}
          onChange={(e) => {
            setInputValue(e.target.value);
            handleSearch(e.target.value);
          }}
          disabled={isPending}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Select
          name="sort"
          items={sortOptions}
          value={currentSort}
          onValueChange={handleSort}
          disabled={isPending}
        >
          <SelectTrigger>
            <div className="flex items-center gap-2">
              <ArrowUpDown className="size-4" />
              <SelectValue />
            </div>
          </SelectTrigger>
          <SelectContent>
            {sortOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          name="filter"
          value={currentFilter}
          onValueChange={handleFilter}
          disabled={isPending}
        >
          <SelectTrigger>
            <div className="flex items-center gap-2">
              <Briefcase className="size-4" />
              <SelectValue />
            </div>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="Tutti i livelli">{"Tutti i livelli"}</SelectItem>
            <Suspense
              fallback={<SelectItem value="_">Caricamento...</SelectItem>}
            >
              {levelsOptions}
            </Suspense>
          </SelectContent>
        </Select>
        <Select
          name="position"
          value={currentPosition}
          onValueChange={handlePosition}
          disabled={isPending}
          items={[
            { value: "all", label: "Tutte le posizioni" },
            ...positionItems,
          ]}
        >
          <SelectTrigger>
            <div className="flex items-center gap-2">
              <Briefcase className="size-4" />
              <SelectValue />
            </div>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{"Tutte le posizioni"}</SelectItem>
            <Suspense
              fallback={<SelectItem value="_">Caricamento...</SelectItem>}
            >
              {positionItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </Suspense>
          </SelectContent>
        </Select>
        {(currentSearch ||
          currentFilter !== "Tutti i livelli" ||
          currentPosition !== "all") && (
          <Button
            variant="ghostDestructive"
            render={<Link href="/dashboard/exercises" />}
            disabled={isPending}
            nativeButton={false}
          >
            <X className="mr-1 size-4" />
            Reset
          </Button>
        )}
      </div>
    </div>
  );
};
