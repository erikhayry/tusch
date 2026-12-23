Feature: The cast peeks over the right panel

  @REQ-831-1
  Scenario: The cast shows along the top of the right panel, with the chosen one raised
    Given I made a comic from the article "https://example.com/article"
    And its first two panels have an image
    When I choose the first character in the Cast tab
    Then the right panel starts with a framed face for each character
    And the chosen character's face is raised above the others

  @REQ-831-2
  Scenario: The chosen character says one of its own lines
    Given I made a comic from the article "https://example.com/article"
    When I choose the first character in the Cast tab
    Then a speech bubble under the cast has one of its own lines, or none if it never speaks
    And a screen reader hears each face by the character's name, and not the bubble

  @REQ-831-3
  Scenario: A character with no crop shows its initials
    Given I made a comic from the article "https://example.com/article"
    When I choose the first character in the Cast tab
    Then each face over the right panel shows the character's initials

  @REQ-831-4
  Scenario: Choosing another character lowers the first
    Given I made a comic from the article "https://example.com/article"
    When I choose the first character in the Cast tab
    And I choose the second character from the faces over the right panel
    Then the second character's face is raised and the first one's is lowered
    And the right panel shows the second character, as its row in the Cast tab does

  @REQ-831-5
  Scenario: Every face is reachable by keyboard, and the cast scrolls sideways when it is large
    Given I made a comic from the article "https://example.com/article"
    When I choose the first character in the Cast tab
    Then I can Tab to every face, each inside the row when it has focus
    And the row scrolls sideways without the right panel growing wider
