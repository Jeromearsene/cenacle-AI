// The small drawings that show what a setting does. Each one is complete at rest; the parts with a
// `diagram-*` class move while the `demo` element around them is hovered or focused (styles.css).
import type { SidebarMode } from '../../../shared/sidebar';
import type { SwitcherOrder } from '../../../shared/switcher';
import type { PublicState, Theme } from '../../../shared/types';
import { useT } from '../../i18n';

/** The colors of the drawings: those of the accounts first, then the others on offer. */
export function diagramColors(state: PublicState, count: number): string[] {
  const own = state.accounts.map((a) => a.color);
  return [...new Set([...own, ...state.palette])].slice(0, count);
}

/** A small window painted with one of the two palettes. */
function ThemeWindow({ scheme }: { scheme: 'light' | 'dark' }) {
  const color = (name: string) => `var(--palette-${scheme}-${name})`;
  return (
    <span class="flex h-full" style={{ background: color('bg') }}>
      <span class="w-[30%]" style={{ background: color('panel') }} />
      <span class="flex flex-1 flex-col gap-1.5 p-2.5">
        <span class="h-1.5 w-3/5 rounded-full bg-accent" />
        <span class="h-1.5 rounded-full" style={{ background: color('line') }} />
        <span class="h-1.5 w-4/5 rounded-full" style={{ background: color('line') }} />
      </span>
    </span>
  );
}

/** A window in the theme it stands for, whatever the theme in use. System: half of each. */
export function ThemeDrawing({ theme }: { theme: Theme }) {
  return (
    <span class="relative block h-20 overflow-hidden rounded-[7px] border border-line">
      <ThemeWindow scheme={theme === 'dark' ? 'dark' : 'light'} />
      {theme === 'system' && (
        <span class="absolute inset-0 [clip-path:polygon(58%_0,100%_0,100%_100%,42%_100%)]">
          <ThemeWindow scheme="dark" />
        </span>
      )}
    </span>
  );
}

// The width of the sidebar in each mode; hovering goes there from the mode before it.
const SIDEBARS: Record<SidebarMode, { width: string; move: string }> = {
  full: { width: 'w-[52px]', move: 'diagram-to-full' },
  icons: { width: 'w-[18px]', move: 'diagram-to-icons' },
  hidden: { width: 'w-0', move: 'diagram-to-hidden' },
};

export function SidebarDrawing({ mode, colors }: { mode: SidebarMode; colors: string[] }) {
  return (
    <span class="flex h-[70px] overflow-hidden rounded-[7px] border border-line bg-bg">
      <span
        class={`flex flex-none flex-col gap-[7px] overflow-hidden bg-panel pt-2 ${SIDEBARS[mode].width} ${SIDEBARS[mode].move}`}
      >
        {colors.map((color) => (
          <span key={color} class="ml-[5px] flex w-[42px] flex-none gap-1">
            <span class="size-2 flex-none rounded-full" style={{ background: color }} />
            <span class="mt-px h-1.5 flex-1 rounded-full bg-line" />
          </span>
        ))}
      </span>
      <span class="flex flex-1 flex-col gap-1.5 p-2.5">
        <span class="h-1.5 w-3/4 rounded-full bg-line" />
        <span class="h-1.5 w-1/2 rounded-full bg-line" />
        <span class="mt-auto h-3 rounded-[5px] border border-line" />
      </span>
    </span>
  );
}

/** One account filling the window, then the others beside it. */
export function LayoutDrawing({ colors }: { colors: string[] }) {
  return (
    <div
      aria-hidden="true"
      data-testid="layout-drawing"
      class="demo flex h-[76px] w-[220px] flex-none gap-1 rounded-[9px] bg-line p-1"
    >
      {colors.map((color, i) => (
        <span
          key={color}
          class={`flex-1 basis-0 rounded-[5px] bg-bg ${i === 0 ? 'diagram-first-cell' : 'diagram-other-cell'}`}
          style={{ boxShadow: `inset 0 3px 0 ${color}` }}
        />
      ))}
    </div>
  );
}

const KEY_CLASS =
  'inline-block whitespace-nowrap rounded-md border border-b-[3px] border-line bg-bg px-2 py-0.5 text-center font-sans text-[12px] font-semibold text-ink';

/** The keys of the switcher, and the highlight going from one account to the next. */
export function SwitcherDrawing({
  held,
  pressed,
  colors,
}: {
  held: string;
  pressed: string;
  colors: string[];
}) {
  const t = useT();
  return (
    <div
      aria-hidden="true"
      data-testid="switcher-drawing"
      class="demo mb-2.5 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl bg-panel px-4 py-3"
    >
      <div class="flex items-center gap-1.5">
        {held && (
          <>
            <kbd class={`${KEY_CLASS} diagram-held-key`}>{held}</kbd>
            <span>+</span>
          </>
        )}
        <kbd class={`${KEY_CLASS} diagram-pressed-key`}>{pressed}</kbd>
      </div>
      {/* The tiles and the gap between them make the 76px steps of the highlight. */}
      <div class="relative flex gap-3 p-[5px]">
        <span class="diagram-highlight absolute top-0.5 left-0.5 h-[50px] w-16 rounded-[10px] border-[3px] border-accent box-content" />
        {colors.map((color) => (
          <span
            key={color}
            class="h-[50px] w-16 rounded-[7px] bg-bg"
            style={{ boxShadow: `inset 0 4px 0 ${color}` }}
          />
        ))}
      </div>
      <span class="text-[11px] text-muted motion-reduce:hidden">{t('diagram.hover')}</span>
    </div>
  );
}

