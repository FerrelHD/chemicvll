"use client";

import { cn } from "@/lib/utils";
import Link, { LinkProps } from "next/link";
import React, { useState, useEffect, createContext, useContext } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Menu, X } from "lucide-react";

interface Links {
  label: string;
  href?: string;
  icon: React.JSX.Element | React.ReactNode;
  onClick?: () => void;
  isActive?: boolean;
  badge?: number | string;
  badgeTone?: "neutral" | "primary" | "success";
}

interface SidebarContextProps {
  open: boolean;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
  animate: boolean;
}

const SidebarContext = createContext<SidebarContextProps | undefined>(
  undefined
);

export const useSidebar = () => {
  const context = useContext(SidebarContext);
  if (!context) {
    throw new Error("useSidebar must be used within a SidebarProvider");
  }
  return context;
};

export const SidebarProvider = ({
  children,
  open: openProp,
  setOpen: setOpenProp,
  animate = true,
}: {
  children: React.ReactNode;
  open?: boolean;
  setOpen?: React.Dispatch<React.SetStateAction<boolean>>;
  animate?: boolean;
}) => {
  const [openState, setOpenState] = useState(false);

  const open = openProp !== undefined ? openProp : openState;
  const setOpen = setOpenProp !== undefined ? setOpenProp : setOpenState;

  return (
    <SidebarContext.Provider value={{ open, setOpen, animate }}>
      {children}
    </SidebarContext.Provider>
  );
};

export const Sidebar = ({
  children,
  open,
  setOpen,
  animate,
}: {
  children: React.ReactNode;
  open?: boolean;
  setOpen?: React.Dispatch<React.SetStateAction<boolean>>;
  animate?: boolean;
}) => {
  return (
    <SidebarProvider open={open} setOpen={setOpen} animate={animate}>
      {children}
    </SidebarProvider>
  );
};

export const SidebarBody = (props: React.ComponentProps<"div">) => {
  return (
    <>
      <DesktopSidebar {...props} />
      <MobileSidebar {...props} />
    </>
  );
};

export const DesktopSidebar = ({
  className,
  children,
  ...props
}: React.ComponentProps<"div">) => {
  return (
    <div
      className={cn(
        "h-full px-2.5 lg:px-3.5 py-4 hidden md:flex md:flex-col bg-surface-container-low/85 backdrop-blur-2xl border-r border-transparent w-[64px] lg:w-[240px] flex-shrink-0 transition-all duration-300 select-none",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
};

export const MobileSidebar = ({
  className,
  children,
}: React.ComponentProps<"div">) => {
  const { open, setOpen } = useSidebar();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, setOpen]);

  // Edge-zone swipe from left (<= 56px) opens drawer on mobile without fighting vertical/horizontal scroll
  useEffect(() => {
    if (open) return;
    let startX = 0;
    let startY = 0;
    let tracking = false;

    const onTouchStart = (e: TouchEvent) => {
      if (window.innerWidth >= 768 || e.touches.length !== 1) return;
      const touch = e.touches[0];
      if (touch.clientX > 56) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select")) return;
      startX = touch.clientX;
      startY = touch.clientY;
      tracking = true;
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (!tracking) return;
      tracking = false;
      const touch = e.changedTouches[0];
      if (!touch) return;
      const dx = touch.clientX - startX;
      const dy = Math.abs(touch.clientY - startY);
      if (dx >= 50 && dx > dy * 1.5) {
        setOpen(true);
      }
    };

    const onTouchCancel = () => {
      tracking = false;
    };

    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", onTouchCancel, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchCancel);
    };
  }, [open, setOpen]);

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop Overlay with tap dismiss */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setOpen(false)}
            className="fixed inset-0 bg-black/50 z-[90] md:hidden cursor-pointer"
          />

          {/* Slide-out Drawer Panel */}
          <motion.div
            initial={{ x: "-100%" }}
            animate={{ x: 0 }}
            exit={{ x: "-100%" }}
            transition={{
              type: "spring",
              damping: 28,
              stiffness: 300,
            }}
            drag="x"
            dragDirectionLock
            dragConstraints={{ left: -288, right: 0 }}
            dragElastic={{ left: 0.1, right: 0 }}
            onDragEnd={(_, info) => {
              if (info.offset.x < -70 || info.velocity.x < -300) {
                setOpen(false);
              }
            }}
            className={cn(
              "fixed inset-y-0 left-0 w-72 max-w-[85vw] h-full bg-surface-container-low/95 backdrop-blur-2xl px-5 pt-[calc(1.25rem+env(safe-area-inset-top,0px))] pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] z-[100] flex flex-col justify-between md:hidden shadow-2xl border-r border-black/[0.08] dark:border-white/[0.09] select-none touch-pan-y",
              className
            )}
          >
            <button
              type="button"
              aria-label="Close menu"
              className="absolute right-3.5 top-3.5 z-50 text-on-surface-variant hover:text-on-surface cursor-pointer w-10 h-10 rounded-full hover:bg-surface-container-high flex items-center justify-center transition active:scale-95"
              onClick={() => setOpen(false)}
            >
              <X className="w-5 h-5" />
            </button>
            {children}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

