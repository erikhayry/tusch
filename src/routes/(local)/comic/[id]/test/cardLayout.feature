Feature: The comic page's layout

  @REQ-473-1
  Scenario: The cover column is on the left on a wide screen
    Given I made a comic from the article "https://example.com/article"
    When I open the comic page on a 1280 px wide screen
    Then "Cover" and "Comic settings" are in the left column, "Panels" and "Characters" in the right one
    And Tab reaches the Cover card before the Panels card

  @REQ-473-2
  Scenario: On a phone the cards stack cover first
    Given I made a comic from the article "https://example.com/article"
    When I open the comic page on a 320 px wide screen
    Then the cards read "Cover", "Comic settings", "Panels", "Pages" and "Characters" from top to bottom
