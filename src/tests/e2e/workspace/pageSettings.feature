Feature: A page's own settings

  @REQ-890-1
  Scenario: A page's settings button on the canvas opens the page's settings
    Given I made a Pages comic with 3 panels from the article "https://example.com/article"
    When I press "Settings for page 2" on the canvas
    Then page 2 is selected at its own address, and the right panel shows "Page 2"

  @REQ-890-2
  Scenario: A page's settings list its panels, and choosing one opens that panel
    Given I made a Pages comic with 3 panels from the article "https://example.com/article"
    When I press "Settings for page 2" on the canvas
    Then "Panels on this page" lists panel 2 at "place 1"
    When I choose panel 2 there
    Then panel 2's settings open

  @REQ-890-3
  Scenario: A page with room says how many places are empty, and a new panel fills the first
    Given I made a Pages comic with 3 panels from the article "https://example.com/article"
    And I set page 1's layout to "4 in a grid"
    When I press "Settings for page 1" on the canvas
    Then its settings say "3 empty places."
    When I press "Add panel to this page" and add the panel
    Then the new panel fills slot 2 of page 1

  @REQ-890-4
  Scenario: A full page says so, and offers no new panel
    Given I made a Pages comic with 3 panels from the article "https://example.com/article"
    When I press "Settings for page 1" on the canvas
    Then its settings say "Every place is filled."
    And there is no "Add panel to this page"

  @REQ-890-5
  Scenario: A page that holds panels says why it can't be deleted
    Given I made a Pages comic with 3 panels from the article "https://example.com/article"
    When I press "Settings for page 1" on the canvas
    Then "Delete page" is disabled, with "Only an empty page can be deleted."
