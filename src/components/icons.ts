/** The icons the app draws, by their lucide names (the boards' own), so only these are in a bundle. Both sides use this map. */
import {
  ArrowUp, Baby, Ban, Building2, CalendarCheck, CalendarClock, CalendarDays, CalendarPlus, CalendarRange, CalendarX, ChartColumn, Check, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, CircleMinus, CirclePause, Clock, Compass, Copy,
  DoorOpen, Download, Dumbbell, Eraser, ExternalLink, FileCheck, FileText, FileUp, Gift, Globe, HandCoins, Hourglass, House, IdCard, Inbox, Info, Landmark, Languages, Layers, LayoutGrid, ListChecks, ListFilter, LoaderCircle, Lock, LogOut, MailCheck, MapPin, Megaphone, Menu,
  Moon, Paperclip, Pencil, Phone, Plus, Printer, QrCode, ReceiptText, RefreshCw, Repeat, Rocket, ScanLine, Search, Send, Settings, Shield, ShieldCheck, Smartphone, Sparkles, Star, Sun, Tag, Ticket, Trash2, TriangleAlert, Undo2, UserPlus, UserRound, UserRoundCheck, UsersRound, WifiOff, X,
  ArrowRight, BadgeCheck, Bell, Camera, CircleDot, CreditCard, Ellipsis, GripVertical, KeyRound, Link, LockOpen, Mail, MailOpen, Palette, Play, Scale, ScrollText, ShieldAlert, Shuffle, Bike, Flame, HeartPulse, Leaf, Music, Waves, StickyNote, Store, Timer, Trash, TrendingUp, UserX,
  type LucideIcon,
} from "lucide-react";

export const ICONS = {
  "arrow-up": ArrowUp, baby: Baby, ban: Ban, "building-2": Building2, "calendar-check": CalendarCheck, "calendar-clock": CalendarClock, "calendar-days": CalendarDays, "calendar-plus": CalendarPlus, "calendar-range": CalendarRange, "calendar-x": CalendarX, "chart-column": ChartColumn,
  check: Check, "chevron-down": ChevronDown, "chevron-left": ChevronLeft, "chevron-right": ChevronRight, "circle-alert": CircleAlert, "circle-check": CircleCheck, "circle-minus": CircleMinus, "circle-pause": CirclePause, clock: Clock, compass: Compass, copy: Copy,
  "door-open": DoorOpen, download: Download, dumbbell: Dumbbell, eraser: Eraser, "external-link": ExternalLink, "file-check": FileCheck, "file-text": FileText, "file-up": FileUp, gift: Gift, globe: Globe, "hand-coins": HandCoins, hourglass: Hourglass, house: House, "id-card": IdCard, inbox: Inbox, info: Info,
  landmark: Landmark, languages: Languages, layers: Layers, "layout-grid": LayoutGrid, "list-checks": ListChecks, "list-filter": ListFilter, "loader-circle": LoaderCircle, lock: Lock, "log-out": LogOut, "mail-check": MailCheck, "map-pin": MapPin, megaphone: Megaphone, menu: Menu, moon: Moon,
  paperclip: Paperclip, pencil: Pencil, phone: Phone, plus: Plus, printer: Printer, "qr-code": QrCode, "receipt-text": ReceiptText, "refresh-cw": RefreshCw, repeat: Repeat, rocket: Rocket, "scan-line": ScanLine, search: Search, send: Send, settings: Settings, shield: Shield, "shield-check": ShieldCheck, smartphone: Smartphone,
  sparkles: Sparkles, star: Star, sun: Sun, tag: Tag, ticket: Ticket, "trash-2": Trash2, "triangle-alert": TriangleAlert, "undo-2": Undo2, "user-plus": UserPlus, "user-round": UserRound, "user-round-check": UserRoundCheck, "users-round": UsersRound, "wifi-off": WifiOff, x: X,
  // the staff side
  "arrow-right": ArrowRight, "badge-check": BadgeCheck, bell: Bell, camera: Camera, "circle-dot": CircleDot, "credit-card": CreditCard, ellipsis: Ellipsis, "grip-vertical": GripVertical, "key-round": KeyRound, link: Link, "lock-open": LockOpen, mail: Mail, "mail-open": MailOpen, palette: Palette, play: Play, scale: Scale, "scroll-text": ScrollText, "shield-alert": ShieldAlert, shuffle: Shuffle, "sticky-note": StickyNote, store: Store, timer: Timer, trash: Trash, "trending-up": TrendingUp, "user-x": UserX,
  // kinds of class
  bike: Bike, flame: Flame, "heart-pulse": HeartPulse, leaf: Leaf, music: Music, waves: Waves,
} satisfies Record<string, LucideIcon>;
export type IconName = keyof typeof ICONS;

/** Icons that point a way turn round when the page reads right to left. */
export const FLIPPED: ReadonlySet<IconName> = new Set(["arrow-right", "chevron-left", "chevron-right", "log-out", "send", "undo-2", "external-link"]);

/** What a studio picks from for a kind of class. */
export const CLASS_ICONS = ["dumbbell", "sun", "moon", "star", "sparkles", "flame", "leaf", "waves", "music", "bike", "heart-pulse", "baby"] as const satisfies readonly IconName[];

/** A class type's own icon (`class_types.icon`), or a plain one when this app does not carry it. */
export const classIcon = (name: string | null): IconName => (name !== null && name in ICONS ? (name as IconName) : "dumbbell");
