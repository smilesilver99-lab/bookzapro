import { useState, useEffect, cloneElement } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, RotateCcw, FileText, User, Calendar, Settings, Calendar as CalendarIcon, UserCircle, Zap, Tag, Check } from 'lucide-react';
import { format, isThisYear } from 'date-fns';
import { es, enUS, fr } from 'date-fns/locale';
import { supabase } from '@/lib/supabase';
import { DateRange } from "react-day-picker";
import { cn } from "@/lib/utils";
import { useApp, useTranslation } from '@/contexts/AppContext';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

interface AuditLog {
  id: string;
  action_type: string;
  category: string;
  title_es: string;
  title_en: string;
  title_fr: string;
  description_es: string;
  description_en: string;
  description_fr: string;
  user_id: string;
  created_at: string;
  business_users?: {
    full_name: string;
    role: string;
  } | null;
}

const ACTION_TYPES = ['create', 'update', 'delete', 'status_change'];
const ENTITY_TYPES = ['appointment', 'client', 'user', 'settings'];

export default function AuditPage() {
  const { user, language, theme } = useApp();
  const t = useTranslation();
  const [searchParams] = useSearchParams();
  const isPersonalMode = searchParams.get('mode') === 'personal';
  const [isLoading, setIsLoading] = useState(true);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [actionFilter, setActionFilter] = useState<string>('all');
  const [entityFilter, setEntityFilter] = useState<string>('all');
  const [date, setDate] = useState<DateRange | undefined>(undefined);
  const [currentPage, setCurrentPage] = useState(1);
  const [goToPage, setGoToPage] = useState('');
  const itemsPerPage = 50;

  const dateLocale = language === 'es' ? es : language === 'fr' ? fr : enUS;
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);
  const [showLogDialog, setShowLogDialog] = useState(false);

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

  useEffect(() => {
    fetchAuditLogs();
  }, []);

  const fetchAuditLogs = async () => {
    setIsLoading(true);
    try {
      // Fetch audit logs
      const { data: auditData, error: auditError } = await supabase
        .from('audit')
        .select('*')
        .order('created_at', { ascending: false });

      if (auditError) {
        console.error('Supabase error fetching audit logs:', auditError);
        setLogs([]);
        setIsLoading(false);
        return;
      }

      // Fetch all business users
      const { data: usersData, error: usersError } = await supabase
        .from('business_users')
        .select('user_id, full_name, role');

      if (usersError) {
        console.error('Supabase error fetching users:', usersError);
      }

      console.log('Audit data:', auditData);
      console.log('Users data:', usersData);

      // Create a map of user_id to user data
      const usersMap = new Map();
      if (usersData) {
        usersData.forEach(user => {
          usersMap.set(user.user_id, { full_name: user.full_name, role: user.role });
        });
      }

      console.log('Users map:', usersMap);

      // Combine audit logs with user data
      const logsWithUsers = (auditData || []).map(log => {
        const userData = usersMap.get(log.user_id);
        console.log(`Log user_id: ${log.user_id}, Found user:`, userData);
        return {
          ...log,
          business_users: userData || null
        };
      });

      console.log('Logs with users:', logsWithUsers);
      setLogs(logsWithUsers);
    } catch (error) {
      console.error('Error fetching audit logs:', error);
      setLogs([]);
    } finally {
      setIsLoading(false);
    }
  };

  const filteredLogs = logs.filter((log) => {
    // Filter by user_id if in personal mode
    if (isPersonalMode && log.user_id !== user?.id) {
      return false;
    }

    const title = (language === 'es' ? log.title_es : language === 'fr' ? log.title_fr : log.title_en) || '';
    const description = (language === 'es' ? log.description_es : language === 'fr' ? log.description_fr : log.description_en) || '';
    const userName = log.business_users?.full_name || '';
    
    // Search only at the beginning of words in title, description, and user name
    const searchLower = searchQuery.toLowerCase().trim();
    const matchesSearch = !searchLower || [title, description, userName].some(text => {
      const words = text.toLowerCase().split(/\s+/);
      return words.some(word => word.startsWith(searchLower));
    });

    const matchesAction = actionFilter === 'all' || log.action_type === actionFilter;
    const matchesEntity = entityFilter === 'all' || log.category === entityFilter || (entityFilter === 'settings' && log.category === 'configuration');

    let matchesDate = true;
    if (date?.from || date?.to) {
      const logDate = new Date(log.created_at);
      logDate.setHours(0, 0, 0, 0);
      if (date.from) {
        const fromDate = new Date(date.from);
        fromDate.setHours(0, 0, 0, 0);
        matchesDate = logDate >= fromDate;
      }
      if (date.to && matchesDate) {
        const toDate = new Date(date.to);
        toDate.setHours(23, 59, 59, 999);
        matchesDate = logDate <= toDate;
      }
    }

    return matchesSearch && matchesAction && matchesEntity && matchesDate;
  });

  const hasActiveFilters = searchQuery || actionFilter !== 'all' || entityFilter !== 'all' || date;

  const clearFilters = () => {
    setSearchQuery('');
    setActionFilter('all');
    setEntityFilter('all');
    setDate(undefined);
    setCurrentPage(1);
  };

  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / itemsPerPage));
  const paginatedLogs = filteredLogs.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const getActionColor = (action: string) => {
    switch (action) {
      case 'create':
        return 'bg-success/10 text-success border-success/20';
      case 'update':
        return 'bg-info/10 text-info border-info/20';
      case 'delete':
        return 'bg-destructive/10 text-destructive border-destructive/20';
      case 'status_change':
        return 'bg-warning/10 text-warning border-warning/20';
      case 'login':
        return 'bg-primary/10 text-primary border-primary/20';
      case 'settings':
        return 'bg-muted text-muted-foreground border-border';
      default:
        return '';
    }
  };

  const getEntityIcon = (entityType: string) => {
    switch (entityType) {
      case 'appointment':
        return <Calendar className="h-5 w-5 text-foreground" />;
      case 'client':
        return <User className="h-5 w-5 text-foreground" />;
      case 'user':
        return <UserCircle className="h-5 w-5 text-foreground" />;
      case 'settings':
      case 'configuration':
        return <Settings className="h-5 w-5 text-foreground" />;
      default:
        return <FileText className="h-5 w-5 text-foreground" />;
    }
  };

  const getActionLabel = (action: string) => {
    const labels: Record<string, Record<string, string>> = {
      create: { es: 'Creación', en: 'Creation', fr: 'Création' },
      update: { es: 'Edición', en: 'Edition', fr: 'Édition' },
      delete: { es: 'Eliminación', en: 'Deletion', fr: 'Suppression' },
      status_change: { es: 'Cambio de estado', en: 'Status change', fr: 'Changement de statut' },
    };
    return labels[action]?.[language] || action;
  };

  const getCategoryLabel = (category: string) => {
    const labels: Record<string, Record<string, string>> = {
      appointment: { es: 'Cita', en: 'Appointment', fr: 'Rendez-vous' },
      client: { es: 'Cliente', en: 'Client', fr: 'Client' },
      user: { es: 'Usuario', en: 'User', fr: 'Utilisateur' },
      settings: { es: 'Configuración', en: 'Settings', fr: 'Paramètres' },
      // Treat 'configuration' as the same visible category as 'settings' so labels match
      configuration: { es: 'Configuración', en: 'Settings', fr: 'Paramètres' },
    };
    return labels[category]?.[language] || category;
  };

  const formatAuditDate = (dateStr: string) => {
    try {
      const date = new Date(dateStr);
      const showYear = !isThisYear(date);
      const formatStr = showYear ? 'd MMM yyyy, HH:mm' : 'd MMM, HH:mm';
      return format(date, formatStr, { locale: dateLocale });
    } catch {
      return dateStr;
    }
  };

  const getByLabel = () => {
    return language === 'es' ? 'por' : language === 'fr' ? 'par' : 'by';
  };

  return (
    <AppLayout showSearch={false} mainClassName="p-0" pageTitle={t('audit')} pageDescription={t('audit_description')}>
      {/* Sticky Header Container */}
      <div className="sticky top-0 z-20 bg-background px-2 sm:px-3 md:px-2 xl:px-10 2xl:px-14 pt-0 sm:pt-4 pb-2 flex flex-col gap-3">
        {/* Header */}
        <div className="hidden sm:block">
          <h1 className="text-2xl md:text-3xl font-bold">{t('audit')}</h1>
          <p className="text-muted-foreground mt-1">{t('audit_description')}</p>
        </div>

        {/* Filters */}
        <div className="relative bg-muted/50 rounded-lg border border-border/50 px-3 py-2 space-y-2 max-[395px]:px-2 max-[395px]:py-1 w-full">
          <div className="flex flex-row gap-2 items-center flex-wrap sm:flex-nowrap overflow-x-auto w-full max-[320px]:gap-1 max-[320px]:py-1 px-2 sm:px-0 md:px-0 xl:px-0 2xl:px-0">
              <div className="relative flex-1 min-w-0 w-full sm:max-w-[350px] md:min-w-[210px] max-[375px]:max-w-[240px] max-[360px]:max-w-[220px] max-[344px]:max-w-[200px] max-[320px]:max-w-[220px] max-[320px]:px-0">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder={t('audit_search')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 truncate overflow-hidden whitespace-nowrap text-sm"
              />
            </div>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  id="date"
                    variant="outline"
                    className={cn("flex-1 min-w-0 w-full sm:max-w-[300px] max-w-[300px] max-[855px]:flex-1 max-[855px]:min-w-0 max-[855px]:max-w-[300px] max-[775px]:max-w-[190px] max-[375px]:max-w-[160px] max-[360px]:max-w-[150px] max-[344px]:max-w-[140px] justify-start text-left font-normal", !date && "text-muted-foreground")}
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {date?.from ? (
                    date.to ? (
                      <span className="truncate overflow-hidden whitespace-nowrap">{`${format(date.from, "LLL dd, y")} - ${format(date.to, "LLL dd, y")}`}</span>
                    ) : (
                      <span className="truncate overflow-hidden whitespace-nowrap">{format(date.from, "LLL dd, y")}</span>
                    )
                  ) : (
                    <span className="truncate overflow-hidden whitespace-nowrap">{t('select_date_range')}</span>
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <CalendarComponent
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
            <Select value={actionFilter} onValueChange={setActionFilter}>
              <SelectTrigger className="max-[855px]:hidden w-full sm:w-auto md:max-w-[160px] max-w-[160px] min-w-0 truncate overflow-hidden whitespace-nowrap max-[320px]:max-w-[140px]">
                <SelectValue placeholder={t('action_filter') || 'Action Type'} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('action_filter') || 'Action Type'}</SelectItem>
                {ACTION_TYPES.map((action) => (
                  <SelectItem key={action} value={action}>
                    {getActionLabel(action)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {/* Icon buttons for small screens (<=855px) */}
            <div className="hidden max-[855px]:flex items-center gap-1">
              <DropdownMenu>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <DropdownMenuTrigger>
                      <Button size="icon" variant="outline" className="h-10 w-10 bg-white text-black flex items-center justify-center p-0 max-[320px]:h-8 max-[320px]:w-8" onClick={(e) => e.stopPropagation()}>
                        <Zap className="h-5 w-5 text-black max-[320px]:h-4 max-[320px]:w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                  </TooltipTrigger>
                  <TooltipContent>{t('action_filter') || 'Tipo de Acción'}</TooltipContent>
                </Tooltip>
                <DropdownMenuContent align="start">
                  <DropdownMenuItem onClick={(e) => { e.stopPropagation(); setActionFilter('all'); }}>
                    <span className="w-4 inline-flex items-center justify-center mr-2">{actionFilter === 'all' && <Check className="h-4 w-4 text-green-500" />}</span>
                    {t('all')}
                  </DropdownMenuItem>
                  {ACTION_TYPES.map((action) => (
                    <DropdownMenuItem key={action} onClick={(e) => { e.stopPropagation(); setActionFilter(action); }}>
                      <div className="flex items-center">
                        <span className="w-4 inline-flex items-center justify-center mr-2">{actionFilter === action && <Check className="h-4 w-4 text-green-500" />}</span>
                        <span className={`inline-block mr-2 ${getActionColor(action)}`}></span>
                        <span>{getActionLabel(action)}</span>
                      </div>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>

              <DropdownMenu>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <DropdownMenuTrigger>
                      <Button size="icon" variant="outline" className="h-10 w-10 bg-white text-black flex items-center justify-center p-0 max-[320px]:h-8 max-[320px]:w-8" onClick={(e) => e.stopPropagation()}>
                        <Tag className="h-5 w-5 text-black max-[320px]:h-4 max-[320px]:w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                  </TooltipTrigger>
                  <TooltipContent>{t('category_filter') || 'Categoría'}</TooltipContent>
                </Tooltip>
                <DropdownMenuContent align="start">
                  <DropdownMenuItem onClick={(e) => { e.stopPropagation(); setEntityFilter('all'); }}>
                    <span className="w-4 inline-flex items-center justify-center mr-2">{entityFilter === 'all' && <Check className="h-4 w-4 text-green-500" />}</span>
                    {t('all')}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={(e) => { e.stopPropagation(); setEntityFilter('appointment'); }}>
                    <div className="flex items-center">
                      <span className="w-4 inline-flex items-center justify-center mr-2">{entityFilter === 'appointment' && <Check className="h-4 w-4 text-green-500" />}</span>
                      <span>{t('appointments') || 'Citas'}</span>
                    </div>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={(e) => { e.stopPropagation(); setEntityFilter('client'); }}>
                    <div className="flex items-center">
                      <span className="w-4 inline-flex items-center justify-center mr-2">{entityFilter === 'client' && <Check className="h-4 w-4 text-green-500" />}</span>
                      <span>{t('clients') || 'Clientes'}</span>
                    </div>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={(e) => { e.stopPropagation(); setEntityFilter('user'); }}>
                    <div className="flex items-center">
                      <span className="w-4 inline-flex items-center justify-center mr-2">{entityFilter === 'user' && <Check className="h-4 w-4 text-green-500" />}</span>
                      <span>{t('users') || 'Usuarios'}</span>
                    </div>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={(e) => { e.stopPropagation(); setEntityFilter('settings'); }}>
                    <div className="flex items-center">
                      <span className="w-4 inline-flex items-center justify-center mr-2">{entityFilter === 'settings' && <Check className="h-4 w-4 text-green-500" />}</span>
                      <span>{t('settings') || 'Configuración'}</span>
                    </div>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            <Select value={entityFilter} onValueChange={setEntityFilter}>
              <SelectTrigger className="max-[855px]:hidden w-full sm:w-auto md:max-w-[160px] max-w-[160px] min-w-0 truncate overflow-hidden whitespace-nowrap">
                <SelectValue placeholder={t('category_filter') || 'Category'} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('category_filter') || 'Category'}</SelectItem>
                <SelectItem value="appointment">{getCategoryLabel('appointment')}</SelectItem>
                <SelectItem value="client">{getCategoryLabel('client')}</SelectItem>
                <SelectItem value="user">{getCategoryLabel('user')}</SelectItem>
                <SelectItem value="settings">{getCategoryLabel('settings')}</SelectItem>
              </SelectContent>
            </Select>
            {hasActiveFilters && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" onClick={clearFilters}>
                    <RotateCcw className="h-4 w-4 text-black" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{t('clear_filters')}</TooltipContent>
              </Tooltip>
            )}
          </div>
        </div>
      </div>

      {/* Logs List */}
      <div className="space-y-2 px-2 sm:px-3 md:px-2 xl:px-10 2xl:px-14 py-4 pb-8">
          {isLoading ? (
            [...Array(5)].map((_, i) => (
              <Card key={i}>
                <CardContent className="p-3">
                  <Skeleton className="h-12 w-full" />
                </CardContent>
              </Card>
            ))
          ) : filteredLogs.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center">
                <div className="flex flex-col items-center justify-center pt-4 pb-4 sm:pt-6 sm:pb-6 text-center">
                  <div className="mt-2 mb-2 sm:mt-4 sm:mb-4 mx-auto max-w-[140px] sm:max-w-[180px] md:max-w-[220px] lg:max-w-[260px]">
                    <img src={theme === 'dark' ? '/assets/no-audit-dark.svg' : '/assets/no-audit.svg'} alt={t('no_audit_logs') || 'No audit logs'} className="h-[150px] sm:h-[179px] w-auto object-top" />
                  </div>
                  <div className="text-sm md:text-base font-medium mt-1 sm:mt-3">{t('audit.empty.title') || 'No audits registered yet.'}</div>
                  <p className="text-xs md:text-sm text-muted-foreground mt-1 sm:mt-2 max-w-xs md:max-w-md md:whitespace-nowrap">{t('audit.empty.description') || 'New audits will appear here automatically for management.'}</p>
                </div>
              </CardContent>
            </Card>
          ) : (
            paginatedLogs.map((log, index) => (
              <Card
                key={log.id}
                className="card-hover cursor-pointer animate-slide-up"
                style={{ animationDelay: `${index * 50}ms` }}
                onClick={() => {
                  try {
                    if (window.innerWidth <= 795) {
                      setSelectedLog(log);
                      setShowLogDialog(true);
                    }
                  } catch {
                    setSelectedLog(log);
                    setShowLogDialog(true);
                  }
                }}
              >
                <CardContent className="p-3">
                  <div className="grid items-center gap-3 grid-cols-[auto_1fr_auto] w-full">
                    {/* Icon */}
                    <div className="p-1 rounded-md bg-muted flex items-center justify-center">
                      {getEntityIcon(log.category)}
                    </div>

                    {/* Content */}
                    <div className="min-w-0 overflow-hidden">
                      <div className="flex items-center gap-2 mb-0.5">
                        <Badge variant="outline" className={getActionColor(log.action_type)}>
                          {getActionLabel(log.action_type)}
                        </Badge>
                        <span className="text-sm text-muted-foreground">•</span>
                        <span className="text-sm text-muted-foreground capitalize truncate overflow-hidden whitespace-nowrap">
                          {getCategoryLabel(log.category)}
                        </span>
                      </div>
                      <div className="font-semibold truncate">
                        {language === 'es' ? log.title_es : language === 'fr' ? log.title_fr : log.title_en}
                      </div>
                      <div className="text-sm text-muted-foreground mt-0.5 truncate">
                        {language === 'es' ? log.description_es : language === 'fr' ? log.description_fr : log.description_en}
                      </div>
                    </div>

                    {/* Metadata */}
                    <div className="text-right shrink-0 w-[140px] max-[375px]:w-[110px] max-[344px]:w-[100px] max-[320px]:w-[90px]">
                      <div className="text-sm text-muted-foreground font-semibold truncate">
                        {formatAuditDate(log.created_at)}
                      </div>
                      <div className="text-xs text-foreground/70 mt-1 font-medium truncate">
                        {getByLabel()} {log.business_users?.full_name || 'Usuario'}
                      </div>
                      <div className="text-xs text-muted-foreground capitalize mt-1 truncate">
                        {log.business_users?.role === 'admin' ? t('admin') : t('staff')}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          )}

        {/* Pagination */}
        {filteredLogs.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 px-2 sm:px-3 md:px-2 xl:px-10 2xl:px-14 py-4 mt-6 border-t border-border/10">
            <div className="text-sm text-muted-foreground order-2 sm:order-1">
              {t('showing')} {((currentPage - 1) * itemsPerPage) + 1}–{Math.min(currentPage * itemsPerPage, filteredLogs.length)} {t('of')} {filteredLogs.length} {t('audit')}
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
      {/* Log Detail Dialog (for mobile taps) */}
      <Dialog open={showLogDialog} onOpenChange={setShowLogDialog}>
        <DialogContent>
          <DialogHeader>
            {selectedLog && (
              <div className="mx-auto p-2 rounded-lg bg-muted flex items-center justify-center mb-2">
                {(() => {
                  try {
                    const iconEl = getEntityIcon(selectedLog.category) as any;
                    return cloneElement(iconEl, { className: 'h-6 w-6 text-foreground' });
                  } catch {
                    return getEntityIcon(selectedLog.category);
                  }
                })()}
              </div>
            )}
            <DialogTitle>{selectedLog ? (language === 'es' ? selectedLog.title_es : language === 'fr' ? selectedLog.title_fr : selectedLog.title_en) : ''}</DialogTitle>
            <DialogDescription>
              {selectedLog && (
                <div className="flex items-center justify-center gap-2">
                  <Badge className={getActionColor(selectedLog.action_type)}>
                    {getActionLabel(selectedLog.action_type)}
                  </Badge>
                  <span className="text-sm text-muted-foreground">•</span>
                  <span className="text-sm text-muted-foreground truncate overflow-hidden whitespace-nowrap">{getCategoryLabel(selectedLog.category)}</span>
                </div>
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 pt-2">
            {selectedLog && (
              <div>
                <div className="text-base text-muted-foreground mb-2">{language === 'es' ? selectedLog.description_es : language === 'fr' ? selectedLog.description_fr : selectedLog.description_en}</div>

                <div className="grid grid-cols-1 gap-2 text-sm text-muted-foreground">
                  <div>
                    <div className="font-medium">{t('date')}</div>
                    <div className="truncate text-base">{formatAuditDate(selectedLog.created_at)}</div>
                  </div>
                  <div>
                    <div className="font-medium">{getByLabel()}</div>
                    <div className="truncate text-base">{selectedLog.business_users?.full_name || '—'}</div>
                    <div className="text-[12px] text-muted-foreground capitalize mt-1 mb-2">{selectedLog.business_users?.role === 'admin' ? t('admin') : t('staff')}</div>
                  </div>
                </div>
              </div>
            )}
          </div>

          
        </DialogContent>
      </Dialog>
      </div>
    </AppLayout>
  );
}
