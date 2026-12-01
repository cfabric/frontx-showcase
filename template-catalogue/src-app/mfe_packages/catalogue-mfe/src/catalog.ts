/**
 * The catalogue's pages: the 73 component example pages, discovered from `examples/*.tsx` (one module per component, loaded lazily so a broken example stays contained to its own page), the two example pages of the Examples section (a composition of kit components shown full width), and the five foundation pages. Each page has its own route inside the screen: `/components/<slug>`, `/examples/<slug>` and `/foundations/<slug>`; `/` is the catalogue index.
 */
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
// Direct icon imports: the kit ships no icons, so each navigation row picks its own (one per row, plus the fallback).
import {
  AppWindowIcon,
  ArrowLeftRightIcon,
  BadgeIcon,
  BellIcon,
  BellRingIcon,
  CalendarDaysIcon,
  CalendarIcon,
  ChartColumnIcon,
  ChevronDownIcon,
  ChevronsDownUpIcon,
  ChevronsUpDownIcon,
  CircleDotIcon,
  CircleSmallIcon,
  CircleUserRoundIcon,
  ClipboardListIcon,
  CodeXmlIcon,
  CommandIcon,
  CompassIcon,
  ComponentIcon,
  DatabaseIcon,
  EyeOffIcon,
  FoldVerticalIcon,
  FormInputIcon,
  GalleryHorizontalIcon,
  GalleryThumbnailsIcon,
  GalleryVerticalIcon,
  Grid3x3Icon,
  HeadingIcon,
  IdCardIcon,
  KeyboardIcon,
  KeyRoundIcon,
  LayersIcon,
  LayoutDashboardIcon,
  LayoutGridIcon,
  LayoutPanelTopIcon,
  LinkIcon,
  ListChecksIcon,
  ListChevronsDownUpIcon,
  ListFilterIcon,
  ListIcon,
  LoaderCircleIcon,
  LoaderIcon,
  MapPinIcon,
  MenuIcon,
  MessageCircleIcon,
  MessageCircleQuestionIcon,
  MessageSquareDashedIcon,
  MessageSquareTextIcon,
  MessagesSquareIcon,
  MilestoneIcon,
  MinusIcon,
  MousePointer2Icon,
  MousePointerClickIcon,
  MoveHorizontalIcon,
  OctagonAlertIcon,
  PackageOpenIcon,
  PaletteIcon,
  PanelTopIcon,
  PanelBottomIcon,
  PanelLeftIcon,
  PanelRightIcon,
  PaperclipIcon,
  PictureInPicture2Icon,
  PilcrowIcon,
  ProportionsIcon,
  RectangleEllipsisIcon,
  Rows3Icon,
  ScrollTextIcon,
  SlidersHorizontalIcon,
  SquareCheckIcon,
  SquareStackIcon,
  Table2Icon,
  TableIcon,
  TableOfContentsIcon,
  TagIcon,
  TextCursorInputIcon,
  TextIcon,
  ToggleLeftIcon,
  ToggleRightIcon,
  TriangleAlertIcon,
  TypeIcon,
  type LucideIcon,
} from 'lucide-react';
import { decodeExampleSource } from './exampleSource';
import { GridPage } from './pages/grid-page';
import { LayoutElevationPage } from './pages/layout-elevation-page';
import { SemanticColorsPage } from './pages/semantic-colors-page';
import { TypographyPage } from './pages/typography-page';
import { WidgetCatalogPage } from './pages/widgets-page';
import { DashboardPage } from './pages/widgets/DashboardPage';
import { WidgetsPage } from './pages/widgets/WidgetsPage';

type ExampleModule = { default: ComponentType };

/** One lazy loader per example file, keyed by its path, e.g. `./examples/button.tsx`. */
// @cpt-algo:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1
// @cpt-dod:cpt-template-catalogue-dod-catalogue-screen-page-registry:p1
// @cpt-begin:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1:inst-glob-examples
export const exampleLoaders = import.meta.glob<ExampleModule>('./examples/*.tsx');
// @cpt-end:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1:inst-glob-examples

