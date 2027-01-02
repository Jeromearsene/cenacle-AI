import type { PublicState } from '../../../shared/types';
import { DiagnosticsField } from '../DiagnosticsField';
import { LandmarkSection } from '../LandmarkSection';

export function DiagnosticsPage({ state }: { state: PublicState }) {
  return (
    <>
      <LandmarkSection state={state} />
      <DiagnosticsField />
    </>
  );
}
