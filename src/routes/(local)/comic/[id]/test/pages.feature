Feature: Pages

  @REQ-496-1
  Scenario: A new comic has one panel per page
    Given I made a comic from the article "https://example.com/article"
    Then every page's layout is "1 panel"
    And every page holds one panel

  @REQ-496-2
  Scenario: Choose a page's layout
    Given I made a comic from the article "https://example.com/article"
    When I set page 1's layout to "2 side by side" and save the pages
    Then page 1 holds panels 1 and 2
    And page 2 holds panel 3 and its layout is "1 panel"

  @REQ-496-3
  Scenario: A page's layout is kept after a reload
    Given I made a comic from the article "https://example.com/article"
    And I set page 1's layout to "2 stacked" and saved the pages
    When I reload the comic page
    Then page 1's layout is "2 stacked"

  @REQ-496-4
  Scenario: Deleting a panel moves the next panels up
    Given I made a comic from the article "https://example.com/article"
    And I set page 1's layout to "2 stacked" and saved the pages
    When I delete panel 1
    Then page 1 holds the panels that were 2 and 3