/** The source text of each example file, base64-encoded (`exampleSourcePlugin.ts`) and loaded lazily for the page's Code tab, keyed like `exampleLoaders`. */
// @cpt-begin:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1:inst-glob-sources
export const exampleSources = import.meta.glob<string>('./examples/*.tsx', { query: '?example-source', import: 'default' });
// @cpt-end:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1:inst-glob-sources

/** The component families of the index and the navigation, in their display order. */
// @cpt-begin:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1:inst-family-order
export const FAMILIES = ['actions', 'forms', 'data-display', 'feedback', 'navigation', 'disclosure', 'overlay', 'layout', 'chat'] as const;

export type Family = (typeof FAMILIES)[number];
// @cpt-end:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1:inst-family-order

/** The icon of each family's card header on the index. */
// @cpt-begin:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1:inst-family-icons
export const FAMILY_ICON: Record<Family, LucideIcon> = {
  'actions': MousePointer2Icon,
  'forms': TextCursorInputIcon,
  'data-display': Table2Icon,
  'feedback': BellIcon,
  'navigation': PanelTopIcon,
  'disclosure': LayersIcon,
  'overlay': AppWindowIcon,
  'layout': LayoutPanelTopIcon,
  'chat': MessagesSquareIcon,
};
// @cpt-end:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1:inst-family-icons

/** The family of each component, by slug; a test holds every example file to one family. */
// @cpt-begin:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1:inst-family-table
const FAMILY_OF: Record<string, Family> = {
  'button': 'actions',
  'button-group': 'actions',
  'toggle': 'actions',
  'toggle-group': 'actions',
  'calendar': 'forms',
  'checkbox': 'forms',
  'combobox': 'forms',
  'date-picker': 'forms',
  'field': 'forms',
  'input': 'forms',
  'input-group': 'forms',
  'input-otp': 'forms',
  'label': 'forms',
  'native-select': 'forms',
  'radio-group': 'forms',
  'select': 'forms',
  'slider': 'forms',
  'switch': 'forms',
  'textarea': 'forms',
  'avatar': 'data-display',
  'badge': 'data-display',
  'card': 'data-display',
  'carousel': 'data-display',
  'chart': 'data-display',
  'code-block': 'data-display',
  'data-grid': 'data-display',
  'data-table': 'data-display',
  'description-list': 'data-display',
  'heading': 'data-display',
  'item': 'data-display',
  'kbd': 'data-display',
  'marker': 'data-display',
  'status-dot': 'data-display',
  'table': 'data-display',
  'text': 'data-display',
  'alert': 'feedback',
  'empty': 'feedback',
  'progress': 'feedback',
  'skeleton': 'feedback',
  'spinner': 'feedback',
  'toast': 'feedback',
  'breadcrumb': 'navigation',
  'command': 'navigation',
  'link': 'navigation',
  'menubar': 'navigation',
  'navigation-menu': 'navigation',
  'pagination': 'navigation',
  'sidebar': 'navigation',
  'tabs': 'navigation',
  'accordion': 'disclosure',
  'collapsible': 'disclosure',
  'alert-dialog': 'overlay',
  'context-menu': 'overlay',
  'dialog': 'overlay',
  'drawer': 'overlay',
  'dropdown-menu': 'overlay',
  'hover-card': 'overlay',
  'popover': 'overlay',
  'sheet': 'overlay',
  'tooltip': 'overlay',
  'aspect-ratio': 'layout',
  'direction': 'layout',
  'page-header': 'layout',
  'portal-container': 'layout',
  'resizable': 'layout',
  'scroll-area': 'layout',
  'separator': 'layout',
  'visually-hidden': 'layout',
  'attachment': 'chat',
  'bubble': 'chat',
  'message': 'chat',
  'message-scroller': 'chat',
  'questionnaire': 'chat',
};
// @cpt-end:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1:inst-family-table


export interface CatalogueEntry {
  kind: 'component' | 'foundation' | 'example';
  /** Filename stem or foundation slug, e.g. `dropdown-menu`. */
  slug: string;
  /** The page's path inside the screen. */
  path: string;
  /** The key of the page's name in the screen's strings: the navigation row, the page heading and the page title show it. */
  labelKey: string;
  icon: LucideIcon;
}

