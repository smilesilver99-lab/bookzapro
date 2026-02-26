import { ReactNode, useState, useEffect, useRef } from 'react';
import { cn } from "@/lib/utils";
import { AppSidebar } from './AppSidebar';
import { Button } from '@/components/ui/button';
import { Menu } from 'lucide-react';


interface AppLayoutProps {
  children: ReactNode;
  onSearch?: (query: string) => void;
  searchPlaceholder?: string;
  showSearch?: boolean;
  mainClassName?: string;
  pageTitle?: string;
  pageDescription?: string;
  mobileHeaderActions?: ReactNode;
}

export function AppLayout({ children, onSearch, searchPlaceholder, showSearch = true, mainClassName, pageTitle, pageDescription, mobileHeaderActions }: AppLayoutProps) {
  // Calculate initial state BEFORE first render to avoid layout shift
  const initialIsAutoCollapsed = typeof window !== 'undefined' && window.innerWidth < 1280;
  const initialIsMobile = typeof window !== 'undefined' && window.innerWidth < 640;
  const [sidebarCollapsed, setSidebarCollapsed] = useState(initialIsAutoCollapsed);
  const [isAutoCollapsed, setIsAutoCollapsed] = useState(initialIsAutoCollapsed);
  const [isMobile, setIsMobile] = useState(initialIsMobile);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Auto-collapse sidebar when window is resized below a threshold
  useEffect(() => {
    const prevShouldCollapse = { current: initialIsAutoCollapsed };

    const handleResize = () => {
      const width = window.innerWidth;
      // Collapse sidebar when width is below 1280px (xl breakpoint)
      const shouldCollapse = width < 1280;
      const isMobileView = width < 640;

      // Track if we're in auto-collapse mode
      setIsAutoCollapsed(shouldCollapse);
      setIsMobile(isMobileView);

      // Only change sidebar collapsed state when the auto-collapse mode actually changes
      // This preserves manual user toggles while the viewport is being resized within the same mode
      if (shouldCollapse !== prevShouldCollapse.current) {
        setSidebarCollapsed(shouldCollapse);
        prevShouldCollapse.current = shouldCollapse;
      }

      // Close mobile menu on resize when leaving mobile view
      if (!isMobileView) {
        setMobileMenuOpen(false);
      }
    };

    // Add resize listener (don't call handleResize here since state is already initialized)
    window.addEventListener('resize', handleResize);

    // Cleanup
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return (
    <div className="flex h-screen w-full overflow-x-hidden bg-background">

      {/* Overlay cuando sidebar está expandida en modo auto-collapse o mobile menu abierto */}
      {((isAutoCollapsed && !sidebarCollapsed) || mobileMenuOpen) && (
        <div 
          className="fixed inset-0 bg-black/50 z-40"
          onClick={() => {
            setSidebarCollapsed(true);
            setMobileMenuOpen(false);
          }}
        />
      )}

      {/* Sidebar - Hidden on mobile (< 640px), shown from md (768px) onwards */}
      <aside 
        className={cn(
          "h-screen flex-shrink-0",
          // Mobile menu (< 640px)
          isMobile && mobileMenuOpen && "fixed top-0 left-0 z-[50] shadow-2xl w-64",
          isMobile && !mobileMenuOpen && "hidden",
          // Tablet and up (>= 640px)
          !isMobile && "md:block",
          !isMobile && !isAutoCollapsed && "transition-all duration-300 sticky top-0",
          !isMobile && isAutoCollapsed && !sidebarCollapsed && "fixed top-0 left-0 z-[50] shadow-2xl",
          !isMobile && isAutoCollapsed && sidebarCollapsed && "sticky top-0 z-[30]",
          !isMobile && (sidebarCollapsed ? "w-20" : "w-64")
        )}
        style={!isMobile && isAutoCollapsed && sidebarCollapsed ? { width: '5rem', minWidth: '5rem', maxWidth: '5rem' } : undefined}
      >
        <AppSidebar 
          collapsed={isMobile ? false : sidebarCollapsed}
          isAutoCollapsed={isAutoCollapsed}
          onCollapsedChange={(collapsed) => {
            if (isMobile) {
              setMobileMenuOpen(false);
            } else {
              setSidebarCollapsed(collapsed);
            }
          }} 
        />
      </aside>

      {/* Main */}
      <div 
        className={cn(
          "flex flex-1 flex-col",
          !isAutoCollapsed && "transition-all duration-300"
        )}
        style={isAutoCollapsed ? { transition: 'none' } : undefined}
      >
        {/* Mobile Header with Hamburger */}
        {isMobile && (pageTitle || pageDescription) && (
          <div className="sticky top-0 z-30 bg-background px-2 sm:px-3 md:px-2 xl:px-10 2xl:px-14 py-3">
            <div className="flex items-center gap-3">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setMobileMenuOpen(true)}
                className="shrink-0"
              >
                <Menu className="h-5 w-5" />
              </Button>
              <div className="min-w-0 flex-1">
                {pageTitle && <h1 className="text-xl font-bold truncate">{pageTitle}</h1>}
                {pageDescription && <p className="text-sm text-muted-foreground mt-1 whitespace-normal break-words">{pageDescription}</p>}
              </div>
            </div>
            {mobileHeaderActions && (
              <div className="mt-2 w-full">
                {mobileHeaderActions}
              </div>
            )}
          </div>
        )}

        <main className={cn("flex-1 overflow-y-auto", isMobile && "hide-scrollbar-mobile", !mainClassName && "p-4 md:p-6", mainClassName)}>
          {children}
        </main>
      </div>

    </div>
  );
}