export const SidebarLink = ({
  link,
  className,
  ...props
}: {
  link: Links;
  className?: string;
  props?: any;
}) => {
  const badgeToneClass =
    link.badgeTone === "success"
      ? "bg-success-container text-success border-success/25"
      : link.badgeTone === "primary"
      ? "bg-primary-container/15 text-primary-container border-primary-container/25"
      : "bg-black/[0.05] dark:bg-white/[0.07] text-on-surface-variant border-black/[0.06] dark:border-white/[0.08]";

  const content = (
    <>
      {link.isActive && (
        <motion.div
          layoutId="desktopSidebarPill"
          className="absolute inset-0 rounded-xl bg-white/90 dark:bg-white/[0.09] border border-black/[0.06] dark:border-white/[0.11] shadow-[0_2px_8px_rgba(0,0,0,0.06),inset_0_1px_0_rgba(255,255,255,0.12)] z-0"
          transition={{ type: "spring", stiffness: 420, damping: 34 }}
        />
      )}
      <div className="relative z-10 flex-shrink-0 flex items-center justify-center w-6 h-6">
        {link.icon}
        {link.badge !== undefined && link.badgeTone === "success" && (
          <span
            aria-hidden="true"
            className="hidden md:block lg:hidden absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-success ring-2 ring-surface-container-low"
          />
        )}
      </div>
      <span
        className={cn(
          "relative z-10 text-[13.5px] whitespace-nowrap inline-block md:hidden lg:inline-block !p-0 !m-0 tracking-[-0.01em]",
          link.isActive
            ? "text-on-surface font-semibold"
            : "text-on-surface-variant group-hover/sidebar:text-on-surface font-medium"
        )}
      >
        {link.label}
      </span>
      {link.badge !== undefined && (
        <span
          className={cn(
            "relative z-10 ml-auto md:hidden lg:inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-mono font-semibold border tabular-nums",
            badgeToneClass
          )}
        >
          {link.badge}
        </span>
      )}
    </>
  );

  const baseClass = cn(
    "relative flex items-center justify-start md:justify-center lg:justify-start gap-3 group/sidebar min-h-[42px] py-2 px-2.5 rounded-xl transition-colors duration-150 cursor-pointer w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container",
    link.isActive
      ? "text-on-surface"
      : "text-on-surface-variant hover:text-on-surface hover:bg-black/[0.035] dark:hover:bg-white/[0.04]",
    className
  );

  if (link.onClick) {
    return (
      <button
        type="button"
        onClick={link.onClick}
        title={link.label}
        className={baseClass}
        {...props}
      >
        {content}
      </button>
    );
  }

  return (
    <Link
      href={link.href || "#"}
      title={link.label}
      className={baseClass}
      {...props}
    >
      {content}
    </Link>
  );
};

