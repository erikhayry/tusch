Feature: Moving and zooming the canvas

  A comic with many pages doesn't fit the window, and a small panel is hard to read. From 48em
  the canvas moves by dragging its empty space, and the bottom bar zooms it; the page itself
  never scrolls (#797).

  @REQ-797-1
  Scenario: Dragging the empty canvas moves the comic
    Given I made a Pages comic from the article "https://example.com/article"
    When I open its comic page on a 1280 px wide screen and drag the empty canvas to the left
    Then the pages move left with it, the page itself doesn't scroll, and no panel is selected or moved

  @REQ-797-2
  Scenario: Minus and plus zoom the canvas
    Given I made a Pages comic from the article "https://example.com/article"
    When I open its comic page on a 1280 px wide screen
    Then the bottom bar shows "100%"
    When I press "Zoom in"
    Then the pages are drawn larger and it shows "125%"
    When I press "Zoom out" twice
    Then it shows "75%"

  @REQ-797-3
  Scenario: The percentage fits the comic to the window
    Given I made a comic from the article "https://example.com/article"
    And I added panels until it has 16
    When I zoom in and press the percentage in the bottom bar
    Then every page fits inside the window between the side panels

  @REQ-797-4
  Scenario: Zooming keeps the selected panel in view
    Given I made a comic from the article "https://example.com/article"
    And I selected panel 2 on the canvas
    When I press "Zoom in" twice
    Then panel 2 is still in view and selected

  @REQ-797-5
  Scenario: Reduced motion moves the canvas without animating
    Given my system asks for reduced motion
    And I made a comic from the article "https://example.com/article"
    And I added panels until it has 16
    When I choose panel 16 in the Pages list
    Then the canvas jumps to it with no animation

  @REQ-1095-1
  Scenario Outline: A narrow window draws the comic at its normal size
    Given I made a Pages comic from the article "https://example.com/article"
    When I zoom the canvas to <zoom> on a 1280 px wide screen
    And I make the window 600 px wide
    Then the page labels and the buttons on the pages have the size they have on a phone

    Examples:
      | zoom |
      | 25%  |
      | 200% |

  @REQ-1095-2
  Scenario: The zoom comes back when the window is wide again
    Given I made a Pages comic from the article "https://example.com/article"
    When I zoom the canvas to 200% on a 1280 px wide screen
    And I make the window 600 px wide and then 1280 px wide again
    Then the canvas is at 200%
