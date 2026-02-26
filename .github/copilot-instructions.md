# Copilot Instructions for Neat Space UI

## Project Overview

**Neat Space UI** is a React + TypeScript appointment/client management web application built with Vite, shadcn/ui, and Tailwind CSS. It's a multi-language (ES/EN/FR) business management platform integrated with n8n for backend automation and Supabase for authentication.

## Architecture & Data Flow

### Tech Stack
- **Frontend**: React 18 + TypeScript + Vite
- **UI Components**: shadcn/ui (based on Radix UI primitives)
- **Styling**: Tailwind CSS + PostCSS
- **State Management**: React Context API (`AppContext`) + TanStack React Query
- **Backend**: n8n webhooks (REST API via `callBackend()` function)
- **Auth**: Supabase (configured but mostly used for RLS policies)
- **Routing**: React Router v6 with protected routes

### Core Components & Modules

1. **AppContext** (`src/contexts/AppContext.tsx`) - Global state
   - Manages user, businessInfo, language (es/en/fr), theme
   - Provides `useApp()` and `useTranslation()` hooks
   - Handles auth state and i18n across the app

2. **API Layer** (`src/lib/api.ts`) - n8n Integration
   - Central `callBackend()` function that POSTs to n8n webhook
   - Action-based architecture: each API call has an `action` string (e.g., `get_clients`, `create_appointment`)
   - Always includes `user_id`, `business_id`, `local_date_iso`, and `timezone` in requests
   - Returns `ApiResponse<T>` with `success` boolean and optional `data` or `error`

3. **Pages** (under `src/pages/`)
   - **Login** - Auth entry point
   - **Dashboard** - Stats, agenda, quick appointment creation
   - **Clients** - Client CRUD operations
   - **Appointments** - Appointment management with calendar UI
   - **Calendar** - Visual calendar view
   - **Audit** - User action logging
   - **Settings** - Business configuration
   - All protected routes use `ProtectedRoute` wrapper in App.tsx

4. **Layout Components** (`src/components/layout/`)
   - **AppLayout** - Flex-based layout with sidebar (hidden on mobile) + header
   - **AppSidebar** - Navigation sidebar with links
   - **AppHeader** - Top bar with search & user menu

5. **Feature Components** (`src/components/`)
   - **appointments/** - `CreateAppointmentModal`, `AppointmentDetailModal`
   - **clients/** - `ClientModal`, `DeleteClientModal`
   - **shared/** - `ExportModal` for data exports
   - **ui/** - shadcn/ui component library (do not edit these, they're from shadcn)

## Key Conventions & Patterns

### 1. **Component Structure**
- Functional components with hooks (no class components)
- Props interfaces defined above component: `interface ComponentProps { ... }`
- Use `className` with clsx for conditional classes
- Import shadcn components from `@/components/ui/`

### 2. **State Management**
- Global state (user, businessInfo, language) → AppContext
- Component-level state → useState
- Server state (API responses) → TanStack React Query (QueryClient in App.tsx)
- Avoid passing props more than 3 levels deep; use context instead

### 3. **API Calls**
- All backend calls go through `callBackend()` in `src/lib/api.ts`
- Organize related calls in namespace objects (e.g., `dashboardApi`, `clientsApi`, `appointmentsApi`)
- Pattern:
  ```typescript
  export const featureApi = {
    getItems: (userId: string, businessId: string) =>
      callBackend({ action: 'get_items', user_id: userId, business_id: businessId }),
  };
  ```
- Always handle both `success` and error cases:
  ```typescript
  const response = await clientsApi.getClients(user.id, businessInfo.id);
  if (response.success) { /* ... */ } else { toast.error(response.error); }
  ```

### 4. **Internationalization (i18n)**
- Use `useTranslation()` hook to get the `t` function
- Translations defined in AppContext as nested objects by language code
- Key pattern: `dashboard: 'Panel de Control'` (es), `dashboard: 'Dashboard'` (en), etc.
- When adding UI text, add keys to all 3 languages in AppContext

### 5. **Styling & Theme**
- Use Tailwind classes exclusively; avoid inline styles
- Responsive design: use `hidden md:block` for sidebar, `md:p-6` for spacing
- Dark mode: defined in theme state, but CSS handled via Tailwind config
- shadcn components auto-respect theme via CSS variables

### 6. **Date Handling**
- Use `date-fns` for formatting: `format(date, 'yyyy-MM-dd', { locale: dateLocale })`
- Import locales: `import { es, enUS, fr } from 'date-fns/locale'`
- Always send ISO strings to backend: `new Date().toISOString()`
- Business timezone handled in `callBackend()` via `Intl.DateTimeFormat().resolvedOptions().timeZone`

### 7. **Component Patterns**
- **Modals**: Use `<Dialog>` from shadcn/ui with controlled `open` state
- **Forms**: Use `@hookform/resolvers` + form validation (see CreateAppointmentModal)
- **Tables**: Use shadcn `<Table>` component (in ui/table.tsx)
- **Loading states**: Use `<Skeleton>` components during fetch
- **Toasts**: Use `useToast()` hook for notifications (see Toaster + Sonner setup in App.tsx)

## Development Workflows

### Setup
```bash
bun install  # or npm install (project uses bun as package manager)
bun run dev  # Starts Vite dev server on port 8080
bun run build  # Production build
bun run lint  # ESLint check
```

### Adding a New Feature
1. **API endpoint**: Add function to `src/lib/api.ts` in appropriate namespace
2. **Page/Component**: Create in `src/pages/` or `src/components/`
3. **Context update**: If needs global state, add to AppContext
4. **Routing**: Register route in AppRoutes in App.tsx
5. **Navigation**: Add link in AppSidebar

### Debugging
- **State issues**: Check AppContext in React DevTools
- **API failures**: Check network tab; verify action name matches n8n workflow
- **Component rendering**: Use React DevTools Profiler
- **Styling**: Use Tailwind IntelliSense VS Code extension

## Important Gotchas & Considerations

1. **n8n Webhook URL**: Hardcoded in `src/lib/api.ts` - environment variable not used (should add VITE_ prefix for Vite env vars)
2. **Supabase Auth**: Set up but not actively used in most flows; consider removing if not needed
3. **Protected Routes**: Check `isAuthenticated` from context, not token directly
4. **Modal Performance**: Modals render full forms even when closed; consider lazy loading for heavy components
5. **Mobile Layout**: Sidebar is hidden (<768px); test responsive behavior in modals/tables
6. **Type Safety**: Always define interfaces for API responses; avoid `any` where possible

## File References

- **Core app entry**: [src/App.tsx](src/App.tsx#L1) - routing, providers setup
- **Global state**: [src/contexts/AppContext.tsx](src/contexts/AppContext.tsx#L1) - user, business, language, theme
- **API integration**: [src/lib/api.ts](src/lib/api.ts#L1) - n8n backend calls
- **Styling config**: [tailwind.config.ts](tailwind.config.ts), [postcss.config.js](postcss.config.js)
- **Build config**: [vite.config.ts](vite.config.ts) - note: lovable-tagger plugin in dev mode
- **Package manager**: [package.json](package.json) - uses bun; check scripts section

## Questions for Clarification?

Reach out if you need clarification on any section above—especially around n8n workflow structure, Supabase RLS policies, or specific UI component customizations.
