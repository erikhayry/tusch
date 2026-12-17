Feature: Comic library

  @REQ-235-2
  Scenario: A comic without a cover shows "No cover yet"
    Given I made a comic from the article "https://example.com/article"
    And I removed its cover
    When I open my library
    Then its card shows "No cover yet" in a box the shape of a cover, with no picture

  @REQ-533-1
  Scenario: Comics made from each other are grouped in my library
    Given I made a comic from the article "https://example.com/article"
    And I made a new comic with its characters
    When I open my library
    Then I see a group headed with the first comic's title and "2 comics"
    And the group shows both comics' cards, the first one first
    And my library shows "Your comics" with 2 next to it

  @REQ-533-2
  Scenario: A comic made from a grouped comic joins the same group, whatever its story
    Given I made a comic from the article "https://example.com/article"
    And I made a new comic with its characters
    And from that new comic I made another one, choosing "New story"
    When I open my library
    Then I see one group headed with the first comic's title and "3 comics", in the order they were made

  @REQ-533-3
  Scenario: A comic not made from another stays a single card
    Given I made two comics from the article "https://example.com/article"
    When I open my library
    Then I see no group, and both comics are single cards beside the "Create New Comic" tile

  @REQ-533-4
  Scenario: Deleting the first comic of a group keeps the rest together
    Given I made a comic from the article "https://example.com/article"
    And I made two new comics with its characters
    When I delete the first comic from my library
    Then the other two stay one group, headed with the second comic's title and "2 comics"

  @REQ-533-5
  Scenario: A group with one comic left becomes a single card
    Given I made a comic from the article "https://example.com/article"
    And I made a new comic with its characters
    When I delete the first comic from my library
    Then I see no group, and the new comic is a single card