export interface ComponentEntry extends CatalogueEntry {
  kind: 'component';
  /** The component's family; `undefined` only for an example file added before `FAMILY_OF` names it, which the catalogue test catches. */
  family: Family | undefined;
  /** The example file's source text. */
  loadSource: () => Promise<string>;
  Component: LazyExoticComponent<ComponentType>;
}

/** A page of the Examples section: a composition of kit components, shown full width. */
export interface ExampleEntry extends CatalogueEntry {
  kind: 'example';
  Component: ComponentType;
}

export interface FoundationEntry extends CatalogueEntry {
  kind: 'foundation';
  Component: ComponentType;
}

/** One lucide icon per navigation row, keyed by slug; `ComponentIcon` covers an example file added before this table. */
// @cpt-begin:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1:inst-icon-table
const ICON_MAP: Record<string, LucideIcon> = {
  'semantic-colors': PaletteIcon,
  typography: TypeIcon,
  'layout-elevation': LayersIcon,
  grid: LayoutGridIcon,
  widgets: ChartColumnIcon,
  dashboard: LayoutDashboardIcon,
  accordion: FoldVerticalIcon,
  alert: TriangleAlertIcon,
  'alert-dialog': OctagonAlertIcon,
  'aspect-ratio': ProportionsIcon,
  attachment: PaperclipIcon,
  avatar: CircleUserRoundIcon,
  badge: BadgeIcon,
  breadcrumb: MilestoneIcon,
  bubble: MessageCircleIcon,
  button: MousePointerClickIcon,
  'button-group': SquareStackIcon,
  calendar: CalendarIcon,
  card: LayoutPanelTopIcon,
  carousel: GalleryHorizontalIcon,
  chart: ChartColumnIcon,
  checkbox: SquareCheckIcon,
  'code-block': CodeXmlIcon,
  collapsible: ChevronsDownUpIcon,
  combobox: ListFilterIcon,
  command: CommandIcon,
  'context-menu': MousePointer2Icon,
  'data-grid': Grid3x3Icon,
  'data-table': DatabaseIcon,
  'date-picker': CalendarDaysIcon,
  'description-list': TableOfContentsIcon,
  dialog: AppWindowIcon,
  direction: ArrowLeftRightIcon,
  drawer: PanelBottomIcon,
  'dropdown-menu': ChevronDownIcon,
  empty: PackageOpenIcon,
  field: FormInputIcon,
  heading: HeadingIcon,
  'hover-card': IdCardIcon,
  input: TextCursorInputIcon,
  'input-group': Rows3Icon,
  'input-otp': KeyRoundIcon,
  item: ListIcon,
  kbd: KeyboardIcon,
  label: TagIcon,
  link: LinkIcon,
  marker: MapPinIcon,
  menubar: MenuIcon,
  message: MessageSquareTextIcon,
  'message-scroller': MessagesSquareIcon,
  'native-select': ListChevronsDownUpIcon,
  'navigation-menu': CompassIcon,
  'page-header': PanelTopIcon,
  pagination: GalleryThumbnailsIcon,
  popover: MessageSquareDashedIcon,
  'portal-container': PictureInPicture2Icon,
  progress: LoaderIcon,
  questionnaire: ClipboardListIcon,
  'radio-group': CircleDotIcon,
  resizable: MoveHorizontalIcon,
  'scroll-area': ScrollTextIcon,
  select: ChevronsUpDownIcon,
  separator: MinusIcon,
  sheet: PanelRightIcon,
  sidebar: PanelLeftIcon,
  skeleton: RectangleEllipsisIcon,
  slider: SlidersHorizontalIcon,
  spinner: LoaderCircleIcon,
  'status-dot': CircleSmallIcon,
  switch: ToggleLeftIcon,
  table: TableIcon,
  tabs: GalleryVerticalIcon,
  text: PilcrowIcon,
  textarea: TextIcon,
  toast: BellRingIcon,
  toggle: ToggleRightIcon,
  'toggle-group': ListChecksIcon,
  tooltip: MessageCircleQuestionIcon,
  'visually-hidden': EyeOffIcon,
};
// @cpt-end:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1:inst-icon-table

