"use client";

import Image from "next/image";
// Logo images use `unoptimized`: the /_next/image optimizer fetches the file server-side
// without the Cloudflare Access token, so src/proxy.ts rejects it (403) in production.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { toolItems } from "@/components/tools/tool-items";
import { Plus, Wrench, Wheat, Hop, FlaskConical, Droplets, Barrel, FileText, ChevronLeft, ChevronRight, Home, Search, Menu, X } from "lucide-react";

interface WikiPage {
  id: string;
  slug: string;
  folder: string;
  title: string;
}

interface TreeNode {
  name: string;
  fullPath: string;
  children: Map<string, TreeNode>;
  pages: WikiPage[];
}

function buildWikiTree(pages: WikiPage[]): TreeNode {
  const root: TreeNode = { name: "", fullPath: "", children: new Map(), pages: [] };
  for (const page of pages) {
    const parts = page.folder ? page.folder.split("/") : [];
    let node = root;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const fullPath = parts.slice(0, i + 1).join("/");
      if (!node.children.has(part)) {
        node.children.set(part, { name: part, fullPath, children: new Map(), pages: [] });
      }
      node = node.children.get(part)!;
    }
    node.pages.push(page);
  }
  return root;
}

function getAllFolderPaths(node: TreeNode): string[] {
  const paths: string[] = [];
  if (node.fullPath) paths.push(node.fullPath);
  for (const child of node.children.values()) paths.push(...getAllFolderPaths(child));
  return paths;
}

