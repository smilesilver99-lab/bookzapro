import { useTranslation, useApp } from '@/contexts/AppContext';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { clientsApi } from '@/lib/api';
import { toast } from 'sonner';
import { useState } from 'react';

interface DeleteClientModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  client?: any;
  onConfirm?: () => void;
}

export function DeleteClientModal({ open, onOpenChange, client, onConfirm }: DeleteClientModalProps) {
  const t = useTranslation();
  const { user, businessInfo } = useApp();
  const [isLoading, setIsLoading] = useState(false);

  const handleDelete = async () => {
    if (!client || !user?.id || !businessInfo?.id) {
      toast.error('Información no disponible');
      return;
    }

    setIsLoading(true);
    try {
      const response = await clientsApi.deleteClient(
        user.id,
        businessInfo.id,
        businessInfo.business_name || '',
        client.id,
        client.client_name,
        client.client_email,
        client.client_phone_number,
        client.notes,
        client.client_language,
        client.client_state.toLowerCase() === 'active' ? 'active' : 'inactive',
        user.full_name || '',
        user.role || ''
      );

      if (response.success && response.data?.action === 'completed' && response.data?.success === true) {
        onOpenChange(false);
        onConfirm?.();
      } else {
        toast.error(response.error || 'Error deleting client: Invalid response');
      }
    } catch (error) {
      console.error('Error deleting client:', error);
      toast.error(t('error'));
    } finally {
      setIsLoading(false);
    }
  };

  if (!client) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('delete_client')}</DialogTitle>
          <DialogDescription>{t('confirm_delete')} <strong>{client.client_name}</strong> {t('and_all_appointments')}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-row justify-end space-x-2 w-full">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isLoading}>{t('cancel')}</Button>
          <Button variant="destructive" onClick={handleDelete} disabled={isLoading}>{isLoading ? t('loading') : t('delete')}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
