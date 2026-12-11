import { ProviderLogo } from './ProviderLogo';

interface Props {
  label: string;
  /** The service's own icon, once known. */
  icon?: string;
  /** The account's color. */
  color: string;
  /** Drawn hollow: the account is not in the grid. */
  hollow?: boolean;
}

/** The service's icon, with the account's color as a badge on its corner. */
export function AccountBadge({ label, icon, color, hollow }: Props) {
  return (
    <span class="relative flex-none">
      <ProviderLogo label={label} icon={icon} class="size-[22px] text-[11px]" />
      <span class="absolute -right-[3px] -bottom-[3px] grid size-[11px] place-items-center rounded-full bg-panel">
        <span
          class={`dot size-[7px] rounded-full ${hollow ? 'hollow' : ''}`}
          style={hollow ? { boxShadow: `inset 0 0 0 1.5px ${color}` } : { backgroundColor: color }}
        />
      </span>
    </span>
  );
}
