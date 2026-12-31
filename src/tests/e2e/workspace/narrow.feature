Feature: The editor on a phone

  Below 48em the comic's pages stack and scroll. A panel opens in a sheet with its image still in
  view, and a bar at the bottom has Pages, Cast and Add panel (#810).

  @REQ-810-1
  Scenario: The pages stack and scroll on a phone
    Given I made a Pages comic with 3 panels from the article "https://example.com/article"
    When I open its comic page on a phone
    Then the cover and pages 1 to 3 are stacked, each labelled with its name and layout, and scroll with no sideways scrolling
    And the bar at the bottom has "Pages", "Cast" and "Add panel"

  @REQ-810-2
  Scenario: A panel opens as a sheet that gives focus back
    Given I made a comic from the article "https://example.com/article"
    When I tap panel 1 on a phone
    Then its settings are a sheet along the bottom of the screen, with "Anything to add?" and "Draw" first, and panel 1 still in view above it
    When I close the sheet
    Then focus is back on panel 1

  @REQ-810-3
  Scenario: The sheet keeps the panel I picked
    Given I made a Pages comic from the article "https://example.com/article"
    When I open its second panel on a phone
    And I open "Pages", then "Cast", then close them
    Then panel 2's sheet is still open

  @REQ-810-4
  Scenario: Pages opens the list and jumps to a page
    Given I made a Pages comic with 3 panels from the article "https://example.com/article"
    When I open its comic page on a phone and choose page 3 from "Pages"
    Then the sheet closes and page 3 is in view, with focus on its label

  @REQ-810-5
  Scenario: Export and Settings are in the More menu
    Given I made a comic from the article "https://example.com/article"
    When I open "More" at the top of its comic page on a phone
    Then it offers the Export menu's ways out, "Your comic stays in this browser until you download or export it." and "Settings"

  @REQ-810-6
  Scenario: A drawing shows above the bottom bar
    Given I made a comic from the article "https://example.com/article"
    When I start an image for its first panel on a phone and close its sheet while it runs
    Then the status bar with "Cancel generation" shows just above the bottom bar

  @REQ-810-7
  Scenario: The bars never hide what I tab to
    Given I made a comic from the article "https://example.com/article"
    When I open the comic's page on a phone, scroll to the bottom and tab back up through it
    Then every control I reach is fully visible between the title bar and the bottom bar

  @REQ-901-1
  Scenario: A page with an empty slot fits the narrowest phone
    Given I made a Pages comic from the article "https://example.com/article"
    And I put panels 1 on page 1 as "2 side by side"
    When I open its comic page on a 320 px wide phone
    Then nothing on the comic page is wider than the phone

  @REQ-1005-1
  Scenario: Each button in the bottom bar is one line
    Given I made a comic from the article "https://example.com/article"
    When I open its comic page on a phone
    Then "Panels", "Cast" and "Add panel" in the bottom bar take one line each

  @REQ-1005-2
  Scenario: The toast after a redraw shows above the bottom bar
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When I redraw panel 1 on a phone
    Then the toast "Panel 1 has a new image." shows and the whole bottom bar is free

  @REQ-1099-1
  Scenario: Back from the cover to a panel leaves one sheet open
    Given I made a comic from the article "https://example.com/article"
    And I open its comic page on a 390 px wide phone
    And I open panel 2 and close its sheet
    And I open the cover
    When I go back in the browser
    Then panel 2's sheet is open and "Cover and settings" is closed
    When I close the sheet
    Then I see the comic, with no sheet open

  @REQ-1092-1
  Scenario Outline: A page of empty slots fits the narrowest phone
    Given I made a Pages comic from the article "https://example.com/article"
    And I added an empty page as "<layout>"
    When I open its comic page on a 320 px wide phone and select the page's first empty slot
    Then nothing on the comic page is wider than the phone
    And "Select" and "Move a panel here" are fully visible

    Examples:
      | layout            |
      | 1 panel           |
      | 2 stacked         |
      | 2 side by side    |
      | 1 big and 2 small |
      | 4 in a grid       |
