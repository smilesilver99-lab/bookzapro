import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react';
import { supabase } from '@/lib/supabase';

type Language = 'es' | 'en' | 'fr';
type Theme = 'light' | 'dark';

interface User {
  id: string;
  email: string;
  full_name: string;
  role: 'admin' | 'staff';
  active: boolean;
  language: Language;
  theme: Theme;
  avatar_url?: string;
}

interface BusinessInfo {
  id: string;
  business_name: string;
  calendar_id: string;
  time_zone: string;
  appt_duration: string;
  language: string;
  phone_number: string;
  max_advance_time: string;
  schedules: Record<string, any>;
  agent_phone_number: string;
  business_hours: string;
  appt_slots: Record<string, any>;
  blocked_day: any[];
  additional_appt_durations: number[];
}

interface AppContextType {
  user: User | null;
  setUser: (user: User | null) => void;
  businessInfo: BusinessInfo | null;
  setBusinessInfo: (info: BusinessInfo | null) => void;
  language: Language;
  setLanguage: (lang: Language) => void;
  theme: Theme;
  setTheme: (theme: Theme) => void;
  isLoading: boolean;
  setIsLoading: (loading: boolean) => void;
  isAuthenticated: boolean;
  logout: () => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

// Translations
export const translations: Record<Language, Record<string, string>> = {
  es: {
    // Navigation
    dashboard: 'Panel de Control',
    clients: 'Clientes',
    appointments: 'Citas',
    calendar: 'Calendario',
    audit: 'Auditoría',
    my_audit: 'Mi Actividad',
    audit_description: 'Registro de actividad del sistema',
    audit_search: 'Buscar por usuario, acción o descripción...',
    settings: 'Configuración',
    logout: 'Cerrar Sesión',

    // Auth
    login: 'Iniciar Sesión',
    email: 'Correo Electrónico',
    password: 'Contraseña',
    login_button: 'Iniciar Sesión',
    login_error: 'Credenciales inválidas',
    login_error_detail: 'Usuario o contraseña incorrectos. Por favor, verifica tus datos e inténtalo de nuevo.',
    login_success: 'Inicio de sesión exitoso',
    email_required: 'Por favor ingresa tu correo electrónico',
    password_required: 'Por favor ingresa tu contraseña',
    invalid_credentials: 'Correo o contraseña incorrectos',
    email_not_confirmed: 'Por favor confirma tu correo electrónico',
    language_updated: 'Idioma actualizado exitosamente',

    // Dashboard
    today_appointments: 'Citas de Hoy',
    confirmed: 'Confirmada',
    total: 'Total',
    next_7_days: 'Próximos 7 días',
    volume: 'Volumen total',
    cancellations_today: 'Cancelaciones Hoy',
    new_clients: 'Nuevos Clientes',
    last_7_days: 'Últimos 7 días',
    quick_slots: 'Próximos disponibles',
    // Quick slots empty state (next available)
    "next_available.empty.title": 'No hay disponibilidad próxima',
    "next_available.empty.description": 'Tus próximos horarios disponibles aparecerán aquí automáticamente.',
    day_occupancy: 'Ocupación del día',
    recent_clients: 'Últimos clientes',
    create_appointment: 'Crear Cita',
    appointment_created: 'Cita creada exitosamente',
    appointment_deleted: 'Cita eliminada exitosamente',
    required_fields: 'Completa todos los campos requeridos',
    select_client_required: 'Por favor selecciona un cliente',
    select_date_required: 'Por favor selecciona una fecha',
    select_time_required: 'Por favor selecciona una hora',
    past_time_error: 'No puedes seleccionar una hora que ya ha pasado',
    no_appointments_today: '¡Tu día está libre!',
    no_appointments_message: '¿Quieres abrir más horarios o lanzar una campaña?',
    // Empty state for today's appointments on dashboard
    "dashboard.today.empty.description": 'Nuevas reservas aparecerán aquí automáticamente.',
    available_space: 'Espacio disponible',
    export_success: 'Exportado {count} registros a {format}',

    // Clients
    search_clients: 'Buscar por nombre, email o teléfono',
    new_client: 'Nuevo Cliente',
    edit_client: 'Editar Cliente',
    delete_client: 'Eliminar Cliente',
    client_name: 'Nombre',
    client_phone: 'Teléfono',
    contact: 'Contacto',
    client_email: 'Email',
    client_status: 'Estado',
    client_notes: 'Notas',
    clients_description: 'Gestiona la información de tus clientes y accede rápidamente a sus citas.',
    // Empty state for clients list
    "clients.empty.title": 'Aún no hay clientes registrados.',
    "clients.empty.description": 'Los nuevos clientes aparecerán aquí automáticamente para su gestión.',
    // Recent clients empty state (dashboard)
    "recent_clients.empty.title": 'Aún no hay clientes registrados.',
    "recent_clients.empty.description": 'Los nuevos clientes aparecerán aquí automáticamente.',
    create_clients: 'Crear Clientes',
    // Empty state for appointments list
    "appointments.empty.title": 'Aún no hay citas registradas.',
    "appointments.empty.description": 'Las nuevas citas aparecerán aquí automáticamente para su gestión.',
    // Empty state for audit list
    "audit.empty.title": 'Aún no hay auditorías registradas.',
    "audit.empty.description": 'Las nuevas auditorías aparecerán aquí automáticamente para su gestión.',
    not_registered: 'No registrado',
    showing: 'Mostrando',
    of: 'de',
    Clients: 'Clientes',
    actions: 'Acciones',
    active: 'Activo',
    inactive: 'Inactivo',
    all: 'Todos',
    clear_filters: 'Limpiar filtros',
    export: 'Exportar',
    confirm_delete: '¿Estás seguro de que quieres borrar permanentemente a',
    and_all_appointments: 'y todas sus citas pasadas y futuras?',
    cancel: 'Cancelar',
    save: 'Guardar',
    delete: 'Eliminar',

    settings_saved: 'Configuración guardada',
    schedules_saved: 'Horarios guardados',

    // Appointments
    appointments_description: 'Gestiona, crea y edita citas de tus clientes',
    edit_appointment: 'Editar Cita',
    delete_appointment: 'Eliminar Cita',
    confirm_delete_appointment: '¿Estás seguro de que quieres borrar permanentemente la cita de {client} del día {date} a las {time}?',
    time_before_opening: 'La cita comienza antes de la hora de apertura del negocio',
    time_after_closing: 'La cita termina después de la hora de cierre del negocio',
    time_overlaps_break: 'La cita se solapa con una pausa laboral',
    appointment_conflict_title: 'Conflicto de Cita',
    appointment_conflict_message: 'La cita seleccionada se superpone con otra cita ya programada:',
    accept_conflict: 'Aceptar',
    appointment_updated: 'Cita actualizada exitosamente',
    error_updating_appointment: 'Error al actualizar la cita',
    complete_required_fields: 'Completa todos los campos requeridos',
    enter_notes: 'Notas opcionales...',
    saving: 'Guardando...',
    calendar_description: 'Gestiona y organiza los turnos de tu negocio',
    search_appointments: 'Buscar por nombre o teléfono',
    scheduled: 'Programada',
    cancelled: 'Cancelada',
    completed: 'Completada',
    status: 'Estado',
    changed: 'cambiado',
    date: 'Fecha',
    time: 'Hora',
    notes: 'Notas',
    client: 'Cliente',
    select_client: 'Cliente',
    select_date: 'Seleccionar Fecha',
    select_date_range: 'Seleccionar Rango de Fechas',
    action_filter: 'Tipo de Acción',
    category_filter: 'Categoría',
    select_time: 'Seleccionar Hora',
    now: 'Ahora',
    duration: 'Duración',
    minutes: 'minutos',
    manual_time: 'Ingresar hora manualmente',
    confirmed_over_total: 'Confirmadas / Totales',

    // Calendar
    today: 'Hoy',
    previous: 'Anterior',
    next: 'Siguiente',
    day: 'Día',
    week: 'Semana',
    month: 'Mes',
    week_view: 'Vista Semanal',
    view_mode: 'Vista (Día/Semana/Mes)',
    filters: 'Filtros',
    available: 'Disponible',
    break_time: 'Pausa',
    outside_hours: 'Fuera de horario',
    blocked: 'Bloqueado',

    // Settings
    general_settings: 'Configuración General',
    business_name: 'Nombre del Negocio',
    timezone: 'Zona Horaria',
    language_setting: 'Idioma',
    business_phone: 'Teléfono',
    default_duration: 'Duración por defecto',
    additional_durations: 'Duraciones adicionales',
    max_advance: 'Máximo tiempo de anticipación',
    days: 'días',
    months: 'meses',
    working_hours: 'Horarios Laborales',
    blocked_days: 'Días Bloqueados',
    users: 'Usuarios',
    full_name: 'Nombre completo',
    open: 'Abierto',
    closed: 'Cerrado',
    opening: 'Apertura',
    closing: 'Cierre',
    breaks: 'Pausas',
    add_break: 'Agregar Pausa',
    copy_to_other_days: 'Copiar a otros días',
    add_blocked_day: 'Agregar Día Bloqueado',
    plus_add: '+ Agregar',
    plus_new: '+ Nuevo',
    all_day: 'Todo el día',
    recurring: 'Recurrente cada año',
    reason: 'Motivo',
    reason_placeholder: 'Ej: Vacaciones, Festivo...',
    general_settings_desc: 'Configura la información básica de tu negocio',
    please_fill_fields: 'Por favor completa: {fields}',
    max_advance_required: 'El tiempo máximo de anticipación debe ser mayor que cero',
    working_hours_desc: 'Define los horarios de atención para cada día',
    fill_all_hours: 'Por favor completa la hora de apertura y cierre en los días abiertos',
    invalid_time_range: 'Rango de tiempo inválido',
    break_outside_hours: 'La pausa está fuera del horario de atención',
    breaks_overlap: 'Las pausas se solapan entre sí',
    blocked_days_desc: 'Define los días en los que no se pueden programar citas',
    users_desc: 'Administra accesos y roles de los usuarios del sistema',
    copy_schedule: 'Copiar horario',
    copy_schedule_desc: 'Selecciona a qué días copiar el horario seleccionado',
    select_days_to_copy: 'Por favor selecciona al menos un día para copiar',
    schedule_copied: 'Horario copiado',
    business_closed_title: 'Negocio Cerrado',
    business_closed_desc: 'El negocio está cerrado {day}. ¿Deseas continuar con esta fecha de todas formas?',
    blocked_day_title: 'Día Bloqueado',
    blocked_day_desc: 'Este día está bloqueado. ¿Deseas continuar de todas formas?',
    blocked_day_desc_with_reason: 'Este día está bloqueado por: {reason}. ¿Deseas continuar de todas formas?',

    // Common
    loading: 'Cargando...',
    error: 'Error',
    success: 'Éxito',
    warning: 'Advertencia',
    info: 'Información',
    search: 'Buscar',
    filter: 'Filtrar',
    reset: 'Reiniciar',
    close: 'Cerrar',
    confirm: 'Aceptar',
    back: 'Volver',
    next_step: 'Siguiente',
    from: 'Desde',
    to: 'Hasta',
    schedule_label: 'Horario',
    no_schedule: 'No hay horario configurado',

    // Validation messages
    client_name_required: 'Por favor, rellena el nombre del cliente',
    phone_number_required: 'Por favor, rellena el número de teléfono',
    invalid_phone_number: 'Por favor ingresa un número de teléfono válido',
    phone_duplicate: 'Ya existe un cliente con este número de teléfono',
    email_duplicate: 'Ya existe un cliente con este correo electrónico',
    invalid_email: 'Por favor, ingresa un correo electrónico válido',
    password_missing_requirements: 'La contraseña debe cumplir: ',
    password_min_length: 'mínimo 8 caracteres',
    password_uppercase: 'una letra mayúscula',
    password_lowercase: 'una letra minúscula',
    password_number: 'un número',
    password_special: 'un carácter especial',
    email_missing_at: 'Por favor incluye un @ en la dirección de correo',
    client_created: 'Cliente creado',
    client_updated: 'Cliente actualizado',
    user_created: 'Usuario creado',
    registration_date: 'Fecha de Registro',
    confirm_deactivate_title: '¿Estás seguro?',
    confirm_deactivate_description: 'Al marcar como inactivo, se cancelarán automáticamente las citas pendientes de este cliente.',
    confirm_activate_title: 'Vas a activar a {name}',
    confirm_activate_description: 'Una vez activado, el cliente podrá volver a programar y gestionar citas.',
    confirm_status_change: 'Confirmar cambio de estado',
    confirm_status_change_desc: '¿Estás seguro de que quieres cambiar el estado de {from} a {to}?',
    deactivate_user_warning: 'Al desactivar este usuario, ya no tendrá acceso a la aplicación hasta que se reactive.',
    activate_user_warning: 'Al activar este usuario, recuperará acceso a la aplicación.',
    confirm_delete_user: 'Confirmar eliminación de usuario',
    delete_user_warning: 'Eliminar este usuario es permanente: perderá todo acceso a la aplicación y sus datos relacionados podrían eliminarse.',
    user_deactivated: 'Usuario desactivado',
    user_activated: 'Usuario activado',
    user_deleted: 'Usuario eliminado',
    confirm_delete_blocked_day: 'Confirmar eliminación de día bloqueado',
    delete_blocked_day_warning: 'Este día bloqueado será eliminado permanentemente. Esta acción no se puede deshacer.',
    blocked_day_deleted: 'Día bloqueado eliminado',
    blocked_day_added: 'Día bloqueado agregado',
    blocked_day_updated: 'Día bloqueado actualizado',
    blocked_day_already_exists: 'Ya existe un día bloqueado que se solapa con el rango seleccionado',
    edit: 'Editar',
    admin: 'Administrador',
    staff: 'Personal',

    // Profile
    profile: 'Perfil',
    my_account: 'Mi Cuenta',
    preferences: 'Preferencias',
    edit_profile_title: 'Editar Perfil',
    edit_profile: 'Editar Perfil',
    edit_profile_description: 'Modifica tu información personal',
    profile_name_required: 'El nombre no puede estar vacío',
    profile_name_duplicate: 'Este nombre de usuario ya está en uso',
    profile_updated: 'Perfil actualizado exitosamente',
    username: 'Nombre de usuario',
    dark_mode: 'Modo Oscuro',
    light_mode: 'Modo Claro',
    language: 'Lenguaje',
    activity_log: 'Actividad',
    help_center: 'Centro de Ayuda',
    select_language: 'Seleccionar idioma',
    client_language: 'Idioma del Cliente',
    country_code: 'Código',
    toggle_theme: 'Cambiar a modo {mode}',
    search_client: 'Buscar por nombre o teléfono...',

    // Days
    monday: 'Lunes',
    tuesday: 'Martes',
    wednesday: 'Miércoles',
    thursday: 'Jueves',
    friday: 'Viernes',
    saturday: 'Sábado',
    sunday: 'Domingo',
    // Language names
    language_spanish: 'Español',
    language_english: 'Inglés',
    language_french: 'Francés',
    tomorrow: 'Mañana',
  },
  en: {
    // Navigation
    dashboard: 'Dashboard',
    clients: 'Clients',
    appointments: 'Appointments',
    calendar: 'Calendar',
    audit: 'Audit',
    my_audit: 'My Activity',
    audit_description: 'System activity log',
    audit_search: 'Search by user, action or description...',
    settings: 'Settings',
    logout: 'Logout',

    // Auth
    login: 'Login',
    email: 'Email',
    password: 'Password',
    login_button: 'Sign In',
    login_error: 'Invalid credentials',
    login_error_detail: 'Incorrect username or password. Please check your credentials and try again.',
    login_success: 'Login successful',
    email_required: 'Please enter your email',
    password_required: 'Please enter your password',
    invalid_credentials: 'Incorrect email or password',
    email_not_confirmed: 'Please confirm your email',
    language_updated: 'Language updated successfully',

    // Dashboard
    today_appointments: "Today's Appointments",
    confirmed: 'Confirmed',
    total: 'Total',
    next_7_days: 'Next 7 days',
    volume: 'Total volume',
    cancellations_today: 'Cancellations Today',
    new_clients: 'New Clients',
    last_7_days: 'Last 7 days',
    quick_slots: 'Next available',
    // Quick slots empty state (next available)
    "next_available.empty.title": 'No upcoming availability',
    "next_available.empty.description": 'Your next available time slots will appear here automatically.',
    day_occupancy: 'Day occupancy',
    recent_clients: 'Recent Clients',
    create_appointment: 'Create Appointment',
    appointment_created: 'Appointment created successfully',
    appointment_deleted: 'Appointment deleted successfully',
    required_fields: 'Please complete all required fields',
    select_client_required: 'Please select a client',
    select_date_required: 'Please select a date',
    select_time_required: 'Please select a time',
    past_time_error: 'You cannot select a time that has already passed',
    no_appointments_today: 'Your day is free!',
    no_appointments_message: 'Would you like to open more time slots or launch a campaign?',
    // Empty state for today's appointments on dashboard
    "dashboard.today.empty.description": 'New bookings will appear here automatically.',
    available_space: 'Available space',
    export_success: 'Exported {count} records to {format}',

    // Clients
    search_clients: 'Search by name, email or phone',
    new_client: 'New Client',
    edit_client: 'Edit Client',
    delete_client: 'Delete Client',
    client_name: 'Name',
    client_phone: 'Phone',
    contact: 'Contact',
    client_email: 'Email',
    client_status: 'Status',
    client_notes: 'Notes',
    clients_description: "Manage your clients' information and quickly access their appointments.",
    // Empty state for clients list
    "clients.empty.title": 'No clients registered yet.',
    "clients.empty.description": 'New clients will appear here automatically for management.',
    // Recent clients empty state (dashboard)
    "recent_clients.empty.title": 'No clients registered yet.',
    "recent_clients.empty.description": 'New clients will appear here automatically.',
    create_clients: 'Create Clients',
    // Empty state for appointments list
    "appointments.empty.title": 'No appointments registered yet.',
    "appointments.empty.description": 'New appointments will appear here automatically for management.',
    // Empty state for audit list
    "audit.empty.title": 'No audits registered yet.',
    "audit.empty.description": 'New audits will appear here automatically for management.',
    not_registered: 'Not registered',
    showing: 'Showing',
    of: 'of',
    clients1: 'Clients',
    actions: 'Actions',
    active: 'Active',
    inactive: 'Inactive',
    all: 'All',
    clear_filters: 'Clear filters',
    export: 'Export',
    confirm_delete: 'Are you sure you want to permanently delete',
    and_all_appointments: 'and all their past and future appointments?',
    cancel: 'Cancel',
    save: 'Save',
    delete: 'Delete',

    settings_saved: 'Settings saved',
    schedules_saved: 'Working hours saved',

    // Appointments
    appointments_description: 'Manage, create and edit your clients\' appointments',
    edit_appointment: 'Edit Appointment',
    delete_appointment: 'Delete Appointment',
    confirm_delete_appointment: 'Are you sure you want to permanently delete the appointment of {client} on {date} at {time}?',
    time_before_opening: 'The appointment starts before business opening time',
    time_after_closing: 'The appointment ends after business closing time',
    time_overlaps_break: 'The appointment overlaps with a break period',
    appointment_conflict_title: 'Appointment Conflict',
    appointment_conflict_message: 'The selected appointment overlaps with another scheduled appointment:',
    accept_conflict: 'Accept',
    appointment_updated: 'Appointment updated successfully',
    error_updating_appointment: 'Error updating appointment',
    complete_required_fields: 'Complete all required fields',
    enter_notes: 'Optional notes...',
    saving: 'Saving...',
    calendar_description: 'Manage and organize your business shifts',
    search_appointments: 'Search by name or phone',
    scheduled: 'Scheduled',
    cancelled: 'Cancelled',
    completed: 'Completed',
    status: 'Status',
    changed: 'changed',
    date: 'Date',
    time: 'Time',
    notes: 'Notes',
    client: 'Client',
    select_client: 'Select Client',
    select_date: 'Select Date',
    select_date_range: 'Select Date Range',
    action_filter: 'Action Type',
    category_filter: 'Category',
    select_time: 'Select Time',
    now: 'Now',
    duration: 'Duration',
    minutes: 'minutes',
    manual_time: 'Enter time manually',
    confirmed_over_total: 'Confirmed / Total',

    // Calendar
    today: 'Today',
    previous: 'Previous',
    day: 'Day',
    week: 'Week',
    month: 'Month',
    next: 'Next',
    week_view: 'Week View',
    view_mode: 'View (Day/Week/Month)',
    filters: 'Filters',
    available: 'Available',
    break_time: 'Break',
    outside_hours: 'Outside hours',
    blocked: 'Blocked',

    // Settings
    general_settings: 'General Settings',
    business_name: 'Business Name',
    timezone: 'Timezone',
    language_setting: 'Language',
    business_phone: 'Phonenumber',
    default_duration: 'Default Duration',
    additional_durations: 'Additional Durations',
    max_advance: 'Max Advance Time',
    days: 'days',
    months: 'months',
    working_hours: 'Working Hours',
    schedule_label: 'Schedule',
    no_schedule: 'No schedule configured',
    blocked_days: 'Blocked Days',
    users: 'Users',
    full_name: 'Full name',
    open: 'Open',
    closed: 'Closed',
    opening: 'Opening',
    closing: 'Closing',
    breaks: 'Breaks',
    add_break: 'Add Break',
    copy_to_other_days: 'Copy to other days',
    add_blocked_day: 'Add Blocked Day',
    plus_add: '+ Add',
    plus_new: '+ New',
    all_day: 'All day',
    recurring: 'Recurring yearly',
    reason: 'Reason',
    reason_placeholder: 'e.g. Vacation, Holiday...',
    general_settings_desc: 'Configure basic business information',
    please_fill_fields: 'Please fill: {fields}',
    max_advance_required: 'Maximum advance time must be greater than zero',
    working_hours_desc: 'Define working hours for each day',
    fill_all_hours: 'Please fill start and end times for all open days',
    invalid_time_range: 'Invalid time range',
    break_outside_hours: 'Break falls outside working hours',
    breaks_overlap: 'Break periods overlap',
    blocked_days_desc: 'Define days that cannot be scheduled',
    users_desc: 'Manage user access and roles within the system',
    copy_schedule: 'Copy schedule',
    copy_schedule_desc: 'Select which days to copy the selected schedule to',
    select_days_to_copy: 'Please select at least one day to copy to',
    schedule_copied: 'Schedule copied',
    business_closed_title: 'Business Closed',
    business_closed_desc: 'The business is closed on {day}. Do you want to proceed with this date anyway?',
    blocked_day_title: 'Blocked Day',
    blocked_day_desc: 'This day is blocked. Do you want to proceed anyway?',
    blocked_day_desc_with_reason: 'This day is blocked for: {reason}. Do you want to proceed anyway?',

    // Common
    loading: 'Loading...',
    error: 'Error',
    success: 'Success',
    warning: 'Warning',
    info: 'Information',
    search: 'Search',
    filter: 'Filter',
    reset: 'Reset',
    close: 'Close',
    confirm: 'Confirm',
    back: 'Back',
    next_step: 'Next',
    from: 'From',
    to: 'To',

    // Validation messages
    client_name_required: 'Please fill in the client name',
    phone_number_required: 'Please fill in the phone number',
    invalid_phone_number: 'Please enter a valid phone number',
    phone_duplicate: 'A client with this phone number already exists',
    email_duplicate: 'A client with this email already exists',
    invalid_email: 'Please enter a valid email address',
    password_missing_requirements: 'Password must include: ',
    password_min_length: 'minimum 8 characters',
    password_uppercase: 'an uppercase letter',
    password_lowercase: 'a lowercase letter',
    password_number: 'a number',
    password_special: 'a special character',
    email_missing_at: 'Please include an @ in the email address',
    client_created: 'Client created',
    client_updated: 'Client updated',
    user_created: 'User created',

    registration_date: 'Registration Date',
    confirm_deactivate_title: 'Are you sure?',
    confirm_deactivate_description: "Marking as inactive will automatically cancel this client's pending appointments.",
    confirm_activate_title: 'You are about to activate {name}',
    confirm_activate_description: 'Once activated, the client will be able to schedule and manage appointments again.',
    confirm_status_change: 'Confirm status change',
    confirm_status_change_desc: 'Are you sure you want to change the status from {from} to {to}?',
    deactivate_user_warning: 'Deactivating this user will revoke their access to the application until reactivated.',
    activate_user_warning: 'Activating this user will restore their access to the application.',
    confirm_delete_user: 'Confirm user deletion',
    delete_user_warning: 'Deleting this user is permanent: they will lose access to the application and related data may be removed.',
    user_deactivated: 'User deactivated',
    user_activated: 'User activated',
    user_deleted: 'User deleted',
    confirm_delete_blocked_day: 'Confirm blocked day deletion',
    delete_blocked_day_warning: 'This blocked day will be permanently deleted. This action cannot be undone.',
    blocked_day_deleted: 'Blocked day deleted',
    blocked_day_added: 'Blocked day added',
    blocked_day_updated: 'Blocked day updated',
    blocked_day_already_exists: 'A blocked day already exists that overlaps the selected range',
    edit: 'Edit',
    admin: 'Administrator',
    staff: 'Staff',

    // Profile
    profile: 'Profile',
    my_account: 'My Account',
    preferences: 'Preferences',
    edit_profile_title: 'Edit Profile',
    edit_profile: 'Edit Profile',
    edit_profile_description: 'Modify your personal information',
    profile_name_required: 'Name cannot be empty',
    profile_name_duplicate: 'This username is already in use',
    profile_updated: 'Profile updated successfully',
    username: 'Username',
    dark_mode: 'Dark Mode',
    light_mode: 'Light Mode',
    language: 'Language',
    activity_log: 'Activity',
    help_center: 'Help Center',
    select_language: 'Select language',
    client_language: 'Client Language',
    country_code: 'Code',
    toggle_theme: 'Switch to {mode} mode',
    search_client: 'Search by name or phone...',

    // Days
    monday: 'Monday',
    tuesday: 'Tuesday',
    wednesday: 'Wednesday',
    thursday: 'Thursday',
    friday: 'Friday',
    saturday: 'Saturday',
    sunday: 'Sunday',
    // Language names
    language_spanish: 'Spanish',
    language_english: 'English',
    language_french: 'French',
    tomorrow: 'Tomorrow',
  },
  fr: {
    // Navigation
    dashboard: 'Tableau de bord',
    clients: 'Clients',
    appointments: 'Rendez-vous',
    calendar: 'Calendrier',
    audit: 'Audit',
    my_audit: 'Mon Activité',
    audit_description: 'Journal d\'activité du système',
    audit_search: 'Rechercher par utilisateur, action ou description...',
    settings: 'Paramètres',
    logout: 'Déconnexion',

    // Auth
    login: 'Connexion',
    email: 'Email',
    password: 'Mot de passe',
    login_button: 'Se connecter',
    login_error: 'Identifiants invalides',
    login_error_detail: 'Nom d\'utilisateur ou mot de passe incorrect. Veuillez vérifier vos informations et réessayer.',
    login_success: 'Connexion réussie',
    email_required: 'Veuillez entrer votre email',
    password_required: 'Veuillez entrer votre mot de passe',
    invalid_credentials: 'Email ou mot de passe incorrect',
    email_not_confirmed: 'Veuillez confirmer votre email',
    language_updated: 'Langue mise à jour avec succès',

    // Dashboard
    today_appointments: "Rendez-vous d'aujourd'hui",
    confirmed: 'Confirmés',
    total: 'Total',
    next_7_days: '7 prochains jours',
    volume: 'Volume total',
    cancellations_today: "Annulations aujourd'hui",
    new_clients: 'Nouveaux Clients',
    last_7_days: '7 derniers jours',
    quick_slots: 'Prochains disponibles',
    // Quick slots empty state (next available)
    "next_available.empty.title": 'Aucune disponibilité à venir',
    "next_available.empty.description": 'Vos prochains créneaux disponibles apparaîtront ici automatiquement.',
    day_occupancy: 'Occupation du jour',
    recent_clients: 'Derniers clients',
    create_appointment: 'Créer un rendez-vous',
    appointment_created: 'Rendez-vous créé avec succès',
    appointment_deleted: 'Rendez-vous supprimé avec succès',
    required_fields: 'Veuillez remplir tous les champs requis',
    select_client_required: 'Veuillez sélectionner un client',
    select_date_required: 'Veuillez sélectionner une date',
    select_time_required: 'Veuillez sélectionner une heure',
    past_time_error: 'Vous ne pouvez pas sélectionner une heure déjà passée',
    no_appointments_today: 'Votre journée est libre !',
    no_appointments_message: 'Voulez-vous ouvrir plus de créneaux ou lancer une campagne ?',
    // Empty state for today's appointments on dashboard
    "dashboard.today.empty.description": 'Les nouvelles réservations apparaîtront ici automatiquement.',
    available_space: 'Espace disponible',
    export_success: 'Exporté {count} enregistrements au format {format}',
      email_missing_at: 'Veuillez inclure un @ dans l\'adresse e-mail',

    // Clients
    search_clients: 'Rechercher par nom, email ou téléphone',
    new_client: 'Nouveau Client',
    edit_client: 'Modifier Client',
    delete_client: 'Supprimer Client',
    client_name: 'Nom',
    client_phone: 'Téléphone',
    contact: 'Contact',
    client_email: 'Email',
    client_status: 'Statut',
    client_notes: 'Notes',
    not_registered: 'Non enregistré',
    clients_description: 'Gérez les informations de vos clients et accédez rapidement à leurs rendez-vous.',
    // Empty state for clients list
    "clients.empty.title": 'Aucun client n\'est enregistré.',
    "clients.empty.description": 'Les nouveaux clients apparaîtront ici automatiquement pour la gestion.',
    // Recent clients empty state (dashboard)
    "recent_clients.empty.title": 'Aucun client n\'est enregistré.',
    "recent_clients.empty.description": 'Les nouveaux clients apparaîtront ici automatiquement.',
    create_clients: 'Créer des clients',
    // Empty state for appointments list
    "appointments.empty.title": 'Aucun rendez-vous n\'est enregistré pour le moment.',
    "appointments.empty.description": 'Les nouveaux rendez-vous apparaîtront ici automatiquement pour la gestion.',
    // Empty state for audit list
    "audit.empty.title": 'Aucun audit n\'est enregistré pour le moment.',
    "audit.empty.description": 'Les nouveaux audits apparaîtront ici automatiquement pour la gestion.',

    showing: 'Affichage',
    of: 'sur',
    clients2: 'Clients',
    actions: 'Actions',
    active: 'Actif',
    inactive: 'Inactif',
    all: 'Tous',
    clear_filters: 'Effacer les filtres',
    export: 'Exporter',
    confirm_delete: 'Êtes-vous sûr de vouloir supprimer définitivement',
    and_all_appointments: 'et tous ses rendez-vous passés et futurs ?',
    cancel: 'Annuler',
    save: 'Enregistrer',
    delete: 'Supprimer',

    settings_saved: 'Paramètres enregistrés',
    schedules_saved: 'Horaires enregistrés',

    // Appointments
    appointments_description: 'Gérez, créez et modifiez les rendez-vous de vos clients',
    edit_appointment: 'Modifier le rendez-vous',
    delete_appointment: 'Supprimer le rendez-vous',
    confirm_delete_appointment: 'Êtes-vous sûr de vouloir supprimer définitivement le rendez-vous de {client} le {date} à {time} ?',
    time_before_opening: 'Le rendez-vous commence avant l\'heure d\'ouverture du commerce',
    time_after_closing: 'Le rendez-vous se termine après l\'heure de fermeture du commerce',
    time_overlaps_break: 'Le rendez-vous chevauche une période de pause',
    appointment_conflict_title: 'Conflit de rendez-vous',
    appointment_conflict_message: 'Le rendez-vous sélectionné chevauche un autre rendez-vous déjà programmé:',
    accept_conflict: 'Accepter',
    appointment_updated: 'Rendez-vous mis à jour avec succès',
    error_updating_appointment: 'Erreur lors de la mise à jour du rendez-vous',
    complete_required_fields: 'Complétez tous les champs requis',
    enter_notes: 'Notes optionnelles...',
    saving: 'Enregistrement...',
    calendar_description: 'Gérez et organisez les quarts de travail de votre entreprise',
    search_appointments: 'Rechercher par nom ou téléphone',
    scheduled: 'Planifié',
    cancelled: 'Annulé',
    completed: 'Terminé',
    status: 'Statut',
    changed: 'modifié',
    date: 'Date',
    time: 'Heure',
    notes: 'Notes',
    client: 'Client',
    select_client: 'Sélectionner un client',
    select_date: 'Sélectionner une date',
    select_date_range: 'Sélectionner la plage de dates',
    action_filter: 'Type d\'action',
    category_filter: 'Catégorie',
    select_time: "Sélectionner l'heure",
    now: 'Maintenant',
    duration: 'Durée',
    minutes: 'minutes',
    manual_time: "Entrer l'heure manuellement",
    confirmed_over_total: 'Confirmées / Totales',

    // Calendar
    today: "Aujourd'hui",
    previous: 'Précédent',
    day: 'Jour',
    week: 'Semaine',
    month: 'Mois',
    next: 'Suivant',
    week_view: 'Vue Semaine',
    view_mode: 'Vue (Jour/Semaine/Mois)',
    filters: 'Filtres',
    available: 'Disponible',
    break_time: 'Pause',
    outside_hours: 'Hors horaires',
    blocked: 'Bloqué',

    // Settings
    general_settings: 'Paramètres Généraux',
    business_name: "Nom de l'entreprise",
    timezone: 'Fuseau horaire',
    language_setting: 'Langue',
    business_phone: "Téléphone de l'entreprise",
    agent_phone: "Téléphone de l'agent",
    default_duration: 'Durée par défaut',
    additional_durations: 'Durées supplémentaires',
    max_advance: "Délai maximum d'avance",
    days: 'jours',
    months: 'mois',
    working_hours: 'Heures de travail',
    schedule_label: 'Horaire',
    no_schedule: 'Aucun horaire configuré',
    blocked_days: 'Jours bloqués',
    users: 'Utilisateurs',
    full_name: 'Nom complet',
    open: 'Ouvert',
    closed: 'Fermé',
    opening: 'Ouverture',
    closing: 'Fermeture',
    breaks: 'Pauses',
    add_break: 'Ajouter une pause',
    copy_to_other_days: 'Copier vers autres jours',
    add_blocked_day: 'Ajouter jour bloqué',
    plus_add: '+ Ajouter',
    plus_new: '+ Nouveau',
    all_day: 'Toute la journée',
    recurring: 'Récurrent chaque année',
    reason: 'Motif',
    reason_placeholder: 'Ex: Vacances, Jour férié...',
    general_settings_desc: "Configurez les informations de base de votre entreprise",
    please_fill_fields: 'Veuillez remplir : {fields}',
    max_advance_required: "Le délai d\'anticipation doit être supérieur à zéro",
    working_hours_desc: "Définissez les heures d'ouverture pour chaque jour",
    fill_all_hours: 'Veuillez remplir les heures de début et de fin pour tous les jours ouverts',
    invalid_time_range: 'Plage horaire invalide',
    break_outside_hours: "La pause est en dehors des heures d'ouverture",
    breaks_overlap: 'Les pauses se chevauchent',
    blocked_days_desc: "Définissez les jours où il n'est pas possible de planifier des rendez-vous",
    users_desc: "Gérez les accès et les rôles des utilisateurs du système",
    copy_schedule: 'Copier l\'horaire',
    copy_schedule_desc: "Sélectionnez les jours vers lesquels copier l'horaire sélectionné",
    select_days_to_copy: "Veuillez sélectionner au moins un jour à copier",
    schedule_copied: 'Horaire copié',
    business_closed_title: 'Établissement Fermé',
    business_closed_desc: "L'établissement est fermé le {day}. Voulez-vous continuer avec cette date malgré tout ?",
    blocked_day_title: 'Jour Bloqué',
    blocked_day_desc: 'Ce jour est bloqué. Voulez-vous continuer malgré tout ?',
    blocked_day_desc_with_reason: 'Ce jour est bloqué pour : {reason}. Voulez-vous continuer malgré tout ?',

    // Common
    loading: 'Chargement...',
    error: 'Erreur',
    success: 'Succès',
    warning: 'Avertissement',
    info: 'Information',
    search: 'Rechercher',
    filter: 'Filtrer',
    reset: 'Réinitialiser',
    close: 'Fermer',
    confirm: 'Confirmer',
    back: 'Retour',
    next_step: 'Suivant',
    from: 'De',
    to: 'À',

    // Validation messages
    client_name_required: 'Veuillez remplir le nom du client',
    phone_number_required: 'Veuillez remplir le numéro de téléphone',
    invalid_phone_number: 'Veuillez entrer un numéro de téléphone valide',
    phone_duplicate: 'Un client avec ce numéro de téléphone existe déjà',
    email_duplicate: 'Un client avec cet email existe déjà',
    invalid_email: 'Veuillez entrer une adresse email valide',
    password_missing_requirements: 'Le mot de passe doit inclure : ',
    password_min_length: 'au moins 8 caractères',
    password_uppercase: 'une lettre majuscule',
    password_lowercase: 'une lettre minuscule',
    password_number: 'un chiffre',
    password_special: 'un caractère spécial',
    client_created: 'Client créé',
    client_updated: 'Client mis à jour',
    user_created: 'Utilisateur créé',

    registration_date: "Date d'inscription",
    confirm_deactivate_title: 'Êtes-vous sûr ?',
    confirm_deactivate_description: "En le marquant comme inactif, les rendez-vous en attente de ce client seront automatiquement annulés.",
    confirm_activate_title: 'Vous allez activer {name}',
    confirm_activate_description: 'Une fois activé, le client pourra à nouveau planifier et gérer des rendez-vous.',
    confirm_status_change: 'Confirmer le changement de statut',
    confirm_status_change_desc: 'Êtes-vous sûr de vouloir changer le statut de {from} à {to} ?',
    deactivate_user_warning: "En désactivant cet utilisateur, son accès à l'application sera révoqué jusqu'à sa réactivation.",
    activate_user_warning: "En activant cet utilisateur, son accès à l'application sera restauré.",
    confirm_delete_user: "Confirmer la suppression de l'utilisateur",
    delete_user_warning: "La suppression de cet utilisateur est permanente : il perdra l'accès à l'application et les données associées peuvent être supprimées.",
    user_deactivated: 'Utilisateur désactivé',
    user_activated: 'Utilisateur activé',
    user_deleted: 'Utilisateur supprimé',
    confirm_delete_blocked_day: "Confirmer la suppression du jour bloqué",
    delete_blocked_day_warning: "Ce jour bloqué sera définitivement supprimé. Cette action ne peut pas être annulée.",
    blocked_day_deleted: 'Jour bloqué supprimé',
    blocked_day_added: 'Jour bloqué ajouté',
    blocked_day_updated: 'Jour bloqué mis à jour',
    blocked_day_already_exists: 'Un jour bloqué existe déjà et recoupe la plage sélectionnée',
    edit: 'Modifier',
    admin: 'Administrateur',
    staff: 'Personnel',

    // Profile
    profile: 'Profil',
    my_account: 'Mon Compte',
    preferences: 'Préférences',
    edit_profile_title: 'Modifier le profil',
    edit_profile: 'Modifier le profil',
    edit_profile_description: 'Modifiez vos informations personnelles',    profile_name_required: 'Le nom ne peut pas être vide',
    profile_name_duplicate: 'Ce nom d\'utilisateur est déjà utilisé',
    profile_updated: 'Profil mis à jour avec succès',    username: "Nom d'utilisateur",
    dark_mode: 'Mode Sombre',
    light_mode: 'Mode Clair',
    language: 'Langue',
    activity_log: 'Activité',
    help_center: 'Centre d\'Aide',
    select_language: 'Sélectionner la langue',
    client_language: 'Langue du client',
    country_code: 'Indicatif',
    toggle_theme: 'Passer au mode {mode}',
    search_client: 'Rechercher par nom ou téléphone...',

    // Days
    monday: 'Lundi',
    tuesday: 'Mardi',
    wednesday: 'Mercredi',
    thursday: 'Jeudi',
    friday: 'Vendredi',
    saturday: 'Samedi',
    sunday: 'Dimanche',
    // Language names
    language_spanish: 'Espagnol',
    language_english: 'Anglais',
    language_french: 'Français',
    tomorrow: 'Demain',
  },
};

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [businessInfo, setBusinessInfo] = useState<BusinessInfo | null>(null);
  const [language, setLanguageState] = useState<Language>('es');
  const [theme, setThemeState] = useState<Theme>('light');
  const [isLoading, setIsLoading] = useState(false);
  const [initializing, setInitializing] = useState(true);

