import { Toaster as Sonner } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="dark"
      position="top-center"
      className="toaster group !w-[calc(100%-2rem)] !max-w-md sm:!max-w-lg md:!max-w-xl lg:!max-w-2xl !px-0"
      style={
        {
          "--width": "100%",
          left: "50%",
          right: "auto",
          transform: "translateX(-50%)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast:
            "group toast !rounded-full !bg-gradient-to-r !from-[hsl(220,80%,35%)] !via-[hsl(200,80%,55%)] !to-[hsl(145,72%,42%)] !text-white !border-0 !shadow-[0_4px_24px_rgba(59,130,246,0.35)] !py-2.5 !px-6 !font-light !overflow-hidden !min-h-0 !w-full !flex !flex-row !items-center !gap-2 !flex-nowrap",
          content:
            "!flex !flex-row !items-center !gap-2 !min-w-0 !flex-nowrap !overflow-hidden",
          title:
            "!whitespace-nowrap !inline !text-white !font-light !text-sm !truncate",
          description:
            "!whitespace-nowrap !inline !text-white/90 !font-light !text-xs !truncate",
          actionButton: "!bg-white/20 !text-white !shrink-0",
          cancelButton: "!bg-white/20 !text-white !shrink-0",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
