import { useTheme } from "next-themes";
import { Toaster as Sonner, toast as baseToast } from "sonner";
import { CheckCircle, AlertTriangle } from "lucide-react";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      toastOptions={{
        success: {
          icon: <CheckCircle className="h-5 w-5 text-green-600" />,
        },
        error: {
          icon: <AlertTriangle className="h-5 w-5 text-orange-500" />,
        },
        warning: {
          icon: <AlertTriangle className="h-5 w-5 text-orange-500" />,
        },
        classNames: {
          toast:
            "group toast group-[.toaster]:bg-card group-[.toaster]:text-card-foreground group-[.toaster]:border group-[.toaster]:border-border group-[.toaster]:shadow-lg",
          description: "group-[.toast]:text-muted-foreground",
          actionButton: "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
          cancelButton: "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
// Provide a wrapped toast with default success and warning icons
const toast = Object.assign(
  ((...args: Parameters<typeof baseToast>) => baseToast(...args)) as typeof baseToast,
  {
    ...baseToast,
    success: (message: Parameters<typeof baseToast.success>[0], options?: Parameters<typeof baseToast.success>[1]) =>
      baseToast.success(message, {
        icon: options?.icon ?? <CheckCircle className="h-5 w-5 text-green-600" />,
        ...options,
      }),
    error: (message: Parameters<typeof baseToast.error>[0], options?: Parameters<typeof baseToast.error>[1]) =>
      baseToast.error(message, {
        icon: options?.icon ?? <AlertTriangle className="h-5 w-5 text-orange-500" />,
        ...options,
      }),
    warning: (message: Parameters<typeof baseToast.warning>[0], options?: Parameters<typeof baseToast.warning>[1]) =>
      baseToast.warning(message, {
        icon: options?.icon ?? <AlertTriangle className="h-5 w-5 text-orange-500" />,
        ...options,
      }),
  }
);

export { toast };
