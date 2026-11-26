/** Spatial-temporal surface protocol (v1, minimal runtime subset). */

export type SurfaceRole =
  | "content"
  | "navigation"
  | "chrome"
  | "overlay"
  | "transient";

export type HostRegion =
  | "app.header"
  | "app.sidebar"
  | "app.main"
  | "app.footer"
  | "app.overlay"
  | "app.splash";

export type SurfacePresenceMode =
  | "persistent"
  | "conditional"
  | "transient"
  | "scheduled";

export type SurfaceRepeat =
  | "once-per-session"
  | "once-per-day"
  | "once-per-mount"
  | "every-mount";

export interface SurfaceTrigger {
  type: string;
  [key: string]: unknown;
}

export interface SurfacePlacement {
  regions: HostRegion[];
  role: SurfaceRole;
  sizing?: {
    minWidth?: number;
    minHeight?: number;
    weight?: number;
    maxInstances?: number;
  };
  behavior?: {
    dismissible?: boolean;
    modal?: boolean;
    stacking?: number;
    focusTrap?: boolean;
  };
}

export interface SurfacePresence {
  mode: SurfacePresenceMode;
  showOn?: SurfaceTrigger;
  showWhen?: SurfaceTrigger;
  dismissOn?: SurfaceTrigger;
  repeat?: SurfaceRepeat;
}
