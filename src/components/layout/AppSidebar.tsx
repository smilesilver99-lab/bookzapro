import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Calendar,
  CalendarDays,
  ClipboardList,
  Settings,
  LogOut,
  ChevronLeft,
  ChevronRight,
  User,
  Moon,
  Sun,
  Globe,
  HelpCircle,
  Activity,
  Edit,
  Plus,
  Camera,
} from 'lucide-react';
import { useRef } from 'react';
import { toast } from '@/components/ui/sonner';
import { supabase } from '@/lib/supabase';
import { cn, getAvatarBg, cacheAvatar, getAvatarUrl } from '@/lib/utils';
import { useApp, useTranslation } from '@/contexts/AppContext';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from '@/components/ui/dropdown-menu';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

const mainNavItems = [
  { key: 'dashboard', path: '/dashboard', icon: LayoutDashboard },
  { key: 'calendar', path: '/calendar', icon: CalendarDays },
  { key: 'appointments', path: '/appointments', icon: ClipboardList },
];

const managementNavItems = [
  { key: 'clients', path: '/clients', icon: Users },
  { key: 'audit', path: '/audit', icon: Activity, adminOnly: true },
];

const bottomNavItems = [
  { key: 'settings', path: '/settings', icon: Settings, adminOnly: true },
];

interface AppSidebarProps {
  collapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  isAutoCollapsed?: boolean;
}

