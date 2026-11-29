import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { AuthProvider } from "@/hooks/useAuth";
import { UserSettingsSync } from "@/components/theme/UserSettingsSync";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { MainLayout } from "@/components/layout/MainLayout";
import Inbox from "./pages/Inbox";
import Briefing from "./pages/Briefing";
import Home from "./pages/Home";
import Insights from "./pages/Insights";
import RunTrace from "./pages/RunTrace";
import JobDecision from "./pages/JobDecision";
import Today from "./pages/Today";
import Documents from "./pages/Documents";
import AssistantActivity from "./pages/AssistantActivity";

import Shortlist from "./pages/Shortlist";
import Applications from "./pages/Applications";
import NotAFit from "./pages/NotAFit";
import AILab from "./pages/AILab";
import Settings from "./pages/Settings";
import AuthPage from "./pages/Auth";
import Landing from "./pages/Landing";
import GuestEntry from "./pages/GuestEntry";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <AuthProvider>
            <UserSettingsSync />
            <Routes>
              <Route path="/landing" element={<Landing />} />
              <Route path="/guest" element={<GuestEntry />} />
              <Route path="/auth" element={<AuthPage />} />
              <Route
                element={
                  <RequireAuth>
                    <MainLayout />
                  </RequireAuth>
                }
              >
                <Route path="/today" element={<Today />} />
                <Route path="/documents" element={<Documents />} />
                <Route path="/assistant" element={<AssistantActivity />} />
                <Route path="/" element={<Home />} />
                <Route path="/briefing" element={<Briefing />} />
                <Route path="/insights" element={<Insights />} />
                <Route path="/run" element={<RunTrace />} />
                <Route path="/run/jobs/:jobId" element={<JobDecision />} />
                <Route path="/inbox" element={<Inbox />} />

                <Route path="/shortlist" element={<Shortlist />} />
                <Route path="/applications" element={<Applications />} />
                <Route path="/not-a-fit" element={<NotAFit />} />
                <Route path="/ai-lab" element={<AILab />} />
                <Route path="/settings" element={<Settings />} />
              </Route>
              <Route path="*" element={<NotFound />} />
            </Routes>
          </AuthProvider>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </ThemeProvider>
);

export default App;