// @cpt-begin:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1:inst-example-entries
export const EXAMPLES: ExampleEntry[] = [
  { kind: 'example', slug: 'widgets', path: '/examples/widgets', labelKey: 'label.widget-examples', icon: ICON_MAP.widgets ?? ComponentIcon, Component: WidgetsPage },
  { kind: 'example', slug: 'dashboard', path: '/examples/dashboard', labelKey: 'label.dashboard', icon: ICON_MAP.dashboard ?? ComponentIcon, Component: DashboardPage },
];
// @cpt-end:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1:inst-example-entries

// @cpt-begin:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1:inst-foundation-entries
export const FOUNDATIONS: FoundationEntry[] = [
  { kind: 'foundation', slug: 'semantic-colors', path: '/foundations/semantic-colors', labelKey: 'label.semantic-colors', icon: ICON_MAP['semantic-colors'] ?? ComponentIcon, Component: SemanticColorsPage },
  { kind: 'foundation', slug: 'typography', path: '/foundations/typography', labelKey: 'label.typography', icon: ICON_MAP.typography ?? ComponentIcon, Component: TypographyPage },
  { kind: 'foundation', slug: 'layout-elevation', path: '/foundations/layout-elevation', labelKey: 'label.layout-elevation', icon: ICON_MAP['layout-elevation'] ?? ComponentIcon, Component: LayoutElevationPage },
  { kind: 'foundation', slug: 'grid', path: '/foundations/grid', labelKey: 'label.grid', icon: ICON_MAP.grid ?? ComponentIcon, Component: GridPage },
  { kind: 'foundation', slug: 'widgets', path: '/foundations/widgets', labelKey: 'label.widgets', icon: ICON_MAP.widgets ?? ComponentIcon, Component: WidgetCatalogPage },
];
// @cpt-end:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1:inst-foundation-entries

// @cpt-begin:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1:inst-component-entries
export const COMPONENTS: ComponentEntry[] = Object.entries(exampleLoaders)
  .map(([file, load]): ComponentEntry => {
    // @cpt-begin:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1:inst-entry-slug
    const slug = file.replace(/^\.\/examples\//, '').replace(/\.tsx$/, '');
    // @cpt-end:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1:inst-entry-slug
    return {
      kind: 'component',
      slug,
      // @cpt-begin:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1:inst-entry-address
      path: `/components/${slug}`,
      labelKey: `label.${slug}`,
      // @cpt-end:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1:inst-entry-address
      // @cpt-begin:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1:inst-entry-icon-family
      icon: ICON_MAP[slug] ?? ComponentIcon,
      family: FAMILY_OF[slug],
      // @cpt-end:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1:inst-entry-icon-family
      // @cpt-begin:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1:inst-entry-source
      loadSource: () => {
        const loadSource = exampleSources[file];
        return loadSource ? loadSource().then(decodeExampleSource) : Promise.reject(new Error(`no source for ${file}`));
      },
      // @cpt-end:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1:inst-entry-source
      // @cpt-begin:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1:inst-entry-lazy
      Component: lazy(load),
      // @cpt-end:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1:inst-entry-lazy
    };
  })
  // @cpt-begin:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1:inst-sort-entries
  .sort((a, b) => a.slug.localeCompare(b.slug));
  // @cpt-end:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1:inst-sort-entries
// @cpt-end:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1:inst-component-entries

// @cpt-begin:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1:inst-lookups
/** The components of a family, in slug order. */
export function componentsOf(family: Family): ComponentEntry[] {
  return COMPONENTS.filter((entry) => entry.family === family);
}

export function findComponent(slug: string): ComponentEntry | undefined {
  return COMPONENTS.find((entry) => entry.slug === slug);
}

export function findExample(slug: string): ExampleEntry | undefined {
  return EXAMPLES.find((entry) => entry.slug === slug);
}

export function findFoundation(slug: string): FoundationEntry | undefined {
  return FOUNDATIONS.find((entry) => entry.slug === slug);
}
// @cpt-end:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1:inst-lookups

/** Every page path of the screen: the index, the foundations and the components. */
// @cpt-begin:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1:inst-all-paths
export const CATALOGUE_PATHS: readonly string[] = ['/', ...EXAMPLES.map((entry) => entry.path), ...FOUNDATIONS.map((entry) => entry.path), ...COMPONENTS.map((entry) => entry.path)];
// @cpt-end:cpt-template-catalogue-algo-catalogue-screen-page-registry:p1:inst-all-paths
