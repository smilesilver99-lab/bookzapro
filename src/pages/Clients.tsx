import { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Plus, Search, Filter, Download, Edit2, Trash2, Calendar as CalendarIcon, RotateCcw, MoreHorizontal, FileText, Phone, Mail, X } from 'lucide-react';
import { format } from 'date-fns';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { es, enUS, fr } from 'date-fns/locale';
import { DateRange } from "react-day-picker";
import { cn, formatPhoneNumber, getAvatarColorClasses, CLIENTS_GRID_COLUMNS } from "@/lib/utils";
import { useApp, useTranslation } from '@/contexts/AppContext';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { ClientModal } from '@/components/clients/ClientModal';
import { DeleteClientModal } from '@/components/clients/DeleteClientModal';
import { ExportModal } from '@/components/shared/ExportModal';
import { CreateAppointmentModal } from '@/components/appointments/CreateAppointmentModal';
import { toast } from '@/components/ui/sonner';
import { supabase } from '@/lib/supabase';
import { clientsApi } from '@/lib/api';

interface Client {
  id: string;
  client_name: string;
  client_phone_number: string;
  client_email: string;
  registration_date: string;
  client_language: string;
  client_state: 'Active' | 'Inactive';
  notes: string;
}

export default function ClientsPage() {
  const { user, businessInfo, language, theme } = useApp();
  const t = useTranslation();
  const [isLoading, setIsLoading] = useState(true);
  const [clients, setClients] = useState<Client[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [goToPage, setGoToPage] = useState('');

  const handleGoToPage = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      const pageNum = parseInt(goToPage);
      if (!isNaN(pageNum) && pageNum >= 1 && pageNum <= totalPages) {
        setCurrentPage(pageNum);
        setGoToPage('');
      }
    }
  };

  const getPaginationItems = () => {
    const items: (number | string)[] = [];
    const maxVisible = 7;

    if (totalPages <= maxVisible) {
      for (let i = 1; i <= totalPages; i++) items.push(i);
    } else {
      items.push(1);
      if (currentPage > 3) items.push('...');
      const start = Math.max(2, currentPage - 1);
      const end = Math.min(totalPages - 1, currentPage + 1);
      for (let i = start; i <= end; i++) {
        if (i > 1 && i < totalPages) items.push(i);
      }
      if (currentPage < totalPages - 2) items.push('...');
      items.push(totalPages);
    }
    return Array.from(new Set(items));
  };
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [date, setDate] = useState<DateRange | undefined>(undefined);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 40;

  const [showClientModal, setShowClientModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showCreateAppointmentModal, setShowCreateAppointmentModal] = useState(false);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [selectedClientForAppointment, setSelectedClientForAppointment] = useState<Client | null>(null);
  const [clientToDeactivate, setClientToDeactivate] = useState<Client | null>(null);
  const [clientToActivate, setClientToActivate] = useState<Client | null>(null);
  const [hoveredRow, setHoveredRow] = useState<string | null>(null);
  const [searchParams] = useSearchParams();
  const selectedClientId = searchParams.get('selected');

  // Responsive grid columns: keep notes column width until <=959px, then allow it to shrink down to 35px
  const [gridCols, setGridCols] = useState<string>(CLIENTS_GRID_COLUMNS);

  useEffect(() => {
    const smallVariant = CLIENTS_GRID_COLUMNS.replace('minmax(150px, 18%)', 'minmax(35px, 18%)');
    function updateGrid() {
      setGridCols(window.innerWidth <= 959 ? smallVariant : CLIENTS_GRID_COLUMNS);
    }
    updateGrid();
    window.addEventListener('resize', updateGrid);
    return () => window.removeEventListener('resize', updateGrid);
  }, []);

  const dateLocale = language === 'es' ? es : language === 'fr' ? fr : enUS;

  useEffect(() => {
    fetchClients();
  }, []);

  const queryClient = useQueryClient();

  const fetchClients = async () => {
    setIsLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      console.log('Current Session:', session); // DEBUG LOG checking auth

      const { data, error } = await supabase
        .from('client')
        .select('*')
        .order('registration_date', { ascending: false });

      console.log('Supabase Clients Fetch Data (VERSION CHECK 3):', data);
      console.log('Supabase Clients Fetch Error (VERSION CHECK 3):', error);

      if (error) {
        console.error('Supabase Error Detailed:', JSON.stringify(error, null, 2));
        toast.error(`Supabase Error: ${error.message || error.details || 'Unknown error'}`);
        throw error;
      }

      const mappedClients: Client[] = (data || []).map((item) => ({
        id: item.id,
        client_name: item.client_name || 'No Name',
        client_phone_number: item.client_phone_number || '',
        client_email: item.client_email || '',
        registration_date: item.registration_date || new Date().toISOString(),
        client_language: item.client_language || 'es',
        client_state: (item.client_state && item.client_state.toLowerCase() === 'inactive') ? 'Inactive' : 'Active',
        notes: item.Notes || item.notes || '',
      }));

      console.log('Mapped Clients Preview:', mappedClients.slice(0, 3)); // DEBUG LOG

      setClients(mappedClients);
    } catch (error) {
      console.error('Error fetching clients:', error);
      toast.error(t('error'));
    } finally {
      setIsLoading(false);
    }
  };

  const filteredClients = useMemo(() => {
    return clients.filter((client) => {
      // Search filter
      const searchLower = searchQuery.toLowerCase();

      const nameLower = client.client_name.toLowerCase();
      // Match if the full name starts with query OR if any specific word (e.g. Last Name) starts with query
      const matchesName = nameLower.startsWith(searchLower) || nameLower.split(/\s+/).some(part => part.startsWith(searchLower));

      const matchesEmail = client.client_email.toLowerCase().startsWith(searchLower);
      const matchesPhone = client.client_phone_number.includes(searchQuery);

      const matchesSearch = matchesName || matchesEmail || matchesPhone;

      // Status filter
      const matchesStatus =
        statusFilter === 'all' || client.client_state.toLowerCase() === statusFilter.toLowerCase();

      // Date filter
      let matchesDate = true;
      if (date?.from || date?.to) {
        const regDate = new Date(client.registration_date);
        // Normalize time elements for accurate day comparison
        regDate.setHours(0, 0, 0, 0);

        if (date.from) {
          const fromDate = new Date(date.from);
          fromDate.setHours(0, 0, 0, 0);
          matchesDate = regDate >= fromDate;
        }
        if (date.to && matchesDate) {
          const toDate = new Date(date.to);
          toDate.setHours(23, 59, 59, 999);
          matchesDate = regDate <= toDate;
        }
      }

      return matchesSearch && matchesStatus && matchesDate;
    });
  }, [clients, searchQuery, statusFilter, date]);

  const getStatusColor = (status: string) => {
    const lowerStatus = status.toLowerCase();
    switch (lowerStatus) {
      case 'active':
        return 'bg-green-100 text-green-800 border border-green-400 shadow-md hover:bg-green-500 hover:text-white dark:bg-green-900/40 dark:text-green-300 dark:border-green-700 dark:hover:bg-green-600 dark:hover:text-white transition-colors duration-200';
      case 'inactive':
        return 'bg-red-100 text-red-800 border border-red-400 shadow-md hover:bg-red-500 hover:text-white dark:bg-red-900/40 dark:text-red-300 dark:border-red-700 dark:hover:bg-red-600 dark:hover:text-white transition-colors duration-200';
      default:
        return 'bg-gray-100 text-gray-800 border border-gray-400 shadow-md hover:bg-gray-500 hover:text-white dark:bg-gray-900/40 dark:text-gray-300 dark:border-gray-700 dark:hover:bg-gray-600 dark:hover:text-white transition-colors duration-200';
    }
  };

  const getLanguageLabel = (langCode: string) => {
    const languageMap: { [key: string]: string } = {
      'es': 'Español',
      'en': 'English',
      'fr': 'Français',
    };
    return languageMap[langCode] || langCode;
  };

  const getLanguageColor = (langCode: string) => {
    const colorMap: { [key: string]: string } = {
      'es': 'bg-orange-100 text-orange-800 border border-orange-300 dark:bg-orange-900/30 dark:text-orange-300 dark:border-orange-600',
      'en': 'bg-purple-100 text-purple-800 border border-purple-300 dark:bg-purple-900/30 dark:text-purple-300 dark:border-purple-600',
      'fr': 'bg-yellow-100 text-yellow-800 border border-yellow-300 dark:bg-yellow-900/30 dark:text-yellow-300 dark:border-yellow-600',
    };
    return colorMap[langCode] || 'bg-slate-100 text-slate-800 border border-slate-300 dark:bg-slate-900/30 dark:text-slate-300 dark:border-slate-600';
  };

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter, date]);

  const totalPages = Math.ceil(filteredClients.length / itemsPerPage);
  const paginatedClients = filteredClients.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  useEffect(() => {
    if (!selectedClientId) return;
    const idx = filteredClients.findIndex((c) => c.id === selectedClientId);
    if (idx === -1) return;
    const page = Math.floor(idx / itemsPerPage) + 1;
    setCurrentPage(page);
    setTimeout(() => {
      const el = document.getElementById(`client-row-${selectedClientId}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 150);
  }, [filteredClients, selectedClientId]);

  const hasActiveFilters = searchQuery || statusFilter !== 'all' || date;

  const clearFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setDate(undefined);
  };

  const executeStatusChange = async (client: Client, newState: 'Active' | 'Inactive') => {
    try {
      // Optimistic update
      setClients((prev) =>
        prev.map((c) => (c.id === client.id ? { ...c, client_state: newState } : c))
      );

      // Update in Supabase
      const { error } = await supabase
        .from('client')
        .update({ client_state: newState })
        .eq('id', client.id);

      if (error) throw error;

      // Send to n8n for state change
      const n8nResponse = await clientsApi.updateClient(
        user?.id || '',
        businessInfo?.id || '',
        businessInfo?.business_name || '',
        client.id,
        client.client_name,
        client.client_email,
        client.client_phone_number,
        client.notes,
        client.client_language,
        user?.full_name || '',
        user?.role || '',
        newState === 'Inactive' ? 'inactive' : 'active'
      );

      if (!n8nResponse.success || n8nResponse.data?.action !== 'completed' || n8nResponse.data?.success !== true) {
        throw new Error(n8nResponse.error || 'Error updating client status in n8n: Invalid response');
      }

      const stateLabel = newState === 'Active' ? t('active') : t('inactive');
      toast.success(`${t('client_updated')}: ${stateLabel}`);
    } catch (error) {
      console.error('Error updating status:', error);
      // Rollback
      setClients((prev) =>
        prev.map((c) => (c.id === client.id ? { ...c, client_state: client.client_state } : c))
      );
      toast.error(t('error'));
    }
  };

  const handleStatusToggle = async (client: Client) => {
    const newState = client.client_state === 'Active' ? 'Inactive' : 'Active';

    if (newState === 'Inactive') {
      setClientToDeactivate(client);
    } else if (newState === 'Active') {
      setClientToActivate(client);
    } else {
      executeStatusChange(client, newState);
    }
  };

  const confirmDeactivation = () => {
    if (clientToDeactivate) {
      executeStatusChange(clientToDeactivate, 'Inactive');
      setClientToDeactivate(null);
    }
  };

  const confirmActivation = () => {
    if (clientToActivate) {
      executeStatusChange(clientToActivate, 'Active');
      setClientToActivate(null);
    }
  };

  const handleEdit = (client: Client) => {
    setSelectedClient(client);
    setShowClientModal(true);
  };

  const getExportData = () => {
    const formatDateByLanguage = (dateStr: string) => {
      try {
        const date = new Date(dateStr);
        const day = date.getDate().toString().padStart(2, '0');
        const month = (date.getMonth() + 1).toString().padStart(2, '0');
        const year = date.getFullYear();

        if (language === 'es' || language === 'fr') {
          return `${day}/${month}/${year}`;
        } else if (language === 'en') {
          return `${month}/${day}/${year}`;
        }
        return `${day}/${month}/${year}`;
      } catch {
        return dateStr;
      }
    };

    const getTranslatedLabels = () => {
      const translations = {
        es: {
          name: 'Nombre',
          phone: 'Teléfono',
          email: 'Email',
          registration_date: 'Fecha de Registro',
          state: 'Estado',
          notes: 'Notas'
        },
        en: {
          name: 'Name',
          phone: 'Phone',
          email: 'Email',
          registration_date: 'Registration Date',
          state: 'Status',
          notes: 'Notes'
        },
        fr: {
          name: 'Nom',
          phone: 'Téléphone',
          email: 'Email',
          registration_date: 'Date d\'Inscription',
          state: 'Statut',
          notes: 'Notes'
        }
      };
      return translations[language];
    };

    const labels = getTranslatedLabels();

    const stateTranslations = {
      es: { Active: 'Activo', Inactive: 'Inactivo' },
      en: { Active: 'Active', Inactive: 'Inactive' },
      fr: { Active: 'Actif', Inactive: 'Inactif' }
    };

    const exportColumns = [
      { key: 'client_name', label: labels.name },
      { key: 'client_phone_number', label: labels.phone },
      { key: 'client_email', label: labels.email },
      { key: 'registration_date', label: labels.registration_date },
      { key: 'client_state', label: labels.state },
      { key: 'notes', label: labels.notes }
    ];

    const exportData = filteredClients.map(client => ({
      client_name: client.client_name,
      client_phone_number: formatPhoneNumber(client.client_phone_number) || '—',
      client_email: client.client_email || '—',
      registration_date: client.registration_date ? formatDateByLanguage(client.registration_date) : '—',
      client_state: stateTranslations[language][client.client_state as keyof typeof stateTranslations['es']] || client.client_state,
      notes: client.notes || '—'
    }));

    return { data: exportData, columns: exportColumns };
  };

  const handleDelete = (client: Client) => {
    setSelectedClient(client);
    setShowDeleteModal(true);
  };

  const handleCreateAppointment = (client: Client) => {
    // Navigate to appointments with client pre-selected
    setSelectedClientForAppointment(client);
    setShowCreateAppointmentModal(true);
  };

  const handleClientSaved = () => {
    setShowClientModal(false);
    setSelectedClient(null);
    fetchClients();
    try {
      queryClient.invalidateQueries({ queryKey: ['recentClients'] });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
    } catch (e) {
      console.debug('QueryClient invalidate error', e);
    }
    try {
      window.dispatchEvent(new CustomEvent('neat:dataChanged'));
    } catch (e) {
      console.debug('Failed to dispatch neat:dataChanged', e);
    }
  };

  const handleClientDeleted = () => {
    setShowDeleteModal(false);
    setSelectedClient(null);
    setClients((prev) => prev.filter((c) => c.id !== selectedClient?.id));
    toast.success('Cliente eliminado');
    try {
      queryClient.invalidateQueries({ queryKey: ['recentClients'] });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
    } catch (e) {
      console.debug('QueryClient invalidate error', e);
    }
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  // use shared getAvatarColorClasses from utils for consistent avatar colors

  return (
    <AppLayout showSearch={false} mainClassName="p-0" pageTitle={t('clients')} pageDescription={t('clients_description')}>
      {/* Sticky Header Container */}
      <div className="sticky top-0 z-20 bg-background px-2 sm:px-3 md:px-2 xl:px-10 2xl:px-14 pt-0 sm:pt-4 pb-2 flex flex-col gap-3">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="hidden sm:block">
            <h1 className="text-2xl md:text-3xl font-bold">{t('clients')}</h1>
            <p className="text-muted-foreground mt-1">{t('clients_description')}</p>
          </div>
            <div className="flex gap-2">
              <div className="hidden sm:flex">
                <Button variant="outline" onClick={() => setShowExportModal(true)}>
                  <Download className="mr-2 h-4 w-4" />
                  {t('export')}
                </Button>
              </div>
              <div className="hidden sm:flex">
                <Button
                  onClick={() => {
                    setSelectedClient(null);
                    setShowClientModal(true);
                  }}
                  className="gradient-primary text-primary-foreground"
                >
                  <Plus className="mr-2 h-4 w-4" />
                  {t('new_client')}
                </Button>
              </div>
            </div>
        </div>

        {/* Filters - Grouped visually (single-line, horizontal scroll on small screens) */}
        <div className="relative bg-muted/50 rounded-lg border border-border/50 px-3 py-2 space-y-2 max-[395px]:px-2 max-[395px]:py-1">
          <div className="flex flex-row flex-nowrap gap-2 items-center min-w-0 overflow-x-auto max-[375px]:gap-1">
            <div className="relative flex-1 min-w-0 max-w-[220px] max-[375px]:max-w-[140px] max-[320px]:max-w-[110px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-500" />
              <Input
                placeholder={t('search_clients')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 w-full truncate overflow-hidden whitespace-nowrap text-sm"
              />
            </div>
            <div className="flex gap-1 flex-shrink-0">
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    id="date"
                    variant={"outline"}
                    className={cn(
                          "w-[140px] sm:w-[180px] md:w-[300px] max-w-[300px] min-w-0 justify-start text-left font-normal truncate overflow-hidden whitespace-nowrap text-sm max-[375px]:w-[120px] max-[320px]:w-[100px]",
                          !date && "text-muted-foreground"
                        )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {date?.from ? (
                      date.to ? (
                        <span className="truncate">{(typeof window !== 'undefined' && window.innerWidth <= 989)
                          ? `${format(date.from, 'dd/MM/yy')} - ${format(date.to, 'dd/MM/yy')}`
                          : `${format(date.from, "LLL dd, y")} - ${format(date.to, "LLL dd, y")}`}
                        </span>
                      ) : (
                        <span className="truncate">{(typeof window !== 'undefined' && window.innerWidth <= 989) ? format(date.from, 'dd/MM/yy') : format(date.from, "LLL dd, y")}</span>
                      )
                    ) : (
                      <span className="truncate">{t('select_date_range') || 'Seleccionar Rango de Fechas'}</span>
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    initialFocus
                    mode="range"
                    defaultMonth={date?.from}
                    selected={date}
                    onSelect={setDate}
                    numberOfMonths={2}
                    locale={dateLocale}
                  />
                </PopoverContent>
              </Popover>
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-36 max-[850px]:w-32 max-[720px]:w-28 max-[560px]:w-24 max-[375px]:w-20 max-[320px]:w-16 flex-shrink-0 text-sm">
                <SelectValue placeholder={t('status')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('all')}</SelectItem>
                <SelectItem value="active">
                  <div className="flex items-center gap-2">
                    <Badge className={getStatusColor('Active')}>{t('active')}</Badge>
                  </div>
                </SelectItem>
                <SelectItem value="inactive">
                  <div className="flex items-center gap-2">
                    <Badge className={getStatusColor('Inactive')}>{t('inactive')}</Badge>
                  </div>
                </SelectItem>
              </SelectContent>
            </Select>
            {hasActiveFilters && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" onClick={clearFilters}>
                    <RotateCcw className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{t('clear_filters')}</TooltipContent>
              </Tooltip>
            )}
          </div>
        </div>

        {/* Desktop header for clients (only on md+) */}
        <div className="hidden min-[850px]:block">
            <div className="rounded-lg border border-border bg-card mb-0 shadow-md">
            <div className="grid items-center text-sm font-medium text-muted-foreground px-4 py-2 gap-1 h-9" style={{ gridTemplateColumns: gridCols }}>
              <div>{t('client_name')}</div>
              <div>{t('client_phone')}</div>
              <div>{t('client_email')}</div>
              <div>Idioma</div>
              <div className="text-center -translate-x-2">{t('client_status')}</div>
                <div className="max-[959px]:hidden">{t('client_notes')}</div>
              <div className="text-center -translate-x-1"><span className="invisible">{t('actions')}</span></div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="space-y-2 pb-8 mt-1 px-2 sm:px-3 md:px-2 xl:px-10 2xl:px-14">
        <div className="space-y-2 md:mt-0">
          {isLoading ? (
            [...Array(5)].map((_, i) => (
              <Card key={i}>
                <CardContent className="p-0.5 md:p-1">
                  <Skeleton className="h-10 w-full" />
                </CardContent>
              </Card>
            ))
          ) : filteredClients.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center">
                <div className="flex flex-col items-center justify-center pt-4 pb-4 sm:pt-6 sm:pb-6 text-center">
                  <div className="mt-2 mb-2 sm:mt-4 sm:mb-4 mx-auto max-w-[140px] sm:max-w-[180px] md:max-w-[220px] lg:max-w-[260px]">
                    <img src={theme === 'dark' ? '/assets/no-clients-dark.svg' : '/assets/no-clients.svg'} alt={t('no_recent_clients') || 'No clients'} className="h-[150px] sm:h-[179px] w-auto object-top" />
                  </div>
                  <div className="text-sm md:text-base font-medium mt-1 sm:mt-3">{t('clients.empty.title')}</div>
                  <p className="text-xs md:text-sm text-muted-foreground mt-1 sm:mt-2 max-w-xs md:max-w-md md:whitespace-nowrap">{t('clients.empty.description')}</p>
                  <Button
                    variant="link"
                    className="mt-1 sm:mt-3"
                    onClick={() => {
                      setSelectedClient(null);
                      setShowClientModal(true);
                    }}
                  >
                    {t('new_client')}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            paginatedClients.map((client) => (
              <Card
                id={`client-row-${client.id}`}
                key={client.id}
                className={cn(
                  "card-hover cursor-pointer group",
                  client.id === selectedClientId ? 'ring-2 ring-blue-400/40' : ''
                )}
                onClick={() => handleEdit(client)}
              >
                <CardContent className="p-0.5 md:p-2">
                  {/* DESKTOP LAYOUT (md+) */}
                  <div className="hidden min-[850px]:grid items-center text-sm px-0 py-0 gap-1" style={{ gridTemplateColumns: gridCols }}>
                    {/* NAME */}
                    <div className="font-medium">
                      <div className="flex items-center gap-2">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${getAvatarColorClasses(client.client_name)}`}>
                          <span className="text-xs font-bold">{getInitials(client.client_name)}</span>
                        </div>
                        {client.client_name}
                      </div>
                    </div>
                    {/* PHONE */}
                    <div className="text-muted-foreground">{formatPhoneNumber(client.client_phone_number)}</div>
                    {/* EMAIL */}
                    <div className="truncate text-muted-foreground" title={client.client_email}>{client.client_email || '-'}</div>
                    {/* LANGUAGE */}
                    <div>
                      <Badge variant="outline" className={getLanguageColor(client.client_language || 'es')}>
                        {getLanguageLabel(client.client_language || 'es')}
                      </Badge>
                    </div>
                    {/* STATUS */}
                    <div className="flex items-center justify-center">
                      <Badge
                        variant="outline"
                        className={`badge-prominent cursor-pointer transition-colors border-transparent ${getStatusColor(client.client_state)}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleStatusToggle(client);
                        }}
                      >
                        {t(client.client_state.toLowerCase())}
                      </Badge>
                    </div>
                    {/* NOTES - show full text on wide screens, icon with tooltip on <=959px */}
                      <div className="truncate text-muted-foreground">
                        <div className="max-[959px]:hidden">
                          {client.notes ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <div className="truncate cursor-help">{client.notes}</div>
                              </TooltipTrigger>
                              <TooltipContent side="left">
                                <p className="max-w-xs break-words">{client.notes}</p>
                              </TooltipContent>
                            </Tooltip>
                          ) : (
                            '-'
                          )}
                        </div>

                        <div className="hidden max-[959px]:flex items-center justify-start pl-2">
                          {client.notes ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Popover>
                                  <PopoverTrigger asChild>
                                    <button title={t('notes')} onClick={(e) => { e.stopPropagation(); }} aria-label={t('client_notes')} className="h-8 w-8 flex items-center justify-start pl-1">
                                      <FileText className="h-4 w-4 text-muted-foreground" />
                                    </button>
                                  </PopoverTrigger>
                                  <PopoverContent className="w-auto p-2 relative pr-8" align="start">
                                    <PopoverPrimitive.Close asChild>
                                      <button onClick={(e) => { e.stopPropagation(); }} className="absolute top-3 right-3 p-1 rounded-full bg-transparent hover:bg-muted/40 transition-colors">
                                        <X className="h-3 w-3 text-muted-foreground" />
                                      </button>
                                    </PopoverPrimitive.Close>
                                    <div className="text-sm max-w-xs break-words">{client.notes}</div>
                                  </PopoverContent>
                                </Popover>
                              </TooltipTrigger>
                              <TooltipContent>{t('notes')}</TooltipContent>
                            </Tooltip>
                          ) : (
                            <div className="h-8 w-8" aria-hidden />
                          )}
                        </div>
                      </div>
                    {/* ACTIONS */}
                    <div className="text-right">
                      <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={(e) => e.stopPropagation()}>
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={(e) => { e.stopPropagation(); handleEdit(client); }}>
                              <Edit2 className="mr-2 h-4 w-4" />
                              {t('edit_client')}
                            </DropdownMenuItem>
                            {client.client_state?.toLowerCase() === 'active' && (
                              <DropdownMenuItem onClick={(e) => { e.stopPropagation(); handleCreateAppointment(client); }}>
                                <CalendarIcon className="mr-2 h-4 w-4" />
                                {t('create_appointment')}
                              </DropdownMenuItem>
                            )}
                            {user?.role === 'admin' && (
                              <DropdownMenuItem className="text-destructive" onClick={(e) => { e.stopPropagation(); handleDelete(client); }}>
                                <Trash2 className="mr-2 h-4 w-4" />
                                {t('delete_client')}
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>
                  </div>

                  {/* MOBILE LAYOUT (< 850px) - avatar centered vertically */}
                  <div className="min-[850px]:hidden px-0 pt-1 pb-1 leading-tight">
                    <div className="flex items-center gap-4">
                      <div className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 ml-1 ${getAvatarColorClasses(client.client_name)}`}>
                        <span className="text-sm font-bold">{getInitials(client.client_name)}</span>
                      </div>

                      <div className="flex-1">
                        <div className="flex items-center justify-between">
                          <div className="font-semibold text-sm leading-tight truncate">{client.client_name}</div>
                        </div>

                        <div className="mt-0 text-sm leading-tight">
                          <div className="flex items-center gap-2 text-sm text-muted-foreground leading-tight">
                            <Phone className="h-3 w-3 text-muted-foreground" />
                            <span className="truncate text-sm leading-tight">{formatPhoneNumber(client.client_phone_number) || '-'}</span>
                          </div>
                          {client.client_email ? (
                            <div className="flex items-center gap-2 text-sm text-muted-foreground mt-0.5 leading-tight">
                              <Mail className="h-3 w-3 text-muted-foreground" />
                              <span className="truncate text-sm leading-tight">{client.client_email}</span>
                            </div>
                          ) : null}
                          {/* Language and status badges moved under contact info for mobile */}
                          <div className="mt-2 flex items-center gap-2">
                            <Badge variant="outline" className={`${getLanguageColor(client.client_language || 'es')} text-xs px-2 py-0.5`}>
                              {getLanguageLabel(client.client_language || 'es')}
                            </Badge>

                            <Badge
                              variant="outline"
                              className={`border-transparent ${getStatusColor(client.client_state)} text-xs px-2 py-0.5`}
                              onClick={(e) => { e.stopPropagation(); handleStatusToggle(client); }}
                            >
                              {t(client.client_state.toLowerCase())}
                            </Badge>
                          </div>
                        </div>
                      </div>

                      <div className="flex-shrink-0 flex items-center gap-2 ml-2">
                        {client.notes ? (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Popover>
                                <PopoverTrigger asChild>
                                  <button title={t('notes')} onClick={(e) => { e.stopPropagation(); }} aria-label={t('notes') || 'Notas'} className="h-8 w-8 flex items-center justify-center">
                                    <FileText className="h-4 w-4 text-muted-foreground" />
                                  </button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-2 relative pr-8" align="start">
                                  <PopoverPrimitive.Close asChild>
                                    <button onClick={(e) => { e.stopPropagation(); }} className="absolute top-3 right-3 p-1 rounded-full bg-transparent hover:bg-muted/40 transition-colors">
                                      <X className="h-3 w-3 text-muted-foreground" />
                                    </button>
                                  </PopoverPrimitive.Close>
                                  <div className="text-sm max-w-xs break-words">{client.notes}</div>
                                </PopoverContent>
                              </Popover>
                            </TooltipTrigger>
                            <TooltipContent>{t('notes')}</TooltipContent>
                          </Tooltip>
                        ) : null}

                        <div>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={(e) => e.stopPropagation()}>
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={(e) => { e.stopPropagation(); handleEdit(client); }}>
                                <Edit2 className="mr-2 h-4 w-4" />
                                {t('edit_client')}
                              </DropdownMenuItem>
                              {client.client_state?.toLowerCase() === 'active' && (
                                <DropdownMenuItem onClick={(e) => { e.stopPropagation(); handleCreateAppointment(client); }}>
                                  <CalendarIcon className="mr-2 h-4 w-4" />
                                  {t('create_appointment')}
                                </DropdownMenuItem>
                              )}
                              {user?.role === 'admin' && (
                                <DropdownMenuItem className="text-destructive" onClick={(e) => { e.stopPropagation(); handleDelete(client); }}>
                                  <Trash2 className="mr-2 h-4 w-4" />
                                  {t('delete_client')}
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>


        {/* Pagination Container */}
        {filteredClients.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 px-2 sm:px-3 md:px-2 xl:px-10 2xl:px-14 py-4 mt-6 border-t border-border/10">
            <div className="text-sm text-muted-foreground order-2 sm:order-1">
              {t('showing')} {((currentPage - 1) * itemsPerPage) + 1}–{Math.min(currentPage * itemsPerPage, filteredClients.length)} {t('of')} {filteredClients.length} {t('clients')}
            </div>
            {totalPages > 1 && (
              <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6 order-1 sm:order-2">
                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="h-9 w-9 p-0"
                  >
                    ←
                  </Button>
                  {getPaginationItems().map((item, index) => (
                    typeof item === 'number' ? (
                      <Button
                        key={index}
                        variant={currentPage === item ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => setCurrentPage(item)}
                        className="h-9 w-9 p-0 hidden sm:inline-flex"
                      >
                        {item}
                      </Button>
                    ) : (
                      <span key={index} className="h-9 w-9 flex items-center justify-center text-muted-foreground select-none hidden sm:flex">
                        ...
                      </span>
                    )
                  ))}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="h-9 w-9 p-0"
                  >
                    →
                  </Button>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-sm text-muted-foreground whitespace-nowrap">
                    {language === 'es' ? 'Ir a la página:' : language === 'fr' ? 'Aller à la page:' : 'Go to page:'}
                  </span>
                  <Input
                    type="number"
                    min={1}
                    max={totalPages}
                    value={goToPage}
                    onChange={(e) => setGoToPage(e.target.value)}
                    onKeyDown={handleGoToPage}
                    className="h-8 w-16"
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modals */}
      <ClientModal
        open={showClientModal}
        onOpenChange={setShowClientModal}
        client={selectedClient}
        onSuccess={handleClientSaved}
      />
      {/* Floating action button for mobile: new client */}
      <div className="sm:hidden fixed bottom-4 right-20 z-50">
        <Button
          aria-label={t('export')}
          onClick={() => setShowExportModal(true)}
          className="w-10 h-10 p-0 rounded-full flex items-center justify-center shadow-sm bg-card text-muted-foreground border border-border"
        >
          <Download className="h-4 w-4" />
        </Button>
      </div>

      <div className="sm:hidden fixed bottom-4 right-4 z-50">
        <Button
          aria-label={t('new_client')}
          onClick={() => {
            setSelectedClient(null);
            setShowClientModal(true);
          }}
          className="w-14 h-14 p-0 rounded-full flex items-center justify-center shadow-lg gradient-primary text-primary-foreground"
        >
          <Plus className="h-6 w-6" />
        </Button>
      </div>
      <DeleteClientModal
        open={showDeleteModal}
        onOpenChange={setShowDeleteModal}
        client={selectedClient}
        onConfirm={handleClientDeleted}
      />
      <ExportModal
        open={showExportModal}
        onOpenChange={setShowExportModal}
        type="clients"
        data={getExportData().data}
        columns={getExportData().columns}
        language={language}
      />
      <CreateAppointmentModal
        open={showCreateAppointmentModal}
        onOpenChange={setShowCreateAppointmentModal}
        initialClient={selectedClientForAppointment}
        onSuccess={() => {
          setShowCreateAppointmentModal(false);
          setSelectedClientForAppointment(null);
          try {
            queryClient.invalidateQueries({ queryKey: ['appointments'] });
            queryClient.invalidateQueries({ queryKey: ['recentClients'] });
          } catch (e) {
            console.debug('QueryClient invalidate error', e);
          }
          try { window.dispatchEvent(new CustomEvent('neat:dataChanged')); } catch (e) { console.debug('dispatch error', e); }
        }}
      />

      <AlertDialog open={!!clientToDeactivate} onOpenChange={(open) => !open && setClientToDeactivate(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('confirm_deactivate_title')}</AlertDialogTitle>
            <AlertDialogDescription>{t('confirm_deactivate_description')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDeactivation} className="bg-primary text-primary-foreground hover:bg-primary/90">
              {t('confirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!clientToActivate} onOpenChange={(open) => !open && setClientToActivate(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('confirm_activate_title')?.replace('{name}', clientToActivate?.client_name || '')}</AlertDialogTitle>
            <AlertDialogDescription>{t('confirm_activate_description')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={confirmActivation} className="bg-primary text-primary-foreground hover:bg-primary/90">
              {t('confirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppLayout>
  );
}
