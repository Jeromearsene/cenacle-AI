// Small inline icons (the page cannot rely on a font having the right glyphs). They are
// decorative: the text next to them says the same thing.
import type { ComponentChildren } from 'preact';

function Icon({ children, size = 20 }: { children: ComponentChildren; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      role="presentation"
    >
      {children}
    </svg>
  );
}

/** The app mark: a ring of six rounded arcs, one color each (the same as the app icon). */
export const CenacleMark = ({ size = 22 }: { size?: number }) => (
  <svg
    class="brand-logo flex-none"
    width={size}
    height={size}
    viewBox="170 170 684 684"
    fill="none"
    stroke-width="112"
    stroke-linecap="round"
    aria-hidden="true"
    role="presentation"
  >
    <path stroke="#d97757" d="M702.9 321.1A270 270 0 0 0 530.8 242.7" />
    <path stroke="#d4a72c" d="M512 242A270 270 0 0 0 334.9 308.2" />
    <path stroke="#788c5d" d="M321.1 321.1A270 270 0 0 0 242.7 493.2" />
    <path stroke="#4aa3a2" d="M242 512A270 270 0 0 0 308.2 689.1" />
    <path stroke="#6a9bcc" d="M321.1 702.9A270 270 0 0 0 493.2 781.3" />
    <path stroke="#b58bd1" d="M512 782A270 270 0 0 0 702.9 702.9" />
  </svg>
);

/** A bell: what Cénacle tells the user about. */
export const BellIcon = () => (
  <Icon size={17}>
    <path d="M5 14V9a5 5 0 0 1 10 0v5l1.5 1.5h-13zM8.5 17.5h3" />
  </Icon>
);

/** Three full lines: the accounts in their own order. */
export const ListIcon = () => (
  <Icon size={14}>
    <path d="M3 5h14M3 10h14M3 15h14" />
  </Icon>
);

/** Lines in two blocks: the accounts gathered by service. */
export const GroupedIcon = () => (
  <Icon size={14}>
    <path d="M3 4h14M3 8h8M3 13h14M3 17h8" />
  </Icon>
);

/** Two opposite arrows: the two cells trade places. */
export const SwapIcon = () => (
  <Icon>
    <path d="M3 7h12M12 4l3 3-3 3" />
    <path d="M17 13H5M8 10l-3 3 3 3" />
  </Icon>
);

/** An arrow into a box: the dropped account takes the place of the cell. */
export const ReplaceIcon = () => (
  <Icon>
    <rect x="9" y="3" width="8" height="8" rx="1.5" />
    <path d="M3 13l4 4M3 17v-4h4M5 15l8-5" />
  </Icon>
);

/** A circle with a bar: not allowed. */
export const NoRoomIcon = () => (
  <Icon>
    <circle cx="10" cy="10" r="7" />
    <path d="M5 15L15 5" />
  </Icon>
);

/** Columns of equal width. */
export const EqualizeIcon = () => (
  <Icon>
    <rect x="3" y="4" width="14" height="12" rx="1.5" />
    <path d="M8 4v12M12 4v12" />
  </Icon>
);

/** Six dots: something that can be grabbed. */
export const GripIcon = () => (
  <Icon>
    {[7, 13].flatMap((x) =>
      [5, 10, 15].map((y) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="1.2" fill="currentColor" stroke="none" />
      ))
    )}
  </Icon>
);

/** A screen on a stand: follow the system setting. */
export const SystemIcon = () => (
  <Icon size={14}>
    <rect x="2.5" y="3.5" width="15" height="10" rx="1.5" />
    <path d="M7 17h6M10 13.5V17" />
  </Icon>
);

/** The frame shared by the icons of the header and row buttons: same box and same stroke, so that
    none of them looks bigger or bolder than its neighbor. */
