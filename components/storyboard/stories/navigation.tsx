"use client";

import { BrandLockup } from "@/components/brand/spindox";
import { SECTIONS, type SectionKey } from "@/components/dashboard/sections";
import { Columns, Row, Story } from "@/components/storyboard/story";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import {
  Pagination,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationList,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import {
  ScrollArea,
  ScrollAreaContent,
  ScrollAreaScrollbar,
  ScrollAreaThumb,
  ScrollAreaViewport,
} from "@/components/ui/scroll-area";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
} from "@/components/ui/sidebar";
import {
  Stepper,
  StepperItem,
  StepperList,
  StepperPanel,
  StepperSeparator,
  StepperTrigger,
} from "@/components/ui/stepper";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { UrlPagination } from "@/components/ui/url-pagination";
import { cn } from "cn";

const ENTRIES: SectionKey[] = [
  "overview",
  "positions",
  "candidates",
  "exercises",
  "presets",
  "settings",
];

export function NavigationStories() {
  return (
    <>
      <Story title="Tabs" file="ui/tabs">
        <Columns>
          {(["default", "line"] as const).map((variant) => (
            <Tabs key={variant} defaultValue="one">
              <TabsList variant={variant}>
                <TabsTrigger value="one">Profilo</TabsTrigger>
                <TabsTrigger value="two">Candidature</TabsTrigger>
                <TabsTrigger value="three" disabled>
                  Bloccata
                </TabsTrigger>
              </TabsList>
              <TabsContent value="one">Contenuto del profilo</TabsContent>
              <TabsContent value="two">Contenuto candidature</TabsContent>
            </Tabs>
          ))}
        </Columns>
      </Story>
      <Story title="Breadcrumb" file="ui/breadcrumb">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>Posizioni</BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>Sviluppatore frontend</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </Story>
      <Story title="Pagination" file="ui/pagination, ui/url-pagination">
        <Row label="Parti">
          <Pagination page={2} pageCount={9}>
            <PaginationList>
              <PaginationItem>
                <PaginationPrevious />
              </PaginationItem>
              {[1, 2, 3].map((page) => (
                <PaginationItem key={page}>
                  <PaginationLink page={page}>{page}</PaginationLink>
                </PaginationItem>
              ))}
              <PaginationItem>
                <PaginationEllipsis />
              </PaginationItem>
              <PaginationItem>
                <PaginationNext />
              </PaginationItem>
            </PaginationList>
          </Pagination>
        </Row>
        <UrlPagination
          pagination={{
            totalCount: 87,
            currentPage: 1,
            totalPages: 9,
            hasNextPage: true,
            hasPrevPage: false,
          }}
        />
      </Story>
      <Story
        title="Sidebar"
        file="ui/sidebar"
        note="Verde brand in entrambi i temi; icone con le tinte vive."
      >
        <SidebarProvider className="border rounded-xl w-64 min-h-0 overflow-hidden">
          <Sidebar collapsible="none" className="w-full">
            <SidebarHeader className="p-4 ink">
              <BrandLockup className="text-sidebar-foreground" />
            </SidebarHeader>
            <SidebarContent className="ink">
              <SidebarGroup>
                <SidebarGroupLabel className="text-sidebar-foreground/70">
                  Selezione
                </SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu className="gap-0.5">
                    {ENTRIES.map((key) => {
                      const { icon: Icon, label, text } = SECTIONS[key];
                      return (
                        <SidebarMenuItem key={key}>
                          <SidebarMenuButton
                            isActive={key === "positions"}
                            className="h-9"
                          >
                            <Icon
                              strokeWidth={2.25}
                              className={cn("size-4.5!", text)}
                            />
                            <span>{label}</span>
                          </SidebarMenuButton>
                        </SidebarMenuItem>
                      );
                    })}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            </SidebarContent>
          </Sidebar>
        </SidebarProvider>
      </Story>
      <Story title="Stepper" file="ui/stepper">
        <Stepper defaultValue="step-1" aria-label="Esempio flusso">
          <StepperList className="mb-3">
            <StepperItem value="step-1">
              <StepperTrigger>1. Posizione</StepperTrigger>
            </StepperItem>
            <StepperSeparator />
            <StepperItem value="step-2">
              <StepperTrigger>2. Dati</StepperTrigger>
            </StepperItem>
          </StepperList>
          <StepperPanel value="step-1" className="text-sm text-muted-foreground">
            Selezione della posizione aperta.
          </StepperPanel>
          <StepperPanel value="step-2" className="text-sm text-muted-foreground">
            Compilazione dei dati del candidato.
          </StepperPanel>
        </Stepper>
      </Story>
      <Story title="ScrollArea" file="ui/scroll-area">
        <ScrollArea className="h-28 w-72 rounded-lg border">
          <ScrollAreaViewport className="h-full overflow-y-auto p-3">
            <ScrollAreaContent className="space-y-2 text-xs">
              {Array.from({ length: 8 }, (_, idx) => (
                <p key={idx}>Elemento scorrevole {idx + 1}</p>
              ))}
            </ScrollAreaContent>
          </ScrollAreaViewport>
          <ScrollAreaScrollbar orientation="vertical">
            <ScrollAreaThumb />
          </ScrollAreaScrollbar>
        </ScrollArea>
      </Story>
    </>
  );
}
