Feature: A Panels comic shows no pages

  @REQ-896-1
  Scenario: The canvas shows the cover, then the panels in order with their numbers, and no pages
    Given I made a comic with 3 panels from the article "https://example.com/article"
    When I open its comic page
    Then the canvas shows the cover, then panels 1, 2 and 3, each with its number
    And the canvas shows no page, page label or layout

  @REQ-896-2
  Scenario: The left tab is called "Panels" and lists the panels with no pages
    Given I made a comic with 3 panels from the article "https://example.com/article"
    When I open its comic page
    Then the left panel's tabs are "Panels" and "Cast"
    And "Panels" lists the cover and panels 1, 2 and 3, with no page, layout, "Delete page" or "Add page"

  @REQ-896-3
  Scenario: "Move to…" moves a panel in the order
    Given I made a comic with 3 panels from the article "https://example.com/article"
    When I select panel 1 on the canvas and choose "Place 3" from its "Move to…" menu
    Then the panels read in the order that was 2, 3, 1, with focus on the one that was 1
    And the right panel shows no layout

  @REQ-896-4
  Scenario: Dragging a panel onto another puts it in that panel's place
    Given I made a comic with 3 panels from the article "https://example.com/article"
    When I drag panel 3 on the canvas onto panel 1
    Then the panels read in the order that was 3, 1, 2, with focus on the one that was 3

  @REQ-896-5
  Scenario: "Not in comic" stays
    Given I made a comic with 3 panels from the article "https://example.com/article"
    When I select panel 2 on the canvas and choose "Not in comic" from its "Move to…" menu
    Then "Not in comic" holds it, and the panels read in the order that was 1, 3

  @REQ-896-6
  Scenario: Add panel puts the new panel after the selected one, on a page of its own
    Given I made a comic with 3 panels from the article "https://example.com/article"
    When I open panel 1 and add a panel after panel 1
    Then the new panel is panel 2, on a page of its own in the stored comic

  @REQ-896-7
  Scenario: A page's address opens the canvas at that page's first panel
    Given I made a comic with 3 panels from the article "https://example.com/article"
    When I open the address of page 2
    Then panel 2 is selected on the canvas