function ActionIcon({ children, size = 14 }: { children: ComponentChildren; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

/** A ring with a "play" inside: the next usage window is started again by itself. */
export const RelaunchIcon = ({ size }: { size?: number }) => (
  <ActionIcon size={size}>
    <circle cx="8" cy="8" r="6" />
    <path d="M6.9 5.7v4.6l3.7-2.3z" fill="currentColor" stroke="none" />
  </ActionIcon>
);

/** A clock of the same ring as the relaunch: a message to send later. */
export const ScheduleIcon = ({ size }: { size?: number }) => (
  <ActionIcon size={size}>
    <circle cx="8" cy="8" r="6" />
    <path d="M8 4.8V8l2.2 1.4" />
  </ActionIcon>
);

/** A play head after a bar: the conversation goes on where it was cut. */
export const ResumeIcon = ({ size }: { size?: number }) => (
  <ActionIcon size={size}>
    <path d="M3 3.5v9" />
    <path d="M6.5 3.8v8.4L13 8z" />
  </ActionIcon>
);

/** A turning arrow: load the page again. Its head sticks out in a corner, hence the smaller ring. */
export const ReloadIcon = () => (
  <ActionIcon>
    <path d="M13.25 8a5.25 5.25 0 1 1-1.57-3.76l1.57 1.49" />
    <path d="M13.25 2.75v2.98h-2.98" />
  </ActionIcon>
);

/** A cross: close or remove. It reaches less far than the rings, which look smaller than it. */
export const CloseIcon = ({ size }: { size?: number }) => (
  <ActionIcon size={size}>
    <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
  </ActionIcon>
);

/** An arrow pointing left: leave this full-window page for the one behind it. */
export const BackIcon = ({ size }: { size?: number }) => (
  <ActionIcon size={size}>
    <path d="M10.5 3.5L5 8l5.5 4.5" />
  </ActionIcon>
);

/** A pencil: rename or edit. */
export const EditIcon = ({ size }: { size?: number }) => (
  <ActionIcon size={size}>
    <path d="M10.8 2.7a1.77 1.77 0 0 1 2.5 2.5L5.5 13 2.3 13.7 3 10.5zM9.6 3.9l2.5 2.5" />
  </ActionIcon>
);

/** A clock face: a time of day (the estimated reset). */
export const ClockIcon = ({ size = 12 }: { size?: number }) => (
  <Icon size={size}>
    <circle cx="10" cy="10" r="8" />
    <path d="M10 5.5V10l3 1.8" />
  </Icon>
);

/** The language tag (EN, FR…) in a small box. */
export const LanguageBadge = ({ code }: { code: string }) => (
  <span
    aria-hidden="true"
    class="rounded-[3px] border border-current px-[3px] text-[8px] font-semibold uppercase leading-[11px]"
  >
    {code}
  </span>
);

/** A window with a panel on its left: the sidebar. */
export const SidebarIcon = ({ size = 16 }: { size?: number }) => (
  <Icon size={size}>
    <rect x="2.5" y="3.5" width="15" height="13" rx="2.5" />
    <path d="M8 3.5v13" />
  </Icon>
);

/** A plus sign: add something. */
export const PlusIcon = () => (
  <Icon>
    <path d="M10 4v12M4 10h12" />
  </Icon>
);

/** Four cells: the grid layout. */
export const GridLayoutIcon = () => (
  <Icon>
    <rect x="3" y="3" width="6" height="6" rx="1.2" />
    <rect x="11" y="3" width="6" height="6" rx="1.2" />
    <rect x="3" y="11" width="6" height="6" rx="1.2" />
    <rect x="11" y="11" width="6" height="6" rx="1.2" />
  </Icon>
);

/** One big cell: the single-account layout. */
export const SingleLayoutIcon = () => (
  <Icon>
    <rect x="3" y="3" width="14" height="14" rx="2" />
  </Icon>
);

/** A gear: the button that opens the settings. */
export const GearIcon = ({ size = 20 }: { size?: number }) => (
  <Icon size={size}>
    <path d="M8.3 4.4 L8.6 2.1 L11.4 2.1 L11.7 4.4 L12.8 4.8 L14.6 3.4 L16.6 5.4 L15.2 7.2 L15.6 8.3 L17.9 8.6 L17.9 11.4 L15.6 11.7 L15.2 12.8 L16.6 14.6 L14.6 16.6 L12.8 15.2 L11.7 15.6 L11.4 17.9 L8.6 17.9 L8.3 15.6 L7.2 15.2 L5.4 16.6 L3.4 14.6 L4.8 12.8 L4.4 11.7 L2.1 11.4 L2.1 8.6 L4.4 8.3 L4.8 7.2 L3.4 5.4 L5.4 3.4 L7.2 4.8z" />
    <circle cx="10" cy="10" r="2.6" />
  </Icon>
);

/** Three sliders: the general settings. */
export const SlidersIcon = () => (
  <Icon size={17}>
    <path d="M3 5h9M16 5h1M3 10h2M9 10h8M3 15h7M14 15h3" />
    <circle cx="14" cy="5" r="1.8" />
    <circle cx="7" cy="10" r="1.8" />
    <circle cx="12" cy="15" r="1.8" />
  </Icon>
);

/** A head and shoulders: the accounts. */
export const PersonIcon = () => (
  <Icon size={17}>
    <circle cx="10" cy="6.7" r="3.2" />
    <path d="M3.5 17c.8-3.4 3.4-5 6.5-5s5.7 1.6 6.5 5" />
  </Icon>
);

/** A keyboard: the shortcuts. */
export const KeyboardIcon = () => (
  <Icon size={17}>
    <rect x="2.5" y="5" width="15" height="10" rx="2" />
    <path d="M5.5 8h.1M8.5 8h.1M11.5 8h.1M14.5 8h.1M6 12h8" />
  </Icon>
);

/** A heartbeat: diagnostics. */
export const PulseIcon = () => (
  <Icon size={17}>
    <path d="M2.5 11H6l2-6 3.5 10 2-6 1 2h3" />
  </Icon>
);

/** A magnifying glass: search. */
export const SearchIcon = ({ size = 15 }: { size?: number }) => (
  <Icon size={size}>
    <circle cx="9" cy="9" r="6.5" />
    <path d="M17 17l-5-5" />
  </Icon>
);

/** A thumbtack: pin a conversation in place (see shared/pinned.ts), or that it already is one. */
export const PinIcon = ({ size }: { size?: number }) => (
  <ActionIcon size={size}>
    <path d="M9.8 2.2l4 4-1.6 1.6.9 3.3-1.1 1.1-3-3-3.6 3.6-1-1 3.6-3.6-3-3 1.1-1.1 3.3.9z" />
    <path d="M6.3 9.7L3 13" />
  </ActionIcon>
);

/** A chevron pointing right: a section is collapsed; rotated 90° in CSS when it is expanded. */
export const ChevronIcon = ({ size }: { size?: number }) => (
  <ActionIcon size={size}>
    <path d="M5.5 3.5l5 4.5-5 4.5" />
  </ActionIcon>
);

/** A triangle with an exclamation mark: a pinned conversation that is no longer reachable. */
export const WarningIcon = ({ size = 20 }: { size?: number }) => (
  <Icon size={size}>
    <path d="M10 3.2L17.6 16.4H2.4z" stroke-linejoin="round" />
    <path d="M10 8.3v4" />
    <circle cx="10" cy="14.6" r="0.9" fill="currentColor" stroke="none" />
  </Icon>
);

/** Two sheets: copy. */
export const CopyIcon = () => (
  <Icon size={14}>
    <rect x="7" y="7" width="10" height="10" rx="2" />
    <path d="M4 13H3V3h10v1" />
  </Icon>
);

/** A tick: done. */
export const CheckIcon = () => (
  <Icon size={14}>
    <path d="M4 10.5l4 4 8-9" />
  </Icon>
);
