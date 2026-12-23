Feature: Deleting a comic

  @REQ-002
  Scenario: Delete a comic I made
    Given I made a comic from the article "https://example.com/article"
    When I delete it from my library
    Then my library no longer shows it
    And it is no longer saved in this browser

  @REQ-454-1
  Scenario: Deleting asks first, and Cancel keeps the comic
    Given I made a comic from the article "https://example.com/article"
    When I choose "Delete" from its tile's menu in my library
    Then a dialog names the comic, says its images are deleted too, and offers "Cancel" and "Delete comic"
    When I choose "Cancel"
    Then the dialog closes, focus is back on the tile's menu button and my library still shows it

  @REQ-003
  Scenario: An empty library says so and offers a new comic
    Given I made a comic from the article "https://example.com/article"
    When I delete it from my library
    Then my library is empty
    And my library is still empty after I reload it

  @REQ-225-5
  Scenario: Deleting a comic moves focus to the next comic, and the last one to the heading
    Given I made two comics from the article "https://example.com/article"
    When I delete the first comic in my library
    Then focus is on the menu button of the comic that is left
    When I delete the first comic in my library
    Then focus is on the "Your comics" heading

  @REQ-1003-1
  Scenario: A menu opens without a heavy frame around it
    Given I made a comic from the article "https://example.com/article"
    When I open its tile's menu in my library
    Then nothing outside the menu's own thin border is drawn around it
