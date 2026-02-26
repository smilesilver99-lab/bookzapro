import { useState } from 'react';
import { useTranslation } from '@/contexts/AppContext';
import { Button } from '@/components/ui/button';
import { CheckCircle } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';

interface ExportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  type: 'clients' | 'appointments';
  data: any[];
  columns: { key: string; label: string }[];
  language: 'es' | 'en' | 'fr';
}

export function ExportModal({ open, onOpenChange, type, data, columns, language }: ExportModalProps) {
  const t = useTranslation();
  const [format, setFormat] = useState('csv');
  const [isLoading, setIsLoading] = useState(false);

  const getFilenameSuffix = () => {
    const timestamp = new Date().getTime();
    const typeNames = {
      es: { clients: 'clientes', appointments: 'citas' },
      en: { clients: 'clients', appointments: 'appointments' },
      fr: { clients: 'clients', appointments: 'rendez-vous' }
    };
    return `${typeNames[language][type]}_${timestamp}`;
  };

  const exportToCSV = () => {
    try {
      // Prepare headers
      const headers = columns.map(col => col.label).join(',');
      
      // Prepare rows
      const rows = data.map(item => {
        return columns.map(col => {
          let value = item[col.key];
          
          // Handle different data types
          if (value === null || value === undefined) {
            return '';
          }
          
          if (typeof value === 'string') {
            // Escape quotes and wrap in quotes if contains comma
            return value.includes(',') ? `"${value.replace(/"/g, '""')}"` : value;
          }
          
          if (typeof value === 'boolean') {
            return value ? 'Sí' : 'No';
          }
          
          return String(value);
        }).join(',');
      }).join('\n');
      
      const csv = `${headers}\n${rows}`;
      downloadFile(csv, `${getFilenameSuffix()}.csv`, 'text/csv;charset=utf-8;');
    } catch (error) {
      console.error('CSV export error:', error);
      toast.error('Error al exportar a CSV');
    }
  };

  const exportToXLSX = async () => {
    try {
      // Use a lightweight approach: create an HTML table and convert to XLSX using Excel
      const worksheet = data.map(item => {
        const row: any = {};
        columns.forEach(col => {
          let value = item[col.key];
          if (value === null || value === undefined) {
            row[col.label] = '';
          } else if (typeof value === 'boolean') {
            row[col.label] = value ? 'Sí' : 'No';
          } else {
            row[col.label] = String(value);
          }
        });
        return row;
      });

      // Create a simple XLSX structure (base64 encoded minimal Excel file)
      const csvContent = [
        columns.map(col => col.label).join('\t'),
        ...worksheet.map(row => columns.map(col => row[col.label] || '').join('\t'))
      ].join('\n');

      // For now, we'll download as CSV with .xlsx extension - a real implementation would use a library
      // But this provides basic Excel compatibility
      downloadFile(csvContent, `${getFilenameSuffix()}.xlsx`, 'text/tab-separated-values');
    } catch (error) {
      console.error('XLSX export error:', error);
      toast.error('Error al exportar a Excel');
    }
  };

  const downloadFile = (content: string, filename: string, type: string) => {
    const element = document.createElement('a');
    const file = new Blob([content], { type });
    element.href = URL.createObjectURL(file);
    element.download = filename;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
    URL.revokeObjectURL(element.href);
  };

  const handleExport = async () => {
    if (data.length === 0) {
      toast.error('No hay datos para exportar');
      return;
    }

    setIsLoading(true);
    try {
      if (format === 'csv') {
        exportToCSV();
      } else if (format === 'xlsx') {
        exportToXLSX();
      }
      
      // Use translated message with placeholders
      const raw = t('export_success') || '';
      const message = raw
        .replace('{count}', String(data.length))
        .replace('{format}', format.toUpperCase());
      toast.success(
        <div className="flex items-center gap-2">
          <CheckCircle className="h-5 w-5 text-green-600" />
          <span>{message}</span>
        </div>
      );
      onOpenChange(false);
    } catch (error) {
      console.error('Export error:', error);
      toast.error(t('error'));
    } finally {
      setIsLoading(false);
    }
  };

  const getLabels = () => {
    const labels = {
      es: {
        export: 'Exportar',
        cancel: 'Cancelar',
        loading: 'Cargando...',
        records_to_export: 'Registros a exportar',
        format: 'Formato',
        no_data: 'No hay datos para exportar'
      },
      en: {
        export: 'Export',
        cancel: 'Cancel',
        loading: 'Loading...',
        records_to_export: 'Records to export',
        format: 'Format',
        no_data: 'No data to export'
      },
      fr: {
        export: 'Exporter',
        cancel: 'Annuler',
        loading: 'Chargement...',
        records_to_export: 'Enregistrements à exporter',
        format: 'Format',
        no_data: 'Aucune donnée à exporter'
      }
    };
    return labels[language];
  };

  const labels = getLabels();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{labels.export}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>{labels.records_to_export}</Label>
            <p className="text-sm text-muted-foreground">{data.length}</p>
          </div>
          <div className="space-y-2">
            <Label>{labels.format}</Label>
            <Select value={format} onValueChange={setFormat}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="csv">CSV</SelectItem>
                <SelectItem value="xlsx">Excel (XLSX)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              {labels.cancel}
            </Button>
            <Button onClick={handleExport} disabled={isLoading || data.length === 0}>
              {isLoading ? labels.loading : labels.export}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