export function AppSidebar({ collapsed: externalCollapsed, onCollapsedChange, isAutoCollapsed }: AppSidebarProps) {
  const [internalCollapsed, setInternalCollapsed] = useState(false);
  const [showEditProfile, setShowEditProfile] = useState(false);
  const [editName, setEditName] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, setUser, businessInfo, theme, setTheme, language, setLanguage, logout } = useApp();
  const t = useTranslation();

  // Use external collapse state if provided, otherwise use internal state
  const collapsed = externalCollapsed !== undefined ? externalCollapsed : internalCollapsed;

  const toggleCollapse = () => {
    if (onCollapsedChange) {
      onCollapsedChange(!collapsed);
    } else {
      setInternalCollapsed(!internalCollapsed);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };



  const openEditProfile = () => {
    setEditName(user?.full_name || '');
    setPreviewUrl(getAvatarUrl(user?.avatar_url) || null);
    setSelectedFile(null);
    setShowEditProfile(true);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedFile(file);
      const url = URL.createObjectURL(file);
      setPreviewUrl(url);
    }
  };

  const handleSaveProfile = async () => {
    try {
      // Validate name is not empty
      if (!editName.trim()) {
        toast.warning(t('profile_name_required'));
        return;
      }

      // Check if name is already taken by another user
      const { data: existingUsers, error: checkError } = await supabase
        .from('business_users')
        .select('user_id, full_name')
        .eq('full_name', editName.trim())
        .neq('user_id', user?.id);

      if (checkError) {
        console.error('Error checking duplicate name:', checkError);
      }

      if (existingUsers && existingUsers.length > 0) {
        toast.warning(t('profile_name_duplicate'));
        return;
      }

      // Fetch current user theme from database
      const { data: userData, error: userError } = await supabase
        .from('business_users')
        .select('light')
        .eq('user_id', user?.id)
        .single();

      const currentTheme = userData?.light || user?.theme || 'light';

      const formData = new FormData();

      if (selectedFile) {
        // Create a unique filename to prevent caching issues
        // We use a timestamp prefix so every upload is unique
        const timestamp = Date.now();
        const uniqueFileName = `${timestamp}_${selectedFile.name}`;

        // Create a new file object with the unique name
        const uniqueFile = new File([selectedFile], uniqueFileName, { type: selectedFile.type });

        formData.append('action', 'edit_user');
        formData.append('file_path', uniqueFileName);
        formData.append('file', uniqueFile);
        const fileExtension = selectedFile.name.substring(selectedFile.name.lastIndexOf('.'));
        formData.append('format', fileExtension);
      } else {
        formData.append('action', 'edit_user_only_name');
        const currentAvatarUrl = user?.avatar_url || '';
        formData.append('file_path', currentAvatarUrl);

        // Extract format from the existing avatar url if it exists
        if (currentAvatarUrl) {
          const fileExtension = currentAvatarUrl.substring(currentAvatarUrl.lastIndexOf('.'));
          formData.append('format', fileExtension);
        } else {
          formData.append('format', '');
        }
      }

      formData.append('user_id', user?.id || '');
      formData.append('user_name', editName);
      formData.append('action_type', 'edit');
      formData.append('category', 'user');
      formData.append('timestamp', new Date().toISOString());
      formData.append('local_date_iso', new Date().toLocaleString());
      formData.append('timezone', Intl.DateTimeFormat().resolvedOptions().timeZone);
      formData.append('language', user?.language || '');
      formData.append('light', currentTheme);

      const response = await fetch('https://gesdr3.app.n8n.cloud/webhook/66352a0b-f632-4340-8278-f67473fd3f3c', {
        method: 'POST',
        body: formData,
        // Content-Type header is not set manually for FormData to let browser set boundary
      });

      const data = await response.json();

      if (data.action === "completed" && data.success === true) {

        toast.success(t('profile_updated'));
        setShowEditProfile(false);
        // Optimistically update if needed, but page refresh or context update might be better
        // ideally, update the user context with new name and avatar url if returned
        if (user) {
          // If we uploaded a file, cache the blob URL for the *unique filename*
          // This ensures immediate display without corrupting the DB state with a blob URL
          if (selectedFile) {
            const uniqueFileName = formData.get('file_path') as string;
            const blobUrl = URL.createObjectURL(selectedFile);
            cacheAvatar(uniqueFileName, blobUrl);

            setUser({
              ...user,
              full_name: editName,
              avatar_url: uniqueFileName, // Store the clean filename, not the blob URL
              theme: currentTheme as 'light' | 'dark' // Preserve the theme
            });
          } else {
            setUser({
              ...user,
              full_name: editName,
              theme: currentTheme as 'light' | 'dark' // Preserve the theme
            });
          }
        }
      } else {

        toast.error('Error updating profile');
        console.error('N8N Profile Update Failed', data);
      }
    } catch (error) {
      console.error('Error saving profile:', error);
      toast.error('Error saving profile');
    }
  };

  const handleLanguageChange = (newLanguage: string) => {
    // Use central setLanguage which persists to DB and updates context
    setLanguage(newLanguage as any);
  };

  const handleThemeChange = (checked: boolean) => {
    const newTheme = checked ? 'dark' : 'light';
    
    // Cambiar tema inmediatamente
    setTheme(newTheme);

    // Enviar a n8n en background sin esperar respuesta
    const currentAvatarUrl = user?.avatar_url || '';
    let format = '';
    if (currentAvatarUrl) {
      format = currentAvatarUrl.substring(currentAvatarUrl.lastIndexOf('.'));
    }

    const payload = {
      action: 'edit_user_only_name',
      user_id: user?.id || '',
      user_name: user?.full_name || '',
      action_type: 'edit',
      category: 'user',
      timestamp: new Date().toISOString(),
      local_date_iso: new Date().toLocaleString(),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      format: format,
      language: user?.language || '',
      light: newTheme,
    };

    fetch('https://gesdr3.app.n8n.cloud/webhook/66352a0b-f632-4340-8278-f67473fd3f3c', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    }).catch(error => {
      console.error('Error updating theme in n8n:', error);
    });
  };



  const renderNavItem = (item: typeof mainNavItems[0], showAdminOnly = false) => {
    // Debug log to trace rendering of items
    // console.log('Rendering Sidebar Item:', item.key, 'AdminOnly:', 'adminOnly' in item ? item.adminOnly : 'false', 'User Role:', user?.role);

    if ('adminOnly' in item && item.adminOnly && user?.role !== 'admin') {
      return null;
    }

    const isActive = location.pathname === item.path;
    const Icon = item.icon;

    const button = (
      <Button
        variant={isActive ? 'secondary' : 'ghost'}
        className={cn(
          'w-full justify-start gap-3',
          !isAutoCollapsed && 'transition-all',
          isActive && 'bg-sidebar-accent text-sidebar-accent-foreground font-medium',
          collapsed && 'justify-center px-2'
        )}
        onClick={() => navigate(item.path)}
      >
        <Icon className="h-5 w-5 shrink-0" />
        {!collapsed && <span>{t(item.key)}</span>}
      </Button>
    );

    if (collapsed) {
      return (
        <li key={item.key}>
          <Tooltip>
            <TooltipTrigger asChild>{button}</TooltipTrigger>
            <TooltipContent side="right" className="!z-[99999]">
              <p>{t(item.key)}</p>
            </TooltipContent>
          </Tooltip>
        </li>
      );
    }

    return <li key={item.key}>{button}</li>;
  };

  return (
    <aside
      className={cn(
        'flex flex-col h-screen bg-sidebar border-r border-sidebar-border',
        !isAutoCollapsed && 'transition-all duration-300',
        collapsed ? 'w-16' : 'w-64'
      )}
      style={showEditProfile ? { zIndex: 0 } : undefined}
    >
      {/* Logo / Business Name */}
      <div className="flex items-center justify-between p-4 border-b border-sidebar-border">
        {!collapsed && (
          <div className="flex-1 min-w-0">
            <h1 className="text-xl font-bold text-sidebar-foreground truncate">
              {businessInfo?.business_name || 'AppointPro'}
            </h1>
          </div>
        )}
        <Button
          variant="ghost"
          size="icon"
          onClick={toggleCollapse}
          className="shrink-0"
        >
          {collapsed ? (
            <ChevronRight className="h-4 w-4" />
          ) : (
            <ChevronLeft className="h-4 w-4" />
          )}
        </Button>
      </div>

      {/* Main Navigation */}
      <nav className="flex-1 py-4 overflow-y-auto">
        {/* All nav items with uniform spacing */}
        <ul className="space-y-2 px-2">
          {mainNavItems.map((item) => renderNavItem(item))}
          {managementNavItems.map((item) => renderNavItem(item))}
          {bottomNavItems.map((item) => renderNavItem(item, true))}
        </ul>
      </nav>

      {/* User Profile & Logout */}
      <div className="border-t border-sidebar-border p-3 space-y-2">
        {/* User Profile Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              className={cn(
                'w-full justify-start gap-3 h-auto py-3',
                collapsed && 'justify-center px-2'
              )}
            >
              <Avatar className="h-9 w-9">
                <AvatarImage src={getAvatarUrl(user?.avatar_url)} />
                <AvatarFallback className={`${getAvatarBg(user?.full_name)} text-white text-sm`}>
                  {user ? getInitials(user.full_name) : 'U'}
                </AvatarFallback>
              </Avatar>
              {!collapsed && (
                <div className="flex flex-col items-start overflow-hidden">
                  <span className="text-sm font-medium truncate w-full text-left">
                    {user?.full_name || 'Usuario'}
                  </span>
                  <span className="text-xs text-muted-foreground truncate w-full text-left capitalize">
                    {user?.role === 'admin' ? t('admin') : t('staff')}
                  </span>
                </div>
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side="top"
            align="start"
            className="w-56 sm:w-72 max-w-[90vw]"
          >
            {/* Profile Header */}
            <div className="px-3 py-4">
              <div className="flex items-center gap-3">
                <Avatar className="h-12 w-12">
                  <AvatarImage src={getAvatarUrl(user?.avatar_url)} />
                  <AvatarFallback className={`${getAvatarBg(user?.full_name)} text-white text-lg`}>
                    {user ? getInitials(user.full_name) : 'U'}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{user?.full_name}</p>
                  <p className="text-xs text-muted-foreground capitalize">
                    {user?.role === 'admin' ? t('admin') : t('staff')}
                  </p>
                </div>
              </div>
            </div>

            <DropdownMenuSeparator />

            <DropdownMenuItem onClick={openEditProfile}>
              <Edit className="mr-2 h-4 w-4" />
              <span>{t('edit_profile_title')}</span>
            </DropdownMenuItem>

            <DropdownMenuSeparator />

            {/* Theme Toggle */}
            <div className="px-2 py-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {theme === 'dark' ? (
                    <Moon className="h-4 w-4" />
                  ) : (
                    <Sun className="h-4 w-4" />
                  )}
                  <span className="text-sm">{t('dark_mode')}</span>
                </div>
                <Switch
                  checked={theme === 'dark'}
                  onCheckedChange={handleThemeChange}
                />
              </div>
            </div>

            {/* Language Selector */}
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <Globe className="mr-2 h-4 w-4" />
                <span>{t('language')}</span>
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuRadioGroup
                  value={language}
                  onValueChange={handleLanguageChange}
                >
                  <DropdownMenuRadioItem value="es">Español</DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="en">English</DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="fr">Français</DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>

            <DropdownMenuSeparator />

            <DropdownMenuItem onClick={() => navigate('/audit?mode=personal')}>
              <Activity className="mr-2 h-4 w-4" />
              <span>{t('my_audit')}</span>
            </DropdownMenuItem>

            <DropdownMenuItem>
              <HelpCircle className="mr-2 h-4 w-4" />
              <span>{t('help_center')}</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Logout Button */}
        {collapsed ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                className="w-full justify-center text-destructive hover:text-destructive hover:bg-destructive/10"
                onClick={handleLogout}
              >
                <LogOut className="h-5 w-5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right" className="!z-[99999]">
              <p>{t('logout')}</p>
            </TooltipContent>
          </Tooltip>
        ) : (
          <Button
            variant="ghost"
            className="w-full justify-start gap-3 text-destructive hover:text-destructive hover:bg-destructive/10"
            onClick={handleLogout}
          >
            <LogOut className="h-5 w-5" />
            <span>{t('logout')}</span>
          </Button>
        )}
      </div>

      {/* Edit Profile Dialog */}
      <Dialog open={showEditProfile} onOpenChange={setShowEditProfile}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('edit_profile_title')}</DialogTitle>
            <DialogDescription>{t('edit_profile_description')}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex justify-center">
              <div className="relative">
                <Avatar className="h-24 w-24">
                  <AvatarImage src={previewUrl || undefined} />
                  <AvatarFallback className={`${getAvatarBg(editName)} text-white text-2xl`}>
                    {editName ? getInitials(editName) : 'U'}
                  </AvatarFallback>
                </Avatar>
                <Button
                  size="icon"
                  className="absolute bottom-0 right-0 h-8 w-8 rounded-full shadow-lg"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Plus className="h-4 w-4" />
                </Button>
                <input
                  type="file"
                  ref={fileInputRef}
                  className="hidden"
                  accept="image/*"
                  onChange={handleFileChange}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>{t('username')}</Label>
              <Input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowEditProfile(false)}>
              {t('cancel')}
            </Button>
            <Button onClick={handleSaveProfile}>
              {t('save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </aside>
  );
}
