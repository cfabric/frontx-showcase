# LoadingFill

The block a page's loading state stands in: it fills the block the page has and centres the state's part, so a screen's spinner is centred instead of sitting in the top left corner.

- **Parts**: `LoadingFill` (a `div` that fills the page's block and centres its one child).
- **Props**: content only: `children`, the state's part (the kit `Spinner` of `@site-shared/content/PageStates` among others).
- **Layout**: `display: grid; place-items: center; min-block-size: 60vh`.
- **Visual declarations** (`styles-exemptions.json`): the 60vh block size. It waits for a kit viewport-relative size token.
- **Used by**: `PageLoading` (`@site-shared/content/PageStates`).
- **Test**: `site-home-mfe/src/screens/home/HomeScreen.test.tsx` (the loading state's spinner inside the fill).