function WikiFolderNode({
  node,
  depth,
  collapsedFolders,
  toggleFolder,
  pathname,
}: {
  node: TreeNode;
  depth: number;
  collapsedFolders: Set<string>;
  toggleFolder: (f: string) => void;
  pathname: string;
}) {
  const isCollapsed = collapsedFolders.has(node.fullPath);
  const indent = depth * 12;

  return (
    <div>
      {node.name && (
        <button
          onClick={() => toggleFolder(node.fullPath)}
          style={{ paddingLeft: `${indent + 12}px` }}
          className="w-full flex items-center gap-1 pr-3 pb-0.5 pt-1 text-xs font-medium text-muted-foreground uppercase tracking-wider hover:text-foreground transition-colors"
        >
          <ChevronRight className={cn("w-3 h-3 shrink-0 transition-transform", !isCollapsed && "rotate-90")} />
          {node.name}
        </button>
      )}
      {!isCollapsed && (
        <>
          {node.pages.map((page) => (
            <Link
              key={page.id}
              href={`/wiki/${page.slug.split("/").map(encodeURIComponent).join("/")}`}
              style={{ paddingLeft: `${indent + 24}px` }}
              className={cn(
                "flex items-center pr-3 py-1.5 text-sm rounded-md transition-colors",
                pathname === `/wiki/${page.slug}`
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              {page.title}
            </Link>
          ))}
          {[...node.children.values()]
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((child) => (
              <WikiFolderNode
                key={child.fullPath}
                node={child}
                depth={depth + 1}
                collapsedFolders={collapsedFolders}
                toggleFolder={toggleFolder}
                pathname={pathname}
              />
            ))}
        </>
      )}
    </div>
  );
}

const menuItems = [
  { href: "/", label: "Batches", icon: Home },
];

const inventoryItems = [
  { href: "/inventory/equipment", label: "Equipment", icon: Wrench },
  { href: "/inventory/fermentables", label: "Fermentables", icon: Wheat },
  { href: "/inventory/hops", label: "Hops", icon: Hop },
  { href: "/inventory/cultures", label: "Cultures", icon: FlaskConical },
  { href: "/inventory/water", label: "Water", icon: Droplets },
  { href: "/inventory/kegs", label: "Kegs", icon: Barrel },
];

export function Sidebar() {
  const pathname = usePathname();
  const [wikiPages, setWikiPages] = useState<WikiPage[]>([]);
  const [loading, setLoading] = useState(true);
  const [collapsedPref, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  // The mobile drawer is always shown expanded; the collapsed rail is desktop-only.
  const collapsed = collapsedPref && !mobileOpen;
  const [collapsedFolders, setCollapsedFolders] = useState<Set<string>>(new Set());

  const toggleFolder = (folder: string) => {
    setCollapsedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folder)) next.delete(folder);
      else next.add(folder);
      return next;
    });
  };

  useEffect(() => {
    fetch("/api/wiki")
      .then((r) => r.ok ? r.json() : [])
      .then((pages: WikiPage[]) => {
        setWikiPages(pages);
        setCollapsedFolders(new Set(getAllFolderPaths(buildWikiTree(pages))));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const wikiTree = buildWikiTree(wikiPages);

  return (
    <>
    {/* Mobile top bar */}
    <header className="relative flex h-14 shrink-0 items-center border-b bg-card px-3 md:hidden">
      <button
        onClick={() => setMobileOpen(true)}
        aria-label="Open menu"
        className="-ml-1 rounded-md p-2 text-foreground hover:bg-muted"
      >
        <Menu className="h-5 w-5" />
      </button>
      <Link href="/" aria-label="Munger Brewing — Batches" className="absolute left-1/2 -translate-x-1/2">
        <Image unoptimized src="/munger-logo.png" alt="Munger Brewing" width={560} height={187} priority className="h-8 w-auto" />
      </Link>
    </header>

    {/* Mobile backdrop */}
    <div
      onClick={() => setMobileOpen(false)}
      className={cn(
        "fixed inset-0 z-40 bg-black/40 transition-opacity md:hidden",
        mobileOpen ? "opacity-100" : "pointer-events-none opacity-0"
      )}
    />

    <aside
      className={cn(
        "flex min-h-0 shrink-0 flex-col border-r bg-card transition-all duration-200",
        // Mobile: off-canvas drawer
        "fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw]",
        mobileOpen ? "translate-x-0 shadow-xl" : "-translate-x-full",
        // Desktop: static column, collapsible
        "md:static md:h-full md:max-w-none md:translate-x-0 md:shadow-none",
        collapsed ? "md:w-14" : "md:w-64"
      )}
    >
      <div className={cn("h-14 flex items-center border-b gap-2", collapsed ? "justify-center px-3" : "px-3")}>
        {collapsed ? (
          <button onClick={() => setCollapsed(false)} aria-label="Expand sidebar" className="shrink-0">
            <Image unoptimized src="/munger-mark.png" alt="Munger Brewing" width={114} height={125} className="h-6 w-auto" />
          </button>
        ) : (
          <>
            <Link href="/" aria-label="Munger Brewing — Batches" className="hidden flex-1 md:block">
              <Image unoptimized src="/munger-logo.png" alt="Munger Brewing" width={560} height={187} priority className="h-9 w-auto" />
            </Link>
            <button
              onClick={() => setCollapsed(true)}
              className="text-muted-foreground hover:text-foreground shrink-0 ml-auto hidden md:block"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => setMobileOpen(false)}
              aria-label="Close menu"
              className="text-muted-foreground hover:text-foreground shrink-0 ml-auto p-1 md:hidden"
            >
              <X className="w-5 h-5" />
            </button>
          </>
        )}
      </div>

      <nav
        className="flex-1 p-2 overflow-y-auto"
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("a")) setMobileOpen(false);
        }}
      >
        <div className="space-y-1">
          {menuItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              title={collapsed ? item.label : undefined}
              className={cn(
                "flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-md transition-colors",
                collapsed && "justify-center px-2",
                pathname === item.href
                  ? "bg-primary text-primary-foreground"
                  : "text-foreground hover:bg-muted"
              )}
            >
              <item.icon className="w-4 h-4 shrink-0" />
              {!collapsed && item.label}
            </Link>
          ))}
        </div>

        <div className="mt-6">
          {!collapsed && (
            <div className="px-3 mb-2">
              <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                Inventory
              </h3>
            </div>
          )}
          {collapsed && <div className="border-t mx-2 mb-2" />}
          <div className="space-y-1">
            {inventoryItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                title={collapsed ? item.label : undefined}
                className={cn(
                  "flex items-center gap-2 px-3 py-2 text-sm rounded-md transition-colors",
                  collapsed && "justify-center px-2",
                  pathname === item.href
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <item.icon className="w-4 h-4 shrink-0" />
                {!collapsed && item.label}
              </Link>
            ))}
          </div>
        </div>

        <div className="mt-6">
          {!collapsed && (
            <div className="px-3 mb-2">
              <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                Tools
              </h3>
            </div>
          )}
          {collapsed && <div className="border-t mx-2 mb-2" />}
          <div className="space-y-1">
            {toolItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                title={collapsed ? item.label : undefined}
                className={cn(
                  "flex items-center gap-2 px-3 py-2 text-sm rounded-md transition-colors",
                  collapsed && "justify-center px-2",
                  pathname === item.href
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <item.icon className="w-4 h-4 shrink-0" />
                {!collapsed && item.label}
              </Link>
            ))}
          </div>
        </div>

        <div className="mt-6">
          {!collapsed && (
            <div className="flex items-center justify-between px-3 mb-2">
              <Link
                href="/wiki"
                className="text-sm font-semibold text-muted-foreground uppercase tracking-wider hover:text-foreground"
              >
                Wiki
              </Link>
              <div className="flex items-center gap-2">
                <Link
                  href="/wiki"
                  title="Search wiki"
                  className="text-muted-foreground hover:text-foreground"
                >
                  <Search className="w-3.5 h-3.5" />
                </Link>
                <Link
                  href="/wiki/new"
                  className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" />
                  Page
                </Link>
              </div>
            </div>
          )}
          {collapsed && <div className="border-t mx-2 mb-2" />}

          {collapsed ? (
            <div className="space-y-1">
              <Link
                href="/wiki"
                title="Wiki"
                className={cn(
                  "flex justify-center px-2 py-2 text-sm rounded-md transition-colors",
                  pathname.startsWith("/wiki")
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <FileText className="w-4 h-4" />
              </Link>
            </div>
          ) : loading ? (
            <div className="px-3 py-2 text-sm text-muted-foreground">Loading…</div>
          ) : wikiPages.length > 0 ? (
            <div className="space-y-0.5">
              {/* Root-level pages (no folder) */}
              {wikiTree.pages.map((page) => (
                <Link
                  key={page.id}
                  href={`/wiki/${page.slug.split("/").map(encodeURIComponent).join("/")}`}
                  className={cn(
                    "flex items-center px-3 py-1.5 text-sm rounded-md transition-colors",
                    pathname === `/wiki/${page.slug}`
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  {page.title}
                </Link>
              ))}
              {/* Folder tree */}
              {[...wikiTree.children.values()]
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((child) => (
                  <WikiFolderNode
                    key={child.fullPath}
                    node={child}
                    depth={0}
                    collapsedFolders={collapsedFolders}
                    toggleFolder={toggleFolder}
                    pathname={pathname}
                  />
                ))}
            </div>
          ) : (
            <div className="px-3 py-2 text-sm text-muted-foreground">No pages yet</div>
          )}
        </div>
      </nav>
    </aside>
    </>
  );
}
