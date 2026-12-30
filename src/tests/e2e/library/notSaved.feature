Feature: When this browser can't delete

  @REQ-1077-2
  Scenario: A comic that can't be deleted stays in my library
    Given I made a comic from the article "https://example.com/article"
    And this browser can't save any more
    When I delete it from my library
    Then I see "The comic couldn't be deleted in this browser. Try again."
    And my library still shows it, with its cover
