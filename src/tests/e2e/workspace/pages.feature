Feature: Pages in the storyboard

  @REQ-496-1
  Scenario: A new comic has one panel per page
    Given I made a comic from the article "https://example.com/article"
    Then every page's layout is "1 panel"
    And every page holds one panel

  @REQ-593-3
  Scenario: Moving a panel into a full slot swaps the two
    Given I made a comic from the article "https://example.com/article"
    When I move panel 1 to "Page 3, slot 1"
    Then page 1 holds the panel that was 3 and page 3 the panel that was 1

  @REQ-593-4
  Scenario: Moved panels stay where I put them after a reload
    Given I made a comic from the article "https://example.com/article"
    And I moved panel 1 to "Page 3, slot 1"
    When I reload the comic page
    Then page 1 holds the panel that was 3 and page 3 the panel that was 1

  @REQ-593-5
  Scenario: Move a panel to a page's tray
    Given I made a comic from the article "https://example.com/article"
    When I move panel 3 to "Page 1, not in comic"
    Then page 1 holds panel 1, with the panel that was 3 in its "Not in comic" tray
    And page 3 has no panels

  @REQ-593-6
  Scenario: Move a panel from the tray into an empty slot
    Given I made a comic from the article "https://example.com/article"
    And I moved panel 3 to "Page 1, not in comic"
    When I move the panel in page 1's tray to "Page 3, slot 1"
    Then page 3 holds it again and page 1's tray is empty

  # A comic of 3 panels: the ticket's page numbers (page 4, "2 pages") are those of three pages.
  @REQ-593-7
  Scenario: Add an empty page
    Given I made a comic with 3 panels from the article "https://example.com/article"
    When I press "Add page"
    Then page 4's layout is "1 panel" and it has no panels
    And I can move a panel to "Page 4, slot 1"

  @REQ-593-8
  Scenario: Delete an empty page
    Given I made a comic with 3 panels from the article "https://example.com/article"
    And I moved panel 3 to "Page 1, not in comic"
    When I delete page 3 and confirm
    Then the comic has 2 pages
    And "Delete page" is disabled for pages 1 and 2, which hold panels

  @REQ-593-10
  Scenario: A new panel after a full page gets a page of its own
    Given I made a comic from the article "https://example.com/article"
    When I add a panel after panel 1 and leave the instruction empty
    Then page 2 holds only the new panel and its layout is "1 panel"
    And page 3 holds the panel that was 2

  @REQ-593-11
  Scenario: A comic saved before pages held their own panels keeps its pages
    Given I have a comic saved before pages held their own panels, with page 1's layout "2 stacked"
    When I open its comic page
    Then page 1 holds panels 1 and 2 and page 2 holds panel 3

  @REQ-594-1
  Scenario: Each page shows its grid with its panels' thumbnails
    Given I made a comic with 3 panels from the article "https://example.com/article"
    When I open its comic page
    Then the storyboard shows pages 1, 2 and 3, each a grid of one slot holding its panel's thumbnail
    And selecting a thumbnail shows that panel on the stage

  @REQ-374-1
  Scenario: A comic with no panels can get its first panel from the storyboard
    Given I made a comic from the article "https://example.com/article"
    And I deleted all its panels
    Then the storyboard says "No panels yet." with an "Add panel" button, and no pages
    When I press "Add panel" in the storyboard and add it with the instruction "The cat steals the map"
    Then the new panel shows on page 1 in the storyboard, and "No panels yet." and its button are gone, also after a reload
