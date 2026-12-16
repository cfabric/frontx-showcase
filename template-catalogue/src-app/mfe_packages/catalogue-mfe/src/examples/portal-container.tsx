import { useState } from 'react';
import {
  Button,
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
  PortalContainerProvider,
  usePortalContainer,
} from '@gears-frontx/ui-kit';

import { Section } from '../shared';

function ContainerReading() {
  const container = usePortalContainer();
  if (container === undefined) return <p style={{ margin: 0 }}>No provider above: overlays portal to the default target.</p>;
  if (container === null) return <p style={{ margin: 0 }}>A provider above, its node not there yet: overlays wait for it.</p>;
  return <p style={{ margin: 0 }}>A provider above: overlays portal into the node it names.</p>;
}

function HostedPopover() {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  return (
    <PortalContainerProvider value={host}>
      <div style={{ display: 'grid', gap: 'var(--space-2)' }}>
        <ContainerReading />
        <Popover>
          <PopoverTrigger render={<Button variant="outline">Open popover</Button>} />
          <PopoverContent>
            <PopoverHeader>
              <PopoverTitle>Inside the host</PopoverTitle>
              <PopoverDescription>This popup portals into the bordered node below, not into the page body.</PopoverDescription>
            </PopoverHeader>
          </PopoverContent>
        </Popover>
        <div
          ref={setHost}
          data-testid="portal-container-host"
          style={{ minBlockSize: 'var(--space-8)', border: 'var(--border-width) dashed var(--border)', borderRadius: 'var(--radius-md)' }}
        />
      </div>
    </PortalContainerProvider>
  );
}

export default function PortalContainerExample() {
  return (
    <>
      <Section title="Popups in a chosen node">
        <HostedPopover />
      </Section>

      <Section title="Under the screen's provider">
        <ContainerReading />
      </Section>
    </>
  );
}
