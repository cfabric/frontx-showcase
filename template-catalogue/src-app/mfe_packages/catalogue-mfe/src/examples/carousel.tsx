import type { CSSProperties } from 'react';
import { useEffect, useState } from 'react';

import {
  Card,
  CardContent,
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from '@gears-frontx/ui-kit';
import type { CarouselApi } from '@gears-frontx/ui-kit';

import { Section } from '../shared';

const SLIDE_NUMBER_STYLE: CSSProperties = {
  display: 'flex',
  aspectRatio: '1',
  alignItems: 'center',
  justifyContent: 'center',
  fontSize: 'var(--text-display-size)',
  fontWeight: 'var(--text-display-weight)' as CSSProperties['fontWeight'],
};

// CarouselItem only pads its leading edge (the inter-item gap upstream's
// pl-4/-ml-4 pair produces) - it never padded a card's other three sides.
// Upstream's own demos wrap the slide content in a `p-1` div for exactly
// this reason: without it, a card fills the item flush to its trailing and
// cross-axis edges, which coincide with the viewport's clipped bounds and
// cut the card's border off there.
const SLIDE_CARD_WRAP_STYLE: CSSProperties = {
  padding: 'var(--space-1)',
};

// A vertical carousel scrolls inside CarouselContent, so the block size goes
// there, as upstream's vertical demo sets it on CarouselContent: the viewport
// around it has no height of its own, and a height on the Carousel root only
// clips the root while the slides run on over the sections below. A square
// slide is taller than that height, so in a vertical carousel each slide
// fills its slot instead and no card is cut off at the viewport's edge.
const SLIDE_FILL_WRAP_STYLE: CSSProperties = {
  ...SLIDE_CARD_WRAP_STYLE,
  boxSizing: 'border-box',
  height: '100%',
};

const SLIDE_FILL_NUMBER_STYLE: CSSProperties = {
  ...SLIDE_NUMBER_STYLE,
  aspectRatio: undefined,
  flex: 1,
};

function Slides({ height }: { height?: CSSProperties['height'] }) {
  const fill = height !== undefined;
  return (
    <CarouselContent style={fill ? { height } : undefined}>
      {Array.from({ length: 5 }, (_, index) => (
        <CarouselItem key={index}>
          <div style={fill ? SLIDE_FILL_WRAP_STYLE : SLIDE_CARD_WRAP_STYLE}>
            <Card style={fill ? { height: '100%' } : undefined}>
              <CardContent style={fill ? SLIDE_FILL_NUMBER_STYLE : SLIDE_NUMBER_STYLE}>
                {index + 1}
              </CardContent>
            </Card>
          </div>
        </CarouselItem>
      ))}
    </CarouselContent>
  );
}

function ApiDemo() {
  const [api, setApi] = useState<CarouselApi>();
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    if (!api) return;
    const onSelect = () => setCurrent(api.selectedScrollSnap());
    // The carousel may start on a slide other than the first; read it before the first select event.
    onSelect();
    api.on('select', onSelect);
    return () => {
      api.off('select', onSelect);
    };
  }, [api]);

  return (
    <div style={{ width: '100%', maxWidth: 320, marginInline: 'auto' }}>
      <Carousel setApi={setApi}>
        <Slides />
        <CarouselPrevious />
        <CarouselNext />
      </Carousel>
      <p style={{ textAlign: 'center' }}>Slide {current + 1} of 5</p>
    </div>
  );
}

export default function CarouselExample() {
  return (
    <>
      <Section title="Basic">
        <Carousel style={{ maxWidth: 320, marginInline: 'auto' }}>
          <Slides />
          <CarouselPrevious />
          <CarouselNext />
        </Carousel>
      </Section>
      <Section title="Sizes">
        <Carousel style={{ maxWidth: 480, marginInline: 'auto' }}>
          <CarouselContent>
            {Array.from({ length: 5 }, (_, index) => (
              <CarouselItem key={index} style={{ flexBasis: '33%' }}>
                <div style={SLIDE_CARD_WRAP_STYLE}>
                  <Card>
                    <CardContent style={SLIDE_NUMBER_STYLE}>{index + 1}</CardContent>
                  </Card>
                </div>
              </CarouselItem>
            ))}
          </CarouselContent>
          <CarouselPrevious />
          <CarouselNext />
        </Carousel>
      </Section>
      <Section title="Orientation">
        {/* The kit sets the vertical previous and next buttons 3rem outside the root; the same block margin keeps them inside this section. */}
        <Carousel orientation="vertical" style={{ maxWidth: 320, marginInline: 'auto', marginBlock: '3rem' }}>
          <Slides height={300} />
          <CarouselPrevious />
          <CarouselNext />
        </Carousel>
      </Section>
      <Section title="Options">
        <Carousel opts={{ align: 'start', loop: true }} style={{ maxWidth: 320, marginInline: 'auto' }}>
          <Slides />
          <CarouselPrevious />
          <CarouselNext />
        </Carousel>
      </Section>
      <Section title="With API">
        <ApiDemo />
      </Section>
    </>
  );
}
