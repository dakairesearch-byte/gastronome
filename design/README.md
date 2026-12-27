# The look: a city you can eat

It grows out of the logo, a skyline with a bite taken out of it
(`brand/logo-original.jpg`).

- **Towers are dishes.** Height is the number of mentions, always in proportion.
  Never draw a tower for anything else.
- **One bite per skyline**, out of the most mentioned dish. It shows crust inside.
- **Colours:** mustard sky, ink, and a little crust. On the sky, text is ink. The
  tokens and their contrast rules are at the top of `src/app/globals.css`.
- **Type:** Big Shoulders for names and numbers (`display` class, or a heading),
  Public Sans for everything else. Nothing under 13px. Sentence case.
- **Square corners, no shadows.** Hover is a colour change or a thicker outline.
- **One score per restaurant on screen**, large, with its sources named beside it.
- **Say what a number is.** "477 mentions", not a bar on its own.
- **No stock photos of restaurants.** No photo means the restaurant's initial.

Building blocks: `components/skyline`, `PageHeader`, `RestaurantCard`,
`RestaurantRow`, `ScorePanel`. Share images are drawn in `src/lib/og`.
