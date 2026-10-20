import { DescriptionListDetails, DescriptionListItem, DescriptionListTerm } from '@gears-frontx/ui-kit';
import { orDash } from './format';

export type FieldRowProps = { label: string; value: string };

/**
 * A label and its value as one item of the kit `DescriptionList`
 * (the caller's `<DescriptionList orientation="horizontal" size="sm">`); an
 * empty value reads as the missing-value dash.
 */
// @cpt-dod:cpt-template-inbox-dod-screen-frame-shared-components:p2
export function FieldRow({ label, value }: FieldRowProps) {
  return (
    <DescriptionListItem>
      <DescriptionListTerm>{label}</DescriptionListTerm>
      <DescriptionListDetails>{orDash(value)}</DescriptionListDetails>
    </DescriptionListItem>
  );
}
