import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { lazy, Suspense } from "react";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Landing from "./pages/Landing";

const Dashboard = lazy(() => import("./pages/Dashboard"));
const Profile = lazy(() => import("./pages/Profile"));
const Resumes = lazy(() => import("./pages/Resumes"));
const ResumeDetail = lazy(() => import("./pages/ResumeDetail"));
const Projects = lazy(() => import("./pages/Projects"));
const Jobs = lazy(() => import("./pages/Jobs"));
const JobDetail = lazy(() => import("./pages/JobDetail"));
const NewInterview = lazy(() => import("./pages/NewInterview"));
const LiveInterview = lazy(() => import("./pages/LiveInterview"));
const Report = lazy(() => import("./pages/Report"));
const History = lazy(() => import("./pages/History"));
const Settings = lazy(() => import("./pages/Settings"));

function Router() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
          Loading console…
        </div>
      }
    >
      <Switch>
        <Route path="/" component={Landing} />
        <Route path="/dashboard" component={Dashboard} />
        <Route path="/profile" component={Profile} />
        <Route path="/resumes" component={Resumes} />
        <Route path="/resumes/:id" component={ResumeDetail} />
        <Route path="/projects" component={Projects} />
        <Route path="/jobs" component={Jobs} />
        <Route path="/jobs/:id" component={JobDetail} />
        <Route path="/interview/new" component={NewInterview} />
        <Route path="/interview/:id" component={LiveInterview} />
        <Route path="/report/:id" component={Report} />
        <Route path="/history" component={History} />
        <Route path="/settings" component={Settings} />
        <Route path="/404" component={NotFound} />
        <Route component={NotFound} />
      </Switch>
    </Suspense>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="dark">
        <TooltipProvider>
          <Toaster />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
