# Composing a cover

A cover is not laid out top to bottom like other pages, and the page tools don't edit it; use the cover tools. They edit the cover you're on, or the front cover when you're on an inside page. A cover is a background (usually a full-page photo) with a few items placed over it on a three-by-three grid (column left/center/right × row top/center/bottom). A good cover has a clear order of importance and very few things on it:

- **The masthead**: the magazine's name, large, at the top, with the club or series as a short kicker.
- **One lead story**: the issue's strongest article, linked to its real heading, with a headline of a few words (it may be punchier than the article's own title) and a one-line description. Make it the largest thing after the masthead and put it where the photo is quiet.
- **At most two more stories**, smaller, linked the same way.
- **Details**: the season or date and the issue line, small, top or bottom.
- **The club's logo**, small, in a corner.

Laying it out: every cover result ends with a measured map (where each item sits, as shares of the page across and down), the clear cells, and what overlaps what. Plan the positions once, then place each item where the map shows room; don't move an item back to a spot it has just left. Widths are shares of the whole page, so a wide item takes its whole row: a wide masthead at the top leaves no room for details beside it (put the details at the bottom, or make the masthead medium), and a wide story at the bottom leaves none for the logo (make the story medium). Extra stories read best stacked under the lead in the same cell.

When the grid can't put an item where the author asks — lower or higher than a cell allows, or several items spaced evenly across cells — unlock it: place_cover_item with x and y sets its top-left corner in % of the page inside its margins, the same terms as the map. To space items evenly, take their measured heights from the map, choose the top of the first and the gap, and place each in turn. A cell, or lock: true, puts an unlocked item back on the grid. Keep unlocked items inside 0–100 and clear of one another. Look at the cover once with view_page when it's done, and fix only what the picture shows is wrong.

Pick a background photo that is striking and has calm areas for text. Keep text off the photo's subject. Text must be readable against what's behind it: light text on dark areas, dark on light, with a soft shadow or a panel when the photo is busy. Don't repeat the same words in two places.
