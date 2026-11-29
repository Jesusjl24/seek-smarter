import {
  Inbox,
  Star,
  XCircle,
  FlaskConical,
  LogOut,
  Sparkles,
  DoorOpen,
  SlidersHorizontal,
  Sun,
  FileText,
  ListTree,
  Send,
  House,
  LineChart,
} from "lucide-react";

import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { NavLink } from "@/components/NavLink";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { Badge } from "@/components/ui/badge";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
} from "@/components/ui/sidebar";
import { ResumeUpload } from "@/components/resume/ResumeUpload";
import { Separator } from "@/components/ui/separator";
import type { ResumeProfile, PipelineCounts } from "@/types/job";

interface AppSidebarProps {
  profile: ResumeProfile | null;
  onProfileUpdate: (profile: ResumeProfile | null) => void;
  counts: PipelineCounts;
  isGuest?: boolean;
  onExitGuest?: () => void;
}

type NavItem = {
  title: string;
  url: string;
  icon: typeof Inbox;
  countKey: "inbox" | "shortlist" | "not_fit" | "follow_ups_due" | null;
  testId?: string;
};

const navGroups: { label: string; items: NavItem[] }[] = [
  {
    label: "Daily",
    items: [
      { title: "Home", url: "/", icon: House, countKey: null, testId: "nav-home" },
      { title: "Briefing", url: "/briefing", icon: Sun, countKey: null, testId: "nav-briefing" },
      { title: "Insights", url: "/insights", icon: LineChart, countKey: null, testId: "nav-insights" },
      { title: "How this was decided", url: "/run", icon: ListTree, countKey: null, testId: "nav-run-trace" },
      {
        title: "Documents",
        url: "/documents",
        icon: FileText,
        countKey: null,
        testId: "nav-documents",
      },
    ],
  },
  {
    label: "Pipeline",
    items: [
      { title: "Job library", url: "/inbox", icon: Inbox, countKey: "inbox" },
      { title: "Shortlist", url: "/shortlist", icon: Star, countKey: "shortlist" },
      { title: "Applications", url: "/applications", icon: Send, countKey: "follow_ups_due", testId: "nav-applications" },
      { title: "Not a Fit", url: "/not-a-fit", icon: XCircle, countKey: "not_fit" },
    ],
  },
  {
    label: "Setup",
    items: [
      { title: "Career Profile", url: "/settings", icon: SlidersHorizontal, countKey: null },
      { title: "AI Lab", url: "/ai-lab", icon: FlaskConical, countKey: null },
    ],
  },
];


export function AppSidebar({ profile, onProfileUpdate, counts, isGuest, onExitGuest }: AppSidebarProps) {
  const { user, signOut } = useAuth();
  return (
    <Sidebar>
      <SidebarHeader className="p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="h-8 w-8 rounded-md bg-primary/10 text-primary flex items-center justify-center flex-shrink-0">
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-semibold tracking-tight truncate">Seek Smarter</h1>
              <p className="text-xs text-muted-foreground truncate">
                Your morning briefing
              </p>
            </div>
          </div>
          <ThemeToggle />
        </div>
        {isGuest && (
          <Badge variant="secondary" className="mt-3 w-fit text-[10px]">
            Guest demo
          </Badge>
        )}
      </SidebarHeader>

      <SidebarContent>
        {navGroups.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton asChild>
                      <NavLink
                        to={item.url}
                        end={item.url === "/"}
                        data-testid={item.testId}
                        className="flex items-center gap-3 px-3 py-2 rounded-md hover:bg-sidebar-accent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        activeClassName="bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                      >
                        <item.icon className="h-4 w-4" />
                        <span className="flex-1">{item.title}</span>
                        {item.countKey && (counts[item.countKey] ?? 0) > 0 && (
                          <Badge variant="secondary" className="text-xs px-2 py-0">
                            {counts[item.countKey]}
                          </Badge>
                        )}
                      </NavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}


        <Separator className="my-2" />

        <SidebarGroup>
          <SidebarGroupLabel>Resume</SidebarGroupLabel>
          <SidebarGroupContent className="px-2">
            <ResumeUpload profile={profile} onProfileUpdate={onProfileUpdate} />
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="p-4 space-y-3">
        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          <div className="bg-muted/50 rounded-lg p-2">
            <div className="font-semibold">{counts.applied}</div>
            <div className="text-muted-foreground">Applied</div>
          </div>
          <div className="bg-muted/50 rounded-lg p-2">
            <div className="font-semibold">{counts.interview}</div>
            <div className="text-muted-foreground">Interview</div>
          </div>
          <div className="bg-muted/50 rounded-lg p-2">
            <div className="font-semibold">{counts.offer}</div>
            <div className="text-muted-foreground">Offers</div>
          </div>
        </div>
        {isGuest ? (
          <div className="flex items-center gap-2">
            <div className="flex-1 truncate text-xs text-muted-foreground">
              Guest demo
            </div>
            <Button variant="ghost" size="icon" onClick={onExitGuest} title="Exit demo">
              <DoorOpen className="h-4 w-4" />
            </Button>
          </div>
        ) : user ? (
          <div className="flex items-center gap-2">
            <div className="flex-1 truncate text-xs text-muted-foreground" title={user.email ?? ""}>
              {user.email}
            </div>
            <Button variant="ghost" size="icon" onClick={signOut} title="Sign out">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        ) : null}
      </SidebarFooter>
    </Sidebar>
  );
}