  const isAuthenticated = user !== null;

  // Apply theme to document
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  // Load user preferences
  useEffect(() => {
    if (user) {
      setLanguageState(user.language);
      setThemeState(user.theme);
    }
  }, [user]);

  // On mount, try to restore session and load user/business info to avoid flash/reload effects
  useEffect(() => {
    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const session = (data as any)?.session;
        if (session?.user) {
          const uid = session.user.id;
          const email = session.user.email;

          // Try to fetch business_users by user_id or email
          const { data: userProfile, error: userErr } = await supabase
            .from('business_users')
            .select('*')
            .or(`user_id.eq.${uid},email.eq.${email}`)
            .limit(1)
            .single();

          if (!userErr && userProfile) {
            const loadedUser = {
              id: uid,
              email: email || userProfile.email,
              full_name: userProfile.full_name || email || 'User',
              role: (userProfile.role as 'admin' | 'staff') || 'staff',
              active: userProfile.active ?? true,
              language: (userProfile.language as Language) || 'es',
              theme: (userProfile.light as Theme) || 'light',
              avatar_url: userProfile.avatar_url,
            };
            setUser(loadedUser);

            // Load business info
            const { data: businessData } = await supabase
              .from('business_info')
              .select('*')
              .single();

            if (businessData) {
              setBusinessInfo({
                ...businessData,
                schedules: businessData.schedules || {},
                appt_slots: businessData.appt_slots || {},
                blocked_day: businessData.blocked_day || [],
                additional_appt_durations: businessData.additional_appt_durations || [15, 30, 45, 60],
              } as any);
            }
          }
        }
      } catch (err) {
        console.error('Error restoring session:', err);
      } finally {
        setInitializing(false);
      }
    })();
  }, []);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    // Persist user preference to Supabase in background
    (async () => {
      try {
        if (!user) return;
        await supabase
          .from('business_users')
          .update({ language: lang })
          .eq('user_id', user.id);

        // Update in-memory user as well to keep UI consistent
        // Use setUser if available
        setUser && setUser({ ...user, language: lang });
      } catch (err) {
        console.error('Error persisting language preference:', err);
      }
    })();
  }, [user, setUser]);

  const setTheme = useCallback((newTheme: Theme) => {
    setThemeState(newTheme);
    // Here we would also update the user preferences in the backend
  }, []);

  const logout = useCallback(() => {
    setUser(null);
    setBusinessInfo(null);
  }, []);

  return (
    <AppContext.Provider
      value={{
        user,
        setUser,
        businessInfo,
        setBusinessInfo,
        language,
        setLanguage,
        theme,
        setTheme,
        isLoading,
        setIsLoading,
        isAuthenticated,
        logout,
      }}
    >
      {initializing ? null : children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}

export function useTranslation() {
  const { language } = useApp();
  return (key: string) => translations[language][key] || key;
}
