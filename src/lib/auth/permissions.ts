// LATER: role-based access (docs/UI-integration/FUTURE_PERMISSIONS.md). The server checks every call; the UI
// hides nothing for now. Menus, guards and buttons already ask these functions, so the later work stays here.

const PERMISSIONS_ENABLED: boolean = false;

/** Nothing is loaded yet, so nothing is held. */
const held = (code: string): boolean => code === "";

/** A `repair.*` permission held for the whole tenant. */
export const can = (code: string): boolean => !PERMISSIONS_ENABLED || held(code);

/** A `repair.*` permission held at one depot at least. */
export const canAnywhere = (code: string): boolean => !PERMISSIONS_ENABLED || held(code);

/** A Platform permission (`revenue.tariff.*`, `admin.*`, `mdm.*`). */
export const platformCan = (code: string): boolean => !PERMISSIONS_ENABLED || held(code);