/** Where the shortcut goes from account A, press after press. */
export function OrderDrawing({ order, colors }: { order: SwitcherOrder; colors: string[] }) {
  const t = useT();
  const steps =
    order === 'recent'
      ? [t('diagram.hereThenSecond'), '', t('diagram.first'), '']
      : [t('diagram.here'), t('diagram.first'), t('diagram.second'), t('diagram.third')];
  return (
    // The dots and the gap between them make the 46px steps of the ring.
    <span class="relative mx-2 flex gap-5 p-1">
      <span
        class={`absolute top-0 left-0 size-[34px] rounded-full border-2 border-accent ${order === 'recent' ? 'diagram-ring-recent' : 'diagram-ring-list'}`}
      />
      {['A', 'B', 'C', 'D'].map((letter, i) => (
        <span key={letter} class="flex w-[26px] flex-col items-center gap-1">
          <span
            class="grid size-[26px] place-items-center rounded-full text-[11px] font-bold text-[#2b2a27]"
            style={{ background: colors[i] }}
          >
            {letter}
          </span>
          <span class="h-3.5 whitespace-nowrap text-[10px] text-muted">{steps[i]}</span>
        </span>
      ))}
    </span>
  );
}

/** A block of a timeline, placed on a scale of 510 units. */
function Span({
  from,
  width,
  top,
  class: look,
  children,
}: {
  from: number;
  width: number;
  top: number;
  class: string;
  children?: string;
}) {
  return (
    <span
      class={`absolute h-7 overflow-hidden whitespace-nowrap rounded-md text-center leading-7 ${look}`}
      style={{ left: `${from / 5.1}%`, width: `${width / 5.1}%`, top: `${top}px` }}
    >
      {children}
    </span>
  );
}

/** When the next 5-hour window starts, without the relaunch and with it. */
export function RelaunchTimeline() {
  const t = useT();
  const time = 'left-[41.5%]'; // the end of the window, on both rows
  return (
    <div
      role="img"
      aria-label={t('diagram.relaunchAlt')}
      class="demo mb-2 flex gap-3 rounded-xl bg-panel px-3.5 py-3 text-ink"
    >
      <div class="flex w-14 flex-none flex-col gap-[22px] pt-[18px] text-[12px]">
        <span class="h-7 leading-7 text-muted">{t('diagram.without')}</span>
        <span class="h-7 font-semibold leading-7">{t('diagram.with')}</span>
      </div>
      <div class="relative h-[100px] min-w-0 flex-1 text-[11px]">
        <div class="diagram-reveal absolute inset-0">
          <Span from={0} width={126} top={18} class="bg-line">
            {t('diagram.window')}
          </Span>
          <Span from={128} width={82} top={18} class="bg-quota-full font-semibold text-bg">
            {t('diagram.full')}
          </Span>
          <Span from={215} width={80} top={18} class="border border-dashed border-muted text-muted">
            {t('diagram.nothing')}
          </Span>
          <Span from={298} width={212} top={18} class="bg-line">
            {t('diagram.yourMessage')}
          </Span>
          <Span from={0} width={126} top={68} class="bg-line" />
          <Span from={128} width={82} top={68} class="bg-quota-full" />
          <Span from={215} width={210} top={68} class="bg-accent font-bold text-[#2b2a27]">
            {t('diagram.hello')}
          </Span>
        </div>
        <span class={`absolute top-3 bottom-0 w-0.5 bg-ink ${time}`} />
        <span class={`absolute -top-1 -translate-x-1/2 whitespace-nowrap font-bold ${time}`}>
          {t('diagram.windowEnds')}
        </span>
        <span class="diagram-playhead absolute top-3 bottom-0 left-0 w-0.5 bg-accent opacity-0" />
      </div>
    </div>
  );
}

/** A Mac that sleeps, wakes to send, and may sleep again. */
export function WakeTimeline() {
  const t = useT();
  const asleep = 'bg-[#3d4a6b] text-white';
  return (
    <div
      role="img"
      aria-label={t('diagram.wakeAlt')}
      class="demo mb-2 flex gap-3 rounded-xl bg-panel px-3.5 py-3 text-ink"
    >
      <span class="mt-4 w-14 flex-none text-[12px] text-muted leading-7">{t('diagram.mac')}</span>
      <div class="relative h-11 min-w-0 flex-1 text-[11px]">
        <div class="diagram-reveal absolute inset-0">
          <Span from={0} width={80} top={16} class="bg-line">
            {t('diagram.awake')}
          </Span>
          <Span from={83} width={126} top={16} class={asleep}>
            {t('diagram.asleep')}
          </Span>
          <Span from={212} width={150} top={16} class="bg-accent font-bold text-[#2b2a27]">
            {t('diagram.wakeAndSend')}
          </Span>
          <Span from={365} width={145} top={16} class={asleep}>
            {t('diagram.asleep')}
          </Span>
        </div>
        <span class="absolute -top-1 left-[41.5%] -translate-x-1/2 whitespace-nowrap font-bold">
          {t('diagram.wakeTime')}
        </span>
        <span class="diagram-playhead absolute top-3 bottom-0 left-0 w-0.5 bg-ink opacity-0" />
      </div>
    </div>
  );
}
