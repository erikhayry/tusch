Feature: The editor on a tablet-sized screen

  Between a phone and about 80em wide the side panels start hidden, and open over the canvas
  when asked (#811).

  @REQ-811-1
  Scenario: The side panels start hidden on a medium screen
    Given I made a comic from the article "https://example.com/article"
    When I open its comic page on a 900 px wide screen
    Then the canvas fills the window under the title bar, with "Show side panels", "Read", "Export" and the bottom bar

  @REQ-811-2
  Scenario: The side panels open over the canvas and give focus back
    Given I made a comic from the article "https://example.com/article"
    When I open its comic page on a 900 px wide screen and press "Show side panels"
    Then both side panels open over the canvas, with focus in the left one
    When I press Escape
    Then they close and focus is back on "Show side panels"

  @REQ-811-3
  Scenario: Selecting a panel shows its settings over the canvas
    Given I made a comic from the article "https://example.com/article"
    When I select panel 1 on the canvas on a 900 px wide screen
    Then the right panel opens over the canvas with panel 1's settings, and panel 1 stays in view

  @REQ-997-1
  Scenario: The right panel over the canvas is wide enough to use
    Given I made a comic from the article "https://example.com/article"
    When I select panel 1 on the canvas on a 900 px wide screen
    Then the right panel takes about 45 % of the editor's width
